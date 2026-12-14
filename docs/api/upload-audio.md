# Upload audio

> Upload audio using the ACE Music API.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
POST https://api.acemusic.ai/v1/uploads
Authorization: Bearer $ACE_API_KEY
Content-Type: multipart/form-data
```

multipart/form-data with the file in the field `file`. At most 64 MB and 480 seconds long (longer audio: cut it into pieces and upload each); mp3, wav, flac, ogg, m4a, aac (detected from the content, not the extension). The returned `url` is what score_transcribe and song_describe accept as `audio_url` (it is not a download link). Valid for 7 days and reusable in any number of submissions until then. Billed per file once stored (price as set in the AceMusic console). Limits per account: a cap on uploads in progress at once (set in the AceMusic console), 30 uploads per minute, 200 active (not expired, not deleted) uploads. Uploads don't support `Idempotency-Key`.

## Request body (`multipart/form-data`)

- `file` (string, required) — Format: binary

## Responses

### 201

Stored (and charged).

- `url` (string, required) — Pass this as `audio_url`. Not a download link (download with /content). Format: uri.
- `format` (string, required) — Detected from the file content. Allowed values: mp3, wav, flac, ogg, m4a, aac.
- `price_usd` (string, required) — Amount charged for this upload.
- `upload_id` (string, required)
- `expires_at` (integer, required) — Unix seconds; unusable afterwards.
- `duration_sec` (number | null, required) — Audio length; null in the rare case it can't be measured.

### 400

`invalid_request`: not multipart/form-data, no `file` field, an empty file, an unrecognized format, or audio longer than 480 seconds. Not charged.

### 401

`unauthorized`: API key missing, malformed or nonexistent.

### 402

`insufficient_credit`: balance too low. Not charged.

### 403

`forbidden`: the key was disabled (`code` = `key_disabled`) or revoked (`code` = `key_revoked`), or the feature isn't enabled (`code` = `model_not_enabled`; the AceMusic console is authoritative).

### 413

`invalid_request`: the file is larger than 64 MB. Not charged.

### 429

`rate_limited`: too many uploads in progress, too many per minute, or too many active uploads (delete ones you no longer need). Wait `retry_after_sec`. Also after more than 20 failed API key checks from the same source within a minute (for the rest of that minute); wait `retry_after_sec`.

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

`upstream_error` (retryable): storage error. Not charged; upload again.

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

## Examples

```python
import os, requests

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
with open("song.mp3", "rb") as f:
    response = requests.post('https://api.acemusic.ai/v1/uploads', headers=headers, files={"file": f}, timeout=300)
response.raise_for_status()
print(response.json())
```

```javascript
// Node.js 20+; run as an .mjs file.
import { readFile, writeFile } from "node:fs/promises";
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
const form = new FormData();
form.append("file", new Blob([await readFile("song.mp3")]), "song.mp3");
const response = await fetch("https://api.acemusic.ai/v1/uploads", {
  method: "POST", headers, signal: AbortSignal.timeout(300000),
  body: form
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

```bash
curl --fail-with-body --silent --show-error --max-time 300 -X POST "https://api.acemusic.ai/v1/uploads" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -F "file=@song.mp3"
```

Contact: api@acemusic.ai
