/**
 * ==============================================================================
 * NCSYF EMAIL CAMPAIGN TEMPLATES & RESPONSIVE RENDERER
 * ==============================================================================
 * Provides 5 reusable NCSYF-branded campaign templates, 4 layouts, strict HTML
 * sanitization, live-text enforcement (rejects image-only emails), plain-text
 * fallback generation, and compliance footer with unsubscribe/preferences link.
 */

const NCSYF_LOGO_URL = 'https://www.ncsyf.com.ng/images/logo-full.png';
const NCSYF_WEBSITE_URL = 'https://www.ncsyf.com.ng';
const NCSYF_CONTACT_EMAIL = 'admin@ncsyf.com.ng';

const CAMPAIGN_CATEGORIES = [
  { id: 'seasonal_greetings', label: 'Seasonal Greetings', allowOptOut: true, prefField: 'allow_seasonal_greetings' },
  { id: 'organisational_announcements', label: 'Organisational Announcements', allowOptOut: true, prefField: 'allow_organisational_announcements' },
  { id: 'event_invitations', label: 'Event Invitations', allowOptOut: true, prefField: 'allow_event_invitations' },
  { id: 'general_communications', label: 'General Member Communications', allowOptOut: true, prefField: 'allow_general_communications' },
  { id: 'important_notices', label: 'Important Notices (Operational)', allowOptOut: false, prefField: null }
];

const CAMPAIGN_LAYOUTS = [
  { id: 'official_letter', label: 'Official Letter' },
  { id: 'featured_banner', label: 'Featured Banner' },
  { id: 'event_card', label: 'Event Card' },
  { id: 'minimal_brief', label: 'Minimal Brief' }
];

