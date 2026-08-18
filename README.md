# RFC 10008 QUERY Counter Example

Handoff for understanding how the HTTP `QUERY` method works and how this repo applies the [Events Query protocol](https://github.com/CxRes/events-query).

One `QUERY` request to `/counter` returns the current value, then live notifications when it changes.

---

## What is HTTP QUERY?

[RFC 10008](https://www.rfc-editor.org/rfc/rfc10008) defines a new HTTP method: **QUERY**.

| Method | Safe | Idempotent | Request body |
|--------|------|------------|--------------|
| GET    | yes  | yes        | no           |
| POST   | no   | no         | yes          |
| QUERY  | yes  | yes        | yes          |

QUERY means: send structured input in the body, do not change server state, get a result back. Retries are safe.

---

## What is Events Query (CxRes/events-query)?

[github.com/CxRes/events-query](https://github.com/CxRes/events-query) is the IETF Internet draft that defines **Events Query**: a protocol on top of QUERY that lets a client receive:

1. The current resource representation (optional)
2. A stream of event notifications

from the **same resource**, in **one HTTP response**.

This repo implements a minimal version of that draft using the counter at `/counter`.

| Draft concept | How this repo uses it |
|-------------|----------------------|
| `Accept-Query` header | `HEAD /counter` returns `application/events+json` |
| QUERY subscription body | `{ "state": {...}, "events": {...} }` in client.js |
| `Events: duration=N` header | Stream stays open for N seconds |
| `multipart/mixed` response | Representation part, then notification parts |
| Discovery | `HEAD` before `QUERY` |

---

## Two-layer stack

```mermaid
flowchart TB
    subgraph L2["Layer 2: Events Query from CxRes/events-query"]
        EQ["Events Query Protocol"]
        D["Discovery via Accept-Query"]
        S["Subscription body: state + events"]
        E["Events header: duration"]
        M["Response stream: multipart/mixed"]
        EQ --> D & S & E & M
    end

    subgraph L1["Layer 1: HTTP QUERY RFC 10008"]
        Q["QUERY method: safe, idempotent, has body"]
    end

    subgraph L0["Existing HTTP"]
        H["GET, POST, PUT, PATCH, DELETE, HEAD"]
    end

    L2 --> L1 --> L0
```

---

## How the counter example works (end to end)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as Server
    participant State as counter
    participant Subs as subscribers

    Note over C,S: Discovery
    C->>S: HEAD /counter
    S-->>C: Accept-Query: application/events+json

    Note over C,S: Subscribe
    C->>S: QUERY /counter with state and events in body
    S->>Subs: register callback
    S-->>C: Part 1 representation value 0

    Note over C,S: Trigger
    C->>S: POST /counter delta 1
    S->>State: value becomes 1
    S->>Subs: notify
    S-->>C: Part 2 notification on open stream
    S-->>C: POST response value 1

    Note over C,S: Stream ends after duration
    S-->>C: boundary end
```

---

## Event vs notification

```mermaid
flowchart LR
    POST["POST /counter"] --> EV["Event: counter changed 0 to 1"]
    EV --> N["Notification: JSON on QUERY stream"]
    N --> P["published, event-id, type, data"]
```

| Term | Meaning |
|------|---------|
| Event | Something happened (counter 0 to 1). App-defined. |
| Notification | HTTP message on the stream telling the client about it. |

---

## Why QUERY instead of SSE?

```mermaid
flowchart TB
    subgraph SSE["SSE: two connections"]
        C1[Client] -->|"GET /counter"| S1[Server]
        C1 -->|"GET /events"| S1
    end

    subgraph EQ["Events Query: one connection"]
        C2[Client] -->|"QUERY /counter"| S2[Server]
        S2 -->|"state then notifications"| C2
    end
```

SSE needs two connections and manual sync. Events Query sends state and notifications on one `QUERY` stream.

---

## QUERY stream lifecycle

```mermaid
stateDiagram-v2
    [*] --> Discovery: HEAD /counter
    Discovery --> Subscribed: QUERY with events in body
    Subscribed --> Streaming: 200 headers sent
    Streaming --> SentRep: Part 1 representation
    SentRep --> Waiting: registered in subscribers
    Waiting --> Notified: POST triggers notify
    Notified --> Waiting: write notification part
    Waiting --> Closed: duration expires or disconnect
    Closed --> [*]
```

---

## Multipart response structure

```mermaid
flowchart TB
    RESP["200 OK multipart/mixed boundary eq-boundary"]

    RESP --> P1["Part 1: representation"]
    RESP --> P2["Part 2: notification"]
    RESP --> END["--eq-boundary--"]

    P1 --> P1B["value 0, updatedAt"]
    P2 --> P2B["published, event-id, type, data"]
```

---

## Run the example

```bash
cd examples/counter
node server.js    # terminal 1
node client.js    # terminal 2

curl -X POST http://localhost:3456/counter \
  -H 'Content-Type: application/json' \
  -d '{"delta": 1}'
```

---

## Repo layout

```
examples/counter/
├── server.js       HEAD, GET, POST, QUERY
├── client.js       discovery, subscribe, parse stream
├── DIAGRAMS.md     full diagram set
└── payloads/       exact HTTP and JSON per step
```

---

## Payload files

Read `examples/counter/payloads/README.md` for the full walkthrough.

| Step | Files |
|------|-------|
| Discovery | `01-discovery-request.http`, `01-discovery-response.http` |
| Subscribe | `02-query-subscribe-request.http`, response headers |
| Representation | `03-representation-part.txt` |
| Trigger | `04-post-trigger-request.http`, response |
| Notification | `05-notification-part.txt` |
| Stream end | `06-stream-end.txt` |

---

## Shareable handoff document

A PDF and DOCX version of this guide (with diagrams) is in the `pdf/` folder:

- `pdf/handoff.pdf`
- `pdf/handoff.docx`

Regenerate: `bash scripts/generate-handoff.sh`

---

## Links

- [RFC 10008 HTTP QUERY](https://www.rfc-editor.org/rfc/rfc10008)
- [CxRes/events-query (draft spec)](https://github.com/CxRes/events-query)
- [Events Query draft on datatracker](https://datatracker.ietf.org/doc/html/draft-gupta-httpapi-events-query)
