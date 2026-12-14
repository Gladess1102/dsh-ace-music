# Transcribe music to a score

> Read beats, chords, key, structure, ABC scores, and MIDI from audio.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

Want to create a new version of an existing song? Follow [Create a cover song](https://acemusic.ai/api-docs/cover-song/) for the complete upload, transcription and generation workflow.

Reads the **beats, bars, chord progression, key, sections and BPM** out of an existing song, plus an **ABC score** (the time signature is on its `M:` line) and two **MIDI files**. It produces no audio and does not recognize lyrics. Audio is limited to 480 seconds per file by the upload limit. Split longer audio into pieces before uploading.

```http
POST /v1/tasks
```

**`params`**

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `audio_url` | string | ✅ | Audio link — only two kinds are accepted: the `url` returned when you upload with [upload](https://acemusic.ai/api-docs/audio-uploads/), or a download link from one of your own task results (a generated song, for example — usable until the link expires). Upload local or third-party audio first. mp3, wav, flac, m4a and ogg are supported (aac is not) |

Availability is determined by the ACE Music console (otherwise `403`, `error.code` = `model_not_enabled`); it's billed per request (one file): see [API pricing](https://acemusic.ai/api-docs/pricing/) for the current rate; failed tasks are free.

## Complete example

Choose a language. Each example completes the same workflow and saves the results in the current directory. Set `ACE_API_KEY` before running it; see the first lines of each example for requirements.

Place `song.mp3` in the current directory. Uploading the file and processing it are separately billed requests.

The example saves `result.json`, `melody.mid` and `full.mid`, when available.

### Python

```python
# Python 3.10+. Install: python -m pip install requests
# Set ACE_API_KEY, save as example.py, then run: python example.py
import json, os, time, uuid
from pathlib import Path
import requests

BASE = os.environ.get("ACE_API_BASE_URL", "https://api.acemusic.ai").rstrip("/")
HEADERS = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
# Resume a printed task with ACE_TASK_ID (no upload or submission).
# If the submission response was lost, reuse ACE_IDEMPOTENCY_KEY and the identical body
# within 24 hours. For audio workflows also reuse the printed ACE_AUDIO_URL.
# Uploads ignore idempotency keys; a lost upload response may mean another upload charge.
# After task failure: retryable=true allows a new task with a new key; otherwise fix the input.
# Clear ACE_TASK_ID when intentionally starting a new task.
idempotency_key = os.environ.get("ACE_IDEMPOTENCY_KEY") or str(uuid.uuid4())
print("Idempotency-Key:", idempotency_key, flush=True)

task_id = os.environ.get("ACE_TASK_ID")
resuming = bool(task_id)
audio_url = os.environ.get("ACE_AUDIO_URL")
if resuming:
    task = {"task_id": task_id, "status": "queued"}
else:
    if not audio_url:
        # Upload the local file first; uploading is a separate paid request.
        with open("song.mp3", "rb") as f:
            response = requests.post(f"{BASE}/v1/uploads", headers=HEADERS,
                                     files={"file": f}, timeout=300)
        response.raise_for_status()
        audio_url = response.json()["url"]
    print("Audio URL:", audio_url, flush=True)
    # Submit exactly one task. Do not automatically resubmit on failure.
    body = {
        "capability": "score_transcribe",
        "params": {
            "audio_url": audio_url
        }
    }
    response = requests.post(f"{BASE}/v1/tasks", headers={**HEADERS, "Idempotency-Key": idempotency_key},
                             json=body, timeout=120)
    response.raise_for_status()
    task = response.json()
    task_id = task["task_id"]
print("Task:", task_id, flush=True)

# This 15-minute wait is a sample-script limit, not an API task limit.
deadline = time.monotonic() + 900
wait = 0 if resuming else 5
retry_wait = 5
while task["status"] in ("queued", "running"):
    remaining = deadline - time.monotonic()
    if remaining <= wait:
        raise TimeoutError(f"Wait limit reached; rerun with ACE_TASK_ID={task_id}. Do not resubmit")
    time.sleep(wait)
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError(f"Wait limit reached; rerun with ACE_TASK_ID={task_id}. Do not resubmit")
    try:
        response = requests.get(f"{BASE}/v1/tasks/{task_id}", headers=HEADERS,
                                timeout=min(30, remaining))
    except requests.RequestException:
        wait = retry_wait
        retry_wait = min(retry_wait * 2, 60)
        continue
    if response.status_code == 429 or response.status_code >= 500:
        try:
            error = response.json().get("error", {})
        except ValueError:
            error = {}
        if error.get("retryable") is False:
            response.raise_for_status()
        after = error.get("retry_after_sec")
        wait = (after if isinstance(after, (int, float)) and not isinstance(after, bool)
                and 0 < after < float("inf") else retry_wait)
        retry_wait = min(retry_wait * 2, 60)
        continue
    response.raise_for_status()  # Other 4xx errors require action, not automatic retries.
    task = response.json()
    wait = 5
    retry_wait = 5
if task["status"] != "succeeded":
    raise RuntimeError(json.dumps(task.get("error", task), ensure_ascii=False))
result = task["result"]
Path("result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

# Signed download links need no API key. Save results before they expire.
url = result.get("melody_mid_url")
if url:
    audio = requests.get(url, timeout=300)
    audio.raise_for_status()
    Path("melody.mid").write_bytes(audio.content)
else:
    print("No melody.mid returned; see result.json")
url = result.get("full_mid_url")
if url:
    audio = requests.get(url, timeout=300)
    audio.raise_for_status()
    Path("full.mid").write_bytes(audio.content)
else:
    print("No full.mid returned; see result.json")
print("Saved results in the current directory")
```

### JavaScript

```javascript
// Node.js 20+. No packages required.
// Set ACE_API_KEY, save as example.mjs, then run: node example.mjs
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const BASE = (process.env.ACE_API_BASE_URL || "https://api.acemusic.ai").replace(/\/$/, "");
if (!process.env.ACE_API_KEY) throw new Error("Set ACE_API_KEY first");
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
// Resume a printed task with ACE_TASK_ID (no upload or submission).
// If the submission response was lost, reuse ACE_IDEMPOTENCY_KEY and the identical body
// within 24 hours. For audio workflows also reuse the printed ACE_AUDIO_URL.
// Uploads ignore idempotency keys; a lost upload response may mean another upload charge.
// After task failure: retryable=true allows a new task with a new key; otherwise fix the input.
// Clear ACE_TASK_ID when intentionally starting a new task.
const idempotencyKey = process.env.ACE_IDEMPOTENCY_KEY || randomUUID();
console.log("Idempotency-Key:", idempotencyKey);
async function checked(url, options = {}) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text()}`);
  return r;
}

