export class BadRequestError extends Error {
  /** Campos extras do corpo do 400 (ex.: `code`), como no ConflictError. */
  constructor(
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
  }
}
