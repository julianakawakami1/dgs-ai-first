# Avaliação do Exercício Dev 2.1 — Configuração de MCP Servers

---

## Resumo

Entregável de alta qualidade, com mapeamento detalhado de necessidades, `mcp.json` bem estruturado, evidência real de execução dos servers e análise de riscos com reprodução ao vivo. O trabalho demonstra domínio conceitual sólido de MCP, pensamento crítico sobre segurança e forte conexão com o projeto NovaTech. As oportunidades de melhoria concentram-se em nuances conceituais (tools vs resources), conexão mais explícita com decisões do cenário 1 (ADRs), e pequenos ajustes de prescritividade.

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|-------|---------------|
| D1 — Domínio Conceitual | 2 | Conceitos MCP corretos e aplicados ao projeto. Porém, a distinção entre tools e resources é superficial — o entregável nota que o filesystem "não expõe resources nativamente" mas não aprofunda o que isso significa para o design (ex: se os docs de negócio fossem expostos como resources em vez de tools, o acesso seria inerentemente read-only). O memory server também tem resources potenciais que não foram explorados. |
| D2 — Uso de Ferramentas | 3 | Evidência real e detalhada de execução. Script `mcp-test.mjs` próprio com JSON-RPC via stdio. Servers instalados com versões reportadas. Três evidências concretas: listagem/leitura de docs, recuperação de chunks com validação contra gabarito do Anexo B, e operações git (log, status, diff, show). A evidência de riscos também foi reproduzida ao vivo (write em pasta read-only, commit autônomo, memory poisoning). |
| D3 — Qualidade do Entregável | 3 | Documento completo, bem organizado em 4 tarefas claras. O `mcp.json` é sintaticamente correto e coerente com o mapeamento. Diagramas ASCII, tabelas-resumo e visualização "o que cada server enxerga" facilitam a leitura. Justificativas pasta-a-pasta são detalhadas. A análise de riscos tem formato consistente (reprodução, impacto, mitigações em camadas). |
| D4 — Pensamento Crítico | 3 | Demonstra julgamento próprio em vários pontos: decisão de separar em dois filesystem servers (divergindo do Anexo C), nota técnica sobre a limitação do server que não tem flag `--read-only`, identificação de que AGENTS.md sozinho é insuficiente para enforcement, e o princípio geral final sobre "amplificadores de capacidade". A análise de memory poisoning usando o tier Platinum como exemplo é particularmente boa — conecta diretamente com as armadilhas do Anexo B. |
| D5 — Aplicabilidade ao Projeto | 2 | Fortemente conectado ao NovaTech (documentos específicos, chunks do Anexo B, linguagem de domínio). Porém, as referências às ADRs do cenário 1 são escassas — o entregável não menciona ADR-0002 (context budget) nem ADR-0003 (documentos contraditórios) de forma explícita no mapeamento ou na justificativa de escopos, sendo que essas decisões impactam diretamente como o agente deve consumir os chunks. |

**Score do exercício: 2.6**

---

## Verificação de Artefatos Machine-Readable

O `mcp.json` é machine-readable por definição (JSON válido). As justificativas e análises de risco são documentos para consumo humano, o que é adequado para este exercício. As regras sugeridas para AGENTS.md dentro das mitigações são prescritivas e bem formuladas (ex: *"Todo commit por agente DEVE ser em branch `agent/*`"*).

---

## Pontos Fortes

1. **Evidência de execução excepcional.** Não se limitou a mostrar que os servers funcionam — validou chunks contra o gabarito do Anexo B, detectou a armadilha de contradição PROC-042 vs v2, e reproduziu cada risco de segurança ao vivo com comandos e respostas reais.

2. **Decisão arquitetural fundamentada de dois filesystem servers.** A separação `filesystem-dev` / `filesystem-novatech-docs` vai além do pedido do exercício, com três justificativas concretas (fronteira de intenção, preparação para enforcement, auditoria). A nota técnica reconhecendo que o server não tem `--read-only` nativo mostra honestidade técnica.

