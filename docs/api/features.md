# Features and models

> Compare supported capabilities, models, inputs and outputs.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

See [API pricing](https://acemusic.ai/api-docs/pricing/) for current rates. Each task reports its price in `price_usd`.

| Feature | Models | Billing unit | Per request |
| --- | --- | --- | --- |
| **song_generate** (song generation) | `acemusic1.0`<br>`acemusic1.1-preview` | song | A full song, up to 360 seconds |
| **score_transcribe** (transcription) | — | request | One audio file (≤ 64 MB, ≤ 480 seconds) |
| **song_describe** (style description and lyrics) | — | request | One audio file (≤ 64 MB, ≤ 480 seconds) |
| **upload** | — | request | One audio file (≤ 64 MB, ≤ 480 seconds) |

ACE-Step is not available through the ACE Music API.

Which features you can use is determined by the ACE Music console; a feature that isn't enabled returns `403` (`error.code` = `model_not_enabled`).

**Which model?**

|  | `acemusic1.0` | `acemusic1.1-preview` |
| --- | --- | --- |
| Positioning | Stable | Preview |
| Generating from a score (`abc`) | Not supported | Supported (see [Generate a song](https://acemusic.ai/api-docs/song-generation/)) |

Contact: api@acemusic.ai
