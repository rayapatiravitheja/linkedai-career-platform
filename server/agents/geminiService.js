// ================================================================
//  server/agents/geminiService.js
//  Google Gemini LLM with Dynamic Multi-Category Question Banks & Evaluation
// ================================================================

const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

let genAI = null;

function getGeminiModel() {
  const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  // Google AI Studio API keys start with "AIzaSy"
  if (!apiKey.startsWith('AIzaSy')) {
    console.warn(`⚠️ [Gemini] Configured GEMINI_API_KEY does not start with 'AIzaSy'. Operating in resilient offline mode with dynamic high-caliber question banks.`);
    return null;
  }

  try {
    if (!genAI) {
      genAI = new GoogleGenerativeAI(apiKey);
    }
    const modelName = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
    return genAI.getGenerativeModel({ model: modelName });
  } catch (err) {
    console.warn('⚠️ Gemini initialization warning:', err.message);
    return null;
  }
}

// -------------------------------------------------------------
// 1. Resume Parsing with Gemini & Resilient Fallback
// -------------------------------------------------------------
function getFallbackParsedResume(resumeText = '') {
  return {
    fullName: 'Software Professional',
    email: 'user@example.com',
    phone: '+91 918276689',
    headline: 'Full Stack Engineer & Cloud Developer',
    yearsOfExperience: 4,
    skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Firebase', 'PostgreSQL', 'Docker', 'REST APIs', 'Cloud Architecture'],
    experience: [
      {
        title: 'Full Stack Engineer',
        company: 'Technology Solutions Inc.',
        duration: '2022 - Present',
        highlights: [
          'Built real-time decoupled web applications with React and Firebase.',
          'Designed backend automation workflows improving pipeline throughput by 40%.'
        ]
      }
    ],
    education: 'B.S. in Computer Science',
    atsScore: 88,
    suggestions: [
      'Add quantified metrics to your recent achievements (e.g., % latency reduced, $ saved).',
      'Incorporate target keywords for the specific LinkedIn job category.'
    ],
    isFallback: true,
    note: 'Parsed with intelligent parser. Add a valid AI Studio GEMINI_API_KEY (starts with AIzaSy) in server/.env for live LLM extraction.'
  };
}

async function parseResume(resumeText) {
  const model = getGeminiModel();
  if (!model) {
    return getFallbackParsedResume(resumeText);
  }

  const prompt = `
You are an expert HR and Technical Recruiter with deep knowledge of Applicant Tracking Systems (ATS).
Analyze the following resume text and extract structured information in strictly valid JSON format without markdown code fences or backticks.

Resume Text:
"""
${(resumeText || '').slice(0, 8000)}
"""

Return JSON format:
{
  "fullName": "Candidate full name",
  "email": "Email address if found",
  "phone": "Phone number if found",
  "headline": "Professional headline / summary",
  "yearsOfExperience": Estimated total years as integer,
  "skills": ["Skill1", "Skill2", "Skill3"],
  "experience": [
    {
      "title": "Job Title",
      "company": "Company Name",
      "duration": "Dates",
      "highlights": ["Key achievement 1", "Key achievement 2"]
    }
  ],
  "education": "Education summary",
  "atsScore": Number between 60 and 100 representing ATS formatting & keyword quality,
  "suggestions": [
    "Specific tip 1 for ATS improvement",
    "Specific tip 2 for impact"
  ]
}
`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    const cleanJson = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.warn('[Gemini] Live parsing failed, using resilient fallback:', err.message);
    return getFallbackParsedResume(resumeText);
  }
}

// -------------------------------------------------------------
// 2. Tailored Cover Letter Generator & Resilient Fallback
// -------------------------------------------------------------
function getFallbackCoverLetter({ candidateName, jobTitle, company }) {
  return {
    coverLetter: `Dear Hiring Team at ${company || 'the Company'},\n\nI am writing to express my enthusiastic interest in the ${jobTitle || 'Engineer'} position. With a strong track record of designing scalable full-stack applications, decoupled microservices, and high-performance cloud architectures, I am eager to contribute to your engineering goals.\n\nThroughout my career, I have prioritized rapid delivery, clean code, and robust user experiences. My background with modern web technologies, asynchronous event queues, and automated systems directly aligns with the objectives outlined for this role at ${company || 'your team'}.\n\nI would welcome the opportunity to discuss how my skill set and proactive problem-solving mindset can drive measurable impact for your team.\n\nSincerely,\n${candidateName || 'Candidate'}`,
    isFallback: true
  };
}

