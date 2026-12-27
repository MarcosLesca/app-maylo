# Caster-only account

Branch `feat/caster-account`. A private account for another house (no ESP32 hub) that can only use the
in-app cast browser and send videos to its TV. Full members keep everything they have today.

## Specs

- S1 — The user asked: "Necesito crear otro perfil/cuenta que tenga permisos para solo transmitir...."
  The account can use: "Navegador + transmitir a la TV" and "Favoritos e historial del navegador".
- S2 — Privacy: "no tiene que compartirce entre las demas cuentas esta cuenta va a ser privada".
  Its favorites and history are its own; it never sees the members' favorites, history or any other data
  (payments, messages, tasks, shopping, bulk, receipts, chat images, queue, watch progress, reactions,
  push, anniversary date), and the members never see its favorites or history.
- S3 — Rest of the app: "Nada: abre directo en Transmitir". No tabs; the app opens straight into the cast
  browser, with its own way to sign out.
- S4 — Hub/TV: "No, solo los dos miembros". It never appears as a member on the ESP32 hub or TV avatars
  and never registers with the hub ("esta cuenta nueva va a ser para otra casa que no tiene el hub").
- S5 — TV receiver: "Solo su teléfono (aislado)". It neither publishes nor reads `cast_receivers`.
- S6 — Account creation: "Manual en Supabase". Ship a SQL script that marks an existing auth user as caster.
- S7 — Enforced in the database (RLS), not only hidden in the UI. Existing members and data are unchanged.

## Tasks

- T1 (S2, S6, S7) — Migration `0019_caster_role.sql`: `app_members.role`, `is_member()` = full members only,
  `is_caster()`, own-row read for casters, private `caster_favorites` / `caster_history`; script to add a
  caster. Route: inline. Risk: item 2. Commit: —
- T2 (S1-S5) — App: role in auth, caster-only navigation, private favorites/history, hide queue/progress/
  reactions, no receivers/hub for casters, members filter by role. Tests. Route: inline. Commit: see L5
- T3 (all) — Independent verification (security). Route: gentle-ai-verify. Verdict: S1-S7 pass (by reading; no live DB).

## Log

- L1 — "Necesito crear otro perfil/cuenta que tenga permisos para solo transmitir...."
- L2 — Decisions: scope = browser + cast + favorites/history ("ojo pero no tiene que compartirce entre las
  demas cuentas esta cuenta va a ser privada"); rest of app = "Nada: abre directo en Transmitir";
  hub = "No, solo los dos miembros"; creation = "Manual en Supabase"; receiver = "Solo su teléfono (aislado)".
- L3 — "La idea es que esta cuenta nueva va a ser para otra casa que no tiene el hub... osea solo me intereza
  compartirlo duplicando la pantalla" → clarified: "Usar el navegador de la app y mandar el video a la tele".
- L4 — Verify: S1-S7 pass. D1 fixed: if app_members has no role column (0019 not run), auth reads again without it
  and treats the row as member; README states the order (0019 → OTA → add caster). A1 accepted: the next-episode
  link stays for casters (local only, no shared data). Added static RLS test (rls-policies.test.ts). 436/436 tests,
  tsc and eslint clean.
- L5 — Commit: feat(auth): add a private cast-only account role (this branch's single commit).
