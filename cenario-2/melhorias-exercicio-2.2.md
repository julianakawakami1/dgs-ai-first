# Análise e Melhorias — Exercício 2.2 (Desenvolvedor)

> **Entregável:** Implementação com SDD (plan → tasks → código)
> **Avaliação baseada em:** `avaliacao-foundation.md` + `avaliacao-desenvolvedor.md`

---

## Avaliação Geral

O entregável é **sólido e bem estruturado**. Cobre os 3 requisitos (tasks.md, código implementado, revisão crítica), tem 12 tasks atômicas, código TypeScript com Zod/pino conforme exigido, 49 testes e uma revisão crítica com 4 pontos reais. Está na faixa de **Aprovado / Aprovado com distinção**, mas há pontos específicos que, se corrigidos, consolidam a nota máxima.

---

## Scores Estimados por Dimensão

| Dimensão | Score Estimado | Justificativa |
|----------|---------------|---------------|
| D1 — Domínio Conceitual | **2.5** | SDD bem aplicado, Zod, pino, context budget da ADR-0002. Falta menção mais explícita a MCP e AGENTS.md no contexto das tasks. |
| D2 — Uso de Ferramentas | **2.0** | Código claramente gerado com assistência de IA, revisão crítica documenta problemas reais. Porém, **não há evidência de iteração** (v1 → v2, prints de chat, exports do Copilot). |
| D3 — Qualidade do Entregável | **2.5** | Código completo, tipado, testado, bem organizado. Alguns gaps listados abaixo. |
| D4 — Pensamento Crítico | **2.5** | Revisão crítica com 4 pontos reais e severidades corretas. Falta um pouco mais de profundidade em 1-2 pontos. |
| D5 — Aplicabilidade ao Projeto | **2.5** | Referencia ADR-0002 (context budget), ADR-0003 (vigência), Anexo B (chunks), Anexo C (paths). Poderia conectar mais ao protótipo do cenário 1. |

**Score estimado: ~2.4** (Aprovado, próximo de distinção)

---

## Melhorias Priorizadas por Impacto

### 🔴 CRÍTICO — Sem isso, D2 pode cair para ≤ 1

#### 1. Adicionar evidência de uso real do Copilot / IA

**Problema:** A regra de corte diz: "Exercício de teste com Copilot sem evidência real de geração/avaliação → D2 ≤ 1". O entregável não inclui nenhuma evidência: sem screenshots, sem export de chat, sem transcrição de sessão com Copilot, sem diff v1→v2.

**Ação:**
- Crie um arquivo `evidencias/sessao-copilot.md` documentando a sessão de geração.
- Inclua pelo menos: o prompt usado para gerar cada módulo (ou os principais), o output original do Copilot (v1), o que você alterou (v2), e por quê.
- Se tiver exports de chat do Copilot ou do Claude, inclua-os (podem ser screenshots ou `.txt`).
- O ideal é mostrar **iteração real**: "pedi X, Copilot gerou Y, identifiquei problema Z, refinei para W".

**Impacto:** Sem isso, o avaliador pode aplicar D2 ≤ 1 e o score cai para ~1.8 (Aprovado com ressalvas). Com isso, D2 sobe para 2.5-3.0.

---

### 🟡 IMPORTANTE — Eleva de Aprovado para Distinção

#### 2. Conectar explicitamente ao cenário 1 (protótipo open-source)

**Problema:** O critério da avaliação do Dev 2.2 diz: "Conecta com cenário 1: Reconhece que protótipo open-source (Dev 1.3) validou a abordagem; agora é produção". O entregável não menciona o cenário 1 em nenhum lugar.

**Ação:**
- No `tasks.md`, adicione uma seção introdutória (2-3 frases) dizendo algo como: "Estas tasks implementam a versão de produção do query endpoint cuja abordagem RAG foi validada no protótipo open-source do exercício 1.3. As decisões de arquitetura (Azure AI Search + GPT-4o, context budget, harness de validação) foram confirmadas pelas ADRs da fase de fundamentação."
- Na `revisao-critica.md`, referência que o protótipo do cenário 1 não tinha retry/harness/logging, e agora isso está sendo adicionado para produção.

**Impacto:** D5 sobe de 2.5 para 3.0.

#### 3. Tornar a revisão crítica mais robusta (5° ponto + profundidade)

