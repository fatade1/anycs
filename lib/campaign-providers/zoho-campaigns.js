/**
 * ==============================================================================
 * NCSYF BULK CAMPAIGN PROVIDER — ZOHO CAMPAIGNS REST API v1.1 ADAPTER
 * ==============================================================================
 * Keeps bulk/promotional/seasonal campaigns strictly separate from ZeptoMail
 * transactional SMTP. Uses OAuth 2.0 refresh token flow and regional endpoints.
 *
 * When credentials are missing, NEVER fabricates successful delivery — returns
 * { ok: false, awaitingConfiguration: true, code: 'PROVIDER_NOT_CONFIGURED' }.
 * ==============================================================================
 */

const crypto = require('crypto');
const BaseCampaignProvider = require('./base-provider');
const { formatMergeTagsForZoho } = require('../campaign-templates');

const VALID_REGIONS = new Set(['com', 'eu', 'in', 'com.au', 'jp', 'com.cn', 'ca']);

function normalizeRegion(raw) {
  const r = String(raw || 'com').trim().toLowerCase().replace(/^\./, '');
  return VALID_REGIONS.has(r) ? r : 'com';
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function formatZohoScheduleDate(dateObj, timezone = 'Africa/Lagos') {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
  const parts = formatter.formatToParts(dateObj);
  const pick = (type) => (parts.find((p) => p.type === type) || {}).value || '';
  const month = pick('month');
  const day = pick('day');
  const year = pick('year');
  const rawHour = parseInt(pick('hour') || '12', 10);
  const rawMinute = parseInt(pick('minute') || '0', 10);
  // Zoho Campaigns requires minutes in 5-minute increments (00–55)
  const roundedMin = Math.min(55, Math.floor(rawMinute / 5) * 5);
  const minute = String(roundedMin).padStart(2, '0');
  const amPm = pick('dayPeriod').toLowerCase().includes('p') ? 'pm' : 'am';

  return {
    scheduledate: `${month}/${day}/${year}`,
    schedulehour: String(rawHour),
    scheduleminute: minute,
    am_pm: amPm
  };
}

class ZohoCampaignsProvider extends BaseCampaignProvider {
  constructor(options = {}) {
    super('zoho_campaigns');
    this.region = normalizeRegion(options.region || process.env.ZOHO_CAMPAIGNS_REGION);
    this.clientId = options.clientId || process.env.ZOHO_CAMPAIGNS_CLIENT_ID || '';
    this.clientSecret = options.clientSecret || process.env.ZOHO_CAMPAIGNS_CLIENT_SECRET || '';
    this.refreshToken = options.refreshToken || process.env.ZOHO_CAMPAIGNS_REFRESH_TOKEN || '';
    this.topicId = options.topicId || process.env.ZOHO_CAMPAIGNS_TOPIC_ID || '';
    this.defaultListKey = options.listKey || process.env.ZOHO_CAMPAIGNS_LIST_KEY || '';
    this.webhookSecret = options.webhookSecret || process.env.ZOHO_CAMPAIGNS_WEBHOOK_SECRET || '';
    this.senderName = options.senderName || process.env.ZOHO_CAMPAIGNS_SENDER_NAME || 'NCSYF Secretariat';
    this.senderEmail = options.senderEmail || process.env.ZOHO_CAMPAIGNS_SENDER_EMAIL || 'admin@ncsyf.com.ng';
    this.fetchImpl = options.fetchImpl || global.fetch;
    this._cachedToken = null;
    this._tokenExpiresAt = 0;
  }

  get accountsBaseUrl() {
    return `https://accounts.zoho.${this.region}`;
  }

  get apiBaseUrl() {
    return `https://campaigns.zoho.${this.region}/api/v1.1`;
  }

  getMissingConfig() {
    const missing = [];
    if (!this.clientId || this.clientId.includes('your_zoho_')) missing.push('ZOHO_CAMPAIGNS_CLIENT_ID');
    if (!this.clientSecret || this.clientSecret.includes('your_zoho_')) missing.push('ZOHO_CAMPAIGNS_CLIENT_SECRET');
    if (!this.refreshToken || this.refreshToken.includes('your_zoho_')) missing.push('ZOHO_CAMPAIGNS_REFRESH_TOKEN');
    return missing;
  }

  isConfigured() {
    return this.getMissingConfig().length === 0;
  }

  getStatus() {
    const status = super.getStatus();
    return {
      ...status,
      region: this.region,
      senderEmail: this.senderEmail,
      senderName: this.senderName,
      hasDefaultListKey: Boolean(this.defaultListKey && !this.defaultListKey.includes('your_zoho_')),
      hasTopicId: Boolean(this.topicId && !this.topicId.includes('your_zoho_')),
      hasWebhookSecret: Boolean(this.webhookSecret && !this.webhookSecret.includes('your_zoho_')),
      capabilities: {
        bulkDispatch: true,
        scheduling: true,
        reportingApi: true,
        webhooks: true,
        pauseRemote: false,
        unsubscribeSync: true
      }
    };
  }

  _notConfiguredResponse(action = 'campaign delivery') {
    const missingEnvVars = this.getMissingConfig();
    return {
      ok: false,
      awaitingConfiguration: true,
      code: 'PROVIDER_NOT_CONFIGURED',
      provider: this.name,
      missingEnvVars,
      message: `Zoho Campaigns is awaiting API configuration for ${action}. Missing server-side environment variables: ${missingEnvVars.join(', ')}. Transactional ZeptoMail is intentionally NOT used for bulk campaigns.`
    };
  }

  async _getAccessToken() {
    if (!this.isConfigured()) {
      throw new Error('Zoho Campaigns OAuth credentials are not configured.');
    }
    if (this._cachedToken && Date.now() < this._tokenExpiresAt) {
      return this._cachedToken;
    }

    const body = new URLSearchParams({
      refresh_token: this.refreshToken,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'refresh_token'
    });

    const resp = await this.fetchImpl(`${this.accountsBaseUrl}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.access_token) {
      throw new Error(data.error || `Zoho OAuth token exchange failed (HTTP ${resp.status}).`);
    }

    this._cachedToken = data.access_token;
    const expiresSec = Math.max(60, Number(data.expires_in) || 3600);
    // Refresh 2 minutes before expiry
    this._tokenExpiresAt = Date.now() + (expiresSec - 120) * 1000;
    return this._cachedToken;
  }

  _isZohoSuccessPayload(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const status = String(payload.status || (payload.response && payload.response.status) || '').toLowerCase().trim();
    if (status === 'error' || status === 'failed') return false;
    const rawCode = payload.code !== undefined
      ? payload.code
      : (payload.response && payload.response.code !== undefined ? payload.response.code : '');
    const code = String(rawCode).trim();
    if (code !== '' && code !== '0' && code !== '200') return false;
    return true;
  }

  async _request(path, { method = 'POST', params = {}, maxRetries = 2 } = {}) {
    const token = await this._getAccessToken();
    const formBody = new URLSearchParams({ resfmt: 'JSON', ...params });
    const url = method === 'GET'
      ? `${this.apiBaseUrl}${path}?${formBody.toString()}`
      : `${this.apiBaseUrl}${path}`;

    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const resp = await this.fetchImpl(url, {
          method,
          headers: {
            Authorization: `Zoho-oauthtoken ${token}`,
            ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
          },
          ...(method === 'POST' ? { body: formBody.toString() } : {})
        });

        const payload = await resp.json().catch(() => ({}));
        if (resp.ok && this._isZohoSuccessPayload(payload)) {
          return { ok: true, status: resp.status, data: payload };
        }

        const retryable = resp.status === 429 || resp.status >= 500;
        const zohoCode = payload.code !== undefined
          ? String(payload.code)
          : (payload.response && payload.response.code !== undefined ? String(payload.response.code) : `HTTP_${resp.status}`);
        const zohoMsg = payload.message || (payload.response && payload.response.message) || `Zoho Campaigns API error (HTTP ${resp.status})`;
        lastError = {
          ok: false,
          status: resp.status,
          retryable,
          code: zohoCode,
          message: zohoMsg
        };

        if (!retryable || attempt === maxRetries) {
          return lastError;
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * Math.pow(2, attempt)));
      } catch (err) {
        lastError = {
          ok: false,
          retryable: true,
          code: 'NETWORK_ERROR',
          message: err.message || 'Network failure contacting Zoho Campaigns.'
        };
        if (attempt === maxRetries) return lastError;
        await new Promise((resolve) => setTimeout(resolve, 250 * Math.pow(2, attempt)));
      }
    }
    return lastError || { ok: false, code: 'UNKNOWN_ERROR', message: 'Unknown Zoho Campaigns API error.' };
  }

  /**
   * Ensure a mailing list exists for this campaign audience and sync subscribers
   * in controlled batches respecting Zoho's API rate limits.
   */
  _extractCampaignKey(data) {
    if (!data || typeof data !== 'object') return '';
    return data.campaignKey || data.campaignkey || data.campaign_key || '';
  }

  _extractListKey(data) {
    if (!data || typeof data !== 'object') return '';
    return data.listKey || data.listkey || data.list_key || '';
  }

  async _ensureAndSyncList({ campaign, recipients = [], listKey = null }) {
    let targetListKey = listKey || campaign.provider_list_key || this.defaultListKey || '';

    if (!targetListKey) {
      const seedBatch = recipients.slice(0, 10).map((r) => r.normalized_email).join(',');
      const createRes = await this._request('/addlistandcontacts', {
        method: 'POST',
        params: {
          listname: `NCSYF-${String(campaign.id || Date.now()).slice(0, 8)}-${String(campaign.name || 'Campaign').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 32)}`,
          signupform: 'private',
          mode: 'newlist',
          emailids: seedBatch,
          listdescription: `NCSYF Campaign Audience: ${String(campaign.name || '').slice(0, 100)}`
        }
      });

      if (!createRes.ok) return createRes;
      targetListKey = this._extractListKey(createRes.data);
      if (!targetListKey) {
        return { ok: false, code: 'MISSING_LIST_KEY', message: `Zoho Campaigns did not return a mailing list key. ${createRes.data?.message || ''}`.trim() };
      }
    }

    const topicId = await this._resolveTopicId();
    const synced = [];
    const failed = [];

    for (let i = 0; i < recipients.length; i++) {
      const rec = recipients[i];
      const nameParts = String(rec.member_name || '').trim().split(/\s+/).filter(Boolean);
      const firstName = String(rec.first_name || '').trim() || (nameParts[0] && nameParts[0] !== 'NCSYF' ? nameParts[0] : '') || 'Member';
      const lastName = String(rec.last_name || '').trim() || nameParts.slice(1).join(' ') || '';
      const contactinfo = JSON.stringify({
        'Contact Email': rec.normalized_email,
        'First Name': firstName,
        'Last Name': lastName
      });

      const subscribeParams = {
        listkey: targetListKey,
        contactinfo,
        source: 'NCSYF Admin Portal'
      };
      if (topicId) subscribeParams.topic_id = topicId;

      const subRes = await this._request('/json/listsubscribe', {
        method: 'POST',
        params: subscribeParams,
        maxRetries: 2
      });

      if (subRes.ok) {
        synced.push({
          email: rec.normalized_email,
          providerMessageId: `${targetListKey}:${rec.normalized_email}`,
          status: 'accepted'
        });
      } else {
        failed.push({
          email: rec.normalized_email,
          error: subRes.message || 'Failed to register subscriber with Zoho Campaigns.',
          retryable: Boolean(subRes.retryable)
        });
      }
    }

    return { ok: synced.length > 0 || recipients.length === 0, listKey: targetListKey, synced, failed };
  }

  async _resolveTopicId() {
    if (this.topicId && !this.topicId.includes('your_zoho_')) {
      return this.topicId;
    }
    if (this._cachedTopicId) {
      return this._cachedTopicId;
    }
    try {
      const res = await this._request('/topics', {
        method: 'GET',
        params: { details: JSON.stringify({ from_index: 0, range: 10 }) },
        maxRetries: 1
      });
      if (res.ok && res.data && Array.isArray(res.data.topicDetails) && res.data.topicDetails.length > 0) {
        this._cachedTopicId = String(res.data.topicDetails[0].topicId || '');
        return this._cachedTopicId;
      }
    } catch (_) {}
    return '';
  }

  async sendTestEmail({ campaign, recipient, contentUrl = null }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('test campaign emails');
    }

    const effectiveContentUrl = contentUrl || campaign.content_url || process.env.ZOHO_CAMPAIGNS_TEST_CONTENT_BASE_URL || '';
    if (!effectiveContentUrl) {
      return {
        ok: false,
        awaitingConfiguration: true,
        code: 'CONTENT_URL_REQUIRED',
        provider: this.name,
        message: 'A publicly reachable HTTPS content_url is required to send a test campaign via Zoho Campaigns API v1.1.'
      };
    }

    const cleanRecipient = String(recipient || '').trim().toLowerCase();
    const listName = `NCSYF-Test-${Date.now().toString().slice(-6)}`;
    const listRes = await this._request('/addlistandcontacts', {
      method: 'POST',
      params: {
        listname: listName,
        signupform: 'private',
        mode: 'newlist',
        emailids: cleanRecipient,
        listdescription: `Temporary single-recipient test list for ${String(campaign.name || 'NCSYF Campaign').slice(0, 60)}`
      }
    });

    if (!listRes.ok) {
      return {
        ok: false,
        provider: this.name,
        code: listRes.code || 'TEST_LIST_FAILED',
        message: `Zoho Campaigns could not create test recipient list: ${listRes.message || 'Unknown error'}`
      };
    }

    const listKey = this._extractListKey(listRes.data);
    if (!listKey) {
      return {
        ok: false,
        provider: this.name,
        code: 'MISSING_LIST_KEY',
        message: `Zoho Campaigns did not return a list key for the test email. ${listRes.data?.message || ''}`.trim()
      };
    }

    const topicId = await this._resolveTopicId();
    const testSubParams = {
      listkey: listKey,
      contactinfo: JSON.stringify({ 'Contact Email': cleanRecipient }),
      source: 'NCSYF Admin Portal'
    };
    if (topicId) testSubParams.topic_id = topicId;
    const subRes = await this._request('/json/listsubscribe', {
      method: 'POST',
      params: testSubParams,
      maxRetries: 1
    });
    if (!subRes.ok) {
      return {
        ok: false,
        provider: this.name,
        code: subRes.code || 'TEST_TOPIC_SUBSCRIBE_FAILED',
        message: `Zoho Campaigns could not associate test recipient with topic: ${subRes.message || 'Unknown error'}`
      };
    }

    const listDetails = {};
    listDetails[listKey] = [];

    const createParams = {
      campaignname: `[TEST] ${String(campaign.name || 'NCSYF Campaign').slice(0, 80)} - ${Date.now().toString().slice(-4)}`,
      from_email: campaign.sender_email || this.senderEmail,
      from_name: campaign.sender_name || this.senderName,
      subject: `[TEST] ${formatMergeTagsForZoho(campaign.subject)}`,
      list_details: JSON.stringify(listDetails),
      content_url: effectiveContentUrl
    };
    if (topicId) createParams.topicId = topicId;

    const createRes = await this._request('/createCampaign', { method: 'POST', params: createParams });
    if (!createRes.ok) {
      return {
        ok: false,
        provider: this.name,
        code: createRes.code || 'TEST_CREATE_FAILED',
        message: `Zoho Campaigns could not create test campaign: ${createRes.message || 'Unknown error'}`
      };
    }

    const campaignKey = this._extractCampaignKey(createRes.data);
    if (!campaignKey) {
      return {
        ok: false,
        provider: this.name,
        code: 'MISSING_CAMPAIGN_KEY',
        message: `Zoho Campaigns did not return a campaign key for the test email. ${createRes.data?.message || ''}`.trim()
      };
    }

    const sendRes = await this._request('/sendcampaign', {
      method: 'POST',
      params: { campaignkey: campaignKey }
    });
    if (!sendRes.ok) {
      const reviewHint = /review/i.test(sendRes.message || '')
        ? ' Open Zoho Campaigns → Campaigns → Drafts and click "Send for Review" to approve dispatch.'
        : '';
      return {
        ok: false,
        provider: this.name,
        code: sendRes.code || 'TEST_SEND_FAILED',
        message: `Test campaign created (${campaignKey}), but Zoho Campaigns rejected dispatch: ${sendRes.message || 'Unknown error'}.${reviewHint}`
      };
    }

    return {
      ok: true,
      accepted: true,
      provider: this.name,
      campaignKey,
      listKey,
      recipient: cleanRecipient,
      status: 'accepted',
      message: `Test email accepted by Zoho Campaigns for ${cleanRecipient}. (Not counted as a campaign recipient.)`
    };
  }

  async finalizeAndSendCampaign({ campaign, listKey, contentUrl = null }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('bulk campaign sending');
    }

    const targetListKey = listKey || campaign.provider_list_key || this.defaultListKey || '';
    if (!targetListKey) {
      return { ok: false, code: 'MISSING_LIST_KEY', message: 'No Zoho Campaigns mailing list key available to dispatch.' };
    }

    const topicId = await this._resolveTopicId();
    const listDetails = {};
    listDetails[targetListKey] = [];

    const createParams = {
      campaignname: String(campaign.name || 'NCSYF Campaign').slice(0, 100),
      from_email: campaign.sender_email || this.senderEmail,
      from_name: campaign.sender_name || this.senderName,
      subject: formatMergeTagsForZoho(campaign.subject),
      list_details: JSON.stringify(listDetails)
    };
    if (topicId) createParams.topicId = topicId;
    if (contentUrl) createParams.content_url = contentUrl;

    const createRes = await this._request('/createCampaign', { method: 'POST', params: createParams });
    if (!createRes.ok) return createRes;

    const campaignKey = this._extractCampaignKey(createRes.data);
    if (!campaignKey) {
      return { ok: false, code: 'MISSING_CAMPAIGN_KEY', message: `Zoho Campaigns did not return a campaign key. ${createRes.data?.message || ''}`.trim() };
    }

    const sendRes = await this._request('/sendcampaign', {
      method: 'POST',
      params: { campaignkey: campaignKey }
    });
    if (!sendRes.ok) {
      const reviewHint = /review/i.test(sendRes.message || '')
        ? ` Draft saved in Zoho Campaigns (${campaignKey}). Open Zoho Campaigns → Campaigns → Drafts and click "Send for Review" to approve dispatch.`
        : '';
      return {
        ok: false,
        provider: this.name,
        campaignKey,
        listKey: targetListKey,
        code: sendRes.code || 'SEND_REJECTED',
        message: `Zoho Campaigns rejected dispatch (${sendRes.code || 'error'}): ${sendRes.message || 'Unknown error'}.${reviewHint}`
      };
    }

    return {
      ok: true,
      provider: this.name,
      campaignKey,
      listKey: targetListKey,
      status: 'sent',
      message: 'Campaign accepted by Zoho Campaigns for dispatch.'
    };
  }

  async createAndSendCampaign({ campaign, recipients = [], contentUrl = null }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('bulk campaign sending');
    }

    const syncRes = await this._ensureAndSyncList({ campaign, recipients });
    if (!syncRes.ok) return syncRes;

    const listDetails = {};
    listDetails[syncRes.listKey] = [];

    const createParams = {
      campaignname: String(campaign.name || 'NCSYF Campaign').slice(0, 100),
      from_email: campaign.sender_email || this.senderEmail,
      from_name: campaign.sender_name || this.senderName,
      subject: formatMergeTagsForZoho(campaign.subject),
      list_details: JSON.stringify(listDetails)
    };
    const topicId = await this._resolveTopicId();
    if (topicId) createParams.topicId = topicId;
    if (contentUrl) createParams.content_url = contentUrl;

    const createRes = await this._request('/createCampaign', { method: 'POST', params: createParams });
    if (!createRes.ok) return createRes;

    const campaignKey = this._extractCampaignKey(createRes.data);
    if (!campaignKey) {
      return { ok: false, code: 'MISSING_CAMPAIGN_KEY', message: `Zoho Campaigns did not return a campaign key. ${createRes.data?.message || ''}`.trim() };
    }

    const sendRes = await this._request('/sendcampaign', {
      method: 'POST',
      params: { campaignkey: campaignKey }
    });
    if (!sendRes.ok) return sendRes;

    return {
      ok: true,
      provider: this.name,
      campaignKey,
      listKey: syncRes.listKey,
      accepted: syncRes.synced,
      failed: syncRes.failed,
      status: syncRes.failed.length > 0 ? 'partially_completed' : 'sent',
      message: 'Campaign accepted by Zoho Campaigns for dispatch. Delivery confirmation arrives via webhooks or report sync.'
    };
  }

  async dispatchBatch({ campaign, recipients = [], batchNumber = 1 }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('batch campaign dispatch');
    }
    const syncRes = await this._ensureAndSyncList({ campaign, recipients, listKey: campaign.provider_list_key || null });
    return {
      ok: syncRes.ok,
      provider: this.name,
      batchNumber,
      listKey: syncRes.listKey,
      accepted: syncRes.synced || [],
      failed: syncRes.failed || [],
      message: syncRes.ok
        ? `Batch ${batchNumber} accepted into Zoho Campaigns.`
        : (syncRes.message || `Batch ${batchNumber} failed to sync with Zoho Campaigns.`)
    };
  }

  async scheduleCampaign({ campaign, scheduledAt, timezone = 'Africa/Lagos', contentUrl = null }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('campaign scheduling');
    }

    const dateObj = new Date(scheduledAt);
    if (Number.isNaN(dateObj.getTime())) {
      return { ok: false, code: 'INVALID_SCHEDULE_DATE', message: 'Invalid scheduled date/time.' };
    }

    let campaignKey = campaign.provider_campaign_key;
    if (!campaignKey) {
      const listKey = campaign.provider_list_key || this.defaultListKey;
      if (!listKey) {
        return {
          ok: false,
          awaitingConfiguration: true,
          code: 'MISSING_LIST_KEY',
          message: 'Configure ZOHO_CAMPAIGNS_LIST_KEY before remote Zoho Campaigns scheduling.'
        };
      }
      const listDetails = {};
      listDetails[listKey] = [];
      const createParams = {
        campaignname: String(campaign.name || 'NCSYF Campaign').slice(0, 100),
        from_email: campaign.sender_email || this.senderEmail,
        from_name: campaign.sender_name || this.senderName,
        subject: formatMergeTagsForZoho(campaign.subject),
        list_details: JSON.stringify(listDetails)
      };
      const topicId = await this._resolveTopicId();
      if (topicId) createParams.topicId = topicId;
      if (contentUrl) createParams.content_url = contentUrl;
      const createRes = await this._request('/createCampaign', { method: 'POST', params: createParams });
      if (!createRes.ok) return createRes;
      campaignKey = this._extractCampaignKey(createRes.data);
      if (!campaignKey) {
        return { ok: false, code: 'MISSING_CAMPAIGN_KEY', message: `Zoho Campaigns did not return a campaign key for scheduling. ${createRes.data?.message || ''}`.trim() };
      }
    }

    const sched = formatZohoScheduleDate(dateObj, timezone);
    const res = await this._request('/sendcampaign?isschedule=true', {
      method: 'POST',
      params: {
        campaignkey: campaignKey,
        scheduledate: sched.scheduledate,
        schedulehour: sched.schedulehour,
        scheduleminute: sched.scheduleminute,
        am_pm: sched.am_pm
      }
    });
    if (!res.ok) return res;

    return {
      ok: true,
      provider: this.name,
      campaignKey,
      scheduledAt: dateObj.toISOString(),
      timezone,
      message: `Campaign scheduled in Zoho Campaigns for ${sched.scheduledate} ${sched.schedulehour}:${sched.scheduleminute} ${sched.am_pm.toUpperCase()} (${timezone}).`
    };
  }

  async cancelCampaign({ campaign }) {
    if (!this.isConfigured()) {
      return {
        ok: true,
        localOnly: true,
        message: 'Campaign cancelled locally in NCSYF Admin Portal (Zoho Campaigns API is not yet configured).'
      };
    }

    // Zoho Campaigns v1.1 requires manual halt for in-flight blasts unless using Email API v2 transmissions.
    if (campaign.provider_campaign_key && (campaign.status === 'scheduled' || campaign.status === 'sending')) {
      return {
        ok: true,
        localOnly: true,
        providerActionRequired: true,
        message: 'Campaign cancelled locally. Please also confirm pause/deletion in the Zoho Campaigns dashboard for remote campaign key ' + campaign.provider_campaign_key + '.'
      };
    }

    return { ok: true, localOnly: true, message: 'Campaign cancelled.' };
  }

  async fetchCampaignReport({ campaign }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('campaign analytics report sync');
    }
    if (!campaign.provider_campaign_key) {
      return {
        ok: false,
        code: 'NO_REMOTE_KEY',
        message: 'This campaign has not yet been dispatched to Zoho Campaigns.'
      };
    }

    const res = await this._request('/campaignreports', {
      method: 'GET',
      params: { campaignkey: campaign.provider_campaign_key }
    });
    if (!res.ok) return res;

    const r = res.data['campaign-reports'] || res.data.campaign_reports || res.data || {};
    const num = (v) => Math.max(0, parseInt(v, 10) || 0);

    return {
      ok: true,
      provider: this.name,
      report: {
        accepted: num(r.emails_sent_count || r.sent_count),
        delivered: num(r.delivered_count),
        bounced: num(r.bounces_count || r.hard_bounce_count) + num(r.soft_bounce_count),
        opened: num(r.total_opens_count || r.opens_count),
        uniqueOpened: num(r.unique_opens_count),
        clicked: num(r.total_clicks_count || r.clicks_count),
        uniqueClicked: num(r.unique_clicks_count),
        unsubscribed: num(r.unsub_count || r.unsubscribes_count)
      },
      syncedAt: new Date().toISOString()
    };
  }

  async syncUnsubscribe({ email, listKey = null }) {
    if (!this.isConfigured()) {
      return this._notConfiguredResponse('unsubscribe sync');
    }
    const targetListKey = listKey || this.defaultListKey;
    if (!targetListKey) {
      return { ok: false, awaitingConfiguration: true, code: 'MISSING_LIST_KEY', message: 'ZOHO_CAMPAIGNS_LIST_KEY not configured.' };
    }
    return this._request('/json/listunsubscribe', {
      method: 'POST',
      params: {
        listkey: targetListKey,
        contactinfo: JSON.stringify({ 'Contact Email': email })
      }
    });
  }

  verifyWebhookSignature(req, rawBody = '') {
    if (!this.webhookSecret || this.webhookSecret.includes('your_zoho_')) {
      return { ok: false, error: 'ZOHO_CAMPAIGNS_WEBHOOK_SECRET is not configured on the server.' };
    }

    const headers = (req && req.headers) || {};
    const sigHeader = String(headers['x-zoho-campaigns-signature'] || headers['x-campaign-webhook-signature'] || '').trim();
    const authHeader = String(headers.authorization || '').trim();

    if (sigHeader) {
      const payloadStr = typeof rawBody === 'string' && rawBody.length > 0
        ? rawBody
        : JSON.stringify((req && req.body) || {});
      const expected = crypto.createHmac('sha256', this.webhookSecret).update(payloadStr).digest('hex');
      const cleaned = sigHeader.replace(/^sha256=/i, '');
      if (timingSafeEqualStr(cleaned.toLowerCase(), expected.toLowerCase())) {
        return { ok: true };
      }
      return { ok: false, error: 'Invalid webhook HMAC signature.' };
    }

    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (timingSafeEqualStr(token, this.webhookSecret)) {
        return { ok: true };
      }
    }

    return { ok: false, error: 'Missing or invalid webhook authentication credentials.' };
  }

  parseWebhookPayload(body) {
    if (!body) return [];
    const items = Array.isArray(body)
      ? body
      : (Array.isArray(body.events) ? body.events : [body]);

    const normalized = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const rawType = String(item.event || item.event_type || item.action || item.type || '').toLowerCase().trim();
      let eventType = null;
      if (rawType.includes('deliver')) eventType = 'delivered';
      else if (rawType.includes('hard_bounce') || rawType === 'hardbounce') eventType = 'hard_bounce';
      else if (rawType.includes('soft_bounce') || rawType === 'softbounce') eventType = 'soft_bounce';
      else if (rawType.includes('bounce')) eventType = 'bounced';
      else if (rawType.includes('unsub')) eventType = 'unsubscribed';
      else if (rawType.includes('spam') || rawType.includes('complain')) eventType = 'complained';
      else if (rawType.includes('open')) eventType = 'opened';
      else if (rawType.includes('click')) eventType = 'clicked';
      else if (rawType.includes('fail') || rawType.includes('reject')) eventType = 'failed';
      else if (rawType.includes('accept') || rawType.includes('sent')) eventType = 'accepted';

      if (!eventType) continue;

      normalized.push({
        providerEventId: item.event_id || item.provider_event_id || item.id || null,
        campaignKey: item.campaign_key || item.campaignkey || item.campaign_id || null,
        providerMessageId: item.message_id || item.provider_message_id || null,
        email: String(item.email || item.recipient || item.contact_email || '').trim().toLowerCase(),
        eventType,
        reason: item.reason || item.error_message || item.bounce_reason || null,
        occurredAt: item.occurred_at || item.timestamp || new Date().toISOString(),
        raw: item
      });
    }
    return normalized;
  }
}

module.exports = ZohoCampaignsProvider;
