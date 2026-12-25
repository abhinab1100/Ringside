# Ringside coach

Installable web app. No build step, no account, no tracking: every file here is plain HTML, CSS and JavaScript.

## Put it on your iPhone
1. Upload this folder to any HTTPS static host (GitHub Pages, Netlify, Cloudflare Pages). An iPhone cannot install it from the Files app.
2. Open the address in Safari, tap Share, then Add to Home Screen.
3. Open it once from the new icon while online. After that it works offline.

## Where things are
- `data.js`: the whole plan: exercises, sets, reps, rests, cues, checklists. Edit numbers here.
- `rig.js`: the animated figure and every movement.
- `app.js`, `app.css`: screens, timers, charts.
- `sw.js`: offline cache. Raise the version on line 2 after any edit, or the phone keeps the old copy.

## Your data
Saved in this browser's localStorage only. Use Progress > Backup to copy it out or move it to another device.
