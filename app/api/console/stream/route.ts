import { loggerFor, subscribeConsole, LogRecord } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  loggerFor("auth").debug("console stream opened");
  const encoder = new TextEncoder();

  const send = (record: Record<string, unknown>) => {
    const payload = `data: ${JSON.stringify(record)}\n\n`;
    return encoder.encode(payload);
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(send({ hello: "console-stream", ts: Date.now() }));
      const unsubscribe = subscribeConsole((r: LogRecord) => {
        try {
          controller.enqueue(send(r as unknown as Record<string, unknown>));
        } catch {}
      });
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat ${new Date().toISOString()}\n\n`));
        } catch {}
      }, 15_000);
      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      });
      controller.enqueue(encoder.encode(`: subscribed ${new Date().toISOString()}\n\n`));
    },
    cancel() {},
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
