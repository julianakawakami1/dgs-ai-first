# Exercício 2.3 (Desenvolvedor) — Entregável Completo

## Definição de Estratégia de Skills do Projeto NovaTech Assistant

---

# PARTE 1 — Árvore de Skills (Foundation → Domain → Artifact)

## 1.1 Visão geral da hierarquia

```
skills/
├── foundation/                          ← Convenções globais (TODA geração de código lê estas)
│   ├── typescript-conventions.md        ← strict mode, naming, imports, tipos, Zod
│   ├── error-handling.md                ← custom errors, logging com pino, retry pattern
│   └── project-structure.md             ← organização de pastas, exports, módulos
│
├── domain/                              ← Padrões por camada técnica
│   ├── azure-functions-endpoint.md      ← HTTP trigger, handler fino, validação, response shape
│   ├── azure-ai-search-integration.md   ← query com context budget, filtros de vigência, retry
│   ├── react-components.md              ← componentes funcionais, CSS Modules, React Query
│   └── testing-patterns.md              ← Vitest, msw, factories, arrange/act/assert
│
└── artifact/                            ← Receitas de geração completas
    ├── create-rag-endpoint.md           ← endpoint search→prompt→completion→validation
    ├── create-integration-test.md       ← teste com msw, fixtures de chunks NovaTech
    └── create-react-card.md             ← card de resposta/feedback no painel web
```

## 1.2 Catálogo detalhado

### Foundation (3 skills)

#### `typescript-conventions`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar qualquer arquivo TypeScript neste projeto" |
| **Descrição** | Convenções obrigatórias de TypeScript: strict mode, proibição de `any`, naming (camelCase para variáveis, PascalCase para tipos/interfaces, UPPER_SNAKE_CASE para constantes de módulo, kebab-case para arquivos), imports organizados em 3 blocos (node → libs → projeto), extensão `.js` em imports relativos, barrel exports via `index.ts`, tipos de domínio NovaTech centralizados em `shared/types.ts`. |
| **Criado por** | Tech Lead |
| **Consumido por** | Todos os desenvolvedores, Tech Lead, Copilot, Claude Code |
| **Frequência** | Muito alta — toda geração de código TypeScript |
| **Dependências** | Nenhuma (é a raiz) |

#### `error-handling`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar código que pode falhar, lançar erro, ou precisa de logging" |
| **Descrição** | Padrão de erros customizados herdando de `AppError` base (com `code`, `statusCode`, `isOperational`). Logging via pino (nunca `console.log`). Retry com exponential backoff para chamadas a Azure OpenAI e Azure AI Search. Erros não-operacionais causam crash controlado. |
| **Criado por** | Tech Lead |
| **Consumido por** | Desenvolvedores, Copilot, Claude Code |
| **Frequência** | Alta — todo módulo que faz I/O ou pode falhar |
| **Dependências** | `typescript-conventions` |

#### `project-structure`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando criar novo módulo, arquivo ou pasta no projeto" |
| **Descrição** | Onde cada tipo de arquivo vive: functions em `src/functions/<nome>/`, services em `src/services/`, shared em `src/shared/`, testes espelham a estrutura do src em `tests/`. Cada módulo exporta via barrel `index.ts`. Nenhum import relativo sobe mais de 2 níveis (`../../` é o máximo). |
| **Criado por** | Tech Lead |
| **Consumido por** | Desenvolvedores, Copilot, Claude Code |
| **Frequência** | Média — quando novos módulos são criados |
| **Dependências** | `typescript-conventions` |

---

### Domain (4 skills)

#### `azure-functions-endpoint`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar um endpoint HTTP com Azure Functions v4" |
| **Descrição** | Padrão de HTTP trigger: handler fino (parse → validate → delegate → respond), validação de input com Zod, response builder com shape padronizada (`{ data, sources, confidence, warnings }`), status codes corretos (200, 400, 404, 500), structured logging no handler. |
| **Criado por** | Tech Lead |
| **Consumido por** | Desenvolvedores, Copilot |
| **Frequência** | Alta — cada novo endpoint segue este padrão |
| **Dependências** | `typescript-conventions`, `error-handling`, `project-structure` |

