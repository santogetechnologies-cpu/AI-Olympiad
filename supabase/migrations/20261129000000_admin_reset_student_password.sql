-- ============================================================
-- ADMIN: RESET A STUDENT'S PASSWORD
-- Only users with the 'admin' role may call this, and only for
-- accounts that have the 'student' role. Optionally forces the
-- student to choose a new password at next login, and signs the
-- student out of existing sessions.
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_reset_student_password(
  p_student_id UUID,
  p_new_password TEXT,
  p_require_change BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid() AND r.name = 'admin'
  ) THEN
    RAISE EXCEPTION 'Only administrators can reset student passwords';
  END IF;

  IF p_student_id = auth.uid() THEN
    RAISE EXCEPTION 'Use Change Password to update your own password';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_student_id AND r.name = 'student'
  ) OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_student_id AND r.name IN ('admin', 'academic_content_manager')
  ) THEN
    RAISE EXCEPTION 'Passwords can only be reset for student accounts';
  END IF;

  IF p_new_password IS NULL OR length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = NOW()
  WHERE id = p_student_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student login account not found';
  END IF;

  UPDATE public.profiles
  SET must_change_password = COALESCE(p_require_change, true),
      updated_at = NOW()
  WHERE id = p_student_id;

  -- Sign the student out everywhere so the old password's sessions end
  DELETE FROM auth.refresh_tokens WHERE user_id = p_student_id::text;
  DELETE FROM auth.sessions WHERE user_id = p_student_id;

  RETURN jsonb_build_object('success', true, 'must_change_password', COALESCE(p_require_change, true));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reset_student_password(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_student_password(UUID, TEXT, BOOLEAN) TO authenticated;
