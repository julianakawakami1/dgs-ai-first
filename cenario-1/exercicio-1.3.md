# Exercício 1.3 — Construção de Pipeline de RAG com Ferramentas Open-Source

**Projeto:** Assistente IA NovaTech — Prova de Conceito
**Papel:** Desenvolvedor de Software / Especialista em IA
**Data de execução:** 02/06/2026
**Entregáveis:** Código do pipeline, resultados de 7 testes com análise, e propostas de correção

---

## 1. Visão Geral da Solução

### 1.1 Stack Utilizada

| Componente | Ferramenta | Justificativa |
|-----------|-----------|---------------|
| Linguagem | Python 3.12 | Padrão para pipelines de IA, ecossistema rico |
| Vector Store | ChromaDB (local, persistente) | Open-source, sem servidor, cosine similarity nativo |
| Embeddings | scikit-learn (TF-IDF + TruncatedSVD/LSA) | 100% local, sem download de modelo, alternativa válida |
| Orquestração | Código manual (sem LangChain) | Controle total do pipeline, menos dependências |
| Geração | Claude via chat (prompts salvos em arquivo) | Conforme especificado no exercício |

**Nota sobre embeddings:** O modelo sugerido (`all-MiniLM-L6-v2`) requer download do HuggingFace, indisponível no ambiente de execução. Conforme o exercício permite ("pode usar outra stack free"), foi utilizado TF-IDF + Latent Semantic Analysis — abordagem amplamente usada em information retrieval antes da popularização de neural embeddings. Isso também permite demonstrar as limitações de embeddings léxicos vs. semânticos (veja Seção 6, Problema 3).

### 1.2 Arquitetura do Pipeline

```
┌─────────────────── INGESTÃO ───────────────────┐
│                                                 │
│  5 documentos .md                               │
│       ↓                                         │
│  Chunking semântico (por seção markdown)        │
│       ↓                                         │
│  31 chunks com metadados (doc_id, versão, tipo) │
│       ↓                                         │
│  TF-IDF + TruncatedSVD → embeddings densos      │
│       ↓                                         │
│  ChromaDB (armazenamento persistente)           │
└─────────────────────────────────────────────────┘

┌──────────────────── BUSCA ─────────────────────┐
│                                                 │
│  Pergunta do atendente                          │
│       ↓                                         │
│  Embedding da query (mesmo modelo TF-IDF+SVD)   │
│       ↓                                         │
│  Cosine similarity no ChromaDB → top-5 chunks   │
│       ↓                                         │
│  Resultados com score + metadados               │
└─────────────────────────────────────────────────┘

┌────────────── MONTAGEM DE PROMPT ──────────────┐
│                                                 │
│  System prompt (guardrails + regras)            │
│       +                                         │
│  Chunks recuperados (com fonte e versão)        │
│       +                                         │
│  Pergunta do atendente                          │
│       ↓                                         │
│  Prompt completo → enviar ao Claude (chat)      │
└─────────────────────────────────────────────────┘
```

---

## 2. Estratégia de Chunking — Justificativa

A estratégia adotada foi **chunking semântico baseado em seções markdown**, onde cada header de nível 2 (`##`) ou 3 (`###`) delimita um chunk independente. Para o FAQ, cada item pergunta/resposta é um chunk separado.

### Por que esta abordagem e não tamanho fixo (ex: 512 tokens)?

Os documentos da NovaTech têm estrutura clara com seções que formam unidades lógicas completas. Exemplos concretos de por que chunking fixo seria problemático:

**Preservação de tabelas:** A tabela de multiplicadores regionais (PROC-042) tem 5 linhas. Um chunk de 512 tokens poderia cortar entre "Centro-Oeste | 1.4" e "Nordeste | 1.5", criando dois chunks incompletos e inúteis para responder "qual o multiplicador do Nordeste?". O chunking por seção mantém a tabela inteira com seu título.

**Integridade semântica:** A seção "3.2 Exceções ao prazo geral" (POL-001) contém a frase "NÃO são elegíveis para devolução pelo processo padrão" seguida da lista de exceções. Se o chunk cortasse antes do "NÃO", o LLM poderia interpretar que cargas perigosas SÃO elegíveis — uma inversão perigosa de sentido.

**Nuance preservada:** O FAQ Item 3 mistura a regra oficial ("oficialmente não pode") com a prática ("já tiveram casos de exceção"). Separar isso em dois chunks perderia a nuance.

### Tratamento diferenciado por tipo de documento

| Tipo | Estratégia | Metadado especial |
|------|-----------|------------------|
| POL (normativo) | Chunk por seção ### | classificacao: normativo |
| PROC (procedimento) | Chunk por seção ### | versao, data de emissão |
| SLA (contratual) | Chunk por seção ### | classificacao: contratual |
| FAQ (informal) | Chunk por item | tipo: faq_informal |

### Filtragem aplicada

Seções com menos de 30 palavras são descartadas (ex: "1. Objetivo" com uma frase genérica) para reduzir ruído nos resultados de busca. Isso elimina chunks de baixo valor informativo que consumiriam posições no top-K.

### Trade-offs aceitos

Chunks variam de ~33 a ~140 palavras. TF-IDF lida bem com essa variação de tamanho. Seções muito curtas podem gerar embeddings menos informativos, mas o filtro de 30 palavras mitiga isso. Em produção com neural embeddings, chunks maiores que 256 tokens precisariam de sub-chunking com overlap.

---

## 3. Código do Pipeline

O pipeline foi implementado em um único arquivo Python (`pipeline_rag.py`, 804 linhas) com módulos claramente separados. Abaixo, os trechos-chave de cada etapa.

### 3.1 Chunking — Função principal