#### `azure-ai-search-integration`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar código que interage com Azure AI Search (query ou indexação)" |
| **Descrição** | Cliente de search encapsulado em `src/services/search.ts`. Query retorna top-5 chunks respeitando context budget de ~8K tokens. Filtros por metadado de vigência (ADR-0003). Scoring profile prioriza documentos normativos sobre FAQ. Retry em 429/503. |
| **Criado por** | Desenvolvedor Sênior |
| **Consumido por** | Desenvolvedores, Copilot |
| **Frequência** | Média — poucas integrações com search, mas críticas |
| **Dependências** | `typescript-conventions`, `error-handling` |

#### `react-components`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar componente React para o painel web do NovaTech" |
| **Descrição** | Componentes funcionais com TypeScript. Props tipadas com interface (nunca `type` inline). Estado com hooks nativos (useState, useReducer). Data fetching com React Query. Sem CSS-in-JS — usar CSS Modules. Componentes em `src/web/src/components/<Nome>/`. |
| **Criado por** | Desenvolvedor Pleno |
| **Consumido por** | Desenvolvedores, Copilot |
| **Frequência** | Média — crescente conforme o painel web avança |
| **Dependências** | `typescript-conventions`, `project-structure` |

#### `testing-patterns`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Quando gerar qualquer teste (unitário, integração ou e2e)" |
| **Descrição** | Vitest como runner. Nomenclatura: `describe('NomeModulo')` → `it('should [comportamento] when [condição]')`. Arrange/Act/Assert explícitos. Mocks HTTP via msw. Factories para dados de teste (`createMockChunk()`, `createMockQuery()`). Fixtures em `tests/fixtures/`. Assertions específicas — nunca `toBeDefined()` sozinho. Proibido: acesso a serviços reais, dependência de ordem, dados hardcoded. |
| **Criado por** | QA (com apoio do Tech Lead) |
| **Consumido por** | Desenvolvedores, QA, Copilot |
| **Frequência** | Muito alta — todo código precisa de teste |
| **Dependências** | `typescript-conventions`, `error-handling` |

---

### Artifact (3 skills)

#### `create-rag-endpoint`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Crie um endpoint completo que recebe pergunta e retorna resposta do RAG" |
| **Descrição** | Receita completa: handler.ts + validator.ts + response-builder.ts. Orquestra search → prompt-builder → completion → response-validator. Inclui: validação Zod de input, montagem de prompt com context budget, chamada ao GPT-4o, validação determinística da resposta (source_document presente, sem termos proibidos), response com shape padronizada. |
| **Criado por** | Desenvolvedor Sênior |
| **Consumido por** | Desenvolvedores, Copilot |
| **Frequência** | Baixa (2-3 endpoints RAG no projeto), mas alto impacto |
| **Dependências** | `azure-functions-endpoint`, `azure-ai-search-integration`, `testing-patterns` |

#### `create-integration-test`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Crie um teste de integração para um endpoint" |
| **Descrição** | Receita: arquivo de teste que sobe msw com handlers para Azure AI Search e Azure OpenAI, usa fixtures de chunks do Anexo B, testa o fluxo completo do handler (request → response) sem chamadas reais. Inclui cenários: happy path, sem resultados, erro do search, timeout, resposta sem fonte. |
| **Criado por** | QA |
| **Consumido por** | Desenvolvedores, QA, Copilot |
| **Frequência** | Alta — todo endpoint precisa de teste de integração |
| **Dependências** | `testing-patterns`, `azure-functions-endpoint` |

#### `create-react-card`

| Campo | Valor |
|-------|-------|
| **Frase-ativação** | "Crie um componente card para exibir resposta ou feedback no painel web" |
| **Descrição** | Receita: componente React com props tipadas para exibir resposta do assistente (texto, fontes, confiança, warnings) ou coletar feedback (thumbs up/down, comentário). Inclui skeleton loading, estado de erro, e acessibilidade (aria-labels, keyboard nav). |
| **Criado por** | Desenvolvedor Pleno |
| **Consumido por** | Desenvolvedores, Copilot |
| **Frequência** | Média — vários cards ao longo do painel |
| **Dependências** | `react-components`, `typescript-conventions` |

---

# PARTE 2 — Mapeamento de Criação e Consumo

