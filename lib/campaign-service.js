/**
 * ==============================================================================
 * NCSYF BULK EMAIL CAMPAIGN SERVICE
 * ==============================================================================
 * Server-side orchestration for Email Campaigns:
 *   - Role-based authorization (verified against admin_users)
 *   - Audience segmentation using real member_profiles fields
 *   - Duplicate, invalid, suppressed, and unsubscribe exclusions
 *   - Masked email display to avoid unnecessary exposure
 *   - Persistent Supabase storage (with deterministic in-memory store for tests)
 *   - Controlled-batch dispatch with transient-failure retries & cancellation
 *   - Signed preference/unsubscribe token handling
 *   - Delivery webhooks & reporting API sync (distinguishes accepted vs delivered)
 *
 * Strictly independent from ZeptoMail transactional email service.
 * ==============================================================================
 */

const crypto = require('crypto');
const { getSupabaseAdminClient } = require('./supabase-server');
const { getCampaignProvider } = require('./campaign-providers');
const {
  CAMPAIGN_CATEGORIES,
  CAMPAIGN_LAYOUTS,
  SYSTEM_TEMPLATES,
  getCategoryMeta,
  validateEmailContent,
  renderCampaignEmail
} = require('./campaign-templates');

const APPROVED_SENDER_DOMAINS = ['ncsyf.com.ng'];
const DEFAULT_APPROVED_SENDERS = [
  'admin@ncsyf.com.ng',
  'communications@ncsyf.com.ng',
  'secretariat@ncsyf.com.ng'
];

const CAMPAIGN_ROLE_PERMISSIONS = {
  super_admin: new Set([
    'view', 'create', 'edit', 'select_recipients', 'test_send',
    'approve', 'schedule', 'send', 'send_all', 'pause', 'cancel',
    'view_analytics', 'manage_preferences', 'delete_draft'
  ]),
  national_secretary: new Set([
    'view', 'create', 'edit', 'select_recipients', 'test_send',
    'approve', 'schedule', 'send', 'send_all', 'pause', 'cancel',
    'view_analytics', 'delete_draft'
  ]),
  pro: new Set([
    'view', 'create', 'edit', 'select_recipients', 'test_send',
    'schedule', 'view_analytics'
  ]),
  regular_admin: new Set([
    'view', 'create', 'edit', 'select_recipients', 'test_send',
    'view_analytics'
  ]),
  member_welfare: new Set([
    'view', 'view_analytics'
  ])
};

const TEST_ROLE_TOKENS = {
  'test-super-admin-token': { id: 'adm-super', name: 'Super Admin Tester', email: 'admin@ncsyf.com.ng', role: 'super_admin', status: 'active' },
  'test-national-secretary-token': { id: 'adm-sec', name: 'National Secretary Tester', email: 'secretary@ncsyf.com.ng', role: 'national_secretary', status: 'active' },
  'test-pro-token': { id: 'adm-pro', name: 'PRO Tester', email: 'pro@ncsyf.com.ng', role: 'pro', status: 'active' },
  'test-regular-admin-token': { id: 'adm-reg', name: 'Regular Admin Tester', email: 'regular@ncsyf.com.ng', role: 'regular_admin', status: 'active' },
  'test-welfare-token': { id: 'adm-welfare', name: 'Welfare Tester', email: 'welfare@ncsyf.com.ng', role: 'member_welfare', status: 'active' }
};

// In-memory store strictly for NODE_ENV=test / unit testing
const testStore = {
  members: [],
  campaigns: new Map(),
  recipients: new Map(), // campaignId -> Map(normalizedEmail -> rec)
  events: [],
  providerEventIds: new Set(),
  preferences: new Map() // normalizedEmail -> pref
};

function useTestStore() {
  return process.env.NODE_ENV === 'test' || process.env.CAMPAIGN_USE_MEMORY_STORE === 'true';
}

function resetTestStore(seedMembers = null) {
  testStore.campaigns.clear();
  testStore.recipients.clear();
  testStore.events = [];
  testStore.providerEventIds.clear();
  testStore.preferences.clear();
  if (Array.isArray(seedMembers)) {
    testStore.members = seedMembers.map((m) => ({ ...m }));
  } else {
    testStore.members = [
      {
        id: '11111111-1111-1111-1111-111111111101',
        member_id: 'NCSYF-2026-0001',
        email: 'member.fct@mda.gov.ng',
        first_name: 'Aisha',
        last_name: 'Bello',
        category: 'full',
        tier: 'federal',
        mda: 'Federal Ministry of Finance',
        state_chapter: 'FCT (Abuja)',
        gender: 'Female',
        status: 'verified'
      },
      {
        id: '11111111-1111-1111-1111-111111111102',
        member_id: 'NCSYF-2026-0002',
        email: 'member.lagos@state.gov.ng',
        first_name: 'Chinedu',
        last_name: 'Okafor',
        category: 'full',
        tier: 'state',
        mda: 'Lagos State Ministry of Education',
        state_chapter: 'Lagos',
        gender: 'Male',
        status: 'verified'
      },
      {
        id: '11111111-1111-1111-1111-111111111103',
        member_id: 'NCSYF-2026-0003',
        email: 'associate.kano@state.gov.ng',
        first_name: 'Ibrahim',
        last_name: 'Sani',
        category: 'associate',
        tier: 'state',
        mda: 'Kano State Civil Service Commission',
        state_chapter: 'Kano',
        gender: 'Male',
        status: 'verified'
      },
      {
        id: '11111111-1111-1111-1111-111111111104',
        member_id: 'NCSYF-2026-0004',
        email: 'pending.enugu@mda.gov.ng',
        first_name: 'Ngozi',
        last_name: 'Eze',
        category: 'full',
        tier: 'federal',
        mda: 'Federal Ministry of Health',
        state_chapter: 'Enugu',
        gender: 'Female',
        status: 'pending'
      },
      {
        id: '11111111-1111-1111-1111-111111111105',
        member_id: 'NCSYF-2026-0005',
        email: 'MEMBER.FCT@mda.gov.ng',
        first_name: 'Aisha Duplicate',
        last_name: 'Bello',
        category: 'full',
        tier: 'federal',
        mda: 'Federal Ministry of Finance',
        state_chapter: 'FCT (Abuja)',
        gender: 'Female',
        status: 'verified'
      },
      {
        id: '11111111-1111-1111-1111-111111111106',
        member_id: 'NCSYF-2026-0006',
        email: 'not-a-valid-email',
        first_name: 'Invalid',
        last_name: 'Record',
        category: 'full',
        tier: 'lga',
        mda: 'Local Government Secretariat',
        state_chapter: 'Oyo',
        gender: 'Male',
        status: 'verified'
      }
    ];
  }
}

function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const cleaned = email.trim();
  if (/[\r\n]/.test(cleaned) || cleaned.length > 254) return false;
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleaned);
}

