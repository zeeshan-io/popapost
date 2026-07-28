-- Fix: infinite recursion in memberships RLS policy
-- The admins_can_manage_memberships policy has an inline subquery on memberships,
-- which triggers RLS evaluation recursively. Fix by using a SECURITY DEFINER helper.

-- Helper: returns org_ids where the user is an admin or owner (bypasses RLS)
CREATE OR REPLACE FUNCTION public.user_admin_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT org_id FROM public.memberships
  WHERE user_id = auth.uid() AND role IN ('owner', 'admin');
$$;

-- Drop the recursive policy
DROP POLICY IF EXISTS "admins_can_manage_memberships" ON public.memberships;

-- Recreate using the SECURITY DEFINER helper (no recursion)
CREATE POLICY "admins_can_manage_memberships" ON public.memberships
  FOR ALL USING (org_id IN (SELECT public.user_admin_org_ids()));

-- Also fix other policies that inline-query memberships (they'd fail for the same reason
-- when the memberships RLS policies are evaluated on the subquery)

DROP POLICY IF EXISTS "owners_can_update_org" ON public.organizations;
CREATE POLICY "owners_can_update_org" ON public.organizations
  FOR UPDATE USING (id IN (SELECT public.user_admin_org_ids()));

DROP POLICY IF EXISTS "admins_can_manage_channels" ON public.channels;
CREATE POLICY "admins_can_manage_channels" ON public.channels
  FOR ALL USING (org_id IN (SELECT public.user_admin_org_ids()));

DROP POLICY IF EXISTS "members_can_update_own_posts" ON public.posts;
CREATE POLICY "members_can_update_own_posts" ON public.posts
  FOR UPDATE USING (
    org_id IN (SELECT public.user_org_ids())
    AND (created_by = auth.uid() OR org_id IN (SELECT public.user_admin_org_ids()))
  );

DROP POLICY IF EXISTS "admins_can_delete_posts" ON public.posts;
CREATE POLICY "admins_can_delete_posts" ON public.posts
  FOR DELETE USING (org_id IN (SELECT public.user_admin_org_ids()));
