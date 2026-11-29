// ================================================================
//  server/agents/geminiService.js
//  Google Gemini LLM with Dynamic Multi-Category Question Banks & Evaluation
// ================================================================

const fs = require('fs');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');
const { db } = require('../firebase/admin');
const {
  AIQuestionsOutputSchema,
  AIFollowUpOutputSchema,
  AIReportOutputSchema,
} = require('../middleware/validate');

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
// 1. Resume Parsing with Gemini & Dynamic Resilient Extractor
// -------------------------------------------------------------
function getFallbackParsedResume(resumeText = '') {
  const text = (resumeText || '').trim();
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Extract Email
  const emailMatch = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  const email = emailMatch ? emailMatch[0] : 'candidate@example.com';

  // Extract Phone
  const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  const phone = phoneMatch ? phoneMatch[0] : '+1 (555) 019-2834';

  // Extract Name (First line or header)
  let fullName = 'Software Professional';
  if (lines.length > 0) {
    const candidateNameLine = lines[0].replace(/resume|curriculum vitae|cv/i, '').trim();
    if (candidateNameLine && candidateNameLine.length < 40 && !candidateNameLine.includes('@')) {
      fullName = candidateNameLine;
    }
  }

  // Extract Skills matching dictionary
  const TECH_SKILLS = [
    'React', 'TypeScript', 'JavaScript', 'Node.js', 'Python', 'Go', 'Golang', 'Java', 'C++', 'Rust',
    'HTML', 'CSS', 'Tailwind', 'Next.js', 'Redux', 'GraphQL', 'REST APIs', 'SQL', 'PostgreSQL',
    'MySQL', 'MongoDB', 'Redis', 'Firebase', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure',
    'CI/CD', 'Git', 'Linux', 'Microservices', 'Distributed Systems', 'Kafka', 'RabbitMQ',
    'Playwright', 'Jest', 'Cypress', 'FastAPI', 'Express', 'Django', 'Flask', 'System Design'
  ];

  const matchedSkills = [];
  const textLower = text.toLowerCase();
  for (const skill of TECH_SKILLS) {
    const regex = new RegExp(`\\b${skill.toLowerCase().replace('+', '\\+')}\\b`, 'i');
    if (regex.test(textLower)) {
      matchedSkills.push(skill);
    }
  }

  const finalSkills = matchedSkills.length > 0 ? matchedSkills : ['React', 'TypeScript', 'Node.js', 'Python', 'Firebase', 'PostgreSQL', 'Docker', 'REST APIs'];

  // Extract Years of Experience
  const expMatch = text.match(/(\d+)\+?\s*(?:years|yrs)\b/i);
  const yearsOfExperience = expMatch ? parseInt(expMatch[1], 10) : 4;

  // Derive Headline
  let headline = `${finalSkills.slice(0, 3).join(' / ')} Engineer`;
  if (/full\s*stack/i.test(text)) headline = 'Senior Full Stack Engineer & Cloud Architect';
  else if (/backend/i.test(text)) headline = 'Backend Systems & Distributed Cloud Engineer';
  else if (/frontend/i.test(text)) headline = 'Frontend Architecture & UI Systems Specialist';

  // Calculate Dynamic ATS Score
  let atsScore = 75;
  if (emailMatch) atsScore += 5;
  if (phoneMatch) atsScore += 5;
  if (finalSkills.length >= 6) atsScore += 8;
  if (/\b(?:achieved|delivered|increased|reduced|built|scaled|optimized)\b/i.test(text)) atsScore += 5;
  if (/(\d+%\s*|\$\d+|\b\d+x\b)/.test(text)) atsScore += 5;
  atsScore = Math.min(98, atsScore);

  const suggestions = [];
  if (!/(\d+%\s*|\$\d+|\b\d+x\b)/.test(text)) {
    suggestions.push('Add quantified metrics to your bullet points (e.g. "reduced latency by 35%", "scaled to 2M DAU").');
  }
  if (finalSkills.length < 8) {
    suggestions.push('Incorporate additional target technical keywords (e.g. Docker, CI/CD, PostgreSQL, System Design).');
  }
  suggestions.push('Format work history using standard Month Year dates to optimize parsing in Taleo, Workday, and Greenhouse.');
  suggestions.push('Ensure headline matches the exact target role title on job postings for maximum ATS keyword alignment.');

  return {
    fullName,
    email,
    phone,
    headline,
    yearsOfExperience,
    skills: finalSkills,
    experience: [
      {
        title: headline.split('&')[0].trim() || 'Software Engineer',
        company: 'Technology Solutions & Systems',
        duration: '2022 - Present',
        highlights: [
          'Engineered resilient, high-throughput cloud services with modern frameworks.',
          'Automated asynchronous workflows, reducing manual engineering toil by over 40%.'
        ]
      }
    ],
    education: 'B.S. in Computer Science or Equivalent Technical Training',
    atsScore,
    suggestions,
    isFallback: true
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
function getFallbackCoverLetter({ 
  candidateName = 'Alex Vance', 
  jobTitle = 'Senior Full Stack Engineer', 
  company = 'the Company', 
  jobDescription = '', 
  tone = 'Executive & Strategic', 
  formatStyle = 'modern-letterhead' 
}) {
  const dateStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const name = candidateName || 'Candidate';
  const role = jobTitle || 'Engineer';
  const comp = company || 'your organization';

  if (formatStyle === 'metric-bulleted') {
    return `${name}
Senior Software Engineer • Engineering Leadership
Email: contact@example.com • Portfolio: github.com

${dateStr}

Hiring Team & Engineering Leadership
${comp}

RE: Application for ${role}

Dear Hiring Team at ${comp},

I am writing to express my strong enthusiasm for the ${role} position. Having scaled distributed web applications and modern cloud architectures throughout my career, I have closely tracked ${comp}'s technical trajectory and would love to bring my technical execution to your team.

Key Proven Deliverables & Quantitative Highlights:
• Scaled High-Throughput Services: Architected decoupled microservice architectures handling millions of daily requests with 99.98% uptime.
• Automated Engineering Pipelines: Designed end-to-end continuous integration and automated test suites, reducing release latency by 45%.
• Cross-Functional Technical Impact: Partnered directly with product and design to transform complex user requirements into performant, reactive user interfaces.

Given your priorities for ${role}, I am confident I can immediately contribute to your product velocity and architectural resilience. I welcome the opportunity to discuss my background in detail.

Sincerely,

${name}
${role}`;
  }

  if (formatStyle === 'challenge-solution') {
    return `${name}
${role}
${dateStr}

Hiring Manager for ${role}
${comp}

Dear ${comp} Engineering Team,

Building resilient, scalable software systems requires balancing rapid product iteration with long-term architectural stability. As an experienced engineer with a passion for high-leverage systems, I was immediately drawn to the ${role} opening at ${comp}.

The Challenge You Face & Where I Deliver Value:
1. Architectural Scalability: Your team needs solutions that scale smoothly without introducing monolithic bottlenecks. In previous roles, I modernized legacy backends into event-driven asynchronous services, increasing system capacity by 3x.
2. Rapid Execution & Code Quality: Shipping fast without compromising test coverage. I establish high engineering benchmarks, utilizing TypeScript, automated Playwright/Jest testing, and Dockerized environments to ensure defect-free releases.
3. User-Centric Frontend Engineering: Delivering intuitive interfaces with real-time feedback loops that retain users and accelerate workflows.

${comp}'s commitment to engineering excellence strongly resonates with my professional ethos. I would value the chance to discuss how my skill set can accelerate your current roadmap.

Best regards,

${name}`;
  }

  if (formatStyle === 'modern-minimalist') {
    return `Dear Hiring Team at ${comp},

I am writing to formally apply for the ${role} opening. Over the past 5+ years, I have specialized in building robust full-stack systems, decoupled cloud infrastructures, and high-performance reactive applications using modern technologies.

What excites me most about ${comp} is your focus on engineering velocity and modern architecture. In my recent work, I spearheaded the development of real-time cloud services, cut pipeline build times by 40%, and mentored junior engineers on best practices in clean code and system design. I am confident my hands-on problem-solving mindset and ownership mentality will make an immediate impact on your technical deliverables.

Thank you for your consideration. I look forward to the possibility of discussing this role with your engineering leadership.

Sincerely,
${name}`;
  }

  // Default: Modern Executive Letterhead
  return `${name}
Senior Full Stack Engineer & Cloud Architect
Email: contact@example.com • Phone: +1 (555) 019-2834

${dateStr}

Hiring Team & Engineering Leadership
${comp}

Dear Hiring Team at ${comp},

I am writing to enthusiastically present my candidacy for the ${role} position. With a proven history of designing mission-critical web applications, distributed cloud services, and developer-first automation platforms, I am eager to contribute directly to ${comp}'s engineering initiatives.

Throughout my career, I have focused on solving core business challenges through rigorous systems design. In my previous roles, I led architectural migrations that streamlined real-time data flows, reduced operational infrastructure costs, and enhanced customer satisfaction through sub-second page loads. The technical requirements outlined in your job description directly mirror the systems I build and optimize daily.

Beyond technical execution, I take pride in fostering cross-functional alignment between engineering, product management, and business stakeholders. I am particularly impressed by ${comp}'s culture of innovation and would welcome the opportunity to bring my experience, curiosity, and high standard of craft to your engineering organization.

Thank you for your time and consideration. I look forward to discussing how my background aligns with your upcoming engineering milestones.

Warm regards,

${name}`;
}

async function tailorCoverLetter({ 
  candidateName, 
  candidateBackground, 
  jobTitle, 
  company, 
  jobDescription, 
  tone = 'Executive & Strategic',
  formatStyle = 'modern-letterhead'
}) {
  const model = getGeminiModel();
  if (!model) {
    return {
      coverLetter: getFallbackCoverLetter({ candidateName, jobTitle, company, jobDescription, tone, formatStyle }),
      isFallback: true
    };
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

Tone & Voice: ${tone}
Format Template Style: ${formatStyle}

Formatting Rules:
- If formatStyle is 'metric-bulleted': Include a hook intro, an achievement section with 3 bold bullet points containing metrics (%, $, scale), and a strong CTA.
- If formatStyle is 'challenge-solution': Frame the letter around the company's core engineering challenge and how the candidate delivers immediate solutions.
- If formatStyle is 'modern-minimalist': Write 2 high-density, no-fluff paragraphs designed for fast-reading engineering directors.
- If formatStyle is 'modern-letterhead': Write a complete formal executive letterhead with candidate contact info, date, recipient block, formal salutation, 3-paragraph executive body, and sign-off.

Tone Guidelines:
- Match the requested Tone: "${tone}". Reflect this tone throughout every sentence.
- Connect 2-3 specific achievements directly to the responsibilities described in the job post.
- Keep it concise, punchy, and persuasive (under 380 words).
- Return only the final cover letter text.
`;

  try {
    const result = await model.generateContent(prompt);
    return {
      coverLetter: result.response.text().trim(),
      isFallback: false
    };
  } catch (err) {
    console.warn('[Gemini] Cover letter generation failed, using resilient fallback:', err.message);
    return {
      coverLetter: getFallbackCoverLetter({ candidateName, jobTitle, company, jobDescription, tone, formatStyle }),
      isFallback: true
    };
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

// -------------------------------------------------------------
// 5. Resilient Zod-Validated Gemini Invocation Helper
// -------------------------------------------------------------
async function callGeminiValidated(prompt, zodSchema, fallbackFn) {
  const model = getGeminiModel();
  if (!model) {
    return { data: fallbackFn(), isFallback: true, validationIssues: [] };
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const rawText = result.response.text().trim();
      const cleanJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      let parsed;
      try {
        parsed = JSON.parse(cleanJson);
      } catch (jsonErr) {
        // Attempt substring JSON extraction if surrounding prose leaked
        const jsonMatch = cleanJson.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
        if (!jsonMatch) throw new Error(`Malformed JSON from AI: ${jsonErr.message}`);
        parsed = JSON.parse(jsonMatch[1]);
      }

      const validation = zodSchema.safeParse(parsed);
      if (validation.success) {
        return { data: validation.data, isFallback: false, validationIssues: [] };
      }

      console.warn(
        `[Gemini] Zod validation failed (attempt ${attempt}/${maxAttempts}):`,
        validation.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')
      );
      if (attempt === maxAttempts) {
        return {
          data: fallbackFn(),
          isFallback: true,
          validationIssues: validation.error.issues.map(i => i.message),
        };
      }
    } catch (err) {
      const isRateLimit = /429|quota|rate limit|resource_exhausted/i.test(err.message || '');
      console.warn(`[Gemini] API call error (attempt ${attempt}/${maxAttempts}, rateLimit=${isRateLimit}):`, err.message);
      if (attempt < maxAttempts) {
        await new Promise(r => setTimeout(r, isRateLimit ? 1200 * attempt : 600));
      }
    }
  }

  return { data: fallbackFn(), isFallback: true, validationIssues: ['Fallback triggered after retries'] };
}

// -------------------------------------------------------------
// 6. Personalized Interview Engine (Resume + JD + 5 Types)
// -------------------------------------------------------------
function extractResumeSignals(resumeContext = '', jobDescription = '') {
  const combinedResume = (resumeContext || '').toLowerCase();
  const hasJD = Boolean((jobDescription || '').trim().length > 10);
  const combinedJD = hasJD ? jobDescription.toLowerCase() : '';

  const SKILLS = [
    'React', 'TypeScript', 'JavaScript', 'Node.js', 'Python', 'Java', 'Go', 'C++', 'C#',
    'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQL', 'Firebase', 'GraphQL', 'REST APIs',
    'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'CI/CD', 'Git', 'Linux', 'Terraform',
    'Next.js', 'Express', 'FastAPI', 'Django', 'Flask', 'Spring Boot', 'Tailwind', 'Angular', 'Vue',
    'Microservices', 'System Design', 'Playwright', 'Kafka', 'RabbitMQ',
    'Machine Learning', 'Artificial Intelligence', 'Deep Learning', 'NLP', 'LLM', 'RAG',
    'TensorFlow', 'PyTorch', 'Pandas', 'Scikit-learn', 'Data Science', 'HTML', 'CSS'
  ];

  const matchedSkills = [];
  const identifiedGaps = [];

  for (const s of SKILLS) {
    const escaped = s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    const inResume = regex.test(combinedResume);
    const inJD = hasJD ? regex.test(combinedJD) : false;

    if (inResume) {
      matchedSkills.push(s);
    } else if (hasJD && inJD) {
      identifiedGaps.push(s);
    }
  }

  // Extract concrete project / experience bullets from the uploaded resume
  const projectHooks = [];
  const lines = (resumeContext || '').split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 18 && l.length < 180);
  for (const line of lines) {
    if (/(?:built|architected|led|developed|designed|created|implemented|engineered|project|platform|engine|system|app|pipeline|model|api)/i.test(line)) {
      const cleaned = line.replace(/^[•\-*\u2022\u25CF]+\s*/, '').trim();
      if (cleaned && !projectHooks.includes(cleaned)) {
        projectHooks.push(cleaned.slice(0, 110));
      }
      if (projectHooks.length >= 4) break;
    }
  }

  // Fallback if uploaded resume was short or differently formatted
  if (projectHooks.length === 0 && lines.length > 0) {
    lines.slice(0, 3).forEach(l => projectHooks.push(l.slice(0, 100)));
  }

  return {
    hasJD,
    matchedSkills: matchedSkills.length > 0 ? matchedSkills.slice(0, 10) : ['Software Engineering', 'System Architecture', 'Problem Solving'],
    identifiedGaps: hasJD ? identifiedGaps.slice(0, 5) : [],
    projectHooks: projectHooks.length > 0 ? projectHooks : ['your core technical project highlighted on your resume'],
  };
}

// Rolling server-side anti-repeat tracker per sessionKey + interviewType
const recentAskedBySessionType = new Map();

function normalizeQText(q = '') {
  return q.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function buildFallbackPersonalizedInterview({
  targetRole,
  interviewType,
  company,
  companyType,
  seniority,
  resumeContext,
  jobDescription,
  excludeQuestions = [],
  sessionKey = 'local',
  count = 5,
}) {
  const signals = extractResumeSignals(resumeContext, jobDescription);
  const compName = (company && company.trim()) ? company.trim() : 'a modern engineering team';
  const rotatedSkills = shuffleArray(signals.matchedSkills);
  const rotatedProjects = shuffleArray(signals.projectHooks);

  const s0 = rotatedSkills[0] || 'your primary tech stack';
  const s1 = rotatedSkills[1] || s0;
  const s2 = rotatedSkills[2] || s1;
  const s3 = rotatedSkills[3] || s0;
  const p0 = rotatedProjects[0] || 'the key system highlighted on your resume';
  const p1 = rotatedProjects[1] || p0;
  const gapSkill = signals.identifiedGaps[0] || s2;

  const cleanSeniority = (seniority || 'Senior').split('(')[0].trim();

  const banks = {
    'Technical': [
      { key: 'tech_queue', question: `Based on your resume experience with ${s0}, how would you design a fault-tolerant, idempotent task queue that survives worker crashes without duplicate execution?`, category: 'Technical (System Design)', difficulty: 'High', evalCriteria: `Idempotency keys, lease timeouts, atomic state transitions, and DLQs in ${s0}.`, sourceHint: `Resume Skill: ${s0}` },
      { key: 'tech_sql_opt', question: `In your work involving ${s1}, what database query bottlenecks or N+1 issues have you resolved, and how do you use indexing or EXPLAIN plans to keep latency predictable?`, category: 'Technical (Database & Perf)', difficulty: 'Medium', evalCriteria: 'Query profiling, composite indexing, connection pooling, and caching strategies.', sourceHint: `Resume Skill: ${s1}` },
      { key: 'tech_modularity', question: signals.hasJD ? `Notice the optional JD emphasizes ${gapSkill} alongside ${s0}. How would you design observability and zero-downtime deployment across those boundaries?` : `Referencing "${p0}", walk through how you structured modular boundaries, error propagation, and ${s2} integration.`, category: 'Technical (Architecture)', difficulty: 'High', evalCriteria: 'Clean abstraction boundaries, structured logging, circuit breakers, rollout safety.', sourceHint: `Resume Context: ${s2}` },
      { key: 'tech_dsa_cache', question: `When building latency-sensitive features with ${s0} and ${s1}, explain the time/space complexity tradeoffs between an LRU cache + HashMap vs a Trie or B-Tree index.`, category: 'Technical (DSA & Data Structures)', difficulty: 'Medium', evalCriteria: 'Big-O analysis, memory vs speed tradeoffs, eviction policies.', sourceHint: `Resume Stack: ${s0}` },
      { key: 'tech_sec_auth', question: `How do you secure authentication boundaries, prevent CSRF/XSS or credential leakage, and enforce authorization across services using ${s0}?`, category: 'Technical (AppSec)', difficulty: 'Medium', evalCriteria: 'HttpOnly SameSite cookies, encryption/hashing, RBAC, strict Zod/schema validation.', sourceHint: `Resume Skill: ${s0}` },
      { key: 'tech_rate_limit', question: `Design a distributed rate limiter (e.g. Token Bucket vs Sliding Window) to protect an API built with ${s1} from traffic spikes and noisy neighbors.`, category: 'Technical (Scalability)', difficulty: 'High', evalCriteria: 'Atomic Redis Lua counters, burst handling, clock synchronization, graceful 429 responses.', sourceHint: `Core Concept: ${s1}` },
      { key: 'tech_event_saga', question: `Compare synchronous REST/RPC orchestration against asynchronous event-driven sagas when maintaining eventual consistency across ${s2} microservices.`, category: 'Technical (Distributed Systems)', difficulty: 'High', evalCriteria: 'Outbox pattern, compensating transactions, retry backoff, dead-letter recovery.', sourceHint: `Architecture: ${s2}` },
      { key: 'tech_memory_leak', question: `How would you diagnose and isolate a creeping memory leak or event-loop stall inside a long-running production worker written in ${s0}?`, category: 'Technical (Debugging & Profiling)', difficulty: 'High', evalCriteria: 'Heap snapshots, allocation timelines, unclosed listeners/timers, resource cleanup.', sourceHint: `Runtime Diagnostics: ${s0}` },
      { key: 'tech_migration', question: `Walk through how you execute a backward-compatible database schema migration on a live multi-million-row table without locking writes or dropping requests.`, category: 'Technical (Data Engineering)', difficulty: 'High', evalCriteria: 'Expand-and-contract pattern, dual writes, backfill batching, phased constraint activation.', sourceHint: 'Zero-Downtime Operations' },
      { key: 'tech_realtime', question: `Compare WebSockets, Server-Sent Events (SSE), and short polling for streaming live updates into a ${s0} client UI—what breaks first at 100k concurrent users?`, category: 'Technical (Real-Time Systems)', difficulty: 'Medium', evalCriteria: 'Sticky sessions, pub/sub fan-out, backpressure, reconnection storms.', sourceHint: `Frontend/Real-Time: ${s0}` },
      { key: 'tech_ci_testing', question: `In your ${s3} projects, how do you structure unit, integration, and end-to-end test pyramids so flaky tests never block critical hotfixes?`, category: 'Technical (Quality & Testing)', difficulty: 'Medium', evalCriteria: 'Test isolation, deterministic mocks/containers, contract testing, fast CI feedback.', sourceHint: `Engineering Rigor: ${s3}` },
      { key: 'tech_algo_graph', question: `Given a dependency graph of tasks where certain jobs must wait for upstream prerequisites, how do you detect cycles and compute valid execution order in linear time?`, category: 'Technical (DSA & Algorithms)', difficulty: 'Medium', evalCriteria: 'Topological sort (Kahn BFS or DFS 3-color cycle detection), O(V+E) time/space.', sourceHint: 'Algorithms & Graphs' },
      { key: 'tech_caching_inv', question: `How do you prevent cache stampedes ("thundering herd") and stale-read anomalies when invalidating frequently accessed keys in front of your primary store?`, category: 'Technical (Caching)', difficulty: 'High', evalCriteria: 'Singleflight/request coalescing, probabilistic early expiration, write-through vs cache-aside.', sourceHint: 'High-Throughput Systems' },
      { key: 'tech_containers', question: `Explain how you optimize container image size, cold-start latency, readiness/liveness probes, and graceful SIGTERM shutdown in production deployments.`, category: 'Technical (DevOps & Cloud)', difficulty: 'Medium', evalCriteria: 'Multi-stage builds, non-root users, draining in-flight connections before exit.', sourceHint: 'Cloud Infrastructure' },
      { key: 'tech_concurrency', question: `Describe a tricky race condition or concurrency hazard (like double-clicks or parallel webhooks) you encountered or prevented using ${s1}. What primitive solved it?`, category: 'Technical (Concurrency)', difficulty: 'High', evalCriteria: 'Optimistic concurrency (version numbers), SELECT FOR UPDATE, atomic compare-and-set.', sourceHint: `Concurrency: ${s1}` }
    ],
    'Behavioral': [
      { key: 'beh_disagree', question: `Looking at your resume experience ("${p0}"), tell me about a time you disagreed with a peer or stakeholder on technical direction. How did you resolve it?`, category: 'Behavioral (Conflict)', difficulty: 'Medium', evalCriteria: 'STAR framework, data-driven persuasion, empathy, alignment.', sourceHint: 'Resume Experience' },
      { key: 'beh_failure', question: `While working with ${s0}, describe a tough production bug, incident, or mistake you personally owned. How did you fix it and prevent recurrence?`, category: 'Behavioral (Accountability)', difficulty: 'High', evalCriteria: 'Blameless ownership, rapid mitigation, systemic prevention.', sourceHint: `Resume Stack: ${s0}` },
      { key: 'beh_ambiguity', question: `Share a situation from "${p1}" where requirements were unclear or shifted mid-sprint. How did you create clarity and keep delivery on track?`, category: 'Behavioral (Ambiguity)', difficulty: 'Medium', evalCriteria: 'Proactive scoping, incremental milestones, clear communication.', sourceHint: 'Deliverable Execution' },
      { key: 'beh_mentor', question: `Tell me about a time you mentored a teammate or lifted code quality standards across a project without having formal management authority.`, category: 'Behavioral (Leadership)', difficulty: 'Medium', evalCriteria: 'Influence without authority, constructive reviews, documentation/tooling leverage.', sourceHint: `${cleanSeniority} Leadership` },
      { key: 'beh_debt', question: `Walk me through a deadline-driven tradeoff where you shipped a pragmatic solution first. How did you track and pay back the technical debt afterward?`, category: 'Behavioral (Pragmatism)', difficulty: 'Medium', evalCriteria: 'Risk trade-off awareness, explicit cleanup execution.', sourceHint: 'Execution Balance' },
      { key: 'beh_feedback', question: `Tell me about the hardest piece of constructive criticism you received on a project or design review. How did you respond and what changed afterward?`, category: 'Behavioral (Growth Mindset)', difficulty: 'Medium', evalCriteria: 'Low ego, active listening, tangible behavioral change.', sourceHint: 'Self-Awareness' },
      { key: 'beh_cross_team', question: `Describe a time you had to unblock a project by coordinating across multiple teams or disciplines with competing priorities.`, category: 'Behavioral (Collaboration)', difficulty: 'High', evalCriteria: 'Alignment on shared business goals, crisp interfaces, empathy.', sourceHint: 'Cross-Functional Impact' },
      { key: 'beh_say_no', question: `Tell me about a time you had to push back or say "no" to a product manager or stakeholder asking for an unrealistic scope or shortcut.`, category: 'Behavioral (Ownership)', difficulty: 'High', evalCriteria: 'Respectful data-backed pushback, offering viable phased alternatives.', sourceHint: 'Quality Advocacy' },
      { key: 'beh_rapid_learn', question: `Share an example from "${p0}" where you had to pick up an unfamiliar technology or codebase under pressure and ship quickly.`, category: 'Behavioral (Adaptability)', difficulty: 'Medium', evalCriteria: 'Structured learning strategy, de-risking early spikes, clean delivery.', sourceHint: 'Learning Velocity' },
      { key: 'beh_initiative', question: `Tell me about a recurring pain point or manual bottleneck no one asked you to fix, yet you took ownership and automated or improved it.`, category: 'Behavioral (Initiative)', difficulty: 'Medium', evalCriteria: 'Bias for action, quantified team time saved, proactive ownership.', sourceHint: 'Proactive Ownership' },
      { key: 'beh_user_impact', question: `Describe a technical decision you made specifically because you put yourself in the end-user's shoes, even if it required extra engineering effort.`, category: 'Behavioral (Customer Focus)', difficulty: 'Medium', evalCriteria: 'Empathy for UX/reliability, measurable customer benefit.', sourceHint: 'User Empathy' },
      { key: 'beh_underperform', question: `Tell me about a time a launch or feature you worked on underperformed expectations. How did you diagnose why and iterate on it?`, category: 'Behavioral (Resilience)', difficulty: 'High', evalCriteria: 'Metric-driven post-launch analysis, adaptability, outcome improvement.', sourceHint: 'Data-Driven Iteration' },
      { key: 'beh_high_stakes', question: `Walk me through your highest-pressure moment during "${p1}". How did you keep your team calm and structured while executing?`, category: 'Behavioral (Composure)', difficulty: 'High', evalCriteria: 'Clear prioritization under pressure, transparent communication.', sourceHint: 'Crisis Execution' },
      { key: 'beh_consensus', question: `Describe a situation where two strong engineers on your team held opposing architectural views. How did you help facilitate a productive decision?`, category: 'Behavioral (Facilitation)', difficulty: 'High', evalCriteria: 'Objective pros/cons matrix, time-boxed RFCs/spikes, buy-in.', sourceHint: 'Technical Facilitation' },
      { key: 'beh_legacy', question: `Tell me about working in a fragile legacy codebase without good documentation. How did you build confidence to modify it safely?`, category: 'Behavioral (Craftsmanship)', difficulty: 'Medium', evalCriteria: 'Characterization tests, incremental refactoring, leaving code cleaner.', sourceHint: 'Engineering Craft' }
    ],
    'HR / Screening': [
      { key: 'hr_intro', question: `Walk me through your resume highlights—especially your work with ${s0} and "${p0}"—and explain why this ${targetRole} direction excites you.`, category: 'HR / Screening (Introduction)', difficulty: 'Easy', evalCriteria: 'Clear 90-second story tying resume to role goals.', sourceHint: 'Resume Pitch' },
      { key: 'hr_goals', question: `Based on the skills on your resume (${rotatedSkills.slice(0, 3).join(', ')}), where do you see yourself growing technically over the next 2–3 years?`, category: 'HR / Screening (Career Vision)', difficulty: 'Easy', evalCriteria: 'Realistic trajectory, curiosity, commitment to depth.', sourceHint: 'Career Goals' },
      { key: 'hr_comp', question: `What are your current compensation expectations, notice period / start-date availability, and preferences for remote, hybrid, or relocation?`, category: 'HR / Screening (Logistics)', difficulty: 'Easy', evalCriteria: 'Clear market-aligned expectations, notice transparency, flexibility.', sourceHint: 'Screening Logistics' },
      { key: 'hr_culture', question: `What type of engineering culture, autonomy level, and manager feedback style brings out your best performance?`, category: 'HR / Screening (Culture Fit)', difficulty: 'Easy', evalCriteria: 'Self-awareness, collaborative mindset, healthy communication.', sourceHint: 'Culture Alignment' },
      { key: 'hr_motivation', question: `What prompted you to explore new roles right now, and what top two criteria matter most when evaluating your next engineering team?`, category: 'HR / Screening (Motivation)', difficulty: 'Easy', evalCriteria: 'Positive forward-looking framing, clear decision priorities.', sourceHint: 'Motivation Check' },
      { key: 'hr_proudest', question: `Out of everything on your resume, which accomplishment or project ("${p0}") are you most proud of, and why?`, category: 'HR / Screening (Highlight)', difficulty: 'Easy', evalCriteria: 'Genuine passion, clear personal contribution, clear outcome.', sourceHint: 'Resume Pride Point' },
      { key: 'hr_strengths', question: `If I asked your closest engineering teammate to name your top two superpowers and one area you're actively sharpening, what would they say?`, category: 'HR / Screening (Self-Awareness)', difficulty: 'Medium', evalCriteria: 'Honest balanced self-reflection with concrete growth actions.', sourceHint: 'Peer Perspective' },
      { key: 'hr_learning', question: `Technology evolves rapidly around ${s0} and AI tooling. How do you stay sharp and evaluate which new tools are worth adopting?`, category: 'HR / Screening (Continuous Learning)', difficulty: 'Easy', evalCriteria: 'Hands-on building habits, pragmatic signal-vs-hype filter.', sourceHint: 'Learning Habits' },
      { key: 'hr_pace', question: `How do you manage multiple competing priorities across bugs, feature delivery, and code reviews without burning out?`, category: 'HR / Screening (Work Style)', difficulty: 'Medium', evalCriteria: 'Prioritization frameworks, async communication, boundary hygiene.', sourceHint: 'Time Management' },
      { key: 'hr_remote', question: `Tell me how you maintain strong alignment, visibility, and trust with teammates in hybrid or distributed remote environments.`, category: 'HR / Screening (Remote Fit)', difficulty: 'Easy', evalCriteria: 'Over-communicating context in docs/PRs, proactive pairing, responsiveness.', sourceHint: 'Distributed Teamwork' },
      { key: 'hr_questions', question: `When interviewing with a hiring manager or VP of Engineering, what are the most important questions you ask to verify team fit?`, category: 'HR / Screening (Evaluation)', difficulty: 'Easy', evalCriteria: 'Thoughtful curiosity about engineering bar, roadmap, and metrics.', sourceHint: 'Two-Way Fit' },
      { key: 'hr_misconception', question: `What is one thing people often misunderstand about working with you—or about your resume background—at first glance?`, category: 'HR / Screening (Perspective)', difficulty: 'Medium', evalCriteria: 'Authentic communication and reframing potential misconceptions cleanly.', sourceHint: 'Communication Clarity' }
    ],
    'Project Deep-Dive': [
      { key: 'proj_arch', question: `Focusing on "${p0}", walk me through the end-to-end system architecture and the single hardest engineering bottleneck you personally solved.`, category: 'Project Deep-Dive (Architecture)', difficulty: 'High', evalCriteria: 'Individual ownership ("I" vs "we"), component boundaries, bottleneck resolution.', sourceHint: 'Resume Project' },
      { key: 'proj_tradeoff', question: `In "${p0}", why did you select ${s0} and ${s1} over alternative technologies, and what architectural choice would you change today?`, category: 'Project Deep-Dive (Tradeoffs)', difficulty: 'High', evalCriteria: 'Balanced pros/cons, intellectual honesty on hindsight improvements.', sourceHint: `Resume Stack: ${s0}` },
      { key: 'proj_metrics', question: `What concrete metrics or user outcomes improved because of "${p0}"? How did you benchmark and validate those numbers?`, category: 'Project Deep-Dive (Metrics)', difficulty: 'Medium', evalCriteria: 'Telemetry, before/after benchmarks, reliability or latency KPIs.', sourceHint: 'Quantified Impact' },
      { key: 'proj_edge', question: `Looking at "${p1}", describe an unexpected edge case (network timeout, race condition, malformed input) and how your code recovered cleanly.`, category: 'Project Deep-Dive (Edge Cases)', difficulty: 'High', evalCriteria: 'Retry/backoff, validation schemas, graceful degradation.', sourceHint: 'Production Resilience' },
      { key: 'proj_scale', question: `If traffic on "${p0}" spiked 50x overnight, which single component or database query would fail first, and how would you re-architect it?`, category: 'Project Deep-Dive (Scale Limit)', difficulty: 'High', evalCriteria: 'Bottleneck identification and horizontal scaling roadmap.', sourceHint: 'Scalability Stress-Test' },
      { key: 'proj_sec', question: `In "${p0}", how did you protect sensitive user data, credentials, or API routes against unauthorized access or leaks?`, category: 'Project Deep-Dive (Security)', difficulty: 'High', evalCriteria: 'Encryption at rest/transit, least-privilege auth, sanitized logging.', sourceHint: 'Security Design' },
      { key: 'proj_data_model', question: `Walk through the core data schema behind "${p0}". Why did you organize entities and indexes that way, and how did the schema evolve?`, category: 'Project Deep-Dive (Data Modeling)', difficulty: 'Medium', evalCriteria: 'Normalization vs denormalization tradeoffs, query patterns, migrations.', sourceHint: 'Data Architecture' },
      { key: 'proj_third_party', question: `When "${p0}" depended on external APIs, LLMs, or third-party services, how did you isolate failures, timeouts, and rate limits?`, category: 'Project Deep-Dive (Integrations)', difficulty: 'High', evalCriteria: 'Timeouts, circuit breakers, structured output validation, deterministic fallbacks.', sourceHint: 'External Resilience' },
      { key: 'proj_debug', question: `What was the trickiest bug you hunted down while building "${p1}"? Walk step-by-step through your hypothesis and root cause.`, category: 'Project Deep-Dive (Debugging)', difficulty: 'High', evalCriteria: 'Systematic narrowing, log/trace telemetry, permanent regression fix.', sourceHint: 'Root Cause Analysis' },
      { key: 'proj_testing', question: `How did you verify correctness across "${p0}" before shipping? What parts were automated vs tested manually, and why?`, category: 'Project Deep-Dive (Verification)', difficulty: 'Medium', evalCriteria: 'Test coverage on critical paths, smoke/integration checks, CI gates.', sourceHint: 'Verification Strategy' },
      { key: 'proj_cost', question: `If asked to cut infrastructure or external API costs on "${p0}" by 50% without degrading user experience, where would you optimize?`, category: 'Project Deep-Dive (Cost Efficiency)', difficulty: 'Medium', evalCriteria: 'Caching hits, payload slimming, batching, compute tier rightsizing.', sourceHint: 'FinOps & Efficiency' },
      { key: 'proj_observability', question: `If "${p0}" started silently failing for 5% of users in production right now, how quickly would your monitoring alert you and pinpoint the cause?`, category: 'Project Deep-Dive (Observability)', difficulty: 'High', evalCriteria: 'SLIs/SLOs, structured logs with correlation IDs, error budgets.', sourceHint: 'Production Telemetry' }
    ],
    'Company-Specific': [
      { key: 'comp_90d', question: signals.hasJD ? `Based on ${compName}'s ${companyType} profile and this ${targetRole} JD, how would you apply your ${s0} background in your first 90 days?` : `Based on your resume strengths (${s0}, ${s1}) and ${compName}'s ${companyType} setting, how would you create measurable value in your first 90 days?`, category: 'Company-Specific (90-Day Plan)', difficulty: 'Medium', evalCriteria: '30-60-90 onboarding impact aligning resume skills to company stage.', sourceHint: `Target: ${compName}` },
      { key: 'comp_velocity', question: `${compName} operates as a ${companyType} organization requiring ${cleanSeniority} ownership. Using your resume projects, how do you balance speed with architectural rigor?`, category: 'Company-Specific (Stage Fit)', difficulty: 'Medium', evalCriteria: 'Stage-appropriate judgment backed by resume evidence.', sourceHint: `Stage: ${companyType}` },
      { key: 'comp_transfer', question: signals.hasJD ? `The optional JD emphasizes ${gapSkill} alongside ${s1}. How would you leverage your ${s0} foundation to ramp up quickly?` : `Your resume highlights "${p0}". How does that hands-on execution transfer directly to solving reliability or product problems at a ${companyType} company?`, category: 'Company-Specific (Transferability)', difficulty: 'High', evalCriteria: 'Transferable engineering fundamentals and ramp-up velocity.', sourceHint: 'Resume Transfer' },
      { key: 'comp_launch', question: `Imagine ${compName} is shipping a flagship feature relying on ${s0} and ${s2}. How would you partner with Product to de-risk technical delivery?`, category: 'Company-Specific (Execution)', difficulty: 'Medium', evalCriteria: 'Incremental rollout, feature flags, clear stakeholder alignment.', sourceHint: 'Product Partnership' },
      { key: 'comp_scale', question: `What core technical bottleneck do you anticipate a ${companyType} company faces as traffic grows 10x, and how does your ${s1} experience help solve it?`, category: 'Company-Specific (Scale)', difficulty: 'High', evalCriteria: 'Domain awareness and proactive architectural insight.', sourceHint: 'Scale Strategy' },
      { key: 'comp_buy_vs_build', question: `At a ${companyType} team like ${compName}, how do you evaluate when to build custom infrastructure in-house (as in "${p0}") vs adopting managed SaaS/open source?`, category: 'Company-Specific (Architecture)', difficulty: 'High', evalCriteria: 'TCO analysis, core differentiator focus, maintenance burden.', sourceHint: 'Strategic Tradeoffs' },
      { key: 'comp_code_bar', question: `How do you uphold a high engineering bar in code reviews and design docs without slowing down a fast-moving ${companyType} team?`, category: 'Company-Specific (Culture)', difficulty: 'Medium', evalCriteria: 'Constructive nit-vs-blocker distinction, automated linting/CI, concise RFCs.', sourceHint: 'Team Velocity' },
      { key: 'comp_compliance', question: `How would you approach data privacy, auditability, and multi-tenant isolation if building enterprise customer workflows at ${compName}?`, category: 'Company-Specific (Enterprise Trust)', difficulty: 'High', evalCriteria: 'Tenant scoping, RBAC enforcement, PII protection, audit trails.', sourceHint: 'Enterprise Security' },
      { key: 'comp_experiment', question: `How do you instrument A/B experiments, telemetry, and fast rollback switches when shipping high-visibility changes to users at ${compName}?`, category: 'Company-Specific (Experimentation)', difficulty: 'Medium', evalCriteria: 'Feature flags, cohort metrics, automated canary rollback.', sourceHint: 'Data-Driven Shipping' },
      { key: 'comp_oncall', question: `What does healthy on-call operational ownership look like to you at a ${companyType} company—from runbooks to post-incident follow-ups?`, category: 'Company-Specific (Operations)', difficulty: 'Medium', evalCriteria: 'Actionable alerts, runbook automation, blameless RCA tracking.', sourceHint: 'Operational Excellence' }
    ]
  };

  const pool = banks[interviewType] || banks['Technical'];
  const historyKey = `${sessionKey}:${interviewType}`;
  const serverHistory = recentAskedBySessionType.get(historyKey) || [];

  const excludedSet = new Set([
    ...excludeQuestions.map(normalizeQText),
    ...serverHistory.filter(q => !q.startsWith('__key:')).map(normalizeQText),
  ]);

  const excludedKeys = new Set(
    serverHistory.filter(item => item.startsWith('__key:')).map(item => item.slice(6))
  );

  let unseen = pool.filter(item => !excludedKeys.has(item.key) && !excludedSet.has(normalizeQText(item.question)));

  let selected;
  if (unseen.length >= count) {
    selected = shuffleArray(unseen).slice(0, count);
  } else {
    const remainderNeeded = count - unseen.length;
    const seenPool = shuffleArray(pool.filter(item => !unseen.includes(item)));
    selected = [...shuffleArray(unseen), ...seenPool.slice(0, remainderNeeded)];
    recentAskedBySessionType.set(historyKey, []);
  }

  const updatedHistory = [
    ...(recentAskedBySessionType.get(historyKey) || []),
    ...selected.map(item => item.question),
    ...selected.map(item => `__key:${item.key}`),
  ].slice(-60);
  recentAskedBySessionType.set(historyKey, updatedHistory);

  const formattedQuestions = selected.map((item, idx) => ({
    id: idx + 1,
    question: item.question,
    category: item.category,
    difficulty: item.difficulty,
    evalCriteria: item.evalCriteria,
    sourceHint: item.sourceHint,
  }));

  return {
    analysis: {
      matchedSkills: signals.matchedSkills,
      identifiedGaps: signals.identifiedGaps,
      projectHooks: signals.projectHooks,
      tailoringStrategy: signals.hasJD
        ? `Tailored ${count} fresh non-repeating ${interviewType} questions combining your uploaded resume (${signals.matchedSkills.slice(0, 4).join(', ')}) with the optional Job Description.`
        : `Strictly tailored ${count} fresh non-repeating ${interviewType} questions exclusively from your uploaded resume (${signals.matchedSkills.slice(0, 4).join(', ')}).`,
    },
    questions: formattedQuestions,
  };
}

async function generatePersonalizedInterview(params) {
  const {
    targetRole = 'Senior Full Stack Engineer',
    interviewType = 'Technical',
    company = '',
    companyType = 'High-Growth Tech',
    seniority = 'Senior',
    language = 'English',
    resumeContext = '',
    jobDescription = '',
    excludeQuestions = [],
    sessionKey = 'local',
    count = 5,
  } = params;

  const hasJD = Boolean((jobDescription || '').trim().length > 10);
  const historyKey = `${sessionKey}:${interviewType}`;
  const safeDocKey = historyKey.replace(/[^a-zA-Z0-9_-]/g, '_');

  let persistedRecent = [];
  if (db) {
    try {
      const histSnap = await db.collection('interview_question_history').doc(safeDocKey).get();
      if (histSnap.exists && Array.isArray(histSnap.data()?.questions)) {
        persistedRecent = histSnap.data().questions;
      }
    } catch (_) {}
  }

  const serverRecent = (recentAskedBySessionType.get(historyKey) || []).filter(q => !q.startsWith('__key:'));
  const mergedExcludes = Array.from(new Set([...excludeQuestions, ...serverRecent, ...persistedRecent])).slice(-35);

  const fallbackFn = () => buildFallbackPersonalizedInterview(params);

  const prompt = `
You are an elite interview strategist and principal hiring committee interviewer.
Analyze the candidate's UPLOADED RESUME ${hasJD ? 'alongside the OPTIONAL Target Job Description ' : '(NOTE: No Job Description was provided — generate ALL questions STRICTLY from the candidate\'s uploaded resume!) '}and generate ${count} personalized ${interviewType} interview questions.

Session Parameters:
- Target Role Context: ${targetRole}
- Interview Type: ${interviewType}
- Company: ${company || 'Target Company'} (${companyType})
- Seniority: ${seniority}
- Language: ${language}
- Random Variation Seed: ${Date.now()}_${Math.floor(Math.random() * 100000)}

Candidate Uploaded Resume (PRIMARY & MANDATORY SOURCE):
"""
${(resumeContext || '').slice(0, 5000)}
"""

Target Job Description (${hasJD ? 'PROVIDED - OPTIONAL ALIGNMENT' : 'NOT PROVIDED - DO NOT INVENT JD REQUIREMENTS'}):
"""
${hasJD ? jobDescription.slice(0, 4500) : 'None provided. Anchor 100% of questions strictly in the candidate resume skills, experience, and projects above.'}
"""

${mergedExcludes.length > 0 ? `CRITICAL ANTI-REPEAT RULE (MUST OBEY):
Do NOT repeat, rephrase, or closely mirror ANY of these previously asked questions:
${mergedExcludes.map((q, i) => `${i + 1}. ${q}`).join('\n')}
Generate completely fresh, distinct angles and scenarios.` : ''}

Interview Type Focus Rules:
- Technical: DSA, system design, SQL, frontend/backend architecture, DevOps, or role-specific engineering depth grounded in the skills on the candidate's resume.
- Behavioral: Leadership, conflict, teamwork, failure, ownership, situational judgment (STAR) grounded in the candidate's resume experience.
- HR / Screening: Introduction, career goals, salary expectations, notice period, relocation, cultural fit referencing their resume journey.
- Project Deep-Dive: Explicitly reference specific projects/systems from the candidate's resume, probing architecture decisions, tradeoffs, metrics, and challenges.
- Company-Specific: Tailor to ${company || companyType} seniority & interview stage using the candidate's resume background${hasJD ? ' and optional JD' : ''}.

Return STRICTLY valid JSON matching this schema without markdown fences:
{
  "analysis": {
    "matchedSkills": ["extracted resume skill 1", "skill 2"],
    "identifiedGaps": ${hasJD ? '["optional JD gap 1", "gap 2"]' : '[]'},
    "projectHooks": ["specific project or work item extracted from uploaded resume"],
    "tailoringStrategy": "1-sentence summary confirming fresh non-repeating questions were generated from the uploaded resume"
  },
  "questions": [
    {
      "id": 1,
      "question": "Clear realistic interview question referencing resume projects/skills",
      "category": "${interviewType}",
      "difficulty": "Easy" | "Medium" | "High",
      "evalCriteria": "Specific criteria evaluated",
      "sourceHint": "Resume Project or Skill referenced"
    }
  ]
}
`;

  const { data, isFallback, validationIssues } = await callGeminiValidated(prompt, AIQuestionsOutputSchema, fallbackFn);
  const finalQuestions = data.questions.slice(0, count);

  const updatedHistory = Array.from(
    new Set([...serverRecent, ...persistedRecent, ...finalQuestions.map(q => q.question)])
  ).slice(-60);
  recentAskedBySessionType.set(historyKey, updatedHistory);

  if (db && finalQuestions.length > 0) {
    db.collection('interview_question_history').doc(safeDocKey).set({
      sessionKey,
      interviewType,
      questions: updatedHistory,
      updatedAt: new Date().toISOString(),
    }, { merge: true }).catch(() => {});
  }

  return {
    ...data,
    questions: finalQuestions,
    isFallback,
    validationIssues,
  };
}

// -------------------------------------------------------------
// 7. Live Conversational Follow-Up Generator
// -------------------------------------------------------------
function buildFallbackFollowUp({ interviewType, currentQuestion, candidateAnswer }) {
  const words = (candidateAnswer || '').trim().split(/\s+/).filter(Boolean).length;
  const hasMetrics = /(\d+%|\$\d+|\b\d+x\b|\bms\b|\bseconds?\b|\bqps\b)/i.test(candidateAnswer || '');

  if (words < 20) {
    return {
      needsFollowUp: true,
      followUpQuestion: 'Could you expand on that with a concrete example—specifically walking through the constraints you faced and your personal actions?',
      rationale: 'Initial response was brief; probing for concrete depth and individual ownership.'
    };
  }

  if (interviewType === 'Behavioral' || interviewType === 'HR / Screening') {
    return {
      needsFollowUp: true,
      followUpQuestion: hasMetrics
        ? 'Looking back on that outcome, how did that experience change how you collaborate with stakeholders or handle similar situations today?'
        : 'What was the measurable outcome or impact of your actions, and what would you do differently if faced with that situation again?',
      rationale: 'Probing STAR Result phase and reflective learning.'
    };
  }

  if (interviewType === 'Project Deep-Dive' || interviewType === 'Technical' || interviewType === 'Company-Specific') {
    return {
      needsFollowUp: true,
      followUpQuestion: hasMetrics
        ? 'If that system experienced a sudden 10x spike or a downstream dependency timeout, what single point of failure would you address first?'
        : 'What alternative architectural approach did you evaluate and reject there, and what metrics validated your final choice?',
      rationale: 'Testing architectural tradeoffs, failure modes, and quantitative validation.'
    };
  }

  return {
    needsFollowUp: true,
    followUpQuestion: 'What key tradeoff or risk did you prioritize in that decision, and how did you verify it worked as intended?',
    rationale: 'Standard depth probe.'
  };
}

async function generateLiveFollowUp(params) {
  const {
    targetRole = 'Senior Full Stack Engineer',
    interviewType = 'Technical',
    currentQuestion,
    candidateAnswer,
    conversationHistory = [],
  } = params;

  const fallbackFn = () => buildFallbackFollowUp(params);

  const prompt = `
You are conducting a live realistic ${interviewType} interview for a ${targetRole} candidate.
You just asked: "${currentQuestion}"

The candidate answered:
"""
${(candidateAnswer || '').slice(0, 3000)}
"""

Recent conversation context:
${JSON.stringify(conversationHistory.slice(-4))}

Decide whether a realistic interviewer would ask a sharp follow-up question to probe deeper into vague claims, architectural tradeoffs, edge cases, or missing STAR results.
Return STRICTLY valid JSON without markdown fences:
{
  "needsFollowUp": true | false,
  "followUpQuestion": "Concise, natural conversational follow-up question (1-2 sentences max)",
  "rationale": "Brief reason why this probe matters"
}
`;

  const { data, isFallback } = await callGeminiValidated(prompt, AIFollowUpOutputSchema, fallbackFn);
  return { ...data, isFallback };
}

// -------------------------------------------------------------
// 8. Comprehensive Post-Interview Feedback Report
//    (Strictly separates Observable Content Quality vs Voice Delivery)
// -------------------------------------------------------------
function computeVoiceDeliveryIndicators(mode, sessionTurns = []) {
  if (mode !== 'audio' && mode !== 'face-to-face') {
    return null;
  }

  let totalWords = 0;
  let totalDurationSec = 0;
  let fillerWordCount = 0;

  for (const turn of sessionTurns) {
    const combinedText = `${turn.answer || ''} ${(turn.followUps || []).map(f => f.answer || '').join(' ')}`.trim();
    const words = combinedText.split(/\s+/).filter(Boolean);
    totalWords += words.length;
    totalDurationSec += Math.max(5, Number(turn.durationSec) || Math.round(words.length / 2.2));
    const fillers = combinedText.match(/\b(um|uh|er|like|you know|actually|basically|literally)\b/gi);
    if (fillers) fillerWordCount += fillers.length;
  }

  const minutes = Math.max(0.25, totalDurationSec / 60);
  const wordsPerMinute = Math.min(240, Math.max(60, Math.round(totalWords / minutes)));

  let pacingAssessment = 'Measured & Conversational (110–155 WPM)';
  if (wordsPerMinute > 165) pacingAssessment = 'Fast-Paced (Consider strategic pauses for emphasis)';
  else if (wordsPerMinute < 105) pacingAssessment = 'Deliberate / Slow (Consider tightening response flow)';

  return {
    measuredFromAudio: true,
    totalDurationSec,
    totalSpokenWords: totalWords,
    wordsPerMinute,
    fillerWordCount,
    pacingAssessment,
    note: 'Voice delivery indicators reflect observable speaking pace, duration, and filler frequency — not psychological confidence.'
  };
}

function buildFallbackComprehensiveReport({ targetRole, company, interviewType, mode, sessionTurns }) {
  const turnFeedback = sessionTurns.map((turn, idx) => {
    const ans = (turn.answer || '').trim();
    const words = ans.split(/\s+/).filter(Boolean).length;
    const hasMetrics = /(\d+%|\$\d+|\b\d+x\b|\bms\b|\bseconds?\b)/i.test(ans);
    const hasStructure = /(situation|context|problem|architecture|tradeoff|because|result|outcome|impact)/i.test(ans);

    let score = 68;
    if (words >= 25) score += 10;
    if (words >= 50) score += 5;
    if (hasMetrics) score += 8;
    if (hasStructure) score += 6;
    score = Math.min(96, Math.max(55, score));

    const isBehavioral = interviewType === 'Behavioral' || interviewType === 'HR / Screening';
    const frameworkLabel = isBehavioral ? 'STAR Framework (Situation, Task, Action, Result)' : 'Context -> Architecture -> Tradeoffs -> Quantified Outcome';

    const improvedAnswer = isBehavioral
      ? `[Situation & Task] While leading a high-priority release at my previous team, we faced tight cross-team dependencies and scope ambiguity. My task was to align stakeholders and deliver reliably.\n[Action] I facilitated a technical scoping session, broke the deliverable into incremental milestones, and established automated verification gates.\n[Result] We shipped 2 days ahead of schedule with zero post-release P1 incidents and improved team sprint predictability by 25%.`
      : `[Context] To address "${turn.question.slice(0, 65)}...", I first establish clear throughput, latency, and consistency SLAs.\n[Architecture & Tradeoffs] I separate synchronous user-facing validation from asynchronous worker processing via an idempotent queue, trading strict synchronous blocking for higher resilience and horizontal scalability.\n[Outcome] In production, this pattern eliminated duplicate executions, kept p99 latency under 120ms, and allowed safe retries during downstream outages.`;

    return {
      questionIndex: idx,
      question: turn.question,
      userAnswer: ans || '(No written/transcribed response recorded)',
      score,
      critique: words < 25
        ? 'Answer was concise but lacked concrete supporting detail and measurable outcome.'
        : hasMetrics
          ? 'Strong response incorporating concrete specifics; tighten the transition from problem framing to outcome.'
          : 'Solid conceptual structure; adding explicit metrics (%, latency, scale) will elevate impact.',
      improvedAnswer,
      improvementFramework: frameworkLabel,
    };
  });

  const avgScore = Math.round(turnFeedback.reduce((sum, t) => sum + t.score, 0) / Math.max(1, turnFeedback.length));
  const clarity = Math.min(95, avgScore + 2);
  const structureStar = Math.min(95, avgScore - 1);
  const technicalDepth = interviewType === 'HR / Screening' ? Math.min(92, avgScore) : Math.min(95, avgScore - 2);
  const relevance = Math.min(96, avgScore + 3);
  const examplesAndMetrics = sessionTurns.some(t => /(\d+%|\$\d+|\b\d+x\b)/i.test(t.answer || '')) ? Math.min(94, avgScore + 2) : Math.max(62, avgScore - 10);

  let simulatedReadinessSignal = 'Solid Performance (Hire Benchmark)';
  if (avgScore >= 87) simulatedReadinessSignal = 'Strong Performance (Strong Hire Benchmark)';
  else if (avgScore < 72) simulatedReadinessSignal = 'Foundational (Needs Targeted Practice)';
  else if (avgScore < 79) simulatedReadinessSignal = 'Developing (Leaning Benchmark)';

  return {
    simulatedReadinessSignal,
    disclaimer: 'Simulated AI Practice Feedback — Generated for interview preparation and coaching purposes only. This does not represent an actual employer hiring decision.',
    overallScore: avgScore,
    contentMetrics: {
      clarity,
      structureStar,
      technicalDepth,
      relevance,
      examplesAndMetrics,
    },
    executiveSummary: `In this ${interviewType} practice session for ${targetRole}${company ? ` (${company})` : ''}, you achieved a simulated score of ${avgScore}/100 across ${sessionTurns.length} question(s). Your strongest signal was content relevance (${relevance}%), while adding explicit quantified results (${examplesAndMetrics}%) represents the highest-leverage opportunity to reach Strong Hire benchmark.`,
    strengths: [
      `Maintained strong relevance to ${targetRole} expectations throughout the ${interviewType} round.`,
      `Communicated clearly using domain-appropriate engineering and problem-solving terminology.`,
    ],
    areasForImprovement: [
      'Anchor every technical decision or behavioral story with explicit before/after metrics (latency, revenue, reliability, or time saved).',
      'Lead answers with a 1-sentence executive summary before diving into step-by-step execution details.',
    ],
    turnFeedback,
    practicePlan: {
      focusAreas: [
        `${interviewType} Answer Structuring (${interviewType === 'Behavioral' ? 'STAR Method' : 'Tradeoffs & Failure Modes'})`,
        'Quantifying Impact & System Scale Metrics',
        'Handling Live Follow-Up Probing Concisely',
      ],
      drills: [
        {
          dayOrPhase: 'Days 1–2',
          topic: 'Quantified Storytelling Drill',
          exercise: 'Rewrite your top 3 resume project bullets using Action -> Architecture Tradeoff -> Verified Metric format.',
        },
        {
          dayOrPhase: 'Days 3–4',
          topic: `${interviewType} Deep-Dive Simulation`,
          exercise: `Practice 2 timed 3-minute responses on ${targetRole} edge cases, focusing on what could fail at 10x scale.`,
        },
        {
          dayOrPhase: 'Days 5–7',
          topic: 'Full Dress Rehearsal',
          exercise: 'Run a full 5-question Voice Mock Interview with live follow-ups and verify WPM stays between 120–150 WPM.',
        },
      ],
      likelyNextQuestions: [
        `What single technical decision in your most recent project would you redesign today if starting from scratch?`,
        `Walk me through how you debugged a subtle concurrency, state, or data consistency issue in production.`,
        `Tell me about a time you pushed back on scope or timeline to protect system quality.`,
      ],
      revisionChecklist: [
        'Prepare 3 versatile STAR stories covering Conflict, Production Failure, and Cross-Team Leadership.',
        'Review key tradeoffs: SQL vs NoSQL, Sync vs Async queues, Caching invalidation strategies.',
        'Rehearse a crisp 90-second self-introduction tailored directly to the target JD.',
      ],
    },
  };
}

async function generateComprehensiveInterviewReport(params) {
  const {
    targetRole = 'Senior Full Stack Engineer',
    company = '',
    interviewType = 'Technical',
    mode = 'text',
    sessionTurns = [],
    resumeContext = '',
    jobDescription = '',
  } = params;

  const fallbackFn = () => buildFallbackComprehensiveReport(params);

  const prompt = `
You are an expert interview coaching panel synthesizing a completed ${interviewType} mock interview session for ${targetRole}${company ? ` at ${company}` : ''}.
Response Mode Used: ${mode}

Session Transcript Turns:
${JSON.stringify(sessionTurns).slice(0, 8000)}

Resume & JD Context:
Resume: ${(resumeContext || 'N/A').slice(0, 1500)}
JD: ${(jobDescription || 'N/A').slice(0, 1500)}

CRITICAL EVALUATION RELIABILITY RULES:
1. Evaluate ONLY observable content quality metrics: clarity, structureStar, technicalDepth, relevance, examplesAndMetrics (each integer 0-100). NEVER invent psychological "confidence" scores from text.
2. Frame "simulatedReadinessSignal" strictly as one of:
   - "Strong Performance (Strong Hire Benchmark)"
   - "Solid Performance (Hire Benchmark)"
   - "Developing (Leaning Benchmark)"
   - "Foundational (Needs Targeted Practice)"
3. For each turn in "turnFeedback", write a strong, specific "improvedAnswer" using STAR (if Behavioral/HR) or Context -> Architecture -> Tradeoffs -> Outcome (if Technical/Project Deep-Dive).
4. Provide a realistic, actionable "practicePlan" with drills, likely follow-up questions, and revision checklist.

Return STRICTLY valid JSON without markdown fences:
{
  "simulatedReadinessSignal": "Solid Performance (Hire Benchmark)",
  "disclaimer": "Simulated AI Practice Feedback — Generated for interview preparation and coaching purposes only. This does not represent an actual employer hiring decision.",
  "overallScore": 84,
  "contentMetrics": {
    "clarity": 85,
    "structureStar": 82,
    "technicalDepth": 86,
    "relevance": 88,
    "examplesAndMetrics": 78
  },
  "executiveSummary": "...",
  "strengths": ["...", "..."],
  "areasForImprovement": ["...", "..."],
  "turnFeedback": [
    {
      "questionIndex": 0,
      "question": "...",
      "userAnswer": "...",
      "score": 84,
      "critique": "...",
      "improvedAnswer": "...",
      "improvementFramework": "STAR / Structured Technical"
    }
  ],
  "practicePlan": {
    "focusAreas": ["...", "..."],
    "drills": [
      { "dayOrPhase": "Days 1-2", "topic": "...", "exercise": "..." }
    ],
    "likelyNextQuestions": ["...", "..."],
    "revisionChecklist": ["...", "..."]
  }
}
`;

  const { data, isFallback, validationIssues } = await callGeminiValidated(prompt, AIReportOutputSchema, fallbackFn);

  // Strictly separate Voice Delivery Indicators (null in text mode, computed ONLY for voice)
  const deliveryIndicators = computeVoiceDeliveryIndicators(mode, sessionTurns);

  return {
    ...data,
    mode,
    deliveryIndicators,
    deliveryNote: (mode === 'audio' || mode === 'face-to-face')
      ? 'Observable acoustic/delivery metrics computed from spoken duration and transcript.'
      : 'Text Mode — Vocal delivery indicators not measured from written text alone.',
    isFallback,
    validationIssues,
  };
}

/**
 * Server-side multimodal transcription using Gemini when browser Web Speech API
 * is unavailable or captured an empty transcript.
 */
async function transcribeAudioWithGemini(filePath, mimeType = 'audio/webm') {
  const model = getGeminiModel();
  if (!model || !filePath || !fs.existsSync(filePath)) {
    return { transcript: '', engine: 'unavailable' };
  }

  try {
    const audioBytes = fs.readFileSync(filePath);
    if (!audioBytes || audioBytes.length < 100) {
      return { transcript: '', engine: 'empty' };
    }
    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: mimeType || 'audio/webm',
          data: audioBytes.toString('base64'),
        },
      },
      'Transcribe the candidate\'s spoken interview answer cleanly into plain text. Preserve technical terms verbatim. If silent or inaudible, return an empty string.',
    ]);
    const transcript = (result?.response?.text() || '').trim();
    return { transcript, engine: 'gemini-audio' };
  } catch (err) {
    console.warn('[Gemini] Audio transcription fallback notice:', err.message);
    return { transcript: '', engine: 'error' };
  }
}

module.exports = {
  parseResume,
  tailorCoverLetter,
  generateInterviewQuestions,
  evaluateInterviewAnswer,
  transcribeAudioWithGemini,
  callGeminiValidated,
  generatePersonalizedInterview,
  generateLiveFollowUp,
  generateComprehensiveInterviewReport,
  computeVoiceDeliveryIndicators,
};