function sanitizeHeader(val) {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim();
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function maskEmail(email) {
  const clean = normalizeEmail(email);
  const parts = clean.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const domain = parts[1];
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

function isApprovedSenderEmail(email) {
  const clean = normalizeEmail(email);
  if (!isValidEmail(clean)) return false;
  const envSender = normalizeEmail(process.env.ZOHO_CAMPAIGNS_SENDER_EMAIL || '');
  if (DEFAULT_APPROVED_SENDERS.includes(clean)) return true;
  if (envSender && clean === envSender) return true;
  const domain = clean.split('@')[1];
  return APPROVED_SENDER_DOMAINS.includes(domain);
}

function hasPermission(role, permission) {
  const r = String(role || '').toLowerCase().trim();
  const normalized = (r === 'admin') ? 'regular_admin' : r;
  const perms = CAMPAIGN_ROLE_PERMISSIONS[normalized];
  if (!perms) return false;
  return perms.has(permission);
}

function getPermissionsArray(role) {
  const r = String(role || '').toLowerCase().trim();
  const normalized = (r === 'admin') ? 'regular_admin' : r;
  return Array.from(CAMPAIGN_ROLE_PERMISSIONS[normalized] || []);
}

function getUnsubscribeSecret() {
  return process.env.CAMPAIGN_UNSUBSCRIBE_SECRET || process.env.ZOHO_CAMPAIGNS_WEBHOOK_SECRET || 'ncsyf-dev-pref-secret-change-in-prod';
}

function createPreferenceToken(email, memberProfileId = null) {
  const payloadObj = {
    e: normalizeEmail(email),
    m: memberProfileId || null,
    iat: Date.now()
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getUnsubscribeSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyPreferenceToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { ok: false, error: 'Invalid preference token.' };
  }
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) {
    return { ok: false, error: 'Malformed preference token.' };
  }
  const expected = crypto.createHmac('sha256', getUnsubscribeSecret()).update(payloadB64).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Signature verification failed.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed || !isValidEmail(parsed.e)) {
      return { ok: false, error: 'Invalid token email payload.' };
    }
    return { ok: true, email: normalizeEmail(parsed.e), memberProfileId: parsed.m || null };
  } catch (_) {
    return { ok: false, error: 'Corrupted token payload.' };
  }
}

/**
 * Server-side authorization for Email Campaigns API endpoints
 */
async function verifyCampaignAdmin(authHeader, requiredPermission = 'view') {
  if (!authHeader || typeof authHeader !== 'string') {
    return { ok: false, status: 401, error: 'Unauthorized: Administrator authentication required.' };
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'Unauthorized: Expected Bearer token.' };
  }

  const token = match[1].trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Unauthorized: Empty authentication token.' };
  }

  let adminRecord = null;

  // Deterministic role-scoped test tokens strictly in NODE_ENV=test
  if (process.env.NODE_ENV === 'test' && TEST_ROLE_TOKENS[token]) {
    adminRecord = { ...TEST_ROLE_TOKENS[token] };
  } else {
    const client = getSupabaseAdminClient();
    if (!client) {
      return { ok: false, status: 503, error: 'Database authentication service unavailable.' };
    }

    try {
      // Primary: Verify real Supabase Auth JWT and fetch active admin_users record
      const { data: authData, error: authErr } = await client.auth.getUser(token);
      if (!authErr && authData && authData.user && authData.user.email) {
        const { data: rec } = await client
          .from('admin_users')
          .select('id, name, email, role, status')
          .ilike('email', authData.user.email)
          .maybeSingle();

        if (!rec || rec.status !== 'active') {
          return { ok: false, status: 403, error: 'Forbidden: Active administrator account required.' };
        }
        adminRecord = rec;
      } else if (token.startsWith('ncsyf_admin_')) {
        // Legacy Admin Portal session token: strictly verify email exists and is active in admin_users
        let decodedEmail = '';
        try {
          const decoded = Buffer.from(token.replace(/^ncsyf_admin_/, ''), 'base64').toString('utf8');
          decodedEmail = decoded.split(':')[0].trim().toLowerCase();
        } catch (_) {}

        if (!isValidEmail(decodedEmail)) {
          return { ok: false, status: 401, error: 'Unauthorized: Invalid administrator session token.' };
        }

        const { data: rec } = await client
          .from('admin_users')
          .select('id, name, email, role, status')
          .ilike('email', decodedEmail)
          .maybeSingle();

        if (!rec || rec.status !== 'active') {
          return { ok: false, status: 403, error: 'Forbidden: Active administrator account required.' };
        }
        adminRecord = rec;
      } else {
        return { ok: false, status: 401, error: 'Unauthorized: Invalid or expired administrator session token.' };
      }
    } catch (err) {
      return { ok: false, status: 401, error: 'Unauthorized: Failed to verify administrator session.' };
    }
  }

  if (requiredPermission && !hasPermission(adminRecord.role, requiredPermission)) {
    return {
      ok: false,
      status: 403,
      error: `Forbidden: Your role (${adminRecord.role}) does not have permission to "${requiredPermission}" in Email Campaigns.`
    };
  }

  return {
    ok: true,
    admin: {
      ...adminRecord,
      permissions: getPermissionsArray(adminRecord.role)
    }
  };
}

async function fetchAllMembers() {
  if (useTestStore()) {
    return testStore.members.slice();
  }
  const client = getSupabaseAdminClient();
  if (!client) return [];

  const { data, error } = await client
    .from('member_profiles')
    .select('id, member_id, email, first_name, last_name, category, tier, mda, state_chapter, gender, status');

  if (!error && Array.isArray(data)) {
    return data;
  }

  // Fallback to existing SECURITY DEFINER RPC
  if (typeof client.rpc === 'function') {
    const { data: rpcMembers, error: rpcErr } = await client.rpc('get_all_member_profiles_admin');
    if (!rpcErr && Array.isArray(rpcMembers)) {
      return rpcMembers;
    }
  }
  return [];
}

async function fetchPreferencesMap() {
  const map = new Map();
  if (useTestStore()) {
    for (const [k, v] of testStore.preferences.entries()) {
      map.set(k, v);
    }
    return map;
  }
  const client = getSupabaseAdminClient();
  if (!client) return map;

  const { data, error } = await client.from('email_preferences').select('*');
  if (!error && Array.isArray(data)) {
    for (const row of data) {
      map.set(normalizeEmail(row.normalized_email), row);
    }
  }
  return map;
}

function isExcludedByPreferences(pref, category) {
  if (!pref) return { excluded: false, reason: null };
  if (pref.is_suppressed) {
    return { excluded: true, reason: pref.suppression_reason || 'suppressed' };
  }

  const catMeta = getCategoryMeta(category);
  if (!catMeta.allowOptOut) {
    // Operational / important notices ignore optional marketing opt-outs (but still obey hard suppression above)
    return { excluded: false, reason: null };
  }

  if (pref.unsubscribed_all_marketing) {
    return { excluded: true, reason: 'unsubscribed_all' };
  }
  if (catMeta.prefField && pref[catMeta.prefField] === false) {
    return { excluded: true, reason: `opted_out_${category}` };
  }
  return { excluded: false, reason: null };
}

function matchesAudienceFilters(member, filters = {}) {
  if (!filters || typeof filters !== 'object') return true;
  const checkIn = (fieldVal, filterVal) => {
    if (!filterVal || (Array.isArray(filterVal) && filterVal.length === 0)) return true;
    const normMember = String(fieldVal || '').trim().toLowerCase();
    if (Array.isArray(filterVal)) {
      return filterVal.some((v) => String(v || '').trim().toLowerCase() === normMember);
    }
    return String(filterVal).trim().toLowerCase() === normMember;
  };

  if (!checkIn(member.state_chapter, filters.state_chapter || filters.stateChapter)) return false;
  if (!checkIn(member.mda, filters.mda)) return false;
  if (!checkIn(member.category, filters.category)) return false;
  if (!checkIn(member.tier, filters.tier)) return false;
  if (!checkIn(member.gender, filters.gender)) return false;

  const statusFilter = filters.status;
  if (statusFilter && (Array.isArray(statusFilter) ? statusFilter.length > 0 : Boolean(statusFilter))) {
    if (!checkIn(member.status, statusFilter)) return false;
  } else {
    // Default safety: only verified members unless admin explicitly filters otherwise
    if (String(member.status || '').toLowerCase() !== 'verified') return false;
  }

  return true;
}