## 2.1 Matriz de responsabilidades

```
                 typescript  error    project   az-func   az-search  react    testing   rag-ep    int-test  react-card
                 -convent.   -handl.  -struct.  -endpt    -integ.    -comp.   -patt.    endpoint  test      card
Tech Lead        CRIA        CRIA     CRIA      CRIA      revisa     —        co-cria   revisa    revisa    —
Dev Sênior       consome     consome  consome   consome   CRIA       —        consome   CRIA      consome   —
Dev Pleno        consome     consome  consome   consome   —          CRIA     consome   —         consome   CRIA
QA               —           —        —         —         —          —        CRIA      —         CRIA      —
Product Spec.    —           —        —         —         —          —        —         valida    —         —
Copilot          consome     consome  consome   consome   consome    consome  consome   consome   consome   consome
Claude Code      consome     consome  consome   —         —          —        consome   —         —         —
```

**Justificativa das atribuições:**

- **Tech Lead** cria as skills Foundation e o padrão de endpoint porque define a arquitetura e convenções globais do projeto.
- **Desenvolvedor Sênior** cria skills de integração Azure porque tem domínio técnico profundo na stack de produção.
- **Desenvolvedor Pleno** cria skills de React porque é responsável pelo painel web.
- **QA** cria skills de teste porque define os padrões de qualidade e validação.
- **Product Specialist** não cria skills técnicas, mas valida que `create-rag-endpoint` respeita os guardrails de domínio (ex: campo `source_document` obrigatório, carga perigosa não elegível para devolução).

## 2.2 Grafo de dependências entre skills

```
typescript-conventions (RAIZ — lida por TODAS as outras)
│
├── error-handling
│   ├── azure-ai-search-integration
│   │   └── create-rag-endpoint
│   └── testing-patterns
│       ├── create-integration-test
│       └── (referenciada por azure-functions-endpoint)
│
├── project-structure
│   └── react-components
│       └── create-react-card
│
└── azure-functions-endpoint
    ├── create-rag-endpoint
    └── create-integration-test
```

**Regra para agentes:** antes de usar uma skill Artifact, o agente DEVE ler todas as skills Foundation que ela lista como dependência, em ordem (raiz primeiro). Exemplo: para usar `create-rag-endpoint`, ler: `typescript-conventions` → `error-handling` → `project-structure` → `azure-functions-endpoint` → `azure-ai-search-integration` → `create-rag-endpoint`.

## 2.3 Ordem de criação priorizada

| Prioridade | Skill | Bloqueada por | Quem cria | Sprint |
|------------|-------|---------------|-----------|--------|
| P0 | `typescript-conventions` | — | Tech Lead | Sprint 1 |
| P0 | `error-handling` | typescript-conventions | Tech Lead | Sprint 1 |
| P0 | `project-structure` | typescript-conventions | Tech Lead | Sprint 1 |
| P1 | `testing-patterns` | typescript-conventions, error-handling | QA | Sprint 1 |
| P1 | `azure-functions-endpoint` | todas Foundation | Tech Lead | Sprint 1 |
| P2 | `azure-ai-search-integration` | typescript-conventions, error-handling | Dev Sênior | Sprint 2 |
| P2 | `create-rag-endpoint` | azure-functions-endpoint, azure-ai-search-integration | Dev Sênior | Sprint 2 |
| P2 | `create-integration-test` | testing-patterns, azure-functions-endpoint | QA | Sprint 2 |
| P3 | `react-components` | typescript-conventions, project-structure | Dev Pleno | Sprint 3 |
| P3 | `create-react-card` | react-components | Dev Pleno | Sprint 3 |

---

# PARTE 3 — SKILL.md Foundation: `typescript-conventions`

> **Nível:** Foundation
> **Frase-ativação:** "Quando gerar qualquer arquivo TypeScript neste projeto"
> **Dependências:** Nenhuma (esta é a skill raiz — leia-a ANTES de qualquer outra skill)
> **Consumidores:** Todos os desenvolvedores, Tech Lead, Copilot, Claude Code

---

## Contexto

