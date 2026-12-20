// Error type carrying the stable code and the CLI exit code (game-factory convention: 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict).
export const EXIT = { OK: 0, FAILED: 1, BAD_INPUT: 2, NOT_FOUND: 3, CONFLICT: 4 };
const CODE_EXIT = { BAD_INPUT: 2, VALIDATION_FAILED: 2, BAD_TRANSITION: 4, NOT_AUTHORIZED: 4, NOT_FOUND: 3, CONFLICT: 4, NOT_HEAD: 4, ID_COLLISION: 4 };
export class ForemanError extends Error {
  constructor(code, message, { details, next, exit } = {}) {
    super(message);
    this.code = code;
    this.details = details;
    this.next = next || [];
    this.exit = exit ?? CODE_EXIT[code] ?? 1;
  }
}
