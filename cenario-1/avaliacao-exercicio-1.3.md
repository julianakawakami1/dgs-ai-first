# Avaliação do Exercício 1.3 — Construção de Pipeline de RAG com Ferramentas Open-Source

> **Programa:** Trilha de Certificação AI First — DGS / DB1 Global Software
> **Papel:** Desenvolvedor
> **Cenário:** 1 — Entendimento e Contexto
> **Exercício:** 1.3 — Construção de pipeline de RAG com ferramentas open-source
> **Data da avaliação:** 02/06/2026

---

## Resumo

Entregável de alta qualidade que demonstra domínio técnico sólido e pensamento crítico excepcional. O participante construiu um pipeline funcional de ponta a ponta (ingestão → embedding → busca → montagem de prompt), executou 7 testes (2 a mais que o mínimo exigido), e produziu uma análise honesta e profunda das limitações — identificando 4 problemas sistêmicos com propostas de correção em múltiplos níveis. A decisão de usar TF-IDF+LSA em vez de neural embeddings foi bem justificada pela restrição de ambiente e transformada em oportunidade pedagógica para demonstrar as limitações de embeddings léxicos vs. semânticos.

---

## Scores por Dimensão

| Dimensão | Score | Justificativa |
|----------|-------|---------------|
| D1 — Domínio Conceitual | 3 | O participante demonstra compreensão profunda de RAG como sistema de engenharia de dados, não apenas chamada de API — afirmação que sustenta com evidência concreta dos testes. Entende a diferença entre similaridade lexical e semântica, explica por que TF-IDF falha em contextos específicos (polissemia de "prazo", tabelas markdown como tokens sem significado), e articula conceitos como lost-in-the-middle, orçamento de contexto, e Reciprocal Rank Fusion com precisão técnica. A observação de que "problemas de retrieval se propagam para a geração, mesmo com prompts bem construídos" (Seção 7) demonstra compreensão sistêmica do pipeline RAG. |
| D2 — Uso de Ferramentas | 2 | O pipeline foi claramente construído com código funcional, e o participante usou Claude para análise. No entanto, **não há evidência explícita do uso do GitHub Copilot** — não foram apresentados prints de prompts/completions do Copilot durante a geração do código, conforme exigido pelo enunciado. O exercício pede explicitamente "com evidência do Copilot" no entregável, e os critérios da skill do papel requerem "Prompts/completions do Copilot na geração do código". A ausência dessa evidência limita o score. Há iteração visível na análise dos testes e nas propostas de correção em múltiplos níveis, o que evita score 1. |
| D3 — Qualidade do Entregável | 3 | O entregável é completo e excede os requisitos: pipeline funcional de 804 linhas com código bem estruturado, 31 chunks com metadados, 7 testes documentados (acima do mínimo de 5), inventário completo dos chunks, prompts montados salvos em arquivo, saída do console documentada, estrutura de projeto organizada. O código roda e produz resultados reais — scores de similaridade, rankings, e chunks recuperados são apresentados com dados concretos. O system prompt inclui guardrails específicos ao domínio NovaTech (regras sobre cargas perigosas, versionamento, diferenciação normativo/informal). Outro desenvolvedor do time poderia clonar o repositório e executar sem pedir esclarecimentos. |
| D4 — Pensamento Crítico | 3 | Este é o ponto mais forte do entregável. O participante não apenas aceita os resultados do pipeline — ele os disseca criticamente. Identifica que em 6 de 7 testes o retrieval falha de alguma forma. Reconhece explicitamente que o chunk POL-001 §3.2 ("NÃO são elegíveis para devolução") está ausente do contexto no Teste 2 e analisa as consequências dessa ausência para a geração (Seção 7). Identifica 4 problemas sistêmicos com propostas em múltiplos níveis (ingestão, retrieval, prompt). As propostas são concretas e técnicas: filtro de versionamento pós-busca, score ponderado por confiabilidade de fonte, linearização de tabelas, RRF híbrido. A decisão consciente de usar TF-IDF e depois demonstrar suas limitações evidencia maturidade técnica. |
| D5 — Aplicabilidade ao Projeto | 3 | Profundamente conectado ao contexto NovaTech. Referencia documentos específicos (POL-001, PROC-042 v1/v2, SLA-2024, FAQ-Atendimento), seções com números exatos (§3.2, §3.5), valores do domínio (multiplicador Sudeste 1.0 vs 1.1, SLA Gold 2h/24h), e cenários operacionais reais (atendente perguntando sobre carga perigosa, cálculo de frete para 600kg para Manaus). O system prompt inclui guardrails específicos ao domínio (não inventar multiplicadores, diferenciar normativo de informal, verificar exceções para cargas perigosas). O tratamento diferenciado por tipo de documento (POL normativo, FAQ informal) reflete entendimento da estrutura documental da empresa. |

**Score do exercício: 2.8**

---

## Verificação de Armadilhas

