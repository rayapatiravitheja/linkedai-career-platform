// ================================================================
//  worker/agents/linkedinAuth.js
//  Playwright Browser lifecycle, anti-detection & cookie persistence
// ================================================================

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const cryptoVault = require('../utils/cryptoVault');
const { logger } = require('../utils/logger');

const delay = (min = 1800, max = 3500) =>
  new Promise(r => setTimeout(r, Math.floor(Math.random() * (max - min) + min)));

async function launchBrowserSafe(options = {}) {
  // Priority 1: System-installed Google Chrome (Program Files - whitelisted by Windows WDAC)
  try {
    return await chromium.launch({ ...options, channel: 'chrome' });
  } catch (chromeErr) {
    console.warn('[Browser] System Chrome unavailable:', chromeErr.message);
  }

  // Priority 2: System-installed Microsoft Edge (Program Files - whitelisted by Windows WDAC)
  try {
    return await chromium.launch({ ...options, channel: 'msedge' });
  } catch (edgeErr) {
    console.warn('[Browser] System Edge unavailable:', edgeErr.message);
  }

  // Priority 3: Fallback default chromium
  return await chromium.launch(options);
}

function hasSession() {
  // Check for legacy plaintext session and auto-migrate to AES-256-GCM
  if (fs.existsSync(config.SESSION_FILE) && !fs.existsSync(config.SESSION_ENC_FILE)) {
    cryptoVault.migratePlaintextSession(config.SESSION_FILE, config.SESSION_ENC_FILE);
  }

  if (fs.existsSync(config.SESSION_ENC_FILE)) {
    try {
      const data = cryptoVault.loadEncryptedSession(config.SESSION_ENC_FILE);
      return Array.isArray(data?.cookies) && data.cookies.some(c => c.name === 'li_at');
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to read encrypted session');
      return false;
    }
  }

  if (fs.existsSync(config.SESSION_FILE)) {
    try {
      const raw = fs.readFileSync(config.SESSION_FILE, 'utf-8');
      const data = JSON.parse(raw);
      return Array.isArray(data.cookies) && data.cookies.some(c => c.name === 'li_at');
    } catch (_) {
      return false;
    }
  }
  return false;
}

async function interactiveLogin(timeoutSec = 180) {
  console.log('\n🔐 [Auth] Launching browser for interactive LinkedIn login...');
  console.log('   Please sign in and complete any 2FA/CAPTCHA in the open browser.');

  const browser = await launchBrowserSafe({
    headless: false,
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
  });

  const context = await browser.new_context ? await browser.new_context() : await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();
  await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded' });
  await delay(1500, 2500);

  // Auto-fill credentials if provided in server/.env
  const email = config.LINKEDIN_EMAIL || process.env.LINKEDIN_EMAIL;
  const password = config.LINKEDIN_PASSWORD || process.env.LINKEDIN_PASSWORD;
  if (email && password) {
    try {
      console.log(`🔑 [Auth] Auto-filling credentials for: ${email}`);
      const emailLocator = page.locator('input[type="email"]:visible, #username:visible, input[name="session_key"]:visible');
      await emailLocator.first().fill(email);
      await delay(600, 1200);

      const passLocator = page.locator('input[type="password"]:visible, #password:visible, input[name="session_password"]:visible');
      await passLocator.first().fill(password);
      await delay(600, 1200);

      const submitBtn = page.locator('button[type="submit"]:visible, button:has-text("Sign in"):visible');
      await submitBtn.first().click();
      console.log('🚀 [Auth] Submitted login form. Waiting for LinkedIn feed or verification challenge...');
      await delay(3000, 5000);
    } catch (e) {
      console.warn('Auto-fill notice:', e.message);
    }
  }

  const start = Date.now();
  let loggedIn = false;

  while (Date.now() - start < timeoutSec * 1000) {
    const url = page.url().toLowerCase();
    if (url.includes('/feed') || url.includes('/mynetwork') || url.includes('/jobs')) {
      loggedIn = true;
      break;
    }
    await delay(1000, 1500);
  }

  if (loggedIn) {
    await delay(2000, 3000);
    const state = await context.storageState();
    cryptoVault.saveEncryptedSession(config.SESSION_ENC_FILE, state);
    if (fs.existsSync(config.SESSION_FILE)) {
      try { fs.unlinkSync(config.SESSION_FILE); } catch (_) {}
    }
    console.log(`✅ [Auth] AES-256-GCM Session saved to: ${config.SESSION_ENC_FILE}`);
    await browser.close();
    return true;
  } else {
    const currentUrl = page.url();
    console.log(`❌ [Auth] Login timed out without reaching feed. Current URL: ${currentUrl}`);
    const shotPath = path.join(config.SCREENSHOTS_DIR, 'login_checkpoint.png');
    await page.screenshot({ path: shotPath }).catch(() => {});
    console.log(`📸 [Auth] Diagnostic screenshot saved to: ${shotPath}`);
    await browser.close();
    return false;
  }
}

async function getBrowserAndPage(headless = config.HEADLESS) {
  const browser = await launchBrowserSafe({
    headless,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-infobars',
      '--disable-dev-shm-usage',
    ],
  });

  const contextOptions = {
    viewport: { width: 1366, height: 768 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  };

  if (hasSession()) {
    if (fs.existsSync(config.SESSION_ENC_FILE)) {
      try {
        const decryptedState = cryptoVault.loadEncryptedSession(config.SESSION_ENC_FILE);
        if (decryptedState) {
          contextOptions.storageState = decryptedState;
        }
      } catch (err) {
        logger.warn({ err: err.message }, 'Failed to decrypt session state in memory');
      }
    } else if (fs.existsSync(config.SESSION_FILE)) {
      contextOptions.storageState = config.SESSION_FILE;
    }
  }

  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();

  // Stealth script injection
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  return { browser, context, page };
}

const { BaseAgent } = require('../orchestrator/BaseAgent');
const { agentRegistry } = require('../orchestrator/AgentRegistry');

class AuthAgent extends BaseAgent {
  constructor() {
    super('linkedin-auth');
  }

  async execute(context, payload) {
    const success = await interactiveLogin();
    return {
      success,
      message: success ? 'Session authenticated and encrypted' : 'Auth incomplete',
    };
  }

  async recover(context, error) {
    return {
      recovered: false,
      retry: false,
      action: 'USER_INTERVENTION_REQUIRED',
      message: error.message,
    };
  }
}

agentRegistry.register('MANUAL_LOGIN', new AuthAgent());
agentRegistry.register('INTERACTIVE_AUTH', new AuthAgent());

module.exports = {
  hasSession,
  interactiveLogin,
  getBrowserAndPage,
  delay,
  AuthAgent,
};