let taskId = process.env.ACE_TASK_ID;
const resuming = Boolean(taskId);
let audioUrl = process.env.ACE_AUDIO_URL;
let task;
if (resuming) {
  task = { task_id: taskId, status: "queued" };
} else {
  if (!audioUrl) {
    // Upload the local file first; uploading is a separate paid request.
    const form = new FormData();
    form.append("file", new Blob([await readFile("song.mp3")]), "song.mp3");
    const upload = await (await checked(`${BASE}/v1/uploads`, {
      method: "POST", headers, body: form,
    })).json();
    audioUrl = upload.url;
  }
  console.log("Audio URL:", audioUrl);
  // Submit exactly one task. Do not automatically resubmit on failure.
  const body = {
    "capability": "score_transcribe",
    "params": {
      "audio_url": audioUrl
    }
  };
  task = await (await checked(`${BASE}/v1/tasks`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  })).json();
  taskId = task.task_id;
}
console.log("Task:", taskId);

// This 15-minute wait is a sample-script limit, not an API task limit.
const deadline = Date.now() + 900000;
let wait = resuming ? 0 : 5000;
let retryWait = 5000;
while (task.status === "queued" || task.status === "running") {
  if (Date.now() + wait >= deadline) throw new Error(`Wait limit reached; rerun with ACE_TASK_ID=${taskId}. Do not resubmit`);
  await new Promise(resolve => setTimeout(resolve, wait));
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error(`Wait limit reached; rerun with ACE_TASK_ID=${taskId}. Do not resubmit`);
  let r, text;
  try {
    r = await fetch(`${BASE}/v1/tasks/${taskId}`, {
      headers, signal: AbortSignal.timeout(Math.min(30000, remaining)),
    });
    text = await r.text();
  } catch {
    wait = retryWait;
    retryWait = Math.min(retryWait * 2, 60000);
    continue;
  }
  if (r.status === 429 || r.status >= 500) {
    let error = {};
    try { error = JSON.parse(text).error || {}; } catch {}
    if (error.retryable === false) throw new Error(`HTTP ${r.status}: ${text}`);
    const after = error.retry_after_sec;
    wait = typeof after === "number" && Number.isFinite(after) && after > 0
      ? after * 1000 : retryWait;
    retryWait = Math.min(retryWait * 2, 60000);
    continue;
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${text}`);
  task = JSON.parse(text);
  wait = 5000;
  retryWait = 5000;
}
if (task.status !== "succeeded") throw new Error(JSON.stringify(task.error || task));
const result = task.result;
await writeFile("result.json", JSON.stringify(result, null, 2), "utf8");

// Signed download links need no API key. Save results before they expire.
if (result.melody_mid_url) {
  const file = await checked(result.melody_mid_url);
  await writeFile("melody.mid", Buffer.from(await file.arrayBuffer()));
} else console.log("No melody.mid returned; see result.json");
if (result.full_mid_url) {
  const file = await checked(result.full_mid_url);
  await writeFile("full.mid", Buffer.from(await file.arrayBuffer()));
} else console.log("No full.mid returned; see result.json");
console.log("Saved results in the current directory");
```

### Shell

```bash
#!/usr/bin/env bash
# Requires Bash, curl 7.76+, jq and uuidgen.
# Set ACE_API_KEY, save as example.sh, then run: bash example.sh
set -euo pipefail
: "${ACE_API_KEY:?Set ACE_API_KEY first}"
BASE="${ACE_API_BASE_URL:-https://api.acemusic.ai}"
BASE="${BASE%/}"
# Resume a printed task with ACE_TASK_ID (no upload or submission).
# If the submission response was lost, reuse ACE_IDEMPOTENCY_KEY and the identical body
# within 24 hours. For audio workflows also reuse the printed ACE_AUDIO_URL.
# Uploads ignore idempotency keys; a lost upload response may mean another upload charge.
# After task failure: retryable=true allows a new task with a new key; otherwise fix the input.
# Clear ACE_TASK_ID when intentionally starting a new task.
IDEMPOTENCY_KEY="${ACE_IDEMPOTENCY_KEY:-$(uuidgen)}"
printf 'Idempotency-Key: %s\n' "$IDEMPOTENCY_KEY"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

TASK_ID="${ACE_TASK_ID:-}"
AUDIO_URL="${ACE_AUDIO_URL:-}"
RESUMING=0
if [[ -n "$TASK_ID" ]]; then
  RESUMING=1
  jq -n --arg id "$TASK_ID" '{task_id: $id, status: "queued"}' > "$WORK/task.json"
else
  if [[ -z "$AUDIO_URL" ]]; then
    # Upload the local file first; uploading is a separate paid request.
    curl --fail-with-body --silent --show-error --max-time 300 \
      -H "Authorization: Bearer $ACE_API_KEY" -F "file=@song.mp3" \
      "$BASE/v1/uploads" > "$WORK/upload.json"
    AUDIO_URL=$(jq -er '.url' "$WORK/upload.json")

  fi
  printf 'Audio URL: %s\n' "$AUDIO_URL"
  jq -n --arg url "$AUDIO_URL" '{capability: "score_transcribe", params: {audio_url: $url}}' > "$WORK/body.json"

  # Submit exactly one task; retain the printed key and task ID if interrupted.
  curl --fail-with-body --silent --show-error --max-time 120 \
    -H "Authorization: Bearer $ACE_API_KEY" -H "Content-Type: application/json" \
    -H "Idempotency-Key: $IDEMPOTENCY_KEY" --data-binary "@$WORK/body.json" \
    "$BASE/v1/tasks" > "$WORK/task.json"
  TASK_ID=$(jq -er '.task_id' "$WORK/task.json")

fi
printf 'Task: %s\n' "$TASK_ID"
# This 15-minute wait is a sample-script limit, not an API task limit.
DEADLINE=$((SECONDS + 900))
WAIT=5
RETRY_WAIT=5
if [[ "$RESUMING" == 1 ]]; then WAIT=0; fi
while true; do
  STATUS=$(jq -er '.status' "$WORK/task.json")
  case "$STATUS" in
    succeeded) break ;;
    queued|running) ;;
    *) jq '.error // .' "$WORK/task.json" >&2; exit 1 ;;
  esac
  if (( SECONDS + WAIT >= DEADLINE )); then
    echo "Wait limit reached; rerun with ACE_TASK_ID=$TASK_ID. Do not resubmit" >&2; exit 1
  fi
  sleep "$WAIT"
  REMAINING=$((DEADLINE - SECONDS))
  if (( REMAINING <= 0 )); then
    echo "Wait limit reached; rerun with ACE_TASK_ID=$TASK_ID. Do not resubmit" >&2; exit 1
  fi
  TIMEOUT=$(( REMAINING < 30 ? REMAINING : 30 ))
  rm -f "$WORK/poll.json" # Never read an earlier response after a network failure.
  HTTP=$(curl --silent --show-error --max-time "$TIMEOUT" -o "$WORK/poll.json" -w '%{http_code}' \
    -H "Authorization: Bearer $ACE_API_KEY" "$BASE/v1/tasks/$TASK_ID") || HTTP=000
  if [[ "$HTTP" == 000 || "$HTTP" == 429 || "$HTTP" == 5* ]]; then
    AFTER=""
    if [[ "$HTTP" != 000 ]]; then
      if jq -e '.error.retryable == false' "$WORK/poll.json" >/dev/null 2>&1; then
        cat "$WORK/poll.json" >&2; exit 1
      fi
      AFTER=$(jq -r '.error.retry_after_sec | select(type == "number") | select(. > 0 and . < 1e308) | ceil' "$WORK/poll.json" 2>/dev/null || true)
    fi
    if [[ -n "$AFTER" ]]; then WAIT="$AFTER";
    else WAIT="$RETRY_WAIT"; fi
    RETRY_WAIT=$(( RETRY_WAIT * 2 > 60 ? 60 : RETRY_WAIT * 2 ))
    continue
  fi
  if [[ "$HTTP" != 2* ]]; then cat "$WORK/poll.json" >&2; exit 1; fi
  mv "$WORK/poll.json" "$WORK/task.json"
  WAIT=5
  RETRY_WAIT=5
done
jq '.result' "$WORK/task.json" > result.json

# Signed download links need no API key. Save results before they expire.
URL=$(jq -r '.melody_mid_url // empty' result.json)
if [[ -n "$URL" ]]; then
  curl --fail-with-body --silent --show-error --max-time 300 -L -o "melody.mid" "$URL"
else echo "No melody.mid returned; see result.json"; fi
URL=$(jq -r '.full_mid_url // empty' result.json)
if [[ -n "$URL" ]]; then
  curl --fail-with-body --silent --show-error --max-time 300 -L -o "full.mid" "$URL"
else echo "No full.mid returned; see result.json"; fi
echo "Saved results in the current directory"
```

These examples submit at most one task and wait up to 15 minutes. This is a script wait limit, not an API processing limit; reaching it does not cancel the task.

Resume a known task with `ACE_TASK_ID`; this skips both upload and submission. If a submission response was lost, reuse the printed `ACE_IDEMPOTENCY_KEY` and the identical request body within 24 hours of the original submission. For audio workflows, also set `ACE_AUDIO_URL` to the printed upload URL so the script does not upload again. Uploaded URLs are valid for 7 days unless deleted. Uploads do not support idempotency: if the upload response itself was lost, uploading again may incur another charge. After a task fails, check `error.retryable`: if true, a new attempt needs a new key; if false, first fix the parameters or file. Clear `ACE_TASK_ID` when intentionally creating a new task. See [Errors and retries](https://acemusic.ai/api-docs/errors/).

For the complete format of `abc`, `chords` and `keys`, including two-voice scores, Harte labels, inversions and parsing examples, see [ABC notation, chords and keys](https://acemusic.ai/api-docs/score-format/).

**Result (`result` when `status` is `succeeded`)**

```json
{
  "bpm": 92,
  "beats": [0.05, 0.38, 0.71, 1.04],
  "downbeats": [0.05, 1.97, 3.89],
  "chords": [{ "start": 0.38, "end": 1.88, "chord": "E:maj7" }],
  "keys": [{ "start": 0.0, "end": 179.5, "key": "C#:minor" }],
  "structures": [{ "start": 0.0, "end": 21.4, "structure": "intro" }],
  "abc": "X:1\nT:...",
  "abc_melody": "X:1\nT:...",
  "melody_mid_url": "https://api.acemusic.ai/v1/dl/ae5x4dm2drpu…5vywi5p26ts7rlo6",
  "full_mid_url": "https://api.acemusic.ai/v1/dl/ae5x4dm2drpu…eo2qr6u5d5zb",
  "warnings": [],
  "expires_at": 1795684900
}
```

| Field | Description |
| --- | --- |
| `bpm` | Integer BPM. ⚠️ `0` when fewer than 2 beats were found — check before using it |
| `beats` | Time of **every beat** (seconds, ascending) |
| `downbeats` | Times of the first beat of each bar, a subset of `beats`. With a pickup, the first value is the start of that incomplete bar — don't take the gap between the first two values as the bar length |
| `chords[]` | Chord progression. `chord` uses colon notation such as `E:maj7`, `B:min7`, `Bb:maj`; for display, convert to the usual symbols (`C:maj` → `C`, `A:min` → `Am`, `B:min7` → `Bm7`). May be empty on very short or atonal audio |
| `keys[]` | Key regions such as `C#:minor`, `D:major`. May be empty |
| `structures[]` | Sections: `intro`, `verse`, `chorus`, `bridge`, `outro`, etc. May be empty |
| `abc` / `abc_melody` | ABC score text (the former includes chords) — the content itself, no download needed. ⚠️ **May be `null`** (for example with odd meters); check before using it — `warnings` then carries a note. The time signature is on the `M:` line at the top |
| `melody_mid_url` | Download link of the melody MIDI (**valid for 7 days, no API key needed**, sending one does no harm); `null` if none was produced |
| `full_mid_url` | Download link of the full MIDI (melody + chords + metronome), same as above; `null` if none was produced |
| `warnings` | Non-fatal notes; an empty array when there are none |
| `expires_at` | When the download links expire (Unix seconds), about 7 days after the task ends. Absent when neither MIDI was produced |

**Tracks in the two MIDI files** (look them up by track name, not by index):

| Track name | In which file | What it is |
| --- | --- | --- |
| (track 0, unnamed) | Both | Tempo / meter meta events only; always 120 BPM and 4/4, which are file defaults — use `bpm` for tempo and `abc` for meter |
| `Vocal Melody` | Both | Melody of the sung sections. Empty when no vocals were detected |
| `Ins Melody` | Both | Instrumental lead melody in intros, interludes and outros; never overlaps `Vocal Melody` |
| `Chords` | `full_mid_url` only | Block chords (polyphonic) |
| `Beats` | `full_mid_url` only | Metronome clicks, one per beat — not note data |

💡 Transcription is fast: results usually take 5–10 seconds (plus any queueing). Corrupt or undecodable audio makes the task `failed` with `error.retryable` set to `false`: submit a different file — resubmitting as is won't succeed.

Contact: api@acemusic.ai
