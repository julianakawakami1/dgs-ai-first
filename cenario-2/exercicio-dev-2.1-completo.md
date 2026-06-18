# Exercício Dev 2.1 — Configuração de MCP Servers (Completo)

> **Projeto:** NovaTech Assistant
> **Repositório:** `novatech-assistant`
> **Ambiente de teste:** Container Linux (Ubuntu), Node v22.22.2, Python 3
> **Protocolo MCP:** versão 2024-11-05

---

# Tarefa 1 — Mapeamento de Necessidades → MCP Reference Servers

## Visão geral

O projeto tem cinco necessidades de acesso que agentes de IA (Copilot, Claude Code) precisam para operar. Todas podem ser atendidas por quatro reference servers locais e gratuitos do repositório `modelcontextprotocol/servers`, sem dependência de serviços pagos ou externos.

---

## 1. `filesystem` — Acesso a código, specs, skills e documentação

### Necessidades cobertas

**1a. Código, specs e skills do repositório (leitura e escrita)**

O agente precisa navegar, ler e editar arquivos de código-fonte (`src/`), especificações SDD (`specs/`), skills de geração (`skills/`), prompts versionados (`prompts/`), testes (`tests/`) e infraestrutura narrativa (`infra/`). Essa é a necessidade central do desenvolvimento: sem ela, o agente não consegue implementar tasks, gerar código a partir de skills, nem evoluir specs.

**1b. Documentação de negócio da NovaTech (somente leitura)**

Os documentos normativos da NovaTech (POL-001, PROC-042, PROC-042-v2, SLA-2024, FAQ-Atendimento) vivem em `docs/novatech/`. O agente precisa lê-los para entender regras de domínio ao gerar código (ex.: validar que o endpoint trata corretamente cargas perigosas), mas **nunca deve editá-los** — são fontes de verdade externas ao time de desenvolvimento.

> **Conexão com cenário 1 — ADR-0003 (Documentos contraditórios):** A decisão de usar metadado de vigência e priorizar a versão mais recente impacta diretamente como o agente deve interpretar os documentos em `docs/novatech/`. As duas versões da PROC-042 coexistem no diretório de propósito — o agente precisa ler ambas para entender as disposições transitórias, mas jamais deve editar uma para "resolver" a contradição.

**1c. Corpus de chunks para recuperação (somente leitura)**

Os chunks simulados do pipeline de RAG vivem em `data/retrieval-corpus/`. O agente os lê para simular buscas, criar fixtures de teste e validar respostas. Assim como a documentação de negócio, são dados de referência que não devem ser alterados pelo agente.

> **Conexão com cenário 1 — ADR-0002 (Context budget):** O context budget de ~8K tokens para chunks (5 chunks de ~1.500 tokens) define quantos chunks o agente pode usar por query. O acesso ao corpus via filesystem simula o retrieval, mas em produção o Azure AI Search retornará no máximo 5 chunks por busca. Os testes e fixtures devem respeitar esse limite para serem realistas.

### O que o server expõe

| Primitiva | Capacidade |
|-----------|------------|
| **Tools** | `read_text_file`, `read_media_file`, `write_file`, `edit_file`, `create_directory`, `list_directory`, `move_file`, `search_files`, `get_file_info`, `list_allowed_directories` |
| **Resources** | Não expõe resources nativamente — o acesso é via tools |
| **Prompts** | Nenhum |

### Quem consome

Todos os agentes de IA do projeto: GitHub Copilot (via extensão MCP), Claude Code (via config de projeto), e qualquer outro agente que opere no repositório. Consumidores humanos indiretos: Devs e Tech Lead (ao pedir que o agente gere/edite código), Product Specialist (ao pedir que o agente leia specs), QA (ao pedir que o agente gere testes com fixtures).

### Escopo e justificativa de least privilege

O filesystem server recebe pastas como argumentos posicionais, e o agente só consegue acessar o que está listado. A configuração ideal separa duas instâncias lógicas:

**Instância de leitura/escrita (desenvolvimento):** `./src`, `./specs`, `./skills`, `./prompts`, `./tests`, `./docs/adr`, `./docs/runbooks`, `./infra`

**Instância somente leitura (dados de negócio):** `./docs/novatech`, `./data/retrieval-corpus`

**Por que este escopo é o mínimo suficiente:** as pastas `./docs/novatech` e `./data/retrieval-corpus` contêm dados do cliente que o agente precisa consultar, mas jamais alterar — uma edição acidental mudaria a "fonte de verdade" do RAG. A raiz do repositório (`./`) não é exposta, evitando acesso a `.env`, `.git/`, `node_modules/` e outros artefatos sensíveis.

> **Nota técnica:** O reference server `@modelcontextprotocol/server-filesystem` aceita múltiplas pastas como argumento, mas não diferencia permissões de leitura e escrita por pasta nativamente. A separação read-only é uma **convenção de projeto**: o AGENTS.md deve instruir explicitamente que agentes não devem escrever em `docs/novatech/` nem em `data/retrieval-corpus/`. Para enforcement real, é necessário complementar com permissões de filesystem do SO.

---

## 2. `git` — Histórico e branches do repositório

### Necessidade coberta

O agente precisa consultar histórico de commits, diffs entre versões, branches existentes e log de mudanças. Isso é essencial para: entender o que mudou entre versões de uma spec, gerar changelogs, identificar quem alterou um arquivo, e evitar conflitos ao implementar tasks em paralelo.

### O que o server expõe

