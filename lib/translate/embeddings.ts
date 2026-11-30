import { ChatBody } from "./chat-out";

export interface EmbeddingsOut {
  path: string;
  payload: any;
}

export function oaiToAnthropicEmbeddings(body: ChatBody, model: string): EmbeddingsOut {
  return {
    path: "/v1/embeddings",
    payload: { input: body.input, model, dimensions: body.dimensions },
  };
}

export function oaiToGeminiEmbeddings(body: ChatBody, model: string): EmbeddingsOut {
  const texts = Array.isArray(body.input) ? body.input : [body.input];
  const apiModel = `models/${model}`;
  const requests = texts.map((text) => ({
    model: apiModel,
    content: {
      role: "user",
      parts: [{ text: typeof text === "string" ? text : JSON.stringify(text) }],
    },
    ...(body.dimensions ? { outputDimensionality: body.dimensions } : {}),
  }));
  return {
    path: `/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
    payload: { requests },
  };
}

export function geminiToOaiEmbeddings(resp: any, model: string) {
  const list = Array.isArray(resp?.embeddings)
    ? resp.embeddings
    : Array.isArray(resp?.predictions)
    ? resp.predictions
    : [];
  const vectors = list.map((item: any) => item?.values || item?.embedding?.values || item?.embedding || []);
  return {
    object: "list",
    data: vectors.map((values: number[], i: number) => ({
      object: "embedding",
      index: i,
      embedding: Array.isArray(values) ? values : [],
    })),
    model,
    usage: {
      prompt_tokens: resp?.usageMetadata?.promptTokenCount || 0,
      total_tokens: resp?.usageMetadata?.totalTokenCount || 0,
    },
  };
}