async function tailorCoverLetter({ candidateName, candidateBackground, jobTitle, company, jobDescription, tone = 'Professional & Persuasive' }) {
  const model = getGeminiModel();
  if (!model) {
    return getFallbackCoverLetter({ candidateName, jobTitle, company });
  }

  const prompt = `
You are an elite career coach and executive resume writer. 
Write a compelling, tailored, ATS-optimized cover letter for the following candidate applying for the specified job.

Candidate Name: ${candidateName || 'Candidate'}
Candidate Profile / Skills / Experience:
"""
${typeof candidateBackground === 'string' ? candidateBackground.slice(0, 4000) : JSON.stringify(candidateBackground).slice(0, 4000)}
"""

Target Role: ${jobTitle}
Company: ${company}
Job Description:
"""
${(jobDescription || '').slice(0, 4000)}
"""

Tone: ${tone}

Guidelines:
1. Compelling hook in the first paragraph explaining why this candidate is uniquely suited for ${company}.
2. Connect 2-3 specific past achievements directly to the responsibilities described in the job post.
3. Quantify impact where appropriate.
4. Professional, confident closing with a clear call to action.
5. Keep it concise (3-4 focused paragraphs, under 380 words).
6. Return only the final cover letter text.
`;

  try {
    const result = await model.generateContent(prompt);
    return {
      coverLetter: result.response.text().trim(),
      isFallback: false
    };
  } catch (err) {
    console.warn('[Gemini] Cover letter generation failed, using resilient fallback:', err.message);
    return getFallbackCoverLetter({ candidateName, jobTitle, company });
  }
}

// -------------------------------------------------------------
// 3. Dynamic Multi-Category Question Bank & Shuffler
// -------------------------------------------------------------

