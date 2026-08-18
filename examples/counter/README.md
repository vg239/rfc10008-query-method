# Counter Example — Events Query

Minimal zero-dependency Node.js demo. Shows discovery, QUERY subscription, and live notifications.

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

## Payload files

Exact wire-format for each step — read in order:

| # | File | Step |
|---|------|------|
| 00 | `payloads/00-get-state-response.json` | GET /counter (normal read) |
| 01 | `payloads/01-discovery-request.http` | HEAD /counter |
| 01 | `payloads/01-discovery-response.http` | Discovery response |
| 02 | `payloads/02-query-subscribe-request.http` | QUERY subscription |
| 02 | `payloads/02-query-subscribe-response-headers.http` | Stream opens |
| 03 | `payloads/03-representation-part.txt` | Part 1 on stream |
| 04 | `payloads/04-post-trigger-request.http` | POST triggers event |
| 04 | `payloads/04-post-trigger-response.json` | POST response |
| 05 | `payloads/05-notification-part.txt` | Part 2 on stream |
| 06 | `payloads/06-stream-end.txt` | Stream closes |

## Diagrams

See `DIAGRAMS.md` in this folder — especially diagram **§2** (full sequence with payloads).

## What is the "event"?

| Term | In this example |
|------|-----------------|
| **Event** | Counter value changed (0 → 1) |
| **Trigger** | `POST /counter` with `{ "delta": 1 }` |
| **Notification** | JSON part pushed on the open QUERY stream |

Notification payload:

```json
{
  "published": "2026-08-18T10:00:05.124Z",
  "event-id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "type": "update",
  "data": {
    "method": "POST",
    "newValue": 1
  }
}
```
