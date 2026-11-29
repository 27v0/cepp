# 🧭 CEPP (/tʃep/) — Comprehensive Project Dossier & Architecture Overview

> **"The Offline-First Hybrid AI Pocket Tour Guide"**  
> *Built for the #BuildHybridAI (Firebase AI Logic Hackathon 2026)*  
> **Live Web App:** [https://cepp.com.tr](https://cepp.com.tr) & [https://cepp-hybrid-ai.web.app](https://cepp-hybrid-ai.web.app)  
> **Brand & Domain:** Registered at METUnic (`cepp.com.tr`), hosted on Google Firebase.

---

## 1. Executive Summary & Brand Identity

### The Name
**Cepp** (`/tʃep/`): A fusion of Turkish **"cep"** (*pocket*) and **"app"** (*application*), pronounced like the English word "app" with a Turkish "c" (ch-sound).

### The Vision
Travelers exploring the world's most breathtaking cultural and natural wonders — volcanic valleys, slot canyons, high alpine passes, and ancient underground cities — inevitably face the **"Dead-Zone Paradox"**: *they lose cellular connectivity precisely when they need local context, translation, safety navigation, and route advice the most.*

Cepp solves this with a modern **Hybrid AI architecture** powered by **Firebase AI Logic**:
- **In Cloud:** High-parameter intelligence (Gemini 3.5 Flash & Flash-Lite) crafts rich, structured offline destination packs and performs multimodal photo analysis.
- **On Device:** Chrome's built-in Gemini Nano (via Prompt API) provides instant, zero-latency, private, and 100% offline intelligence inside cell dead-zones.
- **On Fallback:** For mobile browsers without on-device AI APIs, a client-side IndexedDB vector/heuristic matcher ensures travelers are never left stranded.

---

## 2. The Dead-Zone Problem & Hybrid Solution

```
                                      🌐 ONLINE (Hotel / Town)
                                                │
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │   Cloud Gemini 3.5 Flash / Flash-Lite        │
                         │   - Generates Full Destination Pack (JSON)   │
                         │   - Fetches Live Grounded City Pulse         │
                         │   - Caches FX Exchange Rates                 │
                         └──────────────────────┬───────────────────────┘
                                                │ Pre-caches via PWA
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │      IndexedDB Local Storage Cache           │
                         │   (Packs, Audio, Trails, Coordinates)        │
                         └──────────────────────┬───────────────────────┘
                                                │
               ═════════════════════════════════╪═════════════════════════════════
                                                │ ENTERING DEAD-ZONE (Signal Lost)
                                                ▼
                                      📵 ZERO SIGNAL / UNDERGROUND
                                                │
                         ┌──────────────────────┴───────────────────────┐
                         │                                              │
                         ▼                                              ▼
       ┌───────────────────────────────────┐          ┌───────────────────────────────────┐
       │   Chrome Gemini Nano (Prompt API) │          │   Client-Side Field Pack Matcher  │
       │   - Offline Conversational Guide  │          │   - Categorized Sites & Warnings  │
       │   - 180° Face-to-Face Translator  │          │   - Offline GPS Radar & Bearing   │
       │   - Dynamic Offline Route Builder │          │   - Zero-Signal Satellite SOS SMS │
       └─────────────────┬─────────────────┘          └─────────────────┬─────────────────┘
                         │                                              │
                         └──────────────────────┬───────────────────────┘
                                                │
                               Snap photos in caves / ruins
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │      Local IndexedDB Photo Sync Queue        │
                         └──────────────────────┬───────────────────────┘
                                                │
               ═════════════════════════════════╪═════════════════════════════════
                                                │ RE-ENTERING COVERAGE
                                                ▼
                                      🌐 SIGNAL RESTORED
                                                │
                         ┌──────────────────────┴───────────────────────┐
                         │   Cloud Gemini 3.5 Flash Multimodal Sync     │
                         │   - Deciphers cave frescoes & inscriptions   │
                         │   - Translates captured stone carvings       │
                         └──────────────────────────────────────────────┘
```

---

## 3. Technology Stack & Implementation

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4 |
| **Hybrid AI Engine** | **Firebase AI Logic SDK v12.6.0** (`@firebase/ai-logic`) |
| **Cloud Models** | Google Gemini 3.5 Flash (`gemini-3.5-flash`), Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`) |
| **On-Device Model** | Gemini Nano 4 built into Chrome (Prompt API), called through Firebase AI Logic hybrid inference |
| **Security & Integrity** | **Firebase App Check** with reCAPTCHA Enterprise (`ReCaptchaEnterpriseProvider`) |
| **Offline Storage** | HTML5 IndexedDB via `idb` v8, Service Worker via `vite-plugin-pwa` |
| **Mapping & Geospatial**| Leaflet 1.9 + OpenStreetMap tiles, Haversine Bearing & Distance Math engine |
| **Design System** | Airbnb-style floating pills, Plus Jakarta Sans, Instrument Serif, JetBrains Mono |
| **Deployment** | Google Firebase Hosting + METUnic DNS (`cepp.com.tr`) |

---

## 4. Key Features & Tab Breakdown

### 🌟 Status Header & Dead-Zone Simulator
- **Floating Destination Pill:** Switch destinations or generate a new regional pack on the fly.
- **AI Engine Pill:** Displays real-time status: `Gemini Nano (On-Device)`, `Cloud Gemini 3.5`, or `Offline Pack Matcher`.
- **Dead-Zone Mode Simulator:** A one-click toggle in the header that simulates losing cellular service, allowing judges to test 100% offline capabilities without unplugging their router.

### 1. 🗺️ Explore Tab
- **Editorial Oil Painting Hero:** Real surrealist Cappadocia impasto oil painting (`/images/cappadocia-hero.jpg`).
- **Seljuk Hexagonal Compass Emblem:** Logo textured with a physical canvas cutout of the painting's sky (`/images/cepp-logo-sky.jpg`).
- **Standalone Dictionary Definition Card:** Explains the etymology of *Cepp* (`/tʃep/`).
- **Interactive Route Builder:** Select duration (2 Hours, Half Day, Full Day) and vibe (Historical, Nature & Hike, Photography, Easy Walk) to generate a personalized route with dead-zone connectivity warnings.
- **Sites & Trails Directory:** Filterable catalog (Underground, Valley, Panoramic, Culture) with GPS coordinates and offline survival tips.

### 2. 📍 Map & Radar Tab
- **Online Mode:** OpenStreetMap with custom rounded Airbnb-style map markers, popup cards, and trail difficulty badges.
- **Offline Mode (GPS Radar):** When tiles cannot load, seamlessly activates an **offline compass radar** displaying distance in meters/kilometers and relative bearing (N, NE, SW, etc.) directly toward historic sites.

### 3. 💬 Hybrid Guide Tab
- **Conversational AI:** Ask any question in Turkish or English (e.g., *"Why did early Christians dig 85 meters underground in Derinkuyu?"*).
- **Single-Line Shimmer Indicator (`HybridThinkingIndicator`):** A minimalist Airbnb-style shimmer that displays elapsed seconds and indicates whether Gemini Nano or Cloud Gemini is responding.
- **Markdown & Code Formatting:** Crisp readability with auto-expanding prompt suggestions.

### 4. 🗣️ Phrasebook & 180° Face-to-Face Translator
- **Offline Survival Phrasebook:** Categorized emergency, dining, directions, and shopping phrases with native Turkish speech synthesis (`SpeechSynthesisUtterance`).
- **180° Rotated Table Translator:** Place the phone flat between two people. The top half is rotated 180° upside-down for the local resident; the bottom half faces the traveler.
- **"Show Local" High-Contrast Card:** Giant, full-screen typography card for noisy bazaars or elderly locals who prefer reading over hearing.

### 5. 🧰 Tools & Safety Hub
- **Live City Pulse:** Current weather, local events, and travel alerts generated via Cloud Gemini with Google Search Grounding (cached offline).
- **Offline Currency Converter:** Real-time conversion (TRY, USD, EUR, GBP) using cached bank rates.
- **Zero-Signal Satellite GPS SOS:** One-tap button that reads device GPS coordinates, formats a standardized emergency SMS message with Google Maps coordinates, and allows one-click copying to send over 2G/satellite SMS.

### 6. 📸 Offline Multimodal Journal
- Snaps photos in underground tunnels and caverns where there is zero internet.
- Stores images locally in IndexedDB.
- Automatically connects to Cloud Gemini 3.5 Flash Multimodal when internet is restored to decode ancient frescoes, inscriptions, or rock formations.

---

## 5. Firebase AI Logic Architecture Highlights

```typescript
// Example snippet from web/src/services/hybridAI.ts
const aiLogic = getAILogic(firebaseApp);

// 1. Determine optimal inference mode
let mode = InferenceMode.PREFER_ON_DEVICE;
if (forceOffline) {
  mode = InferenceMode.ONLY_ON_DEVICE;
}

// 2. Instantiate hybrid model with graceful fallback
const model = getGenerativeModel(aiLogic, {
  model: 'gemini-3.5-flash-lite',
  inferenceMode: mode,
  generationConfig: {
    temperature: 0.4,
    maxOutputTokens: 500,
  }
});
```

### Automatic Fallback Hierarchy:
1. **Desktop Chrome with Gemini Nano 4** (`chrome://flags` → "Gemma 4 for Built-in AI"): runs entirely on-device via the Chrome Prompt API.
2. **Online Mobile / Non-Nano Browsers:** Automatically routed by Firebase AI Logic to Cloud Gemini 3.5 Flash-Lite.
3. **Offline Mobile (Dead-Zone):** Handled by Cepp's localized IndexedDB heuristic engine with zero errors.

---

## 6. Project Structure & Codebase Map

```
build-hybrid-ai/
├── README.md                      # Quickstart & hackathon overview
├── LICENSE                        # Apache 2.0 open-source license
├── firebase.json                  # Firebase Hosting rewrite rules & headers
├── .firebaserc                    # Project identifier: cepp-hybrid-ai
├── web/
│   ├── index.html                 # HTML shell, PWA manifest, font preloads
│   ├── vite.config.ts             # Vite 6 + Tailwind v4 + VitePWA config
│   ├── package.json               # Dependencies & scripts
│   ├── public/
│   │   ├── images/
│   │   │   ├── cappadocia-hero.jpg     # Editorial oil painting hero
│   │   │   └── cepp-logo-sky.jpg       # Canvas impasto texture crop
│   │   ├── icons/                      # PWA icons (192x192, 512x512)
│   │   └── manifest.webmanifest        # Progressive Web App manifest
│   └── src/
│       ├── main.tsx               # React 19 root bootstrap
│       ├── App.tsx                # 5-tab orchestrator & dead-zone state
│       ├── index.css              # Custom styling & font declarations
│       ├── vite-env.d.ts          # Window.ai & Prompt API declarations
│       ├── types/
│       │   └── cepp.ts            # TypeScript interfaces for packs, sites & chats
│       ├── services/
│       │   ├── firebase.ts        # Firebase app & App Check initialization
│       │   ├── hybridAI.ts        # Hybrid inference router & prompt logic
│       │   └── storage.ts         # IndexedDB caching & sync queue
│       ├── data/
│       │   └── cappadociaPack.ts  # Flagship offline field pack seed data
│       └── components/
│           ├── StatusHeader.tsx            # Header, destination & simulator toggle
│           ├── BrandCard.tsx               # Hero painting, metrics & dictionary
│           ├── CeppLogo.tsx                # Hexagonal painted sky logo
│           ├── ExploreTab.tsx              # Sites directory & category filters
│           ├── RouteBuilder.tsx            # Smart dynamic route calculator
│           ├── MapTab.tsx                  # Leaflet map + Offline GPS Radar
│           ├── GuideTab.tsx                # Hybrid AI conversational tour guide
│           ├── HybridThinkingIndicator.tsx # Single-line shimmer with timer
│           ├── TranslateTab.tsx            # Phrasebook & translation hub
│           ├── FaceToFaceTranslator.tsx    # 180° inverted split-screen UI
│           ├── ToolsTab.tsx                # Pulse, FX rates & safety tools
│           ├── CurrencySosWidgets.tsx      # FX converter & GPS SOS beacon
│           ├── JournalTab.tsx              # Offline photo queue & multimodal sync
│           ├── NewPackModal.tsx            # Cloud destination pack generator
│           └── AccessGate.tsx              # Optional staging preview passcode
```

---

## 7. Submission Checklist for Devpost (#BuildHybridAI)

- [x] **Firebase AI Logic:** Integrated with `InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `ONLY_IN_CLOUD`.
- [x] **Chrome On-Device AI:** Configured with Chrome Prompt API and Gemini Nano.
- [x] **Cloud Gemini 3.5 Models:** Integrated for rich pack generation, live pulse, and multimodal analysis.
- [x] **Firebase App Check:** Configured with reCAPTCHA Enterprise and debug tokens.
- [x] **PWA & Offline Service Worker:** Installable, caches all assets and seed data locally.
- [x] **Custom Domain & SSL:** Configured on `cepp.com.tr` and `cepp-hybrid-ai.web.app`.
- [x] **Open-Source License:** Apache 2.0 included in root.
- [x] **Design Polish:** Professional, intentional visual identity meeting high editorial standards.