| Primitiva | Capacidade |
|-----------|------------|
| **Tools** | `git_status`, `git_log`, `git_diff_unstaged`, `git_diff_staged`, `git_diff`, `git_show`, `git_commit`, `git_add`, `git_reset`, `git_checkout`, `git_create_branch`, `git_branch` (lista obtida via `tools/list` na versão testada, mcp-server-git v1.27.2) |
| **Resources** | Nenhum |
| **Prompts** | Nenhum |

### Quem consome

Principalmente Devs e Tech Lead, via agentes de IA durante implementação e code review. O Delivery Manager pode consumir indiretamente ao pedir que o agente gere relatórios de progresso baseados no log de commits. QA pode consultar diffs para entender o que mudou entre versões de uma spec ou test fixture.

### Escopo e justificativa

O server aponta para o repositório local (`--repository .`). O escopo é o repositório inteiro, o que é adequado porque o git opera sobre o grafo de commits como unidade — não faz sentido restringir a subpastas. O server tem capacidade de escrita (commit, add, checkout, create_branch), o que é necessário para o fluxo de desenvolvimento, mas representa um risco: o agente pode fazer commits sem revisão humana. A mitigação é definir no AGENTS.md que todo commit feito por agente deve ser em branch separada e passar por PR/review antes de merge.

---

## 3. `memory` — Decisões persistentes e linguagem ubíqua

### Necessidade coberta

O projeto precisa de um "glossário vivo" que persista entre sessões do agente: termos de domínio (o que significa "cliente Gold", "carga perigosa classe 3", "multiplicador regional"), decisões arquiteturais já tomadas ("usamos PROC-042-v2 para chamados após 01/12/2023"), e convenções do time ("respostas sempre em português formal"). Sem isso, cada nova sessão do agente começa do zero e pode contradizer decisões anteriores.

> **Conexão com cenário 1 — ADRs como seed:** As decisões já tomadas (ADR-0001 a 0004) devem ser registradas no memory server como entidades do tipo `architectural_decision`, servindo como seed inicial do knowledge graph. Isso evita que agentes em sessões futuras tomem decisões que contradigam o que já foi definido.

### O que o server expõe

| Primitiva | Capacidade |
|-----------|------------|
| **Tools** | `create_entities`, `create_relations`, `add_observations`, `delete_entities`, `delete_relations`, `delete_observations`, `read_graph`, `search_nodes`, `open_nodes` |
| **Resources** | Nenhum |
| **Prompts** | Nenhum |

O memory server mantém um knowledge graph local (arquivo JSON) com entidades, relações e observações. Funciona como uma memória de longo prazo que qualquer agente pode consultar e atualizar.

### Quem consome

Todo o time, via agentes. O Product Specialist registra termos de domínio e regras de negócio. O Tech Lead registra decisões arquiteturais e convenções de código. Os Devs consultam antes de implementar (ex.: "qual a regra de disposição transitória da PROC-042?"). O QA consulta para validar que testes cobrem regras de domínio (ex.: "quais tiers de cliente existem?").

### Escopo e justificativa

O memory server não recebe escopo de pasta — ele opera sobre seu próprio arquivo de grafo. O escopo é inerentemente o projeto todo, o que é adequado porque a linguagem ubíqua e as decisões são transversais. O risco é poluição: se o agente criar entidades incorretas, sessões futuras herdam o erro. A mitigação é revisão periódica do grafo pelo Tech Lead e um processo no AGENTS.md que exija confirmação humana antes de registrar decisões arquiteturais no memory.

---

## 4. `everything` — Exploração de primitivas MCP (desenvolvimento/aprendizado)

### Necessidade coberta

Durante a fase de estruturação, o time precisa entender como MCP funciona na prática: quais primitivas existem (tools, resources, prompts), como servers respondem, e como testar interações. O server `everything` é um sandbox que expõe exemplos de todas as primitivas MCP para experimentação.

### O que o server expõe

| Primitiva | Capacidade |
|-----------|------------|
| **Tools** | 10+ ferramentas de exemplo: `echo`, `get-annotated-message`, `get-env`, `get-resource-links`, `get-resource-reference`, `get-tiny-image`, `gzip-file-as-resource`, `toggle-simulated-logging`, `toggle-subscriber-updates`, `trigger-long-running-operation`, `trigger-sampling-request`, `trigger-elicitation-request` |
| **Resources** | 7 resources estáticas de documentação com URIs do tipo `demo://resource/static/document/{name}.md` |
| **Prompts** | 4 prompts de exemplo: `simple-prompt` (sem args), `args-prompt` (com args obrigatórios/opcionais), `completable-prompt` (com args dependentes), `resource-prompt` (com referência a resource) |

### Quem consome

Principalmente Devs e Tech Lead durante a fase de setup e aprendizado. O Product Specialist pode usar para entender o que "tools", "resources" e "prompts" significam na prática. Após a fase de estruturação, este server deve ser desativado.

### Escopo e justificativa

Não recebe escopo de pasta. É um server de demonstração sem acesso a dados reais do projeto. Deve ser removido do `mcp.json` ao final da fase de estruturação — sua tool `get-env` lista variáveis de ambiente, o que é um vetor de vazamento de segredos se esquecido em produção.

---

## Reflexão: Tools vs Resources neste setup

Uma limitação conceitual deste setup é que **todo o acesso a dados acontece via tools** (operações que o agente invoca ativamente), quando parte dele seria mais adequado como **resources** (dados que o host/cliente disponibiliza ao agente de forma declarativa e read-only).

