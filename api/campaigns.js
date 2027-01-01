/**
 * ==============================================================================
 * NCSYF SERVERLESS EMAIL CAMPAIGNS API (/api/campaigns)
 * ==============================================================================
 * Strictly separate from /api/send-email (ZeptoMail transactional gateway).
 * Enforces server-side RBAC for every action and uses Zoho Campaigns provider
 * abstraction for bulk campaign dispatch.
 */

const {
  verifyCampaignAdmin,
  getDashboardSummary,
  listTemplates,
  resolveEligibleRecipients,
  searchMembersForPicker,
  fetchCampaignById,
  verifyContentRenderSignature,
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
  getCampaignAnalytics,
  getCampaignRecipients,
  syncProviderReport,
  listPreferencesSummary,
  upsertPreferenceRecord
} = require('../lib/campaign-service');
const { getCampaignProvider } = require('../lib/campaign-providers');
const { renderCampaignEmail, validateEmailContent, formatMergeTagsForZoho } = require('../lib/campaign-templates');

function setCors(req, res) {
  const origin = (req.headers && req.headers.origin) || '';
  const allowedOrigins = [
    'https://www.ncsyf.com.ng',
    'https://ncsyf.com.ng',
    'https://admin.ncsyf.com.ng',
    'http://localhost:5501',
    'http://127.0.0.1:5501'
  ];
  if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://www.ncsyf.com.ng');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body;
  try {
    return JSON.parse(req.body);
  } catch (_) {
    return null;
  }
}