3. **Análise de riscos com profundidade em camadas.** Cada risco tem reprodução, impacto, tabela de mitigações com enforcement real vs convencional, e recomendação. O princípio geral final sintetiza bem a filosofia de defesa em profundidade.

---

## Pontos de Melhoria

As seções abaixo detalham cada melhoria sugerida, com texto proposto que pode ser inserido diretamente no entregável.

---

### Melhoria 1 — Aprofundar a distinção tools vs resources (impacto em D1)

**Problema:** O entregável anota que os servers "não expõem resources nativamente" mas não explora as implicações disso para o design. A distinção tools/resources é um conceito central de MCP avaliado neste exercício.

**Onde inserir:** Na seção de cada server, após a tabela de primitivas, ou em uma nova seção dedicada.

**Texto sugerido para adicionar ao final da Tarefa 1 (antes da tabela-resumo):**

```markdown
## Reflexão: Tools vs Resources neste setup

Uma limitação conceitual deste setup é que **todo o acesso a dados acontece via tools** 
(operações que o agente invoca ativamente), quando parte dele seria mais adequado como 
**resources** (dados que o host/cliente disponibiliza ao agente de forma declarativa e read-only).

Concretamente:
- Os documentos em `docs/novatech/` são dados de referência estáticos. No modelo ideal de 
  MCP, seriam expostos como **resources** com URIs (`novatech://docs/POL-001`, 
  `novatech://docs/SLA-2024`), permitindo que o host os injetasse no contexto do agente 
  sem que este precisasse "pedir" via tool call. Isso eliminaria o risco de escrita por design 
  (resources são inerentemente read-only no protocolo).
- Os chunks em `data/retrieval-corpus/` seguem a mesma lógica — poderiam ser resources com 
  URI template (`novatech://chunks/{chunk_id}`), simulando mais fielmente o que o Azure AI 
  Search faria em produção.
- O `filesystem` server expõe tudo como tools porque é um server genérico. Um server customizado 
  para o NovaTech poderia expor docs e chunks como resources e manter tools apenas para 
  código/specs/skills.

**Decisão pragmática:** nesta fase, o filesystem server atende. Mas a evolução natural é 
criar um server de domínio (`novatech-docs-server`) que exponha resources, eliminando a 
necessidade de enforcement convencional para read-only.
```

---

### Melhoria 2 — Referenciar ADRs do cenário 1 explicitamente (impacto em D5)

**Problema:** O enunciado pede conexão com decisões anteriores, e os critérios de avaliação penalizam D5 quando ADRs são ignoradas. O entregável menciona o projeto NovaTech em detalhe mas não referencia ADR-0002 (context budget) nem ADR-0003 (documentos contraditórios), que impactam diretamente o escopo dos servers.

**Onde inserir:** Na justificativa do `filesystem-novatech-docs` e na necessidade do memory server.

**Texto sugerido para adicionar na seção 1b (documentação de negócio):**

```markdown
> **Conexão com cenário 1 — ADR-0003 (Documentos contraditórios):** A decisão de usar 
> metadado de vigência e priorizar a versão mais recente impacta diretamente como o agente 
> deve interpretar os documentos em `docs/novatech/`. As duas versões da PROC-042 
> coexistem no diretório de propósito — o agente precisa ler ambas para entender 
> as disposições transitórias, mas jamais deve editar uma para "resolver" a contradição.
```

**Texto sugerido para adicionar na seção 1c (corpus de chunks):**

```markdown
> **Conexão com cenário 1 — ADR-0002 (Context budget):** O context budget de ~8K tokens 
> para chunks (5 chunks de ~1.500 tokens) define quantos chunks o agente pode usar por 
> query. O acesso ao corpus via filesystem simula o retrieval, mas em produção o Azure AI 
> Search retornará no máximo 5 chunks por busca. Os testes e fixtures devem respeitar 
> esse limite para serem realistas.
```

**Texto sugerido para adicionar na seção do memory server:**

```markdown
> **Conexão com cenário 1 — ADRs como seed:** As decisões já tomadas (ADR-0001 a 0004) 
> devem ser registradas no memory server como entidades do tipo `architectural_decision`, 
> servindo como seed inicial do knowledge graph. Isso evita que agentes em sessões 
> futuras tomem decisões que contradigam o que já foi definido.
```

---

### Melhoria 3 — Adicionar cenário de teste para o memory server (impacto em D2)

**Problema:** A Tarefa 3 demonstra evidências para filesystem e git, mas não mostra execução do memory server. Embora o enunciado peça explicitamente apenas (a) doc, (b) chunk e (c) git, demonstrar o memory fortalece o entregável e é coerente com o fato de que os riscos da Tarefa 4 incluem memory poisoning (que só pode ser reproduzido com o server ativo).

**Onde inserir:** Na Tarefa 3, como "Evidência (d)" adicional.

**Texto sugerido:**

```markdown
## Evidência (d): Criação e consulta de entidades no `memory`

