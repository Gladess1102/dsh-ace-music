# Upload and manage audio

> Upload source audio and manage its seven-day lifetime.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

Upload an audio file and get a link you can pass as the `audio_url` of `score_transcribe` or `song_describe` (those two only accept your uploads and download links from your own task results, so local or third-party audio must be uploaded first). **Uploads are billed** per request (one file): see [API pricing](https://acemusic.ai/api-docs/pricing/) for the current rate.

```http
POST /v1/uploads
Content-Type: multipart/form-data   (the file goes in the field "file")
```

```bash
curl -X POST "https://api.acemusic.ai/v1/uploads" \
  -H "Authorization: Bearer $ACE_API_KEY" \
  -F "file=@demo.mp3"
```

**Response (`201`)**

| Field | Description |
| --- | --- |
| `upload_id` | Upload id (`up_` + 32 hex digits) |
| `url` | The link to pass as `audio_url`. It is **not** a download link: to download the file use `GET /v1/uploads/{upload_id}/content` |
| `duration_sec` | Audio length (seconds); `null` in the rare case it can't be measured |
| `format` | The detected format (from the file content, not the extension): `mp3`, `wav`, `flac`, `ogg`, `m4a`, `aac` |
| `expires_at` | Expiry (Unix seconds); the link stops working afterwards |
| `price_usd` | USD decimal string (2–6 decimal places). The amount charged for this upload |

- Supports mp3, wav, flac, ogg, m4a and aac (transcription doesn't accept aac); up to 64 MB per file — larger files return `413`, unrecognized formats return `400`.
- An upload is valid for **7 days** (see `expires_at`) and can be reused in as many submissions as you like until then — no need to upload again each time. After it expires or is deleted it can't be used in a submission (`400`) or downloaded (`410`); if it expires while a task using it is still queued, that task ends `failed` and isn't charged.
- **Billing**: charged only once stored; the returned `price_usd` is its price. Rejected uploads (unrecognized format, too large, …) and storage errors (`502`) are not charged. An insufficient balance returns `402`; if uploads aren't enabled you get `403` (`error.code` = `model_not_enabled`; the console is authoritative).
- **Limits**: at most 480 seconds per file. Longer audio returns `400` and is not charged; split it into pieces before uploading. Files whose duration cannot be measured are still accepted (`duration_sec` is `null`). Other limits: an account-specific cap on uploads in progress (shown in the Developer console), 30 uploads per account per minute, and 200 active uploads; going over returns `429` + `retry_after_sec` (see [Rate limits](https://acemusic.ai/api-docs/rate-limits/)).
- `GET /v1/uploads/{upload_id}` to inspect (returns the same fields), `GET /v1/uploads/{upload_id}/content` to download the file back (requires your API key; it redirects, so add `-L` to curl), `DELETE /v1/uploads/{upload_id}` to delete (unusable immediately; returns `200` with `{"upload_id": "…"}`). These three are free.

Contact: api@acemusic.ai
