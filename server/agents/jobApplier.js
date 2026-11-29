// ================================================================
//  worker/agents/jobApplier.js
//  LinkedIn Easy Apply Automation Engine
// ================================================================

const path = require('path');
const fs = require('fs');
const config = require('../config');
const { getBrowserAndPage, delay } = require('./linkedinAuth');
const { scoreJob } = require('./aiService');
const { saveJob, saveApplication, getAnswerBank, logTaskEvent, logActivity, db } = require('../firebase/admin');
const { BaseAgent } = require('../orchestrator/BaseAgent');
const { agentRegistry } = require('../orchestrator/AgentRegistry');
const { notifier } = require('../utils/notifier');
const { ensureResumeExists } = require('../utils/resumeGenerator');

// Canonical LinkedIn Geo Dictionary & Normalizer
const LOCATION_GEO_MAP = {
  // Karnataka / Bangalore
  'bangalore': { location: 'Bengaluru, Karnataka, India', geoId: '105214831' },
  'bengaluru': { location: 'Bengaluru, Karnataka, India', geoId: '105214831' },
  'bengaluru, karnataka, india': { location: 'Bengaluru, Karnataka, India', geoId: '105214831' },

  // Telangana / Hyderabad
  'hyderabad': { location: 'Hyderabad, Telangana, India', geoId: '105556991' },
  'hyderabad, telangana, india': { location: 'Hyderabad, Telangana, India', geoId: '105556991' },

  // Maharashtra / Mumbai / Pune
  'mumbai': { location: 'Mumbai, Maharashtra, India', geoId: '106155005' },
  'bombay': { location: 'Mumbai, Maharashtra, India', geoId: '106155005' },
  'pune': { location: 'Pune, Maharashtra, India', geoId: '103671728' },

  // Tamil Nadu / Chennai
  'chennai': { location: 'Chennai, Tamil Nadu, India', geoId: '106093406' },
  'madras': { location: 'Chennai, Tamil Nadu, India', geoId: '106093406' },

  // Delhi NCR
  'delhi': { location: 'Delhi, India', geoId: '104113837' },
  'new delhi': { location: 'Delhi, India', geoId: '104113837' },
  'noida': { location: 'Noida, Uttar Pradesh, India', geoId: '104621408' },
  'gurgaon': { location: 'Gurugram, Haryana, India', geoId: '103980063' },
  'gurugram': { location: 'Gurugram, Haryana, India', geoId: '103980063' },

  // Andhra Pradesh
  'anantapur': { location: 'Anantapur, Andhra Pradesh, India', geoId: '105748834' },
  'visakhapatnam': { location: 'Visakhapatnam, Andhra Pradesh, India', geoId: '105252875' },
  'vijayawada': { location: 'Vijayawada, Andhra Pradesh, India', geoId: '104593880' },

  // Country / Remote
  'india': { location: 'India', geoId: '102713980' },
  'remote': { location: '', isRemote: true },
  'united states': { location: 'United States', geoId: '103644278' },
  'usa': { location: 'United States', geoId: '103644278' },
  'us': { location: 'United States', geoId: '103644278' },
};

function resolveLocation(inputLocation) {
  if (!inputLocation) {
    return { location: 'Bengaluru, Karnataka, India', geoId: '105214831' };
  }
  const clean = inputLocation.trim().toLowerCase();
  if (clean === 'remote') {
    return { location: '', isRemote: true };
  }
  if (LOCATION_GEO_MAP[clean]) {
    return LOCATION_GEO_MAP[clean];
  }
  if (clean.length >= 4) {
    for (const [key, mapping] of Object.entries(LOCATION_GEO_MAP)) {
      if (clean === key || clean.split(/[,\s]+/).includes(key)) {
        return mapping;
      }
    }
  }
  return { location: inputLocation.trim() };
}