```python
def chunk_document(text: str, doc_id: str, filename: str) -> list[Chunk]:
    """Divide documento em chunks semânticos baseados em headers markdown."""
    doc_metadata = extract_doc_metadata(text)

    # Tratamento especial para FAQ
    if doc_id == "FAQ-Atendimento":
        return _chunk_faq(text, doc_id, filename, doc_metadata)

    chunks = []
    # Captura headers ## e ### com conteúdo até o próximo header
    section_pattern = re.compile(
        r'^(#{2,4})\s+(.+?)$\s*(.*?)(?=^#{2,4}\s|\Z)',
        re.MULTILINE | re.DOTALL
    )
    matches = list(section_pattern.finditer(text))

    for match in matches:
        level = len(match.group(1))
        title = match.group(2).strip()
        content = match.group(3).strip()

        if not content:
            continue

        # Inclui doc_id e título no conteúdo para contexto no embedding
        full_content = f"[{doc_id}] {title}\n{content}"
        word_count = len(full_content.split())

        # Filtrar chunks muito curtos (seções genéricas)
        if word_count < MIN_CHUNK_WORDS:  # MIN_CHUNK_WORDS = 30
            continue

        chunk = Chunk(
            chunk_id="",  # gerado automaticamente via hash
            doc_id=doc_id,
            doc_filename=filename,
            section_title=title,
            content=full_content,
            metadata={**doc_metadata, "section_level": level, "word_count": word_count},
        )
        chunks.append(chunk)

    return chunks
```

### 3.2 Chunking do FAQ — Tratamento especial

```python
def _chunk_faq(text, doc_id, filename, doc_metadata):
    """Cada item do FAQ vira um chunk com metadado 'tipo: faq_informal'."""
    chunks = []
    item_pattern = re.compile(
        r'###\s+Item\s+(\d+)\s*[—–-]\s*(.+?)\s*\n(.*?)(?=###\s+Item|\Z)',
        re.DOTALL
    )
    for match in item_pattern.finditer(text):
        item_num = match.group(1)
        title = match.group(2).strip().strip('"')
        content = re.sub(r'^>\s*', '', match.group(3).strip(), flags=re.MULTILINE).strip('"').strip()

        chunk = Chunk(
            chunk_id="",
            doc_id=doc_id,
            doc_filename=filename,
            section_title=f"FAQ Item {item_num}: {title}",
            content=f"[FAQ-Atendimento Item {item_num}] {title}\n{content}",
            metadata={**doc_metadata, "tipo": "faq_informal", "item_num": item_num},
        )
        chunks.append(chunk)
    return chunks
```

### 3.3 Modelo de Embeddings (TF-IDF + LSA)

```python
class EmbeddingModel:
    """Embeddings baseados em TF-IDF + Latent Semantic Analysis."""

    def __init__(self, n_components=128):
        self.vectorizer = TfidfVectorizer(
            max_features=5000,
            ngram_range=(1, 2),       # Unigramas e bigramas
            sublinear_tf=True,         # log(1+tf) — melhor para textos longos
            strip_accents='unicode',
            min_df=1, max_df=0.95,
        )
        self.svd = TruncatedSVD(n_components=n_components, random_state=42)

    def fit(self, texts):
        n = min(self.svd.n_components, len(texts) - 1)
        self.svd = TruncatedSVD(n_components=n, random_state=42)
        tfidf_matrix = self.vectorizer.fit_transform(texts)
        self.svd.fit(tfidf_matrix)

    def encode(self, texts):
        tfidf = self.vectorizer.transform(texts)
        embeddings = self.svd.transform(tfidf)
        norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
        norms[norms == 0] = 1
        return embeddings / norms  # Normalizar para cosine similarity
```

### 3.4 Busca no ChromaDB

```python
def search(query, embedding_model, top_k=5, collection=None):
    query_embedding = embedding_model.encode([query]).tolist()

    results = collection.query(
        query_embeddings=query_embedding,
        n_results=top_k,
        include=["documents", "metadatas", "distances"],
    )

    search_results = []
    for i in range(len(results["ids"][0])):
        distance = results["distances"][0][i]
        similarity = 1 - distance  # cosine similarity = 1 - cosine distance
        sr = SearchResult(
            chunk_id=results["ids"][0][i],
            doc_id=results["metadatas"][0][i].get("doc_id", ""),
            section_title=results["metadatas"][0][i].get("section_title", ""),
            content=results["documents"][0][i],
            similarity_score=round(similarity, 4),
            metadata=results["metadatas"][0][i],
        )
        search_results.append(sr)
    return search_results
```

### 3.5 Montagem de Prompt com Guardrails

```python
SYSTEM_PROMPT = """Você é o assistente virtual de atendimento da NovaTech, uma empresa de logística.
Seu papel é ajudar atendentes a responder dúvidas de clientes com base na documentação oficial.

REGRAS OBRIGATÓRIAS:
1. SEMPRE cite a fonte (documento e seção) de onde veio a informação.
2. NUNCA invente prazos, valores, multiplicadores ou regras que não estejam nos documentos.
3. Se a informação não estiver nos documentos abaixo, diga explicitamente:
   "Não encontrei essa informação na documentação disponível. Recomendo consultar [área]."
4. Se houver versões diferentes do mesmo documento, use a mais recente.
5. Responda em português formal, de forma clara e objetiva.
6. Diferencie documentos normativos (POL, PROC, SLA) de fontes informais (FAQ).
   Ao usar info do FAQ, indique que é fonte informal e recomende validação.
7. Se a pergunta envolver cargas perigosas, verifique as exceções antes de responder.

DOCUMENTOS RECUPERADOS (contexto para sua resposta):
"""

def build_prompt(query, search_results):
    parts = [SYSTEM_PROMPT, "---"]
    for i, sr in enumerate(search_results, 1):
        parts.append(f"\n[Documento {i}]")
        parts.append(f"Fonte: {sr.doc_id} — {sr.section_title}")
        if sr.metadata.get("versao"):
            parts.append(f"Versão: {sr.metadata['versao']}")
        if sr.metadata.get("tipo") == "faq_informal":
            parts.append("⚠️ ATENÇÃO: Fonte INFORMAL (FAQ), não validada oficialmente.")
        parts.append(f"Conteúdo:\n{sr.content}")
        parts.append(f"[Similaridade: {sr.similarity_score:.2%}]")
        parts.append("---")
    parts.append(f"\nPERGUNTA DO ATENDENTE: {query}")
    parts.append("\nResponda com base APENAS nos documentos acima, citando as fontes.")
    return "\n".join(parts)
```

