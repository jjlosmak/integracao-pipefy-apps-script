/**
 * Testes.gs
 * Funções para rodar pelo editor do Apps Script antes de ligar a automação.
 */

/** 1) Confere se as credenciais funcionam e se a Service Account enxerga o pipe. */
function testarConexao() {
  const data = pipefyGql('{ me { name email } }');
  console.log('Conectado como: ' + data.me.name);
}

/** 2) Confere a base de alunos com um CPF fictício. */
function testarBuscaNaBase() {
  const aluno = buscarAluno('000.000.001-91');
  console.log(aluno ? 'Encontrado: ' + aluno.nome + ' / ' + aluno.turma : 'Não encontrado');
}

/** 3) Simula a chamada do Pipefy para um card de teste (troque o ID). */
function simularChamadaDoPipefy() {
  const CARD_DE_TESTE = '000000000';
  const resultado = processarPedido(CARD_DE_TESTE);
  console.log(JSON.stringify(resultado));
}
