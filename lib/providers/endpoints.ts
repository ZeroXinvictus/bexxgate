import { ProviderAccount } from "../types";

export function providerEndpoint(p: ProviderAccount, path: string): string {
  const base = p.baseUrl.replace(/\/+$/, "");
  return `${base}${path}`;
}

export function providerHeaders(
  p: ProviderAccount,
  apiKey: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...p.headers,
    ...extra,
  };
  if (p.type === "anthropic") {
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = p.headers["anthropic-version"] || "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (p.type === "gemini") {
    headers["x-goog-api-key"] = apiKey;
    delete headers["x-api-key"];
  } else {
    headers["authorization"] = `Bearer ${apiKey}`;
  }
  return headers;
}

export function chatPathFor(p: ProviderAccount): string {
  switch (p.type) {
    case "anthropic":
      return "/v1/messages";
    case "gemini":
      return p.modelIds.length > 0
        ? `/v1beta/models/${encodeURIComponent(p.modelIds[0])}:streamGenerateContent?alt=sse`
        : "";
    default:
      return "/v1/chat/completions";
  }
}

export function embeddingsPathFor(p: ProviderAccount, model: string): string {
  switch (p.type) {
    case "gemini":
      return `/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`;
    default:
      return "/v1/embeddings";
  }
}

export function modelsPathFor(p: ProviderAccount): string {
  switch (p.type) {
    case "anthropic":
      return "/v1/models";
    case "gemini":
      return "/v1beta/models";
    default:
      return "/v1/models";
  }
}

export function testPathFor(p: ProviderAccount): string {
  return modelsPathFor(p);
}