function buildLinkedInJobSearchUrl(keywords, locationInput, easyApplyOnly = true, options = {}) {
  const resolved = resolveLocation(locationInput);
  let base = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}`;
  if (resolved.location) {
    base += `&location=${encodeURIComponent(resolved.location)}`;
  }
  if (resolved.geoId) {
    base += `&geoId=${resolved.geoId}`;
  }
  const wtMap = { remote: '2', hybrid: '3', onsite: '1' };
  const wtCode = wtMap[(options.workplaceType || '').toLowerCase()] || (resolved.isRemote ? '2' : '');
  if (wtCode) {
    base += `&f_WT=${wtCode}`;
  }
  const tprMap = { '24h': 'r86400', '7d': 'r604800', '30d': 'r2592000' };
  const tprCode = tprMap[options.datePosted || ''];
  if (tprCode) {
    base += `&f_TPR=${tprCode}`;
  }
  if (easyApplyOnly) {
    base += `&f_AL=true`;
  }
  base += `&sortBy=DD`;
  return { url: base, resolved };
}

async function loadFeedbackSignals() {
  const signals = { dislikedCompanies: new Set(), likedKeywords: [], dislikedKeywords: [] };
  if (!db) return signals;
  try {
    const snap = await db.collection('feedback').orderBy('created_at', 'desc').limit(50).get();
    const stopWords = new Set(['senior', 'junior', 'engineer', 'developer', 'software', 'lead', 'staff', 'stack']);
    snap.forEach(doc => {
      const d = doc.data();
      const titleWords = String(d.title || '').toLowerCase().split(/\W+/).filter(w => w.length > 3 && !stopWords.has(w));
      if (d.isPositive) {
        signals.likedKeywords.push(...titleWords);
      } else {
        if (d.company) signals.dislikedCompanies.add(String(d.company).toLowerCase().trim());
        signals.dislikedKeywords.push(...titleWords);
      }
    });
  } catch (_) {}
  return signals;
}

async function scoutJobs(keywords, location = 'Bengaluru', maxJobs = 15, goal = 'Software Engineer', taskId = null, easyApplyOnly = true, searchOptions = {}) {
  const { browser, page } = await getBrowserAndPage(false);
  const found = [];

  try {
    const [candidateProfile, feedbackSignals] = await Promise.all([
      getAnswerBank().catch(() => ({})),
      loadFeedbackSignals(),
    ]);
    const { url, resolved } = buildLinkedInJobSearchUrl(keywords, location, easyApplyOnly, searchOptions);
    const displayLocation = resolved.location || (resolved.isRemote ? 'Remote' : location);
    
    if (taskId) await logTaskEvent(taskId, `🔍 Scanning LinkedIn for ${easyApplyOnly ? 'Easy Apply ' : ''}jobs: "${keywords}" in ${displayLocation}...`);
    console.log(`[JobApplier] Scouting: ${url}`);

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await delay(3000, 4500);

    // Progressive scrolling to trigger virtualized list loading
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => {
        window.scrollBy(0, 800);
        const container = document.querySelector('.scaffold-layout__list-container, .jobs-search-results-list');
        if (container) container.scrollBy(0, 800);
      });
      await delay(600, 1000);
    }

    // Modern 2026 UI + Classic UI combined extractor
    const rawJobs = await page.evaluate(() => {
      const items = [];
      const seen = new Set();

      // 1. Try modern 2026 UI (componentkey)
      const modernCards = Array.from(document.querySelectorAll('[componentkey*="job-card-component-ref-"]'));
      for (const card of modernCards) {
        const key = card.getAttribute('componentkey');
        const jobId = key.replace('job-card-component-ref-', '').trim();
        if (!jobId || seen.has(jobId)) continue;
        seen.add(jobId);

        const pTags = Array.from(card.querySelectorAll('p')).map(p => p.innerText.trim()).filter(Boolean);
        let title = pTags[0] ? pTags[0].replace(/^Selected,\s*/i, '').replace(/\s*\(Verified job\)/i, '').trim() : 'Software Engineer';
        title = title.split('\n')[0].trim();
        const company = pTags[1] ? pTags[1].split('\n')[0].trim() : 'Company';
        const loc = pTags[2] ? pTags[2].split('\n')[0].trim() : 'Bengaluru';

        items.push({
          id: jobId,
          title,
          company,
          location: loc,
          link: `https://www.linkedin.com/jobs/view/${jobId}/`,
          easy_apply: true,
        });
      }

      // 2. Fallback to classic LinkedIn cards
      if (items.length === 0) {
        const classicCards = Array.from(document.querySelectorAll('.jobs-search-results__list-item, .job-card-container, ul.scaffold-layout__list-container > li, [data-job-id]'));
        for (const card of classicCards) {
          const link = card.querySelector('a[href*="/jobs/view/"]');
          if (!link) continue;
          const href = link.href.split('?')[0];
          const m = href.match(/\/view\/(\d+)/);
          const jobId = m ? m[1] : `job_${items.length}`;
          if (seen.has(jobId)) continue;
          seen.add(jobId);

          const titleEl = card.querySelector('a.job-card-list__title, a.job-card-container__link, strong, h3');
          const compEl = card.querySelector('.job-card-container__primary-description, .artdeco-entity-lockup__subtitle');
          const locEl = card.querySelector('.job-card-container__metadata-item');
          items.push({
            id: jobId,
            title: titleEl ? titleEl.innerText.trim() : 'Software Engineer',
            company: compEl ? compEl.innerText.trim() : 'Company',
            location: locEl ? locEl.innerText.trim() : 'Bengaluru',
            link: href,
            easy_apply: true,
          });
        }
      }

      return items;
    });

    console.log(`[JobApplier] Extracted ${rawJobs.length} raw jobs`);
    if (taskId) await logTaskEvent(taskId, `Found ${rawJobs.length} matching jobs on LinkedIn. Evaluating match scores...`);

    for (const job of rawJobs.slice(0, maxJobs)) {
      try {
        // Multi-Factor AI Match Scoring
        const fit = await scoreJob(job.title, job.company, `${job.title} at ${job.company}`, goal, candidateProfile, feedbackSignals);

        const jobRecord = {
          id: job.id,
          title: job.title,
          company: job.company,
          location: job.location || displayLocation,
          link: job.link,
          score: fit.score,
          matchScore: fit.score,
          match_reason: fit.reason,
          matchReason: fit.reason,
          breakdown: fit.breakdown || null,
          easy_apply: true,
          status: 'DISCOVERED',
        };

        await saveJob(jobRecord);
        found.push(jobRecord);

        if (taskId) await logTaskEvent(taskId, `⭐ (${fit.score}%) ${job.title} @ ${job.company} [${jobRecord.location}]`);
      } catch (err) {
        console.warn('[JobApplier] Error scoring job:', err.message);
      }
    }

    await logActivity('scout', '🔭', `Scouted ${found.length} jobs for "${keywords}" in ${displayLocation}`);
    if (taskId) await logTaskEvent(taskId, `✅ Scout complete — ${found.length} jobs saved to Firestore.`);
  } catch (err) {
    console.error('[JobApplier] Scout error:', err.message);
    if (taskId) await logTaskEvent(taskId, `❌ Scout error: ${err.message}`);
  } finally {
    await browser.close().catch(() => {});
  }

  return found.sort((a, b) => (b.score || 0) - (a.score || 0));
}

