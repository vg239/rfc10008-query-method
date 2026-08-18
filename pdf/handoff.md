# HTTP QUERY and Events Query: Handoff Guide

**Repo:** https://github.com/vg239/rfc10008-query-method  
**Based on:** https://github.com/CxRes/events-query

---

## 1. What problem does this solve?

Web apps that need live updates usually use polling, SSE, or WebSocket. Each has tradeoffs:

- **Polling:** wasteful, laggy
- **SSE:** needs a separate `/events` endpoint, must sync with `GET /resource`
- **WebSocket:** protocol upgrade, harder for proxies

**Events Query** (from CxRes/events-query) solves this by using one `QUERY` request to the same resource to get current state plus live notifications in one HTTP response.

---

## 2. HTTP QUERY (RFC 10008)

The only real HTTP protocol change. Published June 2026.

| Method | Safe | Idempotent | Body |
|--------|------|------------|------|
| GET    | yes  | yes        | no   |
| POST   | no   | no         | yes  |
| QUERY  | yes  | yes        | yes  |

QUERY = send structured input in the body, no side effects, safe to retry.

---

## 3. Events Query (CxRes/events-query)

[github.com/CxRes/events-query](https://github.com/CxRes/events-query) is the IETF Internet draft by Rahul Gupta (CxRes). It defines:

- **Discovery:** `Accept-Query` response header on `HEAD`
- **Subscription:** QUERY body with `state` and/or `events` properties
- **Streaming:** chunked `multipart/mixed` or `application/json-seq` response
- **Duration:** `Events: duration=N` header controls stream lifetime

### How this repo uses the draft

| Draft feature | Counter example |
|---------------|-----------------|
| Discovery | `HEAD /counter` returns `Accept-Query: application/events+json` |
| Subscription model | `client.js` sends `{ state, events }` in QUERY body |
| Representation + notifications | `server.js` streams multipart: Part 1 state, Part 2+ notifications |
| Event notifications | Triggered by `POST /counter`, pushed to open QUERY streams |

This is a **minimal teaching implementation**, not the full Express demo from CxRes. It shows the wire protocol without external libraries.

---

## 4. Two-layer stack

```mermaid
flowchart TB
    subgraph L2["Layer 2: Events Query CxRes/events-query"]
        EQ["Events Query Protocol"]
        D["Discovery: Accept-Query"]
        S["Subscription: state + events"]
        E["Events header: duration"]
        M["Stream: multipart/mixed"]
        EQ --> D & S & E & M
    end

    subgraph L1["Layer 1: HTTP QUERY RFC 10008"]
        Q["QUERY: safe, idempotent, body"]
    end

    subgraph L0["HTTP"]
        H["GET POST PUT PATCH DELETE HEAD"]
    end

    L2 --> L1 --> L0
```

---

## 5. Counter example: full sequence

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as Server
    participant State as counter
    participant Subs as subscribers

    C->>S: HEAD /counter
    S-->>C: Accept-Query application/events+json

    C->>S: QUERY /counter body state and events
    S->>Subs: register
    S-->>C: Part 1 value 0

    C->>S: POST /counter delta 1
    S->>State: value 1
    S->>Subs: notify
    S-->>C: Part 2 notification
    S-->>C: POST response value 1

    S-->>C: stream end
```

### Wire payloads (summary)

**Discovery request:**
```http
HEAD /counter HTTP/1.1
Host: localhost:3456
```

**Discovery response:**
```http
HTTP/1.1 200 OK
Accept-Query: application/events+json
```

**QUERY request:**
```http
QUERY /counter HTTP/1.1
Content-Type: application/events+json
Accept: multipart/mixed
Events: duration=30

{"state":{"accept":"application/json"},"events":{"accept":"application/json"}}
```

**Part 1 (representation):**
```json
{"value":0,"updatedAt":"2026-08-18T10:00:00.000Z"}
```

**POST trigger:**
```http
POST /counter HTTP/1.1
Content-Type: application/json

{"delta":1}
```

**Part 2 (notification):**
```json
{
  "published": "2026-08-18T10:00:05.124Z",
  "event-id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "type": "update",
  "data": {"method": "POST", "newValue": 1}
}
```

Full payload files: `examples/counter/payloads/` in the repo.

---

## 6. Event vs notification

```mermaid
flowchart LR
    POST["POST /counter"] --> EV["Event: value changed"]
    EV --> N["Notification on stream"]
    N --> P["JSON with event-id and data"]
```

- **Event:** the thing that happened (counter 0 to 1)
- **Notification:** the message the client receives on the QUERY stream

The draft defines transport only. What counts as an event is app-specific.

---

## 7. SSE vs Events Query

```mermaid
flowchart TB
    subgraph SSE["SSE two connections"]
        C1[Client] -->|"GET /counter"| S1[Server]
        C1 -->|"GET /events"| S1
    end

    subgraph EQ["Events Query one connection"]
        C2[Client] -->|"QUERY /counter"| S2[Server]
        S2 -->|"state + notifications"| C2
    end
```

---

## 8. Stream lifecycle

```mermaid
stateDiagram-v2
    [*] --> Discovery
    Discovery --> Subscribed: QUERY
    Subscribed --> Streaming
    Streaming --> SentRep: Part 1
    SentRep --> Waiting
    Waiting --> Notified: POST
    Notified --> Waiting
    Waiting --> Closed
    Closed --> [*]
```

---

## 9. Multipart response

```mermaid
flowchart TB
    RESP["200 multipart/mixed"]

    RESP --> P1["Part 1 representation"]
    RESP --> P2["Part 2 notification"]
    RESP --> END["boundary end"]

    P1 --> P1B["value and updatedAt"]
    P2 --> P2B["published event-id type data"]
```

---

## 10. Run the example

```bash
git clone https://github.com/vg239/rfc10008-query-method.git
cd rfc10008-query-method/examples/counter
node server.js    # terminal 1
node client.js    # terminal 2
curl -X POST http://localhost:3456/counter -H 'Content-Type: application/json' -d '{"delta":1}'
```

---

## 11. References

- RFC 10008: https://www.rfc-editor.org/rfc/rfc10008
- CxRes/events-query: https://github.com/CxRes/events-query
- Draft editor: https://CxRes.github.io/events-query/
- Datatracker: https://datatracker.ietf.org/doc/html/draft-gupta-httpapi-events-query
