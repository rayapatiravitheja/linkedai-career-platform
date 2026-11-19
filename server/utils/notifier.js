// ================================================================
//  server/utils/notifier.js
//  Instant Push Notifications via Discord Webhooks & Telegram Bot
// ================================================================

const { logger } = require('./logger');

class NotifierService {
  constructor() {
    this.discordWebhookUrl = (process.env.DISCORD_WEBHOOK_URL || '').trim();
    this.telegramBotToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    this.telegramChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  }

  isConfigured() {
    return Boolean(this.discordWebhookUrl || (this.telegramBotToken && this.telegramChatId));
  }

  /**
   * Sends a structured embed message to Discord Webhook
   */
  async sendDiscord({ title, description, color = 0x3b82f6, fields = [], url = null }) {
    if (!this.discordWebhookUrl) return false;

    try {
      const payload = {
        username: 'LinkedAI Agent',
        avatar_url: 'https://static.licdn.com/aero-v1/sc/h/al2o9zrvru7aqj8e1x2rzsrca',
        embeds: [
          {
            title: title || 'LinkedAI Notification',
            url: url || undefined,
            description: description || '',
            color: color,
            fields: fields.map(f => ({ name: f.name, value: String(f.value || ''), inline: f.inline ?? true })),
            footer: {
              text: `LinkedAI Autonomous Agent • ${new Date().toLocaleTimeString()}`
            },
            timestamp: new Date().toISOString()
          }
        ]
      };

      const res = await fetch(this.discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        logger.warn({ status: res.status, statusText: res.statusText }, 'Discord webhook returned non-200');
        return false;
      }
      return true;
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to dispatch Discord push notification');
      return false;
    }
  }

  /**
   * Sends a Markdown-formatted message to Telegram Chat
   */
  async sendTelegram(text) {
    if (!this.telegramBotToken || !this.telegramChatId) return false;

    try {
      const telegramUrl = `https://api.telegram.org/bot${this.telegramBotToken}/sendMessage`;
      const res = await fetch(telegramUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: this.telegramChatId,
          text: text,
          parse_mode: 'Markdown',
          disable_web_page_preview: false
        })
      });

      if (!res.ok) {
        logger.warn({ status: res.status, statusText: res.statusText }, 'Telegram API returned non-200');
        return false;
      }
      return true;
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to dispatch Telegram push notification');
      return false;
    }
  }

  /**
   * Broadcasts to all configured notification channels
   */
  async notify({ title, description, color = 0x3b82f6, fields = [], url = null }) {
    if (!this.isConfigured()) {
      logger.debug({ title }, 'No notification channels configured (DISCORD_WEBHOOK_URL or TELEGRAM credentials unset)');
      return;
    }

    const promises = [];

    if (this.discordWebhookUrl) {
      promises.push(this.sendDiscord({ title, description, color, fields, url }));
    }

    if (this.telegramBotToken && this.telegramChatId) {
      let telegramMsg = `*${title}*\n${description}\n`;
      if (fields.length > 0) {
        telegramMsg += '\n' + fields.map(f => `• *${f.name}:* ${f.value}`).join('\n');
      }
      if (url) {
        telegramMsg += `\n🔗 [View Details](${url})`;
      }
      promises.push(this.sendTelegram(telegramMsg));
    }

    await Promise.allSettled(promises);
  }

  // -------------------------------------------------------------
  // Pre-configured Application Event Helpers
  // -------------------------------------------------------------

  async notifyJobApplied({ jobTitle, company, location, matchScore, url }) {
    await this.notify({
      title: '🚀 Easy Apply Submitted Successfully!',
      description: `Automated Playwright agent submitted an application on LinkedIn.`,
      color: 0x10b981, // Emerald Green
      url: url || undefined,
      fields: [
        { name: 'Role', value: jobTitle || 'Target Position' },
        { name: 'Company', value: company || 'Company' },
        { name: 'Location', value: location || 'Remote / Local' },
        { name: 'AI Fit Score', value: `${matchScore || 85}%` }
      ]
    });
  }

  async notifyLeadScouted({ name, headline, profileUrl, targetRole }) {
    await this.notify({
      title: '🤝 New Recruiter Prospect Sourced!',
      description: `Discovered a verified recruiter actively hiring on LinkedIn.`,
      color: 0x8b5cf6, // Purple
      url: profileUrl || undefined,
      fields: [
        { name: 'Name', value: name || 'LinkedIn Professional' },
        { name: 'Target Role', value: targetRole || 'Recruiter' },
        { name: 'Headline', value: (headline || '').slice(0, 100) }
      ]
    });
  }

  async notifyPostPublished({ content, mediaAttached }) {
    await this.notify({
      title: '📢 LinkedIn Post Published!',
      description: `Content Studio autonomous agent successfully published to your feed.`,
      color: 0x06b6d4, // Cyan
      fields: [
        { name: 'Copy Preview', value: `"${(content || '').slice(0, 120)}..."`, inline: false },
        { name: 'Visual Asset', value: mediaAttached ? 'Yes (Attached)' : 'Text Only' }
      ]
    });
  }

  async notifyCheckpointAlert({ message, currentUrl }) {
    await this.notify({
      title: '⚠️ Human Intervention Required!',
      description: `LinkedIn presented an interactive checkpoint or challenge.`,
      color: 0xef4444, // Red
      fields: [
        { name: 'Challenge', value: message || 'Verification or CAPTCHA detected' },
        { name: 'URL', value: currentUrl || 'https://www.linkedin.com' }
      ]
    });
  }
}

const notifier = new NotifierService();

module.exports = {
  notifier,
  NotifierService
};
