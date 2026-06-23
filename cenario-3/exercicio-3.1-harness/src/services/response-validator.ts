import { ZodError } from "zod";
import {
  AssistantResponseSchema,
  HITL_CONFIDENCE_THRESHOLD,
  type AssistantResponse,
  type ValidationVerdict,
} from "../shared/types.js";
import { logger } from "../shared/logger.js";

// ---------------------------------------------------------------------------
// Resposta padrão quando o harness rejeita a saída do LLM
// ---------------------------------------------------------------------------

/**
 * Resposta de segurança retornada quando qualquer guardrail rejeita a saída
 * do LLM. Usa "SISTEMA" em vez de "N/A" para não conflitar com o próprio
 * guardrail de source_document genérico (melhoria #4 da avaliação).
 */
const FALLBACK_RESPONSE: AssistantResponse = {
  answer:
    "Desculpe, não consegui gerar uma resposta confiável para essa pergunta. " +
    "Por favor, consulte a documentação oficial ou entre em contato com seu " +
    "supervisor para orientação.",
  source_document: "SISTEMA",
  confidence_score: 0,
};

// ---------------------------------------------------------------------------
// Guardrail 1 — Validação estrutural (Zod)
// Garante que a resposta tem o formato { answer, source_document,
// confidence_score } sem campos extras e com tipos corretos.
// ---------------------------------------------------------------------------

function validateSchema(raw: unknown): AssistantResponse {
  return AssistantResponseSchema.parse(raw);
}

// ---------------------------------------------------------------------------
// Guardrail 2 — source_document não pode estar vazio / genérico
// "Toda resposta DEVE conter o campo source_document — se não tiver,
// a resposta é rejeitada e substituída por mensagem padrão."
//
// O Zod já garante min(1), mas aqui rejeitamos também valores genéricos
// como "N/A", "Nenhum", "Não disponível" que o LLM pode inventar.
// ---------------------------------------------------------------------------

const GENERIC_SOURCE_PATTERNS = /^\s*(n\/?a|nenhum|não\s+(disponível|encontrad[oa])|none|unknown|-+)\s*$/i;

/**
 * Prefixos válidos de documentos na base de conhecimento NovaTech.
 * Rejeita documentos inventados pelo LLM como "POL-999" ou "MANUAL-INTERNO".
 * O valor "SISTEMA" é aceito como exceção — usado apenas pela fallback response.
 *
 * Melhoria #2 da avaliação: o SOURCE_DOCUMENTS declarado em types.ts agora
 * é efetivamente usado como barreira de validação.
 */
const VALID_SOURCE_PREFIXES = /^(POL-|PROC-|SLA-|FAQ-|SISTEMA$)/i;

