import http from "http";

const port = Number(process.env.MOCK_PORT || 8801);
const mode = process.env.MOCK_MODE || "ok";
const shape = process.env.MOCK_SHAPE || "openai";
const name = process.env.MOCK_NAME || `mock-${port}`;

function json(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}

function openAiError(res, status, message) {
  json(res, status, {
    error: { message, type: status === 429 ? "rate_limit_error" : "server_error", code: String(status) },
  });
}

function sseHead(res) {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function flattenContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text || part?.content || ""))
      .filter(Boolean)
      .join(" ");
  }
  if (content && typeof content === "object") return content.text || "";
  return "";
}

function lastUserText(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const messagesAlt = Array.isArray(body.contents) ? body.contents : [];
  if (messages.length > 0) {
    const last = [...messages].reverse().find((m) => m.role === "user");
    if (last) return flattenContent(last.content);
  }
  if (messagesAlt.length > 0) {
    const parts = messagesAlt[messagesAlt.length - 1]?.parts || [];
    return parts.map((p) => p.text || "").join(" ");
  }
  return "";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${port}`);
  const path = url.pathname;

  if (req.method === "GET" && (path === "/v1/models" || path === "/v1beta/models")) {
    if (mode === "429") return openAiError(res, 429, `${name} rate limited`);
    if (mode === "500") return openAiError(res, 500, `${name} exploded`);
    if (shape === "anthropic") {
      return json(res, 200, {
        data: [{ id: "mock-claude", type: "model", display_name: "Mock Claude" }],
        has_more: false,
      });
    }
    if (shape === "gemini") {
      return json(res, 200, {
        models: [{ name: "models/mock-gemini", displayName: "Mock Gemini" }],
      });
    }
    return json(res, 200, {
      object: "list",
      data: ["mock-small", "mock-large"].map((id) => ({ id, object: "model", owned_by: name })),
    });
  }

  if (req.method === "POST" && (path === "/v1/chat/completions" || path === "/v1/messages" || path.includes(":generateContent") || path.includes(":streamGenerateContent"))) {
    const body = await readBody(req);
    if (mode === "429") return openAiError(res, 429, `${name} rate limited`);
    if (mode === "500") return openAiError(res, 500, `${name} exploded`);
    if (mode === "timeout") {
      await sleep(30000);
      return json(res, 200, { ok: true });
    }

    const prompt = lastUserText(body);
    const wantsStream = body.stream || path.includes(":streamGenerateContent");
    const answer = `answer from ${name}: ${prompt.slice(0, 60)}`;

    if (shape === "anthropic") {
      if (wantsStream) {
        sseHead(res);
        const send = (event, data) =>
          res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        send("message_start", {
          type: "message_start",
          message: { id: "msg_mock", type: "message", role: "assistant", content: [], model: body.model, usage: { input_tokens: 12, output_tokens: 0 } },
        });
        send("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
        for (const word of answer.split(" ")) {
          send("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: word + " " } });
          await sleep(5);
        }
        send("content_block_stop", { type: "content_block_stop", index: 0 });
        send("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 9 } });
        send("message_stop", { type: "message_stop" });
        return res.end();
      }
      return json(res, 200, {
        id: "msg_mock",
        type: "message",
        role: "assistant",
        model: body.model,
        content: [
          { type: "text", text: answer },
          ...(body.tools ? [{ type: "tool_use", id: "toolu_1", name: body.tools[0]?.name || "lookup", input: { q: "x" } }] : []),
        ],
        stop_reason: body.tools ? "tool_use" : "end_turn",
        usage: { input_tokens: 12, output_tokens: 9 },
      });
    }

    if (shape === "gemini") {
      if (wantsStream) {
        sseHead(res);
        for (const word of answer.split(" ")) {
          res.write(`data: ${JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: word + " " }] }, index: 0 }] })}\n\n`);
          await sleep(5);
        }
        res.write(
          `data: ${JSON.stringify({
            candidates: [{ content: { role: "model", parts: [{ text: "" }] }, finishReason: "STOP", index: 0 }],
            usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 7, totalTokenCount: 18 },
          })}\n\n`
        );
        return res.end();
      }
      return json(res, 200, {
        candidates: [
          {
            content: { role: "model", parts: [{ text: answer }] },
            finishReason: "STOP",
          },
        ],
        usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 7, totalTokenCount: 18 },
      });
    }

    if (wantsStream) {
      sseHead(res);
      res.write(
        `data: ${JSON.stringify({
          id: "chatcmpl-mock",
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model: body.model,
          choices: [{ index: 0, delta: { role: "assistant", content: "" }, finish_reason: null }],
        })}\n\n`
      );
      for (const word of answer.split(" ")) {
        res.write(
          `data: ${JSON.stringify({
            id: "chatcmpl-mock",
            object: "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model: body.model,
            choices: [{ index: 0, delta: { content: word + " " }, finish_reason: null }],
          })}\n\n`
        );
        await sleep(5);
      }
      res.write(
        `data: ${JSON.stringify({
          id: "chatcmpl-mock",
          object: "chat.completion.chunk",
          created: Math.floor(Date.now() / 1000),
          model: body.model,
          choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
        })}\n\n`
      );
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    return json(res, 200, {
      id: "chatcmpl-mock",
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: body.model,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: answer,
            ...(body.tools
              ? {
                  tool_calls: [
                    {
                      id: "call_mock",
                      type: "function",
                      function: { name: body.tools[0]?.function?.name || "lookup", arguments: '{"q":"x"}' },
                    },
                  ],
                }
              : {}),
          },
          finish_reason: body.tools ? "tool_calls" : "stop",
        },
      ],
      usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
    });
  }

  if (req.method === "POST" && (path === "/v1/embeddings" || path.includes(":batchEmbedContents"))) {
    const body = await readBody(req);
    if (mode !== "ok") return openAiError(res, Number(mode) || 500, `${name} failed`);
    const inputs = Array.isArray(body.requests)
      ? body.requests.length
      : body.instances
      ? body.instances.length
      : Array.isArray(body.input)
      ? body.input.length
      : 1;
    if (path.includes(":batchEmbedContents")) {
      return json(res, 200, {
        embeddings: Array.from({ length: inputs }, (_, i) => ({ values: [0.1 * (i + 1), 0.2, 0.3] })),
      });
    }
    return json(res, 200, {
      object: "list",
      data: Array.from({ length: inputs }, (_, i) => ({ object: "embedding", index: i, embedding: [0.1 * (i + 1), 0.2, 0.3] })),
      model: body.model,
      usage: { prompt_tokens: 4, total_tokens: 4 },
    });
  }

  if (req.method === "POST" && (path === "/v1/images/generations" || path === "/v1/images/edits")) {
 await readBody(req);
 if (mode !== "ok") return openAiError(res, Number(mode) || 500, `${name} failed`);
 return json(res, 200, {
 created: Math.floor(Date.now() / 1000),
 data: [{ url: `http://127.0.0.1:${port}/mock-image.png` }],
 });
 }

 if (req.method === "POST" && path === "/v1/audio/speech") {
 await readBody(req);
 if (mode !== "ok") return openAiError(res, Number(mode) || 500, `${name} failed`);
 const payload = Buffer.from("ID3mock-audio-payload");
 res.writeHead(200, {
 "content-type": "audio/mpeg",
 "content-length": payload.length,
 });
 return res.end(payload);
 }

 if (req.method === "POST" && path === "/v1/audio/transcriptions") {
 await readBody(req);
 if (mode !== "ok") return openAiError(res, Number(mode) || 500, `${name} failed`);
 return json(res, 200, { text: `mock transcription from ${name}` });
 }

 json(res, 404, { error: { message: `mock has no route for ${req.method} ${path}` } });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`mock ${name} listening on ${port} shape=${shape} mode=${mode}`);
});