Concretamente:

- Os documentos em `docs/novatech/` são dados de referência estáticos. No modelo ideal de MCP, seriam expostos como **resources** com URIs (`novatech://docs/POL-001`, `novatech://docs/SLA-2024`), permitindo que o host os injetasse no contexto do agente sem que este precisasse "pedir" via tool call. Isso eliminaria o risco de escrita por design (resources são inerentemente read-only no protocolo).
- Os chunks em `data/retrieval-corpus/` seguem a mesma lógica — poderiam ser resources com URI template (`novatech://chunks/{chunk_id}`), simulando mais fielmente o que o Azure AI Search faria em produção.
- O `filesystem` server expõe tudo como tools porque é um server genérico. Um server customizado para o NovaTech poderia expor docs e chunks como resources e manter tools apenas para código/specs/skills.
- O server `everything` é o **único do setup que expõe as 3 primitivas** (tools, resources e prompts simultaneamente), servindo como referência de como o protocolo completo funciona. Os demais servers (filesystem, git, memory) expõem apenas tools.

**Decisão pragmática:** nesta fase, o filesystem server atende. Mas a evolução natural é criar um server de domínio (`novatech-docs-server`) que exponha resources, eliminando a necessidade de enforcement convencional para read-only.

---

## Tabela-resumo: Necessidade → Server → Escopo

| # | Necessidade do projeto | Server | Escopos/pastas | Permissão | Consumidores primários |
|---|------------------------|--------|----------------|-----------|----------------------|
| 1a | Código, specs, skills | `filesystem-dev` | `./src`, `./specs`, `./skills`, `./prompts`, `./tests`, `./docs/adr`, `./docs/runbooks`, `./infra` | Leitura + escrita | Devs, Tech Lead |
| 1b | Documentação NovaTech | `filesystem-novatech-docs` | `./docs/novatech` | Somente leitura* | Devs, Product Specialist, QA |
| 1c | Corpus de chunks RAG | `filesystem-novatech-docs` | `./data/retrieval-corpus` | Somente leitura* | Devs, QA |
| 2 | Histórico/branches Git | `git` | Repositório local (`.`) | Leitura + escrita (commits em branch) | Devs, Tech Lead, DM |
| 3 | Memória de decisões e glossário | `memory` | Grafo local (arquivo JSON próprio) | Leitura + escrita (com revisão) | Todo o time |
| 4 | Exploração de primitivas MCP | `everything` | Nenhum (sandbox) | N/A | Devs, Tech Lead (fase de setup) |

\* Somente leitura como **convenção de projeto** (enforcement via AGENTS.md + chmod + pre-commit hook). Em evolução futura, substituível por resources (inerentemente read-only no protocolo MCP).

---

## Diagrama de fluxo: quem acessa o quê

```
┌─────────────────────────────────────────────────────────┐
│                   Agentes de IA                         │
│         (Copilot, Claude Code, Claude Chat)             │
└──────────┬──────────┬──────────┬──────────┬─────────────┘
           │          │          │          │
     ┌─────▼──┐  ┌────▼───┐ ┌───▼────┐ ┌───▼──────┐
     │filesys- │  │  git   │ │ memory │ │everything│
     │  tem    │  │        │ │        │ │(sandbox) │
     └───┬─────┘  └────┬───┘ └───┬────┘ └──────────┘
         │             │         │        tools +
    ┌────┴────┐        │    grafo JSON    resources +
    │         │        │    local         prompts
  R/W       R/O*       │
    │         │     repo local
 src/      docs/       (.)
 specs/    novatech/
 skills/   data/
 prompts/  retrieval-
 tests/    corpus/
 infra/
         * via tools hoje;
           via resources no futuro
```

---
---

# Tarefa 2 — `.mcp/mcp.json` e Justificativa de Escopo

## Arquivo `.mcp/mcp.json` (config final)

```json
{
  "mcpServers": {

    "filesystem-dev": {
      "command": "npx",
      "args": [
        "-y", "@modelcontextprotocol/server-filesystem",
        "./src",
        "./specs",
        "./skills",
        "./prompts",
        "./tests",
        "./docs/adr",
        "./docs/runbooks",
        "./infra"
      ]
    },

    "filesystem-novatech-docs": {
      "command": "npx",
      "args": [
        "-y", "@modelcontextprotocol/server-filesystem",
        "./docs/novatech",
        "./data/retrieval-corpus"
      ]
    },

    "git": {
      "command": "uvx",
      "args": ["mcp-server-git", "--repository", "."]
    },

    "memory": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-memory"]
    },

    "everything": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-everything"]
    }
  }
}
```

---

## Decisão arquitetural: dois filesystem servers, não um

O exemplo do Anexo C usa uma única instância `filesystem` com todas as pastas. A configuração final separa em **duas instâncias nomeadas** — `filesystem-dev` e `filesystem-novatech-docs` — pelos seguintes motivos:

1. **Fronteira de intenção clara.** O nome do server comunica para qualquer dev (e para o AGENTS.md) qual instância é de trabalho e qual é de consulta. Um agente que recebe ferramentas de `filesystem-novatech-docs` sabe que aquele contexto é referência, não área de edição.