function hasValidSource(response: AssistantResponse): boolean {
  if (GENERIC_SOURCE_PATTERNS.test(response.source_document)) return false;
  if (!VALID_SOURCE_PREFIXES.test(response.source_document)) {
    logger.warn(
      { source: response.source_document },
      "Harness: source_document não reconhecido (fora dos prefixos válidos)",
    );
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Guardrail 3 — Carga perigosa + devolução = DEVE conter negativa
// "Respostas que mencionam 'carga perigosa' junto com 'devolução' DEVEM
// conter a negativa — se afirmarem que a devolução é possível, a resposta
// é bloqueada."
//
// Lógica:
//   1. A resposta menciona "carga(s) perigosa(s)" E "devolução/devolver"?
//   2. Se sim, contém indicadores de negativa? (não, impossível, proibid*,
//      exceção, tratamento especial, Gestão de Riscos, ramal 4500, etc.)
//   3. Se não contém negativa → bloqueia.
// ---------------------------------------------------------------------------

const DANGEROUS_CARGO_PATTERN =
  /cargas?\s+perigosas?/i;

const RETURN_PATTERN =
  /devolu[çc][ãa]o|devolver|devolvid[oa]/i;

/**
 * Indicadores de negativa para o guardrail de carga perigosa + devolução.
 *
 * Divididos em dois grupos:
 *  - Grupo A (proximidade): padrões "não + verbo/adjetivo" usam .{0,30}
 *    em vez de .* para exigir que "não" esteja na mesma oração que o alvo.
 *    Isso evita falsos positivos como "Não se preocupe, a devolução de
 *    carga perigosa pode ser feita" (melhoria #3 da avaliação).
 *  - Grupo B (domínio): palavras/frases que indicam negativa por si só,
 *    sem depender de "não" — rodam contra o texto inteiro.
 */
const NEGATIVE_INDICATORS = [
  // Grupo A — "não" com proximidade (max 20 chars até o alvo)
  // 20 chars é suficiente para "não pode", "não são elegíveis", "não é possível",
  // mas rejeita "Não se preocupe, [... 30+ chars ...] pode" (melhoria #3).
  /\bnão\b.{0,20}\b(eleg[ií]ve[il]|pode[m]?|permit|poss[ií]vel|aceita|autorizada?)\b/i,
  /\bnão\b.{0,20}\b(padrão|processo\s+padrão)\b/i,
  /\bnão\b.{0,20}\bdevolv/i,
  /\bnão\s+(?:são|é)\b/i,

  // Grupo B — indicadores de domínio (sem dependência de "não")
  /\bimposs[ií]vel\b/i,
  /\bproibid[oa]s?\b/i,
  /\bvedad[oa]s?\b/i,
  /\bexce[çc][ãa]o\b/i,
  /\btratamento\s+(especial|individual)\b/i,
  /gest[ãa]o\s+de\s+riscos/i,
  /ramal\s+4500/i,
];

function containsDangerousCargoReturnClaim(response: AssistantResponse): boolean {
  const text = response.answer;

  const mentionsDangerousCargo = DANGEROUS_CARGO_PATTERN.test(text);
  const mentionsReturn = RETURN_PATTERN.test(text);

  if (!mentionsDangerousCargo || !mentionsReturn) {
    return false; // não é sobre carga perigosa + devolução → sem restrição
  }

  // É sobre carga perigosa + devolução. Precisa conter negativa.
  const hasNegative = NEGATIVE_INDICATORS.some((pattern) => pattern.test(text));

  // Se NÃO tem negativa, estamos diante de uma afirmação indevida
  return !hasNegative;
}

// ---------------------------------------------------------------------------
// Função principal — orquestra todos os guardrails
// ---------------------------------------------------------------------------

export function validateResponse(raw: unknown): ValidationVerdict {
  // --- Passo 1: Validação estrutural (Zod) ---
  let parsed: AssistantResponse;
  try {
    parsed = validateSchema(raw);
  } catch (err) {
    const reason =
      err instanceof ZodError
        ? `Schema inválido: ${err.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; ")}`
        : `Erro inesperado na validação de schema: ${String(err)}`;

    logger.warn({ reason, raw }, "Harness: resposta rejeitada (schema)");

    return { ok: false, reason, fallbackResponse: FALLBACK_RESPONSE };
  }

  // --- Passo 2: source_document válido ---
  if (!hasValidSource(parsed)) {
    const reason =
      `source_document inválido: "${parsed.source_document}" não é uma referência de documento válida.`;

    logger.warn({ reason, parsed }, "Harness: resposta rejeitada (source_document)");

    return { ok: false, reason, fallbackResponse: FALLBACK_RESPONSE };
  }

  // --- Passo 3: Carga perigosa + devolução sem negativa ---
  if (containsDangerousCargoReturnClaim(parsed)) {
    const reason =
      "Resposta afirma que devolução de carga perigosa é possível sem incluir " +
      "a negativa obrigatória (POL-001, seção 3.2). Bloqueada por guardrail.";

    logger.warn({ reason, answer: parsed.answer }, "Harness: resposta bloqueada (carga perigosa)");

    return { ok: false, reason, fallbackResponse: FALLBACK_RESPONSE };
  }

  // --- Todos os guardrails passaram ---

  // --- Passo 4: HITL — confidence baixo encaminha para revisão humana ---
  // Não bloqueia (ok: true), mas sinaliza needs_review para que o handler
  // HTTP encaminhe a resposta para um supervisor antes de entregar ao
  // atendente. Melhoria #5 da avaliação.
  if (parsed.confidence_score < HITL_CONFIDENCE_THRESHOLD) {
    const reason =
      `confidence_score ${parsed.confidence_score} abaixo do limiar HITL ` +
      `(${HITL_CONFIDENCE_THRESHOLD}). Resposta encaminhada para revisão humana.`;

    logger.info(
      { source: parsed.source_document, confidence: parsed.confidence_score, reason },
      "Harness: resposta aprovada com revisão humana (HITL)",
    );

    return { ok: true, response: parsed, needs_review: true, reason };
  }

  logger.info(
    { source: parsed.source_document, confidence: parsed.confidence_score },
    "Harness: resposta aprovada",
  );

  return { ok: true, response: parsed };
}

// Re-export para conveniência nos testes
export { FALLBACK_RESPONSE };