**Problema:** A avaliação pede "2+ problemas reais no código do Copilot (não inventados)". Você tem 4 pontos, o que é bom. Mas o critério para score 3 pede revisão crítica **profunda**. Alguns pontos podem ser aprofundados.

**Ações:**
- **Ponto 2 (regex de tier):** Está ótimo — alta severidade, boa análise. Mas adicione um teste concreto que falha: mostre a string "o cliente é classificado como Platinum" passando pela validação sem ser detectada. Isso prova que você realmente testou.
- **Adicionar 5° ponto — `handler.ts` expõe detalhes internos em erros `AppError`:** O handler retorna `err.message` para qualquer `AppError`. Isso significa que um `SearchError` com mensagem "Azure AI Search request failed" e `CompletionError` expõem ao cliente que você usa Azure. Em produção, erros 5xx deveriam retornar mensagem genérica (como já faz para erros desconhecidos). Severidade: Média.
- **Adicionar 6° ponto — Ausência de rate limiting / timeout no handler:** O handler não tem timeout global. Se o Azure OpenAI demorar 30s para responder, o cliente espera 30s. Em Azure Functions, o timeout padrão é 5 minutos, mas o atendente não vai esperar. Sugerir um `AbortController` com timeout de 15s.

**Impacto:** D4 sobe de 2.5 para 3.0.

#### 4. Extrair o `withRetry` duplicado (implementar o que a revisão crítica sugere)

**Problema:** A revisão crítica identifica corretamente que `withRetry` está duplicado entre `search.ts` e `completion.ts`. Mas o código entregue ainda tem a duplicação. Isso enfraquece o argumento: você identificou o problema mas não corrigiu.

**Ação:**
- Crie `src/shared/retry.ts` com a implementação genérica.
- Importe em `search.ts` e `completion.ts`.
- Adicione testes em `tests/unit/shared/retry.test.ts`.
- Na revisão crítica, mude o status do ponto 1 para "Identificado e corrigido".

**Impacto:** D3 sobe (código mais limpo) e D4 é fortalecido (demonstra que a revisão levou a ação).

---

### 🟢 RECOMENDADO — Polish para nota máxima

#### 5. Corrigir as strings de API key nos testes (implementar ponto 4 da revisão)

**Problema:** Você identificou na revisão que testes usam `"key-123"`, `"test-key"`, `"key"` como API keys falsas. Novamente, identificou mas não corrigiu.

**Ação:**
- Em todos os testes, substitua por `"FAKE-KEY-DO-NOT-USE"` ou similar.
- Isso é rápido (< 15 min) e mostra que a revisão crítica não é só teórica.

**Arquivos afetados:**
- `tests/unit/shared/config.test.ts` → `VALID_ENV.AZURE_OPENAI_API_KEY`
- `tests/unit/services/search.test.ts` → `TEST_CONFIG`
- `tests/unit/functions/query/handler.test.ts` → mock de `getConfig`

#### 6. Fixture `expected-responses.ts` — corrigir caso `carga-danificada-faq`

**Problema:** O fixture define `confidence: "medium"` para a query `carga-danificada-faq`, mas o cenário diz "Fonte é FAQ informal — sem documento normativo. Confidence deve ser low". O `validateResponse` atual retornaria `"high"` para esse caso (1 chunk, sem tier inválido, sem números desancorados, sem conflito de versão). Há inconsistência entre o que o fixture espera e o que o código produz.

**Ação:**
- Ou ajuste o `response-validator.ts` para tratar fontes do tipo FAQ com confidence reduzido (adicionando uma regra que detecta `version: "N/A"` ou `documentId` contendo "FAQ").
- Ou ajuste o fixture para refletir o comportamento real do código (e documente na revisão crítica que essa é uma limitação conhecida).

#### 7. Adicionar teste de integração real no handler

**Problema:** Os testes do `handler.test.ts` são unitários com mocks pesados (todos os serviços mockados). O critério pede "Testes de integração com mocks para Azure AI Search e Azure OpenAI (módulos internos reais, APIs externas mockadas)".

**Ação:**
- Crie `tests/integration/query-flow.test.ts` que:
  - Mocka apenas o `fetch` global (Azure APIs externas).
  - Deixa os módulos internos (`prompt-builder`, `response-validator`, `response-builder`) rodarem de verdade.
  - Testa o fluxo completo: request válido → response com sources.
  - Testa o fluxo com tier inválido → response com fallback.

**Impacto:** D3 sobe e os critérios de aceite do TASK-QE-08 ficam 100% atendidos.

