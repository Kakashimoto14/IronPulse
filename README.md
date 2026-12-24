# IronPulse

**See the lift. Then do it.** A strength coach for Android that shows 41 exercises in 3D, builds a plan around your week, and logs your training with no signal and no account.

[Download the latest APK](https://github.com/Kakashimoto14/IronPulse/releases/latest) (Android 8 or newer, free)

<p>
  <img src="docs/img/today.webp" width="24%" alt="Today screen with a 3D figure doing a squat" />
  <img src="docs/img/tutor.webp" width="24%" alt="Bench press tutor in 3D" />
  <img src="docs/img/session.webp" width="24%" alt="Logging sets with a rest timer" />
  <img src="docs/img/stats.webp" width="24%" alt="Eight week training grid and strength levels" />
</p>

## What it does

- **3D tutor.** Turn the figure, slow it down or scrub through a rep. Working muscles light up. Every lift has cues, common mistakes, swaps and easier or harder versions.
- **A plan that fits.** Six questions set the goal, days, equipment, sleep and joints to protect. Eight goals: strength, mass, aesthetics, arm wrestling, calisthenics, athletic power, combat and powerbuilding.
- **Fast logging.** Weights and reps are filled in from last time, going up when you have earned it. The rest timer starts when a set is ticked.
- **Progress.** Training grid, strength levels for your bodyweight, 1-rep max trends, body measurements and a muscle recovery map.
- **Sample athlete.** "Look around with sample data" opens eight weeks of training to explore. It lives in memory only and never touches real data.

## How it is built

| Part | Choice |
|---|---|
| 3D | Custom WebGL renderer with skeletal animation and two-bone inverse kinematics, no 3D library |
| Interface | Plain JavaScript and CSS, no framework, fonts bundled ([SIL OFL](assets/www/fonts/OFL.txt)) |
| Storage | `localStorage` with an IndexedDB mirror, JSON backup and restore |
| Android | Small Java shell: WebView, home screen widget, vibration, tones, in-app updates |
| Build | No Gradle. `aapt`, `javac`, `d8`, `zipalign` and `apksigner`, run by GitHub Actions |

## Run it

```bash
# The app, in a browser
npx serve assets/www          # add #sample to the address for the sample athlete

# The landing page with the app inside it
./scripts/build-site.sh && npx serve site

# Checks (also run in CI before every build)
node scripts/qa-check.js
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