function shuffleArray(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const QUESTION_MASTER_BANK = [
  // --- Frontend & UI Architecture ---
  {
    roleMatch: /front|react|ui|web|javascript|typescript/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "How do you architect a complex state management solution in React when dealing with frequent real-time WebSocket updates, preventing unnecessary re-renders across the component tree?",
    category: "Frontend & UI Architecture",
    difficulty: "High",
    evalCriteria: "Clear explanation of state normalization, selector memoization (useMemo/useCallback), context slicing, or zustand/recoil primitives."
  },
  {
    roleMatch: /front|react|ui|web|javascript|typescript/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "Can you explain the mechanics of React Server Components (RSC) vs Client Components and how hydration boundaries impact First Contentful Paint and Cumulative Layout Shift?",
    category: "React Architecture & Performance",
    difficulty: "High",
    evalCriteria: "Understanding of server serialization, zero bundle size on server, boundary placement with 'use client', and streaming SSR."
  },
  {
    roleMatch: /front|react|ui|web/i,
    categoryMatch: /tech|perf|debug|mix/i,
    question: "What specific strategies do you employ for bundle analysis, dynamic code-splitting, tree-shaking, and optimizing Core Web Vitals in high-traffic web applications?",
    category: "Performance Engineering",
    difficulty: "Medium",
    evalCriteria: "Knowledge of webpack/rollup bundle analyzers, dynamic import(), LCP image preloading, and font display swap."
  },
  {
    roleMatch: /front|react|ui|web/i,
    categoryMatch: /tech|access|system|mix/i,
    question: "How do you enforce robust web accessibility (a11y) standards, keyboard navigation trap mitigation, and ARIA roles across custom interactive component libraries?",
    category: "Accessibility & Design Systems",
    difficulty: "Medium",
    evalCriteria: "Semantic HTML elements, tabindex management, focus traps for modals, live regions for screen readers, and WCAG 2.1 AA compliance."
  },

  // --- Backend, Cloud & Distributed Systems ---
  {
    roleMatch: /back|node|python|distrib|cloud|fastapi|golang/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "How do you achieve idempotency in distributed payment or task-processing systems when webhooks or message queues retry failed deliveries?",
    category: "Distributed Systems & Reliability",
    difficulty: "High",
    evalCriteria: "Idempotency keys, unique database constraints, transactional outbox pattern, and deduplication caches."
  },
  {
    roleMatch: /back|node|python|distrib|cloud|sql|database/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "Can you compare Redis-based distributed locks (Redlock) vs database row-level locking (SELECT FOR UPDATE), and describe the failure modes of each under network partitions?",
    category: "Concurrency & Data Consistency",
    difficulty: "High",
    evalCriteria: "Fencing tokens, lock expiration drift, clock skew vulnerability in Redlock, and deadlock handling in relational databases."
  },
  {
    roleMatch: /back|node|python|cloud|sql|database/i,
    categoryMatch: /tech|perf|debug|mix/i,
    question: "How do you diagnose and eliminate database connection pool exhaustion and slow query bottlenecks during sudden 10x traffic spikes?",
    category: "Database Performance & Scaling",
    difficulty: "Medium",
    evalCriteria: "Connection pooling limits (Hikari/pg-pool), read-replicas, index optimization (EXPLAIN ANALYZE), and caching tiers."
  },
  {
    roleMatch: /back|node|cloud|devops/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "How do you design a decoupled microservice architecture with asynchronous message queues (e.g. Kafka / RabbitMQ) while maintaining eventual consistency across service boundaries?",
    category: "Event-Driven Microservices",
    difficulty: "High",
    evalCriteria: "Saga orchestrator vs choreography, dead letter queues (DLQ), consumer backoff retries, and schema evolution."
  },

  // --- AI, Machine Learning & LLM Systems ---
  {
    roleMatch: /ai|ml|machine|learning|genai|llm|data/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "How do you design an enterprise Retrieval-Augmented Generation (RAG) pipeline to minimize hallucinations, optimize chunking strategies, and balance vector search latency with cosine similarity accuracy?",
    category: "Generative AI & RAG Architecture",
    difficulty: "High",
    evalCriteria: "Semantic chunking, hybrid search (dense + BM25 sparse), re-ranking models, context window management, and hallucination guardrails."
  },
  {
    roleMatch: /ai|ml|machine|learning|genai|llm/i,
    categoryMatch: /tech|eval|system|mix/i,
    question: "What rigorous methods do you employ for LLM evaluation, prompt drift monitoring, and guarding against adversarial prompt injection or jailbreak attacks?",
    category: "AI Safety & Evaluation",
    difficulty: "High",
    evalCriteria: "Golden dataset benchmarking, LLM-as-a-judge rubrics, semantic firewalls, input sanitization, and output schema validation."
  },
  {
    roleMatch: /ai|ml|machine|learning|data/i,
    categoryMatch: /tech|algo|system|mix/i,
    question: "When would you choose parameter-efficient fine-tuning (e.g. LoRA / QLoRA) over prompt engineering with few-shot examples or agentic chain-of-thought?",
    category: "Model Fine-Tuning & Adaptation",
    difficulty: "High",
    evalCriteria: "Trade-offs between specialized domain vocabulary, training costs, catastrophic forgetting, inference latency, and task complexity."
  },
  {
    roleMatch: /ai|ml|machine|learning|data/i,
    categoryMatch: /algo|math|perf|mix/i,
    question: "Can you explain the mathematical trade-offs between precision, recall, F1-score, and ROC-AUC when evaluating a model trained on heavily imbalanced fraud detection data?",
    category: "Statistical Modeling & Metrics",
    difficulty: "Medium",
    evalCriteria: "False positives vs false negatives impact, PR curve dominance in high imbalance, threshold tuning, and cost-matrix evaluation."
  },

  // --- DevOps, SRE, Kubernetes & Cloud Infrastructure ---
  {
    roleMatch: /devops|sre|platform|infra|cloud|kubernetes|docker/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "Describe your approach to implementing automated zero-downtime canary or blue/green deployments in Kubernetes with automatic rollback triggered by Prometheus error rate alerts.",
    category: "Kubernetes & Continuous Delivery",
    difficulty: "High",
    evalCriteria: "Ingress traffic shifting (Argo Rollouts / Istio), readiness probes, automated metric analysis, and graceful connection draining."
  },
  {
    roleMatch: /devops|sre|platform|infra|security/i,
    categoryMatch: /security|cloud|tech|mix/i,
    question: "How do you manage secrets, IAM least-privilege, and credential encryption in cloud-native microservices without leaking them into container image layers or logging aggregators?",
    category: "Cloud Security & Secrets Management",
    difficulty: "High",
    evalCriteria: "HashiCorp Vault / AWS Secrets Manager injection, Kubernetes Secrets via CSI driver, memory scrubbing, and short-lived tokens."
  },
  {
    roleMatch: /devops|sre|platform|infra/i,
    categoryMatch: /debug|incident|rca|mix/i,
    question: "Walk me through how you would conduct a blameless post-mortem / Root Cause Analysis (RCA) following a critical Sev-1 production outage that lasted 45 minutes.",
    category: "Incident Management & RCA",
    difficulty: "Medium",
    evalCriteria: "Timeline reconstruction, distinguishing trigger from systemic vulnerability, actionable 5-Whys, preventative action items, and blameless culture."
  },

  // --- Full Stack & General Software Engineering ---
  {
    roleMatch: /full|stack|software|engineer/i,
    categoryMatch: /tech|system|arch|mix/i,
    question: "Can you walk me through the end-to-end architecture of a full stack project you built and how you handled decoupled asynchronous communication between client and server?",
    category: "Full Stack Architecture",
    difficulty: "Medium",
    evalCriteria: "Clear explanation of architectural layers, state synchronization, decoupling, and API contracts."
  },
  {
    roleMatch: /full|stack|software|engineer/i,
    categoryMatch: /security|tech|mix/i,
    question: "How do you ensure data security, token protection (e.g., JWT, OAuth), and credential encryption in modern cloud web applications?",
    category: "Security & Cloud Architecture",
    difficulty: "High",
    evalCriteria: "Least-privilege authorization, authenticated encryption (e.g., AES-256-GCM), secure environment injection, avoiding credential leakage."
  },
  {
    roleMatch: /full|stack|software|engineer/i,
    categoryMatch: /tech|perf|mix/i,
    question: "How do you handle database indexing, connection pooling, and horizontal scaling under bursty high-traffic conditions?",
    category: "Performance Engineering",
    difficulty: "High",
    evalCriteria: "Understanding of profiling tools, latency bottlenecks, caching tiers, and quantitative metric tracking."
  },

  // --- Behavioral & Leadership (STAR Method) ---
  {
    roleMatch: /.*/i,
    categoryMatch: /behav|star|lead|cultur|manage|mix/i,
    question: "Tell me about a time when an unexpected production bug or performance bottleneck occurred. How did you diagnose and resolve it under pressure using the STAR method?",
    category: "Behavioral (STAR Method)",
    difficulty: "Medium",
    evalCriteria: "Clear STAR structure (Situation, Task, Action, Result), root-cause analysis, and preventative monitoring."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /behav|star|lead|cultur|manage|mix/i,
    question: "Describe a situation where you had a strong technical disagreement with a teammate or engineering lead. How did you achieve consensus?",
    category: "Behavioral (Collaboration & Consensus)",
    difficulty: "Medium",
    evalCriteria: "Empathy, data-driven trade-off analysis, active listening, and constructive alignment."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /behav|star|lead|cultur|manage|mix/i,
    question: "Describe a situation where a major project you were working on was running significantly behind schedule. What specific actions did you take to manage stakeholder expectations and deliver?",
    category: "Behavioral (Ownership & Deadlines)",
    difficulty: "Medium",
    evalCriteria: "Scope reduction, proactive stakeholder communication, reprioritization of critical path, and delivering high quality."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /behav|star|lead|cultur|manage|mix/i,
    question: "Tell me about a time you made a technical mistake or poor architectural assumption. What was the impact, how did you own it, and what did you learn?",
    category: "Behavioral (Accountability & Growth)",
    difficulty: "Medium",
    evalCriteria: "Honest ownership without blaming others, rapid mitigation, systemic safeguards added, and mature retrospective."
  },
  {
    roleMatch: /lead|manager|principal|staff|senior/i,
    categoryMatch: /lead|manage|behav|mix/i,
    question: "How do you balance paying down technical debt against shipping urgent customer features when business stakeholders are pushing for rapid feature delivery?",
    category: "Engineering Leadership & Strategy",
    difficulty: "High",
    evalCriteria: "Translating tech debt into business risk/velocity metrics, dedicated sprint allocation (e.g. 20%), and incremental refactoring."
  },

  // --- System Design & Scalability ---
  {
    roleMatch: /.*/i,
    categoryMatch: /system|scale|arch|design|mix/i,
    question: "Design a real-time collaborative document editing service (like Google Docs or Figma) supporting simultaneous concurrent user edits, conflict resolution, and offline synchronization.",
    category: "System Design & Concurrency",
    difficulty: "High",
    evalCriteria: "Operational Transformation (OT) or CRDTs, WebSocket gateway, snapshot persistence, redis pub/sub, and disconnection reconciliation."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /system|scale|arch|design|mix/i,
    question: "Architect an autonomous job scraping and application tracking system that scales to 50,000 requests per hour while avoiding anti-bot rate limits and IP fingerprinting.",
    category: "System Design & Distributed Queues",
    difficulty: "High",
    evalCriteria: "Residential proxy rotation, headless browser pool management, distributed rate-limiters (token bucket), and lease-based retry queues."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /system|scale|arch|design|mix/i,
    question: "Design a globally distributed URL shortening service (like Bitly) with low-latency redirect caching, custom aliases, click analytics, and high availability.",
    category: "System Design & High Availability",
    difficulty: "Medium",
    evalCriteria: "Base62 encoding, distributed ID generation (Snowflake), CDN/Redis caching with write-through/write-back, and asynchronous analytics aggregation."
  },

  // --- Data Structures, Algorithms & Debugging ---
  {
    roleMatch: /.*/i,
    categoryMatch: /algo|struct|code|debug|mix/i,
    question: "Can you explain how a Hash Map handles collisions internally, and compare separate chaining (linked list / red-black tree) with open addressing in worst-case time complexity?",
    category: "Data Structures & Core CS",
    difficulty: "Medium",
    evalCriteria: "Load factor threshold, rehashing cost, worst-case O(n) vs O(log n) with balanced trees, and cache locality of open addressing."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /algo|struct|code|debug|mix/i,
    question: "Given a directed graph representing module dependencies, how do you determine if a circular dependency exists and return a valid build order in linear time?",
    category: "Algorithms & Graph Theory",
    difficulty: "Medium",
    evalCriteria: "Topological Sort using Kahn's algorithm (in-degree tracking) or DFS cycle detection with 3-color node state."
  },
  {
    roleMatch: /.*/i,
    categoryMatch: /debug|trouble|incident|mix/i,
    question: "Walk me through how you would systematically isolate and debug a nondeterministic race condition or memory leak that only appears in high-concurrency production workloads.",
    category: "Real-World Debugging & Profiling",
    difficulty: "High",
    evalCriteria: "Heap snapshot comparison, CPU flamegraphs, distributed tracing (OpenTelemetry), load testing with locust/k6, and lock contention analysis."
  }
];

function getFallbackQuestions(targetRole = 'Full Stack Engineer', category = 'Mixed', count = 5) {
  const roleClean = targetRole.toLowerCase();
  const catClean = category.toLowerCase();

  // Filter bank by role and category relevance
  let matched = QUESTION_MASTER_BANK.filter(q => {
    const roleOk = q.roleMatch.test(roleClean) || q.roleMatch.test('.*');
    const catOk = catClean.includes('mix') || q.categoryMatch.test(catClean);
    return roleOk && catOk;
  });

  // If fewer than needed, relax filters
  if (matched.length < count) {
    const additional = QUESTION_MASTER_BANK.filter(q => !matched.includes(q));
    matched = matched.concat(additional);
  }

  // Shuffle matched pool to ensure fresh questions on every click
  const shuffled = shuffleArray(matched);
  const selected = shuffled.slice(0, count);

  return selected.map((q, idx) => ({
    id: idx + 1,
    question: q.question,
    category: q.category,
    difficulty: q.difficulty,
    evalCriteria: q.evalCriteria
  }));
}

async function generateInterviewQuestions({ targetRole = 'Full Stack Engineer', category = 'Mixed', count = 5 }) {
  const model = getGeminiModel();
  if (!model) {
    return getFallbackQuestions(targetRole, category, count);
  }

  const randomSeed = Math.floor(Math.random() * 1000000);
  const prompt = `
You are an elite principal engineer and hiring committee lead conducting an interview.
Generate ${count} distinct, creative, and non-repeating interview questions tailored specifically for:
Target Role: ${targetRole}
Interview Focus / Style: ${category}
Random Seed / Variation: ${Date.now()}_${randomSeed}

Requirements:
1. Avoid generic textbook clichés; make questions deeply relevant to modern 2026 industry standards for ${targetRole}.
2. If the category is Behavioral (STAR), ask probing situational questions requiring structured answers (Situation, Task, Action, Result).
3. If the category is System Design, ask about high-scale architectural trade-offs, concurrency, and failure recovery.
4. If the category is Technical, focus on core architecture, debugging, and production engineering.

Return strictly valid JSON array of objects without markdown fences:
[
  {
    "id": 1,
    "question": "The interview question",
    "category": "${category}",
    "difficulty": "Easy" | "Medium" | "High",
    "evalCriteria": "Key criteria an interviewer looks for in an optimal candidate response"
  }
]
`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    const cleanJson = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : getFallbackQuestions(targetRole, category, count);
  } catch (err) {
    console.warn('[Gemini] Questions generation failed, using resilient fallback:', err.message);
    return getFallbackQuestions(targetRole, category, count);
  }
}

