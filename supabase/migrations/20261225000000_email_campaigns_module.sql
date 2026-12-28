-- ==========================================================================
-- NCSYF BULK EMAIL CAMPAIGN MANAGEMENT MODULE MIGRATION
-- Migration: 20261225000000_email_campaigns_module.sql
-- ==========================================================================
-- Dedicated bulk campaign system powered by Zoho Campaigns (separate from
-- ZeptoMail transactional emails).
-- Tables:
--   1. public.email_campaign_templates
--   2. public.email_campaigns
--   3. public.email_campaign_recipients
--   4. public.email_campaign_events
--   5. public.email_preferences
-- ==========================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------------------
-- 1. RBAC HELPERS FOR EMAIL CAMPAIGNS
-- --------------------------------------------------------------------------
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
        RETURN mod IN ('members', 'campaigns');
    ELSIF admin_role = 'national_secretary' THEN
        RETURN mod IN ('projects', 'governance', 'campaigns');
    ELSIF admin_role = 'pro' THEN
        RETURN mod IN ('resources', 'campaigns');
    ELSIF admin_role IN ('regular_admin', 'admin') THEN
        RETURN mod IN ('members', 'projects', 'resources', 'gallery', 'governance', 'campaigns');
    END IF;

    RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.has_admin_module(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_manage_campaigns()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
    admin_role TEXT;
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN TRUE;
    END IF;

    SELECT LOWER(TRIM(role)) INTO admin_role
    FROM public.admin_users
    WHERE LOWER(email) = LOWER(auth.jwt()->>'email')
      AND status = 'active'
    LIMIT 1;

    RETURN admin_role IN ('super_admin', 'national_secretary', 'pro', 'regular_admin', 'admin');
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_manage_campaigns() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_send_campaigns()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
    admin_role TEXT;
BEGIN
    IF auth.role() = 'service_role' THEN
        RETURN TRUE;
    END IF;

    SELECT LOWER(TRIM(role)) INTO admin_role
    FROM public.admin_users
    WHERE LOWER(email) = LOWER(auth.jwt()->>'email')
      AND status = 'active'
    LIMIT 1;

    RETURN admin_role IN ('super_admin', 'national_secretary');
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_send_campaigns() TO anon, authenticated;

-- --------------------------------------------------------------------------
-- 2. EMAIL CAMPAIGN TEMPLATES
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_campaign_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN (
        'seasonal_greetings',
        'organisational_announcements',
        'event_invitations',
        'general_communications',
        'important_notices'
    )),
    layout TEXT NOT NULL DEFAULT 'official_letter' CHECK (layout IN (
        'official_letter',
        'featured_banner',
        'event_card',
        'minimal_brief'
    )),
    subject_template TEXT NOT NULL,
    preview_text_template TEXT NOT NULL DEFAULT '',
    body_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
    html_template TEXT,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trigger_email_campaign_templates_updated_at ON public.email_campaign_templates;
