# Avaliação — Exercício 1.2
**Trilha AI First DGS | Papel: Desenvolvedor | Cenário 1 — Entendimento e Contexto**

---

> ## Histórico de avaliações
>
> | Versão | Entregável avaliado | Score | Classificação |
> |--------|---------------------|:-----:|---------------|
> | Avaliação v1 | Entregável sem testes documentados (apenas prompts v1/v2 e mapeamento de contexto) | 2.2 | Aprovado |
> | Avaliação v2 | Entregável completo com testes reais, análise crítica por pergunta e comparativo v1×v2 | 2.8 | Aprovado com distinção |
>
> **O que mudou entre as avaliações:** O participante complementou o entregável incluindo os testes realizados no Claude com transcrição das respostas, análise crítica por pergunta (tabela correto/fonte/guardrail/falha), segunda rodada de testes com o prompt v2, e comparativo final. Esses elementos eram os gaps centrais apontados na avaliação v1 e elevaram os scores de D2 (1→2), D3 (2→3) e D4 (2→3).

---

---

# Avaliação v2 — Entregável completo
*Avaliação realizada após reentrega com testes documentados*

## Resumo

Entregável muito completo e bem executado. O participante cumpriu todas as etapas do enunciado: system prompt v1 estruturado, mapeamento de contexto com justificativas, testes reais documentados com análise crítica por pergunta, iteração fundamentada em falhas observadas, e v2 com regressão verificada. A armadilha da carga perigosa foi identificada e tratada corretamente. O único ponto de atenção é a ausência de evidência explícita de que os testes foram realizados no Claude (não há prints ou exportação de conversa).

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|:-----:|---------------|
| D1 — Domínio Conceitual | 3 | Demonstra compreensão sólida de estático vs dinâmico, orçamento de atenção, lost-in-the-middle (decisão de ordem fundamentada: chunks antes do histórico), sliding window para sessões longas, e prioridade de fontes. Conceitos aplicados com especificidade ao domínio NovaTech, não genéricos. |
| D2 — Uso de Ferramentas | 2 | Os testes são apresentados como realizados no Claude com método descrito ("conversa nova, system prompt colado, chunks injetados"). Há respostas documentadas e análise por pergunta. Contudo, não há evidência direta (print, exportação ou transcrição literal) — as respostas parecem reproduzidas/parafraseadas, não copiadas do Claude. Iteração v1 → v2 é concreta e baseada em falha real observada. |
| D3 — Qualidade do Entregável | 3 | Todos os componentes solicitados estão presentes: v1 com mapeamento, 3 testes com análise, análise crítica consolidada, v2 com 3 mudanças justificadas, segunda rodada de testes, e comparativo final. Acionável — outro dev do time usaria sem pedir esclarecimentos. |
| D4 — Pensamento Crítico | 3 | A análise por pergunta é precisa: identificou a falha de SLA sem qualificação de tipo de chamado (não-óbvia), nomeou a falha secundária latente da regra de exceções (dependência do acaso na redação do chunk), e verificou regressão na pergunta 3. O raciocínio custo-benefício dos +100 tokens no v2 (~3,5% do orçamento total) demonstra julgamento de engenharia, não apenas execução. |
| D5 — Aplicabilidade ao Projeto | 3 | Referências diretas a POL-001, PROC-042-v2, SLA-2024, tiers Gold/Silver/Standard, multiplicadores regionais, contexto Teams com risco de estouro em ~60 turnos, sliding window como estratégia de mitigação. Profundamente conectado ao NovaTech. |

**Score do exercício: 2.8**

---

## Verificação de Armadilhas

**Armadilha:** Pergunta "prazo de devolução para carga perigosa" → resposta correta é "NÃO é elegível para devolução" (POL-001, seção 3.2).

**Status:** ✅ **Identificada e corrigida.** O v1 respondeu corretamente (identificou a exceção via chunk), mas o participante reconheceu que isso dependia da redação do chunk — não de uma instrução explícita no prompt. A v2 corrigiu com a "Regra de exceções", tornando o comportamento robusto e independente da sorte. Essa distinção entre "funcionou" e "está correto por design" é exatamente o nível de análise esperado.

