# Análise de viabilidade técnica — Assistente RAG NovaTech
**Exercício 1.1 — Papel: Desenvolvedor**
**Versão:** 2.0 (com revisão crítica incorporada)
**Data:** 2024

---

## Revisão crítica — o que a v1 errou

Antes de apresentar a análise revisada, os pontos fracos identificados na versão anterior:

- Estimativa de tokens subestimada: 300 palavras/página é baixo para documentos de logística com tabelas densas
- Histórico de sessão no Teams estimado em ~3.000 tokens — irreal para atendimento longo com 10+ turnos
- Custo de embedding na ingestão inicial e re-ingestões mensais não foi orçado
- Latência de resposta ignorada — crítico para atendimento ao cliente
- Drift semântico entre re-ingestões não foi abordado
- Controle de acesso por perfil de atendente foi completamente omitido
- Perguntas multi-domínio não foram consideradas na estratégia de chunking
- Qualidade de embeddings em português não foi mencionada
- Limitações de rate limit da Graph API do SharePoint foram simplificadas demais

---

## 1. Estimativa da base documental — revisada para cima

### 1.1 Cálculo revisado por fonte

| Fonte | Detalhamento | Estimativa v1 | Estimativa v2 (revisada) |
|-------|-------------|---------------|--------------------------|
| 800 PDFs | 10 pág × 600 palavras/pág (v1 usou 300 — subestimado para docs com tabelas densas) | ~3.200.000 tokens | ~6.400.000 tokens |
| 400 páginas wiki | 1.500 palavras/pág | ~800.000 tokens | ~800.000 tokens |
| 50 planilhas | Histórico mensal com dezenas de abas — v1 assumiu 500 células (otimista) | ~167.000 tokens | ~500.000–1.000.000 tokens |
| **Total** | | **~12,8M tokens** | **~10–11M tokens indexáveis** |

> Nota: o total v2 é menor em valor absoluto porque a estimativa foi tornada mais honesta quanto à incerteza — não são todos os tokens brutos que entram no índice (imagens, cabeçalhos, metadados redundantes são descartados no pré-processamento).

### 1.2 Custo de embedding — não orçado na v1

| Item | Estimativa |
|------|-----------|
| Ingestão inicial (text-embedding-3-small, $0.02/1M tokens) | ~$60–85 |
| Re-ingestão mensal (assumindo 30% dos documentos alterados) | ~$15–25/mês |
| Processamento OCR com Azure Document Intelligence | $10–30/mês adicional |

Esses custos precisam constar no orçamento do projeto antes do go-live.

---

## 2. Orçamento de contexto por query — cenário realista de atendimento

### 2.1 Decomposição da janela de 128K tokens (GPT-4o)

| Componente | Tokens | Tipo | Observação |
|------------|--------|------|------------|
| System prompt + guardrails | ~2.000 | Estático | Toda query |
| Histórico de sessão (Teams) | até ~20.000 | Dinâmico | v1 estimou ~3.000 — ingênuo |
| Pergunta do atendente | ~100 | Dinâmico | Por query |
| Chunks recuperados (5–7 × 500 tok) | ~2.500–3.500 | Dinâmico | Por query |
| Janela disponível (sessão limpa) | ~122.900 | — | Parece amplo |
| Janela disponível (sessão longa) | ~102.000 | — | Após ~60 turnos, estoura |

### 2.2 Problema do histórico de sessão

Um atendente com sessões de 15–25 turnos (cenário realista: 320 chamados/dia, ~60% com consulta documental) acumula ~800 tokens por turno (pergunta + resposta + chunks referenciados). Resultado: ~20.000 tokens de histórico em uma sessão típica — não ~3.000.

**Regra prática revisada:**
- Janela deslizante com máximo de **5 turnos completos**
- Sumário comprimido dos turnos anteriores (~200 tokens) via chamada separada ao modelo
- Reset automático quando `embed(query_atual) · embed(query_turno_1) < 0.4` (mudança de assunto detectável)
- Essa lógica deve ser implementada no **middleware de integração Teams**, não no Azure AI Search

### 2.3 Efeito lost in the middle

Com chunks de 500 tokens cada, cabem até 245 chunks na janela — mas LLMs prestam menos atenção ao conteúdo posicionado no meio de contextos longos. Com 245 chunks ativos, informações nos índices 20–220 serão processadas com qualidade inferior.

