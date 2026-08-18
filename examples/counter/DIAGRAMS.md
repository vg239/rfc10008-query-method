# HTTP Events Query — Diagrams

Mermaid diagrams for the counter example and protocol. Render in GitHub, Cursor, or [mermaid.live](https://mermaid.live).

---

## 1. Two-layer protocol stack

```mermaid
flowchart TB
    subgraph L2["Layer 2 — Events Query (library / app protocol)"]
        EQ["Events Query Protocol"]
        D["Discovery · Accept-Query"]
        S["Subscription model · state + events"]
        E["Events header · duration"]
        M["Response stream · multipart / json-seq"]
        EQ --> D & S & E & M
    end

    subgraph L1["Layer 1 — HTTP QUERY (RFC 10008)"]
        Q["QUERY method<br/>safe · idempotent · has body"]
    end

    subgraph L0["Existing HTTP"]
        H["GET · POST · PUT · PATCH · DELETE · HEAD"]
    end

    L2 --> L1 --> L0
```

---

## 2. Counter example — end-to-end sequence (with payloads)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client<br/>(client.js)
    participant S as Server<br/>(server.js)
    participant State as counter state<br/>{ value: 0 }
    participant Subs as subscribers

    Note over C,S: Phase A — Discovery
    C->>S: HEAD /counter
    S-->>C: 200 OK<br/>Accept-Query: application/events+json

    Note over C,S: Phase B — Subscribe (QUERY)
    C->>S: QUERY /counter<br/>Content-Type: application/events+json<br/>Accept: multipart/mixed<br/>Events: duration=30<br/>Body: { state, events }
    S->>Subs: register push callback
    S-->>C: 200 chunked<br/>Part 1 REPRESENTATION<br/>{"value":0,"updatedAt":"..."}

    Note over C,S: Phase C — Trigger event (separate request)
    C->>S: POST /counter<br/>{"delta": 1}
    S->>State: value = 1
    S->>Subs: notify({ method: POST, newValue: 1 })
    Subs-->>S: push to open QUERY stream
    S-->>C: Part 2 NOTIFICATION<br/>{ event-id, type: update, data: {...} }
    S-->>C: POST response<br/>{"value":1,"updatedAt":"..."}

    Note over C,S: Phase D — Stream ends
    S-->>C: --eq-boundary-- (after duration or close)
```

---

## 3. Event vs notification (counter example)

```mermaid
flowchart LR
    subgraph Trigger["What causes it"]
        POST["POST /counter<br/>{ delta: 1 }"]
    end

    subgraph Event["Event (concept)"]
        EV["Counter value changed<br/>0 → 1"]
    end

    subgraph Notification["Notification (HTTP message on stream)"]
        N["JSON part in multipart stream"]
    end

    POST --> EV
    EV --> N

    subgraph Payload["Notification payload"]
        P["published: ISO timestamp<br/>event-id: uuid<br/>type: update<br/>data: { method, newValue }"]
    end

    N --> P
```

---

## 4. SSE vs Events Query — connection model

```mermaid
flowchart TB
    subgraph SSE["Traditional SSE — 2 connections"]
        C1[Client]
        S1[Server]
        C1 -->|"① GET /counter"| S1
        C1 -->|"② GET /events (SSE)"| S1
        S1 -->|"state (may be stale)"| C1
        S1 -->|"events (separate stream)"| C1
    end

    subgraph EQ["Events Query — 1 connection"]
        C2[Client]
        S2[Server]
        C2 -->|"QUERY /counter<br/>body: state + events"| S2
        S2 -->|"Part 1: representation"| C2
        S2 -->|"Part 2+: notifications"| C2
    end
```

---

## 5. QUERY stream lifecycle

```mermaid
stateDiagram-v2
    [*] --> Discovery: HEAD /counter
    Discovery --> Subscribed: QUERY with events in body
    Subscribed --> Streaming: 200 + headers sent
    Streaming --> SentRep: write Part 1 (if state requested)
    SentRep --> Waiting: connection open, registered in subscribers
    Waiting --> Notified: POST/PUT/PATCH triggers notify()
    Notified --> Waiting: write notification part
    Waiting --> Closed: duration expires OR client disconnects
    Closed --> [*]: write --boundary--, end response
```

---

## 6. Subscription request body variants

```mermaid
flowchart TD
    BODY["QUERY request body"]

    BODY --> BOTH["state + events"]
    BODY --> EVENTS_ONLY["events only"]
    BODY --> STATE_ONLY["state only"]
    BODY --> LONG_POLL["{} empty — long poll mode"]

    BOTH --> R1["Part 1: representation<br/>Part 2+: notifications"]
    EVENTS_ONLY --> R2["Notifications only"]
    STATE_ONLY --> R3["Representation only, no stream"]
    LONG_POLL --> R4["Single notification, then close"]
```

---

## 7. Multipart response structure (counter)

```mermaid
flowchart TB
    RESP["HTTP/1.1 200 OK<br/>Content-Type: multipart/mixed; boundary=eq-boundary<br/>Transfer-Encoding: chunked"]

    RESP --> P1["Part 1 — Representation"]
    RESP --> P2["Part 2 — Notification"]
    RESP --> P3["Part N — more notifications..."]
    RESP --> END["--eq-boundary--"]

    P1 --> P1H["Content-Type: application/json"]
    P1 --> P1B["{ value: 0, updatedAt: ... }"]

    P2 --> P2H["Content-Type: application/json"]
    P2 --> P2B["{ published, event-id, type, data }"]
```

---

## 8. Server internal architecture (counter example)

```mermaid
flowchart TB
    subgraph Routes["HTTP routes"]
        HEAD["HEAD /counter"]
        GET["GET /counter"]
        POST["POST /counter"]
        QUERY["QUERY /counter"]
    end

    subgraph Core["Core logic"]
        State["counter object<br/>{ value, updatedAt }"]
        Reg["subscribers Map<br/>path → callbacks"]
        MQ["multipartPart()"]
        HQ["handleQuery()"]
    end

    HEAD -->|"Accept-Query header"| Discovery["Discovery response"]
    GET --> State
    POST --> State
    POST -->|"notify()"| Reg
    QUERY --> HQ
    HQ --> State
    HQ -->|"subscribe()"| Reg
    HQ --> MQ
    Reg -->|"push()"| MQ
    MQ -->|"chunked write"| Stream["Open QUERY response"]
```

---

## 9. Express reference demo architecture

```mermaid
flowchart TB
    Client["fetch(QUERY /stream)"]

    Client --> Server["server.js<br/>app.query('/stream')"]
    Server --> QH["handlers/query.js"]

    QH --> Parse["readQuery · parse body"]
    QH --> Events["negotiateEventsField"]
    QH --> Branch{body.events?}

    Branch -->|no| LP["long-polling.js"]
    Branch -->|yes| ST["streaming.js"]

    ST --> Rep["readRepresentation()"]
    ST --> Sub["subscribeNotifications() · nose"]
    ST --> Ext["extended-response · chunked write"]

    PUT["PUT /stream"] --> Trig["triggerNotification()"]
    PATCH["PATCH /stream"] --> Trig
    DELETE["DELETE /stream"] --> Trig
    Trig --> Sub
```

---

## 10. Platform adoption chain

```mermaid
flowchart LR
    RFC["RFC 10008<br/>QUERY method"] --> Stacks["HTTP stacks<br/>Node · Go · Python · curl"]
    Stacks --> Lib["Events Query library<br/>(your work)"]
    Lib --> App["Applications<br/>dashboards · APIs"]
```

---

## 11. Discovery → subscribe → receive (simplified)

```mermaid
sequenceDiagram
    participant App
    participant Resource as /counter

    App->>Resource: HEAD
    Resource-->>App: Accept-Query: application/events+json

    App->>Resource: QUERY + subscription body
    Resource-->>App: representation (optional)
    loop while stream open
        Resource-->>App: notification
    end
```

---

## Payload reference

See `examples/counter/payloads/README.md` for exact HTTP and JSON files matching diagrams 2 and 7.
