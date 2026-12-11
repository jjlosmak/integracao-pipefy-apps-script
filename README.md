# 🔗 Integração Pipefy + Google Apps Script

**Quando um pedido entra no Pipefy só com o CPF do aluno, um Apps Script busca nome e turma numa base protegida e preenche o card sozinho. O e-mail para a equipe só sai depois, já com tudo identificado, e sem expor dados de outros alunos no formulário público.**

![Pipefy](https://img.shields.io/badge/Pipefy-API%20GraphQL-1C1F5C?style=flat-square)
![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-4285F4?style=flat-square&logo=google&logoColor=white)
![LGPD](https://img.shields.io/badge/LGPD-dados%20protegidos-2f7d4f?style=flat-square)
![Testes](https://github.com/jjlosmak/integracao-pipefy-apps-script/actions/workflows/testes.yml/badge.svg)

### ▶️ [Testar o simulador](https://jjlosmak.github.io/integracao-pipefy-apps-script/)
<sub>Faça um pedido com um CPF fictício e acompanhe cada etapa: validação, busca na base, gravação no card e e-mail.</sub>

![Simulador da integração com menu lateral: formulário do aluno, etapas do script e card preenchido](docs/simulador.png)

> ✅ **Em produção:** mais de 50 pedidos processados automaticamente, eliminando cerca de 10 minutos de conferência manual em cada um, ou seja, mais de 8 horas de trabalho da equipe. [Detalhes](#contexto)

---

## O problema

Num fluxo acadêmico no Pipefy, alunos de pós-graduação enviam pedidos de registro de produtos educacionais por um formulário público. A equipe que recebe o aviso **"Novo pedido de produção"** precisava saber **quem é o aluno e de qual turma**, mas:

- **Não dava para pôr uma lista de alunos no formulário público.** Qualquer pessoa veria nomes e dados de todos, o que fere a LGPD.
- **Pedir que o aluno digite nome e turma** gera erro de digitação e turma escrita de dez jeitos diferentes.
- **A base oficial de alunos não podia ser alterada** pelo pipe, só consultada.

## A solução

O aluno informa só o **CPF**. O resto acontece no servidor:

```mermaid
sequenceDiagram
    autonumber
    actor Aluno
    participant F as Formulário público
    participant P as Pipefy
    participant S as Apps Script
    participant B as Base de alunos<br/>(planilha privada)
    participant E as Equipe

    Aluno->>F: Envia pedido com CPF
    F->>P: Card criado
    P->>S: Automação "requisição HTTP" (card_id + chave secreta)
    S->>P: Lê o card (API GraphQL)
    S->>S: Valida o CPF
    S->>B: Busca nome e turma
    B-->>S: Só o registro daquele CPF
    S->>P: Grava nome e turma no card
    S->>P: Grava status_busca por último
    P->>E: E-mail "Novo pedido" com nome e turma
```

O pulo do gato está na **ordem**: o e-mail não dispara quando o card é criado, e sim quando o campo `status_busca` é preenchido. Assim ele nunca sai com nome e turma em branco.

| Situação | O que o script grava | O que acontece no pipe |
|---|---|---|
| CPF encontrado | nome, turma e **Aluno identificado** | E-mail "Novo pedido" para a equipe |
| CPF fora da base | **CPF não encontrado na base** | E-mail pedindo conferência manual |
| CPF inválido | **CPF inválido** | Mesmo tratamento, sem consultar a base |

## Cuidados que fazem diferença em produção

- 🔐 **Service Account, não token pessoal:** o Pipefy descontinuou o Personal Access Token para integrações novas. O token OAuth fica em cache até perto de expirar e é renovado sozinho quando a API devolve 401.
- 🗝️ **Segredos fora do código:** credenciais, ID da base e chave do webhook ficam em *Propriedades do script*.
- 🚪 **Só o pipe entra:** o app da Web recusa qualquer chamada sem a chave secreta.
- ♻️ **Idempotência:** o Pipefy pode disparar a mesma automação duas vezes. O script usa `LockService` e confere se o card já foi processado antes de gravar qualquer coisa.
- 🙈 **Log sem dado pessoal:** os logs mostram o CPF mascarado (`000.***.***-91`), nunca inteiro.
- 🔎 **Base nunca exposta:** a consulta devolve só nome e turma daquele CPF, e o formulário público não tem acesso a mais nada.
- 🧮 **CPF que vira número:** quando a planilha transforma `000.000.001-91` em `191`, o script recompõe os zeros à esquerda antes de comparar.

## Estrutura

```
apps-script/
  Pipefy.gs     cliente GraphQL: token com cache, ler card, atualizar campo
  BuscaCpf.gs   doPost (entrada do Pipefy), processamento e busca na base
  Cpf.gs        validar, normalizar e mascarar CPF (funções puras)
  Testes.gs     testar conexão, base e um card de teste pelo editor
tests/          testes automáticos em Node, rodando no GitHub Actions
exemplos/       base fictícia, corpo da requisição HTTP e template de e-mail
demo/           simulador interativo (usa o mesmo Cpf.gs)
```

## Testes

Os testes rodam no Node, trocando Pipefy e Google por simulações, e cobrem:

- validação, normalização e máscara de CPF;
- caminho feliz, com a ordem das gravações (status por último);
- idempotência, em que a segunda chamada não grava nada;
- CPF fora da base e CPF inválido;
- recusa de chamadas sem a chave.

```bash
npm test
```

## Como instalar

1. **Pipefy:** crie uma *Service Account* (Admin → Service Accounts) e **adicione-a como membro do pipe**. No formulário, deixe o campo de CPF. Na fase, crie os campos `nome_do_aluno`, `turma_do_aluno` e `status_busca`.
2. **Base:** numa planilha privada, crie a aba `Alunos` com as colunas `cpf`, `nome` e `turma` (veja [`exemplos/alunos-ficticios.csv`](exemplos/alunos-ficticios.csv)).
3. **Apps Script:** crie um projeto em [script.new](https://script.new), cole os arquivos de `apps-script/` e defina as propriedades `PIPEFY_CLIENT_ID`, `PIPEFY_CLIENT_SECRET`, `BASE_ALUNOS_ID` e `WEBHOOK_KEY`. Ajuste os `field_id` em `CAMPOS`, no topo de `BuscaCpf.gs`.
4. Rode `testarConexao` e `testarBuscaNaBase` pelo editor.
5. **Implante** como app da Web (executar como você, acesso: qualquer pessoa) e copie a URL.
6. **Automação no Pipefy:** *Quando um card for criado* → *Fazer uma requisição HTTP* → `POST` para `URL_DO_APP?key=SUA_CHAVE`, com o corpo de [`exemplos/requisicao-http-pipefy.json`](exemplos/requisicao-http-pipefy.json).
7. **E-mails:** crie as automações *Quando o campo status_busca for atualizado* usando o [template de exemplo](exemplos/email-novo-pedido.md).

## Contexto

Esta integração **roda em produção** num pipe real de registro de produtos educacionais de um programa de mestrado, no qual sou o administrador. Hoje, todo pedido novo chega para a equipe já com nome e turma do aluno, sem ninguém precisar consultar a base à mão.

| Resultado | |
|---|---|
| Pedidos processados automaticamente | **mais de 50** |
| Tempo de conferência manual eliminado | **~10 min por pedido** |
| Tempo economizado até agora | **mais de 8 horas** de trabalho da equipe |

Esta versão pública é uma reescrita genérica do mesmo desenho, com **dados fictícios**: os CPFs de exemplo (`000.000.00X-XX`) são válidos só no cálculo e não pertencem a ninguém.

---

Feito por [Jerônimo](https://github.com/jjlosmak) · automação de processos e IA aplicada
