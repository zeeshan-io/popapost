-- PopaPost MVP Schema
-- Migration: Initial tables for multi-tenant scheduling platform
-- Tables: organizations, memberships, channels, posts, post_channels, deliveries

-- =============================================================================
-- ORGANIZATIONS
-- =============================================================================
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  timezone TEXT NOT NULL DEFAULT 'America/Toronto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- MEMBERSHIPS (user <-> org relationship with role)
-- =============================================================================
CREATE TABLE public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, org_id)
);

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- CHANNELS (WhatsApp groups, Instagram accounts, etc.)
-- =============================================================================
CREATE TABLE public.channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('whatsapp', 'instagram', 'facebook', 'website')),
  label TEXT, -- e.g., "MK", "Rowdah" for filtering
  name TEXT NOT NULL, -- display name (e.g., group subject)
  external_id TEXT, -- platform-specific ID (e.g., JID for WhatsApp)
  metadata JSONB DEFAULT '{}', -- platform-specific data (participant count, etc.)
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_channels_org_id ON public.channels(org_id);
CREATE INDEX idx_channels_platform ON public.channels(org_id, platform);

-- =============================================================================
-- POSTS (content: image + caption, the "publication" unit)
-- =============================================================================
CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT,
  caption TEXT,
  image_path TEXT, -- Supabase Storage path
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent', 'canceled')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_posts_org_id ON public.posts(org_id);
CREATE INDEX idx_posts_status ON public.posts(org_id, status);

-- =============================================================================
-- POST_CHANNELS (which channels a post is scheduled to)
-- =============================================================================
CREATE TABLE public.post_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ, -- NULL = send now; otherwise scheduled future time
  UNIQUE (post_id, channel_id)
);

ALTER TABLE public.post_channels ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_post_channels_scheduled ON public.post_channels(scheduled_at)
  WHERE scheduled_at IS NOT NULL;

-- =============================================================================
-- DELIVERIES (individual send attempts — one per post_channel)
-- =============================================================================
CREATE TABLE public.deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  post_channel_id UUID NOT NULL REFERENCES public.post_channels(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'claimed', 'submitted', 'delivered', 'failed')),
  message_id TEXT, -- provider message ID (e.g., WAHA message ID)
  error TEXT, -- error message if failed
  claimed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_deliveries_status ON public.deliveries(status)
  WHERE status IN ('scheduled', 'claimed');
CREATE INDEX idx_deliveries_org_id ON public.deliveries(org_id);

-- =============================================================================
-- RLS POLICIES
-- =============================================================================

-- Helper: check if current user is a member of the given org
CREATE OR REPLACE FUNCTION public.user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT org_id FROM public.memberships WHERE user_id = auth.uid();
$$;

-- Organizations: users can see orgs they belong to
CREATE POLICY "members_can_view_own_orgs" ON public.organizations
  FOR SELECT USING (id IN (SELECT public.user_org_ids()));

CREATE POLICY "owners_can_update_org" ON public.organizations
  FOR UPDATE USING (
    id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Memberships: users can see memberships in their orgs
CREATE POLICY "members_can_view_org_memberships" ON public.memberships
  FOR SELECT USING (org_id IN (SELECT public.user_org_ids()));

CREATE POLICY "admins_can_manage_memberships" ON public.memberships
  FOR ALL USING (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Channels: org members can view, admins can manage
CREATE POLICY "members_can_view_channels" ON public.channels
  FOR SELECT USING (org_id IN (SELECT public.user_org_ids()));

CREATE POLICY "admins_can_manage_channels" ON public.channels
  FOR ALL USING (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Posts: all org members can create and view, admins can delete
CREATE POLICY "members_can_view_posts" ON public.posts
  FOR SELECT USING (org_id IN (SELECT public.user_org_ids()));

CREATE POLICY "members_can_create_posts" ON public.posts
  FOR INSERT WITH CHECK (org_id IN (SELECT public.user_org_ids()));

CREATE POLICY "members_can_update_own_posts" ON public.posts
  FOR UPDATE USING (
    org_id IN (SELECT public.user_org_ids())
    AND (created_by = auth.uid() OR org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    ))
  );

CREATE POLICY "admins_can_delete_posts" ON public.posts
  FOR DELETE USING (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Post_channels: same as posts
CREATE POLICY "members_can_view_post_channels" ON public.post_channels
  FOR SELECT USING (org_id IN (SELECT public.user_org_ids()));

CREATE POLICY "members_can_manage_post_channels" ON public.post_channels
  FOR ALL USING (org_id IN (SELECT public.user_org_ids()));

-- Deliveries: org members can view
CREATE POLICY "members_can_view_deliveries" ON public.deliveries
  FOR SELECT USING (org_id IN (SELECT public.user_org_ids()));

-- Deliveries are managed by Edge Functions (service role), not users directly
