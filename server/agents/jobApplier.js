// ================================================================
//  worker/agents/jobApplier.js
//  LinkedIn Easy Apply Automation Engine
// ================================================================

const path = require('path');
const fs = require('fs');
const config = require('../config');
const { getBrowserAndPage, delay } = require('./linkedinAuth');
const { scoreJob } = require('./aiService');
const { saveJob, saveApplication, getAnswerBank, logTaskEvent, logActivity } = require('../firebase/admin');
const { BaseAgent } = require('../orchestrator/BaseAgent');
const { agentRegistry } = require('../orchestrator/AgentRegistry');
const { notifier } = require('../utils/notifier');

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
  if (clean.includes('remote')) {
    return { location: '', isRemote: true };
  }
  for (const [key, mapping] of Object.entries(LOCATION_GEO_MAP)) {
    if (clean === key || clean.includes(key) || key.includes(clean)) {
      return mapping;
    }
  }
  return { location: inputLocation };
}

function buildLinkedInJobSearchUrl(keywords, locationInput, easyApplyOnly = true) {
  const resolved = resolveLocation(locationInput);
  let base = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}`;
  if (resolved.location) {
    base += `&location=${encodeURIComponent(resolved.location)}`;
  }
  if (resolved.geoId) {
    base += `&geoId=${resolved.geoId}`;
  }
  if (resolved.isRemote) {
    base += `&f_WT=2`;
  }
  if (easyApplyOnly) {
    base += `&f_AL=true`;
  }
  base += `&sortBy=DD`;
  return { url: base, resolved };
}

async function scoutJobs(keywords, location = 'Bengaluru', maxJobs = 15, goal = 'Software Engineer', taskId = null, easyApplyOnly = true) {
  const { browser, page } = await getBrowserAndPage(false);
  const found = [];

  try {
    const { url, resolved } = buildLinkedInJobSearchUrl(keywords, location, easyApplyOnly);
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
        const fit = await scoreJob(job.title, job.company, `${job.title} at ${job.company}`, goal);

        const jobRecord = {
          id: job.id,
          title: job.title,
          company: job.company,
          location: job.location || displayLocation,
          link: job.link,
          score: fit.score,
          match_reason: fit.reason,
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

async function applyToJob(jobUrl, taskId = null) {
  const { browser, page } = await getBrowserAndPage(false);
  const answers = await getAnswerBank();
  let result = { success: false, message: '', screenshot: '' };

  try {
    if (taskId) await logTaskEvent(taskId, `📍 Opening job: ${jobUrl}`);
    console.log(`[JobApplier] Opening: ${jobUrl}`);

    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await delay(2500, 4000);

    const applyBtn = await page.$('button.jobs-apply-button, button:has-text("Easy Apply"), [aria-label*="Easy Apply"]');
    if (!applyBtn) {
      result.message = 'Easy Apply button not found (already applied or external).';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
      return result;
    }

    await applyBtn.click();
    await delay(1800, 2500);

    // Multi-step modal loop
    let steps = 0;
    while (steps < 10) {
      steps++;
      if (taskId) await logTaskEvent(taskId, `📝 Completing modal step ${steps}...`);

      // 1. Phone number
      const phoneIn = await page.$('input[id*="phoneNumber"], input[type="tel"]');
      if (phoneIn) {
        const val = await phoneIn.inputValue();
        if (!val && answers.phone) await phoneIn.fill(answers.phone);
      }

      // 2. Numeric inputs (Years of experience)
      const numInputs = await page.$$('input[type="number"], input[id*="numeric"]');
      for (const num of numInputs) {
        const val = await num.inputValue();
        if (!val) await num.fill(answers.years_experience || '3');
      }

      // 3. Radio buttons
      const radios = await page.$$('input[type="radio"]');
      for (const r of radios) {
        const rId = await r.getAttribute('id');
        if (rId) {
          const lbl = await page.$(`label[for="${rId}"]`);
          if (lbl) {
            const txt = (await lbl.innerText()).toLowerCase();
            if (txt.includes('yes') && !(await r.isChecked())) {
              await lbl.click();
              break;
            }
          }
        }
      }

      // 4. City autocomplete
      const cityIn = await page.$('input[id*="city"], input[aria-label*="City"]');
      if (cityIn) {
        const val = await cityIn.inputValue();
        if (!val) {
          let targetCity = answers.current_city || 'Bengaluru';
          if (targetCity.toLowerCase().includes('bangalore') || targetCity.toLowerCase().includes('bengaluru')) {
            targetCity = 'Bengaluru';
          }
          await cityIn.fill(targetCity);
          await delay(800, 1200);
          const opt = await page.$('.basic-typeahead__selectable-list li, [role="option"]');
          if (opt) await opt.click();
        }
      }

      // 5. Resume upload (if required on modal)
      const fileInput = await page.$('input[type="file"]');
      if (fileInput && fs.existsSync(config.RESUMES_DIR)) {
        const resumeFiles = fs.readdirSync(config.RESUMES_DIR).filter(f => /\.(pdf|docx|doc)$/i.test(f));
        if (resumeFiles.length > 0) {
          const resumePath = path.join(config.RESUMES_DIR, resumeFiles[0]);
          try {
            await fileInput.setInputFiles(resumePath);
            if (taskId) await logTaskEvent(taskId, `📄 Attached resume file: ${resumeFiles[0]}`);
            await delay(1000, 1800);
          } catch (e) {
            console.warn('[JobApplier] Could not attach resume:', e.message);
          }
        }
      }

      // 6. Check for Submit button
      const submitBtn = await page.$('button[aria-label*="Submit application"], button:has-text("Submit application")');
      if (submitBtn) {
        const shotPath = path.join(config.SCREENSHOTS_DIR, `proof_${Date.now()}.png`);
        await page.screenshot({ path: shotPath }).catch(() => {});
        result.screenshot = shotPath;

        await submitBtn.click();
        await delay(3000, 5000);
        result.success = true;
        result.message = 'Application submitted successfully!';

        await saveApplication({
          job_url: jobUrl,
          status: 'APPLIED',
          proof_screenshot: shotPath,
        });
        await logActivity('applier', '✅', `Submitted Easy Apply for ${jobUrl}`);
        if (taskId) await logTaskEvent(taskId, `🎉 ${result.message}`);

        // Dispatch instant push notification (Discord/Telegram)
        notifier.notifyJobApplied({
          jobTitle: answers.job_title || 'LinkedIn Job',
          company: answers.company || 'Employer',
          location: answers.current_city || 'India',
          matchScore: 90,
          url: jobUrl
        }).catch(() => {});

        break;
      }

      // Check for Next / Review
      const nextBtn = await page.$('button[aria-label*="Continue to next step"], button:has-text("Next"), button[aria-label*="Review"], button:has-text("Review")');
      if (nextBtn) {
        await nextBtn.click();
        await delay(1800, 2500);
      } else {
        break;
      }
    }

    if (!result.success) {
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

    const jobs = await scoutJobs(keywords, location, maxJobs, goal, context.task.taskId, easyApplyOnly);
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
    const applied = await applyToJob(jobUrl, context.task.taskId);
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