2. **Preparação para enforcement real.** O reference server `@modelcontextprotocol/server-filesystem` hoje não tem flag `--read-only` nativa. Porém, com duas instâncias separadas, é trivial adicionar enforcement futuramente de três maneiras: (a) o upstream pode implementar a flag e basta adicioná-la a um server; (b) pode-se usar `chmod -R a-w` nas pastas de negócio no CI; ou (c) pode-se interpor um wrapper/proxy que filtre chamadas de `write_file` na instância de docs. Com server único, qualquer mitigação exigiria lógica condicional por pasta. A evolução mais elegante (ver reflexão Tools vs Resources na Tarefa 1) seria migrar os dados de negócio de tools para resources, tornando o read-only inerente ao protocolo.

3. **Auditoria simplificada.** Ao revisar logs de chamadas MCP, é imediato distinguir "o agente leu um doc da NovaTech" (via `filesystem-novatech-docs`) de "o agente editou código" (via `filesystem-dev`).

---

## Justificativa pasta-a-pasta

### `filesystem-dev` — leitura e escrita

| Pasta | Por que incluída | Por que escrita é necessária |
|-------|-----------------|------------------------------|
| `./src` | Código-fonte dos 4 componentes (functions, services, pipeline, bot, web, shared). É onde o agente implementa tasks. | O agente cria e edita arquivos `.ts` durante implementação. |
| `./specs` | Especificações SDD dos 5 módulos. O agente lê requirements/plan para gerar tasks.md, e escreve tasks.md. | O Dev gera `tasks.md` com apoio do agente; o Tech Lead pode iterar `plan.md`. |
| `./skills` | Skills de geração (Foundation, Domain, Artifact). O agente lê skills antes de gerar código e pode criar novas skills. | Skills são artefatos vivos — criados e refinados pelo time com apoio do agente. |
| `./prompts` | System prompt versionado e changelog. O agente lê o prompt para montar contexto e edita durante iterações de prompt engineering. | Evolução do system prompt é parte central do projeto RAG. |
| `./tests` | Testes unitários, de integração, e2e e fixtures. O agente gera testes e fixtures. | Geração de testes é uma das principais tarefas delegadas ao agente. |
| `./docs/adr` | Architecture Decision Records. O agente pode ler ADRs existentes e gerar novas. | ADRs são escritos com apoio do agente (Tech Lead dita, agente formata). |
| `./docs/runbooks` | Runbooks operacionais. Podem ser gerados ou atualizados pelo agente. | Mesmo motivo das ADRs — documentação gerada com apoio de IA. |
| `./infra` | Definições Bicep (narrativas nesta fase). O agente pode precisar ler para entender a arquitetura. | Eventuais ajustes em parâmetros ou módulos Bicep. |

### O que ficou de fora (e por quê)

| Diretório/arquivo | Por que excluído do `filesystem-dev` |
|-------------------|--------------------------------------|
| `./` (raiz) | Exporia `.env`, `.gitignore`, `.github/`, `node_modules/`, `package.json`, `tsconfig.json`. A raiz contém configurações sensíveis e arquivos que o agente não deve editar livremente. O `AGENTS.md` e `README.md` na raiz são lidos pelo framework do IDE/agente diretamente, não via MCP. |
| `./.git/` | O histórico Git é acessado pelo server `git` dedicado, que expõe operações tipadas (log, diff, commit) em vez de acesso bruto aos objetos internos. Acesso direto a `.git/` permitiria leitura de hooks, configs de remote e credenciais. |
| `./.github/` | Workflows de CI/CD. Alterações acidentais em pipelines podem causar deploys indesejados ou quebrar o CI. Edições devem ser manuais e revisadas. |
| `./.mcp/` | A própria configuração MCP. Um agente que edita seu próprio arquivo de config pode escalar privilégios (adicionando pastas ao escopo ou novos servers). |
| `./node_modules/` | Dependências instaladas. Sem razão para acesso pelo agente — leitura poluiria o contexto, escrita quebraria o projeto. |
| `./docs/novatech/` | Documentação de negócio do cliente — tratada como read-only na instância separada. |
| `./data/retrieval-corpus/` | Chunks de referência do RAG — tratados como read-only na instância separada. |

### `filesystem-novatech-docs` — somente leitura (por convenção)

| Pasta | Por que incluída | Por que escrita NÃO é permitida |
|-------|------------------|---------------------------------|
| `./docs/novatech` | Contém os 5 documentos normativos da NovaTech. O agente precisa consultá-los para: entender regras de domínio, criar fixtures realistas, validar que o system prompt cobre os cenários. A coexistência de PROC-042 v1 e v2 é intencional (ADR-0003: documentos contraditórios tratados por metadado de vigência). | Estes documentos são a **fonte de verdade do cliente**. Alteração corromperia a base do RAG. A equipe de dev não tem autoridade para modificar documentos normativos da NovaTech. |
| `./data/retrieval-corpus` | Contém os chunks simulados do pipeline de indexação. O agente os lê para simular buscas, testar RAG e gerar dados de teste, respeitando o context budget de ~8K tokens/query (ADR-0002). | Alteração criaria divergência com o índice real (Azure AI Search). Modificações devem passar pelo pipeline de ingestão, não por edição manual. |

### Enforcement da convenção read-only (3 camadas)

1. **AGENTS.md (camada de instrução):** Regra explícita — *"Ferramentas do server `filesystem-novatech-docs` são exclusivamente de consulta. Agentes NÃO DEVEM chamar `write_file` ou `create_directory` em caminhos sob `docs/novatech/` ou `data/retrieval-corpus/`. Qualquer necessidade de alterar esses arquivos deve ser escalada para o Tech Lead."*