O exercício 1.3 não possui armadilhas intencionais formais como o 1.2 (pergunta sobre carga perigosa no system prompt). Porém, os critérios da skill do desenvolvedor mencionam pontos críticos que foram verificados:

| Ponto de verificação | Status |
|---------------------|--------|
| "LangChain sem entender o que está abstraído → D1 ≤ 2" | **Não se aplica.** O participante optou por código manual sem LangChain, justificando "controle total do pipeline, menos dependências". Demonstra que entende o que cada etapa faz. |
| "Chunking fixo sem justificativa" (Red flag ≤ 1) | **Não se aplica.** O chunking semântico por seção markdown é detalhadamente justificado com exemplos concretos (tabela de multiplicadores, exceções de devolução, FAQ). |
| "Problemas inventados" (Red flag ≤ 1) | **Não se aplica.** Os 4 problemas são derivados diretamente dos resultados dos testes, com evidência numérica (scores, posições no ranking, chunks ausentes). |
| Copilot evidenciado | **⚠️ Parcialmente.** O entregável menciona o uso de GitHub Copilot mas não inclui screenshots ou transcrições de prompts/completions. |

---

## Pontos Fortes

1. **Análise honesta e autocrítica dos resultados.** Em vez de apresentar o pipeline como sucesso, o participante reconhece que 6 de 7 testes falharam parcialmente e usa essas falhas como material de aprendizado. A análise do Teste 2 (carga perigosa) é particularmente sofisticada: conecta a ausência do chunk normativo no retrieval com o risco de resposta incorreta na geração, demonstrando visão sistêmica do pipeline RAG.

2. **Propostas de correção em múltiplos níveis com profundidade técnica.** Os 4 problemas identificados não ficam em observações vagas — cada um vem com 2-3 propostas concretas (ingestão, retrieval, prompt) e nomes de funções/técnicas específicas (deduplicate_versions, rerank_by_confidence, Reciprocal Rank Fusion, linearização de tabelas). Isso demonstra capacidade de ir além do diagnóstico para a ação.

3. **Justificativa de decisões técnicas com trade-offs explícitos.** A escolha de TF-IDF+LSA, o chunking semântico, o filtro de 30 palavras mínimas, e a ausência de LangChain são todos justificados com raciocínio técnico e trade-offs aceitos conscientemente. Isso demonstra que o participante opera como engenheiro, não como executor de tutorial.

---

## Pontos de Melhoria

1. **Evidência do uso do GitHub Copilot ausente.** O enunciado pede explicitamente "com evidência do Copilot" e a skill de avaliação lista "Prompts/completions do Copilot na geração do código" como critério de score 3. Sem prints, screenshots ou transcrições mostrando a interação com o Copilot durante o desenvolvimento, não é possível avaliar como a ferramenta foi utilizada no ciclo de geração de código. **Ação:** Incluir ao menos 3-4 screenshots ou transcrições de momentos-chave da interação com o Copilot (ex: geração da classe EmbeddingModel, função de busca, montagem de prompt).

2. **Ausência de respostas do Claude para os prompts montados.** O exercício pede (Tarefa item 3): "cole o prompt montado pelo pipeline no Claude e obtenha a resposta. Avalie: está correta? Citou fonte? Respeitou guardrails?" O entregável mostra o prompt montado (Seção 7) e antecipa que a resposta seria incorreta pela ausência do chunk normativo, mas não apresenta a resposta real do Claude nem sua avaliação. **Ação:** Executar ao menos 3 dos 7 prompts no Claude, colar as respostas, e avaliar cada uma quanto a correção, citação de fontes e respeito aos guardrails.

3. **Comparação com gabarito do Anexo B poderia ser mais estruturada.** A comparação existe e é boa, mas varia em formato entre os testes. Um formato padronizado (ex: tabela "chunk esperado | recuperado? | posição | score") tornaria a análise mais fácil de auditar e comparar entre testes. **Ação:** Criar uma tabela-resumo consolidada dos 7 testes com métricas de recall (% de chunks esperados que foram recuperados no top-5).

---

## Classificação

**Score: 2.8 → Aprovado com distinção**

---

## Tópicos da Trilha para Reforço

O score geral é alto (2.8), mas o gap principal está na dimensão D2 (Uso de Ferramentas). Recomendações pontuais:

- **Evidenciação de ferramentas de IA assistida ao código:** Revisitar as práticas de documentação do ciclo de uso do Copilot (prompts, completions aceitas/rejeitadas, iterações). Na trilha, a demonstração de uso é tão importante quanto o uso em si — a evidência permite avaliar se houve julgamento técnico na aceitação/rejeição das sugestões.
- **Ciclo completo de RAG (retrieval → geração → avaliação):** O pipeline de retrieval está excelente, mas o ciclo completo inclui avaliar as respostas geradas pelo LLM a partir dos chunks recuperados. Fechar esse ciclo nos testes fortaleceria a demonstração de domínio end-to-end.