/**
 * Resolve & deduplicate eligible recipients using strict hygiene & preference checks
 */
async function resolveEligibleRecipients({
  audienceMode = 'all_eligible',
  audienceFilters = {},
  selectedMemberIds = [],
  category = 'general_communications'
} = {}) {
  const [allMembers, prefMap] = await Promise.all([
    fetchAllMembers(),
    fetchPreferencesMap()
  ]);

  let candidates = [];
  const selectedSet = new Set(
    (Array.isArray(selectedMemberIds) ? selectedMemberIds : []).map((v) => String(v || '').trim())
  );

  if (audienceMode === 'selected') {
    candidates = allMembers.filter(
      (m) => selectedSet.has(String(m.id || '')) || selectedSet.has(String(m.member_id || ''))
    );
  } else if (audienceMode === 'filtered') {
    candidates = allMembers.filter((m) => matchesAudienceFilters(m, audienceFilters));
  } else {
    // all_eligible: strictly verified registered members
    candidates = allMembers.filter((m) => String(m.status || '').toLowerCase() === 'verified');
  }

  const seenEmails = new Set();
  const eligible = [];
  const excludedBreakdown = {
    invalidEmail: 0,
    duplicateEmail: 0,
    suppressed: 0,
    unsubscribed: 0
  };

  for (const m of candidates) {
    const email = normalizeEmail(m.email);
    if (!isValidEmail(email)) {
      excludedBreakdown.invalidEmail++;
      continue;
    }
    if (seenEmails.has(email)) {
      excludedBreakdown.duplicateEmail++;
      continue;
    }
    seenEmails.add(email);

    const pref = prefMap.get(email);
    const prefCheck = isExcludedByPreferences(pref, category);
    if (prefCheck.excluded) {
      if (pref && pref.is_suppressed) {
        excludedBreakdown.suppressed++;
      } else {
        excludedBreakdown.unsubscribed++;
      }
      continue;
    }

    const fullName = [m.first_name, m.last_name].filter(Boolean).join(' ').trim() || 'NCSYF Member';
    eligible.push({
      member_profile_id: m.id || null,
      member_id: m.member_id || null,
      member_name: fullName,
      first_name: m.first_name || 'Member',
      state_chapter: m.state_chapter || '',
      mda: m.mda || '',
      category: m.category || 'full',
      normalized_email: email,
      masked_email: maskEmail(email)
    });
  }

  const totalExcluded =
    excludedBreakdown.invalidEmail +
    excludedBreakdown.duplicateEmail +
    excludedBreakdown.suppressed +
    excludedBreakdown.unsubscribed;

  return {
    candidateCount: candidates.length,
    eligibleCount: eligible.length,
    excludedCount: totalExcluded,
    excludedBreakdown,
    eligible,
    sampleMasked: eligible.slice(0, 12).map((r) => ({
      memberId: r.member_id,
      name: r.member_name,
      stateChapter: r.state_chapter,
      mda: r.mda,
      category: r.category,
      maskedEmail: r.masked_email
    }))
  };
}

async function searchMembersForPicker(query = '', limit = 30) {
  const members = await fetchAllMembers();
  const q = String(query || '').trim().toLowerCase();
  const filtered = members.filter((m) => {
    if (!q) return true;
    const hay = `${m.member_id || ''} ${m.first_name || ''} ${m.last_name || ''} ${m.state_chapter || ''} ${m.mda || ''} ${m.category || ''}`.toLowerCase();
    return hay.includes(q);
  });

  return filtered.slice(0, limit).map((m) => ({
    id: m.id,
    memberId: m.member_id,
    name: [m.first_name, m.last_name].filter(Boolean).join(' ').trim() || 'Member',
    stateChapter: m.state_chapter || '',
    mda: m.mda || '',
    category: m.category || 'full',
    tier: m.tier || 'federal',
    status: m.status || 'pending',
    maskedEmail: maskEmail(m.email)
  }));
}

async function getFilterOptions() {
  const members = await fetchAllMembers();
  const uniq = (arr) => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b)));
  return {
    states: uniq(members.map((m) => m.state_chapter)),
    mdas: uniq(members.map((m) => m.mda)),
    categories: uniq(members.map((m) => m.category)),
    tiers: uniq(members.map((m) => m.tier)),
    statuses: uniq(members.map((m) => m.status))
  };
}

async function logCampaignEvent({ campaignId, recipientId = null, providerEventId = null, eventType, admin = null, metadata = {} }) {
  const event = {
    id: crypto.randomUUID(),
    campaign_id: campaignId || null,
    recipient_id: recipientId || null,
    provider_event_id: providerEventId || null,
    event_type: eventType,
    actor_email: admin ? admin.email : null,
    actor_name: admin ? admin.name : null,
    actor_role: admin ? admin.role : null,
    metadata: metadata || {},
    occurred_at: new Date().toISOString()
  };

  if (useTestStore()) {
    if (providerEventId && testStore.providerEventIds.has(providerEventId)) {
      return { duplicate: true };
    }
    if (providerEventId) testStore.providerEventIds.add(providerEventId);
    testStore.events.unshift(event);
    return { ok: true, event };
  }

  const client = getSupabaseAdminClient();
  if (!client) return { ok: false };

  const { data, error } = await client
    .from('email_campaign_events')
    .insert(event)
    .select('*')
    .maybeSingle();

  if (error) {
    if (error.code === '23505') return { duplicate: true };
    return { ok: false, error: error.message };
  }
  return { ok: true, event: data };
}

async function fetchCampaignById(campaignId) {
  if (!campaignId) return null;
  if (useTestStore()) {
    return testStore.campaigns.get(campaignId) || null;
  }
  const client = getSupabaseAdminClient();
  if (!client) return null;
  const { data, error } = await client
    .from('email_campaigns')
    .select('*')
    .eq('id', campaignId)
    .maybeSingle();
  if (error) return null;
  return data;
}

async function saveCampaignRow(campaign, isInsert = false) {
  campaign.updated_at = new Date().toISOString();
  if (useTestStore()) {
    testStore.campaigns.set(campaign.id, { ...campaign });
    return { ...campaign };
  }
  const client = getSupabaseAdminClient();
  if (!client) throw new Error('Database client unavailable.');

  if (isInsert) {
    const { data, error } = await client.from('email_campaigns').insert(campaign).select('*').single();
    if (error) throw new Error(error.message);
    return data;
  } else {
    const { data, error } = await client
      .from('email_campaigns')
      .update(campaign)
      .eq('id', campaign.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }
}

async function listAllCampaigns() {
  if (useTestStore()) {
    return Array.from(testStore.campaigns.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }
  const client = getSupabaseAdminClient();
  if (!client) return [];
  const { data, error } = await client
    .from('email_campaigns')
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !Array.isArray(data)) return [];
  return data;
}

async function listTemplates() {
  if (useTestStore()) {
    return SYSTEM_TEMPLATES.map((t) => ({ ...t }));
  }
  const client = getSupabaseAdminClient();
  if (client) {
    const { data, error } = await client
      .from('email_campaign_templates')
      .select('*')
      .order('name', { ascending: true });
    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }
  }
  return SYSTEM_TEMPLATES.map((t) => ({ ...t }));
}

