# JARVIS — AI Glasses Assistant

A static, mobile-first voice assistant for smart glasses. It uses Google's Gemini Interactions API for answers, the browser Web Speech API for wake-word recognition and spoken replies, and the phone's `tel:` handler for user-confirmed calls.

## Features

- Voice activation starts only after the user presses **Activate listening** and says **“Hey Jarvis”**.
- Ordinary speech is ignored until the wake phrase is recognized.
- Gemini conversation replies are spoken using the device's available speech synthesis voice.
- Contacts are stored locally; “Hey Jarvis, call Mom” opens the phone dialer after confirmation.
- Responsive UI suitable for a phone connected to Bluetooth glasses.
- Static GitHub Pages deployment; no build step or framework required.

## Deploy to GitHub Pages

1. Push this repository to the `main` branch.
2. Open **Settings → Pages** in the repository.
3. Set **Build and deployment → Source** to **GitHub Actions**.
4. Open the **Actions** tab and wait for **Deploy Jarvis to GitHub Pages** to finish.
5. Open the Pages URL shown in the deployment summary.

## First-time setup

1. Open the site in a browser that supports the Web Speech API (Chrome/Edge recommended).
2. Open Settings and paste your Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey).
3. Save the key. It is stored in this browser's local storage and is not written to the repository.
4. Add contacts and phone numbers in Settings if you want to use voice call shortcuts.
5. Press **Activate listening**, grant microphone permission, and say **“Hey Jarvis”**.

## Important limitations and security

- **A static GitHub Pages site cannot keep a Gemini API key secret.** This app asks each user to enter their own key and stores it only in their browser. Anyone with access to that browser profile or same-origin scripts may be able to access it. For a public production service, put Gemini calls behind a backend proxy and protect the key there. Never commit a real key.
- Browser speech recognition support varies. Some browsers use an online speech recognition service. Keep the page open and foregrounded; browsers generally suspend microphone listening when a tab is backgrounded or the device sleeps.
- The app must be served over HTTPS (GitHub Pages does this) and the user must grant microphone permission.
- Calls are handed off to the phone's dialer using a `tel:` link. The user confirms and places the call on the phone. Actual call audio may route to glasses if they are paired for Bluetooth calls. A webpage cannot silently place a call or universally control a glasses' Bluetooth telephony stack.
- This repository is a browser-based companion. Direct camera, display, button, or firmware control requires the specific glasses hardware/SDK or a companion app.

## Local testing

Serve the repository over localhost (not by double-clicking files) so microphone permissions work. For example, with Python installed:

```bash
py -3.12 -m http.server 8000
```

Then open `http://localhost:8000`.

## Browser APIs

- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
- [Microphone permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [Gemini Interactions API](https://ai.google.dev/gemini-api/docs/get-started)

## License

No license has been added yet.