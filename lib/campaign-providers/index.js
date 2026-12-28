/**
 * ==============================================================================
 * NCSYF BULK CAMPAIGN PROVIDER FACTORY
 * ==============================================================================
 * Strictly enforces separation from ZeptoMail transactional email delivery.
 */

const ZohoCampaignsProvider = require('./zoho-campaigns');
const SandboxCampaignProvider = require('./sandbox-provider');

let activeProviderOverride = null;
let cachedZohoInstance = null;
let cachedSandboxInstance = null;

const FORBIDDEN_BULK_PROVIDERS = new Set(['zeptomail', 'zoho_zeptomail', 'smtp', 'nodemailer']);

function getCampaignProvider(requestedName = null) {
  if (activeProviderOverride) {
    return activeProviderOverride;
  }

  const name = String(requestedName || process.env.CAMPAIGN_EMAIL_PROVIDER || 'zoho_campaigns')
    .trim()
    .toLowerCase();

  if (FORBIDDEN_BULK_PROVIDERS.has(name)) {
    throw new Error(
      `Bulk campaign provider "${name}" is prohibited. ZeptoMail SMTP is strictly reserved for transactional emails; configure Zoho Campaigns instead.`
    );
  }

  if (name === 'sandbox') {
    if (!cachedSandboxInstance) {
      cachedSandboxInstance = new SandboxCampaignProvider();
    }
    return cachedSandboxInstance;
  }

  if (!cachedZohoInstance) {
    cachedZohoInstance = new ZohoCampaignsProvider();
  }
  return cachedZohoInstance;
}

function setCampaignProviderForTesting(providerInstance) {
  activeProviderOverride = providerInstance;
}

function resetCampaignProviders() {
  activeProviderOverride = null;
  cachedZohoInstance = null;
  if (cachedSandboxInstance) cachedSandboxInstance.reset();
  cachedSandboxInstance = null;
}

module.exports = {
  getCampaignProvider,
  setCampaignProviderForTesting,
  resetCampaignProviders,
  ZohoCampaignsProvider,
  SandboxCampaignProvider
};