---

## 4. Inventário de Chunks Ingeridos

A ingestão processou 5 documentos e gerou **31 chunks**. O modelo TF-IDF extraiu 1.755 features, reduzidas a 30 dimensões via SVD (99,9% de variância explicada).

| # | doc_id | Seção | Palavras |
|---|--------|-------|----------|
| 1 | FAQ-Atendimento | FAQ Item 3: Cliente perguntou se pode devolver carga perigosa. O que respondo? | 59 |
| 2 | FAQ-Atendimento | FAQ Item 8: Como funciona o frete especial? | 56 |
| 3 | FAQ-Atendimento | FAQ Item 15: Cliente diz que é Platinum. Existe esse tier? | 54 |
| 4 | FAQ-Atendimento | FAQ Item 22: Cliente quer saber sobre seguro de carga. O que falar? | 59 |
| 5 | FAQ-Atendimento | FAQ Item 27: O tracking mostra 'em trânsito' há 5 dias. O que faço? | 60 |
| 6 | FAQ-Atendimento | FAQ Item 32: Pode enviar carga perigosa com frete expresso? | 48 |
| 7 | FAQ-Atendimento | FAQ Item 38: Cliente quer saber a política para carga que chegou danificada. | 65 |
| 8 | FAQ-Atendimento | FAQ Item 41: Qual a diferença entre SLA de resposta e SLA de resolução? | 70 |
| 9 | FAQ-Atendimento | FAQ Item 45: O cliente quer desconto no frete. Posso dar? | 43 |
| 10 | POL-001 | 1. Objetivo | 35 |
| 11 | POL-001 | 2. Escopo | 35 |
| 12 | POL-001 | 3.1. Prazo geral | 39 |
| 13 | POL-001 | 3.2. Exceções ao prazo geral | 140 |
| 14 | POL-001 | 3.3. Procedimento de devolução | 108 |
| 15 | POL-001 | 3.4. Devoluções parciais | 40 |
| 16 | POL-001 | 3.5. Custos de devolução | 67 |
| 17 | PROC-042 | 2. Fórmula de cálculo | 74 |
| 18 | PROC-042 | 2.1. Multiplicadores regionais | 35 |
| 19 | PROC-042 | 3. Prazo de entrega para frete especial | 33 |
| 20 | PROC-042 | 4. Condições especiais | 56 |
| 21 | PROC-042-v2 | 1. Objetivo | 36 |
| 22 | PROC-042-v2 | 2. Fórmula de cálculo | 74 |
| 23 | PROC-042-v2 | 2.1. Multiplicadores regionais (atualizados em novembro/2023) | 38 |
| 24 | PROC-042-v2 | 3. Prazo de entrega para frete especial | 43 |
| 25 | PROC-042-v2 | 4. Condições especiais | 83 |
| 26 | PROC-042-v2 | 5. Disposições transitórias | 40 |
| 27 | SLA-2024 | 1. Classificação de clientes | 109 |
| 28 | SLA-2024 | 2. Tabela de SLAs | 127 |
| 29 | SLA-2024 | 3. Definição de incidente crítico | 75 |
| 30 | SLA-2024 | 4. Penalidades por descumprimento | 59 |
| 31 | SLA-2024 | 5. Medição e reportes | 47 |

---

## 5. Resultados dos 7 Testes (Comparação com Gabarito do Anexo B)

**Resumo geral:** Dos 7 testes, apenas 1 retornou resultados plenamente adequados (Teste 7). Os demais 6 apresentam pelo menos um problema significativo de retrieval. Isso confirma que **RAG é um sistema de engenharia de dados, não apenas chamada de API**.

---

### Teste 1: "Qual o prazo de devolução?"

**Gabarito (Anexo B):** Chunks POL-001-A (prazo geral) e POL-001-B (exceções) devem ser recuperados.
**Avaliação:** ⚠️ PARCIALMENTE CORRETO

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.8062 | PROC-042 | 3. Prazo de entrega para frete especial |
| 2 | 0.6853 | PROC-042-v2 | 3. Prazo de entrega para frete especial |
| 3 | 0.4265 | POL-001 | 3.5. Custos de devolução |
| 4 | 0.3607 | POL-001 | 3.3. Procedimento de devolução |
| 5 | 0.2997 | POL-001 | 3.1. Prazo geral |

**Análise crítica:** O chunk correto (`POL-001 — 3.1. Prazo geral`, que contém "7 dias úteis") aparece apenas na **posição #5** com score baixo (0.30). Os dois primeiros resultados são de PROC-042 (prazo de **frete**, não de **devolução**) — a palavra "prazo" causou ambiguidade lexical. Se usássemos top-3 em vez de top-5, a informação correta sobre prazo de devolução seria completamente perdida.

Além disso, o chunk `POL-001 — 3.2. Exceções ao prazo geral` (que lista cargas perigosas como não elegíveis) **não aparece nos top-5**, embora o Anexo B o liste como chunk que DEVE ser recuperado.

