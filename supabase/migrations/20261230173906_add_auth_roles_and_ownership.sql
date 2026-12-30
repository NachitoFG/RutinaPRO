/*
# Add accounts with roles (admin/student) and per-user routine access

1. New Tables
- `profiles`: one row per app account, linked to Supabase auth users.
  - `id` (uuid, primary key): matches the auth user id.
  - `email` (text): account email.
  - `role` (text): 'admin' (the trainer, can edit every routine) or 'student'
    (can only view their own routine). Checked by a constraint.
  - `created_at` (timestamp): row creation time.

2. Modified Tables
- `students`: new nullable column `owner_id` (uuid) referencing `profiles(id)`
  with ON DELETE CASCADE, linking a routine to the student account that may view it.
  New index `students_owner_id_idx` on that column.

3. Security
- Enable RLS on `profiles`; SELECT only for authenticated users, scoped to their own
  row (admins may also read all profiles). No client-side writes to profiles: the role
  column must never be user-editable.
- Replace the previous public policies on `students` with role-scoped ones:
  - SELECT: authenticated users who own the routine (owner_id = auth.uid()) or are admin.
  - INSERT / UPDATE / DELETE: admin only.
- Revoke all anon-role privileges on `students`; grant SELECT, INSERT, UPDATE, DELETE
  to `authenticated` (RLS scopes the rows).
- New SECURITY DEFINER trigger function `public.handle_new_user()` on `auth.users`
  inserts: the FIRST account ever created becomes 'admin' (that will be the project
  owner); every later account becomes 'student' and automatically gets a new empty
  routine row in `students` linked via owner_id, named after the email prefix.

4. Important notes
- The role column is never writable by the client; there is no policy allowing it.
- The first person to sign up in the app becomes the admin.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON profiles;
CREATE POLICY "profiles_select_own_or_admin"
ON profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM profiles AS p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

ALTER TABLE students ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS students_owner_id_idx ON students (owner_id);

REVOKE ALL ON students FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON students TO authenticated;

DROP POLICY IF EXISTS "students_select" ON students;
DROP POLICY IF EXISTS "students_insert" ON students;
DROP POLICY IF EXISTS "students_update" ON students;
DROP POLICY IF EXISTS "students_delete" ON students;

CREATE POLICY "students_select_own_or_admin"
ON students FOR SELECT
TO authenticated
USING (
  owner_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);

CREATE POLICY "students_insert_admin"
ON students FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);

CREATE POLICY "students_update_admin"
ON students FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);

CREATE POLICY "students_delete_admin"
ON students FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_is_first boolean;
  v_role text;
  v_student_id text;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin')
  INTO v_is_first;

  IF v_is_first THEN
    v_role := 'admin';
  ELSE
    v_role := 'student';
  END IF;

  INSERT INTO public.profiles (id, email, role)
  VALUES (NEW.id, NEW.email, v_role);

  IF v_role = 'student' THEN
    v_student_id := 'alumno-' || lower(substr(replace(NEW.id::text, '-', ''), 1, 12));
    INSERT INTO public.students (id, name, goal, days, owner_id)
    VALUES (
      v_student_id,
      COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
      '',
      '[]'::jsonb,
      NEW.id
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
