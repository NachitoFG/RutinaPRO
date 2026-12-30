# Project memory

## Product intent & audience

- Gym routine app ("RutinaPro"): gym owner/trainer (admin) manages routines for multiple students (alumnos); each student sees only their own routine.
- Bilingual context: user communicates in Spanish; app UI in Spanish.
- Multi-user with authentication via email sign-up; first registered account becomes admin, later registrations become students with an auto-created empty routine.

## Brand personality & voice

- Not yet established; inferred from existing app code. Spanish-facing UI. Login screen is titled "RutinaPro".

## Visual design & UX direction

- Vite + React (TSX) + Tailwind CSS + lucide-react icons; `@/` path alias.
- Login screen (no external props required), top-right sign-out button.
- Role-adaptive UI: admin sees student selector and "Modo Entrenador" (edit any routine); students land directly on their own routine with no selector or editing controls.
- Loading screen with "Cargando rutinas... sincronizando datos" state exists; it must only appear after a session exists — unauthenticated users should land directly on the login screen.

## Decisions, constraints & rationale

- Role-based authorization enforced at the database level (not just in UI): only admins can write/delete routines; students can read only their own row. Restrictive write permissions on the accounts table.
- Supabase is the active persistence layer (connection already established); auth and data security handled through it.
- Student routines are created automatically at sign-up, pre-filled empty, so the admin can populate them via Modo Entrenador.
- App requires login to display any data (no anonymous read access).
- External dependencies only if required by migrated code; JS adapted to TSX.
- Fixed bug: auth-state flow ordering caused the app to get stuck on the loading screen when no session existed; login screen must render before loading data. Also removed a duplicate login block left from legacy code migration.

## Open questions & assumptions

- Assumption: first registrant is the owner/admin — user must sign up first to claim the role.
- Unknown: whether the auth-stuck-on-loading issue recurs with an active session (user was told to report back).
- Unknown: whether admin needs extra capabilities (notifications, scheduling, progress tracking) beyond routine CRUD.
- Unknown: how students receive their access (user plans to share via Bolt Publish + WhatsApp).
- Unknown: whether pasted legacy code introduced external dependencies or its own data model that still needs alignment with the Supabase schema.