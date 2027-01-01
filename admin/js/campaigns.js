/**
 * ==============================================================================
 * NCSYF ADMIN PORTAL — EMAIL CAMPAIGNS MODULE
 * ==============================================================================
 * Complete campaign management UI powered by /api/campaigns (Zoho Campaigns
 * backend adapter, strictly separate from ZeptoMail transactional emails).
 */

(function (global) {
  'use strict';

  function resolveCampaignApi() {
    if (typeof window !== 'undefined' && window.location) {
      const host = (window.location.hostname || '').toLowerCase();
      if (host === 'admin.ncsyf.com.ng' || host.startsWith('admin.')) {
        return 'https://www.ncsyf.com.ng/api/campaigns';
      }
      if (host && !host.includes('localhost') && !host.includes('127.0.0.1') && !host.includes('ncsyf.com.ng') && !host.endsWith('.vercel.app')) {
        return 'https://www.ncsyf.com.ng/api/campaigns';
      }
    }
    return '/api/campaigns';
  }

  function esc(str) {
    if (typeof global.escapeHtml === 'function') return global.escapeHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function notify(msg, type = 'success') {
    if (typeof global.showAdminToast === 'function') {
      global.showAdminToast(msg, type);
    } else {
      console.log(`[Campaigns:${type}]`, msg);
    }
  }

  async function getFreshAuthToken(skipSupabaseJwt = false) {
    // 1. Try live Supabase Auth getSession() (automatically refreshes expired JWTs)
    if (!skipSupabaseJwt) {
      try {
        if (global.NCSYF_CONFIG_MANAGER && typeof global.NCSYF_CONFIG_MANAGER.getClient === 'function') {
          const client = global.NCSYF_CONFIG_MANAGER.getClient();
          if (client && client.auth && typeof client.auth.getSession === 'function') {
            const { data } = await client.auth.getSession();
            const session = data && data.session;
            if (session && session.access_token) {
              const expMs = session.expires_at ? session.expires_at * 1000 : Infinity;
              if (expMs > Date.now() + 30000) {
                return session.access_token;
              }
            }
          }
        }
      } catch (_) {}

      // 2. Check stored Supabase JS v2 session in localStorage ONLY if unexpired
      try {
        if (typeof localStorage !== 'undefined') {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
              const item = JSON.parse(localStorage.getItem(k));
              if (item && item.access_token) {
                const expMs = item.expires_at ? item.expires_at * 1000 : Infinity;
                if (expMs > Date.now() + 30000) {
                  return item.access_token;
                }
              }
            }
          }
        }
      } catch (_) {}
    }

    // 3. Fallback to active Admin Portal session token (verified server-side against public.admin_users)
    try {
      const raw = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('ncsyf_admin_auth') : null) ||
                  (typeof localStorage !== 'undefined' ? localStorage.getItem('ncsyf_admin_auth') : null);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.loggedIn && parsed.email) {
          return 'ncsyf_admin_' + (typeof btoa === 'function' ? btoa(`${parsed.email}:${Date.now()}`) : Date.now());
        }
        if (parsed && (parsed.accessToken || parsed.token)) {
          return parsed.accessToken || parsed.token;
        }
      }
    } catch (_) {}

    return null;
  }

  async function apiGet(params = {}, isRetry = false) {
    const url = new URL(resolveCampaignApi(), window.location.origin);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    const headers = {};
    const token = await getFreshAuthToken(isRetry);
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const resp = await fetch(url.toString(), { headers });
      if (resp.status === 401 && !isRetry) {
        return apiGet(params, true);
      }
      const data = await resp.json().catch(() => ({ success: false, error: 'Invalid server response' }));
      return { ok: resp.ok && data.success !== false, status: resp.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: { success: false, error: `Network error contacting campaign API: ${err && err.message ? err.message : 'Request failed'}` }
      };
    }
  }

  async function apiPost(payload = {}, isRetry = false) {
    const headers = { 'Content-Type': 'application/json' };
    const token = await getFreshAuthToken(isRetry);
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      const resp = await fetch(resolveCampaignApi(), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (resp.status === 401 && !isRetry) {
        return apiPost(payload, true);
      }
      const data = await resp.json().catch(() => ({ success: false, error: 'Invalid server response' }));
      return { ok: resp.ok && data.success !== false, status: resp.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: { success: false, error: `Network error contacting campaign API: ${err && err.message ? err.message : 'Request failed'}` }
      };
    }
  }

  const CATEGORY_LABELS = {
    seasonal_greetings: 'Seasonal Greetings',
    organisational_announcements: 'Organisational Announcements',
    event_invitations: 'Event Invitations',
    general_communications: 'General Communications',
    important_notices: 'Important Notices'
  };

  const AUDIENCE_LABELS = {
    all_eligible: 'All Eligible Members',
    selected: 'Selected Members',
    filtered: 'Filtered Segment'
  };

  function canUseDirectComposer(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return true;
    return blocks.every((b, idx) => {
      if (!b || typeof b !== 'object') return true;
      if (b.type === 'paragraph') return true;
      if (b.type === 'heading' && idx === 0) return true;
      return false;
    });
  }

  function extractDirectFields(blocks) {
    const arr = Array.isArray(blocks) ? blocks : [];
    const headingBlock = arr.length > 0 && arr[0] && arr[0].type === 'heading' ? arr[0] : null;
    const paragraphs = arr
      .filter((b) => b && b.type === 'paragraph' && String(b.text || '').trim())
      .map((b) => String(b.text || '').trim());
    return {
      heading: headingBlock ? String(headingBlock.text || '') : '',
      message: paragraphs.join('\n\n')
    };
  }

  function buildBlocksFromDirect(heading, message) {
    const blocks = [];
    const cleanHeading = String(heading || '').trim();
    if (cleanHeading) {
      blocks.push({ type: 'heading', level: 2, text: cleanHeading });
    }
    const cleanMsg = String(message || '').replace(/\r\n/g, '\n');
    const parts = cleanMsg.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      blocks.push({ type: 'paragraph', text: part });
    }
    return blocks;
  }

  function emptyDraft() {
    return {
      id: null,
      name: '',
      subject: '',
      preview_text: '',
      sender_name: 'NCSYF Secretariat',
      sender_email: 'admin@ncsyf.com.ng',
      category: 'seasonal_greetings',
      template_id: null,
      layout: 'official_letter',
      include_logo: true,
      audience_mode: 'all_eligible',
      audience_filters: { state_chapter: '', mda: '', category: '', tier: '', status: 'verified' },
      selected_member_ids: [],
      content_blocks: [],
      scheduled_timezone: 'Africa/Lagos',
      scheduled_at: ''
    };
  }

  const state = {
    initialized: false,
    currentView: 'overview',
    wizardStep: 1,
    composerMode: 'direct',
    previewDevice: 'desktop',
    providerStatus: null,
    permissions: [],
    filterOptions: { states: [], mdas: [], categories: ['full', 'associate'], tiers: ['federal', 'state', 'lga'], statuses: ['verified', 'pending'] },
    approvedSenders: ['admin@ncsyf.com.ng', 'communications@ncsyf.com.ng', 'secretariat@ncsyf.com.ng'],
    campaigns: [],
    templates: [],
    draft: emptyDraft(),
    estimate: null,
    pickerMembers: [],
    previewHtml: '',
    previewValidation: null,
    analyticsData: null,
    preferencesData: null,
    pendingConfirmCampaign: null
  };

  function can(perm) {
    return Array.isArray(state.permissions) && state.permissions.includes(perm);
  }

  function formatDate(iso, tz) {
    if (!iso) return '—';
    try {
      const opts = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
      if (tz) opts.timeZone = tz;
      return new Intl.DateTimeFormat('en-GB', opts).format(new Date(iso));
    } catch (_) {
      return String(iso).slice(0, 16);
    }
  }

  function renderProviderBanner() {
    const banner = document.getElementById('campaignProviderBanner');
    const msgEl = document.getElementById('campaignProviderBannerMsg');
    const badgeEl = document.getElementById('campaignProviderBadge');
    if (!banner || !msgEl || !badgeEl) return;

    const ps = state.providerStatus;
    if (!ps) return;

    if (ps.configured) {
      banner.className = 'campaign-provider-banner ready';
      badgeEl.className = 'campaign-status-pill ready';
      badgeEl.textContent = ps.sandbox ? 'Sandbox Ready' : 'Zoho Ready';
      msgEl.textContent = ps.message || 'Bulk email provider configured and ready.';
    } else {
      banner.className = 'campaign-provider-banner awaiting';
      badgeEl.className = 'campaign-status-pill awaiting';
      badgeEl.textContent = 'Awaiting Provider Setup';
      msgEl.textContent = ps.message || 'Awaiting Zoho Campaigns API configuration. ZeptoMail remains strictly for transactional emails.';
    }
  }

  function switchView(view) {
    state.currentView = view;
    document.querySelectorAll('.campaign-subnav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-campaign-view') === view);
    });
    ['overview', 'wizard', 'analytics', 'preferences'].forEach((v) => {
      const el = document.getElementById(`campaignView${v.charAt(0).toUpperCase() + v.slice(1)}`);
      if (el) el.style.display = v === view ? 'block' : 'none';
    });

    if (view === 'wizard') {
      renderWizard();
      refreshPreview();
      refreshEstimate();
    } else if (view === 'preferences') {
      loadPreferences();
    } else if (view === 'overview') {
      loadDashboard();
    }
  }

  async function loadDashboard() {
    const tbody = document.getElementById('cmpHistoryBody');
    const search = (document.getElementById('cmpFilterSearch') || {}).value || '';
    const status = (document.getElementById('cmpFilterStatus') || {}).value || 'all';
    const category = (document.getElementById('cmpFilterCategory') || {}).value || 'all';

    const res = await apiGet({ action: 'dashboard', search, status, category });
    if (!res.ok) {
      const errMsg = res.status === 401
        ? 'Your admin session expired. Please Sign Out and Sign In again to continue.'
        : (res.data.error || 'Unable to load campaign provider status.');
      const banner = document.getElementById('campaignProviderBanner');
      const msgEl = document.getElementById('campaignProviderBannerMsg');
      const badgeEl = document.getElementById('campaignProviderBadge');
      if (banner) banner.className = 'campaign-provider-banner awaiting';
      if (badgeEl) {
        badgeEl.className = 'campaign-status-pill failed';
        badgeEl.textContent = res.status === 401 ? 'Session Expired' : 'Error';
      }
      if (msgEl) msgEl.textContent = errMsg;
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--status-danger);">${esc(errMsg)}</td></tr>`;
      }
      return;
    }

    state.providerStatus = res.data.providerStatus;
    state.permissions = res.data.permissions || [];
    state.campaigns = res.data.campaigns || [];
    if (res.data.filterOptions) state.filterOptions = res.data.filterOptions;
    if (res.data.approvedSenders) state.approvedSenders = res.data.approvedSenders;

    renderProviderBanner();

    const btnCreate = document.getElementById('btnCampaignTabCreate');
    const btnNewCta = document.getElementById('btnNewCampaignCta');
    if (btnCreate) btnCreate.style.display = can('create') ? 'inline-flex' : 'none';
    if (btnNewCta) btnNewCta.style.display = can('create') ? 'inline-flex' : 'none';

    const m = res.data.metrics || {};
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val ?? 0); };
    setTxt('cmpStatTotal', m.totalCampaigns);
    setTxt('cmpStatSent', m.sentCampaigns);
    setTxt('cmpStatScheduled', m.scheduledCampaigns);
    setTxt('cmpStatDrafts', m.draftCampaigns);
    setTxt('cmpStatEligible', m.totalEligibleMembers);
    setTxt('sidebarBadgeCampaigns', m.totalCampaigns);

    if (tbody) {
      if (!state.campaigns.length) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--admin-text-muted);">No email campaigns match your filters yet. ${can('create') ? 'Click <strong>New Campaign</strong> to draft an official communication.' : ''}</td></tr>`;
      } else {
        tbody.innerHTML = state.campaigns.map((c) => {
          const schedOrSent = c.completed_at ? formatDate(c.completed_at) : (c.scheduled_at ? formatDate(c.scheduled_at, c.scheduled_timezone) : '—');
          const statusLabel = (c.status || 'draft').replace(/_/g, ' ');
          return `
            <tr>
              <td><strong>${esc(c.name)}</strong><div style="font-size:0.74rem;color:var(--admin-text-muted);">${esc(CATEGORY_LABELS[c.category] || c.category)}</div></td>
              <td>${esc(c.subject)}</td>
              <td>${esc(AUDIENCE_LABELS[c.audience_mode] || c.audience_mode)}</td>
              <td>${esc(formatDate(c.created_at))}</td>
              <td>${esc(schedOrSent)}</td>
              <td><strong>${esc(c.total_recipients || 0)}</strong></td>
              <td><span class="campaign-status-pill ${esc(c.status)}">${esc(statusLabel)}</span></td>
              <td>${esc(c.created_by_name || c.created_by_email || '—')}</td>
              <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-cmp-action="view" data-cmp-id="${esc(c.id)}">Details</button>
                  ${can('edit') && ['draft', 'scheduled', 'paused', 'failed'].includes(c.status) ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-cmp-action="edit" data-cmp-id="${esc(c.id)}">Edit</button>` : ''}
                  ${can('create') ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-cmp-action="duplicate" data-cmp-id="${esc(c.id)}">Copy</button>` : ''}
                </div>
              </td>
            </tr>`;
        }).join('');
      }
    }

    const actEl = document.getElementById('cmpRecentActivity');
    const events = res.data.recentEvents || [];
    if (actEl) {
      if (!events.length) {
        actEl.innerHTML = `<div style="color:var(--admin-text-muted);font-size:0.84rem;">No recent campaign activity recorded.</div>`;
      } else {
        actEl.innerHTML = events.map((ev) => `
          <div class="campaign-activity-item">
            <span><strong>${esc(String(ev.event_type || '').replace(/_/g, ' '))}</strong>${ev.actor_name ? ` — ${esc(ev.actor_name)}` : ''}</span>
            <span style="color:var(--admin-text-muted);">${esc(formatDate(ev.occurred_at))}</span>
          </div>`).join('');
      }
    }

    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons({ root: document.getElementById('tab-campaigns') });
    }
  }

  async function loadTemplates() {
    const res = await apiGet({ action: 'templates' });
    if (res.ok && Array.isArray(res.data.templates)) {
      state.templates = res.data.templates;
    }
  }

  async function refreshEstimate() {
    const box = document.getElementById('cmpEstimateBox');
    const res = await apiPost({
      action: 'estimate',
      audience_mode: state.draft.audience_mode,
      audience_filters: state.draft.audience_filters,
      selected_member_ids: state.draft.selected_member_ids,
      category: state.draft.category
    });
    if (res.ok) {
      state.estimate = res.data;
      if (box) renderEstimateInto(box);
    } else if (box) {
      const errMsg = res.status === 401
        ? 'Session expired — please Sign Out and Sign In again to calculate eligible recipients.'
        : (res.data.error || 'Unable to calculate eligible recipients.');
      box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;font-size:0.84rem;color:var(--status-danger);"><span>${esc(errMsg)}</span><button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnRetryCmpEstimate">Retry</button></div>`;
      const retryBtn = document.getElementById('btnRetryCmpEstimate');
      if (retryBtn) retryBtn.addEventListener('click', () => refreshEstimate());
    }
  }

  function renderEstimateInto(container) {
    const e = state.estimate;
    if (!e) {
      container.innerHTML = `<div style="font-size:0.84rem;color:var(--admin-text-muted);">Calculating eligible recipients...</div>`;
      return;
    }
    const b = e.excludedBreakdown || {};
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:0.76rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--admin-text-muted);font-weight:700;">Live Eligible Recipient Estimate</div>
          <div style="font-size:1.6rem;font-weight:800;color:var(--admin-primary);">${esc(e.eligibleCount)} <span style="font-size:0.85rem;font-weight:500;color:var(--admin-text-muted);">of ${esc(e.candidateCount)} matched</span></div>
        </div>
        <div style="font-size:0.8rem;color:var(--admin-text-muted);display:flex;gap:12px;flex-wrap:wrap;">
          <span>Invalid: <strong>${esc(b.invalidEmail || 0)}</strong></span>
          <span>Duplicates: <strong>${esc(b.duplicateEmail || 0)}</strong></span>
          <span>Suppressed: <strong>${esc(b.suppressed || 0)}</strong></span>
          <span>Unsubscribed: <strong>${esc(b.unsubscribed || 0)}</strong></span>
        </div>
      </div>
      ${(e.sampleMasked && e.sampleMasked.length) ? `<div style="margin-top:10px;font-size:0.78rem;color:var(--admin-text-muted);">Sample (masked for privacy): ${e.sampleMasked.slice(0, 5).map((s) => `${esc(s.name)} (${esc(s.maskedEmail)})`).join(' • ')}</div>` : ''}`;
  }

  async function refreshPreview() {
    const res = await apiPost({
      action: 'preview',
      subject: state.draft.subject || 'Official Communication Preview',
      preview_text: state.draft.preview_text,
      category: state.draft.category,
      layout: state.draft.layout,
      include_logo: state.draft.include_logo,
      content_blocks: state.draft.content_blocks
    });
    if (res.ok) {
      state.previewHtml = res.data.html || '';
      state.previewValidation = res.data.validation || null;
      document.querySelectorAll('.campaign-preview-iframe').forEach((iframe) => {
        iframe.srcdoc = state.previewHtml;
      });
      const valEl = document.getElementById('cmpContentValidationMsg');
      if (valEl && state.previewValidation) {
        if (state.previewValidation.valid) {
          valEl.style.color = 'var(--status-success)';
          valEl.textContent = `Live text verified (${state.previewValidation.liveTextLength} characters). Responsive HTML + plain-text fallback ready.`;
        } else {
          valEl.style.color = 'var(--status-danger)';
          valEl.textContent = state.previewValidation.errors.join(' ');
        }
      }
    }
  }

  async function persistDraft(silent = false) {
    const payload = { ...state.draft };
    const res = state.draft.id
      ? await apiPost({ action: 'update', id: state.draft.id, campaign: payload })
      : await apiPost({ action: 'create', campaign: payload });

    if (!res.ok) {
      if (!silent) notify(res.data.error || 'Please resolve validation errors before saving.', 'error');
      return null;
    }

    state.draft.id = res.data.campaign.id;
    state.estimate = res.data.estimate || state.estimate;
    if (!silent) notify('Campaign draft saved.');
    return res.data.campaign;
  }

  function renderWizard() {
    const host = document.getElementById('campaignViewWizard');
    if (!host) return;

    const d = state.draft;
    const stepTitles = ['Campaign Info', 'Select Recipients', 'Compose Email', 'Preview & Test', 'Schedule / Send'];
    const stepperHtml = `<div class="campaign-stepper">${stepTitles.map((t, idx) => {
      const n = idx + 1;
      const cls = n === state.wizardStep ? 'active' : (n < state.wizardStep ? 'completed' : '');
      return `<button type="button" class="campaign-step ${cls}" data-cmp-step="${n}"><span class="campaign-step-num">${n}</span><span>${esc(t)}</span></button>`;
    }).join('')}</div>`;

    let bodyHtml = '';

    if (state.wizardStep === 1) {
      bodyHtml = `
        <div class="admin-form-grid-2">
          <div class="admin-form-group">
            <label class="admin-label">Campaign Name *</label>
            <input type="text" class="admin-input" id="cmpName" value="${esc(d.name)}" placeholder="e.g. 2026 Christmas Greetings">
          </div>
          <div class="admin-form-group">
            <label class="admin-label">Campaign Category *</label>
            <select class="admin-select" id="cmpCategory">
              ${Object.entries(CATEGORY_LABELS).map(([k, lbl]) => `<option value="${esc(k)}" ${d.category === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="admin-form-group">
          <label class="admin-label">Email Subject *</label>
          <input type="text" class="admin-input" id="cmpSubject" value="${esc(d.subject)}" placeholder="e.g. Season's Greetings from the Nigeria Civil Service Youths' Forum">
        </div>
        <div class="admin-form-group">
          <label class="admin-label">Preview Text</label>
          <input type="text" class="admin-input" id="cmpPreviewText" value="${esc(d.preview_text)}" placeholder="Short inbox snippet shown beside the subject line">
        </div>
        <div class="admin-form-grid-2">
          <div class="admin-form-group">
            <label class="admin-label">Sender Display Name *</label>
            <input type="text" class="admin-input" id="cmpSenderName" value="${esc(d.sender_name)}">
          </div>
          <div class="admin-form-group">
            <label class="admin-label">Approved Sender Email *</label>
            <select class="admin-select" id="cmpSenderEmail">
              ${state.approvedSenders.map((email) => `<option value="${esc(email)}" ${d.sender_email === email ? 'selected' : ''}>${esc(email)}</option>`).join('')}
            </select>
          </div>
        </div>`;
    } else if (state.wizardStep === 2) {
      const f = d.audience_filters || {};
      bodyHtml = `
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          ${['all_eligible', 'selected', 'filtered'].map((mode) => `
            <label style="display:flex;align-items:center;gap:8px;padding:10px 14px;border:1px solid ${d.audience_mode === mode ? 'var(--admin-primary)' : 'var(--admin-border)'};border-radius:8px;background:${d.audience_mode === mode ? 'var(--admin-primary-subtle)' : '#fff'};cursor:pointer;font-size:0.86rem;font-weight:600;">
              <input type="radio" name="cmpAudienceMode" value="${mode}" ${d.audience_mode === mode ? 'checked' : ''}>
              <span>${esc(AUDIENCE_LABELS[mode])}</span>
            </label>`).join('')}
        </div>
        ${d.audience_mode === 'filtered' ? `
          <div class="admin-form-grid-2">
            <div class="admin-form-group">
              <label class="admin-label">State Chapter</label>
              <select class="admin-select" id="cmpFilterState">
                <option value="">All State Chapters</option>
                ${(state.filterOptions.states || []).map((s) => `<option value="${esc(s)}" ${f.state_chapter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="admin-form-group">
              <label class="admin-label">MDA</label>
              <select class="admin-select" id="cmpFilterMda">
                <option value="">All MDAs</option>
                ${(state.filterOptions.mdas || []).map((m) => `<option value="${esc(m)}" ${f.mda === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
              </select>
            </div>
            <div class="admin-form-group">
              <label class="admin-label">Membership Category</label>
              <select class="admin-select" id="cmpFilterCat">
                <option value="">All Categories</option>
                <option value="full" ${f.category === 'full' ? 'selected' : ''}>Full Member (18–35)</option>
                <option value="associate" ${f.category === 'associate' ? 'selected' : ''}>Associate Member (35+)</option>
              </select>
            </div>
            <div class="admin-form-group">
              <label class="admin-label">Membership Status</label>
              <select class="admin-select" id="cmpFilterMemberStatus">
                <option value="verified" ${(!f.status || f.status === 'verified') ? 'selected' : ''}>Verified Only (Recommended)</option>
                <option value="pending" ${f.status === 'pending' ? 'selected' : ''}>Pending</option>
              </select>
            </div>
          </div>` : ''}
        ${d.audience_mode === 'selected' ? `
          <div class="admin-form-group">
            <label class="admin-label">Search &amp; Select Verified Members (Emails masked for privacy)</label>
            <div style="display:flex;gap:8px;">
              <input type="search" class="admin-input" id="cmpMemberSearchInput" placeholder="Search by Member ID, name, state, or MDA...">
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnCmpMemberSearch">Search</button>
            </div>
            <div class="campaign-member-list" id="cmpMemberPickerList">
              ${state.pickerMembers.length ? state.pickerMembers.map((m) => {
                const checked = (d.selected_member_ids || []).includes(m.id) || (d.selected_member_ids || []).includes(m.memberId);
                return `<label class="campaign-member-row"><input type="checkbox" data-cmp-member-id="${esc(m.id)}" ${checked ? 'checked' : ''}><span><strong>${esc(m.name)}</strong> (${esc(m.memberId || 'N/A')}) — ${esc(m.stateChapter)} • ${esc(m.mda)} • <span style="color:var(--admin-text-muted);">${esc(m.maskedEmail)}</span></span></label>`;
              }).join('') : `<div style="padding:12px;color:var(--admin-text-muted);font-size:0.82rem;">Click Search to load member records.</div>`}
            </div>
          </div>` : ''}
        <div id="cmpEstimateBox" class="campaign-estimate-card"></div>`;
    } else if (state.wizardStep === 3) {
      const isDirect = state.composerMode === 'direct';
      let editorPaneHtml = '';
      let templateSectionHtml = '';

      if (isDirect) {
        const direct = extractDirectFields(d.content_blocks);
        editorPaneHtml = `
          <div>
            <div class="admin-form-group" style="margin-bottom:12px;">
              <label class="admin-label" for="cmpDirectHeading">Heading <span style="font-weight:400;color:var(--admin-text-muted);">(Optional)</span></label>
              <input type="text" class="admin-input" id="cmpDirectHeading" value="${esc(direct.heading)}" placeholder="e.g. Happy New Year to Our Members">
            </div>
            <div class="admin-form-group" style="margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <label class="admin-label" for="cmpDirectMessage" style="margin:0;">Your Message *</label>
                <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnInsertFirstName" style="padding:3px 9px;font-size:0.75rem;">+ Insert First Name</button>
              </div>
              <textarea class="admin-textarea" id="cmpDirectMessage" rows="11" placeholder="Dear {{first_name}},&#10;&#10;Write or paste your message to NCSYF members here...&#10;&#10;Best regards,&#10;NCSYF Secretariat">${esc(direct.message)}</textarea>
              <div style="font-size:0.76rem;color:var(--admin-text-muted);margin-top:6px;">Press Enter twice to start a new paragraph. <code>{{first_name}}</code> is automatically replaced with each member's first name when sent via Zoho Campaigns.</div>
            </div>
            <div id="cmpContentValidationMsg" style="font-size:0.8rem;margin-top:8px;"></div>
            <div style="margin-top:14px;">
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnToggleComposerMode" style="font-size:0.76rem;">Need templates, buttons, or images? Switch to Advanced Editor</button>
            </div>
          </div>`;
      } else {
        const blocksHtml = (d.content_blocks || []).map((b, idx) => `
          <div class="campaign-block-item">
            <div class="campaign-block-header">
              <span>${esc(b.type)} Block #${idx + 1}</span>
              <div style="display:flex;gap:6px;">
                ${idx > 0 ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-blk-move="-1" data-blk-idx="${idx}" style="padding:2px 7px;">↑</button>` : ''}
                ${idx < d.content_blocks.length - 1 ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-blk-move="1" data-blk-idx="${idx}" style="padding:2px 7px;">↓</button>` : ''}
                <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-blk-del="${idx}" style="padding:2px 7px;color:var(--status-danger);">✕</button>
              </div>
            </div>
            ${b.type === 'heading' ? `<input type="text" class="admin-input" data-blk-field="text" data-blk-idx="${idx}" value="${esc(b.text || '')}" placeholder="Section heading...">` : ''}
            ${b.type === 'paragraph' ? `<textarea class="admin-textarea" rows="3" data-blk-field="text" data-blk-idx="${idx}" placeholder="Write paragraph text (supports {{first_name}})...">${esc(b.text || '')}</textarea>` : ''}
            ${b.type === 'callout' ? `<input type="text" class="admin-input" style="margin-bottom:6px;" data-blk-field="title" data-blk-idx="${idx}" value="${esc(b.title || '')}" placeholder="Callout title"><textarea class="admin-textarea" rows="2" data-blk-field="text" data-blk-idx="${idx}" placeholder="Callout body">${esc(b.text || '')}</textarea>` : ''}
            ${b.type === 'image' ? `<input type="url" class="admin-input" style="margin-bottom:6px;" data-blk-field="url" data-blk-idx="${idx}" value="${esc(b.url || '')}" placeholder="https://www.ncsyf.com.ng/images/..."><input type="text" class="admin-input" style="margin-bottom:6px;" data-blk-field="alt" data-blk-idx="${idx}" value="${esc(b.alt || '')}" placeholder="Accessible alt text"><input type="text" class="admin-input" data-blk-field="caption" data-blk-idx="${idx}" value="${esc(b.caption || '')}" placeholder="Optional caption">` : ''}
            ${b.type === 'button' ? `<div class="admin-form-grid-2"><input type="text" class="admin-input" data-blk-field="label" data-blk-idx="${idx}" value="${esc(b.label || '')}" placeholder="Button text"><input type="url" class="admin-input" data-blk-field="url" data-blk-idx="${idx}" value="${esc(b.url || '')}" placeholder="https://www.ncsyf.com.ng/..."></div><select class="admin-select" style="margin-top:6px;" data-blk-field="variant" data-blk-idx="${idx}"><option value="primary" ${b.variant !== 'gold' ? 'selected' : ''}>NCSYF Green Button</option><option value="gold" ${b.variant === 'gold' ? 'selected' : ''}>NCSYF Gold Button</option></select>` : ''}
          </div>`).join('');

        templateSectionHtml = `
          <div style="margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div class="admin-label" style="margin:0;">Start from a Reusable Branded Template</div>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnToggleComposerMode" style="font-size:0.76rem;">← Switch to Simple Direct Message</button>
            </div>
            <div class="campaign-template-grid">
              ${state.templates.map((t) => `<button type="button" class="campaign-template-card ${d.template_id === t.id ? 'selected' : ''}" data-tpl-slug="${esc(t.slug)}"><div style="font-size:0.84rem;font-weight:700;color:var(--admin-primary);">${esc(t.name)}</div><div style="font-size:0.74rem;color:var(--admin-text-muted);margin-top:4px;">${esc(CATEGORY_LABELS[t.category] || t.category)}</div></button>`).join('')}
            </div>
          </div>`;

        editorPaneHtml = `
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="heading">+ Heading</button>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="paragraph">+ Paragraph</button>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="callout">+ Callout</button>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="image">+ Image</button>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="button">+ Button</button>
              <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-add-blk="divider">+ Divider</button>
            </div>
            ${blocksHtml}
            <div id="cmpContentValidationMsg" style="font-size:0.8rem;margin-top:6px;"></div>
          </div>`;
      }

      bodyHtml = `
        ${templateSectionHtml}
        <div class="admin-form-grid-2" style="margin-bottom:14px;">
          <div class="admin-form-group" style="margin-bottom:0;">
            <label class="admin-label">Email Layout</label>
            <select class="admin-select" id="cmpLayout">
              <option value="official_letter" ${d.layout === 'official_letter' ? 'selected' : ''}>Official Letter</option>
              <option value="featured_banner" ${d.layout === 'featured_banner' ? 'selected' : ''}>Featured Banner</option>
              <option value="event_card" ${d.layout === 'event_card' ? 'selected' : ''}>Event Card</option>
              <option value="minimal_brief" ${d.layout === 'minimal_brief' ? 'selected' : ''}>Minimal Brief</option>
            </select>
          </div>
          <div class="admin-form-group" style="display:flex;align-items:flex-end;margin-bottom:0;">
            <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer;">
              <input type="checkbox" id="cmpIncludeLogo" ${d.include_logo ? 'checked' : ''}> Include official NCSYF logo header
            </label>
          </div>
        </div>
        <div class="campaign-editor-grid">
          ${editorPaneHtml}
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="admin-label" style="margin:0;">Live Preview</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-prev-dev="desktop">Desktop</button>
                <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-prev-dev="mobile">Mobile</button>
              </div>
            </div>
            <div class="campaign-preview-frame-wrap">
              <iframe class="campaign-preview-iframe ${state.previewDevice === 'mobile' ? 'mobile' : ''}" sandbox="allow-same-origin" title="Campaign Email Preview"></iframe>
            </div>
          </div>
        </div>`;
    } else if (state.wizardStep === 4) {
      bodyHtml = `
        <div class="campaign-estimate-card" style="margin-top:0;margin-bottom:16px;">
          <div style="font-size:0.85rem;"><strong>Subject:</strong> ${esc(d.subject || '—')}</div>
          <div style="font-size:0.83rem;color:var(--admin-text-muted);margin-top:4px;"><strong>Preview Text:</strong> ${esc(d.preview_text || '—')}</div>
          <div style="font-size:0.83rem;color:var(--admin-text-muted);margin-top:4px;"><strong>Sender:</strong> ${esc(d.sender_name)} &lt;${esc(d.sender_email)}&gt; &nbsp;|&nbsp; <strong>Estimated Recipients:</strong> ${esc(state.estimate ? state.estimate.eligibleCount : 0)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-prev-dev="desktop">Desktop View</button>
            <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" data-prev-dev="mobile">Mobile View (375px)</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="email" id="cmpTestEmailInput" class="admin-input" style="min-width:240px;" value="${esc(state.lastTestEmail || 'admin@ncsyf.com.ng')}" placeholder="Authorized admin test email">
            <button type="button" class="btn-admin btn-primary-green btn-admin-sm" id="btnSendCampaignTest">Send Test Email</button>
          </div>
        </div>
        <div id="cmpTestStatusMsg" style="display:none;padding:10px 14px;border-radius:8px;font-size:0.83rem;margin-bottom:10px;line-height:1.5;"></div>
        <div class="campaign-preview-frame-wrap">
          <iframe class="campaign-preview-iframe ${state.previewDevice === 'mobile' ? 'mobile' : ''}" sandbox="allow-same-origin" title="Campaign Final Preview"></iframe>
        </div>
        <p style="font-size:0.78rem;color:var(--admin-text-muted);margin-top:8px;">Test emails are sent exclusively to authorized test recipients and are never counted as actual campaign recipients.</p>`;
    } else if (state.wizardStep === 5) {
      const estCount = state.estimate ? state.estimate.eligibleCount : 0;
      const canSend = can('send') && (d.audience_mode !== 'all_eligible' || can('send_all'));
      bodyHtml = `
        <div class="campaign-estimate-card" style="margin-top:0;margin-bottom:18px;">
          <div style="font-size:0.9rem;font-weight:700;color:var(--admin-primary);">Ready to Save, Schedule, or Dispatch</div>
          <div style="font-size:0.84rem;margin-top:6px;"><strong>Campaign:</strong> ${esc(d.name || 'Untitled')} &nbsp;|&nbsp; <strong>Subject:</strong> ${esc(d.subject || '—')}</div>
          <div style="font-size:0.84rem;margin-top:4px;"><strong>Sender:</strong> ${esc(d.sender_name)} &lt;${esc(d.sender_email)}&gt; &nbsp;|&nbsp; <strong>Eligible Recipients:</strong> ${esc(estCount)}</div>
        </div>
        <div class="admin-form-grid-2">
          <div style="border:1px solid var(--admin-border);border-radius:10px;padding:16px;background:var(--admin-bg);">
            <h4 style="margin-bottom:8px;">Schedule Campaign</h4>
            <div class="admin-form-group">
              <label class="admin-label">Date &amp; Time</label>
              <input type="datetime-local" id="cmpScheduleInput" class="admin-input" value="${esc(d.scheduled_at || '')}">
            </div>
            <div class="admin-form-group">
              <label class="admin-label">Timezone</label>
              <select id="cmpScheduleTz" class="admin-select">
                <option value="Africa/Lagos" ${d.scheduled_timezone === 'Africa/Lagos' ? 'selected' : ''}>Africa/Lagos (WAT, UTC+1)</option>
                <option value="UTC" ${d.scheduled_timezone === 'UTC' ? 'selected' : ''}>UTC</option>
              </select>
            </div>
            <button type="button" class="btn-admin btn-admin-outline" id="btnScheduleCampaign" ${can('schedule') ? '' : 'disabled'}>Schedule Dispatch</button>
          </div>
          <div style="border:1px solid var(--admin-border);border-radius:10px;padding:16px;background:var(--admin-bg);">
            <h4 style="margin-bottom:8px;">Immediate Dispatch</h4>
            <p style="font-size:0.82rem;color:var(--admin-text-muted);line-height:1.55;margin-bottom:14px;">Dispatches in controlled batches via the configured Zoho Campaigns bulk provider. Requires explicit confirmation before sending.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn-admin btn-admin-outline" id="btnSaveCampaignDraft">Save as Draft</button>
              <button type="button" class="btn-admin btn-primary-green" id="btnOpenSendConfirmModal" ${canSend ? '' : 'disabled'}>Send Now →</button>
            </div>
            ${!canSend ? `<p style="font-size:0.76rem;color:var(--status-warning);margin-top:8px;">Your role can prepare drafts/schedules; Super Admin or National Secretary approval is required to dispatch to all eligible members.</p>` : ''}
          </div>
        </div>`;
    }

    host.innerHTML = `
      <div class="admin-panel">
        ${stepperHtml}
        ${bodyHtml}
        <div class="campaign-wizard-footer">
          <div>
            ${state.wizardStep > 1 ? `<button type="button" class="btn-admin btn-admin-outline" id="btnCmpPrevStep">← Previous</button>` : `<button type="button" class="btn-admin btn-admin-outline" id="btnCmpBackOverview">Back to Overview</button>`}
          </div>
          <div style="display:flex;gap:10px;">
            ${can('create') || can('edit') ? `<button type="button" class="btn-admin btn-admin-outline" id="btnCmpSaveDraftFooter">Save Draft</button>` : ''}
            ${state.wizardStep < 5 ? `<button type="button" class="btn-admin btn-primary-green" id="btnCmpNextStep">Next Step →</button>` : ''}
          </div>
        </div>
      </div>`;

    bindWizardEvents();
    if (state.wizardStep === 2) {
      const box = document.getElementById('cmpEstimateBox');
      if (box) renderEstimateInto(box);
    }
    if ((state.wizardStep === 3 || state.wizardStep === 4) && state.previewHtml) {
      document.querySelectorAll('.campaign-preview-iframe').forEach((iframe) => { iframe.srcdoc = state.previewHtml; });
    }
  }

  function bindWizardEvents() {
    document.querySelectorAll('[data-cmp-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wizardStep = parseInt(btn.getAttribute('data-cmp-step'), 10) || 1;
        renderWizard();
        if (state.wizardStep === 2) refreshEstimate();
        if (state.wizardStep === 3 || state.wizardStep === 4) refreshPreview();
      });
    });

    const bindVal = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => { state.draft[key] = el.value; });
      el.addEventListener('change', () => { state.draft[key] = el.value; });
    };
    bindVal('cmpName', 'name');
    bindVal('cmpCategory', 'category');
    bindVal('cmpSubject', 'subject');
    bindVal('cmpPreviewText', 'preview_text');
    bindVal('cmpSenderName', 'sender_name');
    bindVal('cmpSenderEmail', 'sender_email');
    bindVal('cmpScheduleInput', 'scheduled_at');
    bindVal('cmpScheduleTz', 'scheduled_timezone');

    const layoutEl = document.getElementById('cmpLayout');
    if (layoutEl) layoutEl.addEventListener('change', () => { state.draft.layout = layoutEl.value; refreshPreview(); });
    const logoEl = document.getElementById('cmpIncludeLogo');
    if (logoEl) logoEl.addEventListener('change', () => { state.draft.include_logo = logoEl.checked; refreshPreview(); });

    document.querySelectorAll('input[name="cmpAudienceMode"]').forEach((r) => {
      r.addEventListener('change', () => {
        state.draft.audience_mode = r.value;
        renderWizard();
        refreshEstimate();
      });
    });

    const bindFilter = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        state.draft.audience_filters[key] = el.value;
        refreshEstimate();
      });
    };
    bindFilter('cmpFilterState', 'state_chapter');
    bindFilter('cmpFilterMda', 'mda');
    bindFilter('cmpFilterCat', 'category');
    bindFilter('cmpFilterMemberStatus', 'status');

    const btnSearch = document.getElementById('btnCmpMemberSearch');
    if (btnSearch) {
      btnSearch.addEventListener('click', async () => {
        const q = (document.getElementById('cmpMemberSearchInput') || {}).value || '';
        const res = await apiGet({ action: 'member_search', q });
        if (res.ok) {
          state.pickerMembers = res.data.members || [];
          renderWizard();
        }
      });
    }

    document.querySelectorAll('[data-cmp-member-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-cmp-member-id');
        const set = new Set(state.draft.selected_member_ids || []);
        if (cb.checked) set.add(id);
        else set.delete(id);
        state.draft.selected_member_ids = Array.from(set);
        refreshEstimate();
      });
    });

    document.querySelectorAll('[data-tpl-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.getAttribute('data-tpl-slug');
        const tpl = state.templates.find((t) => t.slug === slug);
        if (!tpl) return;
        state.draft.template_id = tpl.id;
        state.draft.category = tpl.category;
        state.draft.layout = tpl.layout;
        if (!state.draft.subject) state.draft.subject = tpl.subject_template;
        if (!state.draft.preview_text) state.draft.preview_text = tpl.preview_text_template;
        state.draft.content_blocks = JSON.parse(JSON.stringify(tpl.body_blocks || []));
        renderWizard();
        refreshPreview();
        notify(`Loaded "${tpl.name}" template.`);
      });
    });

    document.querySelectorAll('[data-add-blk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-add-blk');
        const defaults = {
          heading: { type: 'heading', level: 2, text: 'New Section Heading' },
          paragraph: { type: 'paragraph', text: 'Write your paragraph content here.' },
          callout: { type: 'callout', title: 'Important Highlight', text: 'Add key details or dates here.' },
          image: { type: 'image', url: 'https://www.ncsyf.com.ng/images/logo-full.png', alt: 'NCSYF image', caption: '' },
          button: { type: 'button', label: 'Visit Member Portal', url: 'https://www.ncsyf.com.ng/dashboard', variant: 'primary' },
          divider: { type: 'divider' }
        };
        state.draft.content_blocks.push(defaults[type] || defaults.paragraph);
        renderWizard();
        refreshPreview();
      });
    });

    let previewTimer = null;
    const btnToggleMode = document.getElementById('btnToggleComposerMode');
    if (btnToggleMode) {
      btnToggleMode.addEventListener('click', () => {
        if (state.composerMode === 'direct') {
          state.composerMode = 'blocks';
        } else {
          if (!canUseDirectComposer(state.draft.content_blocks)) {
            if (!window.confirm('Switching to Simple Direct Message will keep only the heading and paragraphs (buttons, callouts, images, and dividers will be removed). Continue?')) {
              return;
            }
            const direct = extractDirectFields(state.draft.content_blocks);
            state.draft.content_blocks = buildBlocksFromDirect(direct.heading, direct.message);
          }
          state.composerMode = 'direct';
        }
        renderWizard();
        refreshPreview();
      });
    }

    const directHeadingEl = document.getElementById('cmpDirectHeading');
    const directMessageEl = document.getElementById('cmpDirectMessage');
    if (directHeadingEl || directMessageEl) {
      const syncDirect = () => {
        state.draft.template_id = null;
        state.draft.content_blocks = buildBlocksFromDirect(
          directHeadingEl ? directHeadingEl.value : '',
          directMessageEl ? directMessageEl.value : ''
        );
        clearTimeout(previewTimer);
        previewTimer = setTimeout(refreshPreview, 250);
      };
      if (directHeadingEl) {
        directHeadingEl.addEventListener('input', syncDirect);
        directHeadingEl.addEventListener('change', syncDirect);
      }
      if (directMessageEl) {
        directMessageEl.addEventListener('input', syncDirect);
        directMessageEl.addEventListener('change', syncDirect);
      }
      const btnInsertName = document.getElementById('btnInsertFirstName');
      if (btnInsertName && directMessageEl) {
        btnInsertName.addEventListener('click', () => {
          const token = '{{first_name}}';
          const start = directMessageEl.selectionStart ?? directMessageEl.value.length;
          const end = directMessageEl.selectionEnd ?? directMessageEl.value.length;
          directMessageEl.value = directMessageEl.value.slice(0, start) + token + directMessageEl.value.slice(end);
          directMessageEl.focus();
          directMessageEl.selectionStart = directMessageEl.selectionEnd = start + token.length;
          syncDirect();
        });
      }
    }

    document.querySelectorAll('[data-blk-field]').forEach((inp) => {
      const handler = () => {
        const idx = parseInt(inp.getAttribute('data-blk-idx'), 10);
        const field = inp.getAttribute('data-blk-field');
        if (state.draft.content_blocks[idx]) {
          state.draft.content_blocks[idx][field] = inp.value;
          clearTimeout(previewTimer);
          previewTimer = setTimeout(refreshPreview, 250);
        }
      };
      inp.addEventListener('input', handler);
      inp.addEventListener('change', handler);
    });

    document.querySelectorAll('[data-blk-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-blk-del'), 10);
        state.draft.content_blocks.splice(idx, 1);
        renderWizard();
        refreshPreview();
      });
    });

    document.querySelectorAll('[data-blk-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-blk-idx'), 10);
        const delta = parseInt(btn.getAttribute('data-blk-move'), 10);
        const target = idx + delta;
        if (target >= 0 && target < state.draft.content_blocks.length) {
          const item = state.draft.content_blocks.splice(idx, 1)[0];
          state.draft.content_blocks.splice(target, 0, item);
          renderWizard();
          refreshPreview();
        }
      });
    });

    document.querySelectorAll('[data-prev-dev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.previewDevice = btn.getAttribute('data-prev-dev');
        document.querySelectorAll('.campaign-preview-iframe').forEach((iframe) => {
          iframe.classList.toggle('mobile', state.previewDevice === 'mobile');
        });
      });
    });

    const btnPrev = document.getElementById('btnCmpPrevStep');
    if (btnPrev) btnPrev.addEventListener('click', () => { state.wizardStep = Math.max(1, state.wizardStep - 1); renderWizard(); });
    const btnNext = document.getElementById('btnCmpNextStep');
    if (btnNext) btnNext.addEventListener('click', () => {
      state.wizardStep = Math.min(5, state.wizardStep + 1);
      renderWizard();
      if (state.wizardStep === 2) refreshEstimate();
      if (state.wizardStep === 3 || state.wizardStep === 4) refreshPreview();
    });
    const btnBack = document.getElementById('btnCmpBackOverview');
    if (btnBack) btnBack.addEventListener('click', () => switchView('overview'));
    const btnSaveDraftFooter = document.getElementById('btnCmpSaveDraftFooter');
    if (btnSaveDraftFooter) btnSaveDraftFooter.addEventListener('click', () => persistDraft(false));
    const btnSaveDraft = document.getElementById('btnSaveCampaignDraft');
    if (btnSaveDraft) btnSaveDraft.addEventListener('click', async () => { const c = await persistDraft(false); if (c) switchView('overview'); });

    const btnTest = document.getElementById('btnSendCampaignTest');
    if (btnTest) {
      btnTest.addEventListener('click', async () => {
        const inputEl = document.getElementById('cmpTestEmailInput');
        const statusEl = document.getElementById('cmpTestStatusMsg');
        const showStatus = (msg, isErr) => {
          if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = isErr ? 'var(--status-danger-bg)' : 'var(--status-success-bg)';
            statusEl.style.color = isErr ? 'var(--status-danger)' : 'var(--status-success)';
            statusEl.textContent = msg;
          }
        };

        const email = ((inputEl && inputEl.value) || '').trim();
        if (!email) {
          showStatus('Please enter an authorized email address to receive the test email.', true);
          notify('Please enter an authorized test email address.', 'error');
          return;
        }
        state.lastTestEmail = email;

        const origLabel = btnTest.textContent;
        btnTest.disabled = true;
        btnTest.textContent = 'Sending test...';
        showStatus('Saving draft and sending test email via Zoho Campaigns...', false);

        try {
          const saved = await persistDraft(false);
          if (!saved) {
            showStatus('Could not save campaign draft before test send. Check that Campaign Name, Subject, and Body text (20+ chars) are filled in.', true);
            return;
          }
          const res = await apiPost({ action: 'test_send', id: saved.id, testRecipient: email });
          if (res.ok) {
            const okMsg = res.data.message || `Test email accepted for ${email}.`;
            showStatus(okMsg, false);
            notify(okMsg);
          } else {
            const errMsg = res.data.error || 'Test email could not be sent.';
            showStatus(errMsg, true);
            notify(errMsg, 'error');
          }
        } catch (err) {
          const netMsg = `Network error while sending test email: ${err && err.message ? err.message : 'Request failed'}`;
          showStatus(netMsg, true);
          notify(netMsg, 'error');
        } finally {
          btnTest.disabled = false;
          btnTest.textContent = origLabel;
        }
      });
    }

    const btnSched = document.getElementById('btnScheduleCampaign');
    if (btnSched) {
      btnSched.addEventListener('click', async () => {
        const saved = await persistDraft(false);
        if (!saved) return;
        const schedVal = (document.getElementById('cmpScheduleInput') || {}).value || '';
        const tz = (document.getElementById('cmpScheduleTz') || {}).value || 'Africa/Lagos';
        if (!schedVal) { notify('Please choose a date and time to schedule.', 'error'); return; }
        const res = await apiPost({ action: 'schedule', id: saved.id, scheduledAt: new Date(schedVal).toISOString(), timezone: tz });
        if (res.ok) {
          notify(res.data.message || 'Campaign scheduled.');
          openAnalytics(saved.id);
        } else {
          notify(res.data.error || 'Unable to schedule campaign.', 'error');
        }
      });
    }

    const btnOpenConfirm = document.getElementById('btnOpenSendConfirmModal');
    if (btnOpenConfirm) {
      btnOpenConfirm.addEventListener('click', async () => {
        const saved = await persistDraft(false);
        if (!saved) return;
        state.pendingConfirmCampaign = saved;
        const body = document.getElementById('campaignConfirmSendBody');
        const estCount = state.estimate ? state.estimate.eligibleCount : saved.total_recipients;
        if (body) {
          body.innerHTML = `
            <p style="font-size:0.86rem;line-height:1.55;margin-bottom:12px;">Review carefully before dispatching this bulk campaign:</p>
            <div style="background:var(--admin-bg);padding:14px;border-radius:8px;font-size:0.85rem;display:grid;gap:6px;margin-bottom:14px;">
              <div><strong>Campaign:</strong> ${esc(saved.name)}</div>
              <div><strong>Subject:</strong> ${esc(saved.subject)}</div>
              <div><strong>Sender:</strong> ${esc(saved.sender_name)} &lt;${esc(saved.sender_email)}&gt;</div>
              <div><strong>Audience:</strong> ${esc(AUDIENCE_LABELS[saved.audience_mode] || saved.audience_mode)}</div>
              <div><strong>Estimated Recipients:</strong> ${esc(estCount)}</div>
            </div>
            <label style="display:flex;align-items:flex-start;gap:8px;font-size:0.83rem;cursor:pointer;">
              <input type="checkbox" id="cmpConfirmCheckbox" style="margin-top:3px;">
              <span>I confirm this communication is approved by the Secretariat for dispatch to ${esc(estCount)} eligible members.</span>
            </label>`;
        }
        if (typeof global.openModal === 'function') global.openModal('campaignConfirmSendModal');
      });
    }
  }

  async function openAnalytics(campaignId) {
    const res = await apiGet({ action: 'detail', id: campaignId });
    if (!res.ok) {
      notify(res.data.error || 'Failed to load campaign analytics.', 'error');
      return;
    }
    state.analyticsData = res.data;
    const tabBtn = document.getElementById('btnCampaignTabAnalytics');
    if (tabBtn) tabBtn.style.display = 'inline-flex';
    switchView('analytics');
    renderAnalytics();
  }

  function renderAnalytics() {
    const host = document.getElementById('campaignViewAnalytics');
    const data = state.analyticsData;
    if (!host || !data) return;

    const c = data.campaign;
    const m = data.metrics || {};
    const recipients = data.recipients || [];
    const events = data.events || [];

    host.innerHTML = `
      <div class="admin-panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2 style="font-size:1.25rem;margin:0;">${esc(c.name)}</h2>
              <span class="campaign-status-pill ${esc(c.status)}">${esc(String(c.status || '').replace(/_/g, ' '))}</span>
            </div>
            <div style="font-size:0.85rem;color:var(--admin-text-muted);margin-top:4px;">Subject: ${esc(c.subject)} • Sender: ${esc(c.sender_name)} &lt;${esc(c.sender_email)}&gt;</div>
            ${c.provider_status_message ? `<div style="font-size:0.8rem;color:var(--status-warning);margin-top:4px;">${esc(c.provider_status_message)}</div>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnCmpSyncReport">Sync Report</button>
            ${can('pause') && ['sending', 'queued', 'scheduled'].includes(c.status) ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" id="btnCmpPause">Pause</button>` : ''}
            ${can('cancel') && !['sent', 'cancelled'].includes(c.status) ? `<button type="button" class="btn-admin btn-admin-outline btn-admin-sm" style="color:var(--status-danger);" id="btnCmpCancel">Cancel</button>` : ''}
          </div>
        </div>

        <div class="stats-grid campaign-kpi-grid" style="margin-bottom:18px;">
          <div class="stat-card"><div class="stat-header"><span class="stat-label">Recipients</span></div><div class="stat-value">${esc(m.totalRecipients)}</div><div class="stat-subtext">Excluded: ${esc(m.excludedCount)}</div></div>
          <div class="stat-card"><div class="stat-header"><span class="stat-label">Accepted</span></div><div class="stat-value">${esc(m.acceptedCount)}</div><div class="stat-subtext">Accepted by provider</div></div>
          <div class="stat-card"><div class="stat-header"><span class="stat-label">Delivered</span></div><div class="stat-value">${esc(m.deliveredCount)}</div><div class="stat-subtext">${m.deliveryConfirmed ? 'Webhook/report confirmed' : 'Awaiting confirmation'}</div></div>
          <div class="stat-card"><div class="stat-header"><span class="stat-label">Bounced / Failed</span></div><div class="stat-value">${esc((m.bouncedCount || 0) + (m.failedCount || 0))}</div><div class="stat-subtext">${esc(m.bouncedCount)} bounced • ${esc(m.failedCount)} failed</div></div>
          <div class="stat-card accent"><div class="stat-header"><span class="stat-label">Open / Click</span></div><div class="stat-value">${esc(m.openRate)}%</div><div class="stat-subtext">Click: ${esc(m.clickRate)}% • Unsub: ${esc(m.unsubscribedCount)}</div></div>
        </div>

        <div style="font-size:0.8rem;color:var(--admin-text-muted);margin-bottom:16px;">
          <strong>Audit Trail:</strong> Created by ${esc(c.created_by_name || '—')} (${esc(formatDate(c.created_at))})
          ${c.approved_by_name ? ` • Approved by ${esc(c.approved_by_name)} (${esc(formatDate(c.approved_at))})` : ''}
          ${c.sent_by_name ? ` • Dispatched by ${esc(c.sent_by_name)}` : ''}
          ${c.cancelled_by_name ? ` • Cancelled by ${esc(c.cancelled_by_name)} (${esc(formatDate(c.cancelled_at))})` : ''}
        </div>

        <h3 style="font-size:0.95rem;margin-bottom:10px;">Recipient Delivery Status (Emails Masked)</h3>
        <div class="table-responsive" style="margin-bottom:20px;">
          <table class="admin-table">
            <thead><tr><th>Member</th><th>Chapter</th><th>MDA</th><th>Email</th><th>Batch</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              ${recipients.length ? recipients.map((r) => `<tr><td>${esc(r.memberName || r.memberId || '—')}</td><td>${esc(r.stateChapter || '—')}</td><td>${esc(r.mda || '—')}</td><td>${esc(r.maskedEmail)}</td><td>${esc(r.batchNumber)}</td><td><span class="campaign-status-pill ${esc(r.status)}">${esc(r.status)}</span></td><td>${esc(formatDate(r.deliveredAt || r.acceptedAt || r.bouncedAt))}</td></tr>`).join('') : `<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--admin-text-muted);">No recipients dispatched yet.</td></tr>`}
            </tbody>
          </table>
        </div>

        <h3 style="font-size:0.95rem;margin-bottom:10px;">Event Timeline</h3>
        <div class="campaign-activity-list">
          ${events.length ? events.map((ev) => `<div class="campaign-activity-item"><span><strong>${esc(String(ev.event_type || '').replace(/_/g, ' '))}</strong>${ev.actor_name ? ` — ${esc(ev.actor_name)}` : ''}</span><span style="color:var(--admin-text-muted);">${esc(formatDate(ev.occurred_at))}</span></div>`).join('') : `<div style="font-size:0.84rem;color:var(--admin-text-muted);">No events logged yet.</div>`}
        </div>
      </div>`;

    const bind = (id, action) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', async () => {
        const res = await apiPost({ action, id: c.id });
        if (res.ok) { notify(res.data.message || `${action} complete.`); openAnalytics(c.id); }
        else notify(res.data.error || `Unable to perform ${action}.`, 'error');
      });
    };
    bind('btnCmpSyncReport', 'sync_report');
    bind('btnCmpPause', 'pause');
    bind('btnCmpCancel', 'cancel');
  }

  async function loadPreferences() {
    const host = document.getElementById('campaignViewPreferences');
    if (!host) return;
    host.innerHTML = `<div class="admin-panel"><div style="color:var(--admin-text-muted);font-size:0.86rem;">Loading preferences &amp; suppression list...</div></div>`;
    const res = await apiGet({ action: 'preferences' });
    if (!res.ok) {
      host.innerHTML = `<div class="admin-panel" style="color:var(--status-danger);">${esc(res.data.error || 'Failed to load preferences.')}</div>`;
      return;
    }
    const counts = res.data.counts || {};
    const rows = res.data.preferences || [];
    host.innerHTML = `
      <div class="admin-panel">
        <h3 style="margin-bottom:6px;">Communication Preferences &amp; Suppression List</h3>
        <p style="font-size:0.83rem;color:var(--admin-text-muted);margin-bottom:14px;">Total records: <strong>${esc(counts.totalRecords || 0)}</strong> • Suppressed (bounces/complaints): <strong>${esc(counts.suppressed || 0)}</strong> • Unsubscribed from optional campaigns: <strong>${esc(counts.unsubscribed || 0)}</strong></p>
        <div class="table-responsive">
          <table class="admin-table">
            <thead><tr><th>Email (Masked)</th><th>Seasonal</th><th>Announcements</th><th>Events</th><th>General</th><th>Suppressed</th><th>Source</th><th>Updated</th></tr></thead>
            <tbody>
              ${rows.length ? rows.map((p) => `<tr><td>${esc(p.maskedEmail)}</td><td>${p.allowSeasonalGreetings ? 'Yes' : 'No'}</td><td>${p.allowOrganisationalAnnouncements ? 'Yes' : 'No'}</td><td>${p.allowEventInvitations ? 'Yes' : 'No'}</td><td>${p.allowGeneralCommunications ? 'Yes' : 'No'}</td><td>${p.isSuppressed ? `<span class="campaign-status-pill suppressed">${esc(p.suppressionReason || 'Yes')}</span>` : 'No'}</td><td>${esc(p.source)}</td><td>${esc(formatDate(p.updatedAt))}</td></tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--admin-text-muted);">No unsubscribes or suppressions recorded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function bindStaticEvents() {
    document.querySelectorAll('.campaign-subnav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-campaign-view')));
    });

    const btnNew = document.getElementById('btnNewCampaignCta');
    if (btnNew) {
      btnNew.addEventListener('click', () => {
        state.draft = emptyDraft();
        state.composerMode = 'direct';
        state.wizardStep = 1;
        switchView('wizard');
      });
    }

    ['cmpFilterSearch', 'cmpFilterStatus', 'cmpFilterCategory'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(id === 'cmpFilterSearch' ? 'input' : 'change', () => loadDashboard());
    });

    const tbody = document.getElementById('cmpHistoryBody');
    if (tbody) {
      tbody.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-cmp-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-cmp-action');
        const id = btn.getAttribute('data-cmp-id');
        if (action === 'view') openAnalytics(id);
        if (action === 'edit') {
          const res = await apiGet({ action: 'detail', id });
          if (res.ok && res.data.campaign) {
            state.draft = { ...emptyDraft(), ...res.data.campaign };
            state.composerMode = canUseDirectComposer(state.draft.content_blocks) ? 'direct' : 'blocks';
            state.wizardStep = 1;
            switchView('wizard');
          }
        }
        if (action === 'duplicate') {
          const res = await apiPost({ action: 'duplicate', id });
          if (res.ok) { notify('Campaign duplicated as draft.'); loadDashboard(); }
          else notify(res.data.error || 'Could not duplicate campaign.', 'error');
        }
      });
    }

    const btnConfirm = document.getElementById('btnConfirmFinalCampaignSend');
    if (btnConfirm) {
      btnConfirm.addEventListener('click', async () => {
        const cb = document.getElementById('cmpConfirmCheckbox');
        if (!cb || !cb.checked) {
          notify('Please tick the confirmation checkbox before dispatching.', 'error');
          return;
        }
        const c = state.pendingConfirmCampaign;
        if (!c) return;
        if (typeof global.closeModal === 'function') global.closeModal('campaignConfirmSendModal');
        const res = await apiPost({
          action: 'send_now',
          id: c.id,
          confirmDispatch: true,
          confirmSendAll: c.audience_mode === 'all_eligible'
        });
        if (res.ok) {
          notify(res.data.message || 'Campaign dispatch initiated.');
          openAnalytics(c.id);
        } else {
          notify(res.data.error || 'Campaign dispatch blocked.', 'error');
        }
      });
    }
  }

  global.NCSYF_CAMPAIGNS = {
    async onTabActivated() {
      if (!state.initialized) {
        bindStaticEvents();
        state.initialized = true;
      }
      await Promise.all([loadDashboard(), loadTemplates()]);
    },
    switchView,
    refreshDashboard: loadDashboard
  };
})(window);