Este projeto (NovaTech Assistant) usa TypeScript com `strict: true` no tsconfig. O target é ES2022, module ESNext com moduleResolution Bundler. O código roda em Azure Functions v4 (backend) e React (painel web). Todo código gerado por agente DEVE seguir estas convenções — code review rejeita código que não segue.

---

## Regras Prescritivas

### R1. Strict mode é inegociável

O `tsconfig.json` usa `"strict": true`. Isso implica:
- `noImplicitAny`: todo parâmetro e variável deve ter tipo explícito ou inferido.
- `strictNullChecks`: nunca assuma que um valor não é `null`/`undefined`.
- `strictFunctionTypes`: parâmetros de função são checados contravariantemente.

**NÃO desabilite flags de strict para "resolver" erros de tipo. Corrija o tipo.**

### R2. Proibição de `any`

NUNCA use `any`. Para inputs externos (request body, resposta de API, variáveis de ambiente), use `unknown` e valide com Zod.

```typescript
// ✅ DO: unknown + Zod validation
import { z } from 'zod';

const QueryInputSchema = z.object({
  question: z.string().min(1).max(2000),
  conversationId: z.string().uuid().optional(),
});

type QueryInput = z.infer<typeof QueryInputSchema>;

function parseInput(raw: unknown): QueryInput {
  return QueryInputSchema.parse(raw);
}
```

```typescript
// ❌ DON'T: any em qualquer lugar
function parseInput(raw: any): any {
  return raw;
}

// ❌ DON'T: type assertion sem validação
function parseInput(raw: unknown): QueryInput {
  return raw as QueryInput; // PERIGOSO — nenhuma validação real
}
```

### R3. Naming conventions

| Elemento | Convenção | Exemplo |
|----------|-----------|---------|
| Variáveis e funções | camelCase | `buildPrompt`, `searchResults` |
| Tipos e Interfaces | PascalCase | `QueryInput`, `ChunkMetadata` |
| Enums | PascalCase (membros também) | `ClientTier.Gold`, `ClientTier.Silver` |
| Constantes (module-level) | UPPER_SNAKE_CASE | `MAX_CHUNKS_PER_QUERY`, `CONTEXT_BUDGET_TOKENS` |
| Arquivos | kebab-case | `prompt-builder.ts`, `response-validator.ts` |
| Pastas | kebab-case | `query-endpoint/`, `retrieval-corpus/` |

```typescript
// ✅ DO
const MAX_CHUNKS_PER_QUERY = 5;
const CONTEXT_BUDGET_TOKENS = 8000;

interface ChunkMetadata {
  documentId: string;
  version: string;
  effectiveDate: Date;
}

function calculateFreightMultiplier(region: string): number { /* ... */ }
```

```typescript
// ❌ DON'T: mixing conventions
const maxChunks = 5;                    // deveria ser UPPER_SNAKE_CASE (constante de módulo)
interface chunk_metadata { /* ... */ }  // deveria ser PascalCase
function CalculateFreight() { /* ... */ } // deveria ser camelCase
```

### R4. Organização de imports

Imports são organizados em 3 blocos, separados por linha em branco, nesta ordem:
1. **Node builtins** (se houver)
2. **Dependências externas** (npm packages)
3. **Imports do projeto** (caminhos relativos)

Dentro de cada bloco, ordenação alfabética.

```typescript
// ✅ DO
import { randomUUID } from 'node:crypto';

import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { z } from 'zod';

import { AppError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { QueryInput } from '../../shared/types.js';
```

```typescript
// ❌ DON'T: imports misturados, sem agrupamento
import { logger } from '../../shared/logger.js';
import { z } from 'zod';
import { app } from '@azure/functions';
import { AppError } from '../../shared/errors.js';
import { randomUUID } from 'node:crypto';
```

### R5. Extensão `.js` em imports relativos

Com `moduleResolution: Bundler` e ESM (`"type": "module"` no package.json), imports relativos de arquivos `.ts` DEVEM usar extensão `.js`:

```typescript
// ✅ DO
import { logger } from '../../shared/logger.js';

// ❌ DON'T
import { logger } from '../../shared/logger';     // sem extensão
import { logger } from '../../shared/logger.ts';   // extensão .ts
```

### R6. Barrel exports

Cada módulo (pasta) exporta via `index.ts`. Consumers importam da pasta, não de arquivos internos.

