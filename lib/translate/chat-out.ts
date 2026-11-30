import { ProviderAccount } from "../types";

type Msg = { role: "system" | "user" | "assistant" | "tool"; content: any; name?: string; tool_calls?: any[]; tool_call_id?: string; reasoning_content?: string };

export interface ChatBody {
  model: string;
  messages: Msg[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  stop?: string[];
  tools?: any[];
  tool_choice?: any;
  response_format?: any;
  [k: string]: any;
}

export function oaiToAnthropic(p: ProviderAccount, body: ChatBody, model: string): { path: string; payload: any } {
  const system = body.messages
    .filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
    .join("\n\n");
  const msgs: any[] = [];
  const toolDefs = (body.tools || []).map((t) => {
    const fn = t.function || {};
    return {
      name: fn.name,
      description: fn.description,
      input_schema: fn.parameters,
    };
  });
  for (const m of body.messages) {
    if (m.role === "system") continue;
    if (m.role === "user" || m.role === "assistant") {
      const content: any[] = [];
      if (typeof m.content === "string") content.push({ type: "text", text: m.content });
      else if (Array.isArray(m.content)) content.push(...m.content);
      if (m.role === "assistant" && m.tool_calls) {
        for (const tc of m.tool_calls) {
          content.push({
            type: "tool_use",
            id: tc.id,
            name: tc.function?.name,
            input: safeJson(tc.function?.arguments),
          });
        }
      }
      msgs.push({ role: m.role, content });
    } else if (m.role === "tool") {
      msgs.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: m.tool_call_id,
            content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
          },
        ],
      });
    }
  }
  let lastRole = "";
  const merged: any[] = [];
  for (const m of msgs) {
    if (lastRole === m.role && merged.length > 0) {
      if (m.role === "user") merged[merged.length - 1].content = Array.isArray(merged[merged.length - 1].content) ? merged[merged.length - 1].content.concat(m.content) : [m.content];
      else if (m.role === "assistant") merged[merged.length - 1].content = Array.isArray(merged[merged.length - 1].content) ? merged[merged.length - 1].content.concat(m.content) : [m.content];
    } else merged.push(m);
    lastRole = m.role;
  }
  const payload: any = {
    model,
    messages: merged.length > 0 ? merged : [{ role: "user", content: "Hi" }],
    max_tokens: body.max_tokens || 4096,
    stream: !!body.stream,
  };
  if (system) payload.system = system;
  if (toolDefs.length > 0) payload.tools = toolDefs;
  if (body.tool_choice && body.tool_choice !== "auto") payload.tool_choice = normalizeToolChoice(body.tool_choice);
  if (body.temperature !== undefined) payload.temperature = body.temperature;
  if (body.top_p !== undefined) payload.top_p = body.top_p;
  if (Array.isArray(body.stop) && body.stop.length) payload.stop_sequences = body.stop;
  const path = p.type === "anthropic" ? "/v1/messages" : "/v1/chat/completions";
  return { path: p.type === "anthropic" ? path : "/v1/messages", payload };
}

function normalizeToolChoice(tc: any) {
  if (tc === "auto") return undefined;
  if (tc === "none") return { type: "none" };
  if (tc && tc.type === "function") return { type: "tool", name: tc.function?.name };
  return tc;
}

function safeJson(v: any) {
  if (!v) return {};
  if (typeof v === "object") return v;
  try {
    return JSON.parse(v);
  } catch {
    return { raw: v };
  }
}

export function oaiToGemini(p: ProviderAccount, body: ChatBody, model: string): { path: string; payload: any } {
  const systemParts: any[] = body.messages
    .filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
    .join("\n\n")
    ? [{ text: body.messages
        .filter((m) => m.role === "system")
        .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
        .join("\n\n") }]
    : [];
  const contents: any[] = [];
  for (const m of body.messages) {
    if (m.role === "system") continue;
    if (m.role === "user" || m.role === "assistant") {
      const parts: any[] = [];
      if (typeof m.content === "string") parts.push({ text: m.content });
      else if (Array.isArray(m.content)) {
        for (const c of m.content) {
          if (c.type === "text") parts.push({ text: c.text });
          else if (c.type === "image_url") parts.push({ inlineData: { mimeType: "image/png", data: extractDataUrl(c.image_url?.url) } });
        }
      }
      const toolCalls: any[] = [];
      if (m.role === "assistant" && m.tool_calls) {
        for (const tc of m.tool_calls) {
          toolCalls.push({ functionCall: { name: tc.function?.name, args: safeJson(tc.function?.arguments) } });
        }
      }
      const entry: any = { role: m.role === "assistant" ? "model" : "user", parts };
      if (toolCalls.length > 0) entry.parts = [...parts, ...toolCalls];
      contents.push(entry);
    } else if (m.role === "tool") {
      contents.push({
        role: "user",
        parts: [{ functionResponse: { name: "tool", response: { result: typeof m.content === "string" ? safeJson(m.content) : m.content } } }],
      });
    }
  }
  const generationConfig: any = {};
  if (body.temperature !== undefined) generationConfig.temperature = body.temperature;
  if (body.max_tokens !== undefined) generationConfig.maxOutputTokens = body.max_tokens;
  if (body.top_p !== undefined) generationConfig.topP = body.top_p;
  if (Array.isArray(body.stop) && body.stop.length) generationConfig.stopSequences = body.stop;
  if (body.tools?.length) {
    generationConfig.tools = body.tools.map((t: any) => ({
      functionDeclarations: [(t.function || { name: "tool" })],
    }));
  }
  const payload: any = {
    contents: contents.length ? contents : [{ role: "user", parts: [{ text: "Hi" }] }],
    generationConfig,
  };
  if (systemParts.length) payload.systemInstruction = { parts: systemParts };
  const stream = !!body.stream;
  const path = `/v1beta/models/${encodeURIComponent(model)}:${stream ? "streamGenerateContent?alt=sse" : "generateContent"}`;
  return { path, payload };
}

function extractDataUrl(url: string) {
  if (typeof url === "string" && url.startsWith("data:")) return url.split(",")[1];
  return "";
}
