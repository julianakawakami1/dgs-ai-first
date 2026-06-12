# Avaliação do Exercício 1.1
**Trilha de Certificação AI First — DGS / DB1 Global Software**
**Papel:** Desenvolvedor
**Cenário:** 1 — Entendimento e Contexto
**Exercício:** 1.1 — Análise de viabilidade técnica com fundamentos de LLM e engenharia de contexto

---

## Resumo

O entregável é excepcionalmente robusto para o perfil Desenvolvedor — vai além do mínimo exigido em praticamente todos os critérios, com análise técnica profunda e iteração demonstrada de forma estruturada. A v2 não é cosmética: há 9 lacunas identificadas na v1, cada uma com aprofundamento técnico concreto e acionável, muitas delas tocando em riscos sutis que vão além do óbvio (drift semântico, qualidade de embeddings em português, security trimming). O documento seria utilizável por um Tech Lead ou arquiteto sem precisar de esclarecimentos adicionais.

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|-------|---------------|
| D1 — Domínio Conceitual | 3 | Demonstra compreensão operacional de tokens (cálculo revisado com justificativa para 600 palavras/pág), lost in the middle aplicado ao orçamento real (5–7 chunks com reranking por posição), context window decomposta em estático/dinâmico com o problema do histórico de sessão quantificado (~800 tokens/turno × 25 turnos). Vai além do enunciado ao mencionar drift semântico, recall@5, cosine threshold e qualidade de embeddings multilíngues — todos conceitos corretos e contextualizados. |
| D2 — Uso de Ferramentas | 3 | Iteração v1 → v2 é concreta, listada explicitamente no início do documento com 9 pontos de melhoria específicos. O ciclo gerar → avaliar → iterar é visível: a v1 foi criticada com precisão ("estimativa de ~3.000 tokens de histórico — ingênuo") e a v2 incorpora os feedbacks com solução técnica (janela deslizante de 5 turnos, sumário comprimido). Evidência de uso do Claude está implícita na estrutura da revisão crítica, mas não há transcrição de prompt/resposta — ponto abaixo do ideal para D2 máximo em avaliação humana. |
| D3 — Qualidade do Entregável | 3 | Completo: cobre todos os 4 tipos de fonte, estimativa de tokens com cálculo explícito, orçamento de contexto decomposto, chunking justificado, riscos priorizados com tabela de apêndice, e 3 perguntas ao Tech Lead acionáveis. Correto: os números são consistentes (128K - 2K system - 20K histórico ≈ 102K, com 5–7 chunks × 500 tok = 2.500–3.500). Específico ao NovaTech: referencia PROC-042 v1/v2, FAQ-32, FAQ-38, 320 chamados/dia, meta de 2 min, Azure Document Intelligence, Graph API, Confluence Cloud. Outro dev do time usaria sem perguntar. |
| D4 — Pensamento Crítico | 3 | Análise própria é substantiva e precede o resultado final — o participante identificou os pontos fracos da v1 e os incorporou com julgamento técnico, não apenas aceitando o output. Exemplos de análise não-óbvia: (1) a instrução de prioridade no prompt não é suficiente quando chunks contraditórios têm scores similares — solução correta é filtro de deduplicação no pipeline, não no prompt; (2) não indexar FAQ para domínios de alto risco é uma decisão de arquitetura que vai além do óbvio; (3) o reset por similaridade < 0.4 para detectar mudança de assunto é uma proposta técnica original e plausível. |
| D5 — Aplicabilidade ao Projeto | 3 | Profundamente ancorado no contexto NovaTech: 320 chamados/dia, redução de 12 → 2 min, PROC-042-v2, SLA-2024, multiplicadores Norte 1.6 vs 1.8, FAQ-32/FAQ-38, Azure como infraestrutura existente, SharePoint/Confluence como fontes reais, prazo de 3 meses com sprint de ajuste, Compliance/Comercial como perfis de acesso. Nada neste documento poderia ser reutilizado para "qualquer projeto de RAG" sem modificação. |

**Score do exercício: 3.0**

---

## Verificação de Armadilhas

O exercício 1.1 não possui armadilhas intencionais listadas na skill do Desenvolvedor (armadilhas estão nos exercícios 1.2 e 1.3). Nenhuma verificação obrigatória neste ponto.

---

## Pontos Fortes

**Iteração genuína e documentada.** A seção "Revisão crítica — o que a v1 errou" no início do documento é o padrão correto: o participante explicita o que estava errado antes de mostrar a correção. Isso torna o raciocínio auditável.

**Decisões de arquitetura com justificativa técnica.** A recomendação de mover a lógica de deduplicação de versões para o pipeline (e não para o prompt) demonstra maturidade técnica — prompt engineering não é a solução para todo problema de retrieval.

**Gestão de riscos estruturada e honesta sobre incerteza.** O apêndice de riscos com probabilidade × impacto × status na v1 é acionável para um Tech Lead. A nota sobre estimativa de tokens ("não são todos os tokens brutos que entram no índice") é intelectualmente honesta — o participante não infla os números para parecer mais completo.

---

## Pontos de Melhoria

**Ausência de transcrição do prompt usado com o Claude.** A skill exige "Claude identificou pontos fracos; Dev incorporou" — o documento mostra que a incorporação aconteceu, mas não há evidência do prompt enviado nem da resposta recebida. Para avaliação humana com critério de autenticidade, incluir ao menos um trecho da conversa ou o prompt original seria decisivo para D2.

**Estratégia de chunking poderia ser mais prescritiva.** O documento menciona "5–7 chunks" e "chunking hierárquico para wiki", mas não especifica tamanho de overlap, tratamento de chunk boundary (onde cortar um parágrafo longo), ou como lidar com tabelas multi-linha que ultrapassam 500 tokens. A skill pede "chunking justificado pelo tipo de pergunta" — o link entre tipo de pergunta esperada (multi-domínio vs. factual vs. procedimental) e o tamanho/overlap do chunk poderia ser mais explícito.

**Perguntas ao Tech Lead poderiam incluir critério de go/no-go.** As 3 perguntas são boas, mas são abertas. Torná-las mais cirúrgicas — "se o recall@5 ficar abaixo de X%, o cronograma de 3 meses é inviável" — aumentaria a utilidade para tomada de decisão.

---

## Classificação

**Aprovado com distinção (3.0)**

---

## Tópicos da Trilha para Reforço

Score 3.0 — nenhum tópico de reforço necessário. O participante demonstra domínio sólido em todos os tópicos avaliados neste exercício: fundamentos de LLM (tokens, context window), engenharia de contexto (orçamento de atenção, lost in the middle, estático vs. dinâmico) e RAG (desafios de extração por tipo de fonte). O único gap menor (evidência explícita do uso do Claude) é de documentação, não de compreensão.
