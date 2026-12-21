# HM-STUDIO-QA-02 — Live Studio Composer QA Record (#305)

- **Issue:** [#305](https://github.com/leejpjack-hue/fight-motion-kit/issues/305) (`[SIGNED] HM-STUDIO-QA-02 Studio composer: live QA of empty composer → edit → exported film on desktop and phone`)
- **Base tip tested:** `defa017` (`origin/main`, after PR #313)
- **QA date (UTC):** `2026-12-21T02:48:49Z`
- **Runner:** Antigravity (Playwright Chromium headless, Desktop `1440×900` + Phone `390×844` touch/mobile)
- **Code changes:** None (QA record and runtime capscreens only; `public/ui/*` untouched)
- **Console / page errors:** `0` across Desktop and Phone

## Result Summary Table

| # | Acceptance Check | Desktop (`1440×900`) | Phone (`390×844`) | Evidence / Measured Details |
|---|---|---|---|---|
| 1 | **Empty path** (`No clips yet`, `No stand-in art is invented.`, `Open AI Motion HTML`, `Load 5s starter fight`, `Import images`) | **PASS** | **PASS** | All 3 recovery actions verified from `#newProject` blank stage (`0px` horizontal overflow). Used skill-authored `qa-305-authored.html` (3 beats, `1.50s`) via `#emptyOpenHtml`. (`d-01`, `d-02`, `m-01`, `m-02`) |
| 2 | **AI Motion HTML round trip** (open → edit timing, camera, FX, caption → export Playable HTML → blank → reopen) | **PASS** | **PASS** | Desktop: 3/3 beats edited (`0.75s eye_push hit_orange "CLASH ONE!" slam`, `0.65s whip_A_to_B hitstop_2f "COUNTER!" clean_bar`, `0.60s low_dive_under speed_lines "FINISH!" impact_hit`) → **exact 100% lossless match** on reopen. Phone: 2/2 edited beats (`0.70s eye_orbit fist_pressure "PHONE HIT!" slam`, `0.60s dutch_snap hitstop_2f "SNAP!" clean_bar`) → **exact 100% lossless match**. (`d-03`, `d-04`, `m-03`) |
| 3a | **Export honesty — Playable video file** | **PASS** | **PASS** | Desktop: `qa-305-ai-three-beats.webm` (`587,315` B, EBML `1A45DFA3` WebM/VP9, `1280×720`, `30 fps` target / `22.0 fps` measured, `1.844s` file duration, `0/60` dropped frames). Phone: `qa-305-ai-three-beats.webm` (`691,023` B, EBML `1A45DFA3` WebM/VP9, `1280×720`, `54/54` frames). Matrix marks `data-universal-mp4="false"` and explicitly states *"MP4 is not universal. Alpha video is not offered."* (`d-05`, `d-06`, `m-04`) |
| 3b | **Export honesty — Frame sequence + timing JSON (`.zip`)** | **PASS** | **PASS** | Desktop: `qa-305-ai-three-beats-720p30-frames.zip` (`67.47 MB`, `60/60` exact `1280×720` PNGs `frames/000000.png`–`000059.png` + `timing.json` `duration_s=2, fps=30`). Phone (via `DEVELOPER EXPORTS → Frames · Timing pack` drawer): `65.04 MB`, `54/54` exact `1280×720` PNGs + `timing.json` (`duration_s=1.8, fps=30`). |
| 3c | **Export honesty — Local `ffmpeg` MP4 command execution** | **BLOCKED (env)** | **BLOCKED (env)** | Copied verbatim command: `ffmpeg -y -framerate 30 -start_number 0 -i frames/%06d.png -an -c:v libx264 -pix_fmt yuv420p -b:v 5000k -movflags +faststart -t 2.000 qa-305-ai-three-beats.mp4`. Frame `.zip` extracted cleanly (`60` PNGs), but this headless QA VM has no system `ffmpeg` (`exit 127: sh: 1: ffmpeg: not found`), and Playwright's bundled `ffmpeg-linux` (`n7.0.1-playwright-build-1011`) is compiled with `--disable-everything` (VP8/WebM only, no `libx264`/MP4 muxer, `exit 8`). Command syntax and frame-sequence inputs verified valid; MP4 transcode requires a host with `ffmpeg` + `libx264`. |
| 4 | **`<= 60s` Jack bar** (open AI Motion HTML → tweak 2–3 clips → trigger Export Video) | **PASS** (`22.77 s`) | **PASS** (`10.16 s`) | Measured end-to-end wall-clock from `#emptyOpenHtml` open through editing clips across studio rail views to `#exportDialog[open]`. Both well under `60s`. |
| 5 | **Desktop (`1440×900`) & Phone (`390×844`) navigation** | **PASS** | **PASS** | Verified via Desktop left studio rail (`Media`, `Preview`, `Timeline`, `Clip`, `QA`) and Phone bottom tab bar (`0px` horizontal overflow on empty & reopened states). |
| 6 | **No regressions (`daiyu-wang-five-seconds` + `#292` fail-closed missing assets)** | **PASS** | **PASS** | `public/shows/daiyu-wang-five-seconds.json` unchanged (`8` plates, `5.00s`, SHA-256 `3c3056be8d7baa5dab1682e60474121e7ab4877d2ee30c8958156741218ce6a4`). Opening an authored HTML missing `plates/MISSING_P01.png` triggers fail-closed `#stageMissingOverlay` (*"Missing or broken plate on Opening clash — no stand-in art generated"*) + `#stageMissingRelink`. (`d-07`) |

## Non-Blocking Observations (Potential Follow-Up Polish)

1. **Phone caption vs. stage label overlap (`m-03-edited-reopened.png`)**: At `390×844`, the bottom-left `P01 · Opening clash` pill (`.stage-label`) slightly overlaps the left edge of a bottom-centered caption (`PHONE HIT!`). Data round-trip is unaffected; hiding or shifting `.stage-label` when a clip has a caption would keep captions unobstructed on narrow screens.
2. **Export dialog on Phone (`m-04-export-receipt.png`)**: `Frame sequence + timing JSON` and `Timing pack` live inside the collapsed `DEVELOPER EXPORTS` (`Frames · Timing pack ▾`) drawer introduced in PR #311. Expanding it works cleanly and keeps primary exports (`Playable video file`, `Playable HTML`, `Current frame`) above the fold.
3. **Local `ffmpeg` binary on QA host**: System `ffmpeg` with `libx264` is absent on this QA VM, so Acceptance 3's local `ffmpeg` execution step is recorded as `BLOCKED (env)` while the `.zip` archive, PNG dimensions, `timing.json`, and command string are fully verified.

## Runtime Screenshots Attached

### Desktop (`1440×900`)
- `d-01-empty-stage.png` — Blank project dashed empty stage (`No clips yet`, `No stand-in art is invented.`)
- `d-02-ai-html-opened.png` — Skill-authored 3-beat AI Motion HTML opened from empty stage
- `d-03-edited-beats.png` — Beat 3 edited (`0.60s`, `low_dive_under`, `speed_lines`, `FINISH!`)
- `d-04-reopened-html.png` — Exported Playable HTML reopened after blank reset (Beat 1 `0.75s`, `eye_push`, `hit_orange`, `CLASH ONE!` intact)
- `d-05-export-dialog.png` — Export dialog showing `720p30`, WebM preferred, honest capability matrix (`MP4 is not universal`)
- `d-06-export-video-receipt.png` — Live WebM (`video/webm;codecs=vp9`) export receipt (`0/60` dropped frames)
- `d-07-missing-asset-fail-closed.png` — Fail-closed missing-plate overlay (`plates/MISSING_P01.png`, zero stand-in art, `Relink missing images…`)

### Phone (`390×844`)
- `m-01-empty-stage.png` — Mobile blank project dashed empty stage over bottom studio bar
- `m-02-ai-html-opened.png` — Skill-authored AI Motion HTML opened on phone (`Quick Pad` + bottom rail)
- `m-03-edited-reopened.png` — Exported Playable HTML reopened on phone (Beat 1 `0.70s`, `eye_orbit`, `fist_pressure`, `PHONE HIT!` intact)
- `m-04-export-receipt.png` — Mobile Export bottom-sheet showing live WebM (`video/webm;codecs=vp9`) export receipt (`0/54` dropped frames) & `DEVELOPER EXPORTS` drawer
