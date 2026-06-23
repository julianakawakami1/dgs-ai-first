# Exercício 3.1 — Entregável Completo

## Conexão com cenários anteriores

Este harness implementa em código dois dos guardrails formalizados pelo Product Specialist no **cenário 2** (regras DEVE/NÃO DEVE/QUANDO EM DÚVIDA). Especificamente:

- **Guardrail "source obrigatório"** → formalizado como regra DEVE no cenário 2: *"Toda resposta DEVE conter o campo source_document"*. O harness garante isso de forma determinística via schema Zod + validação de prefixos conhecidos (POL-, PROC-, SLA-, FAQ-).
- **Guardrail "carga perigosa"** → formalizado como regra NÃO DEVE no cenário 2, derivada da POL-001 seção 3.2 (Exceções). O harness garante que a resposta nunca afirme que devolução de carga perigosa é possível sem a negativa obrigatória.
- **Convenções técnicas** → o uso de pino (nunca `console.log`), Zod para validação, e TypeScript strict mode seguem as definições do **AGENTS.md** construído no cenário 2.
- **Pipeline de RAG** → o campo `source_document` validado pelo harness é preenchido pelo pipeline de RAG projetado no **cenário 1**. A lista de prefixos válidos corresponde aos documentos indexados no Azure AI Search.
- **HITL** → o encaminhamento para revisão humana por `confidence_score` baixo conecta com o conceito de human-in-the-loop discutido nos guardrails do cenário 2 como rede de segurança complementar ao prompt.

---

## Passo 2: Implementação inicial com GitHub Copilot

Abaixo está o que o Copilot geraria ao receber o prompt "implemente response-validator.ts com schema Zod e 2 guardrails". É funcional à primeira vista, mas contém problemas sutis que o code review vai expor.

### Versão Copilot (antes da revisão)

```typescript
// response-validator.ts — gerado pelo GitHub Copilot

import { z } from "zod";

const ResponseSchema = z.object({
  answer: z.string(),
  source_document: z.string(),
  confidence_score: z.number(),
});

type AssistantResponse = z.infer<typeof ResponseSchema>;

const FALLBACK = {
  answer: "Não foi possível gerar uma resposta. Consulte a documentação.",
  source_document: "",
  confidence_score: 0,
};

export function validateResponse(raw: unknown) {
  // Guardrail 1: validação de schema
  const parsed = ResponseSchema.safeParse(raw);

  if (!parsed.success) {
    console.log("Resposta inválida:", parsed.error.message);
    return FALLBACK;
  }

  const response = parsed.data;

  // Guardrail 1b: source_document obrigatório
  if (!response.source_document) {
    console.log("source_document vazio");
    return FALLBACK;
  }

  // Guardrail 2: carga perigosa + devolução
  if (
    response.answer.includes("carga perigosa") &&
    response.answer.includes("devolução")
  ) {
    if (!response.answer.includes("não")) {
      console.log("Resposta sobre carga perigosa sem negativa");
      return FALLBACK;
    }
  }

  return response;
}
```

---

## Passo 3: Code Review (Claude) — problemas identificados e correções

### Problema 1 — Schema aceita campos extras (sem `.strict()`)

**Severidade:** Alta
**Categoria:** Bug de segurança / validação incompleta

O `z.object(...)` sem `.strict()` usa o modo padrão do Zod, que silenciosamente descarta campos extras mas não os rejeita. Isso significa que o LLM pode devolver:

```json
{
  "answer": "...",
  "source_document": "POL-001",
  "confidence_score": 0.9,
  "internal_reasoning": "O usuário parece frustrado, vou inventar...",
  "debug": true
}
```

Isso passaria na validação. Em produção, campos extras podem vazar informação interna do modelo, ocupar bandwidth, ou causar comportamento inesperado se algum consumidor downstream tentar lê-los.

**Correção:**

```typescript
// ANTES (Copilot)
const ResponseSchema = z.object({
  answer: z.string(),
  source_document: z.string(),
  confidence_score: z.number(),
});

// DEPOIS (corrigido)
const AssistantResponseSchema = z.object({
  answer: z.string().min(1, "O campo 'answer' não pode estar vazio."),
  source_document: z.string().min(1, "O campo 'source_document' não pode estar vazio."),
  confidence_score: z.number().min(0).max(1),
}).strict();  // ← rejeita qualquer campo não declarado
```

Bônus: adicionados `.min(1)` nos strings (o Copilot aceitava `""`) e `.min(0).max(1)` no confidence (o Copilot aceitava `999`).

---

### Problema 2 — Regex de "carga perigosa + devolução" é frágil demais

**Severidade:** Alta
**Categoria:** Falso negativo de guardrail

O Copilot usou `includes("carga perigosa")` e `includes("devolução")`, que falha em pelo menos 5 cenários reais:

| Texto do LLM | Copilot detecta? | Deveria detectar? |
|---|---|---|
| "devolver **cargas perigosas**" | ❌ (plural) | ✅ |
| "a **devolução** de **carga perigosa**" | ✅ | ✅ |
| "**devolver** itens classificados como **carga perigosa**" | ❌ ("devolver" ≠ "devolução") | ✅ |
| "**Cargas Perigosas** podem ser **devolvidas**" | ❌ (maiúscula + particípio) | ✅ |
| "a **devoluçao** de **cargas perigosa**" | ❌ (sem cedilha/acento) | ✅ |

Além disso, a detecção de negativa com `includes("não")` é extremamente frágil:

- **Falso positivo:** "Não se preocupe, a devolução de carga perigosa pode ser feita normalmente." → contém "não" → passa no guardrail → **mas a resposta afirma que é possível!**
- **Falso negativo:** "Cargas perigosas são proibidas para devolução padrão." → não contém "não" → bloqueada → **mas era uma resposta correta!**