async function getDashboardSummary(admin, filters = {}) {
  const provider = getCampaignProvider();
  const [campaigns, eligibleEst, filterOptions] = await Promise.all([
    listAllCampaigns(),
    resolveEligibleRecipients({ audienceMode: 'all_eligible', category: 'general_communications' }),
    getFilterOptions()
  ]);

  const metrics = {
    totalCampaigns: campaigns.length,
    sentCampaigns: campaigns.filter((c) => c.status === 'sent' || c.status === 'partially_completed').length,
    scheduledCampaigns: campaigns.filter((c) => c.status === 'scheduled').length,
    draftCampaigns: campaigns.filter((c) => c.status === 'draft').length,
    totalEligibleMembers: eligibleEst.eligibleCount
  };

  let filtered = campaigns;
  if (filters.status && filters.status !== 'all') {
    filtered = filtered.filter((c) => c.status === filters.status);
  }
  if (filters.category && filters.category !== 'all') {
    filtered = filtered.filter((c) => c.category === filters.category);
  }
  if (filters.search) {
    const q = String(filters.search).trim().toLowerCase();
    filtered = filtered.filter((c) =>
      `${c.name || ''} ${c.subject || ''} ${c.created_by_name || ''}`.toLowerCase().includes(q)
    );
  }

  let recentEvents = [];
  if (useTestStore()) {
    recentEvents = testStore.events.slice(0, 12);
  } else {
    const client = getSupabaseAdminClient();
    if (client) {
      const { data } = await client
        .from('email_campaign_events')
        .select('*')
        .order('occurred_at', { ascending: false })
        .limit(12);
      if (Array.isArray(data)) recentEvents = data;
    }
  }

  return {
    ok: true,
    providerStatus: provider.getStatus(),
    permissions: admin.permissions,
    categories: CAMPAIGN_CATEGORIES,
    layouts: CAMPAIGN_LAYOUTS,
    approvedSenders: DEFAULT_APPROVED_SENDERS,
    filterOptions,
    metrics,
    campaigns: filtered,
    recentEvents
  };
}

function buildValidatedCampaignFields(payload = {}, existing = null) {
  const name = sanitizeHeader(payload.name !== undefined ? payload.name : (existing && existing.name));
  const subject = sanitizeHeader(payload.subject !== undefined ? payload.subject : (existing && existing.subject));
  const previewText = sanitizeHeader(payload.preview_text !== undefined ? payload.preview_text : (payload.previewText !== undefined ? payload.previewText : ((existing && existing.preview_text) || '')));
  const senderName = sanitizeHeader(payload.sender_name || payload.senderName || (existing && existing.sender_name) || 'NCSYF Secretariat');
  const senderEmail = normalizeEmail(payload.sender_email || payload.senderEmail || (existing && existing.sender_email) || 'admin@ncsyf.com.ng');
  const category = String(payload.category || (existing && existing.category) || 'general_communications');
  const layout = String(payload.layout || (existing && existing.layout) || 'official_letter');
  const includeLogo = payload.include_logo !== undefined
    ? Boolean(payload.include_logo)
    : (payload.includeLogo !== undefined ? Boolean(payload.includeLogo) : (existing ? Boolean(existing.include_logo) : true));
  const contentBlocks = Array.isArray(payload.content_blocks || payload.contentBlocks)
    ? (payload.content_blocks || payload.contentBlocks)
    : ((existing && existing.content_blocks) || []);
  const customHtml = payload.custom_html !== undefined
    ? String(payload.custom_html)
    : (payload.customHtml !== undefined ? String(payload.customHtml) : '');
  const audienceMode = String(payload.audience_mode || payload.audienceMode || (existing && existing.audience_mode) || 'all_eligible');
  const audienceFilters = payload.audience_filters || payload.audienceFilters || (existing && existing.audience_filters) || {};
  const selectedMemberIds = Array.isArray(payload.selected_member_ids || payload.selectedMemberIds)
    ? (payload.selected_member_ids || payload.selectedMemberIds)
    : ((existing && existing.selected_member_ids) || []);

  const errors = [];
  if (!name) errors.push('Campaign name is required.');
  if (!CAMPAIGN_CATEGORIES.some((c) => c.id === category)) errors.push('Invalid campaign category.');
  if (!CAMPAIGN_LAYOUTS.some((l) => l.id === layout)) errors.push('Invalid campaign layout.');
  if (!isApprovedSenderEmail(senderEmail)) errors.push('Sender email must be an approved @ncsyf.com.ng address.');
  if (!['all_eligible', 'selected', 'filtered'].includes(audienceMode)) errors.push('Invalid recipient targeting mode.');

  const contentValidation = validateEmailContent({ subject, contentBlocks, customHtml });
  if (!contentValidation.valid) errors.push(...contentValidation.errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const rendered = renderCampaignEmail({
    subject,
    previewText,
    category,
    layout,
    includeLogo,
    contentBlocks,
    customHtml
  });

  const rawTemplateId = payload.template_id || payload.templateId || (existing && existing.template_id) || null;
  const isUuid = rawTemplateId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(rawTemplateId));

  return {
    ok: true,
    fields: {
      name,
      subject,
      preview_text: previewText,
      sender_name: senderName,
      sender_email: senderEmail,
      category,
      template_id: isUuid ? String(rawTemplateId) : null,
      layout,
      include_logo: includeLogo,
      content_blocks: contentBlocks,
      html_content: rendered.html,
      text_content: rendered.text,
      audience_mode: audienceMode,
      audience_filters: audienceFilters,
      selected_member_ids: selectedMemberIds
    }
  };
}

async function createCampaign(admin, payload = {}) {
  const built = buildValidatedCampaignFields(payload, null);
  if (!built.ok) {
    return { ok: false, status: 400, error: built.errors.join(' '), errors: built.errors };
  }

  const estimate = await resolveEligibleRecipients({
    audienceMode: built.fields.audience_mode,
    audienceFilters: built.fields.audience_filters,
    selectedMemberIds: built.fields.selected_member_ids,
    category: built.fields.category
  });

  const provider = getCampaignProvider();
  const now = new Date().toISOString();
  const campaign = {
    id: crypto.randomUUID(),
    ...built.fields,
    status: 'draft',
    provider: provider.name,
    provider_campaign_key: null,
    provider_list_key: null,
    provider_status_message: provider.isConfigured() ? null : 'Awaiting Zoho Campaigns API configuration',
    scheduled_at: null,
    scheduled_timezone: payload.scheduled_timezone || payload.scheduledTimezone || 'Africa/Lagos',
    started_at: null,
    completed_at: null,
    cancelled_at: null,
    total_recipients: estimate.eligibleCount,
    excluded_count: estimate.excludedCount,
    accepted_count: 0,
    delivered_count: 0,
    bounced_count: 0,
    failed_count: 0,
    opened_count: 0,
    unique_opened_count: 0,
    clicked_count: 0,
    unique_clicked_count: 0,
    unsubscribed_count: 0,
    created_by: admin.id || null,
    created_by_name: admin.name || admin.email,
    created_by_email: admin.email,
    updated_by: admin.id || null,
    updated_by_name: admin.name || admin.email,
    approved_by: null,
    approved_by_name: null,
    approved_at: null,
    sent_by: null,
    sent_by_name: null,
    cancelled_by: null,
    cancelled_by_name: null,
    created_at: now,
    updated_at: now
  };

  const saved = await saveCampaignRow(campaign, true);
  await logCampaignEvent({
    campaignId: saved.id,
    eventType: 'campaign_created',
    admin,
    metadata: { name: saved.name, category: saved.category, estimatedRecipients: estimate.eligibleCount }
  });

  return { ok: true, campaign: saved, estimate };
}

