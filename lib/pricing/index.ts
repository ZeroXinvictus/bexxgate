const PRICING: Record<string, { prompt: number; completion: number; context: number }> = {
  "gpt-4o": { prompt: 0.0025, completion: 0.01, context: 128000 },
  "gpt-4o-mini": { prompt: 0.00015, completion: 0.0006, context: 128000 },
  "gpt-4.1": { prompt: 0.002, completion: 0.008, context: 1047576 },
  "gpt-4.1-mini": { prompt: 0.0004, completion: 0.0016, context: 1047576 },
  "gpt-4": { prompt: 0.03, completion: 0.06, context: 128000 },
  "claude-3-5-sonnet-20241022": { prompt: 0.003, completion: 0.015, context: 200000 },
  "claude-sonnet-4-20250514": { prompt: 0.003, completion: 0.015, context: 200000 },
  "claude-3-opus-20240229": { prompt: 0.015, completion: 0.075, context: 200000 },
  "claude-3-haiku-20240307": { prompt: 0.00025, completion: 0.00125, context: 200000 },
  "gemini-1.5-pro": { prompt: 0.00125, completion: 0.005, context: 2000000 },
  "gemini-1.5-flash": { prompt: 0.000075, completion: 0.0003, context: 1000000 },
  "gemini-2.0-flash": { prompt: 0.0001, completion: 0.0004, context: 1000000 },
  "gemini-2.5-pro": { prompt: 0.00125, completion: 0.01, context: 1048576 },
  "gemini-2.5-flash": { prompt: 0.0003, completion: 0.0025, context: 1048576 },
  o1: { prompt: 0.015, completion: 0.06, context: 200000 },
  "o1-mini": { prompt: 0.0011, completion: 0.0044, context: 200000 },
};

export function priceForModel(model: string): { prompt: number; completion: number; context: number } {
  if (PRICING[model]) return PRICING[model];
  const lower = model.toLowerCase();
  if (lower.includes("mini") || lower.includes("flash"))
    return { prompt: 0.0004, completion: 0.0016, context: 128000 };
  if (lower.includes("haiku")) return { prompt: 0.00025, completion: 0.00125, context: 200000 };
  if (lower.includes("opus")) return { prompt: 0.015, completion: 0.075, context: 200000 };
  if (lower.includes("sonnet")) return { prompt: 0.003, completion: 0.015, context: 200000 };
  if (lower.includes("4o") || lower.includes("4.1") || lower.includes("4-"))
    return { prompt: 0.0025, completion: 0.01, context: 128000 };
  if (lower.includes("1.5")) return { prompt: 0.00125, completion: 0.005, context: 200000 };
  if (lower.includes("2.5") || lower.includes("2.0"))
    return { prompt: 0.001, completion: 0.004, context: 1000000 };
  return { prompt: 0.003, completion: 0.015, context: 128000 };
}

export function estimateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const p = priceForModel(model);
  return (promptTokens * p.prompt + completionTokens * p.completion) / 1000;
}
