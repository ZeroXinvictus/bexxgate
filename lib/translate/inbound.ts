import { ChatBody } from "./chat-out";

type Msg = ChatBody["messages"][number];

export interface ResponsesConversion {
  chat: ChatBody;
  instructions?: string;
}

function contentToParts(content: any): any {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: any[] = [];
  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    if (part.type === "input_text" || part.type === "output_text" || part.type === "text") {
      parts.push({ type: "text", text: part.text || "" });
    } else if (part.type === "input_image") {
      const url = part.image_url || part.url;
      if (url) parts.push({ type: "image_url", image_url: { url } });
    }
  }
  return parts.length === 1 && parts[0].type === "text" ? parts[0].text : parts;
}

export function responsesToChat(body: any): ResponsesConversion {
  const messages: Msg[] = [];
  const input = body?.input;
  const instructions = typeof body?.instructions === "string" ? body.instructions : undefined;
  if (instructions) messages.push({ role: "system", content: instructions });

  if (typeof input === "string") {
    messages.push({ role: "user", content: input });
  } else if (Array.isArray(input)) {
    for (const item of input) {
      if (!item || typeof item !== "object") continue;
      if (item.type === "message" || item.role) {
        const role = item.role === "assistant" ? "assistant" : item.role === "system" || item.role === "developer" ? "system" : "user";
        messages.push({ role, content: contentToParts(item.content) });
        continue;
      }
      if (item.type === "function_call_output") {
        messages.push({
          role: "tool",
          tool_call_id: item.call_id || item.id || "",
          content: typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? ""),
        });
        continue;
      }
      if (item.type === "function_call") {
        messages.push({
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: item.call_id || item.id || "call_0",
              type: "function",
              function: { name: item.name || "tool", arguments: item.arguments || "{}" },
            },
          ],
        });
      }
    }
  }
  if (messages.length === 0) messages.push({ role: "user", content: "" });

  const chat: ChatBody = {
    model: typeof body?.model === "string" ? body.model : "",
    messages,
    stream: body?.stream === true,
  };
  if (typeof body?.max_output_tokens === "number") chat.max_tokens = body.max_output_tokens;
  if (typeof body?.temperature === "number") chat.temperature = body.temperature;
  if (typeof body?.top_p === "number") chat.top_p = body.top_p;
  if (Array.isArray(body?.tools)) {
    chat.tools = body.tools
      .filter((tool: any) => tool && tool.type === "function")
      .map((tool: any) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters || { type: "object", properties: {} },
        },
      }));
  }
  return { chat, instructions };
}

function randomId(prefix: string): string {
  return prefix + Math.random().toString(36).slice(2, 12);
}

export function chatToResponse(chatJson: any, model: string, id = randomId("resp_")): Record<string, any> {
  const message = chatJson?.choices?.[0]?.message || {};
  const text = typeof message.content === "string" ? message.content : "";
  const output: any[] = [];
  if (text) {
    output.push({
      type: "message",
      id: randomId("msg_"),
      status: "completed",
      role: "assistant",
      content: [{ type: "output_text", text, annotations: [] }],
    });
  }
  for (const call of message.tool_calls || []) {
    output.push({
      type: "function_call",
      id: randomId("fc_"),
      call_id: call.id || randomId("call_"),
      name: call.function?.name || "tool",
      arguments: call.function?.arguments || "{}",
      status: "completed",
    });
  }
  const usage = chatJson?.usage || {};
  return {
    id,
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    model,
    output,
    output_text: text,
    parallel_tool_calls: true,
    tool_choice: "auto",
    tools: [],
    usage: {
      input_tokens: usage.prompt_tokens || 0,
      output_tokens: usage.completion_tokens || 0,
      total_tokens: usage.total_tokens || (usage.prompt_tokens || 0) + (usage.completion_tokens || 0),
    },
  };
}