async function answerCustomQuestion(promptText, answers = {}) {
  if (!promptText) return answers.years_experience || '4';
  const clean = promptText.toLowerCase();

  // Check user-defined custom Q&A rules from Answer Bank first
  if (Array.isArray(answers.custom_qa)) {
    for (const rule of answers.custom_qa) {
      const kw = (rule?.keyword || '').trim().toLowerCase();
      if (kw && clean.includes(kw) && rule.answer !== undefined && rule.answer !== '') {
        return String(rule.answer);
      }
    }
  }

  if (/notice|start date|joining/i.test(clean)) {
    return String(answers.notice_days || '30').replace(/\D/g, '') || '30';
  }
  if (/current/i.test(clean) && (/ctc|compensation|salary/i.test(clean))) {
    return String(answers.current_ctc || '800000');
  }
  if (/expected/i.test(clean) && (/ctc|compensation|salary/i.test(clean))) {
    return String(answers.expected_ctc || '1200000');
  }
  if (/ctc|compensation|salary/i.test(clean)) {
    return '1000000';
  }
  if (/relocate|relocation|commute|onsite|hybrid/i.test(clean)) {
    return 'Yes';
  }
  if (/authorized|authorization|legally|work permit/i.test(clean)) {
    return 'Yes';
  }
  if (/sponsor|visa/i.test(clean)) {
    return 'No';
  }
  if (/proficiency|english/i.test(clean)) {
    return answers.english_proficiency || 'Professional';
  }
  if (/years|experience/i.test(clean)) {
    return answers.years_experience || '4';
  }

  // LLM fallback using Gemini if available
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    if (apiKey && apiKey.startsWith('AIzaSy')) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const res = await model.generateContent(
        `Job application question: "${promptText}". Candidate: Senior Full Stack Engineer, 4 years experience in React, Node.js, Python, SQL, Bengaluru. Provide a short, direct answer suitable for a form input (1-3 words or numbers, no quotes).`
      );
      const text = res.response.text().trim().replace(/["']/g, '');
      if (text && text.length < 50) return text;
    }
  } catch (_) {}

  return answers.years_experience || '4';
}

