# Tuner

Minimal Progressive Web App for tuning guitar, ukulele, and guitalele.

## Features

- Instruments: Guitar (E2-A2-D3-G3-B3-E4), Ukulele (G4-C4-E4-A4),
  Guitalele (A2-D3-G3-C4-E4-A4), and Chromatic mode.
- Real-time YIN pitch detection with sub-cent parabolic interpolation.
- Tap any string pill to play a reference tone and lock target pitch.
- Works offline once loaded, with automatic light and dark themes.

## Run Locally

Serve the directory over HTTP:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080` on your Mac.

Note: Mobile browsers (iOS Safari, Android Chrome) require HTTPS for
microphone access. Deploy to any static HTTPS host (such as GitHub Pages)
or tunnel over Tailscale / local HTTPS to use the microphone on a phone.

## Install as a PWA

- **iPhone / iPad (Safari)**: Open the HTTPS URL, tap **Share**, then
  **Add to Home Screen**.
- **Mac (Safari / Chrome)**: Open the app, then choose **Add to Dock**
  (Safari) or **Install Tuner** from the address bar (Chrome).
