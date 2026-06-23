# Code Review — Exercício 3.1: Structured Output e Verificações Determinísticas

## Contexto

Revisão do módulo `response-validator.ts` após a primeira implementação (simulando o que o Copilot geraria), com identificação de problemas e correções aplicadas.

---

## Problemas identificados

### Problema 1 — Schema aceitava campos extras (severidade: alta)

Na versão inicial, o schema Zod usava `z.object(...)` sem `.strict()`. Isso significa que o LLM poderia incluir campos arbitrários na resposta JSON (por exemplo, `internal_notes`, `debug_info`, ou qualquer chave inventada) e o schema aceitaria silenciosamente. Em produção, campos extras podem vazar informação interna do modelo ou causar comportamento inesperado no frontend.

**Correção:** adicionado `.strict()` ao schema, que rejeita qualquer chave não declarada explicitamente. Teste `rejeita campos extras (strict mode)` cobre esse caso.

### Problema 2 — Regex de "carga perigosa + devolução" era simplista demais (severidade: alta)

Uma abordagem ingênua seria usar um único regex como `/carga perigosa.*devolução/i`, que falharia em variações comuns da língua portuguesa: "devolver cargas perigosas" (ordem invertida), "devolução de cargas perigosas" (plural), "devolvida" (particípio). Além disso, a detecção de negativa com um único padrão `/não/` geraria falsos positivos — "não é possível" é negativa legítima, mas "não se preocupe, a devolução é possível" contém "não" e mesmo assim afirma que é possível.

**Correção:** a implementação usa dois padrões separados (um para "carga(s) perigosa(s)", outro para variações de "devolução/devolver/devolvida") e uma lista de indicadores de negativa que cobrem frases reais do domínio: "não são elegíveis", "tratamento especial", "Gestão de Riscos", "ramal 4500", "proibida", "exceção", "vedada". Isso alinha o guardrail com a linguagem real da POL-001.

### Problema 3 — source_document aceitava valores genéricos (severidade: média)

O Zod garante `min(1)` (não pode ser string vazia), mas o LLM frequentemente preenche o campo com textos evasivos como "N/A", "Nenhum", "Não disponível" ou "none" quando não tem certeza da fonte. Esses valores passariam na validação de schema mas violariam o guardrail de que "toda resposta DEVE conter o campo source_document".

**Correção:** adicionada uma segunda camada de validação com regex que detecta padrões genéricos conhecidos. Coberto por testes parametrizados (`it.each`).

### Problema 4 — Logging não estruturado (severidade: baixa)

Na primeira versão o log usaria `console.log` ou `console.warn`, violando a convenção do AGENTS.md que exige `pino` para logging estruturado. Logs não estruturados são difíceis de filtrar em produção e impossibilitam alertas automáticos baseados em campos.

**Correção:** todos os logs usam `logger.warn` e `logger.info` do pino, com objetos estruturados contendo `reason`, `raw`/`parsed`, e `answer` conforme o caso. Nenhum dado pessoal é logado (o harness nunca recebe dados do atendente — apenas a resposta do LLM).

---

## Distinção: prompt (probabilístico) vs código (determinístico)

O system prompt pode instruir o LLM a "sempre incluir a fonte" e "nunca afirmar que carga perigosa pode ser devolvida". Mas essas instruções são probabilísticas — o modelo pode ignorá-las sob pressão de contexto, em edge cases, ou por variação estocástica na geração.

O harness de código é determinístico: se o campo `source_document` estiver vazio ou genérico, a resposta é bloqueada 100% das vezes. Se o texto mencionar carga perigosa + devolução sem negativa, é bloqueado 100% das vezes. Não há exceção, não há variação.

A combinação é complementar: o prompt reduz a frequência de respostas problemáticas (o LLM já tenta acertar), e o harness garante que as que escapam nunca chegam ao atendente.

---

## Resumo dos entregáveis

| Artefato | Caminho |
|----------|---------|
| Schema Zod | `src/shared/types.ts` |
| Response Validator | `src/services/response-validator.ts` |
| Tipos e erros | `src/shared/types.ts`, `src/shared/errors.ts` |
| Logger | `src/shared/logger.ts` |
| Testes unitários (28) | `tests/unit/response-validator.test.ts` |
| Este code review | `code-review-exercicio-3.1.md` |
