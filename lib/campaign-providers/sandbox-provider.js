/**
 * ==============================================================================
 * NCSYF BULK CAMPAIGN PROVIDER — SANDBOX / TEST ADAPTER
 * ==============================================================================
 * Strictly for automated testing & offline sandbox runs. Supports deterministic
 * transient failures (for retry validation), partial failures, test-send logs,
 * scheduling/cancellation, and webhook signature verification.
 */

const crypto = require('crypto');
const BaseCampaignProvider = require('./base-provider');

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

class SandboxCampaignProvider extends BaseCampaignProvider {
  constructor(options = {}) {
    super('sandbox');
    this.webhookSecret = options.webhookSecret || process.env.ZOHO_CAMPAIGNS_WEBHOOK_SECRET || 'sandbox-webhook-secret';
    this.testSends = [];
    this.batches = [];
    this.scheduled = new Map();
    this.cancelled = [];
    this.unsubscribed = [];
    this.failOnceEmails = new Set();
    this.permanentFailEmails = new Set();
    this.attemptTracker = new Map();
  }

  isConfigured() {
    return true;
  }

  getMissingConfig() {
    return [];
  }

  getStatus() {
    return {
      ...super.getStatus(),
      sandbox: true,
      senderName: process.env.ZOHO_CAMPAIGNS_SENDER_NAME || 'NCSYF Secretariat',
      senderEmail: process.env.ZOHO_CAMPAIGNS_SENDER_EMAIL || 'admin@ncsyf.com.ng',
      capabilities: {
        bulkDispatch: true,
        scheduling: true,
        reportingApi: true,
        webhooks: true,
        pauseRemote: true,
        unsubscribeSync: true
      }
    };
  }

  reset() {
    this.testSends = [];
    this.batches = [];
    this.scheduled.clear();
    this.cancelled = [];
    this.unsubscribed = [];
    this.failOnceEmails.clear();
    this.permanentFailEmails.clear();
    this.attemptTracker.clear();
  }

  simulateTransientFailureOnce(email) {
    this.failOnceEmails.add(String(email).toLowerCase().trim());
  }

  simulatePermanentFailure(email) {
    this.permanentFailEmails.add(String(email).toLowerCase().trim());
  }

  async sendTestEmail({ campaign, recipient }) {
    const entry = {
      id: `sbx-test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      campaignId: campaign.id,
      subject: `[TEST] ${campaign.subject}`,
      recipient: String(recipient).toLowerCase().trim(),
      sentAt: new Date().toISOString()
    };
    this.testSends.push(entry);
    return {
      ok: true,
      accepted: true,
      provider: this.name,
      messageId: entry.id,
      status: 'accepted',
      message: `Sandbox test email accepted for ${entry.recipient}.`
    };
  }

  async dispatchBatch({ campaign, recipients = [], batchNumber = 1 }) {
    const accepted = [];
    const failed = [];

    for (const rec of recipients) {
      const email = String(rec.normalized_email || rec.email || '').toLowerCase().trim();
      const trackKey = `${campaign.id}:${email}`;
      const attempt = (this.attemptTracker.get(trackKey) || 0) + 1;
      this.attemptTracker.set(trackKey, attempt);

      if (this.permanentFailEmails.has(email)) {
        failed.push({
          email,
          retryable: false,
          error: 'Sandbox simulated permanent mailbox rejection.'
        });
        continue;
      }

      if (this.failOnceEmails.has(email) && attempt === 1) {
        failed.push({
          email,
          retryable: true,
          error: 'Sandbox simulated transient 429 rate limit.'
        });
        continue;
      }

      accepted.push({
        email,
        providerMessageId: `sbx-${campaign.id}-b${batchNumber}-${accepted.length + 1}-${crypto.randomBytes(3).toString('hex')}`,
        status: 'accepted'
      });
    }

    this.batches.push({ campaignId: campaign.id, batchNumber, acceptedCount: accepted.length, failedCount: failed.length });

    return {
      ok: accepted.length > 0 || recipients.length === 0,
      provider: this.name,
      batchNumber,
      campaignKey: campaign.provider_campaign_key || `sbx-camp-${campaign.id}`,
      accepted,
      failed
    };
  }

  async scheduleCampaign({ campaign, scheduledAt, timezone = 'Africa/Lagos' }) {
    const key = campaign.provider_campaign_key || `sbx-camp-${campaign.id}`;
    this.scheduled.set(key, { scheduledAt, timezone });
    return {
      ok: true,
      provider: this.name,
      campaignKey: key,
      scheduledAt,
      timezone,
      message: `Sandbox campaign scheduled for ${scheduledAt} (${timezone}).`
    };
  }

  async pauseCampaign({ campaign }) {
    return { ok: true, provider: this.name, message: `Sandbox campaign ${campaign.id} paused.` };
  }

  async cancelCampaign({ campaign }) {
    const key = campaign.provider_campaign_key || `sbx-camp-${campaign.id}`;
    this.scheduled.delete(key);
    this.cancelled.push(key);
    return { ok: true, provider: this.name, message: 'Sandbox campaign cancelled.' };
  }

  async fetchCampaignReport({ campaign }) {
    return {
      ok: true,
      provider: this.name,
      report: {
        accepted: campaign.accepted_count || 0,
        delivered: campaign.delivered_count || 0,
        bounced: campaign.bounced_count || 0,
        opened: campaign.opened_count || 0,
        uniqueOpened: campaign.unique_opened_count || 0,
        clicked: campaign.clicked_count || 0,
        uniqueClicked: campaign.unique_clicked_count || 0,
        unsubscribed: campaign.unsubscribed_count || 0
      },
      syncedAt: new Date().toISOString()
    };
  }

  async syncUnsubscribe({ email }) {
    this.unsubscribed.push(String(email).toLowerCase().trim());
    return { ok: true, provider: this.name };
  }

  verifyWebhookSignature(req, rawBody = '') {
    const headers = (req && req.headers) || {};
    const sig = String(headers['x-zoho-campaigns-signature'] || headers['x-campaign-webhook-signature'] || '').trim();
    if (sig) {
      const payloadStr = typeof rawBody === 'string' && rawBody.length > 0
        ? rawBody
        : JSON.stringify((req && req.body) || {});
      const expected = crypto.createHmac('sha256', this.webhookSecret).update(payloadStr).digest('hex');
      if (timingSafeEqualStr(sig.replace(/^sha256=/i, '').toLowerCase(), expected.toLowerCase())) {
        return { ok: true };
      }
      return { ok: false, error: 'Invalid webhook signature.' };
    }
    const auth = String(headers.authorization || '').trim();
    if (auth.startsWith('Bearer ') && timingSafeEqualStr(auth.slice(7).trim(), this.webhookSecret)) {
      return { ok: true };
    }
    return { ok: false, error: 'Missing webhook signature.' };
  }

  parseWebhookPayload(body) {
    const ZohoCampaignsProvider = require('./zoho-campaigns');
    const parser = new ZohoCampaignsProvider({ webhookSecret: this.webhookSecret });
    return parser.parseWebhookPayload(body);
  }
}

module.exports = SandboxCampaignProvider;
