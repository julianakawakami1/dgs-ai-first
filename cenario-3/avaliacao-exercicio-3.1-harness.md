# Avaliação do Exercício 3.1 — Structured Output e Verificações Determinísticas

## Resumo

Entregável de alta qualidade. O participante apresentou o ciclo completo pedido pelo exercício — versão Copilot com problemas, code review com identificação de problemas reais, e versão corrigida funcional com 28 testes passando. A distinção entre prompt (probabilístico) e código (determinístico) está clara e bem articulada. Os dois guardrails efetivamente bloqueiam respostas inválidas, e não apenas logam.

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|-------|---------------|
| D1 — Domínio Conceitual | 3 | Demonstra compreensão precisa de structured output (schema Zod com `.strict()`, campos obrigatórios, tipos validáveis) e da diferença entre enforcement probabilístico (prompt) e determinístico (código). A seção "Resumo: prompt vs código" é específica ao projeto e conceitualmente correta. |
| D2 — Uso de Ferramentas | 3 | Evidência clara de uso do Copilot (versão inicial com problemas documentados em `docs/copilot-draft-response-validator.ts`) e do Claude para code review (5 problemas identificados e corrigidos). O ciclo geração → revisão → correção está demonstrado. |
| D3 — Qualidade do Entregável | 3 | Código funcional: 28 testes passam no Vitest, schema Zod correto com `.strict()`, guardrails efetivamente bloqueiam (retornam fallback, não apenas logam). Estrutura profissional com separação em `types.ts`, `errors.ts`, `logger.ts`, e `response-validator.ts`. |
| D4 — Pensamento Crítico | 3 | O code review identifica 5 problemas reais (não inventados): schema sem `.strict()`, regex frágil, source genérico, `console.log` vs pino, tipo de retorno ambíguo. A tabela mostrando falsos positivos/negativos do regex do Copilot é particularmente forte. |
| D5 — Aplicabilidade ao Projeto | 2 | Conectado ao NovaTech (referencia POL-001, Gestão de Riscos, ramal 4500, lista de documentos válidos). Usa pino conforme AGENTS.md. Porém não referencia explicitamente artefatos dos cenários 1 e 2 (ADRs, guardrails formalizados pelo PS no cenário 2, AGENTS.md como documento — cita a regra do pino mas não cita o AGENTS.md como fonte da decisão). |

**Score do exercício: 2.8**

## Verificação de Armadilhas

Este exercício não possui armadilhas obrigatórias (armadilhas são do exercício 3.2). O exercício 3.1 avalia a capacidade de identificar problemas reais no code review — o participante identificou 5, superando o mínimo de 2 pedidos.

## Pontos Fortes

1. **Code review substancial com exemplos concretos.** A tabela mostrando 5 cenários onde o regex do Copilot falha (plural, particípio, maiúscula, acentuação) demonstra teste mental real, não revisão superficial. A análise de falso positivo ("Não se preocupe, a devolução pode ser feita") é especialmente boa — mostra que o participante pensou em adversarial inputs.

2. **Código que efetivamente bloqueia.** Ambos os guardrails retornam `fallbackResponse` e logam via pino. Em nenhum momento o código apenas loga sem bloquear, o que seria red flag (D3 ≤ 2). O tipo `ValidationVerdict` com discriminated union facilita o consumidor a distinguir sucesso de falha.

3. **Cobertura de testes abrangente.** 28 testes cobrindo schema válido/inválido, campos extras, limites do confidence_score, source_document genérico (8 variações parametrizadas), e múltiplas variações de carga perigosa + devolução (com/sem negativa, variações linguísticas). Todos passam.

## Pontos de Melhoria

### 1. Referenciar explicitamente artefatos dos cenários anteriores (impacto: alto, esforço: baixo)

O entregável menciona o pino e a POL-001, mas não conecta formalmente com os artefatos produzidos nos cenários 1 e 2. Sugestão concreta: adicionar uma seção "Conexão com cenários anteriores" no início do entregável, com algo como:

> "Este harness implementa em código os guardrails formalizados pelo Product Specialist no cenário 2 (regras DEVE/NÃO DEVE/QUANDO EM DÚVIDA). O uso de pino e Zod segue as convenções definidas no AGENTS.md (cenário 2). O pipeline de RAG que alimenta o `source_document` foi construído no cenário 1 (ADR-0002)."