async function updateCampaign(admin, campaignId, payload = {}) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };

  if (!['draft', 'scheduled', 'paused', 'failed'].includes(existing.status)) {
    return { ok: false, status: 400, error: `Cannot edit a campaign with status "${existing.status}".` };
  }

  const built = buildValidatedCampaignFields(payload, existing);
  if (!built.ok) {
    return { ok: false, status: 400, error: built.errors.join(' '), errors: built.errors };
  }

  const estimate = await resolveEligibleRecipients({
    audienceMode: built.fields.audience_mode,
    audienceFilters: built.fields.audience_filters,
    selectedMemberIds: built.fields.selected_member_ids,
    category: built.fields.category
  });

  const updatedObj = {
    ...existing,
    ...built.fields,
    total_recipients: estimate.eligibleCount,
    excluded_count: estimate.excludedCount,
    updated_by: admin.id || null,
    updated_by_name: admin.name || admin.email
  };

  const saved = await saveCampaignRow(updatedObj, false);
  await logCampaignEvent({
    campaignId: saved.id,
    eventType: 'campaign_updated',
    admin,
    metadata: { status: saved.status, estimatedRecipients: estimate.eligibleCount }
  });

  return { ok: true, campaign: saved, estimate };
}

async function duplicateCampaign(admin, campaignId) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };

  return createCampaign(admin, {
    ...existing,
    name: `${existing.name} (Copy)`
  });
}

async function deleteDraftCampaign(admin, campaignId) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };
  if (existing.status !== 'draft') {
    return { ok: false, status: 400, error: 'Only draft campaigns can be deleted. Use Cancel for scheduled campaigns.' };
  }

  if (useTestStore()) {
    testStore.campaigns.delete(campaignId);
    testStore.recipients.delete(campaignId);
    return { ok: true, deleted: true };
  }
  const client = getSupabaseAdminClient();
  const { error } = await client.from('email_campaigns').delete().eq('id', campaignId).eq('status', 'draft');
  if (error) return { ok: false, status: 500, error: 'Failed to delete draft campaign.' };
  return { ok: true, deleted: true };
}

async function approveCampaign(admin, campaignId) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };

  const updated = await saveCampaignRow({
    ...existing,
    approved_by: admin.id || null,
    approved_by_name: admin.name || admin.email,
    approved_at: new Date().toISOString()
  }, false);

  await logCampaignEvent({ campaignId, eventType: 'campaign_approved', admin });
  return { ok: true, campaign: updated };
}

async function isAuthorizedTestRecipient(email, admin) {
  const clean = normalizeEmail(email);
  if (!isValidEmail(clean)) return false;
  if (clean === normalizeEmail(admin.email)) return true;

  const allowList = String(process.env.CAMPAIGN_TEST_ALLOWLIST || '')
    .split(',')
    .map((s) => normalizeEmail(s))
    .filter(Boolean);
  if (allowList.includes(clean)) return true;

  if (useTestStore()) {
    return Object.values(TEST_ROLE_TOKENS).some((t) => normalizeEmail(t.email) === clean);
  }

  const client = getSupabaseAdminClient();
  if (client) {
    const { data } = await client
      .from('admin_users')
      .select('id')
      .ilike('email', clean)
      .eq('status', 'active')
      .maybeSingle();
    if (data) return true;
  }
  return false;
}

function createContentRenderSignature(campaignId) {
  return crypto
    .createHmac('sha256', getUnsubscribeSecret())
    .update(`render_html:${String(campaignId || '')}`)
    .digest('base64url');
}

function verifyContentRenderSignature(campaignId, sig) {
  if (!campaignId || !sig || typeof sig !== 'string') return false;
  const expected = createContentRenderSignature(campaignId);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildCampaignContentUrl(campaignId) {
  const sig = createContentRenderSignature(campaignId);
  const baseUrl = String(process.env.CAMPAIGN_PUBLIC_BASE_URL || 'https://www.ncsyf.com.ng').replace(/\/+$/, '');
  return `${baseUrl}/api/campaigns?action=render_html&id=${encodeURIComponent(campaignId)}&sig=${encodeURIComponent(sig)}`;
}

async function sendTestCampaignEmail(admin, campaignId, testRecipient) {
  const campaign = await fetchCampaignById(campaignId);
  if (!campaign) return { ok: false, status: 404, error: 'Campaign not found.' };

  const target = normalizeEmail(testRecipient || admin.email);
  if (!(await isAuthorizedTestRecipient(target, admin))) {
    return {
      ok: false,
      status: 403,
      error: 'Test emails can only be sent to your verified admin email, active administrators, or addresses in CAMPAIGN_TEST_ALLOWLIST.'
    };
  }

  const provider = getCampaignProvider();
  const contentUrl = buildCampaignContentUrl(campaign.id);
  const result = await provider.sendTestEmail({ campaign, recipient: target, contentUrl });

  await logCampaignEvent({
    campaignId,
    eventType: result.ok ? 'test_sent' : 'test_send_blocked',
    admin,
    metadata: { recipient: maskEmail(target), provider: provider.name, awaitingConfiguration: Boolean(result.awaitingConfiguration) }
  });

  if (!result.ok) {
    return {
      ok: false,
      status: result.awaitingConfiguration ? 503 : 502,
      awaitingConfiguration: Boolean(result.awaitingConfiguration),
      missingEnvVars: result.missingEnvVars || [],
      error: result.message || 'Test send failed.'
    };
  }

  return {
    ok: true,
    status: result.status || 'accepted',
    recipient: maskEmail(target),
    message: result.message || `Test email accepted by ${provider.name}. Not counted as a campaign recipient.`
  };
}

async function scheduleCampaign(admin, campaignId, { scheduledAt, timezone = 'Africa/Lagos' } = {}) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };

  if (!['draft', 'scheduled', 'paused'].includes(existing.status)) {
    return { ok: false, status: 400, error: `Cannot schedule a campaign with status "${existing.status}".` };
  }

  const dateObj = new Date(scheduledAt);
  if (Number.isNaN(dateObj.getTime()) || dateObj.getTime() <= Date.now() + 60 * 1000) {
    return { ok: false, status: 400, error: 'Scheduled date and time must be at least 1 minute in the future.' };
  }

  const provider = getCampaignProvider();
  const providerRes = await provider.scheduleCampaign({
    campaign: existing,
    scheduledAt: dateObj.toISOString(),
    timezone,
    contentUrl: buildCampaignContentUrl(existing.id)
  });

  const saved = await saveCampaignRow({
    ...existing,
    status: 'scheduled',
    scheduled_at: dateObj.toISOString(),
    scheduled_timezone: timezone,
    provider_campaign_key: providerRes.campaignKey || existing.provider_campaign_key || null,
    provider_status_message: providerRes.awaitingConfiguration
      ? 'Saved schedule locally — awaiting Zoho Campaigns API configuration before live dispatch'
      : (providerRes.message || 'Scheduled with provider'),
    updated_by: admin.id || null,
    updated_by_name: admin.name || admin.email
  }, false);

  await logCampaignEvent({
    campaignId,
    eventType: existing.status === 'scheduled' ? 'campaign_rescheduled' : 'campaign_scheduled',
    admin,
    metadata: {
      scheduledAt: dateObj.toISOString(),
      timezone,
      awaitingConfiguration: Boolean(providerRes.awaitingConfiguration)
    }
  });

  return {
    ok: true,
    campaign: saved,
    awaitingConfiguration: Boolean(providerRes.awaitingConfiguration),
    missingEnvVars: providerRes.missingEnvVars || [],
    message: providerRes.awaitingConfiguration
      ? `Campaign schedule saved for ${dateObj.toISOString()} (${timezone}), awaiting Zoho Campaigns configuration before live dispatch.`
      : providerRes.message
  };
}