CREATE TRIGGER trigger_email_campaign_templates_updated_at
    BEFORE UPDATE ON public.email_campaign_templates
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- --------------------------------------------------------------------------
-- 3. EMAIL CAMPAIGNS
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    subject TEXT NOT NULL,
    preview_text TEXT NOT NULL DEFAULT '',
    sender_name TEXT NOT NULL DEFAULT 'NCSYF Secretariat',
    sender_email TEXT NOT NULL DEFAULT 'admin@ncsyf.com.ng',
    category TEXT NOT NULL CHECK (category IN (
        'seasonal_greetings',
        'organisational_announcements',
        'event_invitations',
        'general_communications',
        'important_notices'
    )),
    template_id UUID REFERENCES public.email_campaign_templates(id) ON DELETE SET NULL,
    layout TEXT NOT NULL DEFAULT 'official_letter' CHECK (layout IN (
        'official_letter',
        'featured_banner',
        'event_card',
        'minimal_brief'
    )),
    include_logo BOOLEAN NOT NULL DEFAULT true,
    content_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
    html_content TEXT NOT NULL DEFAULT '',
    text_content TEXT NOT NULL DEFAULT '',
    audience_mode TEXT NOT NULL DEFAULT 'all_eligible' CHECK (audience_mode IN (
        'all_eligible',
        'selected',
        'filtered'
    )),
    audience_filters JSONB NOT NULL DEFAULT '{}'::jsonb,
    selected_member_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft',
        'scheduled',
        'queued',
        'sending',
        'paused',
        'sent',
        'partially_completed',
        'failed',
        'cancelled'
    )),
    provider TEXT NOT NULL DEFAULT 'zoho_campaigns',
    provider_campaign_key TEXT,
    provider_list_key TEXT,
    provider_status_message TEXT,
    scheduled_at TIMESTAMPTZ,
    scheduled_timezone TEXT NOT NULL DEFAULT 'Africa/Lagos',
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    total_recipients INTEGER NOT NULL DEFAULT 0,
    excluded_count INTEGER NOT NULL DEFAULT 0,
    accepted_count INTEGER NOT NULL DEFAULT 0,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    bounced_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    opened_count INTEGER NOT NULL DEFAULT 0,
    unique_opened_count INTEGER NOT NULL DEFAULT 0,
    clicked_count INTEGER NOT NULL DEFAULT 0,
    unique_clicked_count INTEGER NOT NULL DEFAULT 0,
    unsubscribed_count INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    created_by_name TEXT,
    created_by_email TEXT,
    updated_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    updated_by_name TEXT,
    approved_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    approved_by_name TEXT,
    approved_at TIMESTAMPTZ,
    sent_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    sent_by_name TEXT,
    cancelled_by TEXT REFERENCES public.admin_users(id) ON DELETE SET NULL,
    cancelled_by_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_campaigns_status ON public.email_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_category ON public.email_campaigns(category);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_scheduled_at ON public.email_campaigns(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_created_at ON public.email_campaigns(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_campaigns_provider_key ON public.email_campaigns(provider_campaign_key);

DROP TRIGGER IF EXISTS trigger_email_campaigns_updated_at ON public.email_campaigns;
CREATE TRIGGER trigger_email_campaigns_updated_at
    BEFORE UPDATE ON public.email_campaigns
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- --------------------------------------------------------------------------
-- 4. EMAIL CAMPAIGN RECIPIENTS (UNIQUE PER CAMPAIGN + NORMALIZED EMAIL)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_campaign_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.email_campaigns(id) ON DELETE CASCADE,
    member_profile_id UUID REFERENCES public.member_profiles(id) ON DELETE SET NULL,
    member_id TEXT,
    member_name TEXT,
    state_chapter TEXT,
    mda TEXT,
    category TEXT,
    normalized_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
        'queued',
        'accepted',
        'delivered',
        'bounced',
        'failed',
        'unsubscribed',
        'suppressed',
        'skipped'
    )),
    batch_number INTEGER NOT NULL DEFAULT 1,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    provider_message_id TEXT,
    error_message TEXT,
    accepted_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    opened_at TIMESTAMPTZ,
    clicked_at TIMESTAMPTZ,
    bounced_at TIMESTAMPTZ,
    unsubscribed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_email_campaign_recipient UNIQUE (campaign_id, normalized_email)
);