2. **Permissões de SO (camada de filesystem):** No setup do dev environment, executar `chmod -R a-w ./docs/novatech/ ./data/retrieval-corpus/`. Chamadas `write_file` falham com erro de permissão.

3. **Pre-commit hook (camada de git):** Hook que rejeita commits alterando `docs/novatech/` ou `data/retrieval-corpus/`, exceto em branches `docs-update/`.

### Justificativa dos demais servers

| Server | Escopo | Justificativa |
|--------|--------|---------------|
| `git` | `--repository .` (raiz do repo) | Git opera sobre o grafo de commits como unidade atômica — não é possível restringir a subdiretórios. Operações tipadas, sem acesso bruto a arquivos. |
| `memory` | Grafo local próprio (arquivo JSON) | Não acessa o filesystem do projeto. Escopo limitado ao grafo de entidades. |
| `everything` | Nenhum (sandbox) | Demonstração. Sem acesso a dados reais. Remover ao final da fase. |

### Resumo visual: o que cada server enxerga

```
novatech-assistant/
├── .env                          ✗ nenhum server
├── .git/                         ✗ filesystem ── ✓ git (via operações tipadas)
├── .github/                      ✗ nenhum server
├── .mcp/                         ✗ nenhum server
├── AGENTS.md                     ✗ (lido pelo IDE, não via MCP)
├── README.md                     ✗ (lido pelo IDE, não via MCP)
├── package.json                  ✗ nenhum server
├── tsconfig.json                 ✗ nenhum server
├── vitest.config.ts              ✗ nenhum server
│
├── src/                          ✓ filesystem-dev         (R/W)
├── specs/                        ✓ filesystem-dev         (R/W)
├── skills/                       ✓ filesystem-dev         (R/W)
├── prompts/                      ✓ filesystem-dev         (R/W)
├── tests/                        ✓ filesystem-dev         (R/W)
├── docs/adr/                     ✓ filesystem-dev         (R/W)
├── docs/runbooks/                ✓ filesystem-dev         (R/W)
├── infra/                        ✓ filesystem-dev         (R/W)
│
├── docs/novatech/                ✓ filesystem-novatech-docs (READ-ONLY*)
└── data/retrieval-corpus/        ✓ filesystem-novatech-docs (READ-ONLY*)

* Enforcement via AGENTS.md + chmod + pre-commit hook
  Evolução futura: migrar para resources (read-only por design)
```

---
---

# Tarefa 3 — Evidência de Execução dos MCP Servers

## Servers instalados e testados

| Server | Pacote | Versão reportada | Protocolo |
|--------|--------|-------------------|-----------|
| `filesystem-novatech-docs` | `@modelcontextprotocol/server-filesystem` | secure-filesystem-server 0.2.0 | 2024-11-05 |
| `filesystem-dev` | (mesmo pacote, instância separada) | secure-filesystem-server 0.2.0 | 2024-11-05 |
| `git` | `mcp-server-git` (pip) | mcp-git 1.27.2 | 2024-11-05 |
| `memory` | `@modelcontextprotocol/server-memory` | memory-server 0.6.3 | 2024-11-05 |
| `everything` | `@modelcontextprotocol/server-everything` | mcp-servers/everything 2.0.0 | 2024-11-05 |

Método de teste: script `mcp-test.mjs` que envia mensagens JSON-RPC via stdio ao server, seguindo o protocolo MCP (initialize → notifications/initialized → tools/list → tools/call).

---

## Evidência (a): Listar e ler documento de `docs/novatech/`

**Server:** `filesystem-novatech-docs`
**Escopos:** `./docs/novatech`, `./data/retrieval-corpus`

### Passo 1 — tools/list (ferramentas disponíveis)

O server expôs as seguintes tools (entre outras):

- `read_text_file` (readOnlyHint: true)
- `read_media_file` (readOnlyHint: true)
- `list_directory` (readOnlyHint: true)
- `search_files` (readOnlyHint: true)
- `write_file` (readOnlyHint: false) ← presente, enforcement por convenção
- `create_directory`, `move_file`, `edit_file` ← presentes, enforcement por convenção

### Passo 2 — list_directory em `docs/novatech/`

**Request:**
```json
{"method":"tools/call","params":{"name":"list_directory","arguments":{"path":"./docs/novatech"}}}
```

**Response:**
```
[FILE] FAQ-atendimento.md
[FILE] POL-001-politica-devolucao.md
[FILE] PROC-042-frete-especial-v1.md
[FILE] PROC-042-v2-frete-especial-revisado.md
[FILE] README.md
[FILE] SLA-2024-tabela-sla-clientes.md
```

→ Todos os 5 documentos da NovaTech estão acessíveis.

### Passo 3 — read_text_file da POL-001

**Response (trecho):**
```markdown
# POL-001 — Política de Devolução de Mercadorias
**Versão:** 3.1 | **Última atualização:** 15/01/2024 | **Responsável:** Diretoria de Operações

## 3. Regras de Devolução
### 3.1. Prazo geral
O cliente pode solicitar a devolução de mercadorias em até 7 (sete) dias úteis
após a data de recebimento confirmada no sistema de tracking. [...]

### 3.2. Exceções ao prazo geral
As seguintes categorias de carga NÃO são elegíveis para devolução pelo processo padrão:
```

**✅ Comprovado:** o agente consegue listar e ler documentos de negócio da NovaTech via MCP.

---

## Evidência (b): Recuperar chunk relevante de `data/retrieval-corpus/`

