import { z } from "zod";

// ---------------------------------------------------------------------------
// Structured Output Schema — definição Zod do formato de resposta do LLM
// ---------------------------------------------------------------------------

/**
 * Lista de documentos-fonte válidos da NovaTech.
 * Usar enum garante que o modelo não invente códigos de documento.
 */
export const SOURCE_DOCUMENTS = [
  "POL-001",
  "PROC-042",
  "PROC-042-v2",
  "PROC-043",
  "PROC-088",
  "SLA-2024",
  "FAQ-Atendimento",
] as const;

export const AssistantResponseSchema = z
  .object({
    answer: z
      .string()
      .min(1, "O campo 'answer' não pode estar vazio."),

    source_document: z
      .string()
      .min(1, "O campo 'source_document' não pode estar vazio."),

    confidence_score: z
      .number()
      .min(0, "confidence_score deve ser >= 0.")
      .max(1, "confidence_score deve ser <= 1."),
  })
  .strict();                       // rejeita campos extras

export type AssistantResponse = z.infer<typeof AssistantResponseSchema>;

// ---------------------------------------------------------------------------
// Resultado da validação — usado pelo harness
// ---------------------------------------------------------------------------

/**
 * Limiar de confidence abaixo do qual a resposta é encaminhada para
 * revisão humana (HITL) antes de ser entregue ao atendente.
 * Melhoria #5 da avaliação.
 */
export const HITL_CONFIDENCE_THRESHOLD = 0.5;

export type ValidationVerdict =
  | { ok: true; response: AssistantResponse }
  | { ok: true; response: AssistantResponse; needs_review: true; reason: string }
  | { ok: false; reason: string; fallbackResponse: AssistantResponse };