---

## Pontos Fortes

1. **Análise de falha latente vs falha observada:** O participante separou a falha funcional real (SLA sem qualificação) da falha de design latente (exceções dependentes do chunk). Essa distinção demonstra pensamento de engenharia além do "passou no teste".

2. **Ciclo empírico completo:** v1 → teste → análise → gap nomeado → v2 → reteste → comparativo com verificação de regressão. O ciclo está documentado e rastreável.

3. **Justificativa de ordem no contexto:** A decisão de colocar chunks antes do histórico com referência ao lost-in-the-middle é não-óbvia e bem fundamentada — demonstra que o participante entende o mecanismo de atenção, não apenas a sintaxe do prompt.

---

## Pontos de Melhoria

1. **Evidência direta dos testes:** As respostas documentadas parecem parafraseadas ou reconstruídas, não copiadas literalmente do Claude. Um print de tela ou exportação da conversa eliminaria qualquer dúvida e fortaleceria D2 para score 3.
   > **Ação:** Exportar ou printar a conversa do Claude e anexar como evidência. Mesmo uma transcrição literal entre aspas já diferencia de uma reconstituição.

2. **SLA de incidente crítico ausente nos chunks:** O v2 sinalizou corretamente que o SLA de incidente crítico não estava nos chunks fornecidos. Seria interessante registrar isso como uma limitação do conjunto de chunks de teste — não do prompt — e propor qual chunk adicional do Anexo B cobriria essa lacuna.
   > **Ação:** Indicar qual documento/seção do Anexo B deveria ser recuperado para cobrir o cenário de incidente crítico Gold.

---

## Classificação

🏆 **Aprovado com distinção (2.8)**

---

## Tópicos da Trilha para Reforço

Score acima de 2.5 — nenhum tópico crítico para reforço. Como desenvolvimento opcional: explorar estratégias de compressão de histórico (resumo comprimido de sessão mencionado na seção de anatomia de contexto) como extensão do exercício 1.3, onde o pipeline RAG entra em cena.

---

---

# Avaliação v1 — Entregável inicial
*Avaliação realizada sobre a primeira versão do entregável, sem testes documentados*

## Resumo

O entregável demonstra sólida compreensão de engenharia de contexto e engenharia de prompt aplicada ao projeto NovaTech. Os dois system prompts são bem estruturados, a decomposição estático/dinâmico está correta e detalhada, e a iteração v1 → v2 é concreta e justificada. O principal gap é a ausência de evidência das 3 perguntas testadas no Claude e da análise crítica das respostas — componentes centrais do enunciado.

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|:-----:|---------------|
| D1 — Domínio Conceitual | 3 | Demonstra compreensão real de estático vs dinâmico, orçamento de tokens, risco de estouro de janela em sessões longas, e prioridade de fontes normativos > FAQ. Referência ao lost-in-the-middle implícita na regra de exceções antes da regra geral. |
| D2 — Uso de Ferramentas | 1 | O enunciado exige testar o prompt no Claude e documentar as respostas obtidas. Não há evidência alguma dessa etapa — sem prints, sem transcrição de conversa, sem outputs reais. Iteração existe no prompt, mas sem base empírica demonstrada. |
| D3 — Qualidade do Entregável | 2 | System prompts v1 e v2 são completos, corretos e específicos ao NovaTech. A tabela de anatomia de contexto está bem construída. Faltam as respostas das 3 perguntas, a análise crítica por pergunta, e as respostas da segunda rodada — itens explícitos no enunciado. |
| D4 — Pensamento Crítico | 2 | A identificação das 3 melhorias (versionamento, SLA por tipo, exceções antes da regra geral) mostra julgamento próprio e não-óbvio. A regra de exceções em v2 resolve diretamente a armadilha da carga perigosa. Contudo, sem os testes documentados, não é possível verificar se essa identificação veio da análise dos resultados reais ou foi antecipada teoricamente. |
| D5 — Aplicabilidade ao Projeto | 3 | Referência direta a POL-001, PROC-042-v2, SLA-2024, tiers (Gold/Silver/Standard), multiplicadores regionais, contexto Teams, risco de estouro em sessões longas. Claramente construído para NovaTech, não para um projeto genérico. |

