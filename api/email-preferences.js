/**
 * ==============================================================================
 * NCSYF PUBLIC EMAIL PREFERENCES & UNSUBSCRIBE ENDPOINT (/api/email-preferences)
 * ==============================================================================
 * Allows members to manage optional communication preferences or unsubscribe
 * via HMAC-signed links included in bulk campaign emails (RFC 8058 compatible).
 */

const {
  verifyPreferenceToken,
  upsertPreferenceRecord,
  maskEmail
} = require('../lib/campaign-service');
const { getCampaignProvider } = require('../lib/campaign-providers');
const { escapeHtml } = require('../lib/campaign-templates');

function renderPreferencePage({ token, maskedEmail, saved = false, message = '', error = '' }) {
  const safeToken = escapeHtml(token || '');
  const safeMasked = escapeHtml(maskedEmail || '');
  const banner = error
    ? `<div style="background:#FEE2E2;color:#991B1B;padding:12px 16px;border-radius:8px;margin-bottom:18px;font-size:14px;">${escapeHtml(error)}</div>`
    : saved
      ? `<div style="background:#DCFCE7;color:#166534;padding:12px 16px;border-radius:8px;margin-bottom:18px;font-size:14px;">${escapeHtml(message || 'Your communication preferences have been updated.')}</div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta name="robots" content="noindex,nofollow">
  <title>Email Communication Preferences | NCSYF</title>
</head>
<body style="margin:0;padding:32px 16px;background:#F4F7F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#13271F;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid rgba(12,51,37,0.12);box-shadow:0 8px 24px rgba(12,51,37,0.08);">
    <div style="background:#0C3325;padding:24px 28px;border-bottom:4px solid #C8A64B;color:#FFFFFF;">
      <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#DFC373;font-weight:700;">Nigeria Civil Service Youths' Forum</div>
      <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;">Email Communication Preferences</h1>
    </div>
    <div style="padding:26px 28px;">
      ${banner}
      ${error ? `<p style="font-size:14px;line-height:1.6;color:#5B7A6C;">Please use the latest link from a recent NCSYF email or contact <a href="mailto:admin@ncsyf.com.ng" style="color:#0C3325;font-weight:600;">admin@ncsyf.com.ng</a>.</p>` : `
      <p style="font-size:14px;line-height:1.6;color:#5B7A6C;margin-top:0;">Managing preferences for <strong>${safeMasked}</strong>.</p>
      <form method="POST" action="/api/email-preferences">
        <input type="hidden" name="token" value="${safeToken}">
        <label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #E5ECE8;font-size:14px;cursor:pointer;">
          <input type="checkbox" name="allow_seasonal_greetings" value="true" checked> Seasonal greetings (Christmas, New Year, Independence Day)
        </label>
        <label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #E5ECE8;font-size:14px;cursor:pointer;">
          <input type="checkbox" name="allow_organisational_announcements" value="true" checked> Organisational announcements &amp; newsletters
        </label>
        <label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #E5ECE8;font-size:14px;cursor:pointer;">
          <input type="checkbox" name="allow_event_invitations" value="true" checked> Event invitations &amp; workshops
        </label>
        <label style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #E5ECE8;font-size:14px;cursor:pointer;">
          <input type="checkbox" name="allow_general_communications" value="true" checked> General member communications
        </label>
        <p style="font-size:12px;color:#5B7A6C;line-height:1.5;margin:14px 0 18px 0;">Note: Transactional emails (registration, approval, password reset) and critical operational notices remain active for verified members.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="submit" name="mode" value="save" style="background:#0C3325;color:#FFFFFF;border:none;border-radius:8px;padding:11px 20px;font-size:14px;font-weight:700;cursor:pointer;">Save Preferences</button>
          <button type="submit" name="mode" value="unsubscribe_all" style="background:#FFFFFF;color:#B91C1C;border:1px solid #FCA5A5;border-radius:8px;padding:11px 18px;font-size:14px;font-weight:700;cursor:pointer;">Unsubscribe from All Optional Emails</button>
        </div>
      </form>`}
    </div>
  </div>
</body>
</html>`;
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const token = (req.query && req.query.token) || '';
      const check = verifyPreferenceToken(token);
      const wantsJson = String((req.headers && req.headers.accept) || '').includes('application/json');

      if (!check.ok) {
        if (wantsJson) return res.status(400).json({ success: false, error: check.error });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(400).send(renderPreferencePage({ error: 'This preference link is invalid or expired.' }));
      }

      if (wantsJson) {
        return res.status(200).json({
          success: true,
          maskedEmail: maskEmail(check.email)
        });
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(renderPreferencePage({
        token,
        maskedEmail: maskEmail(check.email)
      }));
    }

    if (req.method === 'POST') {
      let body = req.body || {};
      if (typeof body === 'string') {
        const trimmed = body.trim();
        if (trimmed.startsWith('{')) {
          body = JSON.parse(trimmed);
        } else {
          const params = new URLSearchParams(trimmed);
          body = Object.fromEntries(params.entries());
        }
      }

      const token = body.token || (req.query && req.query.token) || '';
      const check = verifyPreferenceToken(token);
      if (!check.ok) {
        return res.status(400).json({ success: false, error: check.error });
      }

      const isOneClick = String(body['List-Unsubscribe'] || '').toLowerCase() === 'one-click' || body.mode === 'unsubscribe_all';
      const toBool = (v) => v === true || v === 'true' || v === 'on' || v === '1';

      const updates = isOneClick
        ? {
            member_profile_id: check.memberProfileId,
            allow_seasonal_greetings: false,
            allow_organisational_announcements: false,
            allow_event_invitations: false,
            allow_general_communications: false,
            unsubscribed_all_marketing: true,
            unsubscribed_at: new Date().toISOString()
          }
        : {
            member_profile_id: check.memberProfileId,
            allow_seasonal_greetings: body.allow_seasonal_greetings !== undefined ? toBool(body.allow_seasonal_greetings) : false,
            allow_organisational_announcements: body.allow_organisational_announcements !== undefined ? toBool(body.allow_organisational_announcements) : false,
            allow_event_invitations: body.allow_event_invitations !== undefined ? toBool(body.allow_event_invitations) : false,
            allow_general_communications: body.allow_general_communications !== undefined ? toBool(body.allow_general_communications) : false,
            unsubscribed_all_marketing: false
          };

      const saved = await upsertPreferenceRecord(check.email, updates, isOneClick ? 'one_click_unsubscribe' : 'preference_center');

      if (isOneClick) {
        // Best-effort sync to Zoho Campaigns when configured
        try {
          const provider = getCampaignProvider();
          if (provider.isConfigured()) {
            await provider.syncUnsubscribe({ email: check.email });
          }
        } catch (_) {}
      }

      const wantsJson = String((req.headers && req.headers.accept) || '').includes('application/json') ||
                        String((req.headers && req.headers['content-type']) || '').includes('application/json');

      if (wantsJson) {
        return res.status(saved.ok ? 200 : 400).json({
          success: saved.ok,
          maskedEmail: maskEmail(check.email),
          unsubscribedAll: Boolean(updates.unsubscribed_all_marketing),
          message: isOneClick ? 'You have been unsubscribed from optional NCSYF email campaigns.' : 'Preferences updated.'
        });
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(renderPreferencePage({
        token,
        maskedEmail: maskEmail(check.email),
        saved: true,
        message: isOneClick
          ? 'You have been unsubscribed from optional NCSYF email campaigns.'
          : 'Your communication preferences have been saved.'
      }));
    }

    return res.status(405).json({ success: false, error: 'Method Not Allowed.' });
  } catch (err) {
    console.error('[NCSYF Email Preferences API] Error:', err && err.message ? err.message : err);
    return res.status(500).json({ success: false, error: 'Unable to update email preferences.' });
  }
};
