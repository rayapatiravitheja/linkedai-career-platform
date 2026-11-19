const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const fs = require('fs');

const STORAGE_DIR = path.join(__dirname, 'storage');
const SESSIONS_DIR = path.join(STORAGE_DIR, 'sessions');
const SCREENSHOTS_DIR = path.join(STORAGE_DIR, 'screenshots');
const RESUMES_DIR = path.join(STORAGE_DIR, 'resumes');
const MEDIA_DIR = path.join(STORAGE_DIR, 'media');
const AUDIO_DIR = path.join(STORAGE_DIR, 'audio');

// Ensure directories exist
[STORAGE_DIR, SESSIONS_DIR, SCREENSHOTS_DIR, RESUMES_DIR, MEDIA_DIR, AUDIO_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

module.exports = {
  PORT: process.env.PORT || 5000,
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || 'linkedai-ef075',
  FIREBASE_SERVICE_ACCOUNT_PATH: process.env.FIREBASE_SERVICE_ACCOUNT_PATH 
    ? path.resolve(__dirname, process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
    : path.join(__dirname, 'serviceAccountKey.json'),
  
  // Gemini AI configuration (for Resume Parsing, Cover Letters, Mock Interview Evaluation)
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GROQ_API_KEY: process.env.GROQ_API_KEY || '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',

  // LinkedIn Credentials for Automated Login
  LINKEDIN_EMAIL: process.env.LINKEDIN_EMAIL || '',
  LINKEDIN_PASSWORD: process.env.LINKEDIN_PASSWORD || '',

  STORAGE_DIR,
  SESSIONS_DIR,
  SCREENSHOTS_DIR,
  RESUMES_DIR,
  MEDIA_DIR,
  AUDIO_DIR,
  SESSION_FILE: path.join(SESSIONS_DIR, 'linkedin_state.json'),
  SESSION_ENC_FILE: path.join(SESSIONS_DIR, 'linkedin_state.enc'),
  SESSION_SECRET_KEY: process.env.SESSION_SECRET_KEY || 'linkedai-default-secure-vault-key-2026',

  // Environment & Auth Policies
  NODE_ENV: process.env.NODE_ENV || 'development',
  ENABLE_AUTH_BYPASS: process.env.ENABLE_AUTH_BYPASS === 'true',

  // Strict Security & Rate Limiting
  MAX_DAILY_APPLICATIONS: parseInt(process.env.MAX_DAILY_APPLICATIONS || '15', 10),
  MAX_DAILY_CONNECTIONS: parseInt(process.env.MAX_DAILY_CONNECTIONS || '20', 10),
  HEADLESS: process.env.HEADLESS === 'true',
  DATA_PRIVACY_ENFORCED: true,
};
