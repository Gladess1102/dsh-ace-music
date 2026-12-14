# Download a result

> Download a result using the ACE Music API.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
GET https://api.acemusic.ai/v1/dl/{token}
```

No API key needed: the link itself is the credential.

The download links in task results look like `https://api.acemusic.ai/v1/dl/{token}`. No API key needed (one sent anyway is ignored): the link itself is the credential, valid for 7 days (`result.expires_at`). Opening it redirects (`302`) to a temporary download address that's valid for a few minutes; follow the redirect. The temporary address supports `Range` requests (resumable downloads), and audio plays directly in a browser. Store the link from the result, not the temporary address, and use it exactly as given.

## Parameters

- `token` (string, path, required) — Taken as is from the download link in the result.

## Responses

### 200

Rarely, the file is returned directly in the response body instead of a redirect.

### 302

Redirect to a temporary download address (valid for a few minutes).

### 404

`not_found`: the link was altered or truncated, or the file no longer exists.

### 410

`gone`: the link expired (7 days). Expired links can't be recovered.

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

`upstream_error` (retryable): download error. Try again.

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
from pathlib import Path

headers = {}
response = requests.get('https://api.acemusic.ai/v1/dl/<SIGNED_TOKEN>', headers=headers, timeout=300)
response.raise_for_status()
Path("output.mp3").write_bytes(response.content)
```

```javascript
// Node.js 20+; run as an .mjs file.
import { readFile, writeFile } from "node:fs/promises";
const headers = {};
const response = await fetch("https://api.acemusic.ai/v1/dl/<SIGNED_TOKEN>", {
  method: "GET", headers, signal: AbortSignal.timeout(300000)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
await writeFile("output.mp3", Buffer.from(await response.arrayBuffer()));
```

```bash
curl --fail-with-body --silent --show-error --max-time 300 -X GET "https://api.acemusic.ai/v1/dl/<SIGNED_TOKEN>" \
  -L -o output.mp3
```

Contact: api@acemusic.ai