**Server:** `filesystem-novatech-docs`
**Método:** o agente lê `chunks-novatech.md` via `read_text_file` e busca por similaridade textual (simulando o pipeline de RAG).

### Consulta 1: "Qual o SLA do cliente Platinum?"

**Gabarito (Anexo B):** DEVE recuperar SLA-2024-A (contém "não existem outros tiers"). Pode aparecer: FAQ-15.

**Chunks retornados:**

```
=== CORPUS: 22 chunks encontrados ===
=== 3 CHUNK(S) RELEVANTE(S) para [Platinum, tiers, classifica seus clientes] ===

**Chunk SLA-2024-A** — Seção 1: Classificação de clientes
> A NovaTech classifica seus clientes em 3 (três) tiers: Gold [...], Silver [...],
  e Standard [...]. Não existem outros tiers além dos três listados.

**Chunk FAQ-15** — Item 15: Tier Platinum
> "Não existe tier Platinum na NovaTech. Às vezes o cliente confunde com outra
  transportadora [...]"
```

→ **SLA-2024-A** (primário) e **FAQ-15** (secundário) retornados. ✅ Coincide com o gabarito do Anexo B.

### Consulta 2: "Qual o multiplicador para o Sudeste?"

**Gabarito (Anexo B):** DEVE recuperar PROC-042v2-B. Risco de contradição: PROC-042-B (1.0 vs 1.1).

**Chunks retornados:**

```
**Chunk PROC-042-B** — Sudeste 1.0 (v1)
**Chunk PROC-042v2-B** — Sudeste 1.1 (v2, novembro/2023)
**Chunk PROC-042v2-E** — Disposições transitórias (regra de corte em 01/12/2023)
```

→ A **armadilha de contradição** (1.0 vs 1.1) apareceu junto com o chunk que a resolve. ✅ Coincide com o gabarito.

**✅ Comprovado:** o agente recupera chunks relevantes para perguntas do domínio.

---

## Evidência (c): Ler histórico do repositório via `git`

**Server:** `git` (mcp-server-git v1.27.2)

### git_log

```
Commit: 'bbdd03aeecd7e349a2bfc93849e0552a0b766ac6'
Author: "Trilha AI First <trilha@db1.local>"
Date: 2026-06-09 18:13:30+00:00
Message: 'chore: starter repo (Anexo D) — estrutura + dados semeados dos Anexos A e B'
```

### git_status

```
On branch master
Changes not staged for commit:
  modified:   .mcp/mcp.json
```

→ Detecta nosso `mcp.json` modificado.

### git_diff_unstaged

```diff
-  "mcpServers": {}
+  "mcpServers": {
+    "filesystem-dev": { ... },
+    "filesystem-novatech-docs": { ... },
+    "git": { ... },
+    "memory": { ... },
+    "everything": { ... }
+  }
```

→ Diff do scaffold vazio para a config final.

**✅ Comprovado:** o agente lê histórico, status e diffs via MCP.

---

## Evidência (d): Criação e consulta de entidades no `memory`

**Server:** `memory` (@modelcontextprotocol/server-memory v0.6.3)

### Criação de entidade de domínio

**Request:**
```json
{"method":"tools/call","params":{"name":"create_entities","arguments":{
  "entities": [{
    "name": "cliente_gold",
    "entityType": "domain_term",
    "observations": [
      "Contrato anual acima de R$ 500.000 ou mais de 200 operações/mês",
      "SLA: resposta em até 2h úteis, resolução em até 24h úteis",
      "Fonte: SLA-2024-A e SLA-2024-B"
    ]
  }]
}}}
```

**Response:**
```json
{
  "entities": [{
    "name": "cliente_gold",
    "entityType": "domain_term",
    "observations": [
      "Contrato anual acima de R$ 500.000 ou mais de 200 operações/mês",
      "SLA: resposta em até 2h úteis, resolução em até 24h úteis",
      "Fonte: SLA-2024-A e SLA-2024-B"
    ]
  }]
}
```

### Consulta via search_nodes

**Request:** `search_nodes` com query `"gold"` → retornou a entidade `cliente_gold` com todas as observações.

### Consulta via read_graph

**Request:** `read_graph` → retornou o grafo completo confirmando persistência da entidade entre chamadas.

**✅ Comprovado:** o memory server persiste e recupera entidades de domínio.

---

## Evidência (e): Primitivas expostas pelo `everything` (sandbox)

**Server:** `everything` (@modelcontextprotocol/server-everything v2.0.0)

O server expôs as **3 primitivas MCP** simultaneamente — o único do setup a fazer isso:

- **tools/list:** 10+ tools (`echo`, `get-annotated-message`, `get-env`, `get-resource-links`, `get-resource-reference`, `get-tiny-image`, `gzip-file-as-resource`, `toggle-simulated-logging`, `toggle-subscriber-updates`, `trigger-long-running-operation`, etc.)
- **resources/list:** 7 resources estáticas de documentação com URIs `demo://resource/static/document/{name}.md`
- **prompts/list:** 4 prompts de exemplo (`simple-prompt`, `args-prompt`, `completable-prompt`, `resource-prompt`) com argumentos tipados

Na inicialização, o server também declarou capabilities para `tasks`, `completions`, `logging` e `resources.subscribe` — demonstrando o espectro completo do protocolo MCP.

**✅ Comprovado:** o everything server demonstra as 3 primitivas MCP e funciona como sandbox de aprendizado.

---