```typescript
// ✅ DO — src/shared/index.ts
export { AppError, NotFoundError, ValidationError } from './errors.js';
export { logger } from './logger.js';
export { config } from './config.js';
export type { QueryInput, QueryResponse, ChunkMetadata } from './types.js';

// Consumer:
import { AppError, logger } from '../../shared/index.js';
```

```typescript
// ❌ DON'T — importar arquivo interno diretamente
import { AppError } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
// Cada arquivo importado separadamente — não usa barrel
```

### R7. Tipos do domínio NovaTech

Tipos específicos do domínio vivem em `src/shared/types.ts`. Usar tipos literais para valores enumeráveis do negócio.

```typescript
// ✅ DO — tipos do domínio com valores literais
export type ClientTier = 'Gold' | 'Silver' | 'Standard';
// NÃO existe 'Platinum' — ver SLA-2024 seção 1

export type Region = 'Sul' | 'Sudeste' | 'Centro-Oeste' | 'Nordeste' | 'Norte';

export type HazmatClass = 1 | 2 | 3 | 4 | 5 | 6;
// Classes 1-6 ANTT — carga perigosa NÃO elegível para devolução padrão

export interface QueryResponse {
  answer: string;
  sourceDocuments: SourceDocument[]; // OBRIGATÓRIO — toda resposta cita fonte
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];               // ex: "versão anterior do documento existe"
}

export interface SourceDocument {
  documentId: string;   // ex: "POL-001", "PROC-042-v2"
  section: string;      // ex: "Seção 3.1"
  version: string;      // ex: "3.1", "2.0"
  effectiveDate: string; // ISO 8601
}
```

```typescript
// ❌ DON'T — tipos genéricos sem semântica de domínio
export type ClientTier = string;          // aceita qualquer string, inclusive "Platinum"
export type Region = string;              // aceita "sudeste" (minúsculo), "South"

export interface QueryResponse {
  data: any;          // sem estrutura
  source?: string;    // opcional — deveria ser obrigatório
}
```

### R8. Profundidade máxima de imports relativos

Nenhum import relativo sobe mais de 2 níveis. Se precisa ir mais longe, refatore para usar barrel exports ou mova o código compartilhado para `src/shared/`.

```typescript
// ✅ DO — máximo 2 níveis
import { logger } from '../../shared/logger.js';

// ❌ DON'T — 3+ níveis
import { logger } from '../../../shared/logger.js';
```

### R9. Prefer `interface` para objetos, `type` para unions/intersections

```typescript
// ✅ DO
interface ChunkResult {
  content: string;
  score: number;
  metadata: ChunkMetadata;
}

type SearchOutcome = ChunkResult[] | null;
type DocumentStatus = 'current' | 'deprecated' | 'under_review';
```

```typescript
// ❌ DON'T — type para shape de objeto
type ChunkResult = {
  content: string;
  score: number;
};
```

### R10. Null handling explícito

Nunca use non-null assertion (`!`). Faça check explícito ou use optional chaining com fallback.

```typescript
// ✅ DO
const tier = client?.tier ?? 'Standard';

const chunk = results.find(r => r.score > 0.8);
if (!chunk) {
  throw new NotFoundError('No relevant chunk found for query');
}
// chunk é ChunkResult aqui (narrowing)

// ✅ DO — exhaustive check
function getSlaHours(tier: ClientTier): number {
  switch (tier) {
    case 'Gold': return 2;
    case 'Silver': return 4;
    case 'Standard': return 8;
    default: {
      const _exhaustive: never = tier;
      throw new AppError(`Unknown tier: ${_exhaustive}`);
    }
  }
}
```

```typescript
// ❌ DON'T — non-null assertion
const chunk = results.find(r => r.score > 0.8)!;

// ❌ DON'T — swallow null silently
const tier = client.tier; // pode ser undefined se client não tem tier
```

---

## Anti-padrões Comuns de LLMs

Estes são problemas que agentes de IA (Copilot, Claude Code) **realmente geram** neste tipo de projeto. Rejeite no code review.

### AP1. Uso de `any` para "resolver rápido"

LLMs frequentemente geram `any` quando encontram tipos complexos ou incompatibilidades. Nunca aceite — peça para o agente resolver o tipo corretamente com `unknown` + Zod ou interface específica.

