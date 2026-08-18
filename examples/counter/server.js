/**
 * Minimal Events Query server — zero dependencies.
 *
 * Demonstrates:
 *   HEAD  /counter  → discovery (Accept-Query)
 *   GET   /counter  → current state
 *   POST  /counter  → update state, notify subscribers
 *   QUERY /counter  → stream representation + notifications
 */
import { createServer } from "node:http";

const PORT = 3456;
const BOUNDARY = "eq-boundary";
const ACCEPT_QUERY = "application/events+json";

// --- In-memory state ---
let counter = { value: 0, updatedAt: new Date().toISOString() };

// --- Subscriber registry (path → Set of push functions) ---
const subscribers = new Map();

function notify(path, event) {
  const subs = subscribers.get(path);
  if (!subs) return;
  for (const push of subs) push(event);
}

function subscribe(path, push) {
  if (!subscribers.has(path)) subscribers.set(path, new Set());
  subscribers.get(path).add(push);
  return () => subscribers.get(path)?.delete(push);
}

// --- Multipart helpers ---
function multipartPart(contentType, body) {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  return [
    `--${BOUNDARY}`,
    `Content-Type: ${contentType}`,
    `Content-Length: ${Buffer.byteLength(data)}`,
    "",
    data,
  ].join("\r\n");
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function parseEventsHeader(header) {
  // Minimal parser for "Events: duration=60"
  const match = /duration=(\d+)/.exec(header ?? "");
  return match ? Number(match[1]) : 30;
}

// --- QUERY handler: the heart of Events Query ---
async function handleQuery(req, res, path) {
  let body;
  try {
    body = await parseJsonBody(req);
  } catch {
    res.writeHead(400);
    res.end("Invalid JSON body");
    return;
  }

  const duration = parseEventsHeader(req.headers.events);
  const wantsState = "state" in body;
  const wantsEvents = "events" in body;

  // Response headers (sent immediately, before body chunks)
  res.writeHead(200, {
    "Accept-Query": ACCEPT_QUERY,
    "Events": `duration=${duration}`,
    "Incremental": "?1",
    "Content-Type": `multipart/mixed; boundary="${BOUNDARY}"`,
    "Transfer-Encoding": "chunked",
    "Cache-Control": "no-cache",
  });

  // Part 1: current representation (if requested)
  if (wantsState) {
    res.write(multipartPart("application/json", counter) + "\r\n");
  }

  // Part 2+: stream notifications for `duration` seconds
  if (wantsEvents) {
    let closed = false;
    const timeout = setTimeout(() => {
      if (!closed) finish();
    }, duration * 1000);

    const push = (event) => {
      if (closed) return;
      const notification = {
        published: new Date().toISOString(),
        "event-id": crypto.randomUUID(),
        type: "update",
        data: event,
      };
      res.write(multipartPart("application/json", notification) + "\r\n");
    };

    const unsubscribe = subscribe(path, push);

    function finish() {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      unsubscribe();
      res.write(`--${BOUNDARY}--\r\n`);
      res.end();
    }

    req.on("close", finish);
  } else {
    // No events requested — close after representation
    res.write(`--${BOUNDARY}--\r\n`);
    res.end();
  }
}

// --- HTTP router ---
const server = createServer(async (req, res) => {
  const path = req.url?.split("?")[0] ?? "/";

  if (path !== "/counter") {
    res.writeHead(404);
    res.end("Not found. Try /counter");
    return;
  }

  // Discovery: advertise Events Query support
  if (req.method === "HEAD") {
    res.writeHead(200, { "Accept-Query": ACCEPT_QUERY, "Content-Type": "application/json" });
    res.end();
    return;
  }

  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json", "Accept-Query": ACCEPT_QUERY });
    res.end(JSON.stringify(counter));
    return;
  }

  if (req.method === "POST") {
    try {
      const body = await parseJsonBody(req);
      counter = {
        value: counter.value + (body.delta ?? 1),
        updatedAt: new Date().toISOString(),
      };
      notify("/counter", { method: "POST", newValue: counter.value });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(counter));
    } catch {
      res.writeHead(400);
      res.end("Invalid JSON");
    }
    return;
  }

  if (req.method === "QUERY") {
    await handleQuery(req, res, path);
    return;
  }

  res.writeHead(405, { Allow: "GET, HEAD, POST, QUERY" });
  res.end("Method not allowed");
});

server.listen(PORT, () => {
  console.log(`Events Query minimal server running on http://localhost:${PORT}`);
  console.log("");
  console.log("Try:");
  console.log(`  curl -I http://localhost:${PORT}/counter          # discovery`);
  console.log(`  curl    http://localhost:${PORT}/counter          # GET state`);
  console.log(`  node client.js                                    # QUERY stream`);
  console.log(`  curl -X POST http://localhost:${PORT}/counter -H 'Content-Type: application/json' -d '{"delta":1}'`);
});
