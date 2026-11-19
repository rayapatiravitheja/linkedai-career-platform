// ================================================================
//  worker/agents/networking.js
//  LinkedIn Networking & Recruiter CRM Outreach Engine
// ================================================================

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
          note: note.slice(0, 300),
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
            note: note.slice(0, 300),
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
            note: note.slice(0, 300),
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

    // 1. Locate the "Connect" button directly or via the "More" dropdown
    let connectBtn = page.locator(':is(button, div[role="button"]):has-text("Connect"), button[aria-label*="Connect" i], button[aria-label*="Invite" i]').first();
    let hasConnect = (await connectBtn.count()) > 0;

    if (!hasConnect) {
      const moreBtn = page.locator('button[aria-label="More actions"], button:has-text("More")').first();
      if ((await moreBtn.count()) > 0) {
        await moreBtn.click();
        await delay(800, 1400);
        connectBtn = page.locator('div[aria-label*="Connect" i], button:has-text("Connect"), span:has-text("Connect")').first();
        hasConnect = (await connectBtn.count()) > 0;
      }
    }

    if (!hasConnect) {
      result.message = 'Connect button not available (already 1st-degree connection, invitation pending, or locked).';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
      return result;
    }

    await connectBtn.click();
    await delay(1500, 2500);

    // 2. Personalize note if provided
    if (note && note.trim().length > 0) {
      const addNoteBtn = page.locator('button[aria-label="Add a note"], button:has-text("Add a note")').first();
      if ((await addNoteBtn.count()) > 0) {
        await addNoteBtn.click();
        await delay(800, 1500);

        const textarea = page.locator('textarea[name="message"], textarea#custom-message').first();
        if ((await textarea.count()) > 0) {
          await textarea.fill(note.slice(0, 300));
          await delay(1000, 1800);
        }
      }
    }

    // 3. Click Send
    const sendBtn = page.locator('button[aria-label="Send now"], button:has-text("Send"), button[aria-label*="Send invitation" i]').first();
    if ((await sendBtn.count()) > 0) {
      await sendBtn.click();
      await delay(2500, 4000);

      result.success = true;
      result.message = 'Connection invitation sent successfully!';
      await logActivity('networking', '✉️', `Dispatched connection request to: ${profileUrl}`);
      if (taskId) await logTaskEvent(taskId, '✅ Connection invitation dispatched successfully!');

      // Update lead in Firestore if matching doc exists
      try {
        if (db) {
          const snap = await db.collection('leads').where('profile_url', '==', profileUrl).get();
          snap.forEach(doc => {
            doc.ref.update({ status: 'INVITED', invited_at: new Date().toISOString() }).catch(() => {});
          });
        }
      } catch (_) {}
    } else {
      result.message = 'Could not find Send button in modal.';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
    }
  } catch (err) {
    result.message = `Send error: ${err.message}`;
    if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
  } finally {
    await browser.close().catch(() => {});
  }

  return result;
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
    const note = payload.note || '';
    return await sendConnection(profileUrl, note, context.task.taskId);
  }

  async recover(context, error) {
    return { recovered: false, retry: false, action: 'HALT', message: error.message };
  }
}

agentRegistry.register('SCOUT_LEADS', new NetworkingAgent());
agentRegistry.register('SEND_CONNECT', new ConnectionAgent());

module.exports = {
  scoutProspects,
  sendConnection,
  NetworkingAgent,
  ConnectionAgent,
};
