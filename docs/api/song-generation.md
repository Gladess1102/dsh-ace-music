# Generate a song

> Generate a song from style instructions and lyrics, or an ABC score with ACE Music v1.1 Preview.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

Want to create a new version of an existing song? Follow [Create a cover song](https://acemusic.ai/api-docs/cover-song/) for the complete upload, transcription and generation workflow.

Generate a full song with vocals from a style description plus lyrics.

```http
POST /v1/tasks
```

**Request body**

```json
{
  "capability": "song_generate",
  "params": { ... }
}
```

**`params`**

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `model` | string | ✅ | `acemusic1.0` or `acemusic1.1-preview` |
| `caption` | string | ✅ | Style description, up to 2,000 characters; **English works best**. Name the genre, mood, lead instruments, and the vocal's gender and delivery, e.g. `"Upbeat 80s synth pop, bright female vocal, punchy drums"`. Desired tempo or key go here too (soft hints) |
| `lyrics` | string |  | Lyrics, up to 5,000 characters. Use section tags such as `[Verse]` `[Chorus]` `[Bridge]`, one line per sung line. Omit (or leave blank) for an instrumental |
| `instrumental` | boolean |  | `true` = instrumental (lyrics, if any, are not sung). Default `false`; without lyrics the song is always instrumental, even with `false` |
| `duration_sec` | number |  | Target length, 30–360 seconds. Decimal values are rounded to whole seconds. If omitted the model decides from the lyrics, up to 360 seconds: a longer song is cut to 360 seconds with a 3-second fade-out (noted in `warnings`). **Set it yourself for long lyrics**, or the song may end before all of them are sung. When set, the song may run a few seconds longer; the actual length is `songs[].duration_sec` |
| `formats` | array |  | Which formats: `mp3` (192 kbps, always included), `wav` (48 kHz / 16-bit lossless), `flac` (lossless, about half the size of wav). E.g. `["mp3", "wav"]`; omit for mp3 only |
| `abc` | string or null |  | An ABC score, at most 200 KB in UTF-8. When given, the song follows this score; **`acemusic1.1-preview` only** (`acemusic1.0` returns `400`). How to write it, with an example: [Generating from a score](https://acemusic.ai/api-docs/song-generation/) below |

Each request generates exactly 1 song; to get several, submit several requests (they can run at the same time, within the concurrency cap in [Rate limits](https://acemusic.ai/api-docs/rate-limits/)).

## Complete example

Choose a language. Each example completes the same workflow and saves the results in the current directory. Set `ACE_API_KEY` before running it; see the first lines of each example for requirements.

The example saves `result.json` and MP3 and WAV audio, when available.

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
    # Submit exactly one task. Do not automatically resubmit on failure.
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
url = result["songs"][0].get("audio_url")
if url:
    audio = requests.get(url, timeout=300)
    audio.raise_for_status()
    Path("song.mp3").write_bytes(audio.content)
else:
    print("No song.mp3 returned; see result.json")
url = result["songs"][0].get("wav_url")
if url:
    audio = requests.get(url, timeout=300)
    audio.raise_for_status()
    Path("song.wav").write_bytes(audio.content)
else:
    print("No song.wav returned; see result.json")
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
  // Submit exactly one task. Do not automatically resubmit on failure.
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
if (result.songs[0].audio_url) {
  const file = await checked(result.songs[0].audio_url);
  await writeFile("song.mp3", Buffer.from(await file.arrayBuffer()));
} else console.log("No song.mp3 returned; see result.json");
if (result.songs[0].wav_url) {
  const file = await checked(result.songs[0].wav_url);
  await writeFile("song.wav", Buffer.from(await file.arrayBuffer()));
} else console.log("No song.wav returned; see result.json");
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
  cat > "$WORK/body.json" <<'JSON'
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
URL=$(jq -r '.songs[0].audio_url // empty' result.json)
if [[ -n "$URL" ]]; then
  curl --fail-with-body --silent --show-error --max-time 300 -L -o "song.mp3" "$URL"
else echo "No song.mp3 returned; see result.json"; fi
URL=$(jq -r '.songs[0].wav_url // empty' result.json)
if [[ -n "$URL" ]]; then
  curl --fail-with-body --silent --show-error --max-time 300 -L -o "song.wav" "$URL"
else echo "No song.wav returned; see result.json"; fi
echo "Saved results in the current directory"
```

These examples submit at most one task and wait up to 15 minutes. This is a script wait limit, not an API processing limit; reaching it does not cancel the task.

Resume a known task with `ACE_TASK_ID`; this skips both upload and submission. If a submission response was lost, reuse the printed `ACE_IDEMPOTENCY_KEY` and the identical request body within 24 hours of the original submission. For audio workflows, also set `ACE_AUDIO_URL` to the printed upload URL so the script does not upload again. Uploaded URLs are valid for 7 days unless deleted. Uploads do not support idempotency: if the upload response itself was lost, uploading again may incur another charge. After a task fails, check `error.retryable`: if true, a new attempt needs a new key; if false, first fix the parameters or file. Clear `ACE_TASK_ID` when intentionally creating a new task. See [Errors and retries](https://acemusic.ai/api-docs/errors/).

**Accepted (`202`)**

| Field | Description |
| --- | --- |
| `task_id` | Task id (`t_` + 32 hex digits) |
| `status` | `queued` |
| `price_usd` | USD decimal string (2–6 decimal places). This task's price (held): the unit price of the chosen model |

**Result (`GET /v1/tasks/{task_id}` with `status` `succeeded`)**

Amounts in the response examples below are illustrative. Use the returned `price_usd` for each task; see [API pricing](https://acemusic.ai/api-docs/pricing/) for current rates.

```json
{
  "task_id": "t_8f2c1a7e9b3d4c5f8a6e2b1d0c9f7e3a",
  "capability": "song_generate",
  "status": "succeeded",
  "created_at": 1795080000,
  "price_usd": "0.15",
  "result": {
    "songs": [
      {
        "audio_url": "https://api.acemusic.ai/v1/dl/aghsygt6tm6uyx4knyvr2de7py5g…",
        "wav_url": "https://api.acemusic.ai/v1/dl/aghsygt6tm6uyx4knyvr2de7py5h…",
        "flac_url": null,
        "duration_sec": 151.2
      }
    ],
    "warnings": [],
    "expires_at": 1795684900
  },
  "error": null
}
```

**`result` fields**

| Field | Description |
| --- | --- |
| `songs[]` | The generated song — always exactly 1 entry (kept as an array) |
| `songs[].audio_url` | The mp3's download link: **valid for 7 days, no API key needed** (sending one does no harm). In the rare case the mp3 couldn't be produced, this is a wav instead (noted in `warnings`) |
| `songs[].wav_url` / `flac_url` | Same as above; present only if requested in `formats` — `null` if not requested, or if it couldn't be produced this time (the latter is noted in `warnings`) |
| `songs[].duration_sec` | Actual length (seconds) |
| `warnings` | Non-fatal notes (e.g. the song was cut at 360 seconds, or a requested format couldn't be produced this time); an empty array when there are none |
| `expires_at` | When the download links expire (Unix seconds), about 7 days after the task ends; expired links return `410` |

**Common mistakes**

```text
// ✘ Wrong: there is no num_songs parameter — each request generates exactly 1 song (submit one request per song) → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.0", "caption": "Dreamy synthwave, airy female vocal", "num_songs": 2 }
}
```

```text
// ✘ Wrong: duration_sec over 360 seconds → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.0", "caption": "Epic orchestral rock, powerful male vocal", "duration_sec": 600 }
}
```

💡 **Three tips for a good caption**: ① genre + era (`90s R&B`); ② the vocal (`soft female vocal`, `raspy male vocal`); ③ 1–3 signature instruments. This works far better than piling up adjectives.

### Generating from a score (abc, acemusic1.1-preview only)

For the two-voice notation, notes, ties and chord symbols, see [ABC notation, chords and keys](https://acemusic.ai/api-docs/score-format/). The generation input requirements and limits below still apply.

If you have a melody and chords, write them as an ABC score and pass it as `abc`; the model generates the whole song following that score: with both melody and chords in the score, both are followed; with only a melody, the model adds the chords; with only chords, the model composes the melody. `acemusic1.0` doesn't take a score.

Write the score this way (the example below does):

- **Header**: `X:`, `T:`, `M:` (time signature, e.g. `4/4`), `L:` (unit note length, e.g. `1/8`), `Q:` (tempo, e.g. `1/4=90`), two voice declarations `V: Vocal` and `V: Ins`, and finally `K:` (key, e.g. `C`, `Am`), in that order. One per line, none may be left out (without `M:` or `L:` the submission gets a `400`: no task is created, nothing is charged).
- **Two voices**: `V: Vocal` is the vocal melody, `V: Ins` the instrumental melody. In the body, write a `V: Vocal` line followed by its bars, then a `V: Ins` line followed by its bars, alternating block by block. Both voices need the same number of bars; write rests where a voice doesn't play. Each voice has at most 2,000 bars (a whole-bar rest `Z` counts as the bars it stands for); a normal song needs a few hundred.
- **Sections**: each section starts with a `% name` line (e.g. `% verse`, `% chorus`); within a section both voices have the same number of bars.
- **Every bar fills its time signature exactly**: the lengths of the notes and rests in a bar must add up to exactly one bar (8 with `M:4/4` and `L:1/8`). A note is a pitch letter plus a length number (e.g. `A2`, `c4`, optionally with `^` `=` `_` accidentals, `,` `'` octave marks, and a `-` tie); a rest is `z` (e.g. `z2`); a whole-bar rest is `Z`, several in a row like `Z4` (the number after `Z` counts bars of rest, not beats; at most 1,000 each and 4,000 in the whole score — split a very long rest into several); a chord goes in quotes before the note (e.g. `"Am"`). Every line ends with a bar line `|`. Triplets, decorations, slash lengths (e.g. `A/2`), simultaneous notes like `[CEG]` and repeat signs are not supported.
- **Send the whole song's lyrics**: the score carries the melody but no words; the lyrics are sung in order from the first sung note on, so `lyrics` should be the whole song's lyrics, with sections matching the score.

Keep the score's length (from its bars, time signature and `Q:`) within 360 seconds: a longer score isn't guaranteed to be followed, and the song is at most 360 seconds anyway. `duration_sec` can be left out (the model decides the length, usually close to the score's when there are lyrics); when set, it decides the length, and whatever runs past the score is continued by the model.

A complete request body (`POST /v1/tasks`; this example comes out at about 30 seconds):

```json
{
  "capability": "song_generate",
  "params": {
    "model": "acemusic1.1-preview",
    "caption": "Gentle acoustic folk, warm male vocal, fingerpicked guitar, soft strings",
    "lyrics": "[Verse]\nThe river knows my name\nIt carries every flame\n[Chorus]\nHold on, hold on\nTill the night is gone",
    "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% intro\nV: Vocal\n\"C\"z8|\"G\"z8|\nV: Ins\nc2e2g2e2|B2d2g2d2|\n% verse\nV: Vocal\n\"C\"z2E2G2A2|\"F\"A2G2E4|\"Am\"z2E2G2A2|\"G\"B2A2G4|\nV: Ins\nZ4|\n% chorus\nV: Vocal\n\"F\"c4A4|\"G\"B4G4|\"Am\"z2c2B2A2|\"G\"A2G4z2|\nV: Ins\nZ4|\n% outro\nV: Vocal\n\"C\"z8|\"C\"z8|\nV: Ins\nc2G2E2C2|C8|\n"
  }
}
```

The `abc` above, with each `\n` turned into a line break:

```text
X:1
T:
M:4/4
L:1/8
Q:1/4=90
V: Vocal
V: Ins
K:C
% intro
V: Vocal
"C"z8|"G"z8|
V: Ins
c2e2g2e2|B2d2g2d2|
% verse
V: Vocal
"C"z2E2G2A2|"F"A2G2E4|"Am"z2E2G2A2|"G"B2A2G4|
V: Ins
Z4|
% chorus
V: Vocal
"F"c4A4|"G"B4G4|"Am"z2c2B2A2|"G"A2G4z2|
V: Ins
Z4|
% outro
V: Vocal
"C"z8|"C"z8|
V: Ins
c2G2E2C2|C8|
```

**When the score has a problem**: the submission still returns `202`; a few seconds later the task shows `failed` (`error.type` `invalid_request`, `retryable` `false`), **not charged**. `error.message` names **the line of the score** and the problem (lines are counted from the first line of `abc`, blank lines included); fix it and resubmit. The common ones:

| What `message` says | How to fix |
| --- | --- |
| abc line N: the lengths in this bar add up to 6 units (…), but the time signature needs exactly 8… | Fill that bar up, padding with a rest `z` |
| abc line N: this line doesn't end with a bar line \|… | Add `\|` at the end of the line |
| abc line N: the bar contains unsupported notation… | Remove triplets, decorations, slash lengths and the like |
| …V: Vocal and V: Ins have different total numbers of bars… (or …where a section (a line starting with %) begins, V: Vocal and V: Ins have different numbers of bars…) | Write rests where a voice doesn't play, so both voices have the same number of bars |
| …the Q: header is missing…, …the voice declarations in the header can only be V: Vocal and V: Ins…, and the like | Write the header as in item 1 above |
| (`400` at submission) The abc header is missing M: (…) / L: (…)… | Add it as in item 1 above (`M:` is the time signature, `L:` the unit note length) |
| (`400` at submission) abc line N: the number after a whole-bar rest Z is too large… | The number after `Z` counts bars of rest (not beats); split a very long rest into several, each at most 1,000, 4,000 in total |
| (`400` at submission) abc line N: voice V: Vocal (or V: Ins) already has … bars up to this line…, over the limit of 2,000 bars per voice… | A normal song has a few hundred bars per voice: check whether a section was pasted many times, or whether the time signature or `L:` makes each bar too short |
| The score or the lyrics are too long, so the song couldn't be generated in full… | Shorten the score (e.g. drop repeated sections) or the lyrics |

A header without `M:` or `L:` is rejected at submission (no task is created, nothing is charged):

```text
// ✘ Wrong: the header lacks L: (unit note length) → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.1-preview", "caption": "Gentle acoustic folk, warm male vocal", "lyrics": "[Verse]\nThe river knows my name", "abc": "X:1\nT:\nM:4/4\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% verse\nV: Vocal\n\"C\"z2E2G2A2|\nV: Ins\nZ|\n" }
}
```

A whole-bar rest `Z` with too large a number is also rejected at submission:

```text
// ✘ Wrong: the number after Z is over 1,000 (Z2000 = 2000 bars of rest) → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.1-preview", "caption": "Gentle acoustic folk, warm male vocal", "lyrics": "[Verse]\nThe river knows my name", "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% verse\nV: Vocal\n\"C\"z2E2G2A2|Z2000|\nV: Ins\nc8|Z2000|\n" }
}
```

A voice with more than 2,000 bars is also rejected at submission:

```text
// ✘ Wrong: V: Vocal has 2001 bars in all (Z1000 counts as 1000 bars), over 2,000 per voice → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.1-preview", "caption": "Gentle acoustic folk, warm male vocal", "lyrics": "[Verse]\nThe river knows my name", "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n% verse\nV: Vocal\n\"C\"z2E2G2A2|Z1000|Z1000|\nV: Ins\nc8|Z1000|Z1000|\n" }
}
```

`acemusic1.0` doesn't take a score:

```text
// ✘ Wrong: abc (generating from a score) is acemusic1.1-preview only; acemusic1.0 with it → 400
{
  "capability": "song_generate",
  "params": { "model": "acemusic1.0", "caption": "Gentle acoustic folk, warm male vocal", "abc": "X:1\nT:\nM:4/4\nL:1/8\nQ:1/4=90\nV: Vocal\nV: Ins\nK:C\n…" }
}
```

Contact: api@acemusic.ai