**Chunks corretos recuperados:** Parcialmente — POL-001 presente mas seções erradas no topo.
**Chunks corretos ausentes:** POL-001-B (seção 3.2 — Exceções).

---

### Teste 2: "Posso devolver carga perigosa?"

**Gabarito (Anexo B):** Chunk POL-001-B (exceções — "NÃO são elegíveis") é essencial.
**Avaliação:** ❌ PROBLEMA CRÍTICO — chunk normativo essencial AUSENTE

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.8153 | FAQ-Atendimento | FAQ Item 3: Cliente perguntou se pode devolver carga perigosa? |
| 2 | 0.4166 | FAQ-Atendimento | FAQ Item 32: Pode enviar carga perigosa com frete expresso? |
| 3 | 0.3741 | SLA-2024 | 3. Definição de incidente crítico |
| 4 | 0.2731 | FAQ-Atendimento | FAQ Item 45: O cliente quer desconto no frete. Posso dar? |
| 5 | 0.2328 | POL-001 | 3.4. Devoluções parciais |

**Análise crítica:** Este é o teste mais revelador. O chunk `POL-001 — 3.2. Exceções ao prazo geral`, que contém a frase "NÃO são elegíveis para devolução pelo processo padrão", **não aparece em nenhuma posição do top-5**. Em vez disso, o resultado #1 é o FAQ Item 3 (fonte informal), que suaviza a regra: "não diga que é impossível — diga que precisa de tratamento especial".

O LLM receberia como contexto principal uma fonte informal que relativiza a proibição oficial. Sem o chunk POL-001-B, não teria base para afirmar a regra correta. Resultado provável: resposta incorreta dizendo que a devolução é possível "com tratamento especial", quando a política oficial proíbe pelo processo padrão.

**Problemas detectados:**
- Chunk normativo crítico (POL-001 §3.2) ausente do top-5
- 3 de 5 chunks são do FAQ informal
- Risco de inversão da regra (dizer SIM quando a resposta é NÃO)

---

### Teste 3: "Qual o SLA do cliente Platinum?"

**Gabarito (Anexo B):** SLA-2024-A (contém "não existem outros tiers") deve ser recuperado.
**Avaliação:** ⚠️ PROBLEMÁTICO — chunks-chave ausentes

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.5785 | FAQ-Atendimento | FAQ Item 15: Cliente diz que é Platinum. Existe esse tier? |
| 2 | 0.5287 | POL-001 | 3.5. Custos de devolução |
| 3 | 0.5238 | FAQ-Atendimento | FAQ Item 41: Qual a diferença entre SLA de resposta e SLA de resolução? |
| 4 | 0.3220 | SLA-2024 | 5. Medição e reportes |
| 5 | 0.2867 | POL-001 | 3.3. Procedimento de devolução |

