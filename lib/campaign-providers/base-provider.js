/**
 * ==============================================================================
 * NCSYF BULK CAMPAIGN PROVIDER — BASE INTERFACE
 * ==============================================================================
 * Abstract contract for bulk email campaign providers (separate from ZeptoMail
 * transactional SMTP service).
 */

class BaseCampaignProvider {
  constructor(name = 'base') {
    this.name = name;
  }

  isConfigured() {
    return false;
  }

  getMissingConfig() {
    return [];
  }

  getStatus() {
    const missing = this.getMissingConfig();
    const configured = this.isConfigured();
    return {
      provider: this.name,
      configured,
      awaitingConfiguration: !configured,
      missingEnvVars: missing,
      message: configured
        ? `${this.name} is configured and ready for bulk campaign dispatch.`
        : `Awaiting ${this.name} API configuration (${missing.join(', ')}). Bulk campaigns can be drafted, previewed, and queued, but live delivery is disabled until configured.`
    };
  }

  async sendTestEmail() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'sendTestEmail not implemented.' };
  }

  async dispatchBatch() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'dispatchBatch not implemented.' };
  }

  async createAndSendCampaign() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'createAndSendCampaign not implemented.' };
  }

  async scheduleCampaign() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'scheduleCampaign not implemented.' };
  }

  async pauseCampaign() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_SUPPORTED', message: 'pauseCampaign not supported.' };
  }

  async cancelCampaign() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'cancelCampaign not implemented.' };
  }

  async fetchCampaignReport() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'fetchCampaignReport not implemented.' };
  }

  async syncUnsubscribe() {
    return { ok: false, awaitingConfiguration: true, code: 'NOT_IMPLEMENTED', message: 'syncUnsubscribe not implemented.' };
  }

  verifyWebhookSignature() {
    return { ok: false, error: 'Webhook verification not implemented.' };
  }

  parseWebhookPayload() {
    return [];
  }
}

module.exports = BaseCampaignProvider;
