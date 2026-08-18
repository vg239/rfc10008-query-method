/**
 * Minimal Events Query client — zero dependencies.
 *
 * Opens a QUERY stream, prints the representation, then prints
 * each notification as it arrives.
 */
import { createInterface } from "node:readline";

const HOST = "localhost";
const PORT = 3456;
const PATH = "/counter";

// --- Step 1: Discovery ---
console.log("=== Step 1: Discovery (HEAD) ===\n");
const discovery = await fetch(`http://${HOST}:${PORT}${PATH}`, { method: "HEAD" });
console.log("Accept-Query:", discovery.headers.get("accept-query"));
console.log("");

// --- Step 2: QUERY subscription ---
console.log("=== Step 2: QUERY subscription ===\n");
console.log("Opening stream for 30 seconds. POST to /counter in another terminal to trigger events.\n");

const subscriptionBody = {
  state: { accept: "application/json" },
  events: { accept: "application/json" },
};

const response = await fetch(`http://${HOST}:${PORT}${PATH}`, {
  method: "QUERY",
  headers: {
    "Content-Type": "application/events+json",
    Accept: "multipart/mixed",
    Events: "duration=30",
  },
  body: JSON.stringify(subscriptionBody),
});

if (!response.ok) {
  console.error(`QUERY failed: HTTP ${response.status}`);
  process.exit(1);
}

console.log("Response headers:");
console.log("  Events:", response.headers.get("events"));
console.log("  Incremental:", response.headers.get("incremental"));
console.log("  Content-Type:", response.headers.get("content-type"));
console.log("");

// --- Step 3: Parse multipart stream ---
const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = "";
let partIndex = 0;

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  buffer += decoder.decode(value, { stream: true });

  // Split on boundary markers
  const parts = buffer.split(/--eq-boundary/);
  buffer = parts.pop() ?? "";

  for (const part of parts) {
    const trimmed = part.replace(/^[\r\n]+/, "").replace(/--[\r\n]*$/, "").trim();
    if (!trimmed || trimmed === "--") continue;

    const [rawHeaders, ...bodyLines] = trimmed.split(/\r?\n\r?\n/);
    const body = bodyLines.join("\n").trim();
    if (!body) continue;

    partIndex++;
    const contentType = rawHeaders.match(/Content-Type:\s*(.+)/i)?.[1]?.trim();

    if (partIndex === 1) {
      console.log(`--- Part ${partIndex}: REPRESENTATION (${contentType}) ---`);
      console.log(JSON.parse(body));
      console.log("");
    } else {
      console.log(`--- Part ${partIndex}: NOTIFICATION (${contentType}) ---`);
      console.log(JSON.parse(body));
      console.log("");
    }
  }
}

console.log("Stream ended.");