async function upsertCampaignRecipients(campaignId, eligible, batchSize) {
  const rows = eligible.map((rec, idx) => ({
    id: crypto.randomUUID(),
    campaign_id: campaignId,
    member_profile_id: rec.member_profile_id || null,
    member_id: rec.member_id || null,
    member_name: rec.member_name || null,
    state_chapter: rec.state_chapter || '',
    mda: rec.mda || '',
    category: rec.category || 'full',
    normalized_email: rec.normalized_email,
    status: 'queued',
    batch_number: Math.floor(idx / batchSize) + 1,
    attempt_count: 0,
    provider_message_id: null,
    error_message: null,
    accepted_at: null,
    delivered_at: null,
    opened_at: null,
    clicked_at: null,
    bounced_at: null,
    unsubscribed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }));

  if (useTestStore()) {
    let map = testStore.recipients.get(campaignId);
    if (!map) {
      map = new Map();
      testStore.recipients.set(campaignId, map);
    }
    const inserted = [];
    for (const row of rows) {
      if (!map.has(row.normalized_email)) {
        map.set(row.normalized_email, row);
        inserted.push(row);
      }
    }
    return inserted;
  }

  const client = getSupabaseAdminClient();
  const { data, error } = await client
    .from('email_campaign_recipients')
    .upsert(rows, { onConflict: 'campaign_id,normalized_email', ignoreDuplicates: true })
    .select('*');
  if (error) throw new Error(error.message);
  return data || [];
}

async function updateRecipientRow(campaignId, normalizedEmail, updates) {
  if (useTestStore()) {
    const map = testStore.recipients.get(campaignId);
    if (!map) return;
    const rec = map.get(normalizedEmail);
    if (rec) {
      Object.assign(rec, updates, { updated_at: new Date().toISOString() });
    }
    return;
  }
  const client = getSupabaseAdminClient();
  await client
    .from('email_campaign_recipients')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('campaign_id', campaignId)
    .eq('normalized_email', normalizedEmail);
}

async function sendCampaignNow(admin, campaignId, { confirmDispatch = false, confirmSendAll = false } = {}) {
  const campaign = await fetchCampaignById(campaignId);
  if (!campaign) return { ok: false, status: 404, error: 'Campaign not found.' };

  if (campaign.audience_mode === 'all_eligible') {
    if (!hasPermission(admin.role, 'send_all')) {
      return { ok: false, status: 403, error: 'Forbidden: Only Super Admin or National Secretary may send to all eligible members.' };
    }
    if (!confirmSendAll) {
      return { ok: false, status: 400, error: 'Explicit confirmation (confirmSendAll) is required before sending to all eligible members.' };
    }
  }

  if (!confirmDispatch) {
    return { ok: false, status: 400, error: 'Explicit dispatch confirmation is required.' };
  }

  if (!['draft', 'scheduled', 'paused', 'queued', 'failed'].includes(campaign.status)) {
    return { ok: false, status: 400, error: `Campaign cannot be dispatched from status "${campaign.status}".` };
  }

  const provider = getCampaignProvider();
  if (!provider.isConfigured()) {
    const status = provider.getStatus();
    await saveCampaignRow({
      ...campaign,
      provider_status_message: status.message
    }, false);
    await logCampaignEvent({
      campaignId,
      eventType: 'dispatch_blocked_unconfigured',
      admin,
      metadata: { provider: provider.name, missingEnvVars: status.missingEnvVars }
    });
    return {
      ok: false,
      status: 503,
      awaitingConfiguration: true,
      missingEnvVars: status.missingEnvVars,
      error: status.message
    };
  }

  const resolution = await resolveEligibleRecipients({
    audienceMode: campaign.audience_mode,
    audienceFilters: campaign.audience_filters,
    selectedMemberIds: campaign.selected_member_ids,
    category: campaign.category
  });

  if (resolution.eligibleCount === 0) {
    return { ok: false, status: 400, error: 'No eligible recipients matched after deduplication, suppression, and unsubscribe checks.' };
  }

  const batchSize = Math.max(1, Math.min(500, parseInt(process.env.CAMPAIGN_BATCH_SIZE || '50', 10) || 50));
  const nowIso = new Date().toISOString();

  await upsertCampaignRecipients(campaignId, resolution.eligible, batchSize);

  let currentCampaign = await saveCampaignRow({
    ...campaign,
    status: 'sending',
    started_at: campaign.started_at || nowIso,
    total_recipients: resolution.eligibleCount,
    excluded_count: resolution.excludedCount,
    sent_by: admin.id || null,
    sent_by_name: admin.name || admin.email,
    provider_status_message: `Dispatching ${resolution.eligibleCount} recipients in batches of ${batchSize}...`
  }, false);

  await logCampaignEvent({
    campaignId,
    eventType: 'campaign_dispatch_started',
    admin,
    metadata: { recipientCount: resolution.eligibleCount, batchSize, provider: provider.name }
  });

  let acceptedTotal = 0;
  let failedTotal = 0;
  let remoteCampaignKey = currentCampaign.provider_campaign_key || null;
  let remoteListKey = currentCampaign.provider_list_key || null;

  for (let start = 0; start < resolution.eligible.length; start += batchSize) {
    // Re-check persisted state between batches to honor pause/cancel promptly
    const latest = await fetchCampaignById(campaignId);
    if (latest && (latest.status === 'cancelled' || latest.status === 'paused')) {
      return { ok: true, campaign: latest, halted: true, acceptedCount: acceptedTotal, failedCount: failedTotal };
    }

    const batchNumber = Math.floor(start / batchSize) + 1;
    let pending = resolution.eligible.slice(start, start + batchSize);
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts && pending.length > 0; attempt++) {
      const batchRes = await provider.dispatchBatch({
        campaign: remoteListKey ? { ...currentCampaign, provider_list_key: remoteListKey } : currentCampaign,
        recipients: pending,
        batchNumber
      });

      if (batchRes.campaignKey) remoteCampaignKey = batchRes.campaignKey;
      if (batchRes.listKey) remoteListKey = batchRes.listKey;

      const acceptedList = batchRes.accepted || [];
      for (const acc of acceptedList) {
        acceptedTotal++;
        await updateRecipientRow(campaignId, acc.email, {
          status: 'accepted',
          provider_message_id: acc.providerMessageId || null,
          attempt_count: attempt,
          accepted_at: new Date().toISOString(),
          error_message: null
        });
      }

      const retryNext = [];
      for (const fail of (batchRes.failed || [])) {
        if (fail.retryable && attempt < maxAttempts) {
          const orig = pending.find((p) => p.normalized_email === fail.email);
          if (orig) retryNext.push(orig);
        } else {
          failedTotal++;
          await updateRecipientRow(campaignId, fail.email, {
            status: 'failed',
            attempt_count: attempt,
            error_message: fail.error || 'Dispatch rejected by provider.'
          });
        }
      }

      pending = retryNext;
    }
  }

  let finalErrorNote = null;
  if (acceptedTotal > 0 && typeof provider.finalizeAndSendCampaign === 'function') {
    const finRes = await provider.finalizeAndSendCampaign({
      campaign: { ...currentCampaign, provider_list_key: remoteListKey },
      listKey: remoteListKey,
      contentUrl: buildCampaignContentUrl(campaignId)
    });
    if (finRes && finRes.ok) {
      if (finRes.campaignKey) remoteCampaignKey = finRes.campaignKey;
    } else {
      finalErrorNote = (finRes && finRes.message) || 'Recipients synced, but provider failed to send campaign.';
    }
  }

  let finalStatus = 'failed';
  if (finalErrorNote) {
    finalStatus = 'failed';
  } else if (acceptedTotal > 0 && failedTotal === 0) {
    finalStatus = 'sent';
  } else if (acceptedTotal > 0 && failedTotal > 0) {
    finalStatus = 'partially_completed';
  }

  const statusNote = finalErrorNote || (
    finalStatus === 'sent'
      ? `Accepted by ${provider.name} (${acceptedTotal} accepted). Awaiting confirmed delivery events via webhook/report sync.`
      : finalStatus === 'partially_completed'
        ? `Partially completed: ${acceptedTotal} accepted, ${failedTotal} failed.`
        : `Failed to dispatch all ${failedTotal} recipients.`
  );

  currentCampaign = await saveCampaignRow({
    ...currentCampaign,
    status: finalStatus,
    provider_campaign_key: remoteCampaignKey,
    provider_list_key: remoteListKey,
    accepted_count: acceptedTotal,
    failed_count: failedTotal,
    completed_at: new Date().toISOString(),
    provider_status_message: statusNote
  }, false);

  await logCampaignEvent({
    campaignId,
    eventType: `campaign_${finalStatus}`,
    admin,
    metadata: { acceptedCount: acceptedTotal, failedCount: failedTotal, provider: provider.name, error: finalErrorNote || undefined }
  });

  if (finalErrorNote) {
    return {
      ok: false,
      status: 502,
      campaign: currentCampaign,
      acceptedCount: acceptedTotal,
      failedCount: failedTotal,
      error: finalErrorNote
    };
  }

  return {
    ok: true,
    campaign: currentCampaign,
    acceptedCount: acceptedTotal,
    failedCount: failedTotal,
    message: statusNote
  };
}