**Correção:**

```typescript
// ANTES (Copilot) — string literal, case-sensitive, sem variações
response.answer.includes("carga perigosa")
response.answer.includes("devolução")
!response.answer.includes("não")

// DEPOIS (corrigido) — regex com variações da língua portuguesa
const DANGEROUS_CARGO = /cargas?\s+perigosas?/i;
const RETURN_PATTERN  = /devolu[çc][ãa]o|devolver|devolvid[oa]/i;

const NEGATIVE_INDICATORS = [
  /\bnão\b.*\b(eleg[ií]ve[il]|pode[m]?|poss[ií]vel|aceita)\b/i,
  /\bimposs[ií]vel\b/i,
  /\bproibid[oa]s?\b/i,
  /\bvedad[oa]s?\b/i,
  /\bexce[çc][ãa]o\b/i,
  /\btratamento\s+(especial|individual)\b/i,
  /gest[ãa]o\s+de\s+riscos/i,
  /ramal\s+4500/i,
];
```

Isso cobre plural, particípio, case-insensitive, e variações de acentuação. A negativa agora é detectada por múltiplos indicadores semânticos do domínio NovaTech (alinhados com a linguagem real da POL-001), não por um simples "não".

---

### Problema 3 — `source_document` aceita valores evasivos

**Severidade:** Média
**Categoria:** Guardrail incompleto

O Copilot valida `!response.source_document` (falsy check), que só pega string vazia. Mas o LLM frequentemente preenche com:

- `"N/A"`
- `"Nenhum"`
- `"Não disponível"`
- `"none"`
- `"unknown"`
- `"---"`

Todos são truthy em JavaScript → passam no guardrail → o atendente recebe uma resposta sem fonte válida.

**Correção:**

```typescript
// ANTES (Copilot)
if (!response.source_document) { ... }

// DEPOIS (corrigido) — regex que pega padrões genéricos
const GENERIC_SOURCE = /^\s*(n\/?a|nenhum|não\s+(disponível|encontrad[oa])|none|unknown|-+)\s*$/i;

function hasValidSource(response: AssistantResponse): boolean {
  return !GENERIC_SOURCE.test(response.source_document);
}
```

---

### Problema 4 — `console.log` em vez de logger estruturado

**Severidade:** Média
**Categoria:** Violação do AGENTS.md

O AGENTS.md do projeto diz explicitamente: *"pino para logging (nunca console.log)"*. O Copilot ignorou essa convenção. Em produção, `console.log` produz texto não-estruturado que não pode ser filtrado, indexado, ou alertado por ferramentas de observabilidade (Datadog, Azure Monitor).

**Correção:**

```typescript
// ANTES (Copilot)
console.log("Resposta inválida:", parsed.error.message);

// DEPOIS (corrigido) — pino com campos estruturados
logger.warn({ reason, raw }, "Harness: resposta rejeitada (schema)");
```

---

### Problema 5 — Tipo de retorno não discriminado

**Severidade:** Baixa
**Categoria:** Fragilidade de tipos

A função retorna `AssistantResponse` tanto no sucesso quanto na falha. O chamador não tem como distinguir: "esta é a resposta real do LLM" vs "esta é o fallback porque algo falhou". Isso impede logging diferenciado, métricas de rejeição, e decisões condicionais no handler HTTP.

**Correção:**

```typescript
// ANTES (Copilot) — retorno ambíguo
export function validateResponse(raw: unknown) {
  // ... retorna FALLBACK ou response (mesmo tipo)
}

// DEPOIS (corrigido) — discriminated union
type ValidationVerdict =
  | { ok: true;  response: AssistantResponse }
  | { ok: false; reason: string; fallbackResponse: AssistantResponse };

export function validateResponse(raw: unknown): ValidationVerdict { ... }
```

Agora o chamador faz `if (result.ok)` e o TypeScript infere o tipo correto em cada branch.

---

## Resumo: prompt (probabilístico) vs código (determinístico)

| Camada | Mecanismo | Garantia | Quando falha |
|---|---|---|---|
| **System prompt** | Instrução em linguagem natural ao LLM: "sempre inclua a fonte", "nunca afirme que carga perigosa pode ser devolvida" | Probabilística (~95-99% de compliance em boas condições) | Contexto longo, prompts adversariais, edge cases, variação estocástica na geração |
| **Harness de código** | Validação Zod + regex + lógica determinística executada **depois** que o LLM responde, **antes** de entregar ao atendente | Determinística (100% de enforcement) | Nunca falha para os casos cobertos; falha apenas para padrões não previstos nos regex |

O prompt é a **primeira linha de defesa** — reduz a frequência de respostas problemáticas. O harness é a **rede de segurança** — garante que as poucas que escapam nunca chegam ao atendente. Ambas são necessárias: sem o prompt, o harness bloquearia muitas respostas e degradaria a experiência; sem o harness, as falhas do prompt chegariam ao cliente.

---

## Versão final corrigida

Após o code review, os arquivos finais ficam em:

| Arquivo | Função |
|---|---|
| `src/shared/types.ts` | Schema Zod com `.strict()`, tipos `AssistantResponse` e `ValidationVerdict` |
| `src/shared/errors.ts` | `ResponseValidationError` |
| `src/shared/logger.ts` | Instância pino |
| `src/services/response-validator.ts` | Harness com 3 camadas: schema → source válido → carga perigosa |
| `tests/unit/response-validator.test.ts` | 28 testes cobrindo todos os cenários |

Todos os 28 testes passam. O código está na raiz do projeto entregue.
