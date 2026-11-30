const BASE = process.env.BASE_URL || "http://127.0.0.1:3100";
const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "testpass";

const results = [];
let cookie = "";

function check(name, ok, detail) {
  results.push({ name, ok, detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`[${mark}] ${name}${detail ? ` :: ${detail}` : ""}`);
}

async function req(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.json !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (options.auth) headers["authorization"] = `Bearer ${options.auth}`;
  if (options.cookie && cookie) headers["cookie"] = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method: options.method || (options.json !== undefined ? "POST" : "GET"),
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
  });
  return res;
}

async function admin(method, path, json) {
  const res = await req(path, { method, json, cookie: true, headers: { origin: BASE } });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, body: parsed };
}

async function main() {
  const health = await req("/api/health");
  const healthJson = await health.json();
  check("/api/health returns JSON ok", health.status === 200 && healthJson.status === "ok", `status=${health.status}`);

  const unknownApi = await req("/api/does-not-exist");
  const unknownApiType = unknownApi.headers.get("content-type") || "";
  const unknownApiBody = await unknownApi.json().catch(() => null);
  check(
    "unknown /api path is JSON 404",
    unknownApi.status === 404 && unknownApiType.includes("application/json") && unknownApiBody?.error?.code === "route_not_found",
    `${unknownApi.status} ${unknownApiType}`
  );

  const unknownV1 = await req("/v1/nope", { method: "POST", json: {} });
  const unknownV1Body = await unknownV1.json().catch(() => null);
  check("unknown /v1 path is JSON 404", unknownV1.status === 404 && unknownV1Body?.error?.code === "route_not_found", `status=${unknownV1.status}`);

  const wrongMethod = await req("/v1/chat/completions");
  const wrongMethodBody = await wrongMethod.json().catch(() => null);
  check("GET on chat completions is JSON 405", wrongMethod.status === 405 && wrongMethodBody?.error?.code === "method_not_allowed", `status=${wrongMethod.status}`);

  const noAuth = await req("/v1/chat/completions", { json: { model: "bexx/test-ok", messages: [{ role: "user", content: "hi" }] } });
  const noAuthBody = await noAuth.json().catch(() => null);
  check("missing key returns JSON 401", noAuth.status === 401 && noAuthBody?.error?.code === "invalid_api_key", `status=${noAuth.status}`);

  const badBody = await req("/v1/chat/completions", { json: { model: "bexx/test-ok" } });
  const badBodyJson = await badBody.json().catch(() => null);
  check("missing messages returns JSON 400", badBody.status === 400 && badBodyJson?.error?.code === "missing_messages", `status=${badBody.status}`);

  const login = await req("/api/admin/login", { json: { username: ADMIN_USER, password: ADMIN_PASSWORD } });
 const setCookies = typeof login.headers.getSetCookie === "function"
 ? login.headers.getSetCookie()
 : [login.headers.get("set-cookie") || ""];
 const sessionCookie = setCookies.find((value) => value.startsWith("bexx_session=")) || setCookies[0] || "";
 cookie = sessionCookie.split(";")[0];
 check("admin login sets a session cookie", login.status === 200 && cookie.startsWith("bexx_session="), `status=${login.status}`);

  const badLogin = await req("/api/admin/login", { json: { username: ADMIN_USER, password: "wrong" } });
  check("wrong password returns JSON 401", badLogin.status === 401, `status=${badLogin.status}`);

  const noSession = await fetch(`${BASE}/api/admin/providers`);
  check("admin API without cookie returns JSON 401", noSession.status === 401 && (noSession.headers.get("content-type") || "").includes("application/json"), `status=${noSession.status}`);

  const providers = [
    { name: "primary-openai", type: "openai", baseUrl: "http://127.0.0.1:8801", apiKey: "sk-mock", modelIds: ["mock-small", "mock-large"] },
    { name: "limited-openai", type: "openai", baseUrl: "http://127.0.0.1:8802", apiKey: "sk-mock", modelIds: ["mock-small"] },
    { name: "broken-openai", type: "openai", baseUrl: "http://127.0.0.1:8803", apiKey: "sk-mock", modelIds: ["mock-small"] },
    { name: "anthropic-mock", type: "anthropic", baseUrl: "http://127.0.0.1:8804", apiKey: "sk-mock", modelIds: ["mock-claude"] },
    { name: "gemini-mock", type: "gemini", baseUrl: "http://127.0.0.1:8805", apiKey: "sk-mock", modelIds: ["mock-gemini"] },
  ];
  const ids = {};
  for (const p of providers) {
    const res = await admin("POST", "/api/admin/providers", p);
    if (res.status === 200) ids[p.name] = res.body.data.id;
    check(`create provider ${p.name}`, res.status === 200 && Boolean(res.body.data?.id), `status=${res.status} ${res.body?.error?.message || ""}`);
  }

  const list = await admin("GET", "/api/admin/providers");
  const leaked = JSON.stringify(list.body).includes("sk-mock");
  check("provider list never returns the plaintext key", list.status === 200 && !leaked, `leaked=${leaked}`);

  const testRes = await admin("POST", `/api/admin/providers/${ids["primary-openai"]}/test`);
  check("provider connection test succeeds", testRes.status === 200 && testRes.body?.result?.ok === true, `status=${testRes.status}`);

  const combos = [
    { virtualModel: "bexx/test-ok", providers: [{ providerId: ids["primary-openai"], modelIds: ["mock-small"], weight: 0 }], strategy: "priority" },
    {
      virtualModel: "bexx/fallback429",
      providers: [
        { providerId: ids["limited-openai"], modelIds: ["mock-small"], weight: 0 },
        { providerId: ids["primary-openai"], modelIds: ["mock-small"], weight: 0 },
      ],
      strategy: "priority",
    },
    {
      virtualModel: "bexx/fallback500",
      providers: [
        { providerId: ids["broken-openai"], modelIds: ["mock-small"], weight: 0 },
        { providerId: ids["primary-openai"], modelIds: ["mock-small"], weight: 0 },
      ],
      strategy: "priority",
    },
    { virtualModel: "bexx/all-fail", providers: [{ providerId: ids["limited-openai"], modelIds: ["mock-small"], weight: 0 }], strategy: "priority" },
    { virtualModel: "bexx/claude", providers: [{ providerId: ids["anthropic-mock"], modelIds: ["mock-claude"], weight: 0 }], strategy: "priority" },
    { virtualModel: "bexx/gemini", providers: [{ providerId: ids["gemini-mock"], modelIds: ["mock-gemini"], weight: 0 }], strategy: "priority" },
  ];
  for (const c of combos) {
    const res = await admin("POST", "/api/admin/combos", c);
    check(`create combo ${c.virtualModel}`, res.status === 200, `status=${res.status} ${res.body?.error?.message || ""}`);
  }

  const keyRes = await admin("POST", "/api/admin/keys", { name: "verify-key", allowedModels: [] });
  const apiKey = keyRes.body?.secret;
  check("create client key returns the secret once", keyRes.status === 200 && typeof apiKey === "string" && apiKey.startsWith("bexx_"), `status=${keyRes.status}`);

  const models = await req("/v1/models", { auth: apiKey });
  const modelsBody = await models.json();
  const modelIds = (modelsBody.data || []).map((m) => m.id);
  check("/v1/models lists combos", models.status === 200 && modelIds.includes("bexx/test-ok"), `count=${modelIds.length}`);

  const chat = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/test-ok", messages: [{ role: "user", content: "ping" }] },
  });
  const chatBody = await chat.json();
  check(
    "non-stream chat returns an OpenAI completion",
    chat.status === 200 && chatBody.object === "chat.completion" && String(chatBody.choices?.[0]?.message?.content).includes("answer from primary-openai"),
    `status=${chat.status}`
  );
  check("response exposes the provider header", (chat.headers.get("x-bexxgate-provider") || "") === "primary-openai", chat.headers.get("x-bexxgate-provider") || "missing");

  const sse = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/test-ok", stream: true, messages: [{ role: "user", content: "stream please" }] },
  });
  const sseText = await sse.text();
  const chunkCount = (sseText.match(/data: \{/g) || []).length;
  const contentJoined = sseText
    .split("\n")
    .filter((l) => l.startsWith("data: {"))
    .map((l) => {
      try {
        return JSON.parse(l.slice(6)).choices?.[0]?.delta?.content || "";
      } catch {
        return "";
      }
    })
    .join("");
  check(
    "streaming chat returns SSE chunks and [DONE]",
    (sse.headers.get("content-type") || "").includes("text/event-stream") && sseText.includes("[DONE]") && chunkCount > 2 && contentJoined.includes("answer from"),
    `chunks=${chunkCount}`
  );

  const fb429 = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/fallback429", messages: [{ role: "user", content: "fallback" }] },
  });
  const fb429Body = await fb429.json();
  check(
    "429 on lane 1 falls back to lane 2",
    fb429.status === 200 && (fb429.headers.get("x-bexxgate-provider") || "") === "primary-openai",
    `status=${fb429.status} provider=${fb429.headers.get("x-bexxgate-provider")}`
  );

  const fb500 = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/fallback500", messages: [{ role: "user", content: "fallback" }] },
  });
  check(
    "500 on lane 1 falls back to lane 2",
    fb500.status === 200 && (fb500.headers.get("x-bexxgate-provider") || "") === "primary-openai",
    `status=${fb500.status} provider=${fb500.headers.get("x-bexxgate-provider")}`
  );

  const allFail = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/all-fail", messages: [{ role: "user", content: "fail" }] },
  });
  const allFailBody = await allFail.json();
  check(
    "exhausted lanes return a JSON provider error",
    (allFail.status === 502 || allFail.status === 503) &&
      ["all_providers_failed", "no_candidates"].includes(allFailBody?.error?.code),
    `status=${allFail.status} code=${allFailBody?.error?.code}`
  );

  const claude = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/claude", messages: [{ role: "system", content: "be brief" }, { role: "user", content: "hello claude" }] },
  });
  const claudeBody = await claude.json();
  check(
    "Anthropic adapter returns an OpenAI-shaped message",
    claude.status === 200 && String(claudeBody.choices?.[0]?.message?.content).includes("answer from anthropic-mock"),
    `status=${claude.status}`
  );

  const claudeStream = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/claude", stream: true, messages: [{ role: "user", content: "hello stream" }] },
  });
  const claudeSse = await claudeStream.text();
  check(
    "Anthropic stream is remapped to OpenAI chunks",
    (claudeStream.headers.get("content-type") || "").includes("text/event-stream") && claudeSse.includes("chat.completion.chunk") && claudeSse.includes("[DONE]"),
    `bytes=${claudeSse.length}`
  );

  const gemini = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/gemini", messages: [{ role: "user", content: "hello gemini" }] },
  });
  const geminiBody = await gemini.json();
  check(
    "Gemini adapter returns an OpenAI-shaped message",
    gemini.status === 200 && String(geminiBody.choices?.[0]?.message?.content).includes("answer from gemini-mock"),
    `status=${gemini.status}`
  );

  const geminiStream = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "bexx/gemini", stream: true, messages: [{ role: "user", content: "hello gemini stream" }] },
  });
  const geminiSse = await geminiStream.text();
  check(
    "Gemini stream is remapped to OpenAI chunks",
    (geminiStream.headers.get("content-type") || "").includes("text/event-stream") && geminiSse.includes("chat.completion.chunk") && geminiSse.includes("[DONE]"),
    `bytes=${geminiSse.length}`
  );

  const tools = await req("/v1/chat/completions", {
    auth: apiKey,
    json: {
      model: "bexx/test-ok",
      messages: [{ role: "user", content: "use a tool" }],
      tools: [{ type: "function", function: { name: "lookup", description: "look something up", parameters: { type: "object", properties: { q: { type: "string" } } } } }],
    },
  });
  const toolsBody = await tools.json();
  check(
    "tool calls survive translation",
    tools.status === 200 && (toolsBody.choices?.[0]?.message?.tool_calls || []).length === 1,
    `status=${tools.status}`
  );

  const emb = await req("/v1/embeddings", { auth: apiKey, json: { model: "mock-small", input: ["one", "two"] } });
  const embBody = await emb.json();
  check("embeddings passthrough works", emb.status === 200 && embBody.data?.length === 2, `status=${emb.status}`);

  const embGem = await req("/v1/embeddings", { auth: apiKey, json: { model: "mock-gemini", input: "one" } });
  const embGemBody = await embGem.json();
  check("Gemini embeddings are normalized", embGem.status === 200 && Array.isArray(embGemBody.data?.[0]?.embedding), `status=${embGem.status}`);

  const limitedKey = await admin("POST", "/api/admin/keys", { name: "allowlist-key", allowedModels: ["bexx/test-ok"] });
  const limitedSecret = limitedKey.body?.secret;
  const denied = await req("/v1/chat/completions", {
    auth: limitedSecret,
    json: { model: "bexx/claude", messages: [{ role: "user", content: "nope" }] },
  });
  const deniedBody = await denied.json();
  check("allowlist rejects other models with JSON 403", denied.status === 403 && deniedBody?.error?.code === "model_not_allowed", `status=${denied.status}`);

  const rpmKey = await admin("POST", "/api/admin/keys", { name: "rpm-key", rpm: 2 });
  const rpmSecret = rpmKey.body?.secret;
  const r1 = await req("/v1/chat/completions", { auth: rpmSecret, json: { model: "bexx/test-ok", messages: [{ role: "user", content: "1" }] } });
  const r2 = await req("/v1/chat/completions", { auth: rpmSecret, json: { model: "bexx/test-ok", messages: [{ role: "user", content: "2" }] } });
  const r3 = await req("/v1/chat/completions", { auth: rpmSecret, json: { model: "bexx/test-ok", messages: [{ role: "user", content: "3" }] } });
  const r3Body = await r3.json();
  check(
    "per-minute limit blocks the third call",
    r1.status === 200 && r2.status === 200 && r3.status === 429 && r3Body?.error?.code === "rate_limit_exceeded",
    `statuses=${r1.status},${r2.status},${r3.status}`
  );

  const revoke = await admin("PATCH", `/api/admin/keys/${limitedKey.body.data.id}`, { revoked: true });
  const afterRevoke = await req("/v1/chat/completions", { auth: limitedSecret, json: { model: "bexx/test-ok", messages: [{ role: "user", content: "x" }] } });
  check("revoked key is rejected", revoke.status === 200 && afterRevoke.status === 401, `status=${afterRevoke.status}`);

  const logs = await admin("GET", "/api/admin/logs?limit=100");
  const fallbackLogs = (logs.body.data || []).filter((l) => l.fallbacks > 0);
  check(
    "log records skipped lanes",
    logs.status === 200 && fallbackLogs.length >= 2,
    `rows=${logs.body.total} fallbackRows=${fallbackLogs.length}`
  );

  const stats = await admin("GET", "/api/admin/stats?hours=1");
  check(
    "stats aggregate the window",
    stats.status === 200 && stats.body.data.totalRequests > 0 && Array.isArray(stats.body.data.buckets),
    `requests=${stats.body?.data?.totalRequests}`
  );

  const settings = await admin("PATCH", "/api/admin/settings", { logRetentionHours: 48 });
  check("settings update is persisted", settings.status === 200 && settings.body.data.logRetentionHours === 48, `status=${settings.status}`);

  const playground = await req("/api/admin/playground", {
    cookie: true,
 headers: { origin: BASE },
    json: { model: "bexx/test-ok", stream: false, messages: [{ role: "user", content: "playground" }] },
  });
  const playgroundBody = await playground.json();
  check("playground runs a real request", playground.status === 200 && Boolean(playgroundBody.choices), `status=${playground.status}`);

  const missingModel = await req("/v1/chat/completions", {
    auth: apiKey,
    json: { model: "no/such-model", messages: [{ role: "user", content: "x" }] },
  });
  const missingModelBody = await missingModel.json();
  check(
    "unknown model returns JSON 404",
    missingModel.status === 404 && missingModelBody?.error?.code === "model_not_found",
    `status=${missingModel.status}`
  );

 
 const csrfMissing = await req("/api/admin/providers", {
 method: "POST",
 cookie: true,
 json: { name: "csrf-probe", type: "openai", baseUrl: "http://127.0.0.1:8801", apiKey: "sk-mock", modelIds: [] },
 });
 check("admin write without Origin or CSRF token is rejected", csrfMissing.status === 403, `status=${csrfMissing.status}`);

 const poolRes = await admin("POST", "/api/admin/proxies/pools", { name: "verify-pool", strategy: "round-robin" });
 const poolId = poolRes.body?.data?.id;
 check("create proxy pool", poolRes.status === 200 && Boolean(poolId), `status=${poolRes.status}`);
 const proxyRes = await admin("POST", "/api/admin/proxies", {
 poolId,
 label: "verify-dead",
 protocol: "http",
 host: "127.0.0.1",
 port: 9,
 });
 const proxyId = proxyRes.body?.data?.id;
 check("create proxy entry", proxyRes.status === 200 && Boolean(proxyId), `status=${proxyRes.status}`);
 const proxyTest = await admin("POST", `/api/admin/proxies/${proxyId}/test`, {});
 check(
 "proxy test returns a failure result without throwing",
 proxyTest.status === 200 && proxyTest.body?.result?.ok === false,
 `status=${proxyTest.status}`
 );
 const proxyList = await admin("GET", "/api/admin/proxies");
 check(
 "proxy list reports pool totals",
 proxyList.status === 200 && proxyList.body?.data?.pools?.some((p) => p.id === poolId && p.total === 1),
 `status=${proxyList.status}`
 );
 const assign = await admin("PUT", "/api/admin/proxies/assignments", {
 scope: "key",
 targetId: keyRes.body?.data?.id,
 mode: "pool",
 poolId,
 });
 check("assign a key to a proxy pool", assign.status === 200, `status=${assign.status}`);
 const unassign = await admin(
 "DELETE",
 `/api/admin/proxies/assignments?scope=key&targetId=${encodeURIComponent(keyRes.body?.data?.id || "")}`
 );
 check("proxy assignment can be cleared", unassign.status === 200, `status=${unassign.status}`);

 const promptRes = await admin("POST", "/api/admin/prompts", {
 name: "verify-prompt",
 description: "Verification prompt",
 tags: ["verify"],
 content: "Always answer with OK version one.",
 });
 const promptId = promptRes.body?.data?.id;
 check("create system prompt", promptRes.status === 200 && promptRes.body?.data?.currentVersion === 1, `status=${promptRes.status}`);
 const promptV2 = await admin("POST", `/api/admin/prompts/${promptId}/versions`, {
 content: "Always answer with OK version two.",
 note: "second",
 });
 check("prompt version is appended", promptV2.status === 200 && promptV2.body?.data?.version === 2, `status=${promptV2.status}`);
 const bindingRes = await admin("POST", "/api/admin/prompts/bindings", {
 promptId,
 scope: "global",
 targetId: "",
 mode: "append",
 priority: 20,
 });
 const bindingId = bindingRes.body?.data?.id;
 check("bind a prompt globally", bindingRes.status === 200 && Boolean(bindingId), `status=${bindingRes.status}`);
 const promptList = await admin("GET", "/api/admin/prompts");
 check(
 "prompt list includes content and bindings",
 promptList.status === 200 && promptList.body?.data?.[0]?.currentContent?.includes("version two") && (promptList.body?.bindings || []).length === 1,
 `status=${promptList.status}`
 );
 const promptRestore = await admin("PATCH", `/api/admin/prompts/${promptId}/versions`, { version: 1 });
 check("prompt current version can be changed", promptRestore.status === 200 && promptRestore.body?.currentVersion === 1, `status=${promptRestore.status}`);

 const mediaIds = {};
 for (const [category, model] of [["image", "verify-image"], ["tts", "verify-tts"], ["stt", "verify-stt"]]) {
 const res = await admin("POST", "/api/admin/media", {
 name: `verify-${category}`,
 category,
 type: "openai",
 baseUrl: "http://127.0.0.1:8801",
 apiKey: "sk-mock",
 models: [model],
 });
 mediaIds[category] = res.body?.data?.id;
 check(`create ${category} media provider`, res.status === 200 && Boolean(mediaIds[category]), `status=${res.status}`);
 }
 const mediaTest = await admin("POST", `/api/admin/media/${mediaIds.image}/test`, {});
 check("media provider connection test succeeds", mediaTest.status === 200 && mediaTest.body?.result?.ok === true, `status=${mediaTest.status}`);

 const image = await req("/v1/images/generations", {
 auth: apiKey,
 json: { model: "verify-image", prompt: "a blue gate" },
 });
 const imageBody = await image.json();
 check(
 "image generation returns an OpenAI payload",
 image.status === 200 && Array.isArray(imageBody.data) && imageBody.data.length === 1,
 `status=${image.status}`
 );
 const speech = await req("/v1/audio/speech", {
 auth: apiKey,
 json: { model: "verify-tts", input: "hello", voice: "alloy" },
 });
 const speechBytes = (await speech.arrayBuffer()).byteLength;
 check(
 "speech returns binary audio",
 speech.status === 200 && (speech.headers.get("content-type") || "").startsWith("audio/") && speechBytes > 4,
 `status=${speech.status} bytes=${speechBytes}`
 );
 const sttForm = new FormData();
 sttForm.set("model", "verify-stt");
 sttForm.append("file", new Blob([Buffer.from("fake audio bytes")], { type: "audio/wav" }), "sample.wav");
 const stt = await fetch(`${BASE}/v1/audio/transcriptions`, {
 method: "POST",
 headers: { authorization: `Bearer ${apiKey}` },
 body: sttForm,
 });
 const sttBody = await stt.json().catch(() => null);
 check(
 "transcription works through multipart",
 stt.status === 200 && typeof sttBody?.text === "string" && sttBody.text.includes("mock transcription"),
 `status=${stt.status}`
 );
 const editForm = new FormData();
 editForm.set("model", "verify-image");
 editForm.set("prompt", "add a handle");
 editForm.append("image[]", new Blob([Buffer.from("fake png bytes")], { type: "image/png" }), "input.png");
 const edit = await fetch(`${BASE}/v1/images/edits`, {
 method: "POST",
 headers: { authorization: `Bearer ${apiKey}` },
 body: editForm,
 });
 const editBody = await edit.json().catch(() => null);
 check(
 "image edit accepts a multipart image",
 edit.status === 200 && Array.isArray(editBody?.data),
 `status=${edit.status}`
 );

 const messagesRes = await req("/v1/messages", {
 auth: apiKey,
 json: { model: "bexx/claude", max_tokens: 32, messages: [{ role: "user", content: "hello messages" }] },
 });
 const messagesBody = await messagesRes.json();
 check(
 "Anthropic Messages endpoint returns its own shape",
 messagesRes.status === 200 && messagesBody.type === "message" && messagesBody.content?.[0]?.type === "text",
 `status=${messagesRes.status}`
 );
 const tokenCount = await req("/v1/messages/count_tokens", {
 auth: apiKey,
 json: { model: "bexx/claude", messages: [{ role: "user", content: "hello" }] },
 });
 const tokenBody = await tokenCount.json();
 check(
 "count_tokens returns input_tokens",
 tokenCount.status === 200 && Number.isInteger(tokenBody.input_tokens),
 `status=${tokenCount.status}`
 );
 const responsesRes = await req("/v1/responses", {
 auth: apiKey,
 json: { model: "bexx/test-ok", input: "hello responses", max_output_tokens: 32 },
 });
 const responsesBody = await responsesRes.json();
 check(
 "Responses endpoint returns output_text",
 responsesRes.status === 200 && responsesBody.object === "response" && typeof responsesBody.output_text === "string",
 `status=${responsesRes.status}`
 );

 const toolsList = await admin("GET", "/api/admin/tools");
 check(
 "CLI catalog exposes built-in tools",
 toolsList.status === 200 && (toolsList.body?.catalog || []).some((tool) => tool.id === "claude-code"),
 `status=${toolsList.status}`
 );
 const customTool = await admin("POST", "/api/admin/tools", {
 name: "verify-tool",
 description: "A verification client",
 docsUrl: "https://example.com",
 apiShape: "OpenAI Chat",
 configPath: "~/.verify/config",
 configFormat: "env",
 snippet: "export OPENAI_BASE_URL={{BASE_URL}}",
 });
 const customToolId = customTool.body?.data?.id;
 check("create custom CLI tool", customTool.status === 200 && Boolean(customToolId), `status=${customTool.status}`);
 const customDelete = await admin("DELETE", `/api/admin/tools/${customToolId}`);
 check("delete custom CLI tool", customDelete.status === 200, `status=${customDelete.status}`);

 const compare = await admin("POST", "/api/admin/playground/compare", {
 models: ["bexx/test-ok", "bexx/claude"],
 prompt: "compare these",
 });
 check(
 "playground compare runs every model",
 compare.status === 200 && compare.body?.data?.length === 2 && compare.body.data.every((row) => row.ok),
 `status=${compare.status}`
 );
 const testerRun = await admin("POST", "/api/admin/tester", {
 kind: "capabilities",
 models: ["bexx/test-ok"],
 });
 check(
 "model tester records a run",
 testerRun.status === 200 && testerRun.body?.data?.summary?.total === 1 && testerRun.body.data.summary.ok === 1,
 `status=${testerRun.status}`
 );
 const testerHistory = await admin("GET", "/api/admin/tester");
 check(
 "tester history returns the stored run",
 testerHistory.status === 200 && (testerHistory.body?.data || []).some((run) => run.id === testerRun.body?.data?.id),
 `status=${testerHistory.status}`
 );

 const appearance = await admin("PATCH", "/api/admin/settings", {
 instanceName: "Verify Gate",
 timezone: "Asia/Jakarta",
 idleTimeoutMinutes: 45,
 uiDensity: "compact",
 reduceMotion: true,
 showNavDescriptions: false,
 });
 check(
 "appearance settings persist",
 appearance.status === 200 &&
 appearance.body?.data?.instanceName === "Verify Gate" &&
 appearance.body?.data?.uiDensity === "compact" &&
 appearance.body?.data?.reduceMotion === true,
 `status=${appearance.status}`
 );
 const badTimezone = await admin("PATCH", "/api/admin/settings", { timezone: "Not/AZone" });
 check("invalid timezone is rejected", badTimezone.status === 400 && badTimezone.body?.error?.code === "invalid_timezone", `status=${badTimezone.status}`);

 const backupCreate = await admin("POST", "/api/admin/backup", { label: "verify-backup" });
 const backupId = backupCreate.body?.data?.id;
 check("create backup snapshot", backupCreate.status === 200 && Boolean(backupId), `status=${backupCreate.status}`);
 const backupDownload = await req(`/api/admin/backup/${backupId}/download`, { cookie: true });
 const backupPayload = await backupDownload.json().catch(() => null);
 check(
 "backup download contains a snapshot",
 backupDownload.status === 200 && backupPayload?.format === "bexxgate-backup" && Boolean(backupPayload.snapshot),
 `status=${backupDownload.status}`
 );
 const restoreRefused = await admin("POST", `/api/admin/backup/${backupId}/restore`, {});
 check(
 "restore requires explicit confirmation",
 restoreRefused.status === 400 && restoreRefused.body?.error?.code === "confirmation_required",
 `status=${restoreRefused.status}`
 );
 const restoreOk = await admin("POST", `/api/admin/backup/${backupId}/restore`, { confirm: true });
 check("plain backup restores", restoreOk.status === 200 && restoreOk.body?.ok === true, `status=${restoreOk.status}`);
 const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    for (const f of failed) console.log(`FAILED: ${f.name} :: ${f.detail || ""}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("verify crashed:", err);
  process.exit(1);
});
