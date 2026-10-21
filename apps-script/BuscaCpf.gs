/**
 * BuscaCpf.gs
 * Recebe a chamada do Pipefy quando um pedido novo é criado, busca nome e turma
 * do aluno pelo CPF numa base protegida e grava no card. O e-mail para a equipe
 * só dispara depois, quando o campo "status_busca" é preenchido.
 *
 * Fluxo:
 *   Pipefy (card criado) --HTTP POST--> doPost --> base de alunos (planilha privada)
 *                                         |
 *                                         └--> updateCardField: nome, turma, status_busca
 *
 * Propriedades do script:
 *   WEBHOOK_KEY      segredo enviado na URL (?key=...) para aceitar só chamadas do pipe
 *   BASE_ALUNOS_ID   ID da planilha com a aba "Alunos" (colunas: cpf | nome | turma)
 */

const CAMPOS = {
  cpf: 'cpf_do_aluno',          // field_id (slug) do campo de CPF no formulário
  nome: 'nome_do_aluno',        // campos de fase, ocultos no formulário público
  turma: 'turma_do_aluno',
  status: 'status_busca',       // a automação de e-mail escuta este campo
};

const STATUS = {
  encontrado: 'Aluno identificado',
  naoEncontrado: 'CPF não encontrado na base',
  invalido: 'CPF inválido',
};

/** Ponto de entrada do app da Web: o Pipefy chama esta URL. */
function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  if (!e || !e.parameter || e.parameter.key !== props.getProperty('WEBHOOK_KEY')) {
    return resposta_({ ok: false, erro: 'não autorizado' });
  }

  let corpo;
  try {
    corpo = JSON.parse(e.postData.contents);
  } catch (err) {
    return resposta_({ ok: false, erro: 'JSON inválido' });
  }

  try {
    return resposta_(processarPedido(corpo.card_id));
  } catch (err) {
    console.error('Falha no card ' + corpo.card_id + ': ' + err.message);
    return resposta_({ ok: false, erro: err.message });
  }
}

/**
 * Faz o trabalho de verdade. Separado do doPost para poder testar pelo editor.
 * É idempotente: se o card já foi processado, não repete.
 */
function processarPedido(cardId) {
  if (!cardId) throw new Error('card_id ausente.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000); // o Pipefy pode disparar duas vezes quase ao mesmo tempo
  try {
    const card = pipefyLerCard(cardId);

    if (card.campos[CAMPOS.status]) {
      return { ok: true, cardId: cardId, ignorado: 'já processado: ' + card.campos[CAMPOS.status] };
    }

    const cpf = card.campos[CAMPOS.cpf];
    if (!cpfValido(cpf)) {
      pipefyAtualizarCampo(cardId, CAMPOS.status, STATUS.invalido);
      console.log('Card ' + cardId + ': CPF inválido (' + mascararCpf(cpf) + ')');
      return { ok: true, cardId: cardId, status: STATUS.invalido };
    }

    const aluno = buscarAluno(cpf);
    if (!aluno) {
      pipefyAtualizarCampo(cardId, CAMPOS.status, STATUS.naoEncontrado);
      console.log('Card ' + cardId + ': ' + mascararCpf(cpf) + ' não está na base');
      return { ok: true, cardId: cardId, status: STATUS.naoEncontrado };
    }

    pipefyAtualizarCampo(cardId, CAMPOS.nome, aluno.nome);
    pipefyAtualizarCampo(cardId, CAMPOS.turma, aluno.turma);
    pipefyAtualizarCampo(cardId, CAMPOS.status, STATUS.encontrado); // por último: dispara o e-mail
    console.log('Card ' + cardId + ': aluno identificado (' + mascararCpf(cpf) + ')');
    return { ok: true, cardId: cardId, status: STATUS.encontrado };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Procura o CPF na base privada. Devolve só nome e turma, nunca a lista:
 * o formulário público não tem acesso a dados de outros alunos (LGPD).
 */
function buscarAluno(cpf) {
  const alvo = normalizarCpf(cpf);
  const id = PropertiesService.getScriptProperties().getProperty('BASE_ALUNOS_ID');
  const aba = SpreadsheetApp.openById(id).getSheetByName('Alunos');
  if (!aba) throw new Error('Aba "Alunos" não encontrada na base.');

  const linhas = aba.getDataRange().getValues();
  const cab = linhas.shift().map(function (c) { return String(c).trim().toLowerCase(); });
  const iCpf = cab.indexOf('cpf'), iNome = cab.indexOf('nome'), iTurma = cab.indexOf('turma');
  if (iCpf < 0 || iNome < 0 || iTurma < 0) throw new Error('A aba "Alunos" precisa das colunas cpf, nome e turma.');

  for (let i = 0; i < linhas.length; i++) {
    if (normalizarCpf(linhas[i][iCpf]) === alvo) {
      return { nome: String(linhas[i][iNome]).trim(), turma: String(linhas[i][iTurma]).trim() };
    }
  }
  return null;
}

function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
