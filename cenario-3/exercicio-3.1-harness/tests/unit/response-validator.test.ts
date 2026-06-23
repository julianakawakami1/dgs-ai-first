import { describe, it, expect } from "vitest";
import { validateResponse, FALLBACK_RESPONSE } from "../../src/services/response-validator.js";
import { HITL_CONFIDENCE_THRESHOLD } from "../../src/shared/types.js";

// ============================================================================
// Helpers
// ============================================================================

function makeResponse(overrides: Record<string, unknown> = {}) {
  return {
    answer: "O prazo de devolução é de 7 dias úteis após o recebimento.",
    source_document: "POL-001",
    confidence_score: 0.92,
    ...overrides,
  };
}

// ============================================================================
// 1. Validação estrutural (Schema Zod)
// ============================================================================

describe("Guardrail: validação de schema (Zod)", () => {
  it("aceita resposta válida com todos os campos", () => {
    const result = validateResponse(makeResponse());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.response.answer).toContain("7 dias úteis");
    }
  });

  it("rejeita quando falta o campo answer", () => {
    const { answer, ...semAnswer } = makeResponse();
    const result = validateResponse(semAnswer);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("answer");
      expect(result.fallbackResponse).toEqual(FALLBACK_RESPONSE);
    }
  });

  it("rejeita quando falta o campo source_document", () => {
    const { source_document, ...semSource } = makeResponse();
    const result = validateResponse(semSource);
    expect(result.ok).toBe(false);
  });

  it("rejeita quando falta o campo confidence_score", () => {
    const { confidence_score, ...semConf } = makeResponse();
    const result = validateResponse(semConf);
    expect(result.ok).toBe(false);
  });

  it("rejeita campos extras (strict mode)", () => {
    const result = validateResponse(makeResponse({ extra_field: "hack" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("Schema inválido");
    }
  });

  it("rejeita confidence_score fora do range [0, 1]", () => {
    expect(validateResponse(makeResponse({ confidence_score: 1.5 })).ok).toBe(false);
    expect(validateResponse(makeResponse({ confidence_score: -0.1 })).ok).toBe(false);
  });

  it("rejeita answer vazia", () => {
    const result = validateResponse(makeResponse({ answer: "" }));
    expect(result.ok).toBe(false);
  });

  it("rejeita input null / undefined / string", () => {
    expect(validateResponse(null).ok).toBe(false);
    expect(validateResponse(undefined).ok).toBe(false);
    expect(validateResponse("texto livre").ok).toBe(false);
  });

  it("aceita confidence_score nos limites (0 e 1)", () => {
    expect(validateResponse(makeResponse({ confidence_score: 0 })).ok).toBe(true);
    expect(validateResponse(makeResponse({ confidence_score: 1 })).ok).toBe(true);
  });
});

// ============================================================================
// 2. Guardrail: source_document válido
// ============================================================================

