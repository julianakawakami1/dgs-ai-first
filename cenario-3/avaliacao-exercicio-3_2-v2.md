# Avaliação do Exercício 3.2 (v2) — Revisão Crítica de Código Gerado por IA

## Resumo

Entregável excelente. A v2 incorporou todas as 6 melhorias sugeridas na avaliação anterior de forma orgânica e bem integrada. As referências aos cenários 1 e 2 agora permeiam o documento inteiro (não são apêndices soltos), os testes unitários demonstram preocupação com qualidade de engenharia, a análise de divergência de severidade do `attendantEmail` é o ponto alto do entregável, e a seção de limitações mostra maturidade técnica. O score subiu de 2.8 para 3.0.

---

## Scores por Dimensão

| Dimensão | Score v1 | Score v2 | Justificativa v2 |
|----------|----------|----------|-------------------|
| D1 — Domínio Conceitual | 3 | 3 | Mantém e aprofunda. A conclusão agora conecta explicitamente o AGENTS.md ao conceito de harness e HITL do cenário 3, e explica como a validação Zod deste handler complementa o `response-validator.ts` nas camadas de Verification loops e Guardrails. A frase "o harness não é só o código de validação de respostas do assistente, mas também o processo de revisão do próprio código" demonstra compreensão conceitual madura. |
| D2 — Uso de Ferramentas | 3 | 3 | Mantém. O prompt do Claude foi revisado para incluir pedido de severidade, alinhando a saída com a escala da revisão humana. A nota explicativa sobre o código original ser fornecido pelo exercício (não gerado em tempo real) é um bom toque de transparência. |
| D3 — Qualidade do Entregável | 3 | 3 | Elevado na prática. Agora inclui testes unitários do schema Zod com Vitest (4 test cases cobrindo rejeição de range, campo obrigatório, input válido, e formato de email), discussão sobre DI para testabilidade do handler, e seção de limitações com próximos passos. O arquivo `feedback-handler.test.ts` separado reforça que o código é tratado como artefato de engenharia real. |
| D4 — Pensamento Crítico | 3 | 3 | Fortalecido. A tabela comparativa agora inclui colunas de severidade para ambas as revisões, e a análise da divergência no `attendantEmail` (Crítica vs. Alta) é o ponto mais forte do entregável — demonstra que o participante entende *por que* a calibração humana importa (contexto regulatório LGPD, dados de atendentes) e não apenas *que* existe diferença. A seção de limitações (idempotência, rate limiting, partition key, DI) mostra capacidade de olhar além do imediato. |
| D5 — Aplicabilidade ao Projeto | 3 | 3 | Salto significativo (era 2). Referências aos cenários anteriores agora estão distribuídas naturalmente: AGENTS.md como "constitution" do cenário 2 (Parte 1), guardrail de structured outputs e `response-validator.ts` do exercício 3.1 (Problema 1 e código reescrito), camada de Observability do harness (Problema 2), guardrail de PII/LGPD como decisão transversal (Problema 3), `infra/modules/cosmos.bicep` do Anexo C (limitações). Não são menções forçadas — cada uma aparece no contexto certo. |

**Score do exercício: 3.0**

---

## Verificação de Armadilhas

| Armadilha Obrigatória | Identificada na Revisão Humana? | Observação |
|------------------------|--------------------------------|------------|
| `as any` sem validação Zod | ✅ Sim — Problema 1 | Agora conecta com guardrail de structured outputs do cenário 2 |
| `console.log` em vez de pino | ✅ Sim — Problema 2 | Agora referencia a camada de Observability do harness |
| `require` dinâmico | ✅ Sim — Problema 4 | Mantém a explicação sobre tree-shaking e instanciação |
| `attendantEmail` logado | ✅ Sim — Problema 3 | Agora com referência ao guardrail de PII como decisão transversal do projeto |

**Resultado: 4/4 armadilhas identificadas antes do Claude.**

---

## Pontos Fortes

1. **Análise de divergência de severidade.** A discussão sobre por que o humano classificou `attendantEmail` como Crítica e o Claude como Alta é o tipo de reflexão que demonstra pensamento crítico genuíno. Não é "concordamos em tudo" nem "o Claude errou" — é uma análise de *por que* as avaliações diferem e o que isso revela sobre as limitações da ferramenta.

2. **Integração orgânica com cenários anteriores.** As referências aos artefatos dos cenários 1 e 2 não parecem adicionadas por obrigação — cada uma aparece onde faz sentido técnico. A conexão entre a validação Zod do handler e o `response-validator.ts` do exercício 3.1 como camadas complementares do harness é particularmente boa.

3. **Seção de limitações com profundidade técnica.** Os 4 pontos levantados (idempotência, rate limiting, partition key, DI) são problemas reais e relevantes, não itens genéricos de checklist. A menção ao `cosmos.bicep` do Anexo C para alinhar a partition key mostra visão de sistema.

---

## Melhorias Residuais (baixo impacto — o entregável já está no topo da escala)

As sugestões abaixo são refinamentos que não afetariam o score (já é 3.0), mas poderiam enriquecer o entregável caso o participante queira ir além.

### 1. Extrair o schema Zod para módulo compartilhado

Nos testes, o `FeedbackInputSchema` é redefinido manualmente (copiado do handler). Em um projeto real, o schema seria exportado do handler (ou de um módulo `schemas/feedback.ts`) e importado no teste. Adicionar um comentário sobre isso reforçaria a visão de arquitetura.

### 2. Teste de não-vazamento de PII nos logs

Um teste que verificasse que o log `info` do handler **não** contém `attendantEmail` seria uma conexão elegante entre o guardrail de PII (Problema 3) e a testabilidade. Algo como:

```typescript
it('não loga attendantEmail', async () => {
  // Verificar que o logger.child().info() não recebe o campo attendantEmail
});
```

Isso transformaria uma regra do AGENTS.md em verificação automatizada — o conceito de "guardrail em código" que o cenário 3 enfatiza.

### 3. Mencionar `z.strict()` como defesa contra campos extras

O schema Zod atual usa `z.object()`, que por padrão aceita e descarta campos extras no payload. Usar `z.object().strict()` rejeitaria payloads com campos não previstos, o que seria uma camada adicional de defesa. Isso poderia ser mencionado como observação na revisão ou como item de limitação.

### 4. Discutir o trade-off de `authLevel: 'anonymous'`

A seção de limitações menciona rate limiting, mas não discute o `authLevel: 'anonymous'` em si. Em produção, esse endpoint provavelmente deveria exigir autenticação (Azure AD, API key, ou token JWT). O rate limiting sozinho não resolve o problema se qualquer pessoa na internet pode enviar feedbacks.

---

## Classificação

**Score: 3.0 — Aprovado com distinção (topo da faixa 2.5–3.0)**

Entregável completo, correto, profundamente conectado ao projeto NovaTech, com pensamento crítico demonstrado em todas as partes. As 4 armadilhas obrigatórias foram identificadas na revisão humana, a comparação com o Claude é honesta e analítica, o código reescrito é funcional e bem documentado, e os testes e limitações mostram maturidade de engenharia.

---

## Tópicos da Trilha para Reforço

Nenhum. Score máximo atingido.