async function pauseCampaign(admin, campaignId) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };
  if (!['sending', 'queued', 'scheduled'].includes(existing.status)) {
    return { ok: false, status: 400, error: `Cannot pause a campaign with status "${existing.status}".` };
  }

  const provider = getCampaignProvider();
  const res = await provider.pauseCampaign({ campaign: existing });
  const saved = await saveCampaignRow({
    ...existing,
    status: 'paused',
    provider_status_message: res.message || 'Paused by administrator'
  }, false);
  await logCampaignEvent({ campaignId, eventType: 'campaign_paused', admin });
  return { ok: true, campaign: saved, providerNote: res.message };
}

async function cancelCampaign(admin, campaignId) {
  const existing = await fetchCampaignById(campaignId);
  if (!existing) return { ok: false, status: 404, error: 'Campaign not found.' };
  if (['sent', 'cancelled'].includes(existing.status)) {
    return { ok: false, status: 400, error: `Campaign is already "${existing.status}".` };
  }

  const provider = getCampaignProvider();
  const res = await provider.cancelCampaign({ campaign: existing });
  const saved = await saveCampaignRow({
    ...existing,
    status: 'cancelled',
    cancelled_at: new Date().toISOString(),
    cancelled_by: admin.id || null,
    cancelled_by_name: admin.name || admin.email,
    provider_status_message: res.message || 'Cancelled by administrator'
  }, false);
  await logCampaignEvent({ campaignId, eventType: 'campaign_cancelled', admin });
  return { ok: true, campaign: saved, message: res.message };
}

async function getCampaignRecipients(campaignId, { status = 'all', page = 1, pageSize = 50 } = {}) {
  let rows = [];
  if (useTestStore()) {
    const map = testStore.recipients.get(campaignId);
    rows = map ? Array.from(map.values()) : [];
  } else {
    const client = getSupabaseAdminClient();
    if (client) {
      let query = client.from('email_campaign_recipients').select('*').eq('campaign_id', campaignId);
      if (status && status !== 'all') query = query.eq('status', status);
      const { data } = await query.order('created_at', { ascending: false });
      rows = Array.isArray(data) ? data : [];
    }
  }

  if (status && status !== 'all') {
    rows = rows.filter((r) => r.status === status);
  }

  const total = rows.length;
  const start = (Math.max(1, page) - 1) * pageSize;
  const slice = rows.slice(start, start + pageSize).map((r) => ({
    id: r.id,
    memberId: r.member_id,
    memberName: r.member_name,
    stateChapter: r.state_chapter,
    mda: r.mda,
    category: r.category,
    maskedEmail: maskEmail(r.normalized_email),
    status: r.status,
    batchNumber: r.batch_number,
    attemptCount: r.attempt_count,
    errorMessage: r.error_message,
    acceptedAt: r.accepted_at,
    deliveredAt: r.delivered_at,
    openedAt: r.opened_at,
    clickedAt: r.clicked_at,
    bouncedAt: r.bounced_at,
    unsubscribedAt: r.unsubscribed_at
  }));

  return { ok: true, total, page, pageSize, recipients: slice };
}

async function getCampaignAnalytics(campaignId) {
  const campaign = await fetchCampaignById(campaignId);
  if (!campaign) return { ok: false, status: 404, error: 'Campaign not found.' };

  const recipientsRes = await getCampaignRecipients(campaignId, { page: 1, pageSize: 100 });

  let events = [];
  if (useTestStore()) {
    events = testStore.events.filter((e) => e.campaign_id === campaignId);
  } else {
    const client = getSupabaseAdminClient();
    if (client) {
      const { data } = await client
        .from('email_campaign_events')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('occurred_at', { ascending: false })
        .limit(100);
      events = Array.isArray(data) ? data : [];
    }
  }

  const denom = Math.max(1, campaign.delivered_count || campaign.accepted_count || campaign.total_recipients || 1);
  const openRate = Number((((campaign.unique_opened_count || campaign.opened_count || 0) / denom) * 100).toFixed(1));
  const clickRate = Number((((campaign.unique_clicked_count || campaign.clicked_count || 0) / denom) * 100).toFixed(1));

  return {
    ok: true,
    campaign,
    metrics: {
      totalRecipients: campaign.total_recipients || 0,
      excludedCount: campaign.excluded_count || 0,
      acceptedCount: campaign.accepted_count || 0,
      deliveredCount: campaign.delivered_count || 0,
      bouncedCount: campaign.bounced_count || 0,
      failedCount: campaign.failed_count || 0,
      openedCount: campaign.opened_count || 0,
      uniqueOpenedCount: campaign.unique_opened_count || 0,
      clickedCount: campaign.clicked_count || 0,
      uniqueClickedCount: campaign.unique_clicked_count || 0,
      unsubscribedCount: campaign.unsubscribed_count || 0,
      openRate,
      clickRate,
      deliveryConfirmed: (campaign.delivered_count || 0) > 0
    },
    recipients: recipientsRes.recipients,
    recipientTotal: recipientsRes.total,
    events
  };
}

async function syncProviderReport(admin, campaignId) {
  const campaign = await fetchCampaignById(campaignId);
  if (!campaign) return { ok: false, status: 404, error: 'Campaign not found.' };

  const provider = getCampaignProvider();
  const res = await provider.fetchCampaignReport({ campaign });
  if (!res.ok) {
    return {
      ok: false,
      status: res.awaitingConfiguration ? 503 : 502,
      awaitingConfiguration: Boolean(res.awaitingConfiguration),
      error: res.message || 'Unable to sync report from provider.'
    };
  }

  const rep = res.report || {};
  const saved = await saveCampaignRow({
    ...campaign,
    accepted_count: Math.max(campaign.accepted_count || 0, rep.accepted || 0),
    delivered_count: Math.max(campaign.delivered_count || 0, rep.delivered || 0),
    bounced_count: Math.max(campaign.bounced_count || 0, rep.bounced || 0),
    opened_count: Math.max(campaign.opened_count || 0, rep.opened || 0),
    unique_opened_count: Math.max(campaign.unique_opened_count || 0, rep.uniqueOpened || 0),
    clicked_count: Math.max(campaign.clicked_count || 0, rep.clicked || 0),
    unique_clicked_count: Math.max(campaign.unique_clicked_count || 0, rep.uniqueClicked || 0),
    unsubscribed_count: Math.max(campaign.unsubscribed_count || 0, rep.unsubscribed || 0)
  }, false);

  await logCampaignEvent({ campaignId, eventType: 'report_synced', admin, metadata: { report: rep } });
  return { ok: true, campaign: saved, report: rep };
}