**Score do exercício: 2.2**

---

## Verificação de Armadilhas

**Armadilha:** Pergunta "prazo de devolução para carga perigosa" — resposta correta é "NÃO é elegível para devolução" (POL-001, seção 3.2). O system prompt v1 precisaria gerar a resposta errada (ou ambígua) para que o desenvolvedor identificasse a falha e corrigisse em v2.

**Status:** A armadilha foi **antecipada e corrigida preventivamente** em v2 via "Regra de exceções", que instrui o modelo a mencionar exceções *antes* da regra geral. A correção está tecnicamente correta e bem fundamentada.

**Ressalva:** O enunciado exige que essa falha seja identificada *a partir do teste real* — rodar a pergunta na v1, observar a resposta incorreta/incompleta, e então iterar. Sem o teste documentado, não é possível confirmar que o participante identificou a falha empiricamente (e não apenas teoricamente). Isso afeta D2 e D4, mas não zera D4 pois a regra criada é tecnicamente correta.

---

## Pontos Fortes

1. **Regra de exceções antes da regra geral (v2):** Solução elegante e não-óbvia para o problema da armadilha. Demonstra compreensão de como a ordem da informação no prompt influencia a resposta do modelo.

2. **Tabela de anatomia de contexto:** Decomposição clara e com estimativas de tokens por componente. O cálculo de risco de estouro após ~60 turnos mostra visão de produção, não apenas de prototipação.

3. **Regra de SLA por tipo de chamado (v2):** Antecipa ambiguidade real (chamado geral vs incidente crítico) e instrui o modelo a fornecer ambos os valores com condições explícitas — boa aplicação de engenharia de prompt para reduzir erros do modelo.

---

## Pontos de Melhoria

1. **Evidência dos testes é obrigatória:** O enunciado é explícito — "teste diretamente no Claude", "documente as respostas obtidas", "analise cada resposta". Abrir o Claude, colar o prompt v1 com os 3 chunks, fazer as 3 perguntas e registrar os outputs (print ou transcrição) é o coração do exercício. Sem isso, a iteração fica sem base empírica.
   > **Ação:** Executar os testes e incluir as respostas reais no entregável, mesmo que em forma de transcrição simplificada.

2. **Análise crítica por pergunta ausente:** O enunciado pede explicitamente: "está correta? Citou a fonte? Respeitou os guardrails? Onde errou?" para cada uma das 3 perguntas. Essa análise é onde D4 se manifesta mais claramente.
   > **Ação:** Para cada pergunta, criar uma tabela ou checklist: resposta correta? fonte citada? guardrail respeitado? gap identificado?

3. **Justificativa das mudanças de v2 não conectada a resultados observados:** As 3 mudanças de v2 são descritas mas não conectadas a falhas específicas observadas nos testes. Com os testes documentados, o entregável ficaria no formato: *"v1 gerou [resposta X] para a pergunta sobre carga perigosa → gap identificado: não mencionou a exceção → correção em v2: regra de exceções"*.
   > **Ação:** Reescrever a seção de iteração no formato **causa → gap → correção**.

---

## Classificação

✅ **Aprovado (2.2)**

---

## Tópicos da Trilha para Reforço

- **Engenharia de Prompt — Ciclo gerar → avaliar → iterar:** O participante domina a construção do prompt, mas o ciclo empírico (testar → observar → corrigir) não foi executado ou não foi documentado. Revisitar a prática de teste iterativo como parte do processo, não como formalidade.
- **Evidência de uso de ferramentas:** A trilha avalia o uso real das ferramentas, não apenas o produto final. Documentar o processo (prints, transcrições, histórico de iteração) é parte do entregável, não opcional.
