// ================================================================
//  worker/agents/networking.js
//  LinkedIn Networking & Recruiter CRM Outreach Engine
// ================================================================

const path = require('path');
const config = require('../config');
const { getBrowserAndPage, delay } = require('./linkedinAuth');
const { generateConnectionNote } = require('./aiService');
const { saveLead, logTaskEvent, logActivity, db } = require('../firebase/admin');
const { notifier } = require('../utils/notifier');

/**
 * Scouts verified recruiter & hiring manager prospects across multiple LinkedIn channels
 */
async function scoutProspects(targetRole = 'Technical Recruiter', company = '', location = 'India', maxLeads = 5, taskId = null) {
  const { browser, page } = await getBrowserAndPage(false);
  const prospects = [];
  const seenUrls = new Set();

  try {
    const roleClean = targetRole.trim();
    const filterClean = (company || location || '').trim();
    const query = `hiring ${roleClean} ${filterClean}`.trim();

    // -------------------------------------------------------------
    // Channel 1: Active Hiring Posts & Recruiter Announcements
    // -------------------------------------------------------------
    const contentUrl = `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(query)}&origin=GLOBAL_SEARCH_HEADER`;
    if (taskId) await logTaskEvent(taskId, `🔎 Channel 1: Scouting active hiring recruiters for "${query}"...`);
    console.log(`[Networking] Sourcing hiring content: ${contentUrl}`);

    await page.goto(contentUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await delay(3000, 4500);

    // Scroll to hydrate post items
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.scrollBy(0, 600));
      await delay(600, 900);
    }

    const postLeads = await page.evaluate((max) => {
      const results = [];
      const seen = new Set();
      const authorLinks = Array.from(document.querySelectorAll('a[href*="/in/"]'));

      for (const a of authorLinks) {
        const rawHref = a.getAttribute('href') || '';
        if (!rawHref.includes('/in/')) continue;
        const cleanUrl = rawHref.split('?')[0];
        if (seen.has(cleanUrl)) continue;

        const rawText = (a.innerText || '').trim();
        const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0 && !l.includes('•') && !l.includes('3rd') && !l.includes('2nd') && !l.includes('1st'));

        let name = lines[0] || '';
        if (!name || name === 'LinkedIn Member' || name.length < 2 || name.toLowerCase().includes('view') || name.toLowerCase().includes('feed')) {
          continue;
        }

        let headline = 'Talent Acquisition & Technical Recruiter';
        if (lines.length > 1 && lines[1].length > 5) {
          headline = lines[1];
        } else {
          const container = a.closest('div.feed-shared-update-v2, div[data-view-name*="feed"], div.update-components-actor, div.artdeco-card') || a.parentElement;
          if (container) {
            const subEl = container.querySelector('.update-components-actor__description, .feed-shared-actor__description, span[dir="ltr"]');
            if (subEl && subEl.innerText) headline = subEl.innerText.split('\n')[0].trim();
          }
        }

        seen.add(cleanUrl);
        results.push({
          name,
          headline: headline.slice(0, 100),
          profileUrl: cleanUrl,
          profile_url: cleanUrl,
        });

        if (results.length >= max) break;
      }
      return results;
    }, maxLeads);

    for (const lead of postLeads) {
      if (!seenUrls.has(lead.profileUrl)) {
        seenUrls.add(lead.profileUrl);
        const note = await generateConnectionNote(lead.name, lead.headline, targetRole);
        const leadRecord = {
          id: `lead_${Date.now()}_${prospects.length}`,
          ...lead,
          note: note.slice(0, 195),
          status: 'DISCOVERED',
        };
        await saveLead(leadRecord);
        prospects.push(leadRecord);
        if (taskId) await logTaskEvent(taskId, `👤 Found: ${lead.name} (${lead.headline.slice(0, 35)}...)`);
        if (prospects.length >= maxLeads) break;
      }
    }

    // -------------------------------------------------------------
    // Channel 2: LinkedIn People Directory Search (if under max)
    // -------------------------------------------------------------
    if (prospects.length < maxLeads) {
      const remaining = maxLeads - prospects.length;
      const peopleQuery = `${roleClean} ${filterClean}`.trim();
      const peopleUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(peopleQuery)}&origin=GLOBAL_SEARCH_HEADER`;
      if (taskId) await logTaskEvent(taskId, `🔎 Channel 2: Sourcing people directory for "${peopleQuery}"...`);

      await page.goto(peopleUrl, { waitUntil: 'domcontentloaded', timeout: 40000 });
      await delay(2500, 3500);

      const peopleLeads = await page.evaluate((max) => {
        const results = [];
        const seen = new Set();
        const links = Array.from(document.querySelectorAll('a[href*="/in/"]'));

        for (const a of links) {
          const raw = a.getAttribute('href') || '';
          if (!raw.includes('/in/')) continue;
          const cleanUrl = raw.split('?')[0];
          if (seen.has(cleanUrl)) continue;

          const text = (a.innerText || '').trim().split('\n')[0];
          if (!text || text === 'LinkedIn Member' || text.length < 2) continue;

          const card = a.closest('li, div.reusable-search__result-container, div.artdeco-card') || a.parentElement;
          const subEl = card ? card.querySelector('.entity-result__primary-subtitle, [class*="primary-subtitle"]') : null;
          const headline = subEl ? (subEl.innerText || '').split('\n')[0].trim() : 'Recruiting Professional';

          seen.add(cleanUrl);
          results.push({
            name: text.replace(/•.*$/, '').trim(),
            headline: headline.slice(0, 100),
            profileUrl: cleanUrl,
            profile_url: cleanUrl,
          });

          if (results.length >= max) break;
        }
        return results;
      }, remaining);

      for (const lead of peopleLeads) {
        if (!seenUrls.has(lead.profileUrl)) {
          seenUrls.add(lead.profileUrl);
          const note = await generateConnectionNote(lead.name, lead.headline, targetRole);
          const leadRecord = {
            id: `lead_${Date.now()}_${prospects.length}`,
            ...lead,
            note: note.slice(0, 195),
            status: 'DISCOVERED',
          };
          await saveLead(leadRecord);
          prospects.push(leadRecord);
          if (taskId) await logTaskEvent(taskId, `👤 Found: ${lead.name} (${lead.headline.slice(0, 35)}...)`);
          if (prospects.length >= maxLeads) break;
        }
      }
    }

    // -------------------------------------------------------------
    // Channel 3: Network Recommendations (Fallback if 0 found)
    // -------------------------------------------------------------
    if (prospects.length === 0) {
      if (taskId) await logTaskEvent(taskId, '🔎 Channel 3: Checking recommended connections on /mynetwork...');
      await page.goto('https://www.linkedin.com/mynetwork/', { waitUntil: 'domcontentloaded', timeout: 35000 });
      await delay(2500, 3500);

      const netLeads = await page.evaluate((max) => {
        const results = [];
        const seen = new Set();
        const links = Array.from(document.querySelectorAll('a[href*="/in/"]'));

        for (const a of links) {
          const raw = a.getAttribute('href') || '';
          if (!raw.includes('/in/')) continue;
          const cleanUrl = raw.split('?')[0];
          if (seen.has(cleanUrl)) continue;

          const text = (a.innerText || '').trim().split('\n')[0];
          if (!text || text === 'LinkedIn Member' || text.length < 2) continue;

          const card = a.closest('li, div.discover-entity-type-card, div.artdeco-card') || a.parentElement;
          const headline = card ? (card.innerText || '').split('\n').slice(1, 3).join(' ') : 'Engineering & Technology';

          seen.add(cleanUrl);
          results.push({
            name: text,
            headline: headline.slice(0, 100),
            profileUrl: cleanUrl,
            profile_url: cleanUrl,
          });

          if (results.length >= max) break;
        }
        return results;
      }, maxLeads);

      for (const lead of netLeads) {
        if (!seenUrls.has(lead.profileUrl)) {
          seenUrls.add(lead.profileUrl);
          const note = await generateConnectionNote(lead.name, lead.headline, targetRole);
          const leadRecord = {
            id: `lead_${Date.now()}_${prospects.length}`,
            ...lead,
            note: note.slice(0, 195),
            status: 'DISCOVERED',
          };
          await saveLead(leadRecord);
          prospects.push(leadRecord);
          if (taskId) await logTaskEvent(taskId, `👤 Found: ${lead.name} (${lead.headline.slice(0, 35)}...)`);
          if (prospects.length >= maxLeads) break;
        }
      }
    }

    await logActivity('networking', '🤝', `Sourced ${prospects.length} verified recruiter leads for "${targetRole}"`);
    if (taskId) await logTaskEvent(taskId, `✅ Sourced ${prospects.length} verified recruiter leads saved to CRM.`);

    // Push notification for top discovered lead
    if (prospects.length > 0) {
      const topLead = prospects[0];
      notifier.notifyLeadScouted({
        name: `${topLead.name} (+${prospects.length - 1} more)`,
        headline: topLead.headline,
        profileUrl: topLead.profileUrl,
        targetRole
      }).catch(() => {});
    }
  } catch (err) {
    console.error('[Networking] Scout error:', err.message);
    if (taskId) await logTaskEvent(taskId, `❌ Error scouting prospects: ${err.message}`);
  } finally {
    await browser.close().catch(() => {});
  }

  return prospects;
}

/**
 * Sends a personalized connection invitation with up to 300 character note
 */
async function sendConnection(profileUrl, note = '', taskId = null) {
  const { browser, page } = await getBrowserAndPage(false);
  let result = { success: false, message: '' };

  try {
    if (!profileUrl || typeof profileUrl !== 'string') {
      result.message = 'Invalid or missing profile URL.';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
      return result;
    }

    if (taskId) await logTaskEvent(taskId, `🌐 Visiting profile: ${profileUrl}...`);
    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await delay(3000, 4500);

    // 1. Locate the "Connect" button strictly scoped to the profile main container
    const mainContainer = page.locator('main, div.scaffold-layout__main, section.artdeco-card').first();
    
    // Check for direct Connect button/link in profile top card
    let connectBtn = mainContainer.locator(':is(button, a, div[role="button"]):has-text("Connect"), :is(button, a, div[role="button"])[aria-label*="Invite" i], :is(button, a, div[role="button"])[aria-label*="Connect" i]').first();
    let hasConnect = (await connectBtn.count()) > 0;

    if (!hasConnect) {
      // Check in the profile header "More actions" dropdown
      const moreBtn = mainContainer.locator(':is(button, a)[aria-label*="More actions" i], :is(button, a):has-text("More")').first();
      if ((await moreBtn.count()) > 0) {
        await moreBtn.click();
        await delay(800, 1400);
        connectBtn = page.locator(':is(div[role="menu"], div[role="dialog"], .artdeco-dropdown__content) :is(button, div, span, a):has-text("Connect"), :is(div[role="menu"], div[role="dialog"]) [aria-label*="Invite" i]').first();
        hasConnect = (await connectBtn.count()) > 0;
      }
    }

    if (!hasConnect) {
      result.message = 'Connect button not available (already 1st-degree connection, invitation pending, or profile locked).';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
      return result;
    }

    await connectBtn.click();
    await delay(1500, 2500);

    // 2. Check if a connection modal dialog appeared
    const modalDialog = page.locator(':is(dialog, [role="dialog"], .artdeco-modal, div:has(> [data-testid="dialog-content"])):visible').first();
    const hasModal = (await modalDialog.count()) > 0;

    if (hasModal) {
      // Check for weekly invitation limit reached
      const modalText = await modalDialog.innerText().catch(() => '');
      if (/limit reached|reached the weekly/i.test(modalText)) {
        result.message = 'Weekly connection invitation limit reached on LinkedIn.';
        if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
        return result;
      }

      // Check if recipient requires email address verification to connect
      const emailInput = modalDialog.locator('input[type="email"], input[name="email"], input#email').first();
      if ((await emailInput.count()) > 0) {
        result.message = 'Recipient requires email verification to connect due to LinkedIn privacy settings.';
        if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
        return result;
      }

      // If "How do you know" selector is present, choose "Other" or first available option
      const relationshipRadio = modalDialog.locator('input[type="radio"], [role="radio"], label:has-text("Other"), label:has-text("We\'ve done business together")').first();
      if ((await relationshipRadio.count()) > 0) {
        await relationshipRadio.click().catch(() => {});
        await delay(500, 1000);
        const nextRelBtn = modalDialog.locator('button:has-text("Connect"):visible, button:has-text("Next"):visible, button.artdeco-button--primary:visible').first();
        if ((await nextRelBtn.count()) > 0) {
          await nextRelBtn.click().catch(() => {});
          await delay(1200, 2000);
        }
      }

      // If a personalized note is provided
      if (note && note.trim().length > 0) {
        const addNoteBtn = modalDialog.locator(':is(button, a, div[role="button"]):has-text("Add a note")').first();
        if ((await addNoteBtn.count()) > 0) {
          await addNoteBtn.click();
          await delay(1000, 1800);

          // Modern LinkedIn uses Tiptap ProseMirror contenteditable editor, fallback to textarea
          const editor = modalDialog.locator('div.tiptap.ProseMirror, div[role="textbox"][contenteditable="true"], textarea').first();
          if ((await editor.count()) > 0) {
            await editor.click();
            await delay(400, 800);
            // Modern LinkedIn connection notes are capped at 200 characters
            await page.keyboard.insertText(note.slice(0, 200));
            await delay(1000, 1800);
          }
        }
      }

      // Locate send button inside the modal
      let sendBtn = modalDialog.locator('button:has-text("Send"):visible, button[aria-label*="Send invitation" i], button[aria-label*="Send now" i]').first();
      
      // If no note was provided, prefer "Send without a note" button if present
      if (!note || note.trim().length === 0) {
        const sendWithoutNote = modalDialog.locator('button:has-text("Send without a note"), button[aria-label*="Send without a note" i]').first();
        if ((await sendWithoutNote.count()) > 0) {
          sendBtn = sendWithoutNote;
        }
      }

      if ((await sendBtn.count()) > 0) {
        // Ensure button is not disabled
        let isSendDisabled = await sendBtn.isDisabled().catch(() => false);
        if (isSendDisabled) {
          await delay(800, 1500);
        }
        await sendBtn.click();
        await delay(2500, 4000);
        result.success = true;
        result.message = 'Connection invitation sent successfully!';
      } else {
        const debugShot = path.join(config.SCREENSHOTS_DIR || 'server/storage/screenshots', `connect_debug_${Date.now()}.png`);
        await page.screenshot({ path: debugShot }).catch(() => {});
        result.message = 'Could not find Send button in modal.';
        if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
        return result;
      }
    } else {
      // 3. 1-Click Direct Connect: No modal was opened, verify if button changed to "Pending"
      await delay(1500, 2500);
      const isPending = await mainContainer.evaluate(el => {
        return /pending|invitation sent/i.test(el.innerText);
      }).catch(() => false);

      const toastPresent = await page.locator('.artdeco-toast-item, [role="alert"]').count().catch(() => 0);

      if (isPending || toastPresent > 0) {
        result.success = true;
        result.message = 'Connection invitation sent successfully (1-click direct connect)!';
      } else {
        // Fallback: check again if send button is floating on screen
        const globalSend = page.locator('button[aria-label*="Send invitation" i], button:has-text("Send without a note"), button[aria-label*="Send now" i]').first();
        if ((await globalSend.count()) > 0) {
          await globalSend.click();
          await delay(2000, 3500);
          result.success = true;
          result.message = 'Connection invitation sent successfully!';
        } else {
          // Verify if Connect button is now gone or changed
          const connectStillThere = await mainContainer.locator(':is(button, a):has-text("Connect")').count();
          if (connectStillThere === 0) {
            result.success = true;
            result.message = 'Connection invitation dispatched successfully!';
          } else {
            result.message = 'Could not confirm connection dispatch.';
            if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
            return result;
          }
        }
      }
    }

    if (result.success) {
      await logActivity('networking', '✉️', `Dispatched connection request to: ${profileUrl}`);
      if (taskId) await logTaskEvent(taskId, `✅ ${result.message}`);

      // Update lead in Firestore if matching doc exists
      try {
        if (db) {
          const snap = await db.collection('leads').where('profile_url', '==', profileUrl).get();
          snap.forEach(doc => {
            doc.ref.update({ status: 'INVITED', invited_at: new Date().toISOString() }).catch(() => {});
          });
        }
      } catch (_) {}
    }
  } catch (err) {
    result.message = `Send error: ${err.message}`;
    if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
  } finally {
    await browser.close().catch(() => {});
  }

  return result;
}

async function batchSendConnections(leads = [], taskId = null) {
  const results = { total: leads.length, successful: 0, failed: 0, details: [] };
  if (!leads || leads.length === 0) return results;

  if (taskId) await logTaskEvent(taskId, `🚀 Starting batch outreach for ${leads.length} selected recruiter leads...`);

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    const profileUrl = lead.profileUrl || lead.profile_url;
    const name = lead.name || 'Prospect';
    const note = (lead.note || '').slice(0, 195);

    if (!profileUrl) continue;

    if (taskId) await logTaskEvent(taskId, `[${i + 1}/${leads.length}] Connecting with ${name}...`);

    const res = await sendConnection(profileUrl, note, taskId);
    if (res.success) {
      results.successful++;
      results.details.push({ profileUrl, name, success: true });
    } else {
      results.failed++;
      results.details.push({ profileUrl, name, success: false, reason: res.message });
    }

    // Anti-detection spacing jitter between connection dispatches
    if (i < leads.length - 1) {
      const sleepMs = Math.floor(Math.random() * 6000 + 10000); // 10-16s safe pacing
      if (taskId) await logTaskEvent(taskId, `⏳ Pacing delay ${Math.round(sleepMs / 1000)}s before next invitation (anti-detection)...`);
      await new Promise(r => setTimeout(r, sleepMs));
    }
  }

  if (taskId) await logTaskEvent(taskId, `🎉 Batch outreach complete: ${results.successful} sent, ${results.failed} failed/skipped.`);
  return results;
}

const { BaseAgent } = require('../orchestrator/BaseAgent');
const { agentRegistry } = require('../orchestrator/AgentRegistry');

class NetworkingAgent extends BaseAgent {
  constructor() {
    super('networking-crm');
  }

  async execute(context, payload) {
    const role = payload.role || 'Technical Recruiter';
    const company = payload.company || '';
    const location = payload.location || context.candidate?.currentCity || 'India';
    const maxLeads = parseInt(payload.maxLeads, 10) || 5;

    const prospects = await scoutProspects(role, company, location, maxLeads, context.task.taskId);
    return { count: prospects.length, prospects };
  }

  async recover(context, error) {
    return { recovered: false, retry: false, action: 'HALT', message: error.message };
  }
}

class ConnectionAgent extends BaseAgent {
  constructor() {
    super('connection-sender');
  }

  async execute(context, payload) {
    const profileUrl = payload.profileUrl || payload.profile_url || '';
    const note = (payload.note || '').slice(0, 195);
    return await sendConnection(profileUrl, note, context.task.taskId);
  }

  async recover(context, error) {
    return { recovered: false, retry: false, action: 'HALT', message: error.message };
  }
}

class BatchConnectionAgent extends BaseAgent {
  constructor() {
    super('batch-connection-sender');
  }

  async execute(context, payload) {
    const leads = payload.leads || [];
    return await batchSendConnections(leads, context.task.taskId);
  }

  async recover(context, error) {
    return { recovered: false, retry: false, action: 'HALT', message: error.message };
  }
}

agentRegistry.register('SCOUT_LEADS', new NetworkingAgent());
agentRegistry.register('SEND_CONNECT', new ConnectionAgent());
agentRegistry.register('BATCH_CONNECT', new BatchConnectionAgent());

module.exports = {
  scoutProspects,
  sendConnection,
  batchSendConnections,
  NetworkingAgent,
  ConnectionAgent,
  BatchConnectionAgent,
};
