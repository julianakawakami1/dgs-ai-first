// ==========================================================================
// response-validator.ts — VERSÃO INICIAL (simulando output do GitHub Copilot)
//
// ⚠️ Esta versão contém problemas propositais que serão identificados
//    no code review (passo 3 do exercício).
// ==========================================================================

import { z } from "zod";

// Schema do structured output
const ResponseSchema = z.object({
  answer: z.string(),
  source_document: z.string(),
  confidence_score: z.number(),
});

type AssistantResponse = z.infer<typeof ResponseSchema>;

const FALLBACK = {
  answer: "Não foi possível gerar uma resposta. Consulte a documentação.",
  source_document: "",
  confidence_score: 0,
};

export function validateResponse(raw: unknown) {
  // Guardrail 1: validação de schema
  const parsed = ResponseSchema.safeParse(raw);

  if (!parsed.success) {
    console.log("Resposta inválida:", parsed.error.message);
    return FALLBACK;
  }

  const response = parsed.data;

  // Guardrail 1b: source_document obrigatório
  if (!response.source_document) {
    console.log("source_document vazio");
    return FALLBACK;
  }

  // Guardrail 2: carga perigosa + devolução
  if (
    response.answer.includes("carga perigosa") &&
    response.answer.includes("devolução")
  ) {
    if (!response.answer.includes("não")) {
      console.log("Resposta sobre carga perigosa sem negativa");
      return FALLBACK;
    }
  }

  return response;
}
