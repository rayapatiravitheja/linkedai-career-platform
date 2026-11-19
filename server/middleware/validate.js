// ================================================================
//  server/middleware/validate.js
//  Strict Zod Schemas for API Requests & Task Queue Boundaries
// ================================================================

const { z } = require('zod');

// 1. Strict LinkedIn URL Refinement
const linkedInJobUrlValidator = z.string().url().refine((urlStr) => {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const isLinkedIn = host === 'www.linkedin.com' || host === 'linkedin.com';
    const isJobPath = parsed.pathname.includes('/jobs/view/') || parsed.pathname.includes('/jobs/collections/');
    return isLinkedIn && isJobPath;
  } catch (_) {
    return false;
  }
}, {
  message: 'jobUrl must be a valid LinkedIn job URL with hostname www.linkedin.com and path /jobs/view/*',
});

// 2. Specific Task Schemas
const ScoutJobsSchema = z.object({
  keywords: z.string().min(2, 'Keywords must be at least 2 characters').max(100),
  location: z.string().min(1).max(100).default('Bengaluru'),
  easyApplyOnly: z.boolean().default(true),
  max_jobs: z.coerce.number().int().min(1).max(25).default(10),
  goal: z.string().max(200).optional(),
});

const ApplyJobSchema = z.object({
  jobUrl: linkedInJobUrlValidator,
  jobId: z.string().max(100).optional(),
  title: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
});

const ScoutLeadsSchema = z.object({
  role: z.string().min(2).max(100).default('Technical Recruiter'),
  company: z.string().max(100).optional(),
  location: z.string().max(100).default('Bengaluru'),
  maxLeads: z.coerce.number().int().min(1).max(20).default(5),
});

const SendConnectionSchema = z.object({
  profileUrl: z.string().url().refine((val) => {
    try {
      const u = new URL(val);
      return (u.hostname === 'www.linkedin.com' || u.hostname === 'linkedin.com') && u.pathname.includes('/in/');
    } catch { return false; }
  }, { message: 'profileUrl must be a valid LinkedIn profile URL (linkedin.com/in/*)' }),
  note: z.string().max(300, 'Connection note cannot exceed 300 characters').optional(),
});

// 3. Task Dispatch Envelope Schema
const TaskDispatchSchema = z.object({
  type: z.enum([
    'SCOUT_JOBS',
    'APPLY_JOB',
    'MANUAL_LOGIN',
    'INTERACTIVE_AUTH',
    'SCOUT_LEADS',
    'SEND_CONNECT',
    'PUBLISH_POST',
  ]),
  taskId: z.string().max(128).optional(),
  payload: z.record(z.any()).default({}),
});

// 4. Express HTTP Middleware Factory
function validateHttpBody(schema) {
  return (req, res, next) => {
    const parseResult = schema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        issues: parseResult.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      });
    }
    req.validatedBody = parseResult.data;
    next();
  };
}

// 5. Worker-Boundary Payload Validator
function validateTaskPayload(type, payload = {}) {
  switch (type) {
    case 'SCOUT_JOBS':
      return ScoutJobsSchema.safeParse(payload);
    case 'APPLY_JOB':
      return ApplyJobSchema.safeParse(payload);
    case 'SCOUT_LEADS':
      return ScoutLeadsSchema.safeParse(payload);
    case 'SEND_CONNECT':
      return SendConnectionSchema.safeParse(payload);
    default:
      return { success: true, data: payload };
  }
}

module.exports = {
  linkedInJobUrlValidator,
  ScoutJobsSchema,
  ApplyJobSchema,
  ScoutLeadsSchema,
  SendConnectionSchema,
  TaskDispatchSchema,
  validateHttpBody,
  validateTaskPayload,
};