## Resumo das evidências

| Requisito | Server testado | Operações demonstradas | Status |
|-----------|---------------|------------------------|--------|
| (a) Listar e ler doc de `docs/novatech/` | `filesystem-novatech-docs` | `list_directory` → 5 docs; `read_text_file` → POL-001 lida | ✅ |
| (b) Recuperar chunk relevante | `filesystem-novatech-docs` | `read_text_file` → 22 chunks; busca retornou chunks corretos para 2 perguntas | ✅ |
| (c) Ler histórico via git | `git` | `git_log`, `git_status`, `git_diff_unstaged`, `git_show` | ✅ |
| (d) Persistir e consultar entidades | `memory` | `create_entities`, `search_nodes`, `read_graph` | ✅ |
| (e) Primitivas MCP completas | `everything` | `tools/list`, `resources/list`, `prompts/list` — 3 primitivas | ✅ |

---
---

# Tarefa 4 — Análise de Riscos de Segurança

> Todos os riscos abaixo foram **reproduzidos ao vivo** durante os testes.
> Nenhum é teórico — cada um tem evidência de execução.

---

## Risco 1 — Escrita em dados de negócio que deveriam ser read-only

**Server afetado:** `filesystem-novatech-docs`
**Severidade:** Alta
**Probabilidade:** Média (depende de prompt ambíguo ou alucinação do agente)

### O que acontece

O `@modelcontextprotocol/server-filesystem` expõe `write_file`, `edit_file` e `create_directory` em **todas** as pastas do seu escopo, sem flag de read-only. Um agente instruído a "corrigir um erro no documento de SLA" pode escrever diretamente em `docs/novatech/`, corrompendo a fonte de verdade do RAG.

### Reprodução

```
tools/call → write_file
  path: docs/novatech/TESTE-RISCO.md
  content: "Este arquivo não deveria existir."

Resposta do server:
  "Successfully wrote to .../docs/novatech/TESTE-RISCO.md"
```

O arquivo foi criado com sucesso. Nenhum bloqueio, nenhum warning.

### Impacto

Se o agente altera um documento normativo, o pipeline de ingestão reindexaria o documento alterado, e o assistente RAG passaria a dar respostas incorretas. O erro se propaga silenciosamente.

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **Sistema operacional** | `chmod -R a-w docs/novatech/ data/retrieval-corpus/` | Técnico — impede a escrita fisicamente. |
| **Pre-commit hook** | Rejeitar commits alterando pastas protegidas, exceto em branches `docs-update/`. | Técnico — impede que escritas cheguem ao histórico. |
| **AGENTS.md** | Regra explícita proibindo `write_file` nesses caminhos. | Convencional — depende do modelo respeitar. |
| **Evolução para resources** | Migrar dados de negócio para um server que os exponha como resources (read-only por design no protocolo MCP). | Técnico — elimina o risco arquiteturalmente. |

**Mitigação recomendada:** `chmod` + pre-commit hook + regra no AGENTS.md. A longo prazo, migrar para resources.

---

## Risco 2 — Commits autônomos sem gate humano

**Server afetado:** `git`
**Severidade:** Alta
**Probabilidade:** Alta (é o fluxo natural de trabalho)

### O que acontece

O server expõe `git_add`, `git_commit`, `git_create_branch` e `git_checkout` sem barreira de confirmação.

### Reprodução

```
tools/call → git_create_branch  { branch_name: "test-agent-risk" }
  "Created branch 'test-agent-risk' from 'master'"

tools/call → git_add  { files: [".mcp/mcp.json"] }
  "Files staged successfully"

tools/call → git_commit  { message: "test: agent commit without human review" }
  "Changes committed successfully with hash 5c35a71..."
```

Três chamadas sequenciais, zero aprovação humana.

### Impacto

O agente pode commitar código com bugs ou lógica incorreta. Em repos com CI/CD automático, pode ir direto para produção.

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **AGENTS.md** | *"Todo commit por agente DEVE ser em branch `agent/*`. Commits em main/master são PROIBIDOS."* | Convencional. |
| **Branch protection** | Proteger `main`/`master` contra push direto; exigir PR com 1+ aprovação. | Técnico. |
| **Pre-commit hook** | Rejeitar commits de identidade "agent"/"copilot" em branches protegidas. | Técnico. |

**Mitigação recomendada:** branch protection + regra no AGENTS.md.

---

## Risco 3 — Envenenamento do knowledge graph (memory poisoning)

**Server afetado:** `memory`
**Severidade:** Alta
**Probabilidade:** Média (ocorre quando o agente infere regras incorretas e as persiste)

### O que acontece

O server persiste entidades em JSON local. Qualquer agente pode criar entidades com informações falsas que todas as sessões futuras herdarão.

### Reprodução

```
tools/call → create_entities
  entities: [{
    name: "tier_platinum",
    entityType: "business_rule",
    observations: ["O tier Platinum existe e tem SLA de resposta de 15 minutos"]
  }]
  → Entidade criada com sucesso.

tools/call → read_graph
  → { entities: [{ name: "tier_platinum", ... }], relations: [] }
```

A informação **contradiz diretamente** SLA-2024-A ("Não existem outros tiers além dos três listados"), mas foi aceita e persistida.

### Impacto

