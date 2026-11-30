import { BexxState, PromptBinding } from "../types";
import { ChatBody } from "../translate/chat-out";

export interface PromptTarget {
  model?: string;
  apiKeyId?: string;
}

export interface ResolvedBinding {
  binding: PromptBinding;
  content: string;
}

function currentContent(state: BexxState, promptId: string): string | null {
  const prompt = state.prompts.find((p) => p.id === promptId);
  if (!prompt || !prompt.enabled) return null;
  const version =
    state.promptVersions.find((v) => v.promptId === promptId && v.version === prompt.currentVersion) ||
    [...state.promptVersions].filter((v) => v.promptId === promptId).sort((a, b) => b.version - a.version)[0];
  return version ? version.content : null;
}

export function bindingMatches(binding: PromptBinding, target: PromptTarget): boolean {
  if (!binding.enabled) return false;
  const targetId = binding.targetId || "";
  if (binding.scope === "global") return targetId === "" || targetId === "*" || targetId === "global";
  if (binding.scope === "key") return !!target.apiKeyId && targetId === target.apiKeyId;
  if (binding.scope === "combo" || binding.scope === "model") {
    return !!target.model && targetId === target.model;
  }
  return false;
}

export function resolveBindings(state: BexxState, target: PromptTarget): ResolvedBinding[] {
  const out: ResolvedBinding[] = [];
  const seen = new Set<string>();
  const bindings = [...state.promptBindings]
    .filter((b) => bindingMatches(b, target))
    .sort((a, b) => a.priority - b.priority);
  for (const binding of bindings) {
    const key = `${binding.promptId}:${binding.mode}`;
    if (seen.has(key)) continue;
    const content = currentContent(state, binding.promptId);
    if (content === null) continue;
    seen.add(key);
    out.push({ binding, content });
  }
  return out;
}

function systemText(message: any): string {
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part: any) => (part && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export function applyPromptBindings(state: BexxState, body: ChatBody, target: PromptTarget): ChatBody {
  const bindings = resolveBindings(state, target);
  if (bindings.length === 0) return body;

  const messages = [...(body.messages || [])];
  const isSystem = (m: any) => m && (m.role === "system" || m.role === "developer");
  const systemIndexes = messages.map((m, i) => (isSystem(m) ? i : -1)).filter((i) => i >= 0);
  let hasSystem = systemIndexes.length > 0;

  for (const { binding, content } of bindings) {
    if (binding.mode === "replace") {
      for (let i = messages.length - 1; i >= 0; i--) {
        if (isSystem(messages[i])) messages.splice(i, 1);
      }
      messages.unshift({ role: "system", content });
      hasSystem = true;
      continue;
    }
    if (binding.mode === "if-missing") {
      if (hasSystem) continue;
      messages.unshift({ role: "system", content });
      hasSystem = true;
      continue;
    }
    if (binding.mode === "prepend") {
      messages.unshift({ role: "system", content });
      hasSystem = true;
      continue;
    }
    if (binding.mode === "append") {
      const existing = messages
        .map((m, i) => ({ m, i }))
        .filter((entry) => isSystem(entry.m));
      if (existing.length === 0) {
        messages.unshift({ role: "system", content });
      } else {
        const last = existing[existing.length - 1];
        messages[last.i] = {
          ...last.m,
          content: [systemText(last.m), content].filter(Boolean).join("\n\n"),
        };
      }
      hasSystem = true;
    }
  }
  return { ...body, messages };
}

export function composeSystemPrompt(state: BexxState, target: PromptTarget): string {
  const resolved = resolveBindings(state, target);
  return resolved
    .map((entry) => entry.content)
    .filter(Boolean)
    .join("\n\n");
}