**Server:** `memory` (@modelcontextprotocol/server-memory v0.6.3)

### Criação de entidade de domínio

**Request:**
\```json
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
\```

### Consulta via search_nodes

**Request:**
\```json
{"method":"tools/call","params":{"name":"search_nodes","arguments":{"query":"gold"}}}
\```

**Response:** entidade `cliente_gold` retornada com todas as observações.

### Consulta via read_graph

**Request:**
\```json
{"method":"tools/call","params":{"name":"read_graph","arguments":{}}}
\```

**Response:** grafo contendo a entidade criada, confirmando persistência.

**✅ Comprovado:** o memory server persiste e recupera entidades de domínio entre chamadas.
```

---

### Melhoria 4 — Mencionar o `everything` server na evidência de execução

**Problema:** O `everything` server é mapeado na Tarefa 1 e tem risco identificado na Tarefa 4 (printEnv), mas não aparece na Tarefa 3 (evidências). Uma breve demonstração mostrando as primitivas que ele expõe (tools, resources E prompts — o único server que expõe as três) reforçaria D1.

**Onde inserir:** Na Tarefa 3, como "Evidência (e)" ou nota breve.

**Texto sugerido:**

```markdown
## Evidência (e): Primitivas expostas pelo `everything` (sandbox)

**Server:** `everything` (@modelcontextprotocol/server-everything)

O server expõe as 3 primitivas MCP simultaneamente:
- **tools/list:** 7 tools (echo, add, longRunningOperation, sampleLLM, getTinyImage, 
  printEnv, annotatedMessage)
- **resources/list:** resources estáticas de exemplo com URIs e templates
- **prompts/list:** prompts de exemplo com argumentos tipados

Este é o único server do setup que expõe **resources** e **prompts**, servindo como 
referência para entender o protocolo completo. Na prática do projeto, os demais 
servers (filesystem, git, memory) expõem apenas tools.

**✅ Comprovado:** o everything server demonstra as 3 primitivas MCP e é útil como 
sandbox de aprendizado.
```

---

### Melhoria 5 — Adicionar risco de context pollution / token waste (impacto em D4)

**Problema:** A análise de riscos cobre 4 riscos excelentes, mas nenhum aborda o risco operacional mais comum no dia-a-dia: o agente consumindo tokens lendo arquivos desnecessários ou listando diretórios grandes. Isso conecta com a ADR-0002 (context budget) e mostra visão prática.

**Onde inserir:** Na Tarefa 4, como Risco 5.

**Texto sugerido:**

