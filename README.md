# Cepp: a friend who knows the city, in your pocket

> **cepp** /dʒɛp/, say "jep": Turkish *cep* ("pocket") + *app*.

A travel companion for Cappadocia, where valleys and underground cities cut the signal right when you need help. Built for **#BuildHybridAI** with **Firebase AI Logic hybrid inference**: on-device AI where privacy or signal matters, cloud Gemini for the heavier work, and a hand-checked city file when there is no model at all.

**Live web app:** https://cepp.com.tr

<p>
  <img src="web/public/images/landing/home.jpg" width="240" alt="Cepp home screen">
  <img src="web/public/images/landing/map.jpg" width="240" alt="Cepp map screen">
  <img src="web/public/images/landing/sos.jpg" width="240" alt="Cepp SOS card">
</p>

## What it does

| Feature | Web | Android | iOS |
|---|:-:|:-:|:-:|
| Chat with Cepp, grounded in the city file | ✓ | ✓ | ✓ |
| Translation and phrasebook | ✓ | ✓ | ✓ |
| SOS card: GPS position and a Turkish sentence to read to 112 | ✓ | ✓ | ✓ |
| Map with places and "ask the map" | ✓ (offline once saved) | ✓ (offline) | ✓ (offline in Cappadocia) |
| Discover feed, routes, trip checklist | ✓ | ✓ | ✓ |
| Trip recap card | ✓ | ✓ | ✓ |
| Currency and weather cards | ✓ | ✓ | ✓ |

## Why hybrid

- **Dead zones.** The model on the phone keeps answering without a signal.
- **Privacy.** When an on-device model is available, the SOS sentence is written there and the location stays on the phone.
- **Quality when it matters.** Detailed trip plans go to a larger cloud model.
- **Never invented.** Places, phone numbers and distances come from the city file and OpenStreetMap, not from a model. The AI's SOS sentence must match a fixed template filled with OpenStreetMap names; otherwise it is dropped and only the GPS position is shown.

## How Firebase AI Logic is used

All AI inference goes through Firebase AI Logic, and every platform is protected by Firebase App Check.

| Platform | SDK | On-device | Cloud | Code |
|---|---|---|---|---|
| Web | `firebase/ai` | Gemini Nano in Chrome | `gemini-3.5-flash-lite`, `gemini-3.5-flash` | [`hybridAI.ts`](web/src/services/hybridAI.ts), [`sosDescribe.ts`](web/src/services/sosDescribe.ts) |
| Android | `firebase-ai`, `firebase-ai-ondevice` | Gemini Nano (`PREFER_ON_DEVICE`) | same | [`Friend.kt`](android/app/src/main/java/com/cepp/app/ai/Friend.kt) |
| iOS | `FirebaseAILogic` `hybridModel` | Apple Foundation Models | `gemini-3.5-flash-lite` | [`Friend.swift`](ios/Cepp/Friend.swift) |

Routing on web: offline uses `ONLY_ON_DEVICE`; online with a ready model uses `PREFER_ON_DEVICE`; otherwise `ONLY_IN_CLOUD`. Deep plans always use `ONLY_IN_CLOUD` (web and Android). If nothing answers, the app replies from the city file.

On iOS, on-device chat was tested on an iPhone 17 with Wi-Fi and mobile data off; the cloud path was tested on an iPhone 14 Pro and in the CI simulator. The on-device path needs iOS 26+ on an Apple Intelligence iPhone.

## City files

Each city is one Markdown file that a person can read and check: [`cappadocia.md`](web/src/data/cities/cappadocia.md). The apps build places, routes, phrases and emergency help from it. The scripts in [`web/scripts/`](web/scripts) bake taxi stands, hospitals, road legs and district outlines from OpenStreetMap.

## Run it

You need a Firebase project with **AI Logic** (Gemini Developer API) and **App Check** enabled. Never commit config files or debug tokens.

### Web

```bash
cd web
cp .env.example .env   # fill in your Firebase web config
npm install
npm run dev
```

With `VITE_FIREBASE_APPCHECK_DEBUG=true`, copy the debug token printed in the browser console and register it under *App Check → Manage debug tokens*. For on-device AI in desktop Chrome, enable **"Gemma 4 for Built-in AI"** in `chrome://flags` and restart.

### Android

Needs JDK 21 and the Android SDK (min Android 8.0, API 26).

1. Add an Android app with package `com.cepp.app` in Firebase and save `google-services.json` to `android/app/`. Without it the app still builds and answers from the city file only.
2. Build:

```bash
cd android
./gradlew assembleDebug testDebugUnitTest
```

3. Register the App Check debug token printed in logcat. Release builds use Play Integrity and are signed with a key kept outside the repo.

On-device AI needs a Gemini Nano capable phone (for example Pixel 10 or Galaxy S26). Other phones use the cloud.

### iOS

Needs a Mac with Xcode 27 and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

1. Add an iOS app with bundle id `com.cepp.app` in Firebase and save `GoogleService-Info.plist` to `ios/Cepp/`.
2. `cd ios && xcodegen generate && open Cepp.xcodeproj`
3. Simulator and debug builds use an App Check debug token: register it under *App Check → Manage debug tokens*.

CI ([`ios.yml`](.github/workflows/ios.yml), run by hand) builds for the simulator and uploads screenshots.

## Credits and licenses

Code: Apache License 2.0, see [LICENSE](LICENSE). Third-party content keeps its own license:

- **Photos:** Wikimedia Commons, CC BY / CC BY-SA / public domain, listed in [CREDITS.md](web/public/images/places/CREDITS.md).
- **City descriptions:** partly adapted from Wikipedia, CC BY-SA 4.0.
- **Map data, roads, taxi stands and help points:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Road routes computed with OSRM.
- **Map tiles and style:** [Protomaps](https://protomaps.com).
- **Fonts:** Doto, Inter Tight, Space Mono, SIL Open Font License ([texts](android/licenses-fonts)).
