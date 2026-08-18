# RFC 10008 QUERY — Counter Example

Events Query demo using the HTTP `QUERY` method ([RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)).

One `QUERY` request to `/counter` returns the current value, then live notifications when it changes.

---

## Core concept

| Layer | What |
|-------|------|
| **HTTP QUERY** (RFC 10008) | Safe, idempotent HTTP method with a request body |
| **Events Query** | `QUERY /resource` → representation + notification stream in one response |

| Term | Meaning |
|------|---------|
| **Event** | Something happened (counter 0 → 1) |
| **Notification** | JSON message pushed on the open QUERY stream |

```
HEAD /counter     →  Accept-Query header (discovery)
QUERY /counter    →  Part 1: current state, Part 2+: notifications
POST /counter     →  updates counter, triggers notification
```

---

## Run

```bash
cd examples/counter
node server.js    # terminal 1
node client.js    # terminal 2

# terminal 3 — trigger an event
curl -X POST http://localhost:3456/counter \
  -H 'Content-Type: application/json' \
  -d '{"delta": 1}'
```

---

## Repo layout

```
examples/counter/
├── server.js          # HEAD, GET, POST, QUERY handlers
├── client.js          # discovery + subscribe + parse stream
├── DIAGRAMS.md        # mermaid diagrams
└── payloads/          # exact HTTP/JSON for each step
    └── README.md      # payload walkthrough
```

---

## Payloads

Read `examples/counter/payloads/README.md` — numbered files for each wire step:

| Step | Files |
|------|-------|
| Discovery | `01-discovery-request.http` / `01-discovery-response.http` |
| Subscribe | `02-query-subscribe-request.http` / response headers |
| Representation | `03-representation-part.txt` |
| Trigger event | `04-post-trigger-request.http` / response |
| Notification | `05-notification-part.txt` |
| Stream end | `06-stream-end.txt` |

---

## Scaling

1. **Platform** — QUERY must be supported by your HTTP stack (Node.js works today)
2. **Library** — build client/server helpers to hide multipart parsing
3. **Integration** — replace SSE + `GET` with a single `QUERY` on the same resource

---

## Links

- [RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)
- [Events Query draft](https://datatracker.ietf.org/doc/html/draft-gupta-httpapi-events-query)