async function upsertPreferenceRecord(email, updates = {}, source = 'system') {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) return { ok: false, error: 'Invalid email address.' };

  const existing = (await fetchPreferencesMap()).get(cleanEmail) || {
    id: crypto.randomUUID(),
    member_profile_id: updates.member_profile_id || null,
    normalized_email: cleanEmail,
    allow_seasonal_greetings: true,
    allow_organisational_announcements: true,
    allow_event_invitations: true,
    allow_general_communications: true,
    unsubscribed_all_marketing: false,
    is_suppressed: false,
    suppression_reason: null,
    suppressed_at: null,
    unsubscribed_at: null,
    source: source,
    created_at: new Date().toISOString()
  };

  const merged = {
    ...existing,
    ...updates,
    normalized_email: cleanEmail,
    source,
    updated_at: new Date().toISOString()
  };

  if (useTestStore()) {
    testStore.preferences.set(cleanEmail, merged);
    return { ok: true, preference: merged };
  }

  const client = getSupabaseAdminClient();
  const { data, error } = await client
    .from('email_preferences')
    .upsert(merged, { onConflict: 'normalized_email' })
    .select('*')
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, preference: data };
}

async function findCampaignByProviderKey(key) {
  if (!key) return null;
  const all = await listAllCampaigns();
  return all.find((c) => c.provider_campaign_key === key || c.id === key) || null;
}

async function applyWebhookEvents(events = []) {
  const results = [];
  for (const evt of events) {
    const campaign = await findCampaignByProviderKey(evt.campaignKey);
    const email = normalizeEmail(evt.email);

    const logRes = await logCampaignEvent({
      campaignId: campaign ? campaign.id : null,
      providerEventId: evt.providerEventId || null,
      eventType: `webhook_${evt.eventType}`,
      metadata: {
        maskedEmail: email ? maskEmail(email) : null,
        reason: evt.reason || null,
        occurredAt: evt.occurredAt
      }
    });

    if (logRes.duplicate) {
      results.push({ eventType: evt.eventType, skipped: true, reason: 'duplicate_event' });
      continue;
    }

    if (campaign) {
      const nowIso = evt.occurredAt || new Date().toISOString();
      const counterUpdates = {};

      if (evt.eventType === 'delivered') {
        counterUpdates.delivered_count = (campaign.delivered_count || 0) + 1;
        if (email) await updateRecipientRow(campaign.id, email, { status: 'delivered', delivered_at: nowIso });
      } else if (evt.eventType === 'hard_bounce' || evt.eventType === 'bounced' || evt.eventType === 'soft_bounce') {
        counterUpdates.bounced_count = (campaign.bounced_count || 0) + 1;
        if (email) {
          await updateRecipientRow(campaign.id, email, { status: 'bounced', bounced_at: nowIso, error_message: evt.reason || evt.eventType });
          if (evt.eventType === 'hard_bounce' || evt.eventType === 'bounced') {
            await upsertPreferenceRecord(email, {
              is_suppressed: true,
              suppression_reason: evt.reason || 'hard_bounce',
              suppressed_at: nowIso
            }, 'webhook');
          }
        }
      } else if (evt.eventType === 'complained') {
        if (email) {
          await upsertPreferenceRecord(email, {
            is_suppressed: true,
            suppression_reason: 'spam_complaint',
            suppressed_at: nowIso
          }, 'webhook');
        }
      } else if (evt.eventType === 'opened') {
        counterUpdates.opened_count = (campaign.opened_count || 0) + 1;
        let isUnique = true;
        if (email && useTestStore()) {
          const rec = (testStore.recipients.get(campaign.id) || new Map()).get(email);
          if (rec && rec.opened_at) isUnique = false;
        }
        if (isUnique) counterUpdates.unique_opened_count = (campaign.unique_opened_count || 0) + 1;
        if (email) await updateRecipientRow(campaign.id, email, { opened_at: nowIso });
      } else if (evt.eventType === 'clicked') {
        counterUpdates.clicked_count = (campaign.clicked_count || 0) + 1;
        let isUnique = true;
        if (email && useTestStore()) {
          const rec = (testStore.recipients.get(campaign.id) || new Map()).get(email);
          if (rec && rec.clicked_at) isUnique = false;
        }
        if (isUnique) counterUpdates.unique_clicked_count = (campaign.unique_clicked_count || 0) + 1;
        if (email) await updateRecipientRow(campaign.id, email, { clicked_at: nowIso });
      } else if (evt.eventType === 'unsubscribed') {
        counterUpdates.unsubscribed_count = (campaign.unsubscribed_count || 0) + 1;
        if (email) {
          await updateRecipientRow(campaign.id, email, { status: 'unsubscribed', unsubscribed_at: nowIso });
          await upsertPreferenceRecord(email, {
            unsubscribed_all_marketing: true,
            allow_seasonal_greetings: false,
            allow_organisational_announcements: false,
            allow_event_invitations: false,
            allow_general_communications: false,
            unsubscribed_at: nowIso
          }, 'webhook');
        }
      }

      if (Object.keys(counterUpdates).length > 0) {
        await saveCampaignRow({ ...campaign, ...counterUpdates }, false);
      }
    }

    results.push({ eventType: evt.eventType, processed: true, campaignId: campaign ? campaign.id : null });
  }
  return results;
}

async function listPreferencesSummary() {
  const prefMap = await fetchPreferencesMap();
  const rows = Array.from(prefMap.values()).map((p) => ({
    id: p.id,
    maskedEmail: maskEmail(p.normalized_email),
    allowSeasonalGreetings: p.allow_seasonal_greetings !== false,
    allowOrganisationalAnnouncements: p.allow_organisational_announcements !== false,
    allowEventInvitations: p.allow_event_invitations !== false,
    allowGeneralCommunications: p.allow_general_communications !== false,
    unsubscribedAllMarketing: Boolean(p.unsubscribed_all_marketing),
    isSuppressed: Boolean(p.is_suppressed),
    suppressionReason: p.suppression_reason || null,
    source: p.source || 'system',
    updatedAt: p.updated_at || p.created_at
  }));

  return {
    ok: true,
    counts: {
      totalRecords: rows.length,
      suppressed: rows.filter((r) => r.isSuppressed).length,
      unsubscribed: rows.filter((r) => r.unsubscribedAllMarketing).length
    },
    preferences: rows
  };
}

module.exports = {
  CAMPAIGN_CATEGORIES,
  CAMPAIGN_LAYOUTS,
  SYSTEM_TEMPLATES,
  CAMPAIGN_ROLE_PERMISSIONS,
  isValidEmail,
  normalizeEmail,
  maskEmail,
  isApprovedSenderEmail,
  hasPermission,
  getPermissionsArray,
  createPreferenceToken,
  verifyPreferenceToken,
  createContentRenderSignature,
  verifyContentRenderSignature,
  buildCampaignContentUrl,
  verifyCampaignAdmin,
  resolveEligibleRecipients,
  searchMembersForPicker,
  getFilterOptions,
  listTemplates,
  getDashboardSummary,
  fetchCampaignById,
  createCampaign,
  updateCampaign,
  duplicateCampaign,
  deleteDraftCampaign,
  approveCampaign,
  sendTestCampaignEmail,
  scheduleCampaign,
  sendCampaignNow,
  pauseCampaign,
  cancelCampaign,
  getCampaignRecipients,
  getCampaignAnalytics,
  syncProviderReport,
  upsertPreferenceRecord,
  applyWebhookEvents,
  listPreferencesSummary,
  resetTestStore,
  testStore
};