#### 8. Embedding deployment separado do completion deployment

**Problema:** Em `search.ts`, a chamada de embedding usa `cfg.AZURE_OPENAI_DEPLOYMENT` (que é o deployment do GPT-4o para chat). Na prática, embeddings usam um deployment separado (ex: `text-embedding-ada-002`). O config schema não tem uma variável para o deployment de embeddings.

**Ação:**
- Adicione `AZURE_OPENAI_EMBEDDING_DEPLOYMENT` ao schema de config.
- Use esse deployment em `search.ts` na chamada de embeddings.
- Documente na revisão crítica como ponto adicional (ou no `tasks.md` como nota).

#### 9. Paths não seguem 100% o Anexo C

**Problema:** O critério diz "Código segue Anexo C: Arquivo no path correto (`/src/functions/query/`)". O handler e validator estão em `src/functions/query/`, ok. Mas `response-builder.ts` também está em `src/functions/query/` — ele é mais um service do que parte do function trigger. Além disso, o `MANIFEST.md` menciona os paths corretamente, mas vale revisar se o Anexo C do exercício original espera algo diferente.

**Ação:**
- Verifique o Anexo C original e confirme que a estrutura entregue está alinhada.
- Se houver divergência, ajuste ou justifique no `MANIFEST.md`.

#### 10. `response-builder.test.ts` importa de path errado

**Problema menor:** O import no teste é `from "../../../src/functions/query/response-builder.js"` mas o arquivo está listado em `tests/unit/services/response-builder.test.ts`. A organização dos testes sugere que é um "service", mas o código está em `functions/query/`. Não é um bug, mas é inconsistência organizacional.

**Ação:**
- Mova o teste para `tests/unit/functions/query/response-builder.test.ts`, ou
- Mova o source para `src/services/response-builder.ts` e ajuste os imports.

---

## Checklist Rápido Antes de Entregar

| # | Item | Status | Prioridade |
|---|------|--------|------------|
| 1 | Evidência de uso do Copilot (sessão, prints, v1→v2) | ❌ Falta | 🔴 Crítico |
| 2 | Referência ao cenário 1 / protótipo open-source | ❌ Falta | 🟡 Importante |
| 3 | Revisão crítica com 5+ pontos, testes que provem | ⚠️ Parcial | 🟡 Importante |
| 4 | `withRetry` extraído para shared (corrigir o que a revisão identificou) | ❌ Falta | 🟡 Importante |
| 5 | Strings de API key corrigidas nos testes | ❌ Falta | 🟢 Recomendado |
| 6 | Fixture `carga-danificada-faq` consistente com o código | ❌ Falta | 🟢 Recomendado |
| 7 | Teste de integração real no handler | ❌ Falta | 🟢 Recomendado |
| 8 | Deployment de embedding separado no config | ❌ Falta | 🟢 Recomendado |
| 9 | Tasks.md completo, tipado, com critérios verificáveis | ✅ OK | — |
| 10 | Código TypeScript + Zod + pino (sem `any` exceto em catch) | ✅ OK | — |
| 11 | 49 testes cobrindo cada task | ✅ OK | — |
| 12 | Context budget ADR-0002 respeitado | ✅ OK | — |
| 13 | Vigência de chunks (ADR-0003) implementada | ✅ OK | — |
| 14 | Harness anti-alucinação funcional | ✅ OK | — |

---

## Projeção de Score com Melhorias

| Cenário | D1 | D2 | D3 | D4 | D5 | Média |
|---------|----|----|----|----|----|----|
| **Atual (sem evidência Copilot)** | 2.5 | 1.0* | 2.5 | 2.5 | 2.5 | **2.2** |
| **Com evidência Copilot (item 1 apenas)** | 2.5 | 2.5 | 2.5 | 2.5 | 2.5 | **2.5** |
| **Com todas as melhorias 🔴+🟡** | 2.5 | 3.0 | 2.5 | 3.0 | 3.0 | **2.8** |
| **Com tudo (🔴+🟡+🟢)** | 3.0 | 3.0 | 3.0 | 3.0 | 3.0 | **3.0** |

*\* D2 ≤ 1 é regra de corte obrigatória quando não há evidência de execução real.*

> **Recomendação:** No mínimo, faça o item 1 (evidência do Copilot). Sem ele, todo o trabalho excelente de código e testes é prejudicado pela regra de corte. Com os itens 1-4, você chega confortavelmente em "Aprovado com distinção".