CREATE INDEX IF NOT EXISTS idx_ecr_campaign_status ON public.email_campaign_recipients(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_ecr_member_profile ON public.email_campaign_recipients(member_profile_id);
CREATE INDEX IF NOT EXISTS idx_ecr_normalized_email ON public.email_campaign_recipients(normalized_email);
CREATE INDEX IF NOT EXISTS idx_ecr_provider_msg_id ON public.email_campaign_recipients(provider_message_id);

DROP TRIGGER IF EXISTS trigger_email_campaign_recipients_updated_at ON public.email_campaign_recipients;
CREATE TRIGGER trigger_email_campaign_recipients_updated_at
    BEFORE UPDATE ON public.email_campaign_recipients
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- --------------------------------------------------------------------------
-- 5. EMAIL CAMPAIGN EVENTS & AUDIT LOG
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_campaign_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID REFERENCES public.email_campaigns(id) ON DELETE CASCADE,
    recipient_id UUID REFERENCES public.email_campaign_recipients(id) ON DELETE SET NULL,
    provider_event_id TEXT UNIQUE,
    event_type TEXT NOT NULL,
    actor_email TEXT,
    actor_name TEXT,
    actor_role TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ece_campaign_occurred ON public.email_campaign_events(campaign_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ece_event_type ON public.email_campaign_events(event_type);

-- --------------------------------------------------------------------------
-- 6. EMAIL COMMUNICATION PREFERENCES & SUPPRESSION LIST
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_profile_id UUID UNIQUE REFERENCES public.member_profiles(id) ON DELETE CASCADE,
    normalized_email TEXT UNIQUE NOT NULL,
    allow_seasonal_greetings BOOLEAN NOT NULL DEFAULT true,
    allow_organisational_announcements BOOLEAN NOT NULL DEFAULT true,
    allow_event_invitations BOOLEAN NOT NULL DEFAULT true,
    allow_general_communications BOOLEAN NOT NULL DEFAULT true,
    unsubscribed_all_marketing BOOLEAN NOT NULL DEFAULT false,
    is_suppressed BOOLEAN NOT NULL DEFAULT false,
    suppression_reason TEXT,
    suppressed_at TIMESTAMPTZ,
    unsubscribed_at TIMESTAMPTZ,
    source TEXT NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_preferences_email ON public.email_preferences(normalized_email);
CREATE INDEX IF NOT EXISTS idx_email_preferences_suppressed ON public.email_preferences(is_suppressed);

DROP TRIGGER IF EXISTS trigger_email_preferences_updated_at ON public.email_preferences;
CREATE TRIGGER trigger_email_preferences_updated_at
    BEFORE UPDATE ON public.email_preferences
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- --------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- --------------------------------------------------------------------------
ALTER TABLE public.email_campaign_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_campaign_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_campaign_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_preferences ENABLE ROW LEVEL SECURITY;

-- email_campaign_templates: Strictly authorized admins only
DROP POLICY IF EXISTS "Admins can view campaign templates" ON public.email_campaign_templates;
CREATE POLICY "Admins can view campaign templates"
    ON public.email_campaign_templates FOR SELECT
    TO authenticated
    USING (public.has_admin_module('campaigns'));

DROP POLICY IF EXISTS "Campaign managers can manage templates" ON public.email_campaign_templates;
CREATE POLICY "Campaign managers can manage templates"
    ON public.email_campaign_templates FOR ALL
    TO authenticated
    USING (public.can_manage_campaigns())
    WITH CHECK (public.can_manage_campaigns());

-- email_campaigns: Strictly authorized admins only (members/anon have zero access)
DROP POLICY IF EXISTS "Admins can view campaigns" ON public.email_campaigns;
CREATE POLICY "Admins can view campaigns"
    ON public.email_campaigns FOR SELECT
    TO authenticated
    USING (public.has_admin_module('campaigns'));

DROP POLICY IF EXISTS "Campaign managers can create campaigns" ON public.email_campaigns;
CREATE POLICY "Campaign managers can create campaigns"
    ON public.email_campaigns FOR INSERT
    TO authenticated
    WITH CHECK (public.can_manage_campaigns());

DROP POLICY IF EXISTS "Campaign managers can update campaigns" ON public.email_campaigns;
CREATE POLICY "Campaign managers can update campaigns"
    ON public.email_campaigns FOR UPDATE
    TO authenticated
    USING (public.can_manage_campaigns())
    WITH CHECK (public.can_manage_campaigns());

DROP POLICY IF EXISTS "Campaign senders can delete draft campaigns" ON public.email_campaigns;
CREATE POLICY "Campaign senders can delete draft campaigns"
    ON public.email_campaigns FOR DELETE
    TO authenticated
    USING (public.can_send_campaigns() AND status = 'draft');

-- email_campaign_recipients: Strictly authorized admins only
DROP POLICY IF EXISTS "Admins can view campaign recipients" ON public.email_campaign_recipients;
CREATE POLICY "Admins can view campaign recipients"
    ON public.email_campaign_recipients FOR SELECT
    TO authenticated
    USING (public.has_admin_module('campaigns'));

DROP POLICY IF EXISTS "Campaign managers can manage campaign recipients" ON public.email_campaign_recipients;
CREATE POLICY "Campaign managers can manage campaign recipients"
    ON public.email_campaign_recipients FOR ALL
    TO authenticated
    USING (public.can_manage_campaigns())
    WITH CHECK (public.can_manage_campaigns());

-- email_campaign_events: Strictly authorized admins only
DROP POLICY IF EXISTS "Admins can view campaign events" ON public.email_campaign_events;
CREATE POLICY "Admins can view campaign events"
    ON public.email_campaign_events FOR SELECT
    TO authenticated
    USING (public.has_admin_module('campaigns'));

DROP POLICY IF EXISTS "Campaign managers can insert campaign events" ON public.email_campaign_events;
CREATE POLICY "Campaign managers can insert campaign events"
    ON public.email_campaign_events FOR INSERT
    TO authenticated
    WITH CHECK (public.can_manage_campaigns());

-- email_preferences: Members may only view/update their own record; admins can manage
DROP POLICY IF EXISTS "Members can view own email preferences" ON public.email_preferences;
CREATE POLICY "Members can view own email preferences"
    ON public.email_preferences FOR SELECT
    TO authenticated
    USING (
        member_profile_id IN (
            SELECT id FROM public.member_profiles WHERE user_id = auth.uid()
        )
        OR public.has_admin_module('campaigns')
    );

DROP POLICY IF EXISTS "Members can update own email preferences" ON public.email_preferences;
CREATE POLICY "Members can update own email preferences"
    ON public.email_preferences FOR UPDATE
    TO authenticated
    USING (
        member_profile_id IN (
            SELECT id FROM public.member_profiles WHERE user_id = auth.uid()
        )
        OR public.can_manage_campaigns()
    )
    WITH CHECK (
        member_profile_id IN (
            SELECT id FROM public.member_profiles WHERE user_id = auth.uid()
        )
        OR public.can_manage_campaigns()
    );

DROP POLICY IF EXISTS "Service role and campaign managers can insert preferences" ON public.email_preferences;
CREATE POLICY "Service role and campaign managers can insert preferences"
    ON public.email_preferences FOR INSERT
    TO authenticated
    WITH CHECK (public.can_manage_campaigns());

-- --------------------------------------------------------------------------
-- 8. SEED DEFAULT SYSTEM TEMPLATES (IDEMPOTENT)
-- --------------------------------------------------------------------------
INSERT INTO public.email_campaign_templates (
    slug, name, category, layout, subject_template, preview_text_template, body_blocks, is_system
)
VALUES
(
    'christmas_greetings',
    'Christmas Greetings',
    'seasonal_greetings',
    'featured_banner',
    'Season''s Greetings from the Nigeria Civil Service Youths'' Forum',
    'Warm wishes of peace, joy, and renewed dedication to public service this Christmas.',
    '[
      {"type":"heading","level":2,"text":"Warm Christmas Greetings to Our Members"},
      {"type":"paragraph","text":"Dear {{first_name}}, on behalf of the National Executive Council and the entire Secretariat of the Nigeria Civil Service Youths'' Forum (NCSYF), we extend warm wishes of peace, joy, and goodwill to you and your loved ones this Christmas season."},
      {"type":"paragraph","text":"Your commitment to integrity, innovation, and excellence across Nigeria''s Federal, State, and Local Government institutions continues to inspire meaningful reform and strengthen public trust."},
      {"type":"callout","title":"Looking Ahead Together","text":"As we reflect on a year of impactful service, let us carry forward the spirit of unity, empathy, and shared responsibility into the year ahead."},
      {"type":"button","label":"Visit the NCSYF Member Portal","url":"https://www.ncsyf.com.ng/dashboard","variant":"gold"}
    ]'::jsonb,
    true
),
(
    'new_year_greetings',
    'New Year Greetings',
    'seasonal_greetings',
    'featured_banner',
    'Happy New Year from NCSYF — Renewing Our Commitment to Service',
    'Stepping into a new year of collaboration, growth, and nation-building.',
    '[
      {"type":"heading","level":2,"text":"Happy New Year from the National Secretariat"},
      {"type":"paragraph","text":"Dear {{first_name}}, as we welcome a new year, the Nigeria Civil Service Youths'' Forum celebrates your resilience, professionalism, and dedication to public service."},
      {"type":"paragraph","text":"In the year ahead, we remain focused on strengthening state chapters, expanding Track A and Track B national initiatives, and unlocking leadership development opportunities for young civil servants nationwide."},
      {"type":"button","label":"Explore Upcoming Initiatives","url":"https://www.ncsyf.com.ng/projects","variant":"primary"}
    ]'::jsonb,
    true
),
(
    'general_announcement',
    'General Organisational Announcement',
    'organisational_announcements',
    'official_letter',
    'Official Announcement from the NCSYF National Secretariat',
    'Important programme updates and organisational highlights for members.',
    '[
      {"type":"heading","level":2,"text":"Official Secretariat Announcement"},
      {"type":"paragraph","text":"Dear {{first_name}}, this communication shares an important update from the National Secretariat of the Nigeria Civil Service Youths'' Forum (NCSYF)."},
      {"type":"paragraph","text":"Replace this section with your key announcement details, timelines, eligibility information, and relevant actions for serving officers across all 37 chapters."},
      {"type":"callout","title":"Key Action Required","text":"Summarise deadlines, submission portals, or chapter coordination instructions here."},
      {"type":"button","label":"Read Full Update","url":"https://www.ncsyf.com.ng/resources","variant":"primary"}
    ]'::jsonb,
    true
),
(
    'event_invitation',
    'Official Event Invitation',
    'event_invitations',
    'event_card',
    'Invitation: Upcoming NCSYF National Engagement',
    'Reserve your place for an official forum summit, workshop, or briefing.',
    '[
      {"type":"heading","level":2,"text":"You Are Cordially Invited"},
      {"type":"paragraph","text":"Dear {{first_name}}, the Nigeria Civil Service Youths'' Forum is pleased to invite you to participate in our upcoming engagement bringing together young civil servants and reform leaders."},
      {"type":"callout","title":"Event Details","text":"Date: [Insert Date] | Time: [Insert Time, WAT] | Venue: [Insert Venue or Virtual Link] | Host: National Secretariat"},
      {"type":"paragraph","text":"Kindly review the programme outline and confirm your participation ahead of the registration deadline."},
      {"type":"button","label":"Confirm Attendance","url":"https://www.ncsyf.com.ng/dashboard","variant":"gold"}
    ]'::jsonb,
    true
),
(
    'leadership_message',
    'Message from National Leadership',
    'important_notices',
    'official_letter',
    'Official Notice from NCSYF National Leadership',
    'A direct message from the National Executive Council to all serving members.',
    '[
      {"type":"heading","level":2,"text":"Message from the National Executive Council"},
      {"type":"paragraph","text":"Dear {{first_name}}, on behalf of the National Executive Council of the Nigeria Civil Service Youths'' Forum, I write to share an official briefing regarding our shared mandate and institutional priorities."},
      {"type":"paragraph","text":"Include the key directives, governance resolutions, or operational notices applicable to all verified members of the Forum."},
      {"type":"button","label":"Open Governance & Portal Updates","url":"https://www.ncsyf.com.ng/governance","variant":"primary"}
    ]'::jsonb,
    true
)
ON CONFLICT (slug) DO NOTHING;
