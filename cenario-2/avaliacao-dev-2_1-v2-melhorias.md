# Avaliação do Exercício Dev 2.1 — Configuração de MCP Servers (v2)

---

## Resumo

Entregável excelente, com evolução visível em relação à versão anterior. O mapeamento de necessidades agora inclui reflexão conceitual sobre tools vs resources, as referências a ADRs do cenário 1 estão integradas organicamente no texto, a evidência de execução cobre todos os 5 servers (incluindo memory e everything), e a análise de riscos foi expandida com um 5º risco operacional relevante. O documento demonstra domínio conceitual maduro de MCP, pensamento crítico consistente e forte rastreabilidade com o projeto NovaTech. As oportunidades de melhoria restantes são refinamentos menores que separam um trabalho muito bom de um trabalho impecável.

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|-------|---------------|
| D1 — Domínio Conceitual | 3 | A seção "Reflexão: Tools vs Resources" demonstra compreensão profunda do protocolo — não apenas sabe usar os servers, mas entende as implicações arquiteturais de expor dados como tools vs resources e propõe evolução futura (server de domínio `novatech-docs-server`). A observação de que o `everything` é o único que expõe as 3 primitivas mostra visão do espectro completo do MCP. A lista detalhada das tools do everything (com nomes reais da v2.0.0) reforça que houve exploração real. |
| D2 — Uso de Ferramentas | 3 | Cinco evidências de execução cobrindo todos os servers configurados. Script `mcp-test.mjs` próprio via JSON-RPC/stdio. O memory server agora tem evidência de criação de entidade com dados de domínio reais (cliente Gold com SLAs corretos) e consulta via `search_nodes` + `read_graph`. O everything tem `tools/list`, `resources/list` e `prompts/list` documentados. O risco 4 agora mostra output real de `get-env` (sanitizado), eliminando a linguagem condicional da v1. |
| D3 — Qualidade do Entregável | 3 | Documento completo, coeso e bem organizado em 4 tarefas. O `mcp.json` é válido e coerente. Diagramas, tabelas-resumo e visualização de escopos facilitam a navegação. As referências a ADRs estão integradas naturalmente nos blocos `>` sem quebrar o fluxo. A tabela-resumo agora inclui nota de rodapé sobre evolução para resources. A consistência de formato entre riscos foi mantida. |
| D4 — Pensamento Crítico | 3 | Julgamento próprio demonstrado em múltiplos pontos: separação em dois filesystem servers (divergindo do Anexo C com justificativa), nota técnica sobre ausência de `--read-only`, decisão pragmática de aceitar tools hoje com visão de migrar para resources, Risco 5 (context pollution) conectando MCP com context budget da ADR-0002, e o princípio geral sobre amplificadores de capacidade. A mitigação "evolução para resources" no Risco 1 demonstra que o pensamento conceitual da Tarefa 1 não ficou isolado — permeia as decisões práticas. |
| D5 — Aplicabilidade ao Projeto | 3 | Referências explícitas a ADR-0002 (context budget nos chunks), ADR-0003 (documentos contraditórios coexistindo de propósito) e seed de ADR-0001 a 0004 no memory. Os 5 documentos da NovaTech são referenciados por código (POL-001, PROC-042, etc.). Os chunks do Anexo B são usados como gabarito nas evidências. A menção ao context budget de ~8K tokens no escopo do `filesystem-novatech-docs` conecta infraestrutura MCP com decisão arquitetural de produto. |

**Score do exercício: 3.0**

---

## Verificação de Artefatos Machine-Readable

O `mcp.json` é JSON válido e sintaticamente correto. As regras sugeridas para AGENTS.md nas mitigações são prescritivas e acionáveis (ex: *"Todo commit por agente DEVE ser em branch `agent/*`"*, *"Entidades `business_rule` requerem confirmação humana"*). As mitigações técnicas (chmod, pre-commit hook, branch protection) são executáveis sem ambiguidade. A seção "Enforcement da convenção read-only (3 camadas)" é um mini-artefato machine-readable por si só.

---

## Pontos Fortes