module.exports = async function handler(req, res) {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const authHeader = (req.headers && req.headers.authorization) || '';

    // ------------------------------------------------------------------------
    // GET HANDLERS
    // ------------------------------------------------------------------------
    if (req.method === 'GET') {
      const query = req.query || {};
      const action = String(query.action || 'dashboard').toLowerCase().trim();

      // Public HMAC-signed HTML content endpoint for Zoho Campaigns content_url
      if (action === 'render_html') {
        const campaignId = String(query.id || '').trim();
        const sig = String(query.sig || '').trim();
        if (!campaignId || !sig || !verifyContentRenderSignature(campaignId, sig)) {
          return res.status(403).json({ success: false, error: 'Invalid or expired campaign content signature.' });
        }
        const campaign = await fetchCampaignById(campaignId);
        if (!campaign) {
          return res.status(404).json({ success: false, error: 'Campaign not found.' });
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(formatMergeTagsForZoho(campaign.html_content || ''));
      }

      const auth = await verifyCampaignAdmin(authHeader, action === 'detail' || action === 'recipients' ? 'view_analytics' : 'view');
      if (!auth.ok) {
        return res.status(auth.status).json({ success: false, error: auth.error });
      }

      if (action === 'status') {
        return res.status(200).json({
          success: true,
          providerStatus: getCampaignProvider().getStatus(),
          permissions: auth.admin.permissions
        });
      }

      if (action === 'dashboard' || action === 'list') {
        const data = await getDashboardSummary(auth.admin, {
          status: query.status || 'all',
          category: query.category || 'all',
          search: query.search || ''
        });
        return res.status(200).json({ success: true, ...data });
      }

      if (action === 'templates') {
        const templates = await listTemplates();
        return res.status(200).json({ success: true, templates });
      }

      if (action === 'detail') {
        if (!query.id) {
          return res.status(400).json({ success: false, error: 'Campaign ID is required.' });
        }
        const analytics = await getCampaignAnalytics(query.id);
        if (!analytics.ok) {
          return res.status(analytics.status || 404).json({ success: false, error: analytics.error });
        }
        return res.status(200).json({ success: true, ...analytics });
      }

      if (action === 'recipients') {
        if (!query.id) {
          return res.status(400).json({ success: false, error: 'Campaign ID is required.' });
        }
        const result = await getCampaignRecipients(query.id, {
          status: query.status || 'all',
          page: parseInt(query.page || '1', 10) || 1,
          pageSize: Math.min(100, parseInt(query.pageSize || '50', 10) || 50)
        });
        return res.status(200).json({ success: true, ...result });
      }

      if (action === 'member_search') {
        const members = await searchMembersForPicker(query.q || '', Math.min(50, parseInt(query.limit || '25', 10) || 25));
        return res.status(200).json({ success: true, members });
      }

      if (action === 'preferences') {
        const summary = await listPreferencesSummary();
        return res.status(200).json({ success: true, ...summary });
      }

      return res.status(400).json({ success: false, error: `Unknown GET action "${action}".` });
    }

    // ------------------------------------------------------------------------
    // POST HANDLERS
    // ------------------------------------------------------------------------
    if (req.method === 'POST') {
      const body = parseBody(req);
      if (body === null) {
        return res.status(400).json({ success: false, error: 'Malformed JSON request body.' });
      }

      const action = String(body.action || '').toLowerCase().trim();
      const permissionMap = {
        estimate: 'select_recipients',
        preview: 'view',
        create: 'create',
        update: 'edit',
        duplicate: 'create',
        delete: 'delete_draft',
        test_send: 'test_send',
        approve: 'approve',
        schedule: 'schedule',
        reschedule: 'schedule',
        send_now: 'send',
        pause: 'pause',
        cancel: 'cancel',
        sync_report: 'view_analytics',
        update_suppression: 'manage_preferences'
      };

      const requiredPermission = permissionMap[action];
      if (!requiredPermission) {
        return res.status(400).json({ success: false, error: `Unsupported campaign action "${action}".` });
      }

      const auth = await verifyCampaignAdmin(authHeader, requiredPermission);
      if (!auth.ok) {
        return res.status(auth.status).json({ success: false, error: auth.error });
      }

      if (action === 'estimate') {
        const est = await resolveEligibleRecipients({
          audienceMode: body.audience_mode || body.audienceMode || 'all_eligible',
          audienceFilters: body.audience_filters || body.audienceFilters || {},
          selectedMemberIds: body.selected_member_ids || body.selectedMemberIds || [],
          category: body.category || 'general_communications'
        });
        return res.status(200).json({
          success: true,
          candidateCount: est.candidateCount,
          eligibleCount: est.eligibleCount,
          excludedCount: est.excludedCount,
          excludedBreakdown: est.excludedBreakdown,
          sampleMasked: est.sampleMasked
        });
      }

      if (action === 'preview') {
        const validation = validateEmailContent({
          subject: body.subject || '',
          contentBlocks: body.content_blocks || body.contentBlocks || [],
          customHtml: body.custom_html || body.customHtml || ''
        });
        const rendered = renderCampaignEmail({
          subject: body.subject || 'Preview Subject',
          previewText: body.preview_text || body.previewText || '',
          category: body.category || 'general_communications',
          layout: body.layout || 'official_letter',
          includeLogo: body.include_logo !== false && body.includeLogo !== false,
          contentBlocks: body.content_blocks || body.contentBlocks || [],
          customHtml: body.custom_html || body.customHtml || '',
          recipientFirstName: body.recipientFirstName || 'Aisha'
        });
        return res.status(200).json({ success: true, validation, ...rendered });
      }

      if (action === 'create') {
        const resCreate = await createCampaign(auth.admin, body.campaign || body);
        return res.status(resCreate.ok ? 201 : (resCreate.status || 400)).json({ success: resCreate.ok, ...resCreate });
      }

      if (action === 'update') {
        const id = body.id || (body.campaign && body.campaign.id);
        const resUpdate = await updateCampaign(auth.admin, id, body.campaign || body);
        return res.status(resUpdate.ok ? 200 : (resUpdate.status || 400)).json({ success: resUpdate.ok, ...resUpdate });
      }

      if (action === 'duplicate') {
        const resDup = await duplicateCampaign(auth.admin, body.id);
        return res.status(resDup.ok ? 201 : (resDup.status || 400)).json({ success: resDup.ok, ...resDup });
      }

      if (action === 'delete') {
        const resDel = await deleteDraftCampaign(auth.admin, body.id);
        return res.status(resDel.ok ? 200 : (resDel.status || 400)).json({ success: resDel.ok, ...resDel });
      }

      if (action === 'test_send') {
        const resTest = await sendTestCampaignEmail(auth.admin, body.id, body.testRecipient || body.recipient);
        return res.status(resTest.ok ? 200 : (resTest.status || 400)).json({ success: resTest.ok, ...resTest });
      }

      if (action === 'approve') {
        const resApp = await approveCampaign(auth.admin, body.id);
        return res.status(resApp.ok ? 200 : (resApp.status || 400)).json({ success: resApp.ok, ...resApp });
      }

      if (action === 'schedule' || action === 'reschedule') {
        const resSched = await scheduleCampaign(auth.admin, body.id, {
          scheduledAt: body.scheduledAt || body.scheduled_at,
          timezone: body.timezone || body.scheduled_timezone || 'Africa/Lagos'
        });
        return res.status(resSched.ok ? 200 : (resSched.status || 400)).json({ success: resSched.ok, ...resSched });
      }

      if (action === 'send_now') {
        const resSend = await sendCampaignNow(auth.admin, body.id, {
          confirmDispatch: Boolean(body.confirmDispatch),
          confirmSendAll: Boolean(body.confirmSendAll)
        });
        return res.status(resSend.ok ? 200 : (resSend.status || 400)).json({ success: resSend.ok, ...resSend });
      }

      if (action === 'pause') {
        const resPause = await pauseCampaign(auth.admin, body.id);
        return res.status(resPause.ok ? 200 : (resPause.status || 400)).json({ success: resPause.ok, ...resPause });
      }

      if (action === 'cancel') {
        const resCancel = await cancelCampaign(auth.admin, body.id);
        return res.status(resCancel.ok ? 200 : (resCancel.status || 400)).json({ success: resCancel.ok, ...resCancel });
      }

      if (action === 'sync_report') {
        const resSync = await syncProviderReport(auth.admin, body.id);
        return res.status(resSync.ok ? 200 : (resSync.status || 400)).json({ success: resSync.ok, ...resSync });
      }

      if (action === 'update_suppression') {
        if (!body.email) {
          return res.status(400).json({ success: false, error: 'Email is required.' });
        }
        const resSup = await upsertPreferenceRecord(body.email, {
          is_suppressed: Boolean(body.isSuppressed),
          suppression_reason: body.isSuppressed ? (body.reason || 'admin_suppression') : null,
          suppressed_at: body.isSuppressed ? new Date().toISOString() : null
        }, `admin:${auth.admin.email}`);
        return res.status(resSup.ok ? 200 : 400).json({ success: resSup.ok, ...resSup });
      }
    }

    return res.status(405).json({ success: false, error: 'Method Not Allowed.' });
  } catch (err) {
    console.error('[NCSYF Campaigns API] Error:', err && err.message ? err.message : err);
    return res.status(500).json({
      success: false,
      error: 'An internal error occurred while processing the campaign request.'
    });
  }
};
