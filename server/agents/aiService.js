// ================================================================
//  worker/agents/aiService.js
//  Unified AI logic for job scoring, connection notes, and posts
// ================================================================

const axios = require('axios');
const config = require('../config');

async function callGroq(systemPrompt, userPrompt, maxTokens = 500) {
  if (!config.GROQ_API_KEY) throw new Error('GROQ_API_KEY not configured');
  const res = await axios.post(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      model: 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature: 0.7,
    },
    {
      headers: {
        Authorization: `Bearer ${config.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 25000,
    }
  );
  return res.data?.choices?.[0]?.message?.content?.trim() || '';
}

/**
 * Explainable Multi-Factor Matching Algorithm:
 * S = 0.40 * S_skills + 0.30 * S_experience + 0.15 * S_workplace + 0.15 * S_title
 */
async function scoreJob(title, company, description = '', goal = 'Full Stack Engineer', candidateProfile = {}, feedbackSignals = {}) {
  const combinedText = `${title} ${company} ${description}`.toLowerCase();
  
  // 1. Skills Sub-Score (40% weight)
  const candidateSkills = (candidateProfile.skills || 'React, Node.js, TypeScript, Python, Firebase, PostgreSQL, Docker')
    .toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  let matchedSkillsCount = 0;
  for (const skill of candidateSkills) {
    if (combinedText.includes(skill)) matchedSkillsCount++;
  }
  const skillsScore = candidateSkills.length > 0 
    ? Math.min(100, Math.round(55 + (matchedSkillsCount / Math.max(1, candidateSkills.length * 0.3)) * 45))
    : 80;

  // 2. Experience Sub-Score (30% weight)
  const candidateExp = parseInt(candidateProfile.years_experience || '3', 10);
  let expScore = 85;
  if (/senior|lead|principal|staff/i.test(title)) {
    expScore = candidateExp >= 4 ? 90 : 70;
  } else if (/junior|entry|intern/i.test(title)) {
    expScore = candidateExp <= 2 ? 95 : 75;
  } else {
    expScore = 85;
  }

  // 3. Workplace Sub-Score (15% weight)
  let workplaceScore = 85;
  if (/remote/i.test(combinedText)) workplaceScore = 95;
  else if (/hybrid/i.test(combinedText)) workplaceScore = 90;
  else if (/on-site/i.test(combinedText)) workplaceScore = 80;

  // 4. Title Alignment Sub-Score (15% weight)
  let titleScore = 75;
  const goalWords = goal.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  let goalMatches = 0;
  for (const w of goalWords) {
    if (title.toLowerCase().includes(w)) goalMatches++;
  }
  titleScore = Math.min(100, 70 + (goalMatches * 15));

  // 5. Learned Preference Adjustment from User Thumbs-Up / Thumbs-Down Feedback
  let feedbackDelta = 0;
  const compLower = (company || '').toLowerCase().trim();
  const titleLower = (title || '').toLowerCase();
  if (feedbackSignals.dislikedCompanies?.has(compLower)) {
    feedbackDelta -= 14;
  }
  if (feedbackSignals.likedKeywords?.length) {
    const hits = feedbackSignals.likedKeywords.filter(kw => titleLower.includes(kw)).length;
    feedbackDelta += Math.min(8, hits * 4);
  }
  if (feedbackSignals.dislikedKeywords?.length) {
    const misses = feedbackSignals.dislikedKeywords.filter(kw => titleLower.includes(kw)).length;
    feedbackDelta -= Math.min(10, misses * 5);
  }

  // Multi-factor weighted score
  const finalScore = Math.round(
    0.40 * skillsScore +
    0.30 * expScore +
    0.15 * workplaceScore +
    0.15 * titleScore +
    feedbackDelta
  );

  return {
    score: Math.max(45, Math.min(99, finalScore)),
    reason: `Multi-factor match: ${skillsScore}% skills, ${expScore}% seniority alignment${feedbackDelta !== 0 ? ` (${feedbackDelta > 0 ? '+' : ''}${feedbackDelta} feedback tuning)` : ''}.`,
    breakdown: {
      skills: skillsScore,
      experience: expScore,
      workplace: workplaceScore,
      title: titleScore,
    }
  };
}

async function generateConnectionNote(name, headline, goal = '', tone = 'direct', candidateSummary = '') {
  const firstName = (name || '').split(' ')[0] || 'there';
  const cleanHeadline = (headline || '').split('\n')[0].replace(/•.*$/, '').trim();
  const candidateContext = (candidateSummary || '').trim() || 'Senior Full Stack Engineer (React, Node.js, Python, Cloud)';

  // Try Google Gemini LLM first if configured
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    if (apiKey && apiKey.startsWith('AIzaSy')) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

      let toneInstruction = 'Direct & professional: mention their recruiting work and my background.';
      if (tone === 'warm') {
        toneInstruction = 'Warm & collegial: compliment their hiring insights and journey, wanting to connect.';
      } else if (tone === 'referral') {
        toneInstruction = 'Referral/opportunity inquiry: interested in open software engineering positions they represent.';
      }

      const prompt = `Write a personalized LinkedIn connection invitation note for:
Recipient: ${firstName} (${cleanHeadline})
My profile highlights: ${candidateContext.slice(0, 220)}
Goal: ${goal || 'Connect with tech recruiter'}
Tone: ${toneInstruction}

CRITICAL RULES:
1. Total length MUST be STRICTLY UNDER 190 CHARACTERS.
2. Output ONLY the raw message text. No quotation marks, no emojis, no hashtags.`;

      const res = await model.generateContent(prompt);
      const text = res.response.text().trim().replace(/^["']|["']$/g, '');
      if (text && text.length > 20 && text.length <= 195) {
        return text;
      }
    }
  } catch (_) {}

  // Try Groq as secondary LLM
  try {
    const system = 'Write a genuine, non-salesy LinkedIn connection request note strictly under 180 characters. Output ONLY the note text.';
    const user = `Connecting with: ${name} (${headline})\nMy background: ${candidateContext.slice(0, 180)}\nGoal: ${goal || 'Exchange insights'}\nTone: ${tone}`;
    const groqNote = await callGroq(system, user, 60);
    const cleaned = groqNote.trim().replace(/^["']|["']$/g, '');
    if (cleaned && cleaned.length > 20 && cleaned.length <= 195) {
      return cleaned;
    }
  } catch (_) {}

  // Bulletproof fallback templates strictly <= 190 characters
  if (tone === 'referral') {
    const note = `Hi ${firstName}, saw your talent work in tech. As a Full Stack Engineer (React/Node), I'd love to connect regarding future engineering opportunities!`;
    return note.slice(0, 195);
  } else if (tone === 'warm') {
    const note = `Hi ${firstName}, really inspired by your talent leadership at ${cleanHeadline.slice(0, 25)}. Would love to connect and follow your updates!`;
    return note.slice(0, 195);
  } else {
    const note = `Hi ${firstName}, came across your recruiting profile. As a Full Stack Engineer, I'd love to connect and exchange industry insights!`;
    return note.slice(0, 195);
  }
}

async function generatePost(topic, tone = 'Thought Leader') {
  // 1. Try Gemini LLM first
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const prompt = `You are an elite LinkedIn content strategist. Write a high-converting post about:
Topic: ${topic}
Tone: ${tone}

Format rules:
1. Gripping 1-line hook.
2. Clean line breaks (1-2 sentences per line for readability).
3. 3 concise high-impact takeaways.
4. An engaging question/CTA at the end.
5. Exactly 3-4 relevant hashtags.
6. Maximum 1200 characters.`;

      const res = await model.generateContent(prompt);
      const text = res.response.text().trim();
      if (text && text.length > 50) return text;
    }
  } catch (_) {}

  // 2. Try Groq secondary
  const system = 'You are an elite LinkedIn content strategist. Write a high-converting post with a gripping 1-line hook, clean line breaks (1-2 sentences per line), 3 concise takeaways, a question/CTA, and exactly 3 hashtags. Max 1200 characters.';
  const user = `Topic: ${topic}\nTone: ${tone}`;
  try {
    return await callGroq(system, user, 650);
  } catch (_) {
    return `Most developers misunderstand ${topic}.\n\nOver the past year, I realized 3 critical principles that changed how our team builds:\n\n1. Systems beat willpower every single time.\n2. Compounding consistency outperforms periodic sprints.\n3. Building autonomous agent loops in public creates unfair advantages.\n\nWhat has been your biggest takeaway with ${topic} recently?\n\n#SoftwareEngineering #AI #TechLeadership #CareerGrowth`;
  }
}

