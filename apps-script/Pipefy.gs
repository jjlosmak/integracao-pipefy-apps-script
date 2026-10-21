/**
 * Pipefy.gs
 * Cliente mínimo da API GraphQL do Pipefy, autenticando por Service Account.
 *
 * Propriedades do script necessárias (Configurações do projeto > Propriedades do script):
 *   PIPEFY_CLIENT_ID      client_id da Service Account
 *   PIPEFY_CLIENT_SECRET  client_secret da Service Account
 *
 * Lembrete: a Service Account precisa ser MEMBRO do pipe, senão a API
 * devolve resultados vazios ou PERMISSION_DENIED.
 */

const PIPEFY_API = 'https://api.pipefy.com/graphql';
const PIPEFY_TOKEN_URL = 'https://app.pipefy.com/oauth/token';

/** Token OAuth2 (client credentials), guardado em cache até perto de expirar. */
function pipefyToken_() {
  const cache = CacheService.getScriptCache();
  const emCache = cache.get('pipefy_token');
  if (emCache) return emCache;

  const props = PropertiesService.getScriptProperties();
  const resp = UrlFetchApp.fetch(PIPEFY_TOKEN_URL, {
    method: 'post',
    payload: {
      grant_type: 'client_credentials',
      client_id: props.getProperty('PIPEFY_CLIENT_ID'),
      client_secret: props.getProperty('PIPEFY_CLIENT_SECRET'),
    },
    muteHttpExceptions: true,
  });
  if (resp.getResponseCode() !== 200) {
    throw new Error('Falha ao obter token do Pipefy (HTTP ' + resp.getResponseCode() + ').');
  }
  const json = JSON.parse(resp.getContentText());
  // folga de 5 minutos; o cache do Apps Script aceita no máximo 6 horas
  const ttl = Math.min(Math.max((json.expires_in || 3600) - 300, 60), 21600);
  cache.put('pipefy_token', json.access_token, ttl);
  return json.access_token;
}

/** Executa uma query/mutation GraphQL. Em 401, limpa o token para renovar na próxima. */
function pipefyGql(query, variables) {
  const resp = UrlFetchApp.fetch(PIPEFY_API, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + pipefyToken_() },
    payload: JSON.stringify({ query: query, variables: variables || {} }),
    muteHttpExceptions: true,
  });
  const status = resp.getResponseCode();
  const corpo = JSON.parse(resp.getContentText() || '{}');
  if (status === 401) CacheService.getScriptCache().remove('pipefy_token');
  if (status !== 200 || corpo.errors) {
    throw new Error('Pipefy HTTP ' + status + ': ' + JSON.stringify(corpo.errors || corpo).slice(0, 500));
  }
  return corpo.data;
}

/** Lê um card e devolve os campos como { field_id: valor }. */
function pipefyLerCard(cardId) {
  const data = pipefyGql(
    'query($id: ID!) { card(id: $id) { id title current_phase { name } fields { field { id } value } } }',
    { id: String(cardId) }
  );
  if (!data.card) throw new Error('Card ' + cardId + ' não encontrado (a Service Account é membro do pipe?).');
  const campos = {};
  data.card.fields.forEach(function (f) { campos[f.field.id] = f.value; });
  return { id: data.card.id, titulo: data.card.title, fase: data.card.current_phase.name, campos: campos };
}

/** Atualiza um campo do card. */
function pipefyAtualizarCampo(cardId, fieldId, valor) {
  // valores vão embutidos com JSON.stringify (escapa aspas e quebras de linha),
  // no mesmo formato dos exemplos da documentação do Pipefy
  const data = pipefyGql(
    'mutation { updateCardField(input: {' +
    ' card_id: ' + JSON.stringify(String(cardId)) +
    ', field_id: ' + JSON.stringify(String(fieldId)) +
    ', new_value: ' + JSON.stringify(String(valor)) +
    ' }) { success } }'
  );
  if (!data.updateCardField || !data.updateCardField.success) {
    throw new Error('Não foi possível atualizar o campo ' + fieldId + ' do card ' + cardId + '.');
  }
}
