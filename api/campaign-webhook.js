/**
 * ==============================================================================
 * NCSYF CAMPAIGN DELIVERY WEBHOOK ENDPOINT (/api/campaign-webhook)
 * ==============================================================================
 * Receives authenticated delivery, bounce, open, click, complaint, and
 * unsubscribe events from Zoho Campaigns and updates persistent campaign metrics
 * and suppression records idempotently.
 */

const { getCampaignProvider } = require('../lib/campaign-providers');
const { applyWebhookEvents } = require('../lib/campaign-service');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Only POST is accepted.' });
  }

  try {
    const provider = getCampaignProvider();
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const verification = provider.verifyWebhookSignature(req, rawBody);

    if (!verification.ok) {
      return res.status(401).json({
        success: false,
        error: verification.error || 'Webhook signature verification failed.'
      });
    }

    let parsedBody = req.body;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch (_) {
        return res.status(400).json({ success: false, error: 'Invalid JSON webhook payload.' });
      }
    }

    const events = provider.parseWebhookPayload(parsedBody);
    const results = await applyWebhookEvents(events);

    return res.status(200).json({
      success: true,
      received: events.length,
      results
    });
  } catch (err) {
    console.error('[NCSYF Campaign Webhook] Error:', err && err.message ? err.message : err);
    return res.status(500).json({
      success: false,
      error: 'Failed to process campaign webhook event.'
    });
  }
};