Essa conexão explícita elevaria D5 para 3.

### 2. Validar `source_document` contra a lista de documentos válidos (impacto: médio, esforço: baixo)

O `types.ts` já declara `SOURCE_DOCUMENTS` com os códigos válidos (`POL-001`, `PROC-042`, etc.), mas o validador não usa essa lista. O guardrail de source_document apenas rejeita padrões genéricos ("N/A", "Nenhum"), mas aceita qualquer string que não seja genérica — inclusive documentos inventados pelo LLM como "POL-999" ou "MANUAL-INTERNO".

Sugestão: adicionar uma verificação que confirma que o `source_document` começa com um dos prefixos válidos, ou está na lista:

```typescript
const VALID_SOURCE_PREFIXES = /^(POL-|PROC-|SLA-|FAQ-)/i;

function hasValidSource(response: AssistantResponse): boolean {
  if (GENERIC_SOURCE_PATTERNS.test(response.source_document)) return false;
  // Opcional: validar contra prefixos conhecidos
  if (!VALID_SOURCE_PREFIXES.test(response.source_document)) {
    logger.warn(
      { source: response.source_document },
      "Harness: source_document não reconhecido"
    );
    return false;
  }
  return true;
}
```

Isso tornaria o guardrail de source mais robusto sem mudar a API.

### 3. Adicionar testes para o edge case do "falso positivo de negativa" (impacto: médio, esforço: baixo)

O entregável documenta muito bem o problema do "Não se preocupe, a devolução de carga perigosa pode ser feita normalmente", mas **não há teste para esse caso**. Os `NEGATIVE_INDICATORS` atuais provavelmente deixariam essa frase passar porque `/\bnão\b.*\b(pode[m]?)\b/i` matcharia "não se preocupe... pode", detectando um falso negativo de negativa.

Sugestão: adicionar testes que exercitem frases com "não" posicional mas sem semântica de negativa real:

```typescript
it("bloqueia falso positivo: 'não se preocupe, pode devolver'", () => {
  const result = validateResponse(
    makeResponse({
      answer:
        "Não se preocupe, a devolução de carga perigosa pode ser feita normalmente.",
    }),
  );
  expect(result.ok).toBe(false);
});
```

**Confirmado: esse teste falha.** O regex `/\bnão\b.*\bpode\b/i` matcha "Não se preocupe... pode", fazendo o harness acreditar que há uma negativa — mas semanticamente a frase **afirma** que a devolução é possível. Esse é um bug real que permitiria uma resposta perigosa chegar ao atendente. Corrigi-lo (por exemplo, exigindo que "não" esteja na mesma oração que o verbo modal, ou usando heurística de proximidade) demonstraria pensamento crítico ainda mais profundo.

### 4. `FALLBACK_RESPONSE` tem `source_document: "N/A"` que falharia na própria validação (impacto: baixo, esforço: baixo)

O fallback usa `"N/A"` como `source_document` e `0` como `confidence_score`. Embora o fallback nunca passe pelo validador novamente (é retornado diretamente), essa inconsistência pode confundir quem lê o código. Considere usar um valor explícito como `"SISTEMA"` ou `"fallback"` e documentar que o fallback é uma resposta de segurança, não uma resposta do LLM.

### 5. Considerar `confidence_score` como critério de HITL (impacto: baixo, esforço: médio)

O exercício menciona human-in-the-loop mas o harness não implementa nenhum ponto de HITL baseado em `confidence_score`. Embora o exercício peça apenas 2 guardrails (e não penalize a ausência de HITL), mencioná-lo no code review ou na seção conceitual elevaria o entregável — algo como: "Uma evolução natural seria encaminhar respostas com `confidence_score < 0.5` para revisão humana antes de entregar ao atendente, implementando HITL no nível do harness."

## Classificação

**Aprovado com distinção (2.8/3.0)**

## Tópicos da Trilha para Reforço

Nenhum reforço necessário — score acima de 2.5. Para enriquecimento, aprofundar a conexão formal entre artefatos dos cenários (ponto de melhoria 1) e a implementação de HITL no harness (ponto de melhoria 5).
