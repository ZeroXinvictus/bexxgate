import { ChatBody } from "./chat-out";
import { anthropicToOaiMessage, oaiToOpenAiCompatible, geminiToOaiMessage, usageFromOai, usageFromAnthropic, usageFromGemini, NormalizedUsage } from "./chat-in";
import { oaiToAnthropic, oaiToGemini } from "./chat-out";
import { ProviderAccount } from "../types";

export interface UpstreamCall {
  provider: ProviderAccount;
  model: string;
  stream: boolean;
}

export interface ProviderSendResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  usage: NormalizedUsage;
  finishReason?: string;
}

export function translateOut(
  p: ProviderAccount,
  body: ChatBody,
  model: string
): { path: string; payload: any; isStreamingPath: boolean } {
  switch (p.type) {
    case "anthropic": {
      const r = oaiToAnthropic(p, body, model);
      return { ...r, isStreamingPath: !!body.stream };
    }
    case "gemini": {
      const r = oaiToGemini(p, body, model);
      return { ...r, isStreamingPath: !!body.stream };
    }
    default: {
      const r = oaiToOpenAiCompatible(p, body, model);
      return { ...r, isStreamingPath: !!body.stream };
    }
  }
}

export function normalizeNonStream(
  p: ProviderAccount,
  respJson: any,
  model: string
): Record<string, any> {
  switch (p.type) {
    case "anthropic":
      return anthropicToOaiMessage(respJson, model);
    case "gemini":
      return geminiToOaiMessage(respJson, model);
    default:
      return respJson;
  }
}

export function normalizeUsage(p: ProviderAccount, resp: any, model?: string): NormalizedUsage {
  switch (p.type) {
    case "anthropic":
      return usageFromAnthropic(resp);
    case "gemini":
      return usageFromGemini(resp);
    default:
      return usageFromOai(resp);
  }
}
