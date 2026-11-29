# Task: Native Android (Kotlin + Jetpack Compose) port of Cepp — step 1: Home screen UI only

## Context
Cepp is "a friend who knows the city, in your pocket": an offline-first travel companion built for the
#BuildHybridAI hackathon (Firebase AI Logic hybrid inference, deadline 2026-12-01 01:00 GMT+3).
The working product is a React + TypeScript PWA in `web/`. We are now building a **native Android app**
in Kotlin so the same product runs on a phone with on-device Gemini Nano 4. The submission will be one
project on two platforms (Web + Android).

This step is a **timing test**: build only the Home screen as native UI, install it on my phone, and
tell me how long each phase took. AI, map, chat and other screens come later. Do not start them.

## Read first (do not skip)
1. `web/src/components/HomeTab.tsx` is the screen to port. Also read every component and helper it imports.
2. `web/src/App.tsx`: how Home is mounted, the bottom dock, and the city/pack selection.
3. `web/src/index.css` (and any other CSS the Home components use): colors, fonts, radii, spacing, shadows.
4. `web/src/data/packs.ts`, `web/src/data/cityMarkdown.ts`, `web/src/data/cities/cappadocia.md`: city data.
5. `~/.claude/projects/-home-v27-build-hybrid-ai/memory/`: read `cepp-design-direction.md`,
   `cepp-verified-data-rule.md` and `cepp-hackathon-rules.md` (official rules: later all AI must go
   through Firebase AI Logic, App Check required, no secrets in the repo, app must support English).
6. Run the PWA (`cd web && npm install && npm run dev`) and take a headless screenshot at a 390x844
   viewport. That screenshot is the visual reference. See `cepp-dev-workflow.md` in memory for the
   screenshot method.

## Goal
A native Compose Home screen that matches the PWA Home **visually and structurally**: same layout,
same bento tiles, same hero image, same typography and colors, the same dock at the bottom.
It must look like the same product. It does not need to be pixel-identical.

## Scope for this step
- Do: build the Home screen with the dock. Tiles show real content from the city file
  (cappadocia.md bundled as an asset, parsed in Kotlin), plus static hero images copied from
  `web/public/images/`.
- Do: dock buttons and tiles that lead to unbuilt screens show a placeholder screen
  ("Coming next") so tapping does not crash.
- Do: anything on Home that needs live data you cannot get natively yet (compass heading, GPS, weather,
  AI suggestion) shows a static or empty state. Leave a `// TODO(step2):` comment there.
  Never invent numbers, prices or venues (verified-data rule).
- Do not: add Firebase or AI, the map, chat, Discover, SOS logic, or any other screen.
- Do not: change anything inside `web/`.

## Environment setup (this machine: Arch Linux, no Android SDK yet; `java` and `adb` exist)
1. Check `java -version`. AGP needs JDK 17 or 21. If the installed one is wrong, install
   `jdk21-openjdk` with pacman (ask me to run it if it needs sudo) and use it via `JAVA_HOME`.
2. Install the Android command-line tools into `~/Android/Sdk` (official zip from developer.android.com,
   `cmdline-tools/latest` layout). Then use `sdkmanager` to install `platform-tools`, the latest
   stable `platforms;android-XX` and `build-tools`. Accept the licenses only after showing me the prompt.
   Set `ANDROID_HOME` in the shell you use. Do not edit my shell profile without asking.
3. Do not install Android Studio. Use the Gradle wrapper and the command line only.

## Project layout and stack
- New folder `android/` at repo root (next to `web/`). Package `com.cepp.app`, app name "Cepp".
- Kotlin, Jetpack Compose, Material 3, single Activity, Compose Navigation. minSdk 26 and the latest
  stable targetSdk. Version catalog (`gradle/libs.versions.toml`). Use only current stable library
  versions. Keep dependencies minimal: Compose BOM, activity-compose, navigation-compose, and Coil
  only if images need it.
- Copy fonts from the PWA (if they are local files) into `res/font`. If the PWA loads Google Fonts,
  download the same family's TTF files from fonts.google.com (OFL license).
- Theme tokens (colors, type scale, shapes) go in one `ui/theme/` package, mapped from the PWA CSS
  variables.
- Edge-to-edge, light status bar handling, safe-area insets like the PWA.
- Add `android/.gitignore` (build/, .gradle/, local.properties, *.keystore, google-services.json).

## Build and install on my phone
1. `./gradlew assembleDebug` must pass with no errors.
2. Install with `adb install -r`. My phone may be on USB or wireless debugging.
   If `adb devices` lists nothing, tell me exactly what to enable on the phone
   (Developer options → USB debugging, or Wireless debugging + `adb pair`) and wait.
3. Launch it and take an on-device screenshot with `adb exec-out screencap -p > android_home.png`.
   Compare it with the PWA screenshot and fix the biggest visual differences (max 2 rounds).

## Git
- Work on the current branch `redesign/friend-device-ui`. Commit only `android/` and this prompt file,
  in small commits. Never commit secrets, keystores or `local.properties`. Do not push.
  Do not create a GitHub repo.

## Report back (keep it short)
- Time spent per phase: SDK setup, project scaffold, Home UI, first successful install, polish.
- PWA vs Android screenshots side by side (file paths).
- What differs visually and why. Which `TODO(step2)` items are left.
- Your estimate, from this experience, for porting the remaining screens: Map (MapLibre Android +
  offline .pmtiles), Friend chat, Talk, Local, Discover reels, SOS, Trip/lists. Plus Firebase AI Logic
  Android with PREFER_ON_DEVICE / Gemini Nano 4 (check the FriendlyMeals-Android sample:
  github.com/FirebaseExtended/FriendlyMeals-Android for the current API).
