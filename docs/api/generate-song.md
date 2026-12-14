# Submit a task

> Submit a song generation, score transcription, or song description task.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
POST https://api.acemusic.ai/v1/tasks
Authorization: Bearer $ACE_API_KEY
Content-Type: application/json
```

All three features use this endpoint; pick the request shape by `capability`. The body is JSON, at most 256 KB. Unknown fields in the body or in `params` are rejected with `400`. The price of the task is held at submission and charged only on success. Each song_generate request makes exactly 1 song. See the `Idempotency-Key` header for safe retries.

## Parameters

- `Idempotency-Key` (string, header, optional) — Strongly recommended. 1–255 printable ASCII characters (0x21–0x7E: no spaces or control characters), e.g. a UUID. Scoped to your account (all keys of the account share it) and kept for 24 hours. Retrying with the same key and the same body returns the original task (`202`, same `task_id`) — no duplicate task, no double charge. The same key with a different body: `422`. While the first request is still being processed (or its outcome isn't settled yet): `409`, retry later with the same key and body. A request rejected without creating a task (`400`, `402`, `403`, `429`, `503` …) doesn't use the key up. One key, one task: to submit again after a task `failed`, use a new key. A malformed key: `400`.

## Request body (`application/json`)

### song_generate

- `params` (object, required) — Unknown parameters are rejected with `400` (there is no num_songs: each request makes exactly 1 song).
- `params.abc` (string | null, optional) — ABC score to generate from, at most 200 KB in UTF-8; acemusic1.1-preview only (with acemusic1.0: `400`). Header X: T: M: L: Q:, the two voice declarations V: Vocal and V: Ins, then K:, one per line; the body in sections opened by `% name` lines, V: Vocal and V: Ins blocks alternating with the same number of bars; every bar fills its time signature exactly; every line ends with `|`. Send the whole song's lyrics. A header without M: or L:, a whole-bar rest Z<n> with n over 1000 (4000 summed over the score), or a voice over 2000 bars (Z counted as the bars it stands for) is rejected at submission (`400`); any other problem in the score fails the task (`invalid_request`, not charged) and `error.message` names the line of the score. Maximum length: 204800.
- `params.model` (string, required) — Model ID. Allowed values: acemusic1.0, acemusic1.1-preview.
- `params.lyrics` (string | null, optional) — Lyrics, up to 5,000 characters (counted after trimming), with section tags such as [Verse] [Chorus], one line per sung line. Omitted, null or blank = instrumental. Maximum length: 5000.
- `params.caption` (string, required) — Style description, up to 2,000 characters (counted after trimming leading/trailing whitespace; must not be blank). English works best: genre, mood, lead instruments, the vocal's gender and delivery. Maximum length: 2000. Minimum length: 1.
- `params.formats` (array | null, optional) — Which formats to produce. mp3 (192 kbps) is always produced, whether listed or not; add wav and/or flac for lossless copies. Omitted: mp3 only. Default: ["mp3"]. Allowed items: mp3, wav, flac.
- `params.duration_sec` (number | null, optional) — Target length in seconds, 30–360. Omitted: the model decides from the lyrics, up to 360 seconds (a longer song is cut with a 3-second fade-out, noted in `warnings`). Set it for long lyrics. Decimals are rounded to whole seconds. When set, the song may run a few seconds longer; the actual length is `songs[].duration_sec`. Minimum: 30. Maximum: 360.
- `params.instrumental` (boolean | null, optional) — true = instrumental (lyrics, if any, are not sung). Without lyrics the song is always instrumental, even with false. Default: false.
- `capability` (string, required) — Allowed values: song_generate

```json
{
  "params": {
    "model": "acemusic1.0",
    "lyrics": "[Verse]\nA new day begins",
    "caption": "Warm acoustic pop with gentle vocals",
    "duration_sec": 60
  },
  "capability": "song_generate"
}
```

### score_transcribe

- `params` (object, required)
- `params.audio_url` (string, required) — Only two kinds are accepted: the `url` returned by `POST /v1/uploads` (your own upload), or a download link from one of your own task results (a generated song, for example — usable until the link expires). Anything else: `400`; upload local or third-party audio first. Formats: mp3, wav, flac, m4a, ogg. (aac is not supported.) At most 480 seconds (the upload limit). No spaces or control characters (write a space as %20). Maximum length: 4096. Format: uri.
- `capability` (string, required) — Allowed values: score_transcribe

```json
{
  "params": {
    "audio_url": "https://api.acemusic.ai/v1/uploads/REPLACE_WITH_YOUR_UPLOAD_ID"
  },
  "capability": "score_transcribe"
}
```

### song_describe

- `params` (object, required)
- `params.audio_url` (string, required) — Only two kinds are accepted: the `url` returned by `POST /v1/uploads` (your own upload), or a download link from one of your own task results (a generated song, for example — usable until the link expires). Anything else: `400`; upload local or third-party audio first. Formats: mp3, wav, flac, m4a, aac, ogg. At most 480 seconds (longer audio: `400` at upload or submission). No spaces or control characters (write a space as %20). Maximum length: 4096. Format: uri.
- `capability` (string, required) — Allowed values: song_describe

```json
{
  "params": {
    "audio_url": "https://api.acemusic.ai/v1/uploads/REPLACE_WITH_YOUR_UPLOAD_ID"
  },
  "capability": "song_describe"
}
```

## Responses

### 202

Accepted (also returned when the same `Idempotency-Key` and body are retried: the original task).

- `status` (string, required) — Allowed values: queued
- `task_id` (string, required) — Task ID.
- `price_usd` (string, required) — This task's price, held from your balance.

### 400

`invalid_request`: a `Content-Type` other than `application/json`, malformed JSON, a bad or unknown parameter, a malformed `Idempotency-Key`, or an `audio_url` that isn't your own upload or a download link from your own task result. `message` says what to fix. Not charged.

### 401

`unauthorized`: API key missing, malformed or nonexistent.

### 402

`insufficient_credit`: balance too low; `error.price_usd` is this task's price and `error.available_usd` your available balance. Not queued, not charged.

### 403

`forbidden`: the key was disabled (`code` = `key_disabled`) or revoked (`code` = `key_revoked`), or the feature isn't enabled (`code` = `model_not_enabled`; the AceMusic console is authoritative).

### 409

`conflict`: the first request with this `Idempotency-Key` is still being processed. Wait `retry_after_sec`, then retry with the same key and the same body.

### 413

`invalid_request`: request body larger than 256 KB.

### 422

`invalid_request`: this `Idempotency-Key` was already used with a different body. Use a different key for each distinct request.

### 429

`rate_limited`: the account's in-flight cap for this feature is reached, or the service is busy. Wait `retry_after_sec`, then submit again. Not charged. Also after more than 20 failed API key checks from the same source within a minute (for the rest of that minute); wait `retry_after_sec`.

### 500

Internal error (`internal_error`, retryable). Retry a bit later.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 502

`upstream_error` (usually retryable): a temporary processing error, or the outcome of this submission couldn't be confirmed. If `retryable` is true, resubmit as is with the same `Idempotency-Key`.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 503

Temporarily unavailable (`capability_disabled`, `retryable` true). Nothing was done and nothing is charged; retry later (wait `retry_after_sec` if present).

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 504

`upstream_timeout`: timed out. If `retryable` is true, resubmit as is with the same `Idempotency-Key`.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

## Examples

song_generate:

```python
import os, requests, uuid

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
headers["Idempotency-Key"] = os.environ.get("ACE_IDEMPOTENCY_KEY") or str(uuid.uuid4())
print("Idempotency-Key:", headers["Idempotency-Key"])
body = {
  "capability": "song_generate",
  "params": {
    "model": "acemusic1.1-preview",
    "caption": "Lo-fi hip hop, mellow male vocal, dusty drums, warm Rhodes",
    "lyrics": "[Verse]\nCoffee on the window sill\n[Chorus]\nTake it slow, take it slow",
    "formats": [
      "mp3",
      "wav"
    ]
  }
}
response = requests.post('https://api.acemusic.ai/v1/tasks', headers=headers, json=body, timeout=300)
response.raise_for_status()
print(response.json())
```

song_generate:

```javascript
// Node.js 20+; run as an .mjs file.
import { randomUUID } from "node:crypto";
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
headers["Idempotency-Key"] = process.env.ACE_IDEMPOTENCY_KEY || randomUUID();
console.log("Idempotency-Key:", headers["Idempotency-Key"]);
headers["Content-Type"] = "application/json";
const body = {
  "capability": "song_generate",
  "params": {
    "model": "acemusic1.1-preview",
    "caption": "Lo-fi hip hop, mellow male vocal, dusty drums, warm Rhodes",
    "lyrics": "[Verse]\nCoffee on the window sill\n[Chorus]\nTake it slow, take it slow",
    "formats": [
      "mp3",
      "wav"
    ]
  }
};
const response = await fetch("https://api.acemusic.ai/v1/tasks", {
  method: "POST", headers, signal: AbortSignal.timeout(300000),
  body: JSON.stringify(body)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

song_generate:

```bash
IDEMPOTENCY_KEY="${ACE_IDEMPOTENCY_KEY:-$(uuidgen)}"
printf 'Idempotency-Key: %s\n' "$IDEMPOTENCY_KEY"
curl --fail-with-body --silent --show-error --max-time 300 -X POST "https://api.acemusic.ai/v1/tasks" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "capability": "song_generate",
  "params": {
    "model": "acemusic1.1-preview",
    "caption": "Lo-fi hip hop, mellow male vocal, dusty drums, warm Rhodes",
    "lyrics": "[Verse]\nCoffee on the window sill\n[Chorus]\nTake it slow, take it slow",
    "formats": [
      "mp3",
      "wav"
    ]
  }
}
JSON
```

score_transcribe:

```python
import os, requests, uuid

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
headers["Idempotency-Key"] = os.environ.get("ACE_IDEMPOTENCY_KEY") or str(uuid.uuid4())
print("Idempotency-Key:", headers["Idempotency-Key"])
body = {
  "capability": "score_transcribe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
}
response = requests.post('https://api.acemusic.ai/v1/tasks', headers=headers, json=body, timeout=300)
response.raise_for_status()
print(response.json())
```

score_transcribe:

```javascript
// Node.js 20+; run as an .mjs file.
import { randomUUID } from "node:crypto";
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
headers["Idempotency-Key"] = process.env.ACE_IDEMPOTENCY_KEY || randomUUID();
console.log("Idempotency-Key:", headers["Idempotency-Key"]);
headers["Content-Type"] = "application/json";
const body = {
  "capability": "score_transcribe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
};
const response = await fetch("https://api.acemusic.ai/v1/tasks", {
  method: "POST", headers, signal: AbortSignal.timeout(300000),
  body: JSON.stringify(body)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

score_transcribe:

```bash
IDEMPOTENCY_KEY="${ACE_IDEMPOTENCY_KEY:-$(uuidgen)}"
printf 'Idempotency-Key: %s\n' "$IDEMPOTENCY_KEY"
curl --fail-with-body --silent --show-error --max-time 300 -X POST "https://api.acemusic.ai/v1/tasks" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "capability": "score_transcribe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
}
JSON
```

song_describe:

```python
import os, requests, uuid

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
headers["Idempotency-Key"] = os.environ.get("ACE_IDEMPOTENCY_KEY") or str(uuid.uuid4())
print("Idempotency-Key:", headers["Idempotency-Key"])
body = {
  "capability": "song_describe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
}
response = requests.post('https://api.acemusic.ai/v1/tasks', headers=headers, json=body, timeout=300)
response.raise_for_status()
print(response.json())
```

song_describe:

```javascript
// Node.js 20+; run as an .mjs file.
import { randomUUID } from "node:crypto";
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
headers["Idempotency-Key"] = process.env.ACE_IDEMPOTENCY_KEY || randomUUID();
console.log("Idempotency-Key:", headers["Idempotency-Key"]);
headers["Content-Type"] = "application/json";
const body = {
  "capability": "song_describe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
};
const response = await fetch("https://api.acemusic.ai/v1/tasks", {
  method: "POST", headers, signal: AbortSignal.timeout(300000),
  body: JSON.stringify(body)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

song_describe:

```bash
IDEMPOTENCY_KEY="${ACE_IDEMPOTENCY_KEY:-$(uuidgen)}"
printf 'Idempotency-Key: %s\n' "$IDEMPOTENCY_KEY"
curl --fail-with-body --silent --show-error --max-time 300 -X POST "https://api.acemusic.ai/v1/tasks" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "capability": "song_describe",
  "params": {
    "audio_url": "<YOUR_UPLOAD_URL>"
  }
}
JSON
```

ABC score:

```python
import os, requests, uuid

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
headers["Idempotency-Key"] = os.environ.get("ACE_IDEMPOTENCY_KEY") or str(uuid.uuid4())
print("Idempotency-Key:", headers["Idempotency-Key"])
body = {
  "params": {
    "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% intro\nV: Vocal\n\"C\"z8|\"G\"z8|\nV: Ins\nc2e2g2e2|B2d2g2d2|\n% verse\nV: Vocal\n\"C\"z2E2G2A2|\"F\"A2G2E4|\"Am\"z2E2G2A2|\"G\"B2A2G4|\nV: Ins\nZ4|\n% chorus\nV: Vocal\n\"F\"c4A4|\"G\"B4G4|\"Am\"z2c2B2A2|\"G\"A2G4z2|\nV: Ins\nZ4|\n% outro\nV: Vocal\n\"C\"z8|\"C\"z8|\nV: Ins\nc2G2E2C2|C8|\n",
    "model": "acemusic1.1-preview",
    "lyrics": "[Verse]\nThe river knows my name\nIt carries every flame\n[Chorus]\nHold on, hold on\nTill the night is gone",
    "caption": "Gentle acoustic folk, warm male vocal, fingerpicked guitar, soft strings"
  },
  "capability": "song_generate"
}
response = requests.post('https://api.acemusic.ai/v1/tasks', headers=headers, json=body, timeout=300)
response.raise_for_status()
print(response.json())
```

ABC score:

```javascript
// Node.js 20+; run as an .mjs file.
import { randomUUID } from "node:crypto";
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
headers["Idempotency-Key"] = process.env.ACE_IDEMPOTENCY_KEY || randomUUID();
console.log("Idempotency-Key:", headers["Idempotency-Key"]);
headers["Content-Type"] = "application/json";
const body = {
  "params": {
    "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% intro\nV: Vocal\n\"C\"z8|\"G\"z8|\nV: Ins\nc2e2g2e2|B2d2g2d2|\n% verse\nV: Vocal\n\"C\"z2E2G2A2|\"F\"A2G2E4|\"Am\"z2E2G2A2|\"G\"B2A2G4|\nV: Ins\nZ4|\n% chorus\nV: Vocal\n\"F\"c4A4|\"G\"B4G4|\"Am\"z2c2B2A2|\"G\"A2G4z2|\nV: Ins\nZ4|\n% outro\nV: Vocal\n\"C\"z8|\"C\"z8|\nV: Ins\nc2G2E2C2|C8|\n",
    "model": "acemusic1.1-preview",
    "lyrics": "[Verse]\nThe river knows my name\nIt carries every flame\n[Chorus]\nHold on, hold on\nTill the night is gone",
    "caption": "Gentle acoustic folk, warm male vocal, fingerpicked guitar, soft strings"
  },
  "capability": "song_generate"
};
const response = await fetch("https://api.acemusic.ai/v1/tasks", {
  method: "POST", headers, signal: AbortSignal.timeout(300000),
  body: JSON.stringify(body)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

ABC score:

```bash
IDEMPOTENCY_KEY="${ACE_IDEMPOTENCY_KEY:-$(uuidgen)}"
printf 'Idempotency-Key: %s\n' "$IDEMPOTENCY_KEY"
curl --fail-with-body --silent --show-error --max-time 300 -X POST "https://api.acemusic.ai/v1/tasks" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "params": {
    "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% intro\nV: Vocal\n\"C\"z8|\"G\"z8|\nV: Ins\nc2e2g2e2|B2d2g2d2|\n% verse\nV: Vocal\n\"C\"z2E2G2A2|\"F\"A2G2E4|\"Am\"z2E2G2A2|\"G\"B2A2G4|\nV: Ins\nZ4|\n% chorus\nV: Vocal\n\"F\"c4A4|\"G\"B4G4|\"Am\"z2c2B2A2|\"G\"A2G4z2|\nV: Ins\nZ4|\n% outro\nV: Vocal\n\"C\"z8|\"C\"z8|\nV: Ins\nc2G2E2C2|C8|\n",
    "model": "acemusic1.1-preview",
    "lyrics": "[Verse]\nThe river knows my name\nIt carries every flame\n[Chorus]\nHold on, hold on\nTill the night is gone",
    "caption": "Gentle acoustic folk, warm male vocal, fingerpicked guitar, soft strings"
  },
  "capability": "song_generate"
}
JSON
```

Contact: api@acemusic.ai
