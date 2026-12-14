# Downloads and file retention

> Download and save files before their links expire.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

## Using download links

- A download link in a result looks like `https://api.acemusic.ai/v1/dl/{token}` and is **valid for 7 days, no API key needed** (sending one does no harm). The link itself is the credential: anyone who has it can download, so you can hand links to your end users directly; don't share links you don't want public.
- Opening a link redirects (`302`) to a temporary download address that's valid for a few minutes (rarely, the file is returned directly), so your client must follow redirects: add `-L` to curl; Python `requests`, browsers and `fetch` follow them by default.
- Store **the link from the result**, not the temporary address it redirects to (that one expires within minutes and can't be used as input for other tasks). Store and use the whole string exactly as given — changing any character makes it return `404`; once expired it returns `410`.
- The temporary file address reached after the redirect supports `Range` requests for resumable downloads and browser audio seeking.
- Download an uploaded file back with `GET /v1/uploads/{upload_id}/content` (requires your API key).

## How long files are kept

| File | Kept for | Afterwards |
| --- | --- | --- |
| Uploaded audio | 7 days after upload (`expires_at`) | Can't be used in submissions; viewing or downloading returns `410` (later `404`). You can `DELETE` it earlier at any time |
| Generated audio, transcription MIDI | The download links in `result` are valid for **7 days** (expiry in `result.expires_at`) — download any time | The links return `410` and the files are deleted afterwards. Download and store them within 7 days for long-term use |
| The task itself (status, text results such as transcription beats / chords / ABC, or extracted lyrics) | Query it again any time within 7 days after it ends; you get the **same** result and the same download links | Querying returns `404` (same as not found) |

Contact: api@acemusic.ai
