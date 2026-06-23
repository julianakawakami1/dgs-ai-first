/**
 * Erro lançado quando a resposta do LLM não passa na validação do harness.
 */
export class ResponseValidationError extends Error {
  constructor(
    message: string,
    public readonly reason: string,
  ) {
    super(message);
    this.name = "ResponseValidationError";
  }
}
