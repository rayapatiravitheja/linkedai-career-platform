// ================================================================
//  server/orchestrator/ExecutionContext.js
//  Compartmentalized Least-Privilege Contexts for Multi-Agent Execution
// ================================================================

const { logTaskEvent, getAnswerBank } = require('../firebase/admin');
const { createScopedLogger } = require('../utils/logger');
const cryptoVault = require('../utils/cryptoVault');
const config = require('../config');

class CandidateContext {
  constructor(answerBank = {}) {
    this.answers = answerBank;
    this.skills = answerBank.skills || '';
    this.headline = answerBank.headline || '';
    this.currentCity = answerBank.current_city || 'Bengaluru';
    this.yearsExperience = answerBank.years_experience || '3';
    this.phone = answerBank.phone || '';
  }

  static async loadFromFirestore() {
    const data = await getAnswerBank();
    return new CandidateContext(data);
  }
}

class TaskContext {
  constructor(task = {}) {
    this.taskId = task.id || task.taskId || `task_${Date.now()}`;
    this.type = task.type || 'UNKNOWN';
    this.status = task.status || 'PENDING';
    this.lockedBy = task.locked_by || null;
    this.leaseExpiresAt = task.lease_expires_at || null;
    this.createdAt = task.created_at || new Date().toISOString();
  }
}

class CredentialContext {
  constructor() {
    this._decryptedSession = null;
  }

  /**
   * Principle of least privilege: Session decrypted in-memory only when explicitly requested
   */
  async getDecryptedSession() {
    if (this._decryptedSession) return this._decryptedSession;
    if (cryptoVault.loadEncryptedSession) {
      try {
        this._decryptedSession = cryptoVault.loadEncryptedSession(config.SESSION_ENC_FILE);
      } catch (err) {
        console.warn('CredentialContext: Could not decrypt session:', err.message);
      }
    }
    return this._decryptedSession;
  }

  clearCredentials() {
    this._decryptedSession = null;
  }
}

class TelemetryContext {
  constructor(taskId, agentName) {
    this.taskId = taskId;
    this.agentName = agentName;
    this.startTime = Date.now();
    this.logger = createScopedLogger(agentName, taskId);
  }

  async logEvent(message, metadata = {}) {
    this.logger.info({ event: 'agent_step', ...metadata }, message);
    if (this.taskId) {
      await logTaskEvent(this.taskId, message);
    }
  }

  getDurationMs() {
    return Date.now() - this.startTime;
  }
}

class ExecutionContext {
  constructor({ candidateContext, taskContext, credentialContext, telemetryContext }) {
    this.candidate = candidateContext;
    this.task = taskContext;
    this.credentials = credentialContext;
    this.telemetry = telemetryContext;
  }

  static async create(task, agentName) {
    const candidateContext = await CandidateContext.loadFromFirestore();
    const taskContext = new TaskContext(task);
    const credentialContext = new CredentialContext();
    const telemetryContext = new TelemetryContext(taskContext.taskId, agentName);

    return new ExecutionContext({
      candidateContext,
      taskContext,
      credentialContext,
      telemetryContext,
    });
  }
}

module.exports = {
  ExecutionContext,
  CandidateContext,
  TaskContext,
  CredentialContext,
  TelemetryContext,
};