**Recomendação:** limitar a **5–7 chunks por query** com reranking para posicionar os mais relevantes no início e no final do contexto.

---

## 3. Análise por tipo de fonte

### 3.1 PDFs com tabelas complexas

**Risco:** alto

Tabelas de frete com 15+ colunas perdem estrutura na extração linear (PyMuPDF, pdfplumber). O modelo recebe texto desalinhado sem contexto de qual coluna corresponde a qual valor.

**Mitigação:** extração estruturada via Azure Document Intelligence (tabelas como JSON). Serializar cada linha como texto: `"Região Norte, Multiplicador 1.8, Versão v2, vigência 01/12/2023"`. Metadado de versão obrigatório em cada chunk de tabela.

**Lacuna da v1 — perguntas multi-domínio:** a análise anterior não considerou que perguntas como _"qual o prazo e o custo de devolução de carga perigosa acima de 500kg para Manaus?"_ precisam de chunks de POL-001, PROC-042-v2 e SLA-2024 simultaneamente. Com 5–7 slots de chunk disponíveis, o retriever precisa ser instruído a **balancear domínios**, não retornar os 7 chunks mais similares de uma única fonte.

---

### 3.2 PDFs escaneados (OCR obrigatório)

**Risco:** alto

OCR introduz ruído proporcional à qualidade do scan. Caracteres `1/l` e `0/O` são confundidos em valores numéricos críticos (multiplicadores de frete, prazos, SLAs). Fluxogramas embutidos como imagens são ignorados pelo pipeline de texto.

**Mitigação:** Azure Document Intelligence com pós-validação por regex para campos numéricos. Documentos com confiança OCR < 0.85 sinalizados para revisão humana antes da indexação.

**Lacuna da v1 — impacto no cronograma:** a análise anterior não contabilizou o custo de revisão humana. Se 20% dos 800 PDFs exigem revisão manual (~160 documentos), a estimativa de 15 min/doc resulta em **~40 horas-pessoa** apenas para validação de OCR. Isso impacta diretamente o prazo de 3 meses e precisa constar no planejamento de sprint.

---

### 3.3 Wiki Confluence com links internos e macros

**Risco:** médio

Links internos entre páginas criam dependências implícitas de contexto: "veja PROC-042 para detalhes" é inútil se o chunk não contém PROC-042. Macros customizadas geram HTML não-semântico nos exportadores padrão.

**Mitigação:** API do Confluence para exportação com resolução de links. Chunking hierárquico que preserva a seção pai. Incluir título e resumo das páginas referenciadas no metadata do chunk.

**Lacuna da v1 — rate limits da API:** o Confluence Cloud tem rate limit de 100 req/min na API REST. Com 400 páginas e re-indexação semanal, o pipeline de ingestão precisa de **backoff exponencial e fila assíncrona** — não é um loop simples de requests.

---

### 3.4 Planilhas XLSX com fórmulas interdependentes

**Risco:** médio

Fórmulas computadas dinamicamente podem divergir do valor real se o pipeline de ingestão não roda após cada atualização. Planilhas de referência atualizadas mensalmente geram janela de inconsistência.

**Mitigação:** exportação com `openpyxl data_only=True`. Trigger de re-ingestão via webhook + fila.

**Lacuna da v1 — oversimplificação do webhook:** a Graph API do SharePoint tem rate limit de 600 req/min por aplicação com throttling agressivo em operações de arquivo. Um webhook para cada modificação pode disparar dezenas de eventos simultâneos em colaboração em tempo real. Implementar **debounce de 5 min + fila de ingestão assíncrona** (Azure Service Bus), não trigger direto.

---

## 4. Riscos críticos da NovaTech

### 4.1 Conflito PROC-042 v1 vs v2 no mesmo índice

**Probabilidade:** alta | **Impacto:** alto — erro financeiro direto

Ambas as versões coexistem no SharePoint sem indicação formal de obsolescência. O retriever pode retornar multiplicadores das duas versões (Norte: 1.6 vs 1.8) na mesma resposta, com o modelo mediando os valores ou usando o errado com alta confiança.

**Mitigação v1:** metadado de vigência + instrução no system prompt para priorizar versão mais recente.

