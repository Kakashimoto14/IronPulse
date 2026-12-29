# IronPulse Changelog

## v3.5.0 — 2026-12-29
- **Ecorché 3D Anatomy Tutor & Studio Floor Grid (`stage.js`, `moves.js`):** Upgraded the WebGL 1 fragment shader with high-contrast anatomical crimson muscle-fiber striations and pale tendon/fascia boundary blending on active muscles, 3-tier educational involvement highlighting (Primary crimson, Secondary burnt-amber, Stabilizer steel-blue), dark studio perspective floor grid, and full WebGL resource cleanup on unmount.
- **Data Reliability, Security & Android Notifications (`db.js`, `start.js`, `MainActivity.java`, `IronPulseBridge.java`, `RestTimerReceiver.java`, `BootReceiver.java`, `AndroidManifest.xml`, `index.html`):** Fixed one-way IndexedDB mirroring with rolling snapshots and automatic boot recovery, added FNV-1a checksummed backups, disabled universal WebView file URL access, added offline CSP, hardened GitHub OTA/APK download URL and redirect allowlists, added runtime `POST_NOTIFICATIONS` permission and exact-alarm fallback controls, switched `RestTimerReceiver` to monochrome `ic_mark`, and added `BootReceiver` for reboot/app-update rest-timer restoration.
- **Pro Bodybuilding Coaching Engine & Arm-Wrestling Mode (`coach.js`, `exercises.js`, `plan.js`, `setup.js`):** Expanded to 10 goals, 8 splits (including Arnold, Bro, Torso/Limbs, Upper/Lower + Specialization), 5 experience tiers, 37 sub-muscle targets mapped cleanly onto the 20 3D mesh regions, configurable fractional secondary-set accounting with Min/Productive/Caution bands, expanded Arm-Wrestling exercises with tendon safety guardrails, daily Readiness check-ins with conservative pain warnings, and a data-grounded Smart Coach Q&A sheet.
- **Filipino Nutrition & Meal Planner (`foods.js`, `nutrition.js`, `food.js`):** Added 20 practical Filipino carinderia & budget protein staples (Inasal, Tapsilog, Daing na Bangus, Tortang Talong, Tokwa't Baboy, Monggo, Century Tuna, Sardines, Saba, Kamote, Taho, etc.), 3 Pinoy meal templates, offline grocery list builder, and strict under-18 calorie safety guardrails.
- **QA & Release Integrity (`scripts/qa-check.js`, `version.json`, `assets/www/version.json`):** Synced all version metadata to `3.5.0` (`30500`) and expanded the automated QA suite from 12 to 17 checks.

## v3.4.0 — 2026-12-29
- **Reference-Sheet 3D Character Overhaul (Male & Female):** Resculpted `body-male.js` and `body-female.js` from clean base geometry with welded seam-free concavity AO (eliminating the dark head seam and white shorts halo), natural curled human hands, and tailored athletic fabric drape. Added per-pixel razor-sharp charcoal-black athletic shorts with red drawstring and side-hem V-notch trim, plus a matching charcoal-black racerback sports bra for the female model.
- **Procedural 3D Muscle-Fiber Striations:** Added anatomically oriented 3D muscle fibers in `FS_BODY` (pectoral fan, lat V-taper, multipennate delts, segmented core, longitudinal arms/legs) that subtly texture the athletic sculpture and flex vividly when muscles are active or highlighted.
- **Instant Single-Tap Muscle Highlight Fix:** Fixed mobile WebView synthetic `mouseup` double-firing after `touchend` in `stage.js` so a quick single tap on Moves highlights any muscle immediately without needing a long press.
- **Dramatic Good vs. Bad Form 3D Fix & Responsive Tutor Bar:** Rewrote `BAD_FAULT` in `motion.js` to drive real `solve()` pose keys (`P`, `R`, `S`, `N`, `arms`, `legs`) across all 16 compound lifts so toggling `Bad form` visibly shows kipping pull-ups, knee-valgus squats, cat-backed deadlifts, 90° flared-elbow bench presses, and sagging-hip planks/push-ups. Fixed `.tutor-bar` button clipping on narrow screens.

## v3.3.0 — 2026-12-28
- **Polished Masculine 3D Anatomy & Shading:** Resculpted `body-male.js` for a true athletic male V-taper (broader obliques/waist, trimmed hip flare, squared lower-outer pectorals with sternal cleft, thicker neck/upper traps, defined masculine jawline/chin/brow, fuller delts/forearms/quads/calves, and razor-clean shorts hems). Fixed `FS_BODY` ambient-occlusion normalization (`vMat.x / 255.0`) so muscle valleys and contours render with studio depth.
- **Exact Muscle-Tap Picking Fix:** Replaced interpolating WebGL1 FBO color-ID picking with a zero-allocation, depth-windowed front-surface muscle voter in `stage.js`, eliminating false `Rear shoulders` picks and back-of-body bleed-through.
- **Good vs. Bad Form 3D Toggle:** Added biomechanical form-fault animations (`BAD_FAULT`) for the top 16 compound lifts (bench press, incline press, push-ups, OHP, squats, deadlifts, RDL, rows, pull-ups, pulldowns, curls, lunges, plank) with an amber warning overlay.
- **Native Lock-Screen Rest Timer:** Added `RestTimerReceiver.java` and `AlarmManager` scheduling in `IronPulseBridge.java`, plus `restEndAt` persistence in `activeWorkout` so rest alerts fire even when the screen is locked.
- **3D Tutor, Planner & Coach Upgrades:** Added asymmetric eccentric/concentric curves, breathing/scapular motion, rep scrubber, `1× / 0.5× / 0.25×` speed, Superset badges, `W/D/F` set types, inline barbell plate calculator, per-exercise notes, Daily Coach Tip notifications, in-app Updates & Patch Notes viewer, and fixed the Sunday/rest-day CI emulator smoke test.

## Unreleased
A rebuild of the whole app. Saved plans, sessions and records from earlier versions carry over.

- **New figure:** one smooth, faceless, anatomically shaped body (male and female) for the tutor and the 3D studio, with soft shadows and real equipment. Replaces the old block-built body and the studio photos.
- **New design:** black, bone and one red, Archivo type, a new logo, icon and widget. Five tabs: Today, Plan, Moves, Food, Progress.
- **Planner:** sessions are a queue, so moving or missing a day never skips one. Adjust today for time, energy, sore joints or other equipment. Edit, swap and reorder lifts. 75 exercises, five-week blocks, weekly balance per muscle group.
- **Coach:** weight targets use the reps you had left and explain themselves. A stalled lift resets once and builds back up.
- **Food log:** 209 foods offline, Filipino dishes included, your own foods, and a target that learns from your log.
- **Body check:** guided front, side and back photos, side-by-side comparison and a written review. Photos stay in private storage on the phone.
- **Backups** are saved as a file to a place you choose. Body photos are not included.
- **Checks:** new logic checks, and every build is opened on an Android emulator.

## v3.2.0
- **Photorealistic Dual-View Studio HD Explorer (`studio-bodymap.js`, `assets/www/img/studio-*.jpg`):** Embedded ultra-crisp Front & Back matte porcelain Male & Female studio figures directly inside the Today & Tutor Explorers with interactive 1-tap muscle selection and glowing recovery overlays, plus a 1-tap `Studio HD | 3D Orbit` toggle.
- **Bare-Hand Open-Finger & Bare-Foot 3D Porcelain Meshes (`mesh-male.js`, `mesh-female.js`):** Re-sculpted Male (`27,784` tris) & Female (`21,700` tris) 3D models with bare sculpted hands with natural open fingers (no gloves), bare anatomical feet with sculpted heels/arches/toes (no sneakers), and smooth faceless porcelain proportions.
- **Matte Porcelain Shader, Red-Drawstring Shorts, Female Racerback & Perspective Floor Grid (`webgl-3d.js`):** Set smooth light-gray matte **`Porcelain`** as the default studio finish (alongside `Clay` and `Skin`), rendered dark charcoal training shorts with a per-pixel crimson-red tied drawstring & side-slit accent, added an authentic Y-shaped racerback sports bra on the Female model, and placed the 3D scene on a dark charcoal studio floor with subtle perspective grid lines.
- **Official IRONPULSE Red Pulse-Wave Branding (`index.html`, `app.css`):** Upgraded the header emblem to a sleek glowing crimson pulse-wave / heartbeat SVG icon beside `IRONPULSE`.

## v3.1.0
- **Hand-Sculpted Raw Clay 3D Statue Engine (`mesh-male.js`, `mesh-female.js`, `webgl-3d.js`):** Re-sculpted chiseled high-relief Male (`28,832` tris) & Athletic Female (`22,356` tris) anatomical statues with deep SCM neck V-cords, throat suprasternal notch, clavicles, deltopectoral groove, 3-head cannonball deltoids, serratus anterior rib fingers, carved 6-pack & Adonis V-line, split bicep/tricep/brachioradialis, sweeping quads + VMO + split diamond calves, and 4-scale deep cavity Ambient Occlusion.
- **3D Procedural Clay-Chisel Micro-Relief Bump Shader & 3 Studio Finishes:** Added real-time bind-pose 3D sculptor's spatula/chisel normal perturbation and museum chiaroscuro lighting with **`Clay`** (raw hand-sculpted limestone/terracotta default), **`Marble`** (silver ecorché), and **`Skin`** (warm athletic skin + sportswear).
- **Commanding Heroic Framing & Redesigned Active Workout Mode (`app.js`, `app.css`, `tokens.css`):** Pulled exercise cameras closer for dramatic statue presence (~75% stage height), introduced the **Sculptural Obsidian & Terracotta** theme, replaced Today's boxed stats with a unified hairline Glass Telemetry Strip, added numbered editorial movement cards (`01`, `02`), and rebuilt Active Workout Focus Mode with a 16:11.5 3D Clay stage, on-stage `Clay | Marble | Skin` + `3/4 | Side | Front` controls, and a clean non-wrapping exercise header + 3-column action bar.

## v3.0.0
- **Full-Grown Muscular Male & Fit Athletic Female 3D Sculpt (`mesh-male.js`, `mesh-female.js`):** Rebuilt both watertight 3D figures (`24,596` tris Male / `19,820` tris Female) with broad muscular shoulders, 3-head cannonball deltoids, deep 3D pectorals, thick biceps/triceps/forearms, sweeping quads, full diamond calves, and fit athletic curvy female proportions—zero stick limbs, zero hand clipping, 10-pass geodesic 4-bone GPU skinning.
- **Real-Time Plan-Driven 3D Physique Morphing (`webgl-3d.js`):** Added an 8-channel real-time vertex-shader morphing engine (`V-Taper`, `Strength`, `Mass`, `Arm Wrestling`, `Calisthenics`, `Athletic`, `Combat`, `Powerbuilding`) that smoothly transforms shoulder/lat width, chest/trap thickness, arm/forearm mass, waist vacuum vs. core armor, leg sweep, and muscle definition sharpness live as you switch plans or preview physique chips.
- **Analytical 2-Bone 3D Inverse Kinematics (`kinematics-3d.js`):** Replaced Euler guesswork with Law-of-Cosines 3D IK and anatomical elbow/knee pole vectors so pressing movements (Bench Press, Incline Dumbbell Press, OHP, Push-Ups, Dips), pulls, curls, squats, and hinges lock cleanly to targets with vertical forearms, 45° tucked elbows, and planted sneakers.
- **Smart & Flexible Program Engine (`program-builder.js`, `app.js`):** Added 6 Split Architectures (`Smart Auto`, `Upper/Lower`, `PPL`, `Full Body`, `Arnold`, `Specialist`), 7 Weak-Point Priority focuses (`+1` set & fresh placement), a 1-Tap Non-Destructive Daily Session Adapter (`Standard`, `30m Express`, `Recovery`, `Peak Push`), and a live **Tune Plan & 3D Physique** sheet.
- **Quiet-Luxury UI/UX Overhaul & P0 Tutor Performance Fix (`tokens.css`, `app.css`, `app.js`):** Unslopped the interface using Hick's, Miller's, Fitts's, and Proximity laws (calm obsidian surfaces, Title Case hierarchy, 3-chunk scannable cards, 52px CTAs, streamlined 3D tutor stage) and decoupled Tutor filtering/muscle-tapping from the WebGL canvas for `<16ms` zero-stutter responsiveness.

## v2.2.0
- **Full-Body 3D Auto-Framing & Pinch-to-Zoom (`webgl-3d.js`, `app.js`):** Adjusted 3D camera distance (`3.75m`, `34°` FOV) and aspect-ratio compensation so the full head-to-sneakers body and barbell plates fit cleanly inside every viewport without cropping, plus two-finger pinch-to-zoom.
- **Zero Armpit Spikes / Zero Hip Tearing (4-Bone GPU Skinning + 10-Pass Geodesic Weight Diffusion):** Replaced hard coordinate branch cutoffs with continuous nearest-bone softmin weights diffused across 10 mesh-graph Laplacian passes, mathematically keeping max posed edge length under 5.5cm even at 82° Bench Press flexion.
- **Organic Anatomical Re-Sculpt & Baked 3D Cavity AO:** Removed blocky rectangular chest primitives and male waist-hip shelves in favor of smooth organic swept pectorals, continuous athletic obliques, natural integrated abs, and multi-scale SDF Ambient Occlusion baked per vertex for studio-grade muscle valley depth.
- **Smart Exercise Camera Presets:** Lying movements (Bench Press, Incline Press) now use flattering upper-chest/3/4/side camera presets instead of pointing up from the foot of the bench.

## v2.1.0
- **Heroic Muscular Male & Hourglass Curvy Female 3D Sculpt Overhaul:** Re-engineered both watertight 3D meshes (`21,940` tris Male / `18,008` tris Female) with wider bounding volumes (100% complete hands & forearms, zero clipping), silk-smooth analytical SDF gradient normals, square-cut male pectorals, deep spinal furrow, cannonball deltoids, sweeping quads/calves, and feminine hourglass waist, sculpted glutes, athletic bust, and flowing ponytail.
- **Per-Pixel 4K Sportswear & Anatomical Muscle Shader (`webgl-3d.js`):** Replaced vertex-grid clothing and box-cut muscle stripes with smooth per-pixel `smoothstep` hems (zero jagged shorts edges!) and curved anatomical muscle silhouettes (fan-shaped pectorals, teardrop delts, sculpted 6-pack abs) rendered with Lyfta-grade Vermilion-Red Primary + Electric Indigo-Blue Secondary contrast.
- **Lyfta-Grade Exercise UX (`app.js`, `app.css`):** Added segmented **About | History | Progress** tabs inside every exercise modal, **Favorites (`★`)** bookmarking & filter chip, **Quick Train** 1-tap solo exercise launch, eye-level heroic camera framing, and a **STUDIO BG / DARK BG** toggle.

## v2.0.0
- **Real 3D WebGL Sculpted Faceless Human Engine (`webgl-3d.js`, `kinematics-3d.js`, `mesh-male.js`, `mesh-female.js`):** Completely replaced 2D flat/puppet drawings with real watertight 18,000-triangle volumetric sculpted 3D Male & Female faceless anatomical meshes rendered at 60 FPS in WebGL with 17-bone GPU skeletal skinning.
- **360° Touch-Orbit & GPU 3D Muscle Picking:** Spin the 3D human figure freely with your finger on the Dashboard, Tutor Explorer, Exercise Modal, and Active Workout Logger; tap any muscle directly on the 3D body to filter exercises.
- **Dual Studio Looks (`SCULPT` & `SKIN`):** Switch live between matte alabaster 3D ecorché marble and warm athletic skin + charcoal sportswear, both featuring pulsing procedural 3D crimson muscle-fiber striations on active muscles.
- **Real 3D Gym Equipment:** WebGL-rendered Olympic barbells with stacked iron plates, dumbbells, flat & incline benches, cable towers, pull-up rack, dip bars, and arm-wrestling competition table anchored dynamically to the 3D athlete's hands.

## v1.3.0
- **Premium Fitness SaaS UI/UX Overhaul:** Complete visual redesign inspired by Hevy, Fitbod, and Ladder—soft elevated dark cards (`#090A0E` / `#12141B`), `14–22px` rounded geometry, glass-blur floating bottom navigation pill, bottom-sheet drag handles, clean humanist typography, and restrained soft-tinted muscle badges.
- **Realistic Athletic Human Animator (`rig-renderer.js` v3.0 & `bodymap.js` v3.0):** Replaced geometric robot coloring with warm athletic skin shading, dark sportswear (gym shorts + female athletic top), 3/4 foreshortened Olympic barbells/benches/cable towers, and anatomical crimson-red muscle fiber overlays strictly on targeted muscles.

## v1.2.1
- **Signing Key Conflict Guard:** `IronPulseBridge.getSigningSha256()` + `scripts/build.sh` now stamp and compare APK signing SHA-256 fingerprints before launch, displaying a clear 1-tap backup prompt if signing keys differ instead of an unexplained Android package conflict.
- **Zero-Error Termux Automation (`scripts/termux-setup-keystore.sh` & `scripts/termux-release.sh`):** 1-command permanent production keystore generator for Termux and 1-command Git sync/commit/tag/push script that never wipes `.git` or loses `origin`.

## v1.2.0
- **Studio Ecorché Anatomical Upgrade:** Upgraded both the 60 FPS animated Male/Female exercise tutor (multi-strand fiber striations + live on-stage contraction % telemetry bar) and the Front/Back Recovery Heatmap (sculpted anatomical Bézier muscle polygons with fat-thumb touch targeting).
- **Interactive Canvas Analytics (`charts.js`):** Added high-DPI **Estimated 1RM Strength Trend** line charts and a **Bodyweight & Tape Measurements** tracker (`Chest`, `Arms`, `Forearms`, `Waist`, `Thighs` in cm).
- **Custom Split & Workout Editor:** Added `EDIT SPLIT` on the Today dashboard to rename days, adjust set counts, add/remove any of the 41 movements, or create custom specialist days.
- **Live Audio Tempo Metronome:** Added a `BEEP` toggle in Active Workout Focus Mode synced to the animated tutor phases (`ECCENTRIC` → `PAUSE` → `DRIVE`) using Android's non-intrusive notification stream (never pauses Spotify).
- **Native Android Home Screen Widget (`IronPulseWidgetProvider`):** Zero-dependency Android widget displaying today's scheduled workout, discipline badge, readiness %, and session counter—auto-synced whenever you train.
- **CI Fix:** Permanently fixed escaped `newline="\n"` in `scripts/build.sh` manifest staging and added dual IndexedDB snapshot mirroring in `db.js`.

## v1.1.0
- In-app GitHub Releases OTA Updater (`ApkFileProvider`, `updater.js`, background APK downloader + installer) and unified `version.json` version control.

## v1.0.0
- Initial IronPulse release: 60 FPS animated Male & Female tutor, 41 exercises across 8 disciplines, 6-step onboarding, double progression, kinetic FX, and Gradle-free GitHub Actions APK pipeline.
