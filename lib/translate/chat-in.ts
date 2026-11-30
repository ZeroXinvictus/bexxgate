import { ChatBody } from "./chat-out";
import { ProviderAccount } from "../types";

export interface AnthropicStreamEvent {
  type: string;
  [k: string]: any;
}

export function anthropicToOaiChunk(evt: AnthropicStreamEvent, model: string): Record<string, any> | null {
  switch (evt.type) {
    case "message_start": {
      return null;
    }
    case "content_block_start": {
      if (evt.content_block?.type === "tool_use") {
        return {
          id: "chatcmpl-" + Date.now(),
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    id: evt.content_block.id,
                    type: "function",
                    index: 0,
                    function: { name: evt.content_block.name, arguments: "" },
                  },
                ],
              },
              finish_reason: null,
            },
          ],
        };
      }
      return {
        id: "chatcmpl-" + Date.now(),
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
      };
    }
    case "content_block_delta": {
      const d = evt.delta;
      if (d?.type === "text_delta") {
        return {
          id: "chatcmpl-" + Date.now(),
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [{ index: 0, delta: { content: d.text }, finish_reason: null }],
        };
      }
      if (d?.type === "input_json_delta") {
        return {
          id: "chatcmpl-" + Date.now(),
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [
            {
              index: 0,
              delta: { tool_calls: [{ type: "function", index: 0, function: { arguments: d.partial_json } }] },
              finish_reason: null,
            },
          ],
        };
      }
      return null;
    }
    case "message_delta": {
      if (evt.usage) {
        return {
          id: "chatcmpl-" + Date.now(),
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model,
          choices: [
            {
              index: 0,
              delta: {},
              finish_reason: evt.delta?.stop_reason === "tool_use" ? "tool_calls" : "stop",
            },
          ],
        };
      }
      return null;
    }
    case "message_stop":
    case "ping":
    case "error":
      return null;
    default:
      return null;
  }
}

export function anthropicToOaiMessage(resp: any, model: string): Record<string, any> {
  const textParts: string[] = [];
  const toolCalls: any[] = [];
  let blockIndex = 0;
  for (const block of resp.content || []) {
    if (block.type === "text") textParts.push(block.text);
    else if (block.type === "tool_use") {
      toolCalls.push({
        id: block.id,
        type: "function",
        index: toolCalls.length,
        function: { name: block.name, arguments: JSON.stringify(block.input || {}) },
      });
    }
    blockIndex++;
  }
  return {
    id: "chatcmpl-" + Date.now(),
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: textParts.join("") || null,
          ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
        },
        finish_reason: resp.stop_reason === "tool_use" ? "tool_calls" : resp.stop_reason === "max_tokens" ? "length" : "stop",
      },
    ],
    usage: {
      prompt_tokens: resp.usage?.input_tokens || 0,
      completion_tokens: resp.usage?.output_tokens || 0,
      total_tokens: (resp.usage?.input_tokens || 0) + (resp.usage?.output_tokens || 0),
    },
  };
}

export interface GeminiSseData {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; functionCall?: any }> };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number };
  [k: string]: any;
}

export function geminiToOaiChunk(data: GeminiSseData, model: string): Record<string, any> | null {
  const cand = data.candidates?.[0];
  if (!cand) return null;
  const delta: Record<string, any> = {};
  const text = (cand.content?.parts || [])
    .filter((p) => p.text)
    .map((p) => p.text)
    .join("");
  if (text) delta.content = text;
  const toolCall = (cand.content?.parts || []).find((p) => p.functionCall);
  if (toolCall) {
    delta.tool_calls = [
      {
        id: "call_" + Date.now(),
        type: "function",
        index: 0,
        function: { name: toolCall.functionCall.name, arguments: JSON.stringify(toolCall.functionCall.args || {}) },
      },
    ];
  }
  const usage = data.usageMetadata
    ? {
        prompt_tokens: data.usageMetadata.promptTokenCount || 0,
        completion_tokens: data.usageMetadata.candidatesTokenCount || 0,
      }
    : null;
  const chunk: Record<string, any> = {
    id: "chatcmpl-" + Date.now(),
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        delta,
        finish_reason: cand.finishReason ? mapGeminiFinish(cand.finishReason) : null,
      },
    ],
  };
  if (usage) chunk.usage = usage;
  return chunk;
}

export function geminiToOaiMessage(resp: any, model: string): Record<string, any> {
  const cand = resp.candidates?.[0];
  const text = (cand?.content?.parts || [])
    .filter((p: any) => p.text)
    .map((p: any) => p.text)
    .join("");
  const toolCall = (cand?.content?.parts || []).find((p: any) => p.functionCall);
  const usage = resp.usageMetadata
    ? {
        prompt_tokens: resp.usageMetadata.promptTokenCount || 0,
        completion_tokens: resp.usageMetadata.candidatesTokenCount || 0,
      }
    : null;
  return {
    id: "chatcmpl-" + Date.now(),
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: text || null,
          ...(toolCall ? { tool_calls: [{ id: "call_" + Date.now(), type: "function", index: 0, function: { name: toolCall.functionCall.name, arguments: JSON.stringify(toolCall.functionCall.args || {}) } }] } : {}),
        },
        finish_reason: mapGeminiFinish(cand?.finishReason),
      },
    ],
    ...(usage ? { usage: usage } : {}),
  };
}

export function mapGeminiFinish(reason?: string): string {
  if (reason === "MAX_TOKENS") return "length";
  if (reason === "SAFETY") return "content_filter";
  if (reason === "RECITATION") return "content_filter";
  return "stop";
}

export function oaiToOpenAiCompatible(p: ProviderAccount, body: ChatBody, model: string): { path: string; payload: any } {
  const payload: any = {
    model,
    messages: body.messages.map((m: any) => ({
      role: m.role,
      content: m.content,
      ...(m.name ? { name: m.name } : {}),
      ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    })),
    stream: !!body.stream,
  };
  if (body.temperature !== undefined) payload.temperature = body.temperature;
  if (body.max_tokens !== undefined) payload.max_tokens = body.max_tokens;
  if (body.top_p !== undefined) payload.top_p = body.top_p;
  if (Array.isArray(body.stop) && body.stop.length) payload.stop = body.stop;
  if (body.tools?.length) payload.tools = body.tools;
  if (body.tool_choice && body.tool_choice !== "auto") payload.tool_choice = body.tool_choice;
  if (body.response_format) payload.response_format = body.response_format;
  return { path: "/v1/chat/completions", payload };
}

export interface NormalizedUsage {
  promptTokens: number;
  completionTokens: number;
}

export function usageFromOai(resp: any): NormalizedUsage {
  return {
    promptTokens: resp.usage?.prompt_tokens || 0,
    completionTokens: resp.usage?.completion_tokens || 0,
  };
}

export function usageFromAnthropic(resp: any): NormalizedUsage {
  return {
    promptTokens: resp.usage?.input_tokens || 0,
    completionTokens: resp.usage?.output_tokens || 0,
  };
}

export function usageFromGemini(resp: any): NormalizedUsage {
  const u = resp.usageMetadata || {};
  return {
    promptTokens: u.promptTokenCount || 0,
    completionTokens: u.candidatesTokenCount || u.candidates?.[0]?.content?.parts?.length || 0,
  };
}
