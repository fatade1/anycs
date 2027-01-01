/**
 * ==============================================================================
 * NCSYF EMAIL CAMPAIGNS MANAGEMENT — AUTOMATED TEST SUITE
 * ==============================================================================
 * Tests campaign lifecycle, segmentation, duplicate/invalid/unsubscribe
 * exclusions, suppression rules, test-send isolation, scheduling/cancellation,
 * controlled-batch dispatch & retry, partial completion, webhook signature
 * verification & idempotent ingestion, public signed preference center,
 * server-side RBAC across all 5 admin roles, provider separation from ZeptoMail,
 * and database migration/RLS definitions.
 */

process.env.NODE_ENV = 'test';
process.env.CAMPAIGN_EMAIL_PROVIDER = 'zoho_campaigns';
process.env.ZOHO_CAMPAIGNS_WEBHOOK_SECRET = 'test-webhook-signing-secret';
process.env.CAMPAIGN_UNSUBSCRIBE_SECRET = 'test-unsubscribe-hmac-secret';
process.env.CAMPAIGN_BATCH_SIZE = '2';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {
  getCampaignProvider,
  setCampaignProviderForTesting,
  resetCampaignProviders,
  ZohoCampaignsProvider,
  SandboxCampaignProvider
} = require('../lib/campaign-providers');
const {
  SYSTEM_TEMPLATES,
  validateEmailContent,
  renderCampaignEmail,
  formatMergeTagsForZoho
} = require('../lib/campaign-templates');
const {
  maskEmail,
  createPreferenceToken,
  verifyPreferenceToken,
  createContentRenderSignature,
  resetTestStore,
  upsertPreferenceRecord,
  testStore
} = require('../lib/campaign-service');
const campaignsApi = require('../api/campaigns');
const webhookApi = require('../api/campaign-webhook');
const preferencesApi = require('../api/email-preferences');

let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${label}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    send(data) { this.body = data; return this; },
    end() { return this; }
  };
  return res;
}

async function callApi(handler, { method = 'GET', query = {}, body = undefined, headers = {} } = {}) {
  const req = { method, query, body, headers: { origin: 'https://admin.ncsyf.com.ng', ...headers } };
  const res = makeRes();
  await handler(req, res);
  return res;
}

