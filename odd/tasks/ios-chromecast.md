# iPhone + Chromecast, phase 1

Branch `feat/ios-chromecast` (stacked on feat/lym-credit → feat/caster-account). Phase 1 proves the in-app browser
can send a detected video to a Chromecast / Google TV from an iPhone (unsigned IPA, Sideloadly) and from Android.

## Specs

- S1 — "pero necesito que sea en mi app con el navegador integrado....": the existing in-app browser (`src/app/cast.tsx`)
  detects the video and sends it to the TV; no screen mirroring.
- S2 — Chromecast / Google TV target on both platforms ("¿Agrego Chromecast también en Android? — Sí, en las dos"):
  Chromecasts on the Wi-Fi appear in the cast sheet next to DLNA TVs and the TV-browser receiver, and the remote
  controls them (play, pause, seek, stop, volume, position, end of video).
- S3 — Phase 1 sends the video URL directly to Google's Default Media Receiver (`CC1AD845`), without the phone proxy.
  Videos that need the proxy (YouTube, or a candidate with cookies) are not cast to a Chromecast in phase 1: the sheet
  says so in plain Spanish instead of failing silently. DLNA and the TV-browser receiver on Android keep working exactly as today.
- S4 — iPhone install path chosen by the user: "iPhone igual, con Sideloadly (7 días)" and no paid Apple account
  ("No quiero pagarla"). A GitHub Actions macOS workflow builds an unsigned Release `.ipa` (JS bundle embedded) as an
  artifact; the README explains installing it with Sideloadly and a free Apple ID, and its limits (re-install every 7 days, no push).
- S5 — The iOS build must be signable with a free Apple ID: no push entitlement (`aps-environment`), local-network
  permission text and Bonjour services for Cast in Info.plist, a fixed `ios.bundleIdentifier`.
- S6 — "Prueba chica primero (fase 1)": proxy for iOS, YouTube on Chromecast and ad blocking on iOS are out of scope (later phases).

## Tasks

- T1 (S1, S2, S3) — Chromecast target: `react-native-google-cast` (v5 beta, New Architecture; fall back to 4.9.1 if it
  does not install/type-check), discovery in the sheet, `chromecast` CastTarget + TargetControl, direct load, proxy-needed
  message, cast UI visible when DLNA or Chromecast is available. Tests for the pure rules. Route: worker. Risk: item 5 (new native dependency). Commit: bc878ef
- T2 (S4, S5) — iOS build config in `app.json` (bundle id, infoPlist, google-cast plugin, notifications without remote
  push on iOS, deployment target) + `.github/workflows/build-ios-unsigned.yml` + README "iPhone" section. Route: worker. Risk: item 5 (CI/build). Commit: 82e0861
- T3 (all) — Independent verification + first CI run of the IPA workflow (needs push: user decision). Route: gentle-ai-verify. Verdict: S1-S6 pass in code; CI run and device tests pending (need push).

## Log

- L1 — "Vamos con la B, ojo me intereza dupliicar la pantalla solo.." → TV is "Tele con Chromecast / Google TV" →
  "pero necesito que sea en mi app con el navegador integrado...." → "como seria solo mandar el video?" (explained: the
  Chromecast plays the video by URL) → Apple: "No quiero pagarla" → "iPhone igual, con Sideloadly (7 días)" →
  "Prueba chica primero (fase 1)" → Android too: "Sí, en las dos" → PWA ruled out → "seguimos con la nativa".
- L2 — Evidence: on iOS TvCast/WebGuard are null without crashing; every cast goes through `proxiedUrl` (fails on iOS);
  `castSupported = TvCast != null` hides cast UI. Default Media Receiver cannot send headers/cookies; HLS needs CORS;
  YouTube (googlevideo) very likely fails without a proxy. Runner: macos-26 / Xcode 26.6 (fallback xcode-27 image).
- L3 — Verify (f99651f..82e0861): S1-S6 pass, no blockers. Fixed after it: Chromecast load failure has its own message
  without "Duplicar la pantalla" (absent on iPhone); `androidNotificationsEnabled: false` to avoid a second Android
  media notification. Open: bump app version (runtimeVersion appVersion 1.8.0) before releasing native builds; loadMedia has
  no own timeout; a session can start after the 20 s connect timeout; CI on macos-26 and device tests unverified.