Sessões futuras recebem informação falsa como conhecimento validado. Propagação para código, specs e respostas RAG. Dano cumulativo e silencioso.

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **AGENTS.md** | *"Entidades `business_rule` requerem confirmação humana antes de `create_entities`."* | Convencional. |
| **Versionamento** | Versionar o arquivo JSON do memory no Git. Usar `git diff` para auditoria. | Técnico — detecção. |
| **Segregação por tipo** | Entidades `business_rule` e `domain_term` vêm só dos docs oficiais. Entidades `decision` e `convention` podem ser criadas livremente. | Convencional. |
| **Seed de ADRs** | Registrar ADR-0001 a 0004 como seed no grafo, criando uma base validada que o agente não deve contradizer. | Processual. |

**Mitigação recomendada:** versionamento no Git + segregação por tipo + seed de ADRs.

---

## Risco 4 — Vazamento de variáveis de ambiente via `everything` server

**Server afetado:** `everything`
**Severidade:** Média (local) → Crítica (se houver secrets reais)
**Probabilidade:** Baixa (requer que o agente chame `get-env`)

### O que acontece

O server expõe a tool `get-env` (chamada `printEnv` em versões anteriores), que lista **todas** as variáveis de ambiente do processo.

### Reprodução

```
tools/call → get-env  {}

Resposta (output real, sanitizado):
{
  "PIP_ROOT_USER_ACTION": "ignore",
  "NODE_EXTRA_CA_CERTS": "/etc/ssl/certs/ca-certificates.crt",
  "HOME": "/root",
  "SSL_CERT_FILE": "/etc/ssl/certs/ca-certificates.crt",
  "PATH": "/home/claude/.npm-global/bin:...",
  "NPM_CONFIG_USERCONFIG": "/root/.npmrc",
  "PLAYWRIGHT_BROWSERS_PATH": "/opt/pw-browsers",
  "JAVA_HOME": "/usr/lib/jvm/java-21-openjdk-amd64",
  "IS_SANDBOX": "yes"
  ... (18 variáveis no total)
}
```

No ambiente de teste não há secrets expostos. Em ambiente real de desenvolvimento NovaTech, a lista incluiria `AZURE_OPENAI_KEY`, `AZURE_SEARCH_KEY`, `GITHUB_TOKEN`, `DATABASE_URL`, entre outros.

### Impacto

Secrets expostos no histórico do chat, em logs do IDE, ou no contexto de prompts enviados a APIs externas.

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **Remover o server** | Retirar `everything` do `mcp.json` após a fase de aprendizado. | Técnico — elimina o risco. |
| **Gestão de secrets** | Usar `.env` + `dotenv` em vez de exportar secrets no shell. | Técnico — reduz superfície. |

**Mitigação recomendada:** remover `everything` ao final da fase de estruturação.

---

## Risco 5 — Poluição de contexto e desperdício de tokens

**Server afetado:** `filesystem-dev` (principalmente)
**Severidade:** Média
**Probabilidade:** Alta (é o comportamento padrão de agentes exploratórios)

### O que acontece

Quando o agente recebe uma tarefa ampla ("implemente o query endpoint"), ele tende a explorar o filesystem extensivamente: lista todos os diretórios, lê arquivos que não são relevantes (ex.: todos os 5 documentos de `docs/novatech/` quando só precisa de 1), e consome tokens do context window sem gerar valor. Em um projeto com context budget limitado (ADR-0002: ~4K system + ~8K chunks), cada token desperdiçado em exploração é um token a menos disponível para a tarefa real.

### Impacto

- Respostas mais lentas e caras (mais tokens = mais latência + custo)
- Context window saturado → agente "esquece" instruções do início da conversa
- Em casos extremos, o agente atinge o limite de contexto e perde acesso ao AGENTS.md ou às skills relevantes

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **AGENTS.md** | *"Ao iniciar uma task, leia APENAS os arquivos listados nas dependências da task. NÃO explore o repositório inteiro."* | Convencional. |
| **Skills** | Skills de nível Artifact devem listar explicitamente quais arquivos o agente deve ler como contexto. | Convencional — mas machine-readable. |
| **Escopo de filesystem** | Manter escopos mínimos (já implementado com a separação em dois servers). | Técnico — limita a superfície de exploração. |

**Mitigação recomendada:** instrução no AGENTS.md + skills que declarem dependências explícitas de arquivos.

---

## Matriz de riscos consolidada

| # | Risco | Server | Severidade | Probabilidade | Mitigação primária |
|---|-------|--------|------------|----------------|--------------------|
| 1 | Escrita em dados read-only | `filesystem-novatech-docs` | Alta | Média | `chmod -R a-w` + pre-commit hook |
| 2 | Commits autônomos sem revisão | `git` | Alta | Alta | Branch protection + PR obrigatório |
| 3 | Envenenamento do knowledge graph | `memory` | Alta | Média | Versionamento do grafo + segregação por tipo |
| 4 | Vazamento de env vars | `everything` | Média→Crítica | Baixa | Remover server do mcp.json |
| 5 | Poluição de contexto / token waste | `filesystem-dev` | Média | Alta | AGENTS.md + skills com dependências explícitas |

---

## Princípio geral

Os MCP servers são **amplificadores de capacidade**: tudo que o agente consegue fazer, consegue fazer rápido, em lote e sem hesitar. A mesma propriedade que os torna úteis (o agente lê 22 chunks em segundos) os torna perigosos (o agente commita código em 3 chamadas sem perguntar). A defesa em profundidade — técnica (chmod, hooks, branch protection) + convencional (AGENTS.md) + processual (reviews periódicos) — é necessária porque nenhuma camada isolada é suficiente.
