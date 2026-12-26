# IronPulse

**Train like it matters.** A training app for Android: a plan that adapts, 75 exercises in 3D, a food log and guided body checks. No account, and it works without internet.

[Download the latest APK](https://github.com/Kakashimoto14/IronPulse/releases/latest) (Android 8 or newer, free)

<p>
  <img src="docs/img/today.webp" width="24%" alt="Today screen with the next session" />
  <img src="docs/img/move.webp" width="24%" alt="Deadlift page with the 3D figure" />
  <img src="docs/img/session.webp" width="24%" alt="Logging sets with a rest timer" />
  <img src="docs/img/compare.webp" width="24%" alt="Two body checks compared with a slider" />
</p>

## What it does

- **Plan.** Built from your goal, days, time, equipment, weak points and sore joints. Sessions are a queue, so moving or missing a day never skips one. Any day can be shortened, eased or moved to other equipment, and every lift can be swapped or edited.
- **Coach.** Weights and reps come from what you did last time and how many reps you had left, with the reason next to the number. Five-week blocks end in an easy week.
- **3D studio.** Turn the figure, slow it down, tap a muscle to find exercises. Working muscles turn red.
- **Food.** 209 foods including Filipino dishes, your own foods, quick repeats. The calorie target follows your logged food and weight once there are two weeks of both.
- **Body check.** The camera guides you into the same pose from the front, side and back and takes the photos itself. Later checks are lined up, measured and reviewed. For adults only; photos never leave the phone.
- **Sample data.** "Look around first" opens twelve weeks of training to explore. It is never saved.

## How it is built

| Part | Choice |
|---|---|
| 3D | Own WebGL renderer and movement code, no 3D library. The body comes from the CC0 MakeHuman mesh ([how](tools/figure/README.md)) |
| Body check | MediaPipe pose and outline models, running on the phone. Fetched at build time by `scripts/fetch-vision.sh`, pinned by checksum |
| Food data | USDA National Nutrient Database, public domain, plus estimated dishes ([how](tools/food/README.md)) |
| Interface | Plain JavaScript and CSS, no framework. Archivo typeface ([SIL OFL](assets/www/fonts/OFL.txt)) |
| Storage | `localStorage` with an IndexedDB mirror, backup files. Body photos are private files left out of Android's cloud backup |
| Android | Small Java shell: WebView, camera, home screen widget, vibration, tones, in-app updates |
| Build | No Gradle. `aapt`, `javac`, `d8`, `zipalign` and `apksigner`, run by GitHub Actions |

## Run it

```bash
bash scripts/fetch-vision.sh   # once, for Body check
npx serve assets/www           # add #sample to the address for sample data

# The landing page with the app inside it
./scripts/build-site.sh && npx serve site

# Checks (also run in CI before every build)
node scripts/qa-check.js
python3 scripts/device-smoke.py dist/IronPulse-v*.apk   # on a connected phone or emulator; erases the app's data there
```

To put the landing page online, set **Settings > Pages > Source** to **GitHub Actions**, then run the **Publish website** workflow by hand.

## Building and releasing the APK

This repository builds a verified, signed Android APK automatically on every push to `main` or version tag (`v*`) using `ubuntu-24.04` + pinned Android SDK `build-tools;34.0.0` (`aapt`, `javac --release 11`, `d8`, `zipalign`, `apksigner`).

### Optional Production Signing Secrets
In **GitHub Repo → Settings → Secrets and variables → Actions**, add:
- `KEYSTORE_B64` — Base64-encoded `.jks` / `.keystore` file
- `KEYSTORE_PASS` — Keystore password
- `KEY_ALIAS` — *(Optional)* Key alias
- `KEY_PASS` — *(Optional)* Key password
- `EXPECTED_SHA256` — *(Optional)* Certificate SHA-256 fingerprint verification

> If signing secrets are not yet configured, the workflow automatically generates a fallback debug keystore so your very first push still produces an installable APK artifact.

### Creating a Release
```bash
git tag v1.0.0
git push origin v1.0.0
```
GitHub Actions will run `node scripts/qa-check.js`, compile the APK, verify the signature, and attach it to a GitHub Release automatically.