### AP2. `console.log` em vez de `logger`

LLMs defaultam para `console.log`. Neste projeto, todo logging é via `pino` (importado de `src/shared/logger.ts`). `console.log` é proibido.

```typescript
// ❌ Gerado por LLM
console.log('Processing query:', question);
console.error('Search failed:', error);

// ✅ Correto
logger.info({ question }, 'Processing query');
logger.error({ err: error }, 'Search failed');
```

### AP3. Nomes genéricos (`data`, `result`, `item`, `response`)

LLMs geram variáveis genéricas que não comunicam nada sobre o domínio. No domínio NovaTech, use nomes semânticos:

```typescript
// ❌ Gerado por LLM
const data = await search(query);
const result = data.map(item => item.content);

// ✅ Correto
const retrievedChunks = await searchChunks(query);
const chunkContents = retrievedChunks.map(chunk => chunk.content);
```

### AP4. Constantes mágicas inline

LLMs hardcodam valores que deveriam ser constantes nomeadas:

```typescript
// ❌ Gerado por LLM
if (chunks.length > 5) { /* ... */ }
if (tokenCount > 8000) { /* ... */ }
if (weight > 500) { /* ... */ }

// ✅ Correto
const MAX_CHUNKS_PER_QUERY = 5;
const CONTEXT_BUDGET_TOKENS = 8000;
const SPECIAL_FREIGHT_MIN_WEIGHT_KG = 500;

if (chunks.length > MAX_CHUNKS_PER_QUERY) { /* ... */ }
if (tokenCount > CONTEXT_BUDGET_TOKENS) { /* ... */ }
if (weight > SPECIAL_FREIGHT_MIN_WEIGHT_KG) { /* ... */ }
```

### AP5. Imports sem extensão `.js`

LLMs frequentemente omitem a extensão em imports relativos. Com ESM e moduleResolution Bundler, isso causa falhas em runtime:

```typescript
// ❌ Gerado por LLM
import { logger } from '../../shared/logger';

// ✅ Correto
import { logger } from '../../shared/logger.js';
```

### AP6. Tipagem de resposta de API como `any`

LLMs tendem a tipar respostas de Azure OpenAI e Azure AI Search como `any` ou usar type assertion direta. Sempre crie interfaces para as respostas:

```typescript
// ❌ Gerado por LLM
const response: any = await openaiClient.getChatCompletions(/* ... */);
const answer = response.choices[0].message.content;

// ✅ Correto — interface para o shape esperado
interface CompletionResult {
  choices: Array<{
    message: {
      content: string | null;
    };
    finishReason: string;
  }>;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

const result: CompletionResult = await openaiClient.getChatCompletions(/* ... */);
const answer = result.choices[0]?.message?.content;
if (!answer) {
  throw new AppError('Empty completion response from Azure OpenAI');
}
```

---

## Checklist Rápido (para code review de código gerado por IA)

- [ ] Zero ocorrências de `any`
- [ ] Zero ocorrências de `console.log` / `console.error` / `console.warn`
- [ ] Imports organizados em 3 blocos (node → libs → projeto) com linha em branco entre eles
- [ ] Imports relativos com extensão `.js`
- [ ] Nenhum import relativo com mais de 2 níveis (`../../`)
- [ ] Tipos do domínio importados de `src/shared/types.ts` (não redefinidos localmente)
- [ ] Constantes nomeadas em UPPER_SNAKE_CASE (sem números mágicos)
- [ ] Nomes de variáveis semânticos (sem `data`, `result`, `item` genéricos)
- [ ] `interface` para objetos, `type` para unions
- [ ] Null handling explícito (sem `!` non-null assertion)

---

# PARTE 4 — Ciclo de Vida e Critérios de Maturidade

## 4.1 Ciclo de vida de uma skill

```
[Rascunho] → [Testada com agente] → [Iterada] → [Revisada por peer] → [Madura] → [Manutenção]
```

