// ================================================================
//  server/utils/logger.js
//  Structured JSON Logging via Pino for Observability & Telemetry
// ================================================================

const pino = require('pino');

const baseLogger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: {
    service: 'linkedai-engine',
    pid: process.pid,
  },
});

function createScopedLogger(moduleName, taskId = null) {
  return baseLogger.child({
    module: moduleName,
    ...(taskId ? { taskId } : {}),
  });
}

module.exports = {
  logger: baseLogger,
  createScopedLogger,
};

