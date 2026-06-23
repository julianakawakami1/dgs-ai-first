# Changelog — Melhorias aplicadas pós-avaliação (Exercício 3.1)

Baseado em: `avaliacao-exercicio-3.1-harness.md` (score original: 2.8/3.0)

---

## Melhoria #1 — Referenciar artefatos dos cenários anteriores
**Impacto:** D5 (Aplicabilidade ao Projeto) | **Arquivo:** `entregavel-exercicio-3.1-completo.md`

Adicionada seção "Conexão com cenários anteriores" ao entregável, conectando formalmente:
- Os 2 guardrails implementados → guardrails formalizados pelo PS no cenário 2 (regras DEVE/NÃO DEVE)
- Uso de pino e Zod → convenções definidas no AGENTS.md (cenário 2)
- O campo `source_document` → pipeline de RAG construído no cenário 1

---

## Melhoria #2 — Validar `source_document` contra prefixos conhecidos
**Impacto:** Guardrail mais robusto | **Arquivo:** `src/services/response-validator.ts`

**Antes:** o guardrail apenas rejeitava valores genéricos ("N/A", "Nenhum", etc.). Documentos inventados como "MANUAL-INTERNO" ou "XYZ-001" passavam.

**Depois:** adicionada regex `VALID_SOURCE_PREFIXES = /^(POL-|PROC-|SLA-|FAQ-|SISTEMA$)/i` que valida que o source começa com um dos prefixos da base de conhecimento NovaTech. A constante `SOURCE_DOCUMENTS` declarada em `types.ts` agora tem uma barreira efetiva no validator.

A validação é por prefixo (não por ID exato) para que novos documentos possam ser adicionados à base sem alterar o harness.

**Testes adicionados:** 5 cenários de prefixo inválido + 1 cenário confirmando que prefixo válido com ID desconhecido (POL-999) é aceito.

---

## Melhoria #3 — Corrigir falso positivo de negativa (heurística de proximidade)
**Impacto:** Bug de segurança corrigido | **Arquivo:** `src/services/response-validator.ts`

**Bug:** a frase "Não se preocupe, a devolução de carga perigosa pode ser feita normalmente" passava no guardrail porque o regex `\bnão\b.*\bpode\b` matchava "Não" com "pode", mesmo que "não" negasse "preocupe" (em outra oração) e não "pode".

**Correção em duas etapas:**

1. Os padrões `.*` (match ilimitado) foram substituídos por `.{0,20}` (max 20 caracteres entre "não" e o verbo-alvo). Isso garante que "não" e o verbo precisam estar na mesma oração curta. 20 chars é suficiente para frases legítimas ("não pode", "não são elegíveis", "não é possível") mas bloqueia pontes longas como "Não se preocupe, ... pode".

2. Os indicadores de negativa foram divididos em dois grupos documentados:
   - **Grupo A (proximidade):** padrões com "não" + verbo → usam `.{0,20}`
   - **Grupo B (domínio):** palavras autossuficientes (proibida, vedada, Gestão de Riscos, etc.) → match no texto inteiro

**Testes adicionados:**
- "Não se preocupe, pode devolver carga perigosa" → bloqueado ✓
- "Não há problema, devolver carga perigosa é simples" → bloqueado ✓
- "Não pode devolver carga perigosa" (negativa verdadeira) → aceito ✓

---

## Melhoria #4 — `FALLBACK_RESPONSE` com `source_document: "SISTEMA"`
**Impacto:** Consistência interna | **Arquivo:** `src/services/response-validator.ts`

**Antes:** `source_document: "N/A"` — conflitava com o próprio guardrail que rejeita "N/A" como genérico. Embora o fallback nunca passe pelo validador, a inconsistência confundia a leitura do código.

**Depois:** `source_document: "SISTEMA"` — valor explícito que indica resposta de segurança do sistema. O prefixo `SISTEMA$` foi adicionado ao `VALID_SOURCE_PREFIXES` para que, se o fallback fosse validado em algum contexto futuro, não falhasse.

**Testes atualizados:** assertions agora verificam `"SISTEMA"` em vez de assumir `"N/A"`.

---

## Melhoria #5 — HITL por `confidence_score` baixo
**Impacto:** Governança operacional | **Arquivos:** `src/shared/types.ts`, `src/services/response-validator.ts`

**Antes:** `confidence_score` era validado pelo schema (range 0-1) mas não influenciava nenhuma decisão do harness.

**Depois:** novo passo 4 no validator. Respostas com `confidence_score < 0.5` retornam `{ ok: true, response, needs_review: true, reason }` — a resposta não é bloqueada, mas sinalizada para revisão humana antes de ser entregue ao atendente.

Constante exportada `HITL_CONFIDENCE_THRESHOLD = 0.5` em `types.ts` para que o handler HTTP e dashboards de monitoramento possam referenciar o mesmo limiar.

O tipo `ValidationVerdict` foi estendido com uma terceira variante:
```typescript
| { ok: true; response: AssistantResponse; needs_review: true; reason: string }
```

**Testes adicionados:** 5 cenários cobrindo abaixo do threshold, no limite, acima, e confidence 0.

---

## Resumo quantitativo

| Métrica | Antes | Depois |
|---------|-------|--------|
| Testes passando | 28 | 43 |
| Guardrails implementados | 3 | 4 (+ HITL) |
| Falsos positivos conhecidos corrigidos | 0 | 2 |
| Prefixos de source validados | 0 | 4 (POL-, PROC-, SLA-, FAQ-) |
