# Changelog

## 0.4.0 — 2026-12-05

The workbench moves inside DSH; the browser page becomes a fallback.

- **Client plugin**: `package.json` now declares `dsh.client` (`platform: web`, `immediately`) and `exports["./client"]`, so the host's client module system serves this package's bundle at `/plugins/dsh-ace-music/client.js`.
- **`lib/client.js`**: a hand-built bundle (`scripts/build-client.mjs`, `npm run build`) in the `window.__ModuleLoader__.load` shape. It registers an icon into `sidebar.panellist` (id `ace-music`) and the panel into the keyed `main` slot (same key), then mounts the existing workbench into a Shadow DOM so DSH's styles and ours cannot collide.
- **Host routes**: the host half registers three exact routes on `ctx.connection.fetch` — `POST /api/ace-music/rpc`, `GET /api/ace-music/audio` (Range supported, 302 to the public preview when there is no local file) and `GET /api/ace-music/img` (whitelisted cover proxy with a 6-hour cache). Same origin, no port, no CORS, key stays server-side. Registration is optional: on hosts without `connection` the plugin still loads and the browser workbench keeps working.
- **One UI, two mounts**: `web/app.js` is now `mount(root, api)`; the standalone page passes a `fetch` adapter, the panel passes the RPC adapter. Server logic moved to `src/handlers.js`, used by both the loopback server and the host routes.
- **`auto` now also falls back on entitlement errors**: REST returning `401` / `403` (ACE Music's API is invite-only, and a key can exist before its API permission is enabled) is treated like `402` — the same request re-runs over MCP with a note saying why. `400`-class parameter errors still fail fast.
- **Tests**: 16 cases — the client bundle contract (package id, `apply`/`inject`, sidebar id matching the `main` key, graceful degradation without `slots`) and the host routes (`state` round-trip through `/api/ace-music/rpc`, 404 semantics for unknown methods).

## 0.3.0 — 2026-12-04

REST API alongside MCP, plus a local workbench.

- **REST API channel** (`src/api.js`): `POST /v1/tasks` with an `Idempotency-Key`, 5-second polling with `retry_after_sec` backoff, multipart uploads, signed-link downloads, and errors classified by `status` / `error.type` / `error.retryable` so a `402` (no API balance) is never mistaken for a network failure.
- **Two balances, one switch**: `mode = api | mcp | auto`. `auto` submits over REST and, on `402 insufficient_credit`, re-runs the same request over MCP on subscription credits, saying so in the result.
- **New tools**: `acemusic_generate` (wait + save + file in the library), `acemusic_task`, `acemusic_tasks`, `acemusic_download`, `acemusic_library`, `acemusic_transcribe`, `acemusic_describe`, `acemusic_config`, `acemusic_ui`.
- **Workbench** (`web/`, served by `src/ui.js` at `127.0.0.1:8791`): chip-based prompt composer compiled into an English caption, lyrics editor with section tags, REST/MCP/auto switch, live task progress, in-place playback, a local library with covers, and an MCP online library (`list_songs`) for previews. Apple-style dark UI, zero dependencies, no build step, native JS.
- **Library** (`~/.dsh/ace-music/library.json`): saved songs with paths, duration, price and cover. Free-plan MCP songs are kept as bookmarks with page and preview links, because `download_song` is paid-plan only.
- **Key handling**: the API key is stored in `~/.dsh/ace-music/config.json` (`0600`), used server-side only; tools and the browser see `acem_live_…itRA` style masks. `ACE_API_KEY` / `ACE_API_BASE_URL` override per process.
- **Standalone script**: `scripts/gen-song.mjs` runs the whole submit → poll → download loop without DSH (`node scripts/gen-song.mjs --style "…" --lyrics-file lyrics.txt --out out/song`).
- **Testability**: `src/define-tool.js` is a `defineTool` fallback for non-DSH runtimes, so `index.js` loads in plain Node; `test/plugin.test.mjs` asserts all fifteen tools register and that the config tool never prints the key. 11 tests total.

## 0.2.0 — 2026-11-18

MusicXML support: write the score in MusicXML, deliver it as ABC.

- New `src/musicxml.js`: a dependency-free MusicXML parser plus a converter to ACE's ABC dialect. Handles `<divisions>`/`<duration>` unit maths (falling back to `L:1/32` when a duration does not divide evenly), `<alter>` accidentals, `<chord/>` stacks (top note wins), `<harmony>` chord symbols, `<rehearsal>` section markers, and ties produced when a value has to be split into lengths ACE accepts.
- New `acemusic_score` tool, so a model can turn `.musicxml`/`.xml` text or a local file into the exact ABC `create_song` wants.
- Section markers are emitted as `% <name>` with the same count and order as the lyrics' `[section]` tags — ACE rejects a score otherwise (`score_invalid`, nothing charged).
- `docs/musicxml.md`: the contract, the minimal element subset an agent needs, the conversion table, a pre-flight checklist, and the traps met in practice.
- Tests (`npm test`, 8 cases): octave/accidental mapping, key signatures, unit splitting, XML parsing, the W3C hello-world score, section ordering, lyric extraction, and rejection of non-MusicXML input. Tests live in `test/` and are not shipped in the npm tarball.
- Measured on the reference piece (46 bars, 72 BPM, D minor female choir on `acemusic-v1.1`): section structure, the dynamic arc and an a cappella bridge all survived conversion — the bridge's low band measured 1.4% against 5–9% elsewhere, and the rendered length (157–160 s) matched the score's 153 s.

## 0.1.0 — 2026-11-18

First public release.

- OAuth sign-in for `acemusic.ai/mcp` (dynamic client registration, PKCE S256, loopback callback, authorization-code exchange and refresh-token renewal). Fills the gap left by `@deepseek-ai/dsh-mcp-client`, whose transport only carries static headers and therefore cannot answer the server's `401` + `WWW-Authenticate` challenge.
- Bridges the remote server's ten tools to native DSH tools: `create_song`, `continue_score`, `upload_audio`, `get_skill`, `get_song`, `list_songs`, `download_song`, `show_songs`, `show_upgrade`, `get_account`.
- Management tools: `acemusic_login`, `acemusic_status`, `acemusic_logout`, `acemusic_tools`, plus `acemusic_call` as a raw escape hatch.
- Zero runtime dependencies: a small JSON-RPC client over `fetch` handling both `application/json` and `text/event-stream` responses, with `Mcp-Session-Id` continuity.
- Tokens stored at `~/.dsh/ace-music/credentials.json` (mode `0600`), refreshed automatically; `ACE_MUSIC_PORT` overrides the callback port.
- Bundled ACE Music's four published writing guides (`lyrics`, `cover`, `mashup`, `score-format`) under `docs/skills/`, cached from the official `get_skill` tool. `acemusic_get_skill` now answers from the local copy first, so a model can read the section-tag, parentheses-cue and score rules without a network round trip; the reply names the fallback for fetching the live version.
- Bundle patch (`cordis.patch.yml`) so `dsh plugin add` and the plugin market can install it without extra configuration.