const SYSTEM_TEMPLATES = [
  {
    id: 'tpl-christmas-greetings',
    slug: 'christmas_greetings',
    name: 'Christmas Greetings',
    category: 'seasonal_greetings',
    layout: 'featured_banner',
    subject_template: "Season's Greetings from the Nigeria Civil Service Youths' Forum",
    preview_text_template: 'Warm wishes of peace, joy, and renewed dedication to public service this Christmas.',
    is_system: true,
    body_blocks: [
      { type: 'heading', level: 2, text: 'Warm Christmas Greetings to Our Members' },
      { type: 'paragraph', text: "Dear {{first_name}}, on behalf of the National Executive Council and the entire Secretariat of the Nigeria Civil Service Youths' Forum (NCSYF), we extend warm wishes of peace, joy, and goodwill to you and your loved ones this Christmas season." },
      { type: 'paragraph', text: "Your commitment to integrity, innovation, and excellence across Nigeria's Federal, State, and Local Government institutions continues to inspire meaningful reform and strengthen public trust." },
      { type: 'callout', title: 'Looking Ahead Together', text: 'As we reflect on a year of impactful service, let us carry forward the spirit of unity, empathy, and shared responsibility into the year ahead.' },
      { type: 'button', label: 'Visit the NCSYF Member Portal', url: 'https://www.ncsyf.com.ng/dashboard', variant: 'gold' }
    ]
  },
  {
    id: 'tpl-new-year-greetings',
    slug: 'new_year_greetings',
    name: 'New Year Greetings',
    category: 'seasonal_greetings',
    layout: 'featured_banner',
    subject_template: 'Happy New Year from NCSYF — Renewing Our Commitment to Service',
    preview_text_template: 'Stepping into a new year of collaboration, growth, and nation-building.',
    is_system: true,
    body_blocks: [
      { type: 'heading', level: 2, text: 'Happy New Year from the National Secretariat' },
      { type: 'paragraph', text: "Dear {{first_name}}, as we welcome a new year, the Nigeria Civil Service Youths' Forum celebrates your resilience, professionalism, and dedication to public service." },
      { type: 'paragraph', text: 'In the year ahead, we remain focused on strengthening state chapters, expanding Track A and Track B national initiatives, and unlocking leadership development opportunities for young civil servants nationwide.' },
      { type: 'button', label: 'Explore Upcoming Initiatives', url: 'https://www.ncsyf.com.ng/projects', variant: 'primary' }
    ]
  },
  {
    id: 'tpl-general-announcement',
    slug: 'general_announcement',
    name: 'General Organisational Announcement',
    category: 'organisational_announcements',
    layout: 'official_letter',
    subject_template: 'Official Announcement from the NCSYF National Secretariat',
    preview_text_template: 'Important programme updates and organisational highlights for members.',
    is_system: true,
    body_blocks: [
      { type: 'heading', level: 2, text: 'Official Secretariat Announcement' },
      { type: 'paragraph', text: "Dear {{first_name}}, this communication shares an important update from the National Secretariat of the Nigeria Civil Service Youths' Forum (NCSYF)." },
      { type: 'paragraph', text: 'Use this section to share programme updates, timelines, eligibility criteria, and chapter coordination details for serving officers across all 37 chapters.' },
      { type: 'callout', title: 'Key Action Required', text: 'Summarise deadlines, submission portals, or chapter liaison instructions here.' },
      { type: 'button', label: 'Read Full Update', url: 'https://www.ncsyf.com.ng/resources', variant: 'primary' }
    ]
  },
  {
    id: 'tpl-event-invitation',
    slug: 'event_invitation',
    name: 'Official Event Invitation',
    category: 'event_invitations',
    layout: 'event_card',
    subject_template: 'Invitation: Upcoming NCSYF National Engagement',
    preview_text_template: 'Reserve your place for an official forum summit, workshop, or briefing.',
    is_system: true,
    body_blocks: [
      { type: 'heading', level: 2, text: 'You Are Cordially Invited' },
      { type: 'paragraph', text: "Dear {{first_name}}, the Nigeria Civil Service Youths' Forum is pleased to invite you to participate in our upcoming engagement bringing together young civil servants and reform leaders." },
      { type: 'callout', title: 'Event Details', text: 'Date: [Insert Date]  |  Time: [Insert Time, WAT]  |  Venue: [Insert Venue or Virtual Link]  |  Host: National Secretariat' },
      { type: 'paragraph', text: 'Kindly review the programme outline and confirm your participation ahead of the registration deadline.' },
      { type: 'button', label: 'Confirm Attendance', url: 'https://www.ncsyf.com.ng/dashboard', variant: 'gold' }
    ]
  },
  {
    id: 'tpl-leadership-message',
    slug: 'leadership_message',
    name: 'Message from National Leadership',
    category: 'important_notices',
    layout: 'official_letter',
    subject_template: 'Official Notice from NCSYF National Leadership',
    preview_text_template: 'A direct message from the National Executive Council to all serving members.',
    is_system: true,
    body_blocks: [
      { type: 'heading', level: 2, text: 'Message from the National Executive Council' },
      { type: 'paragraph', text: "Dear {{first_name}}, on behalf of the National Executive Council of the Nigeria Civil Service Youths' Forum, I write to share an official briefing regarding our shared mandate and institutional priorities." },
      { type: 'paragraph', text: 'Include the key directives, governance resolutions, or operational notices applicable to all verified members of the Forum.' },
      { type: 'button', label: 'Open Governance & Portal Updates', url: 'https://www.ncsyf.com.ng/governance', variant: 'primary' }
    ]
  }
];

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(rawUrl, fallback = '') {
  const val = String(rawUrl || '').trim();
  if (!val) return fallback;
  if (/^https:\/\//i.test(val) || /^http:\/\//i.test(val) || /^mailto:/i.test(val)) {
    return val.replace(/["'<>]/g, '');
  }
  return fallback;
}

function sanitizeHtml(rawHtml) {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|meta|link|base)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|meta|link|base)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '#')
    .replace(/vbscript\s*:/gi, '#')
    .replace(/data\s*:\s*text\/html/gi, '#');
}

function stripTagsToText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getCategoryMeta(categoryId) {
  return CAMPAIGN_CATEGORIES.find((c) => c.id === categoryId) || CAMPAIGN_CATEGORIES[3];
}

