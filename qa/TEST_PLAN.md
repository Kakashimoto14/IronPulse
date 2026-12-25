# Checks

1. `node scripts/qa-check.js`: logic and data. Plans for every goal, equipment, week and session length; weight targets; food values; saved data from earlier versions. Runs before every build.
2. `python3 scripts/device-smoke.py dist/IronPulse-v*.apk`: opens the APK on a device or emulator, sets up a plan, restarts, and opens the body check camera. Runs on an Android 14 emulator after every build and keeps the pictures.

## By hand, on a phone, before a release

- [ ] Install over the previous version: plan, sessions and records are still there
- [ ] A full workout with the screen off during rest: the timer is right and it vibrates at the end
- [ ] Body check, all three views, front and back camera; then a second one and the comparison
- [ ] Save a backup, delete everything, restore it
- [ ] Airplane mode: everything except the update check works
- [ ] Home screen widget shows the next session after a workout
- [ ] Back button closes sheets and pages before it leaves the app
