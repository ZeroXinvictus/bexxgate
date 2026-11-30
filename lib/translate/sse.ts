export class SSEParser {
  private buffer = "";
  private decoder = new TextDecoder();

  push(chunk: Uint8Array | string): Array<{ event?: string; data: string }> {
    this.buffer += typeof chunk === "string" ? chunk : this.decoder.decode(chunk, { stream: true });
    const out: Array<{ event?: string; data: string }> = [];
    let idx: number;
    while ((idx = this.buffer.indexOf("\n\n")) !== -1 || (idx = this.buffer.indexOf("\r\n\r\n")) !== -1) {
      const raw = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + (this.buffer.startsWith("\n\n", idx) ? 2 : 4));
      const evt = parseBlock(raw);
      if (evt) out.push(evt);
    }
    return out;
  }

  flush(): Array<{ event?: string; data: string }> {
    if (!this.buffer.trim()) return [];
    const evt = parseBlock(this.buffer);
    this.buffer = "";
    return evt ? [evt] : [];
  }
}

function parseBlock(raw: string): { event?: string; data: string } | null {
  let event: string | undefined;
  const dataLines: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join("\n") };
}

export function sseEvent(data: string, event?: string): string {
  return `${event ? `event: ${event}\n` : ""}data: ${data}\n\n`;
}

export function sseDone(): string {
  return "data: [DONE]\n\n";
}