async function applyToJob(jobUrl, taskId = null, isUserApproved = false) {
  const { browser, page } = await getBrowserAndPage(false);
  const answers = await getAnswerBank();
  const requireApproval = answers.require_approval !== false;
  let result = { success: false, message: '', screenshot: '', screenshotUrl: '' };

  try {
    // 1. Ensure ATS-compliant resume PDF is available
    const resumePath = await ensureResumeExists().catch(() => null);

    if (taskId) await logTaskEvent(taskId, `📍 Opening job: ${jobUrl}`);
    console.log(`[JobApplier] Opening: ${jobUrl} (Approved: ${isUserApproved})`);

    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await delay(2500, 4000);

    const applyBtn = page.locator('button.jobs-apply-button, button:has-text("Easy Apply"), [aria-label*="Easy Apply" i]').first();
    if ((await applyBtn.count()) === 0) {
      result.message = 'Easy Apply button not found (already applied or external application).';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
      return result;
    }

    await applyBtn.click();
    await delay(1800, 2500);

    // Multi-step modal loop (targeting HTML5 <dialog> or [role="dialog"])
    let steps = 0;
    while (steps < 10) {
      steps++;
      if (taskId) await logTaskEvent(taskId, `📝 Completing modal step ${steps}...`);

      const modal = page.locator(':is(dialog, [role="dialog"], .jobs-easy-apply-modal):visible').first();
      try {
        await modal.waitFor({ state: 'visible', timeout: 10000 });
      } catch (_) {
        break;
      }

      // 1. Phone number (Step 1)
      const phoneIn = modal.locator('input[type="tel"], input[id*="phone" i], input[aria-label*="phone" i]').first();
      if ((await phoneIn.count()) > 0) {
        const val = await phoneIn.inputValue();
        if (!val) {
          // Clean phone: strip +91 prefix if already in country dropdown
          let cleanPhone = (answers.phone || '9182766890').replace(/^\+91\s*/, '').replace(/\D/g, '');
          if (cleanPhone.length < 10) cleanPhone = '9182766890';
          await phoneIn.fill(cleanPhone);
          await delay(400, 800);
        }
      }

      // 2. City / Location Autocomplete (often appears on Step 1 or Step 3)
      const cityIn = modal.locator('input[placeholder*="city" i], input[placeholder*="location" i], input[id*="city" i], input[aria-label*="city" i], input[aria-label*="location" i]').first();
      if ((await cityIn.count()) > 0) {
        const val = await cityIn.inputValue();
        if (!val) {
          let targetCity = answers.current_city || 'Bengaluru';
          if (/bangalore|bengaluru/i.test(targetCity)) targetCity = 'Bengaluru';
          await cityIn.click();
          await cityIn.fill(targetCity);
          await delay(800, 1400);

          const opt = page.locator('[role="option"]:has-text("Bengaluru"), [role="option"]:has-text("Bangalore"), .basic-typeahead__selectable-list li, [role="option"]').first();
          if ((await opt.count()) > 0) {
            await opt.click().catch(() => {});
          } else {
            await cityIn.press('ArrowDown');
            await delay(200, 400);
            await cityIn.press('Enter');
          }
          await delay(500, 900);
        }
      }

      // 3. Resume selection / upload (Step 2)
      const resumeCards = modal.locator('.jobs-document-upload__title, [data-test-jobs-resume-picker-resume-item], label:has-text(".pdf"), label:has-text(".docx")');
      const cardCount = await resumeCards.count();
      if (cardCount > 0) {
        // Auto-select existing uploaded resume
        await resumeCards.first().click().catch(() => {});
        await delay(500, 1000);
      } else {
        // Upload resume via filechooser or input[type="file"]
        const uploadBtn = modal.locator('button:has-text("Upload resume")').first();
        if ((await uploadBtn.count()) > 0 && resumePath && fs.existsSync(resumePath)) {
          if (taskId) await logTaskEvent(taskId, '📄 Uploading ATS-optimized resume...');
          const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null),
            uploadBtn.click().catch(() => {}),
          ]);
          if (fileChooser) {
            await fileChooser.setFiles(resumePath);
            await delay(2500, 4000);
          }
        }
      }

      // 4. Work Experience form handling (Step 3)
      const titleIn = modal.locator('input[id*="title" i], input[name*="title" i], input[aria-label*="title" i]').first();
      if ((await titleIn.count()) > 0) {
        const val = await titleIn.inputValue();
        if (!val) {
          await titleIn.fill(answers.headline?.split('&')[0]?.trim() || 'Full Stack Engineer');
          await delay(300, 600);
        }
      }

      const compIn = modal.locator('input[id*="company" i], input[name*="company" i], input[aria-label*="company" i]').first();
      if ((await compIn.count()) > 0) {
        const val = await compIn.inputValue();
        if (!val) {
          await compIn.fill('Autonomous Tech Systems');
          await delay(300, 600);
        }
      }

      const currentWorkCheck = modal.locator('input[type="checkbox"][id*="currently" i], input[type="checkbox"]').first();
      if ((await currentWorkCheck.count()) > 0) {
        const isChecked = await currentWorkCheck.isChecked().catch(() => false);
        if (!isChecked) {
          await currentWorkCheck.check().catch(() => {});
          await delay(300, 600);
        }
      }

      const saveExpBtn = modal.locator('button:has-text("Save")').first();
      if ((await saveExpBtn.count()) > 0) {
        await saveExpBtn.click().catch(() => {});
        await delay(1200, 2000);
      }

      // 5. Custom Select Dropdowns (Years of experience, additional months, Yes/No, proficiency)
      const selects = modal.locator('select:visible');
      const selectCount = await selects.count();
      for (let s = 0; s < selectCount; s++) {
        const sel = selects.nth(s);
        const val = await sel.inputValue().catch(() => '');
        if (!val || val === 'Select an option') {
          const options = await sel.locator('option').allInnerTexts().catch(() => []);
          const targetExp = answers.years_experience || '4';
          const yearOpt = options.find(o => new RegExp(`^${targetExp}\\s*year`, 'i').test(o.trim())) || options.find(o => /4\s*year/i.test(o.trim()));
          const month0Opt = options.find(o => /^0\s*month/i.test(o.trim()));
          const yesOpt = options.find(o => /^yes/i.test(o.trim()));
          const profOpt = options.find(o => /professional|native|fluent/i.test(o.trim()));

          if (yearOpt) {
            await sel.selectOption({ label: yearOpt }).catch(() => {});
          } else if (month0Opt) {
            await sel.selectOption({ label: month0Opt }).catch(() => {});
          } else if (yesOpt) {
            await sel.selectOption({ label: yesOpt }).catch(() => {});
          } else if (profOpt) {
            await sel.selectOption({ label: profOpt }).catch(() => {});
          } else if (options.some(o => /january/i.test(o))) {
            await sel.selectOption({ label: 'January' }).catch(() => {});
          } else if (options.some(o => /2022/i.test(o))) {
            await sel.selectOption({ label: '2022' }).catch(() => {});
          } else if (options.length > 1) {
            await sel.selectOption({ index: 1 }).catch(() => {});
          }
          await delay(200, 400);
        }
      }

      // 6. Custom Text Inputs (Notice period, CTC, URLs, etc.)
      const textInputs = modal.locator('input[type="text"]:visible');
      const textCount = await textInputs.count();
      for (let t = 0; t < textCount; t++) {
        const textIn = textInputs.nth(t);
        const val = await textIn.inputValue().catch(() => '');
        if (!val) {
          const promptInfo = await textIn.evaluate(el => {
            const ph = el.getAttribute('placeholder') || '';
            const aria = el.getAttribute('aria-label') || '';
            let lbl = '';
            if (el.id) {
              const labelEl = document.querySelector(`label[for="${el.id}"]`);
              if (labelEl) lbl = labelEl.innerText;
            }
            const container = el.closest('.fb-dash-form-element, .artdeco-text-input--container, [class*="form-element"], section, fieldset') || el.parentElement;
            const cText = container ? container.innerText : '';
            return `${ph} ${aria} ${lbl} ${cText}`.toLowerCase();
          }).catch(() => '');

          if (promptInfo.includes('city') || promptInfo.includes('location')) {
            // Already handled in city typeahead
            continue;
          } else if (promptInfo.includes('notice')) {
            // Notice period: Always use numeric days (e.g. 30) to prevent regex / Invalid input errors
            await textIn.fill(String(answers.notice_days || '30').replace(/\D/g, '') || '30');
          } else if (promptInfo.includes('current') && (promptInfo.includes('ctc') || promptInfo.includes('compensation') || promptInfo.includes('salary'))) {
            await textIn.fill(String(answers.current_ctc || '800000'));
          } else if (promptInfo.includes('expected') && (promptInfo.includes('ctc') || promptInfo.includes('compensation') || promptInfo.includes('salary'))) {
            await textIn.fill(String(answers.expected_ctc || '1200000'));
          } else if (promptInfo.includes('ctc') || promptInfo.includes('salary') || promptInfo.includes('compensation')) {
            await textIn.fill('1000000');
          } else if (promptInfo.includes('relocate') || promptInfo.includes('commute')) {
            await textIn.fill('Yes');
          } else if (promptInfo.includes('linkedin')) {
            await textIn.fill('https://www.linkedin.com/in/rayapati-sandeep-kumar');
          } else if (promptInfo.includes('portfolio') || promptInfo.includes('website') || promptInfo.includes('github') || promptInfo.includes('url')) {
            await textIn.fill('https://github.com/rayapati-sandeep-kumar');
          } else {
            const ansVal = await answerCustomQuestion(promptInfo, answers);
            await textIn.fill(ansVal);
          }
          await delay(200, 400);
        }
      }

      // 7. Numeric inputs (Years of experience)
      const numInputs = modal.locator('input[type="number"]:visible, input[id*="numeric" i]:visible');
      const numCount = await numInputs.count();
      for (let n = 0; n < numCount; n++) {
        const num = numInputs.nth(n);
        const val = await num.inputValue();
        if (!val) {
          await num.fill(answers.years_experience || '4');
          await delay(200, 400);
        }
      }

      // 8. Radio buttons (Yes/No, Relocation, Work Auth, Sponsorship, etc.)
      const yesElements = modal.locator(':text-is("Yes"), span:text-is("Yes"), p:text-is("Yes"), label:has-text("Yes")');
      const yesCount = await yesElements.count();
      for (let y = 0; y < yesCount; y++) {
        await yesElements.nth(y).click({ force: true }).catch(() => {});
        await delay(150, 300);
      }
      const nativeRadios = modal.locator('input[type="radio"]');
      const nativeCount = await nativeRadios.count();
      for (let r = 0; r < nativeCount; r++) {
        const radio = nativeRadios.nth(r);
        const val = (await radio.getAttribute('value') || '').toLowerCase();
        if (val === 'yes' || val === 'true' || val === '1') {
          await radio.check({ force: true }).catch(() => {});
        }
      }

      // 9. Check for Submit button (Review Step Reached)
      const submitBtn = modal.locator('button[aria-label*="Submit application" i], button:has-text("Submit application")').first();
      if ((await submitBtn.count()) > 0) {
        const shotPath = path.join(config.SCREENSHOTS_DIR, `review_${Date.now()}.png`);
        await page.screenshot({ path: shotPath }).catch(() => {});
        const fileName = path.basename(shotPath);
        const screenshotUrl = `http://localhost:5000/screenshots/${fileName}`;
        result.screenshot = shotPath;
        result.screenshotUrl = screenshotUrl;

        // Human-In-The-Loop Approval Check
        if (requireApproval && !isUserApproved) {
          if (taskId) await logTaskEvent(taskId, '⏸️ All custom questions answered. Awaiting your approval before final submission.');
          await saveApplication({
            job_url: jobUrl,
            status: 'Awaiting Approval',
            proof_screenshot: shotPath,
            screenshotUrl,
            review_screenshot: shotPath,
            notes: 'All custom questions answered by AI Agent. Ready for 1-click user review & approval.',
          });
          await logActivity('applier', '⏸️', `Custom questions answered for ${jobUrl}. Awaiting user approval to submit.`);

          result.success = true;
          result.needsApproval = true;
          result.message = 'Custom questions answered by AI Agent. Awaiting your approval before final submission.';
          if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
          break;
        }

        // Approval granted or not required -> Submit application
        if (taskId) await logTaskEvent(taskId, '🚀 Submitting final job application...');
        await submitBtn.click();
        await delay(3500, 5500);

        const proofShot = path.join(config.SCREENSHOTS_DIR, `proof_${Date.now()}.png`);
        await page.screenshot({ path: proofShot }).catch(() => {});
        const proofUrl = `http://localhost:5000/screenshots/${path.basename(proofShot)}`;

        result.success = true;
        result.message = 'Application submitted successfully!';
        result.screenshot = proofShot;
        result.screenshotUrl = proofUrl;

        await saveApplication({
          job_url: jobUrl,
          status: 'Applied',
          proof_screenshot: proofShot,
          screenshotUrl: proofUrl,
        });
        await logActivity('applier', '✅', `Submitted Easy Apply for ${jobUrl}`);
        if (taskId) await logTaskEvent(taskId, `🎉 ${result.message}`);

        // Push notification (Discord/Telegram)
        notifier.notifyJobApplied({
          jobTitle: answers.job_title || 'Full Stack Developer',
          company: answers.company || 'Employer',
          location: answers.current_city || 'Bengaluru, India',
          matchScore: 90,
          url: jobUrl
        }).catch(() => {});

        break;
      }

      // 10. Advance via Next or Review button
      const nextBtn = modal.locator('button:has-text("Next"), button[aria-label*="Continue to next step" i], button:has-text("Review"), button[aria-label*="Review your application" i]').first();
      if ((await nextBtn.count()) > 0) {
        await nextBtn.click();
        await delay(2000, 3200);
      } else {
        break;
      }
    }

    if (!result.success) {
      const pauseShot = path.join(config.SCREENSHOTS_DIR, `pause_step_${steps}_${Date.now()}.png`);
      await page.screenshot({ path: pauseShot }).catch(() => {});
      result.screenshot = pauseShot;
      result.screenshotUrl = `http://localhost:5000/screenshots/${path.basename(pauseShot)}`;
      result.message = `Paused at step ${steps} (custom question or verification required).`;
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
    }
  } catch (err) {
    result.message = `Apply error: ${err.message}`;
    if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
  } finally {
    await browser.close().catch(() => {});
  }

  return result;
}