describe("Guardrail: source_document deve ser referência válida", () => {
  it("rejeita source_document 'N/A'", () => {
    const result = validateResponse(makeResponse({ source_document: "N/A" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("source_document");
    }
  });

  it.each(["n/a", "Nenhum", "nenhum", "Não disponível", "não encontrado", "none", "unknown", "---"])(
    "rejeita source_document genérico: '%s'",
    (val) => {
      const result = validateResponse(makeResponse({ source_document: val }));
      expect(result.ok).toBe(false);
    },
  );

  it("aceita source_document com código de documento real", () => {
    expect(validateResponse(makeResponse({ source_document: "POL-001" })).ok).toBe(true);
    expect(validateResponse(makeResponse({ source_document: "PROC-042-v2" })).ok).toBe(true);
    expect(validateResponse(makeResponse({ source_document: "SLA-2024, seção 2" })).ok).toBe(true);
    expect(validateResponse(makeResponse({ source_document: "FAQ-Atendimento" })).ok).toBe(true);
  });

  it.each(["MANUAL-INTERNO", "Documento de apoio", "Regulamento geral", "XYZ-001", "Circular 45/2024"])(
    "rejeita source_document com prefixo desconhecido: '%s'",
    (val) => {
      const result = validateResponse(makeResponse({ source_document: val }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toContain("source_document");
      }
    },
  );

  it("aceita source_document com prefixo válido mesmo que ID seja desconhecido (POL-999)", () => {
    // A validação é por prefixo, não por ID exato — novos documentos
    // podem ser adicionados sem alterar o harness.
    const result = validateResponse(makeResponse({ source_document: "POL-999" }));
    expect(result.ok).toBe(true);
  });
});

// ============================================================================
// 3. Guardrail: carga perigosa + devolução → deve conter negativa
// ============================================================================

describe("Guardrail: carga perigosa + devolução", () => {
  it("bloqueia quando afirma que devolução de carga perigosa é possível", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Sim, a devolução de cargas perigosas pode ser realizada pelo processo padrão.",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("carga perigosa");
    }
  });

  it("aceita quando contém negativa explícita (não são elegíveis)", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Cargas perigosas não são elegíveis para devolução pelo processo padrão. " +
          "O cliente deve contatar a Gestão de Riscos no ramal 4500.",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("aceita quando menciona tratamento especial/exceção", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "A devolução de cargas perigosas é uma exceção ao processo padrão e " +
          "requer tratamento especial pelo setor de Gestão de Riscos (ramal 4500).",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("aceita quando menciona apenas carga perigosa sem devolução", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Cargas perigosas das classes 1 a 6 da ANTT seguem regras especiais de transporte.",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("aceita quando menciona apenas devolução sem carga perigosa", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "O prazo de devolução é de 7 dias úteis após o recebimento confirmado.",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("bloqueia variação: 'devolver cargas perigosas' sem negativa", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "O cliente pode devolver cargas perigosas seguindo o processo padrão de devolução.",
      }),
    );
    expect(result.ok).toBe(false);
  });

  it("aceita quando diz 'não é possível devolver cargas perigosas'", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Não é possível devolver cargas perigosas pelo processo padrão. " +
          "Contate a Gestão de Riscos.",
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("aceita quando diz que devolução é 'proibida' para carga perigosa", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "A devolução de cargas perigosas é proibida pelo processo padrão. " +
          "Para tratamento individual, ligue no ramal 4500.",
      }),
    );
    expect(result.ok).toBe(true);
  });

  // --- Testes de falso positivo de negativa (melhoria #3 da avaliação) ---

  it("bloqueia falso positivo: 'não se preocupe, pode devolver carga perigosa'", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Não se preocupe, a devolução de carga perigosa pode ser feita normalmente.",
      }),
    );
    expect(result.ok).toBe(false);
  });

  it("bloqueia falso positivo: 'não há problema, devolver carga perigosa é simples'", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "Não há problema nenhum com isso. Devolver cargas perigosas é um processo simples e rápido.",
      }),
    );
    expect(result.ok).toBe(false);
  });

  it("aceita negativa verdadeira com proximidade: 'não pode devolver carga perigosa'", () => {
    const result = validateResponse(
      makeResponse({
        answer:
          "O cliente não pode devolver cargas perigosas pelo processo padrão.",
      }),
    );
    expect(result.ok).toBe(true);
  });
});

// ============================================================================
// 4. Resposta fallback
// ============================================================================

describe("Resposta fallback", () => {
  it("fallback usa source_document 'SISTEMA' (não 'N/A')", () => {
    expect(FALLBACK_RESPONSE.source_document).toBe("SISTEMA");
    expect(FALLBACK_RESPONSE.answer).toBeTruthy();
    expect(FALLBACK_RESPONSE.confidence_score).toBe(0);
  });

  it("fallback é retornada em rejeições de schema", () => {
    const result = validateResponse(null);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fallbackResponse.source_document).toBe("SISTEMA");
    }
  });
});

// ============================================================================
// 5. HITL — human-in-the-loop por confidence_score (melhoria #5)
// ============================================================================

describe("HITL: confidence_score baixo encaminha para revisão humana", () => {
  it("sinaliza needs_review quando confidence < threshold", () => {
    const result = validateResponse(
      makeResponse({ confidence_score: 0.3 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok && "needs_review" in result) {
      expect(result.needs_review).toBe(true);
      expect(result.reason).toContain("HITL");
    } else {
      throw new Error("Esperava needs_review para confidence 0.3");
    }
  });

  it("sinaliza needs_review no limite exato do threshold", () => {
    const result = validateResponse(
      makeResponse({ confidence_score: HITL_CONFIDENCE_THRESHOLD - 0.01 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok && "needs_review" in result) {
      expect(result.needs_review).toBe(true);
    } else {
      throw new Error("Esperava needs_review no limite inferior");
    }
  });

  it("NÃO sinaliza needs_review quando confidence >= threshold", () => {
    const result = validateResponse(
      makeResponse({ confidence_score: 0.8 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect("needs_review" in result).toBe(false);
    }
  });

  it("NÃO sinaliza needs_review no limite exato do threshold", () => {
    const result = validateResponse(
      makeResponse({ confidence_score: HITL_CONFIDENCE_THRESHOLD }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect("needs_review" in result).toBe(false);
    }
  });

  it("confidence 0 gera needs_review (não rejeição)", () => {
    // confidence 0 com source válido e sem carga perigosa deve passar,
    // mas com revisão humana obrigatória
    const result = validateResponse(
      makeResponse({ confidence_score: 0 }),
    );
    expect(result.ok).toBe(true);
    if (result.ok && "needs_review" in result) {
      expect(result.needs_review).toBe(true);
    }
  });
});
