# Template de e-mail: "Novo pedido de produção"

**Disparo:** automação do Pipefy, quando o campo `status_busca` é atualizado para **Aluno identificado**.
**Para:** equipe responsável · **CCO:** caixa de acompanhamento do administrador do pipe

---

**Assunto:** Novo pedido de produção: {{Título do produto}}

Olá, equipe!

Chegou um novo pedido de registro de produto educacional.

- **Aluno(a):** {{nome_do_aluno}}
- **Turma:** {{turma_do_aluno}}
- **Produto:** {{Título do produto}}
- **Tipo:** {{Tipo de produto}}

O card já está na fase **Análise inicial** do pipe.

---

> Se o status for **CPF não encontrado na base** ou **CPF inválido**, uma segunda automação envia outro e-mail pedindo conferência manual, em vez deste.
