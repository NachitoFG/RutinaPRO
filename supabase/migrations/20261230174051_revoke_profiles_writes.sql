/*
# Tighten profiles grants to read-only

1. Security changes
- Revoke INSERT, UPDATE and DELETE on `profiles` from anon and authenticated.
- The app only ever reads profiles; roles are set exclusively by the signup trigger.
  RLS already blocked those writes (no matching policies), this removes the confusing
  surface entirely.

2. Notes
- No data or column changes.
*/

REVOKE INSERT, UPDATE, DELETE ON profiles FROM anon, authenticated;
