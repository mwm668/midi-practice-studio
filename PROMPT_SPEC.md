# Gemini Sheet Music & Drum Tab -> JSON Specification

Use this prompt and specification when giving Gemini an image (photo or screenshot) of sheet music or a drum tab. Copy the **Prompt Template** below, attach your image, and paste the resulting JSON into the app's **Library -> Paste JSON** modal.

---

## Prompt Template for Gemini

> Please transcribe the attached sheet music / drum tab image into the exact JSON format specified below.
>
> Rules:
> 1. Output **only valid JSON** (no markdown fences or commentary if possible, or a single ```json block).
> 2. Use `"instrument": "drums"` for drum notation/tabs, or `"instrument": "keyboard"` for piano/keyboard sheet music.
> 3. `beat` is **1-indexed** within each measure (`1.0` = beat 1, `1.5` = "and" of beat 1, `1.25` / `1.75` for 16th notes, `1.333` / `1.667` for triplets).
> 4. `duration` uses VexFlow codes: `"w"` (whole), `"h"` (half), `"q"` (quarter), `"8"` (eighth), `"16"` (sixteenth). Append `"."` for dotted notes (e.g. `"q."`, `"8."`). Add `"rest": true` for rests (with `"notes": []`).
> 5. For **drums**, use only these note tokens:
>    - `"kick"` (bass drum)
>    - `"snare"` (snare drum)
>    - `"snare_rim"` (cross-stick / rimshot)
>    - `"hihat_closed"` (closed hi-hat)
>    - `"hihat_open"` (open hi-hat)
>    - `"hihat_pedal"` (foot hi-hat)
>    - `"tom_high"` (high / rack tom 1)
>    - `"tom_mid"` (mid / rack tom 2)
>    - `"tom_low"` (floor tom)
>    - `"crash"` (crash cymbal)
>    - `"ride"` (ride cymbal)
> 6. For **keyboard**, use scientific pitch notation with sharps/flats, e.g. `"C4"`, `"F#4"`, `"Bb3"` (`C4` = Middle C).
>    - Set `"staves": ["treble", "bass"]` for grand staff, or `["treble"]` / `["bass"]` for single staff.
>    - Put treble notes in `"treble": [...]` and bass notes in `"bass": [...]` for each measure.
>
> Target JSON Schema:
> ```json
> {
>   "version": 1,
>   "title": "Piece Title",
>   "instrument": "drums | keyboard",
>   "bpm": 100,
>   "timeSignature": "4/4",
>   "staves": ["treble", "bass"],
>   "measures": [
>     {
>       "number": 1,
>       "events": [
>         { "beat": 1.0, "duration": "8", "notes": ["kick", "hihat_closed"] }
>       ],
>       "treble": [
>         { "beat": 1.0, "duration": "q", "notes": ["C4", "E4"] }
>       ],
>       "bass": [
>         { "beat": 1.0, "duration": "h", "notes": ["C3"] }
>       ]
>     }
>   ]
> }
> ```
> *(Note: Use `"events"` for `drums`; use `"treble"` / `"bass"` for `keyboard`.)*