function validateEmailContent({ subject = '', contentBlocks = [], customHtml = '' } = {}) {
  const errors = [];
  if (!String(subject || '').trim()) {
    errors.push('Email subject is required.');
  }

  let visibleText = '';
  let imageCount = 0;

  if (Array.isArray(contentBlocks) && contentBlocks.length > 0) {
    for (const block of contentBlocks) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'image') {
        imageCount++;
        if (block.caption) visibleText += ' ' + String(block.caption).trim();
      } else if (block.type === 'heading' || block.type === 'paragraph') {
        visibleText += ' ' + String(block.text || '').trim();
      } else if (block.type === 'callout') {
        visibleText += ' ' + String(block.title || '').trim() + ' ' + String(block.text || '').trim();
      } else if (block.type === 'button') {
        visibleText += ' ' + String(block.label || '').trim();
      }
    }
  }

  if (customHtml && String(customHtml).trim()) {
    visibleText += ' ' + stripTagsToText(sanitizeHtml(customHtml));
  }

  const normalizedVisible = visibleText.replace(/\s+/g, ' ').trim();
  if (normalizedVisible.length < 20) {
    if (imageCount > 0) {
      errors.push('Image-only emails are not permitted. Please include at least 20 characters of meaningful live text.');
    } else {
      errors.push('Email body must contain at least 20 characters of meaningful live text.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    liveTextLength: normalizedVisible.length,
    imageCount
  };
}

function renderBlocksToHtmlAndText(blocks = []) {
  const htmlParts = [];
  const textParts = [];

  for (const block of (Array.isArray(blocks) ? blocks : [])) {
    if (!block || typeof block !== 'object') continue;
    const type = String(block.type || '').toLowerCase();

    if (type === 'heading') {
      const level = Math.min(4, Math.max(1, parseInt(block.level, 10) || 2));
      const size = level === 1 ? '26px' : (level === 2 ? '22px' : (level === 3 ? '18px' : '16px'));
      const text = escapeHtml(block.text || '');
      if (text) {
        htmlParts.push(`<h${level} style="margin:0 0 14px 0;font-family:'Manrope',Arial,Helvetica,sans-serif;font-size:${size};line-height:1.3;font-weight:700;color:#0C3325;">${text}</h${level}>`);
        textParts.push(String(block.text || '').trim());
      }
    } else if (type === 'paragraph') {
      const raw = String(block.text || '').trim();
      if (raw) {
        const htmlText = escapeHtml(raw).replace(/\n/g, '<br>');
        htmlParts.push(`<p style="margin:0 0 16px 0;font-family:'Inter',Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#2D3834;">${htmlText}</p>`);
        textParts.push(raw);
      }
    } else if (type === 'callout') {
      const title = String(block.title || '').trim();
      const body = String(block.text || '').trim();
      if (title || body) {
        htmlParts.push(
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;background:#F5FCF7;border-left:4px solid #C8A64B;border-radius:6px;">` +
          `<tr><td style="padding:16px 18px;font-family:'Inter',Arial,Helvetica,sans-serif;">` +
          (title ? `<div style="font-size:14px;font-weight:700;color:#0C3325;margin-bottom:6px;">${escapeHtml(title)}</div>` : '') +
          (body ? `<div style="font-size:14px;line-height:1.65;color:#2D3834;">${escapeHtml(body).replace(/\n/g, '<br>')}</div>` : '') +
          `</td></tr></table>`
        );
        textParts.push([title ? title.toUpperCase() : '', body].filter(Boolean).join(': '));
      }
    } else if (type === 'image') {
      const src = sanitizeUrl(block.url, '');
      const alt = escapeHtml(block.alt || 'NCSYF Official Image');
      const caption = String(block.caption || '').trim();
      if (src) {
        htmlParts.push(
          `<div style="margin:20px 0;text-align:center;">` +
          `<img src="${src}" alt="${alt}" style="max-width:100%;width:100%;height:auto;border-radius:10px;display:block;border:1px solid #DCE3E0;">` +
          (caption ? `<p style="margin:8px 0 0 0;font-size:12px;color:#5A6862;font-family:'Inter',Arial,Helvetica,sans-serif;">${escapeHtml(caption)}</p>` : '') +
          `</div>`
        );
        textParts.push(`[Image: ${block.alt || 'NCSYF'}${caption ? ` — ${caption}` : ''}] ${src}`);
      }
    } else if (type === 'button') {
      const label = String(block.label || 'Learn More').trim();
      const url = sanitizeUrl(block.url, NCSYF_WEBSITE_URL);
      const isGold = block.variant === 'gold';
      const bg = isGold ? '#C8A64B' : '#0C3325';
      const fg = isGold ? '#0C3325' : '#FFFFFF';
      htmlParts.push(
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0;">` +
        `<tr><td align="center" bgcolor="${bg}" style="border-radius:8px;">` +
        `<a href="${url}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:'Inter',Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:${fg};text-decoration:none;border-radius:8px;">${escapeHtml(label)}</a>` +
        `</td></tr></table>`
      );
      textParts.push(`${label}: ${url}`);
    } else if (type === 'divider') {
      htmlParts.push(`<hr style="border:none;border-top:1px solid #DCE3E0;margin:24px 0;">`);
      textParts.push('---');
    }
  }

  return {
    html: htmlParts.join('\n'),
    text: textParts.join('\n\n')
  };
}

/**
 * Render complete responsive HTML + plain-text campaign email
 */
function renderCampaignEmail({
  subject = 'Official Communication from NCSYF',
  previewText = '',
  category = 'general_communications',
  layout = 'official_letter',
  includeLogo = true,
  contentBlocks = [],
  customHtml = '',
  unsubscribeUrl = null,
  recipientFirstName = '{{first_name}}'
} = {}) {
  const catMeta = getCategoryMeta(category);
  const renderedBlocks = renderBlocksToHtmlAndText(contentBlocks);
  const safeCustomHtml = customHtml ? sanitizeHtml(customHtml) : '';

  const bodyHtml = [renderedBlocks.html, safeCustomHtml].filter(Boolean).join('\n');
  const bodyText = [renderedBlocks.text, safeCustomHtml ? stripTagsToText(safeCustomHtml) : ''].filter(Boolean).join('\n\n');

  const safeSubject = escapeHtml(subject);
  const safePreview = escapeHtml(previewText || subject);

  let heroAccentBar = '';
  if (layout === 'featured_banner') {
    heroAccentBar = `
      <tr>
        <td style="background:linear-gradient(135deg,#0C3325 0%,#15523C 100%);padding:28px 32px;text-align:center;border-bottom:4px solid #C8A64B;">
          ${includeLogo ? `<img src="${NCSYF_LOGO_URL}" alt="Nigeria Civil Service Youths' Forum" width="220" style="max-width:220px;height:auto;display:inline-block;margin-bottom:14px;background:#FFFFFF;padding:8px 14px;border-radius:8px;">` : ''}
          <div style="font-family:'Inter',Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#DFC373;margin-bottom:6px;">${escapeHtml(catMeta.label)}</div>
          <div style="font-family:'Manrope',Arial,Helvetica,sans-serif;font-size:21px;font-weight:800;color:#FFFFFF;line-height:1.3;">${safeSubject}</div>
        </td>
      </tr>`;
  } else if (layout === 'event_card') {
    heroAccentBar = `
      <tr>
        <td style="background:#0C3325;padding:24px 32px;border-bottom:4px solid #C8A64B;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td valign="middle">
                ${includeLogo ? `<img src="${NCSYF_LOGO_URL}" alt="NCSYF" width="170" style="max-width:170px;height:auto;background:#FFFFFF;padding:6px 10px;border-radius:6px;display:block;">` : `<div style="font-family:'Manrope',Arial,sans-serif;font-size:16px;font-weight:800;color:#FFFFFF;">NCSYF</div>`}
              </td>
              <td align="right" valign="middle">
                <span style="display:inline-block;background:#C8A64B;color:#0C3325;font-family:'Inter',Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;padding:6px 12px;border-radius:999px;">Official Invite</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
  } else if (layout === 'minimal_brief') {
    heroAccentBar = `
      <tr>
        <td style="padding:26px 32px 16px 32px;border-bottom:2px solid #0C3325;background:#FFFFFF;">
          ${includeLogo ? `<img src="${NCSYF_LOGO_URL}" alt="NCSYF" width="180" style="max-width:180px;height:auto;display:block;">` : `<div style="font-family:'Manrope',Arial,sans-serif;font-size:18px;font-weight:800;color:#0C3325;">Nigeria Civil Service Youths' Forum</div>`}
        </td>
      </tr>`;
  } else {
    // official_letter
    heroAccentBar = `
      <tr>
        <td style="background:#FFFFFF;padding:24px 32px;border-top:5px solid #0C3325;border-bottom:1px solid #DCE3E0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td valign="middle">
                ${includeLogo ? `<img src="${NCSYF_LOGO_URL}" alt="Nigeria Civil Service Youths' Forum" width="210" style="max-width:210px;height:auto;display:block;">` : `<div style="font-family:'Manrope',Arial,sans-serif;font-size:18px;font-weight:800;color:#0C3325;">NCSYF National Secretariat</div>`}
              </td>
              <td align="right" valign="middle" style="font-family:'Inter',Arial,sans-serif;font-size:11px;color:#5A6862;font-weight:600;text-transform:uppercase;letter-spacing:0.8px;">
                ${escapeHtml(catMeta.label)}
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
  }

  const effectiveUnsubUrl = unsubscribeUrl || '{{unsubscribe_url}}';
  const footerComplianceHtml = catMeta.allowOptOut
    ? `<p style="margin:8px 0 0 0;font-size:11px;line-height:1.6;color:#5A6862;">You received this message because you are a registered member of the Nigeria Civil Service Youths' Forum (NCSYF). <a href="${escapeHtml(effectiveUnsubUrl)}" style="color:#0C3325;font-weight:600;text-decoration:underline;">Manage email preferences or unsubscribe</a> from optional communications.</p>`
    : `<p style="margin:8px 0 0 0;font-size:11px;line-height:1.6;color:#5A6862;">This is an official operational notice sent by the NCSYF National Secretariat regarding Forum governance or membership matters.</p>`;

  const footerComplianceText = catMeta.allowOptOut
    ? `Manage email preferences or unsubscribe: ${effectiveUnsubUrl}`
    : 'This is an official operational notice from the NCSYF National Secretariat.';

  const personalizedBodyHtml = bodyHtml.replace(/\{\{\s*first_name\s*\}\}/gi, escapeHtml(recipientFirstName));
  const personalizedBodyText = bodyText.replace(/\{\{\s*first_name\s*\}\}/gi, recipientFirstName);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background:#F4F7F5;font-family:'Inter',Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${safePreview}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F7F5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #DCE3E0;box-shadow:0 4px 16px rgba(12,51,37,0.06);">
          ${heroAccentBar}
          <tr>
            <td style="padding:30px 32px 26px 32px;background:#FFFFFF;">
              ${personalizedBodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 24px 32px;background:#F5FCF7;border-top:1px solid #DCE3E0;font-family:'Inter',Arial,Helvetica,sans-serif;text-align:center;">
              <div style="font-size:12px;font-weight:700;color:#0C3325;">Nigeria Civil Service Youths' Forum (NCSYF)</div>
              <div style="font-size:11px;color:#5A6862;margin-top:4px;">National Secretariat, Abuja (FCT), Nigeria &nbsp;•&nbsp; <a href="mailto:${NCSYF_CONTACT_EMAIL}" style="color:#0C3325;text-decoration:none;">${NCSYF_CONTACT_EMAIL}</a> &nbsp;•&nbsp; <a href="${NCSYF_WEBSITE_URL}" style="color:#0C3325;text-decoration:none;">www.ncsyf.com.ng</a></div>
              ${footerComplianceHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "Nigeria Civil Service Youths' Forum (NCSYF)",
    catMeta.label.toUpperCase(),
    '='.repeat(48),
    subject,
    '',
    personalizedBodyText,
    '',
    '-'.repeat(48),
    "Nigeria Civil Service Youths' Forum (NCSYF)",
    `National Secretariat, Abuja (FCT), Nigeria | ${NCSYF_CONTACT_EMAIL} | ${NCSYF_WEBSITE_URL}`,
    footerComplianceText
  ].join('\n');

  return { html, text };
}

function formatMergeTagsForZoho(str) {
  return String(str == null ? '' : str)
    .replace(/\{\{\s*first_name\s*\}\}/gi, '$[FNAME|Member]$')
    .replace(/\{\{\s*last_name\s*\}\}/gi, '$[LNAME||]$')
    .replace(/\{\{\s*unsubscribe_url\s*\}\}/gi, '$[LI:UNSUBSCRIBE]$');
}

module.exports = {
  NCSYF_LOGO_URL,
  NCSYF_WEBSITE_URL,
  NCSYF_CONTACT_EMAIL,
  CAMPAIGN_CATEGORIES,
  CAMPAIGN_LAYOUTS,
  SYSTEM_TEMPLATES,
  escapeHtml,
  sanitizeUrl,
  sanitizeHtml,
  stripTagsToText,
  getCategoryMeta,
  validateEmailContent,
  renderBlocksToHtmlAndText,
  renderCampaignEmail,
  formatMergeTagsForZoho
};
