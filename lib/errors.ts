export function openAiError(message: string, type: string = "invalid_request_error", code?: string, status = 400) {
  const body = {
    error: {
      message,
      type,
      code,
      param: null,
    },
  };
  return { status, body };
}

export function notFoundError() {
  return { status: 404, body: { error: { message: "The resource was not found.", type: "invalid_request_error", code: "not_found", param: null } } };
}

export function methodNotAllowedError(allowed: string[]) {
  return {
    status: 405,
    body: { error: { message: `Method not allowed. Allowed methods: ${allowed.join(", ")}.`, type: "invalid_request_error", code: "method_not_allowed", param: null } },
  };
}

export function unauthorizedError(message = "Invalid API key. Send Authorization: Bearer <key> with a valid key.") {
  return { status: 401, body: { error: { message, type: "authentication_error", code: "invalid_api_key", param: null } } };
}

export function forbiddenError(message = "Access to this model is not allowed for this key.") {
  return { status: 403, body: { error: { message, type: "permission_error", code: "model_not_allowed", param: null } } };
}

export function rateLimitError(message = "Rate limit exceeded for this key.") {
  return { status: 429, body: { error: { message, type: "rate_limit_error", code: "rate_limit_exceeded", param: null } } };
}

export function providerError(message: string, providerName: string) {
  return { status: 502, body: { error: { message: `Provider ${providerName} failed: ${message}`, type: "provider_error", code: "provider_failed", param: null } } };
}

export function noModelsError(model: string) {
  return {
    status: 404,
    body: {
      error: {
        message: `The model '${model}' does not exist or is not mapped to any provider.`,
        type: "invalid_request_error",
        code: "model_not_found",
        param: "model",
      },
    },
  };
}