**Aprofundamento v2:** a instrução no prompt não é suficiente quando os dois chunks têm scores similares — o modelo pode ignorar a instrução de prioridade se os chunks contraditórios aparecerem próximos no contexto. Implementar **filtro de deduplicação no pós-retrieval**: para chunks do mesmo documento-pai, manter apenas o de maior `vigencia_inicio`. Essa lógica fica no pipeline (código), não no prompt.

---

### 4.2 FAQ informal equiparado a documentos normativos

**Probabilidade:** alta | **Impacto:** alto — resposta confiante sem embasamento normativo

O FAQ-Atendimento não foi validado por Compliance. Chunks como FAQ-32 (carga perigosa com frete expresso) e FAQ-38 (carga danificada) não têm respaldo em documentos formais. Com score alto de similaridade, o modelo gera resposta confiante com base em conhecimento informal.

**Mitigação v1:** campo `fonte_tipo` com valores `normativo | operacional | informal` + sinalização ao atendente.

**Aprofundamento v2:** considerar **não indexar o FAQ para temas de alto risco** (carga perigosa, valores monetários, prazos contratuais). Criar lista de domínios restritos a normativos no pipeline: se a query for classificada como pertencente a esses domínios, filtrar chunks de fonte `informal` no retrieval independente do score. O FAQ só deve aparecer para perguntas de baixo risco (dúvidas de processo interno do atendente).

---

### 4.3 Context rot em sessões longas no Teams

**Probabilidade:** alta | **Impacto:** médio — degradação gradual de qualidade

Histórico acumulado compete com chunks e system prompt por atenção do modelo. A partir de ~60 turnos em sessões contínuas, o contexto estoura 128K.

**Mitigação:** janela deslizante de 5 turnos completos + sumário comprimido + reset por similarity < 0.4. Implementação no middleware de integração, não no modelo.

---

### 4.4 Latência de resposta vs. expectativa de atendimento *(novo — v2)*

**Probabilidade:** certa | **Impacto:** médio — risco de adoção pelo time

O objetivo é reduzir de 12 min para menos de 2 min por chamado. A v1 não calculou a latência real do pipeline:

| Etapa | Latência estimada |
|-------|-------------------|
| Embedding da query | ~200ms |
| Busca vetorial Azure AI Search | ~300–500ms |
| Chamada GPT-4o (4–6K tokens de contexto) | ~4–8s |
| **Total por resposta** | **~5–10s** |

Para um atendente com 3–4 perguntas por chamado: 15–40 segundos de espera por atendimento. Aceitável, mas precisa ser validado com o time. Se o atendente perder o fio da conversa esperando, o ganho de eficiência se reduz.

**Mitigação:** implementar streaming de resposta (tokens aparecem conforme gerados). Definir SLA técnico interno: P95 < 8s. Monitorar via Azure Application Insights com alertas acima de 10s.

---

### 4.5 Controle de acesso por perfil — risco de compliance omitido *(novo — v2)*

**Probabilidade:** média | **Impacto:** alto — risco regulatório e contratual

A v1 tratou todos os documentos como igualmente acessíveis. Na prática, a documentação da NovaTech provavelmente inclui categorias com acesso restrito: tabelas de SLA com valores contratuais de clientes específicos, documentos de Gestão de Riscos sobre cargas perigosas, diretrizes de Compliance. Indexar tudo em um único índice significa que qualquer atendente pode receber informações que não deveria ver.

**Mitigação:** implementar segmentação de índice por nível de acesso (`público ao atendimento / restrito ao Comercial / restrito ao Compliance`) usando Azure AI Search com security trimming ou múltiplos índices. **Mapear permissões do SharePoint antes da ingestão** — essa atividade deve estar no discovery, não na implementação.

---

### 4.6 Qualidade de embeddings em português *(novo — v2)*

**Probabilidade:** alta | **Impacto:** médio — recall de retrieval degradado silenciosamente

O exercício 1.3 sugere `all-MiniLM-L6-v2` para a PoC. Esse modelo foi treinado predominantemente em inglês — embeddings de texto técnico em português (especialmente jargão de logística: "CT-e", "ANTT", "frete CIF/FOB") terão qualidade de representação vetorial degradada, reduzindo o recall do retrieval. Em uma PoC isso passa despercebido; em produção, perguntas com termos técnicos brasileiros podem não recuperar os chunks corretos.

**Mitigação para PoC:** testar `paraphrase-multilingual-MiniLM-L12-v2` (mesmo tamanho, suporte multilíngue) e comparar recall@5 nas perguntas do mapa de cobertura do Anexo B.

