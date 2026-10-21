// Testa o fluxo do BuscaCpf.gs no Node, trocando os serviços do Google e do Pipefy por simulações.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = f => fs.readFileSync(path.join(__dirname, '../apps-script', f), 'utf8');
const BASE = fs.readFileSync(path.join(__dirname, '../exemplos/alunos-ficticios.csv'), 'utf8')
  .trim().split('\n').map(l => l.split(','));

function ambiente(camposDoCard) {
  const gravacoes = [];
  const ctx = {
    console: { log() {}, error() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => ({ WEBHOOK_KEY: 'segredo', BASE_ALUNOS_ID: 'x' }[k]) }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => ({ getDataRange: () => ({ getValues: () => BASE.map(l => l.slice()) }) }) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
    pipefyLerCard: id => ({ id, campos: { ...camposDoCard } }),
    pipefyAtualizarCampo: (id, campo, valor) => { gravacoes.push([campo, valor]); camposDoCard[campo] = valor; },
  };
  vm.createContext(ctx);
  vm.runInContext(ler('Cpf.gs').replace(/if \(typeof module[\s\S]*$/, ''), ctx);
  vm.runInContext(ler('BuscaCpf.gs'), ctx);
  return { ctx, gravacoes };
}

test('preenche nome e turma e grava o status por último', () => {
  const { ctx, gravacoes } = ambiente({ cpf_do_aluno: '000.000.003-53' });
  const r = ctx.processarPedido('101');
  assert.equal(r.status, 'Aluno identificado');
  assert.deepEqual(gravacoes, [
    ['nome_do_aluno', 'Camila Torres Viana'],
    ['turma_do_aluno', 'Mestrado — Turma 2025.2'],
    ['status_busca', 'Aluno identificado'],
  ]);
});

test('é idempotente: segunda chamada não grava nada', () => {
  const card = { cpf_do_aluno: '00000000191' };
  const { ctx, gravacoes } = ambiente(card);
  ctx.processarPedido('102');
  const n = gravacoes.length;
  const r = ctx.processarPedido('102');
  assert.match(r.ignorado, /já processado/);
  assert.equal(gravacoes.length, n);
});

test('CPF fora da base marca o card sem inventar dados', () => {
  const { ctx, gravacoes } = ambiente({ cpf_do_aluno: '000.000.009-49' });
  assert.equal(ctx.processarPedido('103').status, 'CPF não encontrado na base');
  assert.deepEqual(gravacoes, [['status_busca', 'CPF não encontrado na base']]);
});

test('CPF inválido é barrado antes de consultar a base', () => {
  const { ctx } = ambiente({ cpf_do_aluno: '123.456.789-00' });
  assert.equal(ctx.processarPedido('104').status, 'CPF inválido');
});

test('doPost recusa chamada sem a chave secreta', () => {
  const { ctx } = ambiente({});
  const r = ctx.doPost({ parameter: { key: 'errada' }, postData: { contents: '{}' } });
  assert.deepEqual(r, { ok: false, erro: 'não autorizado' });
});