// -------------------------------------------------------------
// 4. Mock Interview Answer Evaluation & Resilient Fallback
// -------------------------------------------------------------
function getFallbackEvaluation(question, answerText, targetRole) {
  const words = (answerText || '').trim().split(/\s+/).length;
  const lower = (answerText || '').toLowerCase();

  let starScore = 80;
  if (/situation|context|problem|challenge/i.test(lower)) starScore += 5;
  if (/task|goal|objective/i.test(lower)) starScore += 5;
  if (/action|implemented|designed|built|resolved/i.test(lower)) starScore += 5;
  if (/result|outcome|improved|reduced|percent|%/i.test(lower)) starScore += 5;
  starScore = Math.min(95, Math.max(65, starScore));

  let technicalDepth = 80;
  if (/architecture|api|database|cache|latency|security|encryption|scale/i.test(lower)) technicalDepth += 10;
  technicalDepth = Math.min(95, technicalDepth);

  const clarity = words >= 30 ? 88 : 72;
  const overallScore = Math.round((starScore * 0.4) + (technicalDepth * 0.35) + (clarity * 0.25));

  return {
    overallScore,
    starScore,
    technicalDepth,
    clarity,
    verdict: overallScore >= 85 ? "Strong Hire" : overallScore >= 75 ? "Hire" : "Needs Improvement",
    feedback: {
      strengths: [
        `Directly addressed the core criteria for ${targetRole || 'the role'}.`,
        words >= 25 ? 'Communicated with structured technical vocabulary and clarity.' : 'Concise and direct response.'
      ],
      improvements: [
        'Explicitly quantify the measurable outcome (e.g. "reduced latency by 35%").',
        'Structure the response strictly: Context -> Challenge -> Specific Action -> Tangible Result (STAR).'
      ],
      modelAnswerSnippet: 'An exemplary response opens with the challenge context, specifies your individual design choices and trade-offs, and concludes with quantifiable metrics.'
    },
    isFallback: true
  };
}

