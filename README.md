# Cepp — Offline-First Hybrid AI Pocket Tour Guide

> **cepp** `/tʃep/` *(noun: Turkish **cep** "pocket" + **app** — pronounced like "app" with a "c")*
> Born in Cappadocia’s valleys and underground cities where cell signal disappears.

Built for the **#BuildHybridAI (Firebase AI Logic Hackathon 2026)** using **Firebase AI Logic Hybrid Inference**, **Gemini Nano 4 in Chrome (On-Device)**, **Cloud Gemini 3.5 Flash / Flash-Lite**, **Firebase App Check**, and offline-first **PWA + IndexedDB**.

## Why Hybrid AI?

Travelers exploring volcanic valleys, underground cities (like Derinkuyu & Kaymaklı), canyons, and remote heritage trails lose cellular signal right when they need guidance most. **Cepp** uses a true three-stage hybrid loop:

1. **Cloud → Device (Field Pack Builder):** While online, Cloud Gemini (`InferenceMode.ONLY_IN_CLOUD`) generates compact, structured offline destination packs for *any* city on Earth (with Cappadocia included as a flagship built-in pack) and caches them locally in IndexedDB.
2. **On-Device Offline (Gemini Nano):** In dead-zones, Cepp routes Q&A, survival translation (with a full-screen "Show Local" card), and travel note polishing via `InferenceMode.PREFER_ON_DEVICE` / `ONLY_ON_DEVICE` — zero latency, zero roaming cost, zero signal required.
3. **Offline Queue → Cloud Multimodal:** Photos snapped in dead-zones (frescoes, rock formations, menus, trail signs) are queued locally in IndexedDB and automatically analyzed by **Cloud Gemini 2.5 Flash Multimodal** as soon as connectivity returns.

## Quick Start (`web/`)

```bash
cd web
cp .env.example .env
# Fill in your Firebase Web App config and App Check settings in web/.env
npm install
npm run dev
```

### Firebase & App Check Setup
1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Firebase AI Logic** (Gemini Developer API).
3. Enable **Firebase App Check** for your Web App:
   - For local development / hackathon demo, keep `VITE_FIREBASE_APPCHECK_DEBUG=true` in `web/.env`, open the browser DevTools console to copy the generated debug token, and register it under **App Check → Apps → Manage debug tokens**.
   - Never commit `.env` or debug tokens to version control.
4. For on-device inference in desktop Chrome, open `chrome://flags`, enable **"Gemma 4 for Built-in AI"** (Gemini Nano 4 via the Prompt API) and restart Chrome. On browsers/devices without Gemini Nano 4, Firebase AI Logic falls back to the cloud model.

## How Firebase AI Logic is used

All AI inference goes through Firebase AI Logic (`firebase/ai`), called at runtime in [`web/src/services/hybridAI.ts`](web/src/services/hybridAI.ts) and [`web/src/services/sosDescribe.ts`](web/src/services/sosDescribe.ts). Each feature picks its own inference mode (`PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`): on-device Gemini Nano 4 where privacy or no signal matters, cloud `gemini-3.5-flash` / `gemini-3.5-flash-lite` for heavier work. Firebase App Check protects every call.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