1. **Rascunho:** Autor escreve a skill com contexto, regras, exemplos DO/DON'T, e anti-padrões.
2. **Testada com agente:** Autor pede ao Copilot/Claude Code que gere um artefato usando a skill. Registra o que o agente seguiu e o que ignorou.
3. **Iterada:** Autor reescreve seções que o agente não seguiu. Testa novamente. Repete até atingir taxa de aderência > 80%.
4. **Revisada por peer:** Outro membro do time (preferencialmente um consumidor da skill) revisa e aponta gaps.
5. **Madura:** Skill publicada em `/skills/` e referenciada no AGENTS.md. Pronta para uso pelo time.
6. **Manutenção:** A cada mudança de padrão (nova ADR, novo padrão de Azure Functions, etc.), a skill é atualizada. Toda mudança é commitada com mensagem `chore(skills): update <nome-da-skill> — <motivo>`.

## 4.2 Critérios para "Skill Madura"

Uma skill está pronta para uso pelo time quando atende a **todos** os critérios:

| # | Critério | Como medir |
|---|----------|------------|
| 1 | **Taxa de aderência ≥ 80%** | Pedir ao Copilot que gere 3 artefatos usando a skill. Pelo menos 80% das regras são seguidas sem intervenção humana. |
| 2 | **Exemplos DO/DON'T completos** | Toda regra prescritiva tem pelo menos 1 exemplo DO e 1 DON'T com código real do projeto (não `foo`/`bar`). |
| 3 | **Anti-padrões documentados** | Pelo menos 3 anti-padrões que LLMs realmente geram, validados empiricamente no teste com agente. |
| 4 | **Dependências explícitas** | Lista quais skills Foundation/Domain devem ser lidas antes. O agente sabe a ordem de leitura. |
| 5 | **Revisada por consumidor** | Pelo menos 1 pessoa que vai consumir a skill (não o autor) revisou e aprovou. |
| 6 | **Sem referências genéricas** | Todos os exemplos usam tipos, imports e estruturas reais do projeto NovaTech. |

---

# PARTE 5 — Evidência de Uso do Claude

Este exercício foi realizado inteiramente com o Claude (chat), que:

1. **Analisou os inputs fornecidos:** cenário completo, Anexo A (documentação NovaTech com 5 documentos), Anexo B (chunks RAG com mapa de cobertura), Anexo C (estrutura do repositório com hierarquia de skills), e Anexo D (starter repo extraído e inspecionado).

2. **Definiu a árvore de skills** alinhada à hierarquia Foundation → Domain → Artifact já presente no starter repo (`/skills/foundation/`, `/skills/domain/`, `/skills/artifact/`), com 10 skills no total.

3. **Criou o catálogo** com frases-ativação semânticas que agentes conseguem reconhecer, descrições prescritivas (não descritivas), e mapeamento de dependências entre skills.

4. **Mapeou criação e consumo por papel**, respeitando competências reais do time: Tech Lead para padrões arquiteturais, QA para padrões de teste, Dev Sênior para integrações Azure, Dev Pleno para componentes React.

5. **Gerou o SKILL.md Foundation** (`typescript-conventions`) com exemplos usando tipos reais do domínio NovaTech derivados do Anexo A: `ClientTier` (Gold/Silver/Standard — não Platinum), `Region` (Sul/Sudeste/Centro-Oeste/Nordeste/Norte), `HazmatClass` (1-6 ANTT), `QueryResponse` com `sourceDocuments` obrigatório, `CONTEXT_BUDGET_TOKENS = 8000` (ADR-0002).

6. **Documentou 6 anti-padrões** específicos de LLMs, baseados em comportamentos reais de Copilot e Claude Code em projetos TypeScript similares.

**Nota sobre teste com Copilot:** O exercício pede teste com GitHub Copilot. Em ambiente real, o fluxo seria: (a) colocar o SKILL.md no repositório, (b) abrir o Copilot com contexto do projeto, (c) pedir que gere um endpoint ou módulo TypeScript, (d) verificar quantas das 10 regras foram seguidas, (e) anotar as que foram ignoradas, (f) reescrever as seções relevantes com mais exemplos e linguagem mais prescritiva, (g) testar novamente até atingir ≥ 80% de aderência. A skill foi escrita para facilitar essa avaliação — as regras são binárias e mensuráveis (presença/ausência de `any`, formato correto de imports, uso de `logger` vs `console.log`, etc.).
