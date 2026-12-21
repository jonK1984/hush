# Hush

A mobile-first iPhone web app (PWA) for parents who want the room to stay quiet. Hush listens through the microphone, shows a live noise meter, and plays a loud 5-second alarm when the room crosses the threshold you set.

## Features

- Live microphone meter (0–100) with a visible alarm-threshold marker
- Thumb-friendly threshold slider, saved in `localStorage`
- Nine synthesized alarm sounds (no MP3 files)
- 5-second alarm with countdown and **Silence Now**
- Mic triggers ignored while the alarm plays and for a 1-second cooldown
- iPhone layout with safe-area insets, Home Screen icons, and screen wake lock
- Clear Safari instructions if microphone access is denied

## Run locally

Microphone access needs `localhost` or HTTPS.

```bash
python3 -m http.server 4173
```

Open [http://localhost:4173](http://localhost:4173).

On iPhone:

1. Open the page in Safari.
2. Tap **Share → Add to Home Screen**.
3. Launch Hush from the Home Screen, tap **Start Listening**, and allow the microphone.

If the mic was denied: **Settings → Safari → Microphone**, or **Settings → Hush → Microphone**.

## Sounds

Airhorn Blast, Show Buzzer, Car Alarm, Chalkboard, Mosquito Tone, Smoke Alarm, Dentist Drill, Foghorn, and Zombie Groan are generated with the Web Audio API.
