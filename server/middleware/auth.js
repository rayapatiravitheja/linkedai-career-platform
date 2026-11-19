// ================================================================
//  server/middleware/auth.js
//  Firebase ID Token Verification & Strict Boundary Middleware
// ================================================================

const { admin } = require('../firebase/admin');
const { logger } = require('../utils/logger');

async function authenticateFirebaseUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  // Strict Development-Only Bypass Check (with mandatory warning logs)
  const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;
  const allowBypass = isDev && process.env.ENABLE_AUTH_BYPASS === 'true';

  if (!token) {
    if (allowBypass) {
      logger.warn({
        event: 'auth_bypass_invoked',
        path: req.path,
        method: req.method,
        ip: req.ip,
      }, '⚠️ AUTH_BYPASS active: development request permitted without Firebase token');

      req.user = {
        uid: 'dev_local_admin',
        email: 'developer@localhost',
        role: 'admin',
        isBypass: true,
      };
      return next();
    }

    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing or malformed Authorization header. Bearer Firebase ID token required.',
    });
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: decodedToken.role || 'user',
      isBypass: false,
    };
    next();
  } catch (err) {
    logger.warn({ event: 'auth_token_rejected', err: err.message, path: req.path }, 'Rejected invalid Firebase ID token');
    
    // In dev mode, if token verification fails (e.g., token expired while developing) and bypass is set:
    if (allowBypass) {
      logger.warn({ path: req.path }, 'Falling back to dev bypass after token verification failure');
      req.user = { uid: 'dev_local_admin', email: 'developer@localhost', isBypass: true };
      return next();
    }

    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or expired Firebase authentication token.',
    });
  }
}

module.exports = {
  authenticateFirebaseUser,
};