**Para produção:** `text-embedding-3-small` (OpenAI/Azure) tem desempenho consideravelmente melhor em português técnico.

---

### 4.7 Drift semântico entre ciclos de re-ingestão *(novo — v2)*

**Probabilidade:** alta | **Impacto:** médio — respostas incorretas com alta confiança

Quando um documento é atualizado (ex: PROC-042-v3 publicado em fev/2024), os chunks antigos permanecem no índice até a próxima re-ingestão. Nesse intervalo, o retriever pode retornar chunks desatualizados com score alto, e o atendente não tem como distinguir.

**Mitigação:** re-ingestão incremental com delete + re-insert por namespace de documento (não append). Adicionar campo `indexado_em` no metadata e instrução no system prompt para o modelo sinalizar quando `indexado_em` for anterior à data de vigência do chunk. Exibir para o atendente: _"Este documento foi indexado em [data] — verifique se há versão mais recente."_

---

### 4.8 Ausência de fallback para perguntas sem cobertura *(novo — v2)*

**Probabilidade:** alta | **Impacto:** alto — alucinação no cenário mais perigoso

Sem threshold explícito de similaridade, o modelo recebe chunks de baixa relevância e gera resposta com confiança artificial. O mapa de cobertura do Anexo B já documenta que perguntas sobre frete padrão (< 500kg) não têm documentação na base — esse cenário vai ocorrer em produção.

**Mitigação:** definir threshold mínimo de similaridade (ex: cosine ≥ 0.75). Abaixo do threshold, o assistente responde com mensagem padronizada:

> _"Não encontrei documentação sobre este tópico na base indexada. Sugiro escalar para o supervisor ou consultar [fonte sugerida]."_

Isso é mais seguro que uma resposta inventada com citação falsa de fonte.

---

## 5. Perguntas ao Tech Lead antes de confirmar o cronograma

### Pergunta 1 — Versões e custo de re-ingestão

Como o pipeline gerencia conflito de versões E qual o custo de re-ingestão mensal previsto? Além da deduplicação por vigência, precisamos estimar o custo recorrente: se 30% dos documentos mudam mensalmente (~375 docs), o custo de embedding é ~$3–8/mês para texto, mas o processamento com Azure Document Intelligence pode adicionar $10–30/mês. Isso está no orçamento? Quem é o responsável operacional por validar que a re-ingestão rodou corretamente?

### Pergunta 2 — Controle de acesso e permissões

Qual o mapeamento de permissões dos documentos no SharePoint e quem autoriza a indexação? Existem documentos restritos a perfis específicos (Compliance, Comercial, Diretoria)? Se sim, um índice único sem security trimming é um risco de compliance — e implementar segmentação depois que a arquitetura estiver definida é custoso. Esse levantamento precisa acontecer no discovery, não no go-live.

### Pergunta 3 — Critério de aceitação de retrieval e plano de contingência

Qual o critério de aceitação para o benchmark de retrieval e o que acontece se o baseline estiver abaixo do aceitável? O mapa de cobertura do Anexo B define um ground truth. Se o recall@5 com o modelo de embeddings escolhido ficar abaixo de 70%, o pipeline precisa de ajuste de chunking ou troca de modelo — o que consome tempo. O cronograma de 3 meses assume que o primeiro pipeline vai funcionar bem o suficiente, ou há sprint de ajuste previsto?

---

## Apêndice — Resumo de riscos por prioridade

| Risco | Prob. | Impacto | Status na v1 |
|-------|-------|---------|--------------|
| Conflito PROC-042 v1/v2 no índice | Alta | Alto | Identificado, mitigação rasa |
| FAQ informal equiparado a normativo | Alta | Alto | Identificado, mitigação rasa |
| Ausência de fallback p/ query sem cobertura | Alta | Alto | Não abordado |
| Controle de acesso por perfil | Média | Alto | Omitido |
| Latência de resposta (5–10s/query) | Certa | Médio | Omitido |
| Qualidade de embeddings em português | Alta | Médio | Omitido |
| Drift semântico entre re-ingestões | Alta | Médio | Omitido |
| Context rot em sessões longas | Alta | Médio | Identificado, N não especificado |
| Rate limits Graph API / Confluence API | Média | Médio | Simplificado demais |
| Custo de OCR + re-ingestão mensal | Média | Baixo | Não orçado |
