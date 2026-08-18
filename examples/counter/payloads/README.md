# Counter example — payload walkthrough

Read these files **in order** while following diagram §2 in `docs/diagrams/DIAGRAMS.md`.

---

## Step 0 — Normal GET (optional baseline)

**Request:** `GET /counter`

**Response:** `00-get-state-response.json`

```json
{
  "value": 0,
  "updatedAt": "2026-08-18T10:00:00.000Z"
}
```

---

## Step 1 — Discovery

**Request:** `01-discovery-request.http`

```http
HEAD /counter HTTP/1.1
Host: localhost:3456
```

**Response:** `01-discovery-response.http`

```http
HTTP/1.1 200 OK
Accept-Query: application/events+json
```

Meaning: this resource supports Events Query with `application/events+json` subscription bodies.

---

## Step 2 — Subscribe (QUERY)

**Request:** `02-query-subscribe-request.http`

```http
QUERY /counter HTTP/1.1
Host: localhost:3456
Content-Type: application/events+json
Accept: multipart/mixed
Events: duration=30

{
  "state": { "accept": "application/json" },
  "events": { "accept": "application/json" }
}
```

| Field | Meaning |
|-------|---------|
| `state` | Send current representation first |
| `events` | Then stream notifications |
| `Events: duration=30` | Keep stream open up to 30 seconds |

**Response headers:** `02-query-subscribe-response-headers.http`

```http
HTTP/1.1 200 OK
Accept-Query: application/events+json
Events: duration=30
Incremental: ?1
Content-Type: multipart/mixed; boundary="eq-boundary"
Transfer-Encoding: chunked
```

---

## Step 3 — Representation (Part 1 on stream)

**Body chunk:** `03-representation-part.txt`

```
--eq-boundary
Content-Type: application/json

{"value":0,"updatedAt":"2026-08-18T10:00:00.000Z"}
```

Client now has current state. Connection stays open.

---

## Step 4 — Trigger event (separate HTTP request)

Someone (or another terminal) updates the resource:

**Request:** `04-post-trigger-request.http`

```http
POST /counter HTTP/1.1
Host: localhost:3456
Content-Type: application/json

{ "delta": 1 }
```

**POST response:** `04-post-trigger-response.json`

```json
{
  "value": 1,
  "updatedAt": "2026-08-18T10:00:05.123Z"
}
```

Internally the server calls `notify()` → all QUERY subscribers get a new stream part.

---

## Step 5 — Notification (Part 2 on stream)

**Body chunk:** `05-notification-part.txt`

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

| Field | Meaning |
|-------|---------|
| `published` | When the notification was sent |
| `event-id` | Unique ID (for replay/resume later) |
| `type` | App-defined event type |
| `data` | App-defined payload about what happened |

---

## Step 6 — Stream end

**Body chunk:** `06-stream-end.txt`

```
--eq-boundary--
```

Stream closes after `duration` expires or client disconnects.

---

## Summary

```
HEAD     → discover Accept-Query
QUERY    → Part 1: representation + keep connection open
POST     → triggers event (separate request)
           Part 2: notification on open QUERY stream
--end--  → stream closes
```
