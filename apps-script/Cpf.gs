/**
 * Cpf.gs
 * Funções puras de CPF: não dependem do Apps Script, por isso
 * também rodam no Node e são testadas automaticamente (tests/).
 */

/** Deixa só os dígitos. Aceita "123.456.789-09", " 12345678909 " ou número. */
function normalizarCpf(valor) {
  if (valor === null || valor === undefined) return '';
  let digitos = String(valor).replace(/\D/g, '');
  // planilhas costumam "comer" zeros à esquerda quando o CPF vira número
  if (digitos.length > 0 && digitos.length < 11) digitos = digitos.padStart(11, '0');
  return digitos;
}

/** Valida tamanho e dígitos verificadores. */
function cpfValido(valor) {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // 000.000.000-00, 111.111.111-11...

  const digito = function (base) {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(cpf.slice(0, 9));
  const d2 = digito(cpf.slice(0, 9) + d1);
  return cpf.slice(9) === String(d1) + String(d2);
}

/** Versão segura para log: mostra só o começo e os dígitos verificadores. */
function mascararCpf(valor) {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return '***';
  return cpf.slice(0, 3) + '.***.***-' + cpf.slice(9);
}

/** Formata para exibição: 000.000.000-00. */
function formatarCpf(valor) {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return '';
  return cpf.slice(0, 3) + '.' + cpf.slice(3, 6) + '.' + cpf.slice(6, 9) + '-' + cpf.slice(9);
}

// Permite importar no Node para os testes; no Apps Script este bloco é ignorado.
if (typeof module !== 'undefined') {
  module.exports = { normalizarCpf: normalizarCpf, cpfValido: cpfValido, mascararCpf: mascararCpf, formatarCpf: formatarCpf };
}
