// AI errors and how each maps to an HTTP status and a message for the user.
// Routes never return raw SDK messages.

export type AiErrorKind =
  | 'bad_request'
  | 'too_large'
  | 'config'
  | 'rate_limited'
  | 'overloaded'
  | 'billing'
  | 'blocked'
  | 'invalid_output'
  | 'unknown';

const STATUS: Record<AiErrorKind, number> = {
  bad_request: 400,
  too_large: 413,
  config: 503,
  rate_limited: 429,
  overloaded: 503,
  billing: 503,
  blocked: 422,
  invalid_output: 502,
  unknown: 502,
};

const MESSAGE: Record<AiErrorKind, string> = {
  bad_request: 'That request was not valid.',
  too_large: 'Your library is too large to send. Try again with a smaller export.',
  config: 'AI features are not set up on this server.',
  rate_limited: 'The AI is at its free limit right now. Try again in a minute.',
  overloaded: 'The AI service is busy. Try again in a moment.',
  billing: 'AI features are paused right now. Try again later.',
  blocked: 'The AI declined to answer for this library. Try again.',
  invalid_output: 'The AI gave an unusable answer. Try again.',
  unknown: 'The AI service had a problem. Try again.',
};

export class AiError extends Error {
  readonly kind: AiErrorKind;
  /** Shown to the user. For bad requests this can be a specific reason. */
  readonly userMessage: string;

  constructor(kind: AiErrorKind, userMessage?: string) {
    super(userMessage ?? MESSAGE[kind]);
    this.name = 'AiError';
    this.kind = kind;
    this.userMessage = userMessage ?? MESSAGE[kind];
  }

  get status(): number {
    return STATUS[this.kind];
  }
}

/** Turn any thrown value into a status and a safe message. Logs the real error. */
export function toErrorResponse(error: unknown, route: string): { status: number; message: string } {
  if (error instanceof AiError) {
    if (error.status >= 500 || error.kind === 'rate_limited') {
      console.error(`[${route}] ${error.kind}`);
    }
    return { status: error.status, message: error.userMessage };
  }
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${route}] unexpected error: ${name}: ${message.slice(0, 300)}`);
  return { status: 500, message: 'Something went wrong. Try again.' };
}