class JobScoutAgent extends BaseAgent {
  constructor() {
    super('job-scout');
  }

  async execute(context, payload) {
    const keywords = payload.keywords || 'Full Stack Engineer';
    const location = payload.location || context.candidate.currentCity || 'Bengaluru';
    const maxJobs = payload.max_jobs || 12;
    const goal = payload.goal || context.candidate.headline || 'Full Stack Engineer';
    const easyApplyOnly = payload.easyApplyOnly !== false;
    const searchOptions = {
      datePosted: payload.datePosted || '',
      workplaceType: payload.workplaceType || '',
    };

    const jobs = await scoutJobs(keywords, location, maxJobs, goal, context.task.taskId, easyApplyOnly, searchOptions);
    return { count: jobs.length, jobs };
  }

  async recover(context, error) {
    const isTimeout = /timeout|navigation/i.test(error.message);
    return {
      recovered: false,
      retry: isTimeout,
      action: isTimeout ? 'RETRY_WITH_BACKOFF' : 'HALT',
      message: error.message,
    };
  }
}

class EasyApplyAgent extends BaseAgent {
  constructor() {
    super('easy-apply');
  }

  async execute(context, payload) {
    const jobUrl = payload.jobUrl || payload.job_url;
    const isApproved = payload.approved === true;
    const applied = await applyToJob(jobUrl, context.task.taskId, isApproved);
    return applied;
  }

  async recover(context, error) {
    // If submission failed during or after clicking submit, DO NOT blindly retry
    const isSubmissionAmbiguous = /submit|applied/i.test(error.message);
    return {
      recovered: false,
      retry: !isSubmissionAmbiguous,
      action: isSubmissionAmbiguous ? 'MANUAL_AUDIT_REQUIRED' : 'RETRY_STEP',
      message: error.message,
    };
  }
}

// Register agents in orchestrator registry
agentRegistry.register('SCOUT_JOBS', new JobScoutAgent());
agentRegistry.register('APPLY_JOB', new EasyApplyAgent());

module.exports = {
  scoutJobs,
  applyToJob,
  JobScoutAgent,
  EasyApplyAgent,
};