async function generateVisualPrompt(topic, postText = '') {
  // 1. Try Gemini LLM first
  try {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      const prompt = `Turn this LinkedIn topic into a concise (max 25 words) prompt for a modern 3D tech illustration or professional landscape banner.
Topic: ${topic}
Context: ${postText.slice(0, 200)}

Rules:
- Deep navy, electric cyan, and purple glassmorphism aesthetic.
- Modern minimalist 3D isometric perspective.
- NO text, letters, or words inside the image.
- Output ONLY the prompt text.`;

      const res = await model.generateContent(prompt);
      const text = res.response.text().trim().replace(/^["']|["']$/g, '');
      if (text && text.length > 10) return text;
    }
  } catch (_) {}

  // 2. Try Groq secondary
  const system = 'Turn this LinkedIn topic into a concise (max 30 words) prompt for a modern 3D tech illustration or professional graphic. No text inside the image. Output ONLY the prompt.';
  const user = `Topic: ${topic}\nPost: ${postText.slice(0, 300)}`;
  try {
    return await callGroq(system, user, 60);
  } catch (_) {
    return `Modern minimalist 3D tech illustration of ${topic || 'future technology'}, isometric perspective, deep navy and electric cyan palette, 8k render`;
  }
}

module.exports = {
  scoreJob,
  generateConnectionNote,
  generatePost,
  generateVisualPrompt,
};

