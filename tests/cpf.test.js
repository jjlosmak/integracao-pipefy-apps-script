const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { normalizarCpf, cpfValido, mascararCpf, formatarCpf } = require(path.join(__dirname, '../apps-script/Cpf.gs'));

test('normaliza formatos diferentes para 11 dígitos', () => {
  assert.equal(normalizarCpf('000.000.001-91'), '00000000191');
  assert.equal(normalizarCpf(' 00000000191 '), '00000000191');
  assert.equal(normalizarCpf(191), '00000000191'); // CPF que virou número na planilha
  assert.equal(normalizarCpf(null), '');
});

test('aceita CPFs com dígitos verificadores corretos', () => {
  for (const cpf of ['000.000.001-91', '000.000.002-72', '000.000.006-04']) assert.ok(cpfValido(cpf), cpf);
});

test('recusa CPFs inválidos', () => {
  for (const cpf of ['000.000.001-90', '111.111.111-11', '123', '', 'abc', '000.000.000-00']) assert.equal(cpfValido(cpf), false, cpf);
});

test('mascara para log sem expor o CPF inteiro', () => {
  assert.equal(mascararCpf('000.000.001-91'), '000.***.***-91');
  assert.equal(mascararCpf('x'), '***');
});

test('formata para exibição', () => {
  assert.equal(formatarCpf('00000000191'), '000.000.001-91');
});