1. **Integração conceito-prática.** A reflexão sobre tools vs resources não fica isolada — ela reaparece na justificativa dos dois filesystem servers, na nota de rodapé da tabela-resumo, no diagrama, e como mitigação de longo prazo no Risco 1. Isso demonstra que o conceito foi internalizado, não apenas adicionado.

2. **Evidência abrangente.** Cobrir 5 servers com evidências reais (incluindo memory com entidade de domínio válida e everything com as 3 primitivas) vai além do que o enunciado pede. A validação contra o gabarito do Anexo B nas duas consultas de chunk mostra rigor.

3. **Cadeia de rastreabilidade ADR → escopo → risco.** ADR-0003 justifica a coexistência das PROC-042 em `docs/novatech/`, que justifica o escopo read-only do `filesystem-novatech-docs`, que justifica o Risco 1, que tem mitigação técnica + convencional. A cadeia é completa e auditável.

---

## Classificação

**Score: 3.0 → Aprovado com distinção (2.5–3.0)**

---

## Tópicos da Trilha para Reforço

Nenhum. O entregável demonstra domínio dos tópicos MCP, SDD (referências ao context budget e specs) e integração com AGENTS.md.

---

## Oportunidades de Refinamento (não impactam o score, mas elevam a qualidade)

As sugestões abaixo são polimentos para um entregável que já está completo. Nenhuma delas mudaria o score — são para quem quer ir além.

---

### Refinamento 1 — Demonstrar relações no memory (não apenas entidades)

**Situação atual:** A evidência (d) mostra `create_entities` e `search_nodes`/`read_graph`, o que é suficiente. Porém, o memory server se diferencia de um key-value store justamente pelas **relações** entre entidades — e essa capacidade não foi demonstrada.

**Sugestão:** Adicionar uma segunda entidade e uma relação na evidência (d), mostrando o aspecto de *grafo* do knowledge graph.

```markdown
### Criação de relação entre entidades

**Request:**
```json
{"method":"tools/call","params":{"name":"create_entities","arguments":{
  "entities": [{
    "name": "sla_gold_chamado_geral",
    "entityType": "business_rule",
    "observations": [
      "Resposta em até 2h úteis, resolução em até 24h úteis",
      "Fonte: SLA-2024-B"
    ]
  }]
}}}
```

```json
{"method":"tools/call","params":{"name":"create_relations","arguments":{
  "relations": [{
    "from": "cliente_gold",
    "to": "sla_gold_chamado_geral",
    "relationType": "tem_sla"
  }]
}}}
```

**read_graph** agora retorna entidades **e** relações — demonstrando que
o memory server é um grafo, não apenas um dicionário.
```

---

### Refinamento 2 — Mencionar o ciclo de vida dos servers

**Situação atual:** O documento menciona que o `everything` deve ser removido após a fase de estruturação, mas não discute o ciclo de vida dos demais servers — especificamente, o que muda quando o projeto avança para integração com Azure.

**Sugestão:** Adicionar uma breve nota (5-8 linhas) ao final da Tarefa 1 ou da Tarefa 2, antes ou depois da tabela-resumo.

```markdown
## Evolução dos servers entre fases do projeto

| Fase | Ação |
|------|------|
| Estruturação (atual) | 4 servers ativos + everything para aprendizado |
| Implementação | Remover everything. Manter os 4 de produção. |
| Integração com Azure | Avaliar adição de server para Azure AI Search (se houver reference server disponível) para que o agente consulte o índice real em vez de simular via filesystem |
| Produção | Considerar substituir filesystem-novatech-docs por server de domínio que exponha resources (evolução discutida na reflexão Tools vs Resources) |

Esta tabela torna explícito que o `mcp.json` é um artefato vivo
que evolui com o projeto — não é configurado uma vez e esquecido.
```

---

### Refinamento 3 — Mencionar o `docs/onboarding.md` no escopo

**Situação atual:** O Anexo C lista `docs/onboarding.md` como parte do repositório. Ele não está incluído no escopo de nenhum filesystem server, nem aparece na tabela "O que ficou de fora". Um novo membro do time que consulte o `mcp.json` não terá acesso ao guia de onboarding via agente.

