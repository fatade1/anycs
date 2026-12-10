-- ==========================================================================
-- NCSYF ROLE-BASED ACCESS CONTROL (RBAC) SUB-ADMIN ROLES MIGRATION
-- Supports Super Admin + Sub-Admin Module Scopes:
--   1. member_welfare      (Member Relation and Welfare -> Members module only)
--   2. national_secretary  (National Secretary -> Projects & Governance modules only)
--   3. pro                 (PRO -> Resources module only)
--   4. super_admin         (Super Admin -> All modules, Admin Team & Settings)
-- ==========================================================================

CREATE OR REPLACE FUNCTION public.has_admin_module(p_module TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
    admin_role TEXT;
    mod TEXT;
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN TRUE;
    END IF;

    SELECT LOWER(TRIM(role)) INTO admin_role
    FROM public.admin_users
    WHERE LOWER(email) = LOWER(auth.jwt()->>'email')
      AND status = 'active'
    LIMIT 1;

    IF admin_role IS NULL THEN
        RETURN FALSE;
    END IF;

    IF admin_role = 'super_admin' THEN
        RETURN TRUE;
    END IF;

    mod := LOWER(TRIM(COALESCE(p_module, '')));

    IF admin_role = 'member_welfare' THEN
        RETURN mod = 'members';
    ELSIF admin_role = 'national_secretary' THEN
        RETURN mod IN ('projects', 'governance');
    ELSIF admin_role = 'pro' THEN
        RETURN mod = 'resources';
    ELSIF admin_role IN ('regular_admin', 'admin') THEN
        RETURN mod IN ('members', 'projects', 'resources', 'gallery', 'governance');
    END IF;

    RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.has_admin_module(TEXT) TO anon, authenticated;
