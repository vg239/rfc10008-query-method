# HTTP Events Query Diagrams

Mermaid diagrams for the counter example. Render in GitHub, Cursor, or [mermaid.live](https://mermaid.live).

---

## 1. Two-layer protocol stack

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

## 2. Counter example end to end

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as Server
    participant State as counter
    participant Subs as subscribers

    Note over C,S: Discovery
    C->>S: HEAD /counter
    S-->>C: Accept-Query application/events+json

    Note over C,S: Subscribe
    C->>S: QUERY /counter with state and events
    S->>Subs: register callback
    S-->>C: Part 1 representation value 0

    Note over C,S: Trigger
    C->>S: POST /counter delta 1
    S->>State: value 1
    S->>Subs: notify
    S-->>C: Part 2 notification
    S-->>C: POST response value 1

    Note over C,S: Stream ends
    S-->>C: boundary end
```

---

## 3. Event vs notification

```mermaid
flowchart LR
    POST["POST /counter"] --> EV["Event: counter 0 to 1"]
    EV --> N["Notification on QUERY stream"]
    N --> P["published, event-id, type, data"]
```

---

## 4. SSE vs Events Query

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

---

## 5. QUERY stream lifecycle

```mermaid
stateDiagram-v2
    [*] --> Discovery: HEAD /counter
    Discovery --> Subscribed: QUERY with events
    Subscribed --> Streaming: 200 headers
    Streaming --> SentRep: Part 1 representation
    SentRep --> Waiting: registered in subscribers
    Waiting --> Notified: POST triggers notify
    Notified --> Waiting: write notification
    Waiting --> Closed: duration or disconnect
    Closed --> [*]
```

---

## 6. Multipart response structure

```mermaid
flowchart TB
    RESP["200 OK multipart/mixed boundary eq-boundary"]

    RESP --> P1["Part 1 representation"]
    RESP --> P2["Part 2 notification"]
    RESP --> END["boundary end"]

    P1 --> P1B["value 0, updatedAt"]
    P2 --> P2B["published, event-id, type, data"]
```

---

## 7. Server architecture

```mermaid
flowchart TB
    subgraph Routes["HTTP routes"]
        HEAD["HEAD /counter"]
        GET["GET /counter"]
        POST["POST /counter"]
        QUERY["QUERY /counter"]
    end

    subgraph Core["Core logic"]
        State["counter object"]
        Reg["subscribers Map"]
        HQ["handleQuery"]
    end

    HEAD --> Discovery["Accept-Query header"]
    GET --> State
    POST --> State
    POST -->|"notify"| Reg
    QUERY --> HQ
    HQ --> State
    HQ --> Reg
    Reg -->|"push"| Stream["chunked QUERY response"]
```

---

## CxRes/events-query mapping

| Draft feature | Counter example |
|---------------|-----------------|
| Accept-Query | HEAD /counter |
| Subscription body | client.js QUERY body |
| Events duration | Events: duration=30 |
| multipart/mixed | server.js response parts |
| Notifications | POST triggers push to subscribers |

Payload files: `payloads/README.md`