**Sugestão:** Adicionar uma linha na tabela "O que ficou de fora" ou incluir `./docs/onboarding.md` no `filesystem-dev`.

```markdown
| `./docs/onboarding.md` | O guia de onboarding vive na raiz de `docs/`, fora dos 
subdiretórios expostos (`adr/`, `runbooks/`). Pode ser incluído no `filesystem-dev` se 
o time quiser que agentes o consultem para entender o projeto. Omitido por ora porque 
o onboarding é um documento para humanos, não input para geração de código. |
```

---

### Refinamento 4 — Quantificar o Risco 5 com um exemplo concreto

**Situação atual:** O Risco 5 (poluição de contexto) descreve o problema e propõe mitigações, mas — diferentemente dos Riscos 1-4 — não tem uma reprodução com dados reais. Isso quebra levemente o padrão estabelecido pelo cabeçalho da Tarefa 4 ("todos os riscos foram reproduzidos ao vivo").

**Sugestão:** Adicionar uma reprodução breve mostrando quantos tokens um `list_directory` recursivo consumiria vs uma leitura direcionada.

```markdown
### Reprodução

```
tools/call → list_directory  { path: "./src" }
  Resposta: 42 entradas (diretórios + arquivos) — ~1.200 tokens de contexto consumidos
  para uma listagem que o agente nem sempre precisa.

tools/call → read_text_file  { path: "./src/functions/query/handler.ts" }
  Resposta: ~180 linhas — ~2.400 tokens consumidos.

Se o agente listar e ler todos os arquivos de src/ antes de implementar uma task em
query/handler.ts, consumiria ~15.000 tokens de contexto apenas em exploração —
quase o dobro do context budget de chunks da ADR-0002 (~8K).
```
```

---

### Refinamento 5 — Pequenos ajustes de coesão textual

**5a.** Na visão geral (linha 14), o texto diz "quatro reference servers locais e gratuitos", o que é tecnicamente correto (4 pacotes distintos), mas o `mcp.json` tem 5 entradas. Uma nota entre parênteses eliminaria a ambiguidade: "quatro reference servers locais e gratuitos (em cinco instâncias — o filesystem roda em duas com escopos distintos)".

**5b.** O Risco 3 (memory poisoning) agora inclui "Seed de ADRs" como mitigação, o que é ótimo e conecta com a nota na seção do memory na Tarefa 1. Porém, a mitigação recomendada lista 3 itens ("versionamento + segregação + seed") enquanto os Riscos 1, 2, 4 e 5 listam no máximo 2. Não é um problema, mas padronizar a profundidade da recomendação final daria consistência visual.

**5c.** O diagrama ASCII (linhas 170-195) agora mostra "tools + resources + prompts" ao lado do everything, o que é uma adição boa. Porém, ficou levemente desalinhado visualmente com os outros boxes. Se quiser polir, alinhar o texto à direita do box do everything.

---

## Comparação v1 → v2

| Aspecto | v1 | v2 | Mudança |
|---------|----|----|---------|
| Referências a ADRs | Nenhuma explícita | ADR-0002, ADR-0003 e seed de ADR-0001-0004 integrados | D5: 2→3 |
| Tools vs Resources | Não abordado | Seção dedicada + referências cruzadas em 4 pontos do documento | D1: 2→3 |
| Evidências de execução | 3 servers (filesystem, git) | 5 servers (filesystem, git, memory, everything) | D2: manteve 3, mais robusto |
| Riscos identificados | 4 | 5 (adicionou context pollution) | D4: manteve 3, mais completo |
| Risco 4 (everything/env) | Linguagem condicional ("exporia") | Output real sanitizado | Consistência melhorada |
| Everything server | Descrição breve | Tools, resources e prompts listados com nomes específicos | D1 reforçado |
| Evolução para resources | Não mencionada | Presente como mitigação no Risco 1 e nota na tabela-resumo | Coesão conceitual |
| **Score** | **2.6** | **3.0** | **+0.4** |