export function anthropicToChat(body: any): ChatBody {
  const messages: Msg[] = [];
  const system = body?.system;
  if (typeof system === "string" && system.trim()) {
    messages.push({ role: "system", content: system });
  } else if (Array.isArray(system)) {
    const text = system
      .map((block: any) => (block && block.type === "text" ? block.text : ""))
      .filter(Boolean)
      .join("\n\n");
    if (text) messages.push({ role: "system", content: text });
  }

  for (const item of body?.messages || []) {
    if (!item || typeof item !== "object") continue;
    const role = item.role === "assistant" ? "assistant" : "user";
    const content = item.content;
    if (typeof content === "string") {
      messages.push({ role, content });
      continue;
    }
    if (!Array.isArray(content)) continue;
    const parts: any[] = [];
    const toolCalls: any[] = [];
    const toolResults: Msg[] = [];
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text") parts.push({ type: "text", text: block.text || "" });
      else if (block.type === "image" && block.source) {
        if (block.source.type === "base64") {
          parts.push({
            type: "image_url",
            image_url: { url: `data:${block.source.media_type || "image/png"};base64,${block.source.data || ""}` },
          });
        } else if (block.source.type === "url" && block.source.url) {
          parts.push({ type: "image_url", image_url: { url: block.source.url } });
        }
      } else if (block.type === "tool_use") {
        toolCalls.push({
          id: block.id || randomId("toolu_"),
          type: "function",
          function: { name: block.name || "tool", arguments: JSON.stringify(block.input || {}) },
        });
      } else if (block.type === "tool_result") {
        toolResults.push({
          role: "tool",
          tool_call_id: block.tool_use_id || "",
          content:
            typeof block.content === "string"
              ? block.content
              : Array.isArray(block.content)
                ? block.content.map((c: any) => (c?.type === "text" ? c.text : "")).join("\n")
                : JSON.stringify(block.content ?? ""),
        });
      }
    }
    if (toolResults.length > 0) {
      messages.push(...toolResults);
      if (parts.length > 0) messages.push({ role, content: parts });
      continue;
    }
    const msg: any = { role, content: parts.length === 0 ? "" : parts.length === 1 && parts[0].type === "text" ? parts[0].text : parts };
    if (toolCalls.length > 0) msg.tool_calls = toolCalls;
    messages.push(msg);
  }
  if (messages.length === 0) messages.push({ role: "user", content: "" });

  const chat: ChatBody = {
    model: typeof body?.model === "string" ? body.model : "",
    messages,
    stream: body?.stream === true,
  };
  if (typeof body?.max_tokens === "number") chat.max_tokens = body.max_tokens;
  if (typeof body?.temperature === "number") chat.temperature = body.temperature;
  if (typeof body?.top_p === "number") chat.top_p = body.top_p;
  if (Array.isArray(body?.stop_sequences) && body.stop_sequences.length) chat.stop = body.stop_sequences;
  if (Array.isArray(body?.tools) && body.tools.length) {
    chat.tools = body.tools
      .filter((tool: any) => tool && tool.name)
      .map((tool: any) => ({
        type: "function",
        function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
      }));
  }
  if (body?.tool_choice) {
    if (body.tool_choice.type === "tool" && body.tool_choice.name) {
      chat.tool_choice = { type: "function", function: { name: body.tool_choice.name } };
    } else if (body.tool_choice.type === "any") {
      chat.tool_choice = "required";
    }
  }
  return chat;
}

export function chatToAnthropic(chatJson: any, model: string): Record<string, any> {
  const message = chatJson?.choices?.[0]?.message || {};
  const content: any[] = [];
  if (typeof message.content === "string" && message.content) {
    content.push({ type: "text", text: message.content });
  } else if (Array.isArray(message.content)) {
    for (const part of message.content) {
      if (part?.type === "text" && part.text) content.push({ type: "text", text: part.text });
    }
  }
  for (const call of message.tool_calls || []) {
    let input: any = {};
    try {
      input = JSON.parse(call.function?.arguments || "{}");
    } catch {
      input = { raw: call.function?.arguments };
    }
    content.push({ type: "tool_use", id: call.id || randomId("toolu_"), name: call.function?.name || "tool", input });
  }
  if (content.length === 0) content.push({ type: "text", text: "" });
  const finish = chatJson?.choices?.[0]?.finish_reason;
  const stopReason =
    finish === "length" ? "max_tokens" : finish === "tool_calls" ? "tool_use" : finish === "content_filter" ? "end_turn" : "end_turn";
  const usage = chatJson?.usage || {};
  return {
    id: randomId("msg_"),
    type: "message",
    role: "assistant",
    model,
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: usage.prompt_tokens || 0, output_tokens: usage.completion_tokens || 0 },
  };
}

export function countTokensApprox(messages: any[]): number {
  let chars = 0;
  for (const message of messages || []) {
    const content = message?.content;
    if (typeof content === "string") chars += content.length;
    else if (Array.isArray(content)) {
      for (const part of content) {
        if (typeof part?.text === "string") chars += part.text.length;
        else if (part?.type === "image_url") chars += 850;
      }
    }
    if (Array.isArray(message?.tool_calls)) {
      for (const call of message.tool_calls) chars += (call?.function?.arguments || "").length + 20;
    }
  }
  return Math.max(1, Math.ceil(chars / 4));
}
