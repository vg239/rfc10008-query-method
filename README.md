# RFC 10008 QUERY: Counter Example

**Counter Example** (two words) is the name of the demo app in [`examples/counter/`](examples/counter/). It is a small counter service at `/counter`, not a mathematical counterexample.

This repo shows the HTTP `QUERY` method ([RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)) and the [Events Query](https://github.com/CxRes/events-query) protocol: one `QUERY` request returns the current value, then live notifications when it changes.

---

## Main flow (Counter Example)

How discovery, subscribe, trigger, and notification fit together:

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as Server
    participant State as CounterState
    participant Subs as Subscribers

    Note over C,S: Discovery
    C->>S: HEAD /counter
    S-->>C: Accept-Query application/events+json

    Note over C,S: Subscribe QUERY stream opens
    C->>S: QUERY /counter with state and events
    S->>Subs: register callback
    S-->>C: Part 1 representation value 0

    Note over C,S: Trigger separate request
    C->>S: POST /counter delta 1
    S->>State: value becomes 1
    S->>Subs: notify
    S-->>C: Part 2 notification on stream
    S-->>C: POST response value 1

    Note over C,S: Stream ends
    S-->>C: multipart boundary end
```

**Run it:** [`examples/counter/server.js`](examples/counter/server.js) + [`examples/counter/client.js`](examples/counter/client.js). Wire payloads: [`examples/counter/payloads/`](examples/counter/payloads/).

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

## What is Events Query?

[CxRes/events-query](https://github.com/CxRes/events-query) is the IETF draft for **Events Query**: a protocol on top of QUERY that lets a client receive:

1. The current resource representation (optional)
2. A stream of event notifications

from the **same resource**, in **one HTTP response**.

The Counter Example implements a minimal subset at `/counter`:

| Draft concept | Counter Example implementation |
|---------------|-------------------------------|
| `Accept-Query` header | [`HEAD /counter`](examples/counter/payloads/01-discovery-request.http) |
| QUERY subscription body | [`client.js`](examples/counter/client.js) sends `{ state, events }` |
| `Events: duration=N` header | Stream open for 30 seconds ([request](examples/counter/payloads/02-query-subscribe-request.http)) |
| `multipart/mixed` response | Representation part, then notification parts |
| Discovery | `HEAD` before `QUERY` |

---

## Two-layer stack

```mermaid
flowchart TB
    subgraph L2["Layer 2 Events Query"]
        EQ["Events Query Protocol"]
        D["Discovery Accept-Query"]
        S["Subscription state and events"]
        E["Events header duration"]
        M["Response stream multipart"]
        EQ --> D
        EQ --> S
        EQ --> E
        EQ --> M
    end

    subgraph L1["Layer 1 HTTP QUERY RFC 10008"]
        Q["QUERY safe idempotent body"]
    end

    subgraph L0["Existing HTTP"]
        H["GET POST PUT PATCH DELETE HEAD"]
    end

    L2 --> L1 --> L0
```

---

## Event vs notification (Counter Example)

```mermaid
flowchart LR
    POST["POST /counter"] --> EV["Event: value 0 to 1"]
    EV --> N["Notification on QUERY stream"]
    N --> P["published, event-id, type, data"]
```

| Term | Meaning |
|------|---------|
| Event | Something happened (value 0 to 1). App-defined. |
| Notification | HTTP message on the stream. See [`05-notification-part.txt`](examples/counter/payloads/05-notification-part.txt). |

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

Implementation: [`handleQuery()`](examples/counter/server.js) in [`server.js`](examples/counter/server.js).

---

## Multipart response structure

```mermaid
flowchart TB
    RESP["200 OK multipart mixed"]

    RESP --> P1["Part 1 representation"]
    RESP --> P2["Part 2 notification"]
    RESP --> END["stream boundary end"]

    P1 --> P1B["03-representation-part.txt"]
    P2 --> P2B["05-notification-part.txt"]
```

---

## Run the Counter Example

```bash
cd examples/counter
node server.js    # terminal 1
node client.js    # terminal 2

curl -X POST http://localhost:3456/counter \
  -H 'Content-Type: application/json' \
  -d '{"delta": 1}'
```

---

## Links

- [RFC 10008 HTTP QUERY](https://www.rfc-editor.org/rfc/rfc10008)
- [CxRes/events-query](https://github.com/CxRes/events-query)
- [Events Query draft](https://datatracker.ietf.org/doc/html/draft-gupta-httpapi-events-query)