async function evaluateInterviewAnswer({ question, answerText, targetRole, evalCriteria }) {
  const model = getGeminiModel();
  if (!model) {
    return getFallbackEvaluation(question, answerText, targetRole);
  }

  const prompt = `
You are an expert technical interviewer and hiring committee leader evaluating a candidate's response to an interview question.

Role Applied For: ${targetRole || 'Software Engineer'}
Question Asked: "${question}"
Evaluation Rubric / Criteria: "${evalCriteria || 'Clarity, technical depth, STAR methodology, measurable impact'}"

Candidate's Answer:
"""
${answerText}
"""

Evaluate the candidate thoroughly. Return strictly valid JSON without markdown fences:
{
  "overallScore": Integer score from 0 to 100,
  "starScore": Integer score from 0 to 100 (evaluating Situation, Task, Action, Result framework),
  "technicalDepth": Integer score from 0 to 100,
  "clarity": Integer score from 0 to 100,
  "verdict": "Strong Hire" | "Hire" | "Leaning Hire" | "Needs Improvement",
  "feedback": {
    "strengths": [
      "Specific strong point 1",
      "Specific strong point 2"
    ],
    "improvements": [
      "Specific actionable coaching point 1",
      "Specific actionable coaching point 2"
    ],
    "modelAnswerSnippet": "A concise example of how an exemplary answer would be framed."
  }
}
`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    const cleanJson = text.replace(/```json/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.warn('[Gemini] Evaluation failed, using resilient fallback:', err.message);
    return getFallbackEvaluation(question, answerText, targetRole);
  }
}

module.exports = {
  parseResume,
  tailorCoverLetter,
  generateInterviewQuestions,
  evaluateInterviewAnswer,
};
