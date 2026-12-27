# NoMoreAnxiety

A simple two-sided **Admin / User** web app (PWA) with an ugly loud in-app alarm, a live tap-to-complete checklist, and an iOS Home Screen widget script — built with **zero external dependencies** (pure Node.js).

## What It Does
- **Admin (`/admin`)**
  - Big red **Trigger Ugly Alarm** button (with custom message)
  - Create, edit, reorder, delete, and reset checklist items
  - Live progress bar showing what the user has completed
  - Optional Admin PIN lock
- **User (`/user`)**
  - One-tap checklist items to mark complete/incomplete
  - Flashing full-screen **ALARM** takeover with a loud, harsh looping Web Audio siren
  - Big **Turn Off Alarm** button
- **iOS Home Screen Widget (`widget/NoMoreAnxietyWidget.js`)**
  - Free **Scriptable** widget showing remaining checklist items (or turning bright red when the alarm is active)

## Run It Locally (Windows)

```powershell
cd C:\Users\yosoy\.gemini\antigravity\scratch\NoMoreAnxiety
node server.js
```

It prints two URLs:
- `http://localhost:3000` (for testing on your PC — open `/admin` in one tab and `/user` in another!)
- `http://<YOUR-PC-IP>:3000` (for opening on your iPhone over the same Wi-Fi)

> **Windows Firewall tip:** If your iPhone can't reach `http://<YOUR-PC-IP>:3000`, allow Node.js (or TCP port `3000`) on **Private** networks in Windows Defender Firewall.

## Add to iPhone Home Screen
1. Open `http://<YOUR-PC-IP>:3000/user` (or `/admin`) in **Safari** on your iPhone.
2. Tap **Share → Add to Home Screen**.
3. On the **User** screen, tap **Enable** once at the top to arm alarm audio (iOS Safari requires one user tap before any web page can play sound).
4. Make sure your iPhone's **Mute/Silent switch** is off while testing in-app alarm audio.

## Add the iOS Widget (Scriptable)
1. Install the free **Scriptable** app from the App Store.
2. Copy [`widget/NoMoreAnxietyWidget.js`](./widget/NoMoreAnxietyWidget.js) into a new script in Scriptable.
3. Change `BASE_URL` at the top to your `http://<YOUR-PC-IP>:3000` URL.
4. Add a **Scriptable** widget to your Home Screen and choose that script.

## Next Upgrades
- **Sync from anywhere (no PC needed):** Move `server.js` storage to **Supabase** or **Firebase** (or deploy this Node server to a free/cheap host).
- **Locked-phone loud alarm:** Add **Pushover** (supports iOS Critical Alerts that override Silent Mode & repeat) or **ntfy** (free) inside `/api/alarm/trigger`.