```markdown
## Risco 5 — Poluição de contexto e desperdício de tokens

**Server afetado:** `filesystem-dev` (principalmente)
**Severidade:** Média
**Probabilidade:** Alta (é o comportamento padrão de agentes exploratórios)

### O que acontece

Quando o agente recebe uma tarefa ampla ("implemente o query endpoint"), ele tende a 
explorar o filesystem extensivamente: lista todos os diretórios, lê arquivos que não 
são relevantes (ex: todos os 5 documentos de `docs/novatech/` quando só precisa de 1), 
e consome tokens do context window sem gerar valor. Em um projeto com context budget 
limitado (ADR-0002: ~4K system + ~8K chunks), cada token desperdiçado em exploração 
é um token a menos disponível para a tarefa real.

### Impacto

- Respostas mais lentas e caras (mais tokens = mais latência + custo)
- Context window saturado → agente "esquece" instruções do início da conversa
- Em casos extremos, o agente atinge o limite de contexto e perde acesso ao 
  AGENTS.md ou às skills relevantes

### Mitigações

| Camada | Ação | Enforcement |
|--------|------|-------------|
| **AGENTS.md** | *"Ao iniciar uma task, leia APENAS os arquivos listados nas dependências da task. NÃO explore o repositório inteiro."* | Convencional. |
| **Skills** | Skills de nível Artifact devem listar explicitamente quais arquivos o agente deve ler como contexto. | Convencional — mas machine-readable. |
| **Escopo de filesystem** | Manter escopos mínimos (já implementado com a separação em dois servers). | Técnico — limita a superfície de exploração. |

**Mitigação recomendada:** instrução no AGENTS.md + skills que declarem dependências 
explícitas de arquivos.
```

---

### Melhoria 6 — Pequenos ajustes de forma e completude

**6a. Tabela de tools do git server — verificar se a lista é exaustiva.**
O entregável lista 11 tools para o git server. Dependendo da versão do `mcp-server-git`, podem existir mais (ex: `git_list_branches`, `git_list_tags`). Sugestão: adicionar nota de que a lista foi obtida via `tools/list` na versão testada (v1.27.2).

**6b. Seção "Quem consome" — padronizar entre servers.**
Nos servers filesystem e git, há detalhamento de consumidores por papel. No memory e everything, a seção é mais curta. Padronizar a profundidade.

**6c. Risco 4 (everything/printEnv) — a evidência diz "exporia" em vez de mostrar.**
Os riscos 1, 2 e 3 têm reprodução real com request/response. O risco 4 usa linguagem condicional ("exporia 18 variáveis"). Se possível, incluir o output real (sanitizado) para manter consistência.

---

## Classificação

**Score: 2.6 → Aprovado com distinção (2.5–3.0)**

O entregável atende todos os requisitos do exercício com qualidade acima da média. As melhorias sugeridas elevariam o score para ~2.8, principalmente pela conexão explícita com ADRs (D5: 2→3) e aprofundamento em tools vs resources (D1: 2→3).

---

## Tópicos da Trilha para Reforço

Nenhum tópico requer reforço urgente. Sugestões de aprofundamento opcional:

- **MCP — primitivas Resources e Prompts:** o entregável demonstra forte domínio de Tools mas pouca exploração de Resources (dados declarativos read-only) e Prompts (templates de interação). Revisar a spec MCP para entender como Resources poderiam substituir o enforcement convencional de read-only.
- **Conexão entre fases (cenário 1 → cenário 2):** praticar a referência explícita a ADRs anteriores em novos artefatos, criando uma cadeia de rastreabilidade entre decisões.

---

## Priorização das Melhorias (por impacto)

| # | Melhoria | Impacto no Score | Esforço |
|---|----------|-----------------|---------|
| 2 | Referenciar ADRs do cenário 1 | Alto (D5: 2→3) | Baixo — 3 parágrafos |
| 1 | Aprofundar tools vs resources | Alto (D1: 2→3) | Médio — 1 seção nova |
| 5 | Adicionar risco de context pollution | Médio (D4 já é 3, mas reforça) | Médio — 1 risco novo |
| 3 | Evidência do memory server | Baixo (D2 já é 3, mas completa) | Baixo — 1 evidência |
| 4 | Evidência do everything server | Baixo (complementar) | Baixo — 1 nota |
| 6 | Ajustes de forma | Baixo (polimento) | Baixo |
