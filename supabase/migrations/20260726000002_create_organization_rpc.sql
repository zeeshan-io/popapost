-- Org onboarding: RPC to atomically create an org + owner membership
-- This runs as SECURITY DEFINER so it bypasses RLS (the user has no org yet)

CREATE OR REPLACE FUNCTION public.create_organization(
  org_name TEXT,
  org_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_org_id UUID;
BEGIN
  -- Validate inputs
  IF org_name IS NULL OR length(trim(org_name)) < 2 THEN
    RAISE EXCEPTION 'Organization name must be at least 2 characters';
  END IF;

  IF org_slug IS NULL OR length(trim(org_slug)) < 2 THEN
    RAISE EXCEPTION 'Organization slug must be at least 2 characters';
  END IF;

  -- Check slug uniqueness
  IF EXISTS (SELECT 1 FROM public.organizations WHERE slug = org_slug) THEN
    RAISE EXCEPTION 'Organization slug already taken';
  END IF;

  -- Check user doesn't already have an org (MVP: one org per user)
  IF EXISTS (SELECT 1 FROM public.memberships WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'User already belongs to an organization';
  END IF;

  -- Create org
  INSERT INTO public.organizations (name, slug)
  VALUES (trim(org_name), org_slug)
  RETURNING id INTO new_org_id;

  -- Create owner membership
  INSERT INTO public.memberships (user_id, org_id, role)
  VALUES (auth.uid(), new_org_id, 'owner');

  RETURN new_org_id;
END;
$$;