async function runTests() {
  console.log('\n======================================================================');
  console.log('📨 NCSYF EMAIL CAMPAIGNS MANAGEMENT TEST SUITE');
  console.log('======================================================================\n');

  // --- Suite 1: Provider Separation & Unconfigured State ---
  console.log('--- Suite 1: Provider Abstraction & ZeptoMail Separation ---');
  let blockedZepto = false;
  try {
    getCampaignProvider('zeptomail');
  } catch (_) {
    blockedZepto = true;
  }
  assert(blockedZepto, 'Provider factory strictly rejects "zeptomail" for bulk campaigns');

  let blockedSmtp = false;
  try {
    getCampaignProvider('smtp');
  } catch (_) {
    blockedSmtp = true;
  }
  assert(blockedSmtp, 'Provider factory strictly rejects raw "smtp" for bulk campaigns');

  resetCampaignProviders();
  const unconfZoho = new ZohoCampaignsProvider({ clientId: '', clientSecret: '', refreshToken: '' });
  assert(!unconfZoho.isConfigured(), 'ZohoCampaignsProvider accurately reports unconfigured state');
  const unconfDispatch = await unconfZoho.createAndSendCampaign({ campaign: { name: 'Test', subject: 'Hi' }, recipients: [] });
  assert(unconfDispatch.ok === false && unconfDispatch.awaitingConfiguration === true,
    'Unconfigured Zoho provider returns awaitingConfiguration=true without faking delivery');

  // --- Suite 2: Templates, Layouts & Live Text Validation ---
  console.log('\n--- Suite 2: Branded Templates & Live-Text Compliance ---');
  assert(SYSTEM_TEMPLATES.length === 5, 'Includes 5 reusable NCSYF branded system templates');
  const imageOnlyVal = validateEmailContent({
    subject: 'Banner only',
    contentBlocks: [{ type: 'image', url: 'https://www.ncsyf.com.ng/images/logo-full.png', alt: 'Banner' }]
  });
  assert(!imageOnlyVal.valid, 'Rejects image-only emails lacking meaningful live text');

  const xmasTpl = SYSTEM_TEMPLATES.find((t) => t.slug === 'christmas_greetings');
  const rendered = renderCampaignEmail({
    subject: xmasTpl.subject_template,
    previewText: xmasTpl.preview_text_template,
    category: xmasTpl.category,
    layout: xmasTpl.layout,
    contentBlocks: xmasTpl.body_blocks,
    unsubscribeUrl: 'https://www.ncsyf.com.ng/api/email-preferences?token=abc',
    recipientFirstName: 'Aisha'
  });
  assert(rendered.html.includes('Nigeria Civil Service Youths') && rendered.html.includes('Aisha'),
    'HTML render includes NCSYF branding and personalization');
  assert(rendered.html.includes('Manage email preferences or unsubscribe'),
    'Seasonal campaign includes unsubscribe/preferences compliance footer');
  assert(rendered.text.includes('Aisha') && rendered.text.includes('admin@ncsyf.com.ng'),
    'Plain-text fallback contains live message content and contact email');

  // Activate deterministic sandbox provider for lifecycle tests
  const sandbox = new SandboxCampaignProvider({ webhookSecret: 'test-webhook-signing-secret' });
  setCampaignProviderForTesting(sandbox);
  resetTestStore();

  // --- Suite 3: Server-Side RBAC Enforcement ---
  console.log('\n--- Suite 3: Server-Side RBAC & Authentication ---');
  const unauthRes = await callApi(campaignsApi, { method: 'GET', query: { action: 'dashboard' } });
  assert(unauthRes.statusCode === 401, 'Unauthenticated request to /api/campaigns returns HTTP 401');

  const welfareCreate = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-welfare-token' },
    body: {
      action: 'create',
      name: 'Welfare attempt',
      subject: 'Unauthorized draft',
      category: 'seasonal_greetings',
      content_blocks: [{ type: 'paragraph', text: 'Should be blocked by RBAC middleware.' }]
    }
  });
  assert(welfareCreate.statusCode === 403, 'member_welfare role cannot create campaigns (HTTP 403)');

  const welfareRead = await callApi(campaignsApi, {
    method: 'GET',
    headers: { authorization: 'Bearer test-welfare-token' },
    query: { action: 'dashboard' }
  });
  assert(welfareRead.statusCode === 200, 'member_welfare role can view campaign dashboard/analytics read-only');

  // --- Suite 4: Draft Creation, Editing, Duplication & Deletion ---
  console.log('\n--- Suite 4: Campaign Creation, Editing, Duplication & Deletion ---');
  const createRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: {
      action: 'create',
      name: '2026 Christmas Greetings',
      subject: "Season's Greetings from NCSYF",
      preview_text: 'Warm wishes from the Secretariat',
      sender_name: 'NCSYF Secretariat',
      sender_email: 'admin@ncsyf.com.ng',
      category: 'seasonal_greetings',
      layout: 'featured_banner',
      audience_mode: 'all_eligible',
      content_blocks: xmasTpl.body_blocks
    }
  });
  assert(createRes.statusCode === 201 && createRes.body.campaign.status === 'draft',
    'Creates campaign draft successfully with audit metadata');
  const campId = createRes.body.campaign.id;

  const badSender = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: {
      action: 'create',
      name: 'Spoof attempt',
      subject: 'Hello members',
      sender_email: 'attacker@evil.com',
      category: 'seasonal_greetings',
      content_blocks: xmasTpl.body_blocks
    }
  });
  assert(badSender.statusCode === 400, 'Rejects unapproved sender email addresses');

  const updateRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'update', id: campId, subject: "Updated Season's Greetings from NCSYF" }
  });
  assert(updateRes.statusCode === 200 && updateRes.body.campaign.subject.includes('Updated'),
    'Updates draft campaign successfully');

  const dupRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'duplicate', id: campId }
  });
  assert(dupRes.statusCode === 201 && dupRes.body.campaign.name.includes('(Copy)'),
    'Duplicates campaign as a new draft');
  const delRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'delete', id: dupRes.body.campaign.id }
  });
  assert(delRes.statusCode === 200 && delRes.body.deleted === true,
    'Deletes draft campaign cleanly');

  // --- Suite 5: Segmentation, Deduplication, Suppression & Unsubscribe Exclusions ---
  console.log('\n--- Suite 5: Recipient Targeting, Hygiene & Preferences ---');
  await upsertPreferenceRecord('member.lagos@state.gov.ng', {
    allow_seasonal_greetings: false
  }, 'test');

  const estSeasonal = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'estimate', audience_mode: 'all_eligible', category: 'seasonal_greetings' }
  });
  assert(estSeasonal.body.eligibleCount === 2,
    `Seasonal estimate excludes duplicate, invalid, and opted-out member (got ${estSeasonal.body.eligibleCount})`,
    JSON.stringify(estSeasonal.body.excludedBreakdown));
  assert(estSeasonal.body.excludedBreakdown.duplicateEmail === 1, 'Duplicate email address excluded');
  assert(estSeasonal.body.excludedBreakdown.invalidEmail === 1, 'Invalid email address excluded');
  assert(estSeasonal.body.excludedBreakdown.unsubscribed === 1, 'Category unsubscribe excluded');

  // Operational notice ignores optional seasonal opt-out
  const estOperational = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'estimate', audience_mode: 'all_eligible', category: 'important_notices' }
  });
  assert(estOperational.body.eligibleCount === 3,
    'Important operational notice respects verification & dedupe without skipping seasonal opt-out');

  // Filtered segmentation by state_chapter
  const estFiltered = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: {
      action: 'estimate',
      audience_mode: 'filtered',
      audience_filters: { state_chapter: 'Kano', status: 'verified' },
      category: 'seasonal_greetings'
    }
  });
  assert(estFiltered.body.eligibleCount === 1, 'Filtered segmentation by state_chapter returns exact match');

  // Hard suppression still blocks important_notices
  await upsertPreferenceRecord('associate.kano@state.gov.ng', {
    is_suppressed: true,
    suppression_reason: 'hard_bounce'
  }, 'webhook');
  const estSuppressed = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'estimate', audience_mode: 'all_eligible', category: 'important_notices' }
  });
  assert(estSuppressed.body.eligibleCount === 2 && estSuppressed.body.excludedBreakdown.suppressed === 1,
    'Global hard-bounce suppression blocks even important_notices');
  assert(maskEmail('member.fct@mda.gov.ng') === 'me***@mda.gov.ng', 'Email masking hides full member email in previews');

  // --- Suite 6: Test Send Isolation & Guards ---
  console.log('\n--- Suite 6: Test Email Isolation ---');
  const badTestRec = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'test_send', id: campId, testRecipient: 'random.stranger@example.com' }
  });
  assert(badTestRec.statusCode === 403, 'Blocks test emails to arbitrary unauthorized external recipients');

  const okTestRec = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'test_send', id: campId, testRecipient: 'admin@ncsyf.com.ng' }
  });
  assert(okTestRec.statusCode === 200 && sandbox.testSends.length === 1,
    'Authorized test email accepted by sandbox provider');
  const campRecsAfterTest = testStore.recipients.get(campId);
  assert(!campRecsAfterTest || campRecsAfterTest.size === 0,
    'Test email is never inserted into email_campaign_recipients');

  // --- Suite 7: Scheduling, Cancellation & Send-All RBAC ---
  console.log('\n--- Suite 7: Scheduling, Rescheduling, Cancellation & Send-All Guards ---');
  const futureIso = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  const schedRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-pro-token' },
    body: { action: 'schedule', id: campId, scheduledAt: futureIso, timezone: 'Africa/Lagos' }
  });
  assert(schedRes.statusCode === 200 && schedRes.body.campaign.status === 'scheduled',
    'PRO role can schedule campaigns with explicit timezone');

  const proSendAll = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-pro-token' },
    body: { action: 'send_now', id: campId, confirmDispatch: true, confirmSendAll: true }
  });
  assert(proSendAll.statusCode === 403, 'PRO role is forbidden from dispatching directly to all eligible members');

  const missingConfirm = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: { action: 'send_now', id: campId, confirmDispatch: true, confirmSendAll: false }
  });
  assert(missingConfirm.statusCode === 400, 'Rejects all-eligible send without explicit confirmSendAll flag');

  const cancelRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-national-secretary-token' },
    body: { action: 'cancel', id: campId }
  });
  assert(cancelRes.statusCode === 200 && cancelRes.body.campaign.status === 'cancelled',
    'National Secretary can cancel scheduled campaigns before dispatch');

  // --- Suite 8: Batch Dispatch, Transient Retry, Partial Completion & Accepted vs Delivered ---
  console.log('\n--- Suite 8: Batch Dispatch, Retry & Partial Completion ---');
  const sendCampRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-national-secretary-token' },
    body: {
      action: 'create',
      name: 'National Operational Notice',
      subject: 'Important Secretariat Directive',
      sender_email: 'admin@ncsyf.com.ng',
      category: 'important_notices',
      audience_mode: 'all_eligible',
      content_blocks: [{ type: 'paragraph', text: 'This is a verified operational notice for all eligible forum members.' }]
    }
  });
  const liveId = sendCampRes.body.campaign.id;

  // One transient retryable failure (should succeed on retry) + one permanent failure (partial completion)
  sandbox.simulateTransientFailureOnce('member.fct@mda.gov.ng');
  sandbox.simulatePermanentFailure('member.lagos@state.gov.ng');

  const dispatchRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-national-secretary-token' },
    body: { action: 'send_now', id: liveId, confirmDispatch: true, confirmSendAll: true }
  });
  assert(dispatchRes.statusCode === 200 && dispatchRes.body.campaign.status === 'partially_completed',
    'Mixed transient-retry success and permanent failure produces partially_completed status');
  assert(dispatchRes.body.acceptedCount === 1 && dispatchRes.body.failedCount === 1,
    'Retries transient failure to acceptance and records permanent failure accurately');
  assert(dispatchRes.body.campaign.delivered_count === 0,
    'Does NOT mark accepted messages as delivered before webhook/report confirmation');

  // --- Suite 9: Webhook Signature Verification & Idempotent Event Ingestion ---
  console.log('\n--- Suite 9: Delivery Webhooks & Idempotency ---');
  const webhookPayload = {
    event_id: 'evt-deliv-001',
    campaign_key: dispatchRes.body.campaign.provider_campaign_key,
    email: 'member.fct@mda.gov.ng',
    event: 'delivered'
  };
  const badWebhook = await callApi(webhookApi, {
    method: 'POST',
    body: webhookPayload,
    headers: { 'x-zoho-campaigns-signature': 'invalid-sig' }
  });
  assert(badWebhook.statusCode === 401, 'Rejects webhook requests with invalid HMAC signature (HTTP 401)');

  const rawPayload = JSON.stringify(webhookPayload);
  const goodSig = crypto.createHmac('sha256', 'test-webhook-signing-secret').update(rawPayload).digest('hex');
  const goodWebhook1 = await callApi(webhookApi, {
    method: 'POST',
    body: rawPayload,
    headers: { 'x-zoho-campaigns-signature': goodSig }
  });
  const goodWebhook2 = await callApi(webhookApi, {
    method: 'POST',
    body: rawPayload,
    headers: { 'x-zoho-campaigns-signature': goodSig }
  });
  assert(goodWebhook1.statusCode === 200 && goodWebhook2.body.results[0].skipped === true,
    'Processes signed delivered webhook once and deduplicates duplicate event_id');

  const detailAfterHook = await callApi(campaignsApi, {
    method: 'GET',
    headers: { authorization: 'Bearer test-super-admin-token' },
    query: { action: 'detail', id: liveId }
  });
  assert(detailAfterHook.body.metrics.deliveredCount === 1 && detailAfterHook.body.metrics.deliveryConfirmed === true,
    'Confirmed delivered count increments only after verified webhook event');

  // --- Suite 10: Public Signed Preference Center & One-Click Unsubscribe ---
  console.log('\n--- Suite 10: Signed Email Preferences & Unsubscribe ---');
  const token = createPreferenceToken('member.fct@mda.gov.ng', '11111111-1111-1111-1111-111111111101');
  assert(verifyPreferenceToken(token).ok === true, 'Validates HMAC-signed preference token');
  assert(verifyPreferenceToken(token + 'x').ok === false, 'Rejects tampered preference token');

  const prefGet = await callApi(preferencesApi, {
    method: 'GET',
    query: { token },
    headers: { accept: 'application/json' }
  });
  assert(prefGet.statusCode === 200 && prefGet.body.maskedEmail === 'me***@mda.gov.ng',
    'GET /api/email-preferences validates signed link and masks member email');

  const prefPost = await callApi(preferencesApi, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: { token, mode: 'unsubscribe_all' }
  });
  assert(prefPost.statusCode === 200 && prefPost.body.unsubscribedAll === true,
    'POST /api/email-preferences records one-click unsubscribe promptly');
  assert(testStore.preferences.get('member.fct@mda.gov.ng').unsubscribed_all_marketing === true,
    'Unsubscribe immediately persisted in email_preferences');

  // --- Suite 11: Database Migration, RLS & Admin Portal Wiring ---
  console.log('\n--- Suite 11: Database Migration, RLS & Security Scan ---');
  const migSql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261225000000_email_campaigns_module.sql'), 'utf8');
  for (const tbl of ['email_campaign_templates', 'email_campaigns', 'email_campaign_recipients', 'email_campaign_events', 'email_preferences']) {
    assert(migSql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`) &&
           migSql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`),
      `Migration defines public.${tbl} with RLS enabled`);
  }
  assert(migSql.includes('CONSTRAINT uq_email_campaign_recipient UNIQUE (campaign_id, normalized_email)'),
    'Enforces unique (campaign_id, normalized_email) constraint at database layer');

  const envExample = fs.readFileSync(path.join(__dirname, '../.env.example'), 'utf8');
  assert(envExample.includes('ZOHO_CAMPAIGNS_CLIENT_ID') && envExample.includes('CAMPAIGN_UNSUBSCRIBE_SECRET'),
    '.env.example documents Zoho Campaigns environment variables without real secrets');

  const campaignsUi = fs.readFileSync(path.join(__dirname, '../admin/js/campaigns.js'), 'utf8');
  assert(!campaignsUi.includes('ZOHO_CAMPAIGNS_CLIENT_SECRET') && !campaignsUi.includes('ZOHO_CAMPAIGNS_REFRESH_TOKEN'),
    'Frontend campaigns.js never contains provider credentials or secrets');

  // --- Suite 12: Signed HTML Render URL, Non-UUID Template Guard & Zoho Test Send Flow ---
  console.log('\n--- Suite 12: Signed render_html, UUID Guard & Zoho v1.1 Test Send ---');
  const nonUuidRes = await callApi(campaignsApi, {
    method: 'POST',
    headers: { authorization: 'Bearer test-super-admin-token' },
    body: {
      action: 'create',
      name: 'Slug Template Guard Check',
      subject: 'Checking non-UUID template ID safety',
      template_id: 'tpl-christmas-greetings',
      category: 'seasonal_greetings',
      content_blocks: [{ type: 'paragraph', text: 'Verifying that slug-based fallback template IDs safely coerce to null.' }]
    }
  });
  assert(nonUuidRes.statusCode === 201 && nonUuidRes.body.campaign.template_id === null,
    'Non-UUID template_id safely coerces to null for PostgreSQL UUID column');

  const guardCampId = nonUuidRes.body.campaign.id;
  const validSig = createContentRenderSignature(guardCampId);
  const badRenderRes = await callApi(campaignsApi, {
    method: 'GET',
    query: { action: 'render_html', id: guardCampId, sig: 'tampered-sig' }
  });
  assert(badRenderRes.statusCode === 403,
    'GET /api/campaigns?action=render_html rejects tampered HMAC signature (HTTP 403)');

  const goodRenderRes = await callApi(campaignsApi, {
    method: 'GET',
    query: { action: 'render_html', id: guardCampId, sig: validSig }
  });
  const renderedHtmlBody = String(goodRenderRes.body || '');
  assert(goodRenderRes.statusCode === 200 && renderedHtmlBody.includes('slug-based fallback template IDs'),
    'GET /api/campaigns?action=render_html serves campaign HTML for valid HMAC signature');
  assert(
    !renderedHtmlBody.includes('{{first_name}}') &&
    !renderedHtmlBody.includes('{{unsubscribe_url}}') &&
    renderedHtmlBody.includes('$[LI:UNSUBSCRIBE]$'),
    'GET /api/campaigns?action=render_html translates {{unsubscribe_url}} to Zoho merge tag $[LI:UNSUBSCRIBE]$'
  );

  const zohoMergeSample = formatMergeTagsForZoho('<p>Dear {{first_name}} {{ LAST_NAME }},</p><a href="{{unsubscribe_url}}">Unsubscribe</a>');
  assert(
    zohoMergeSample === '<p>Dear $[FNAME|Member]$ $[LNAME||]$,</p><a href="$[LI:UNSUBSCRIBE]$">Unsubscribe</a>',
    'formatMergeTagsForZoho converts {{first_name}}, {{last_name}}, and {{unsubscribe_url}} to Zoho Campaigns merge tags'
  );

  // Verify render_html also converts {{first_name}} inside saved campaign HTML
  const savedCampForMerge = testStore.campaigns.get(guardCampId);
  const origHtmlForMerge = savedCampForMerge.html_content;
  savedCampForMerge.html_content = '<p>Dear {{first_name}}, welcome!</p><a href="{{unsubscribe_url}}">Unsubscribe</a>';
  const mergeRenderRes = await callApi(campaignsApi, {
    method: 'GET',
    query: { action: 'render_html', id: guardCampId, sig: validSig }
  });
  savedCampForMerge.html_content = origHtmlForMerge;
  assert(
    mergeRenderRes.statusCode === 200 &&
    String(mergeRenderRes.body).includes('Dear $[FNAME|Member]$, welcome!') &&
    String(mergeRenderRes.body).includes('href="$[LI:UNSUBSCRIBE]$"'),
    'GET /api/campaigns?action=render_html converts {{first_name}} to $[FNAME|Member]$ for Zoho import'
  );

  const zohoCalls = [];
  const zohoCallDetails = [];
  const mockFetch = async (url, opts = {}) => {
    zohoCalls.push(String(url));
    zohoCallDetails.push({ url: String(url), body: String(opts.body || '') });
    if (String(url).includes('/oauth/v2/token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'mock-zoho-access', expires_in: 3600 }) };
    }
    if (String(url).includes('/addlistandcontacts')) {
      return { ok: true, status: 200, json: async () => ({ status: 'success', listkey: 'mock-list-key-1' }) };
    }
    if (String(url).includes('/json/listsubscribe')) {
      return { ok: true, status: 200, json: async () => ({ status: 'success', code: '0' }) };
    }
    if (String(url).includes('/topics')) {
      return { ok: true, status: 200, json: async () => ({ topicDetails: [{ topicId: 'mock-topic-99' }] }) };
    }
    if (String(url).includes('/createCampaign')) {
      return { ok: true, status: 200, json: async () => ({ status: 'success', campaignKey: 'mock-camp-key-1' }) };
    }
    if (String(url).includes('/sendcampaign')) {
      return { ok: true, status: 200, json: async () => ({ status: 'success' }) };
    }
    return { ok: false, status: 404, json: async () => ({ message: 'Unexpected URL' }) };
  };
  const zohoMock = new ZohoCampaignsProvider({
    clientId: 'cid',
    clientSecret: 'csec',
    refreshToken: 'rtok',
    region: 'com',
    fetchImpl: mockFetch
  });
  const zohoTestRes = await zohoMock.sendTestEmail({
    campaign: { name: 'Mock Test', subject: 'Hello {{first_name}}', sender_email: 'admin@ncsyf.com.ng', sender_name: 'NCSYF' },
    recipient: 'fatadetolulope@gmail.com',
    contentUrl: `https://www.ncsyf.com.ng/api/campaigns?action=render_html&id=${guardCampId}&sig=${validSig}`
  });
  assert(
    zohoTestRes.ok === true &&
    zohoCalls.some((u) => u.includes('/oauth/v2/token')) &&
    zohoCalls.some((u) => u.includes('/addlistandcontacts')) &&
    zohoCalls.some((u) => u.includes('/topics')) &&
    zohoCallDetails.some((c) => c.url.includes('/json/listsubscribe') && c.body.includes('topic_id=mock-topic-99')) &&
    zohoCallDetails.some((c) => c.url.includes('/createCampaign') && c.body.includes(encodeURIComponent('$[FNAME|Member]$'))) &&
    zohoCalls.some((u) => u.includes('/sendcampaign')),
    'ZohoCampaignsProvider.sendTestEmail executes full OAuth + list + topic + topic_id listsubscribe + Zoho subject merge tag + createCampaign + sendcampaign flow'
  );

  // Verify batch contact sync associates contacts with topic_id and preserves explicit first_name
  zohoCallDetails.length = 0;
  const batchTopicRes = await zohoMock.dispatchBatch({
    campaign: { id: 'camp-topic-1', name: 'Topic Test' },
    recipients: [{ normalized_email: 'member@ncsyf.com.ng', member_name: 'Ada Obi', first_name: 'Ada' }],
    batchNumber: 1
  });
  assert(
    batchTopicRes.ok === true &&
    zohoCallDetails.some((c) => c.url.includes('/json/listsubscribe') && c.body.includes('topic_id=mock-topic-99') && c.body.includes('First+Name%22%3A%22Ada%22')),
    'ZohoCampaignsProvider.dispatchBatch subscribes contacts with resolved topic_id and explicit First Name'
  );

  // Verify HTTP 200 non-0/non-200 Zoho error codes (e.g. mandatory review block) are NOT treated as success
  const zohoReviewMock = new ZohoCampaignsProvider({
    clientId: 'cid',
    clientSecret: 'csec',
    refreshToken: 'rtok',
    region: 'com',
    fetchImpl: async (url) => {
      if (String(url).includes('/oauth/v2/token')) {
        return { ok: true, status: 200, json: async () => ({ access_token: 'mock-zoho-access', expires_in: 3600 }) };
      }
      if (String(url).includes('/addlistandcontacts')) {
        return { ok: true, status: 200, json: async () => ({ status: 'success', code: '0', listkey: 'mock-list-key-2' }) };
      }
      if (String(url).includes('/json/listsubscribe')) {
        return { ok: true, status: 200, json: async () => ({ status: 'success', code: '0' }) };
      }
      if (String(url).includes('/topics')) {
        return { ok: true, status: 200, json: async () => ({ code: '200', topicDetails: [{ topicId: 'mock-topic-99' }] }) };
      }
      if (String(url).includes('/createCampaign')) {
        return { ok: true, status: 200, json: async () => ({ code: '200', campaignKey: 'mock-camp-key-2' }) };
      }
      if (String(url).includes('/sendcampaign')) {
        return { ok: true, status: 200, json: async () => ({ code: '2501', message: 'Campaign needs to be sent for review' }) };
      }
      return { ok: false, status: 404, json: async () => ({ message: 'Unexpected URL' }) };
    }
  });
  const reviewBlockedRes = await zohoReviewMock.sendTestEmail({
    campaign: { name: 'Review Test', subject: 'Hello', sender_email: 'admin@ncsyf.com.ng', sender_name: 'NCSYF' },
    recipient: 'fatadetolulope@gmail.com',
    contentUrl: `https://www.ncsyf.com.ng/api/campaigns?action=render_html&id=${guardCampId}&sig=${validSig}`
  });
  assert(
    reviewBlockedRes.ok === false && String(reviewBlockedRes.message).includes('Send for Review'),
    'Detects Zoho HTTP-200 review-block error code (2501) and refuses to report false send success'
  );

  console.log('\n======================================================================');
  console.log(`TEST RESULTS: ${passed}/${passed + failed} Tests Passed (${failed} Failed)`);
  console.log(failed === 0 ? '🎉 ALL EMAIL CAMPAIGN TESTS PASSED (100% PASS RATE)' : '⚠️ SOME EMAIL CAMPAIGN TESTS FAILED');
  console.log('======================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