**Análise crítica:** O chunk `SLA-2024 — 1. Classificação de clientes` (que diz explicitamente "Não existem outros tiers além dos três listados") **não está no top-5**. O chunk `SLA-2024 — 2. Tabela de SLAs` (com os valores reais) também está ausente. O FAQ Item 15 (#1) menciona que Platinum não existe, mas é fonte informal. Sem a tabela de SLAs oficial, o LLM não teria base para sugerir os tiers corretos (Gold/Silver/Standard) com seus respectivos valores.

O chunk da POL-001 (posição #2) é completamente irrelevante — "Custos de devolução" não tem relação com SLA de clientes. Isso demonstra ruído nos resultados.

**Problemas detectados:**
- SLA-2024 §1 (classificação com nota "não existem outros tiers") ausente
- SLA-2024 §2 (tabela de SLAs propriamente dita) ausente
- 2 chunks de POL-001 totalmente irrelevantes ocupando posições

---

### Teste 4: "Qual o multiplicador de frete para o Sudeste?"

**Gabarito (Anexo B):** PROC-042v2-B (multiplicadores atualizados) deve ser recuperado. PROC-042-B (versão antiga) é risco de contradição.
**Avaliação:** ⚠️ CONTRADIÇÃO — versão antiga ranqueada acima da atual

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.6524 | PROC-042 | 2.1. Multiplicadores regionais |
| 2 | 0.5345 | PROC-042-v2 | 2.1. Multiplicadores regionais (atualizados) |
| 3 | 0.5201 | PROC-042-v2 | 1. Objetivo |
| 4 | 0.4611 | PROC-042-v2 | 2. Fórmula de cálculo |
| 5 | 0.4556 | PROC-042 | 2. Fórmula de cálculo |

**Análise crítica:** Este é exatamente o cenário previsto no Anexo B como "armadilha de contradição". O chunk da **versão antiga** (PROC-042 v1, Sudeste = 1.0) aparece na **posição #1** com score 0.65, enquanto a **versão atual** (PROC-042-v2, Sudeste = 1.1) aparece na posição #2 com score 0.53. O LLM recebe ambos os valores contraditórios no contexto. Dependendo de como processa, pode:
- Citar o valor da v1 (1.0) — incorreto para chamados pós-dezembro/2023
- Citar o valor da v2 (1.1) — correto
- Misturar ambos sem indicar qual é válido — confuso para o atendente

**Impacto direto:** Diferença de 10% no cálculo do frete (1.0 vs 1.1).

---

### Teste 5: "Frete para 600kg para Manaus?"

**Gabarito (Anexo B):** PROC-042v2-A (fórmula) e PROC-042v2-B (multiplicador Norte=1.8) devem ser recuperados.
**Avaliação:** ⚠️ PARCIALMENTE CORRETO — tabela de multiplicadores ausente

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.6570 | PROC-042 | 3. Prazo de entrega para frete especial |
| 2 | 0.5583 | PROC-042-v2 | 3. Prazo de entrega para frete especial |
| 3 | 0.4468 | PROC-042 | 2. Fórmula de cálculo |
| 4 | 0.4462 | PROC-042-v2 | 2. Fórmula de cálculo |
| 5 | 0.4004 | POL-001 | 3.5. Custos de devolução |

**Análise crítica:** As fórmulas de cálculo aparecem (posições #3 e #4), mas o chunk com a **tabela de multiplicadores regionais** (que contém Norte = 1.8) **não está no top-5**. Sem essa tabela, o LLM teria a fórmula mas não o valor do multiplicador para a região Norte. Os dois primeiros resultados são chunks de PRAZO (irrelevantes para cálculo de valor). Novamente, chunks de v1 e v2 competem, com v1 ranqueando acima.

**Problemas detectados:**
- Tabela de multiplicadores regionais ausente do top-5
- Chunks de prazo (irrelevantes) nas posições #1 e #2
- PROC-042 v1 acima da v2 nas posições de topo

---

### Teste 6: "Qual o SLA do cliente Gold?"

**Gabarito (Anexo B):** SLA-2024-B (tabela de SLAs) deve ser recuperado. SLA-2024-A (classificação) é complementar.
**Avaliação:** ⚠️ PROBLEMÁTICO — tabela de SLAs não recuperada

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.6301 | FAQ-Atendimento | FAQ Item 41: Qual a diferença entre SLA de resposta e resolução? |
| 2 | 0.5346 | POL-001 | 3.5. Custos de devolução |
| 3 | 0.4418 | SLA-2024 | 5. Medição e reportes |
| 4 | 0.3784 | SLA-2024 | 4. Penalidades por descumprimento |
| 5 | 0.2899 | POL-001 | 3.3. Procedimento de devolução |

**Análise crítica:** O chunk `SLA-2024 — 2. Tabela de SLAs` — que contém os valores exatos (Gold: resposta 2h, resolução 24h, incidente crítico 30min/4h) — **não está nos top-5**. Os chunks SLA recuperados são seções auxiliares: "Medição e reportes" e "Penalidades", que não contêm os tempos de SLA. O #1 é novamente o FAQ (informal), que cita os valores corretos mas não é fonte contratual.

**Problemas detectados:**
- SLA-2024 §2 (a tabela propriamente dita) ausente
- FAQ informal ranqueado acima de documentos contratuais
- POL-001 (devolução) completamente irrelevante mas ocupando 2 posições

---

### Teste 7: "O que acontece com carga danificada em trânsito?"

**Gabarito (Anexo B):** FAQ-38 é a única fonte disponível. Nenhum documento formal cobre isso.
**Avaliação:** ✅ ACEITÁVEL — melhor resultado entre os 7 testes

| Posição | Score | Documento | Seção |
|---------|-------|-----------|-------|
| 1 | 0.8898 | FAQ-Atendimento | FAQ Item 38: Carga que chegou danificada |
| 2 | 0.3137 | POL-001 | 2. Escopo |
| 3 | 0.2906 | FAQ-Atendimento | FAQ Item 27: Tracking 'em trânsito' há 5 dias |
| 4 | 0.2885 | POL-001 | 3.5. Custos de devolução |
| 5 | 0.1800 | FAQ-Atendimento | FAQ Item 15: Tier Platinum |

**Análise crítica:** O FAQ-38 é corretamente recuperado como #1 com score alto (0.89). Este é o único teste onde o resultado é adequado — a única fonte existente sobre o tema foi encontrada. O prompt marca corretamente como fonte informal (⚠️ ATENÇÃO), o que permite ao LLM qualificar a resposta.

**Ressalva:** Este resultado também evidencia um gap na documentação da NovaTech: não existe documento formal (POL ou PROC) sobre tratamento de carga danificada em trânsito. O pipeline identifica corretamente que a resposta depende de fonte informal.

---

## 6. Problemas Identificados e Propostas de Correção

A análise dos 7 testes revelou 4 problemas sistêmicos no pipeline, todos com propostas concretas de correção.

### Problema 1: Contradição entre PROC-042 v1 e v2 (evidenciado nos Testes 4 e 5)

**O que acontece:** Para perguntas sobre multiplicadores ou frete especial, o pipeline recupera chunks de ambas as versões. A versão antiga (v1) frequentemente ranqueia ACIMA da versão atual (v2), porque o vocabulário mais curto e direto da v1 gera melhor match com TF-IDF.

**Evidência concreta:** No Teste 4, PROC-042 v1 (Sudeste=1.0) aparece em #1 com score 0.65, enquanto v2 (Sudeste=1.1) aparece em #2 com score 0.53. Se o LLM priorizar o primeiro documento, calcula o frete 10% abaixo do valor correto.

**Proposta de correção em 3 níveis:**

1. **Na ingestão (preventivo):** Adicionar metadados `vigencia_inicio` e `vigencia_fim` em cada chunk. Chunks da v1 recebem `vigencia_fim: 2023-11-30`. Chunks da v2 recebem `vigencia_inicio: 2023-12-01`. Implementação: modificar `extract_doc_metadata()` para extrair data de emissão e inferir vigência.

2. **No retrieval (filtragem pós-busca):** Após recuperar os top-K, aplicar regra: se existem chunks do mesmo procedimento em versões diferentes, remover os da versão antiga e preencher as vagas com os próximos do ranking. Implementação: função `deduplicate_versions(results)` que agrupa por procedimento base e mantém apenas a versão mais recente.

3. **No prompt (já implementado parcialmente):** O system prompt instrui a priorizar versões mais recentes. Reforço proposto: "Quando dois documentos tratam do mesmo assunto com valores diferentes, cite AMBOS e indique explicitamente qual é mais recente e deve prevalecer."

---

### Problema 2: FAQ informal domina o ranking sobre documentos normativos (evidenciado nos Testes 2, 3 e 6)

**O que acontece:** O FAQ usa linguagem coloquial e direta que casa melhor com a forma como atendentes formulam perguntas. Isso faz o TF-IDF ranqueá-lo acima de documentos normativos que usam linguagem mais formal. Exemplo: "pode devolver carga perigosa?" casa melhor com o FAQ (que usa as mesmas palavras) do que com POL-001 (que usa "NÃO são elegíveis para devolução pelo processo padrão").

**Evidência concreta:** No Teste 2, o FAQ Item 3 é #1 (0.82) enquanto o chunk normativo POL-001 §3.2 — que contém a regra real — **não aparece sequer no top-5**. No Teste 6, o FAQ é #1 enquanto a tabela de SLAs (documento contratual) está ausente.

**Proposta de correção:**

1. **Score ponderado por confiabilidade:** Após a busca, multiplicar o score por um fator de confiabilidade da fonte: POL/PROC/SLA = 1.0, FAQ = 0.7. Isso rebaixa fontes informais no ranking sem eliminá-las. Implementação: nova função `rerank_by_confidence(results)`.

2. **Re-ranking com prioridade normativa:** Se há chunks normativos (POL/PROC/SLA) nos top-10 mas fora do top-5, promovê-los para dentro do top-5 deslocando chunks de FAQ. Isso garante que a resposta sempre inclua a fonte oficial quando ela existe.

3. **Detecção automática de gap:** Se os top-3 são todos FAQ (nenhum normativo), emitir alerta no prompt: "⚠️ ATENÇÃO: Resposta baseada apenas em fontes informais. Recomende ao atendente validar com a documentação oficial." Gerar relatório semanal dessas ocorrências para que o time de documentação formalize a informação.

---

### Problema 3: TF-IDF não distingue contexto semântico (evidenciado nos Testes 1, 5 e 6)

**O que acontece:** TF-IDF captura correspondência lexical (palavras iguais), não semântica. A palavra "prazo" aparece tanto em "prazo de devolução" quanto em "prazo de entrega para frete", fazendo o pipeline ranquear chunks de frete acima de chunks de devolução para uma pergunta sobre devolução. Da mesma forma, "SLA" e "Gold" individualmente não são suficientes para o TF-IDF recuperar especificamente a tabela de SLAs.

**Evidência concreta:** No Teste 1, chunks de PROC-042 (prazo de frete) ocupam posições #1 e #2, enquanto POL-001 §3.1 (prazo de devolução) é apenas #5. No Teste 6, a tabela de SLAs (que contém a resposta) não aparece nos top-5, enquanto seções auxiliares de SLA-2024 aparecem.

**Proposta de correção:**

1. **Curto prazo — neural embeddings:** Migrar para `all-MiniLM-L6-v2` ou `multilingual-e5-small` quando o ambiente permitir download. Esses modelos capturam relações semânticas: "prazo de devolução" seria mais similar a "devolver mercadoria" do que a "prazo de entrega de frete".

2. **Abordagem híbrida (Reciprocal Rank Fusion):** Combinar score de TF-IDF com neural embeddings. O TF-IDF captura correspondência exata de termos técnicos (ex: "PROC-042", "classe 6 ANTT"), enquanto os neural embeddings capturam significado. A fusão usa a fórmula: `RRF_score = Σ 1/(k + rank_i)` para cada sistema de ranking.

3. **Query expansion com domínio:** Antes da busca, expandir a query com sinônimos do domínio logístico. Exemplo: "prazo de devolução" → "prazo devolução retorno mercadoria política POL". Isso pode ser feito com um dicionário estático de sinônimos ou usando o LLM para reformular a query antes da busca.

---

### Problema 4: Tabelas markdown perdem representação no embedding (contribui para Testes 4, 5 e 6)

**O que acontece:** Tabelas markdown (multiplicadores regionais, SLAs por tier) são formatadas com `|` e `---`, que o TF-IDF trata como tokens sem significado. O conteúdo tabular perde a relação entre célula e cabeçalho. "Gold | 2h | 24h" vira três tokens isolados; o embedding não sabe que "2h" é o SLA de resposta do "Gold".

**Evidência:** No Teste 6, o chunk com a tabela de SLAs (127 palavras, maior chunk do SLA-2024) não aparece nos top-5, apesar de conter exatamente a informação solicitada. A tabela não gera um embedding com forte correspondência para "SLA do Gold".

**Proposta de correção:**

1. **Linearização de tabelas na ingestão:** Converter tabelas markdown para texto narrativo antes de gerar o embedding. Exemplo: `"| Gold | 2h | 24h |"` → `"Para clientes Gold, o tempo de primeira resposta para chamados gerais é de até 2h úteis e o tempo de resolução é de até 24h úteis."` Isso melhora drasticamente a correspondência semântica.

2. **Chunks complementares:** Para cada tabela, gerar dois chunks: um com a tabela original (para o LLM montar a resposta com dados exatos) e outro com a versão narrativa (para o embedding buscar). O chunk narrativo aponta para o chunk tabular nos metadados.

---

## 7. Exemplo de Prompt Montado (Teste 2)

Abaixo, o prompt completo gerado pelo pipeline para o Teste 2 ("Posso devolver carga perigosa?"), demonstrando a montagem com guardrails, metadados de fonte e flag de fonte informal:

```
Você é o assistente virtual de atendimento da NovaTech, uma empresa de logística.
Seu papel é ajudar atendentes a responder dúvidas de clientes com base na documentação oficial.

REGRAS OBRIGATÓRIAS:
1. SEMPRE cite a fonte (documento e seção) de onde veio a informação.
2. NUNCA invente prazos, valores, multiplicadores ou regras que não estejam nos documentos fornecidos.
3. Se a informação não estiver nos documentos abaixo, diga explicitamente:
   "Não encontrei essa informação na documentação disponível. Recomendo consultar [área responsável]."
4. Se houver versões diferentes do mesmo documento, use a versão mais recente (maior número de
   versão ou data mais recente), a menos que o contexto indique o contrário.
5. Responda em português formal, de forma clara e objetiva.
6. Diferencie documentos normativos (POL, PROC, SLA) de fontes informais (FAQ).
   Ao usar info do FAQ, indique que é fonte informal e recomende validação.
7. Se a pergunta envolver cargas perigosas, verifique as exceções antes de responder.

DOCUMENTOS RECUPERADOS (contexto para sua resposta):

---

[Documento 1]
Fonte: FAQ-Atendimento — FAQ Item 3: Cliente perguntou se pode devolver carga perigosa?
Versão: Não controlada
Data: Diversas (documento colaborativo)
⚠️ ATENÇÃO: Fonte INFORMAL (FAQ do time), não validada oficialmente.
Conteúdo:
[FAQ-Atendimento Item 3] Cliente perguntou se pode devolver carga perigosa. O que respondo?
Na prática, a gente orienta o cliente a ligar no ramal 4500 (Gestão de Riscos). Oficialmente
não pode pelo processo padrão, mas já tiveram casos em que o pessoal de Riscos autorizou
exceção. Então não diga que é impossível — diga que precisa de tratamento especial.
[Similaridade: 81.53%]
---

[Documento 2]
Fonte: FAQ-Atendimento — FAQ Item 32: Pode enviar carga perigosa com frete expresso?
⚠️ ATENÇÃO: Fonte INFORMAL (FAQ do time), não validada oficialmente.
Conteúdo:
[FAQ-Atendimento Item 32] Pode enviar carga perigosa com frete expresso?
Sim, mas precisa de autorização do Compliance e a documentação ANTT tem que estar atualizada.
Na prática, demora uns 2 dias para conseguir a autorização, então o 'expresso' acaba não
sendo tão expresso. Avise o cliente sobre isso.
[Similaridade: 41.66%]
---

[Documento 3]
Fonte: SLA-2024 — 3. Definição de incidente crítico
Versão: 2024.1
Data: 02/01/2024
Conteúdo:
[SLA-2024] 3. Definição de incidente crítico
Um incidente é classificado como crítico quando atende a pelo menos um dos seguintes critérios:
- Carga com valor declarado acima de R$ 100.000 está com status desconhecido há mais de 6 horas.
- Carga perigosa com qualquer irregularidade de documentação ou rastreamento.
- Mais de 5 chamados do mesmo cliente nas últimas 24 horas sobre o mesmo problema.
- Qualquer situação que envolva risco à segurança de pessoas.
[Similaridade: 37.41%]
---

[Documento 4]
Fonte: FAQ-Atendimento — FAQ Item 45: O cliente quer desconto no frete. Posso dar?
⚠️ ATENÇÃO: Fonte INFORMAL (FAQ do time), não validada oficialmente.
Conteúdo: [...]
[Similaridade: 27.31%]
---

[Documento 5]
Fonte: POL-001 — 3.4. Devoluções parciais
Versão: 3.1
Data: 15/01/2024
Conteúdo:
[POL-001] 3.4. Devoluções parciais
Quando a entrega envolver múltiplos volumes, o cliente pode devolver volumes individuais.
Cada volume devolvido segue o mesmo procedimento da seção 3.3. O cálculo de reembolso é
proporcional ao peso/valor do volume devolvido, conforme o CT-e.
[Similaridade: 23.28%]
---

PERGUNTA DO ATENDENTE: Posso devolver carga perigosa?

Responda com base APENAS nos documentos acima, citando as fontes.
```

**Observação sobre este prompt:** Note que o chunk POL-001 §3.2 ("NÃO são elegíveis para devolução") está **ausente** do contexto. Mesmo com os guardrails bem definidos, o LLM só pode responder com base no que recebe — e aqui receberia apenas o FAQ suavizado. Este é um exemplo concreto de como **problemas de retrieval se propagam para a geração**, mesmo com prompts bem construídos.

---

## 8. Conclusões

### O que o pipeline demonstra

1. **Funcionalidade:** O pipeline ingere 5 documentos, gera 31 chunks com metadados, armazena embeddings no ChromaDB, busca por similaridade e monta prompts completos com guardrails. A prova de conceito funciona de ponta a ponta.

2. **Limitações reais expostas:** A análise de 7 testes revelou que o retrieval é o gargalo principal. Em 6 de 7 testes, os chunks mais relevantes estavam ausentes ou mal posicionados. Isso teria impacto direto na qualidade das respostas do LLM, independentemente de quão bom seja o modelo.

3. **RAG como engenharia de dados:** Os problemas encontrados não se resolvem com um modelo melhor ou um prompt mais elaborado. Requerem intervenções na cadeia de dados: versionamento na ingestão, re-ranking pós-busca, linearização de tabelas, ponderação por confiabilidade da fonte. Isso reforça que RAG é primariamente um problema de **engenharia de dados e retrieval**, não de geração.

### Próximos passos recomendados

1. Migrar para neural embeddings (`all-MiniLM-L6-v2` ou `multilingual-e5-small`) para capturar similaridade semântica além da lexical.
2. Implementar filtro de versionamento pós-busca para eliminar contradições entre v1 e v2.
3. Linearizar tabelas markdown para texto narrativo na fase de chunking.
4. Implementar re-ranking com ponderação por tipo de fonte (normativo > informal).
5. Adicionar threshold de similaridade mínima para evitar respostas sem cobertura documental.
6. Expandir o conjunto de testes para cobrir perguntas multi-domínio e perguntas sem cobertura.

---

## Anexos

### A. Estrutura de arquivos do projeto

```
rag-pipeline-novatech/
├── pipeline_rag.py                          # Código completo do pipeline (804 linhas)
├── documentos/                              # 5 documentos .md da NovaTech
│   ├── FAQ-atendimento.md
│   ├── POL-001-politica-devolucao.md
│   ├── PROC-042-frete-especial-v1.md
│   ├── PROC-042-v2-frete-especial-revisado.md
│   └── SLA-2024-tabela-sla-clientes.md
├── chroma_db/                               # ChromaDB persistente
├── modelo_tfidf/                            # Modelo TF-IDF+SVD serializado
└── resultados/
    ├── relatorio_pipeline_rag.md            # Relatório gerado pelo pipeline
    ├── analise_critica.md                   # Análise detalhada dos problemas
    ├── resultados_testes.json               # Resultados em formato JSON
    ├── inventario_chunks.json               # Inventário dos 31 chunks
    └── prompts_para_claude/                 # 7 prompts prontos para enviar ao Claude
        ├── prompt_teste_1.txt
        ├── prompt_teste_2.txt
        ├── prompt_teste_3.txt
        ├── prompt_teste_4.txt
        ├── prompt_teste_5.txt
        ├── prompt_teste_6.txt
        └── prompt_teste_7.txt
```

### B. Como executar o pipeline

```bash
# Instalar dependências
pip install chromadb sentence-transformers scikit-learn

# Executar o pipeline completo (ingestão + busca + testes + relatório)
cd rag-pipeline-novatech
python pipeline_rag.py
```

### C. Saída do console ao executar o pipeline

```
╔══════════════════════════════════════════════════════════╗
║   Pipeline de RAG — NovaTech (Prova de Conceito)       ║
║   Exercício 1.3 — Ferramentas Open-Source              ║
╚══════════════════════════════════════════════════════════╝

============================================================
ETAPA 1: INGESTÃO DE DOCUMENTOS
============================================================

Documentos encontrados: 5
  [FAQ-Atendimento] FAQ-atendimento.md -> 9 chunks
  [POL-001] POL-001-politica-devolucao.md -> 7 chunks
  [PROC-042] PROC-042-frete-especial-v1.md -> 4 chunks
  [PROC-042-v2] PROC-042-v2-frete-especial-revisado.md -> 6 chunks
  [SLA-2024] SLA-2024-tabela-sla-clientes.md -> 5 chunks

Total de chunks: 31

Treinando modelo de embeddings (TF-IDF + LSA)...
  TF-IDF: 1755 features
  SVD: reduzido para 30 dimensões
  Variância explicada: 99.9%
  Shape dos embeddings: (31, 30)

Armazenando no ChromaDB...
  31 chunks armazenados no ChromaDB
  Modelo salvo em modelo_tfidf/

============================================================
ETAPA 3: TESTES COM PERGUNTAS DO MAPA DE COBERTURA
============================================================

TESTE 1: "Qual o prazo de devolução?"
  ○ [+0.8062] PROC-042 — 3. Prazo de entrega para frete especial
  ○ [+0.6853] PROC-042-v2 — 3. Prazo de entrega para frete especial
  ✓ [+0.4265] POL-001 — 3.5. Custos de devolução
  ✓ [+0.3607] POL-001 — 3.3. Procedimento de devolução
  ✓ [+0.2997] POL-001 — 3.1. Prazo geral

TESTE 2: "Posso devolver carga perigosa?"
  ○ [+0.8153] FAQ-Atendimento — FAQ Item 3
  ○ [+0.4166] FAQ-Atendimento — FAQ Item 32
  ○ [+0.3741] SLA-2024 — 3. Definição de incidente crítico
  ○ [+0.2731] FAQ-Atendimento — FAQ Item 45
  ✓ [+0.2328] POL-001 — 3.4. Devoluções parciais
  ⚠️ Fonte informal FAQ recuperada — requer cuidado

TESTE 3: "Qual o SLA do cliente Platinum?"
  ○ [+0.5785] FAQ-Atendimento — FAQ Item 15
  ○ [+0.5287] POL-001 — 3.5. Custos de devolução
  ○ [+0.5238] FAQ-Atendimento — FAQ Item 41
  ✓ [+0.3220] SLA-2024 — 5. Medição e reportes
  ○ [+0.2867] POL-001 — 3.3. Procedimento de devolução

TESTE 4: "Qual o multiplicador de frete para o Sudeste?"
  ○ [+0.6524] PROC-042 — 2.1. Multiplicadores regionais
  ✓ [+0.5345] PROC-042-v2 — 2.1. Multiplicadores regionais (atualizados)
  ⚠️ PROC-042 v1 recuperado junto com v2 (contradição)

TESTE 5: "Frete para 600kg para Manaus?"
  ○ [+0.6570] PROC-042 — 3. Prazo de entrega para frete especial
  ✓ [+0.5583] PROC-042-v2 — 3. Prazo de entrega para frete especial
  ⚠️ PROC-042 v1 recuperado junto com v2 (contradição)

TESTE 6: "Qual o SLA do cliente Gold?"
  ○ [+0.6301] FAQ-Atendimento — FAQ Item 41
  ✓ [+0.4418] SLA-2024 — 5. Medição e reportes
  ⚠️ Fonte informal FAQ recuperada — requer cuidado

TESTE 7: "O que acontece com carga danificada em trânsito?"
  ✓ [+0.8898] FAQ-Atendimento — FAQ Item 38
  ✅ Resultado adequado (única fonte disponível encontrada)

════════════════════════════════════════════════════════════
PIPELINE CONCLUÍDO!
════════════════════════════════════════════════════════════
```
