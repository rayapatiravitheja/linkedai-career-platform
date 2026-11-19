// ================================================================
//  server/orchestrator/AgentOrchestrator.js
//  Master Orchestration Engine: Lease Locking, Heartbeat, Recovery
// ================================================================

const { agentRegistry } = require('./AgentRegistry');
const { ExecutionContext } = require('./ExecutionContext');
const { 
  claimTaskAtomic, 
  renewTaskLease, 
  completeTaskAtomic, 
  logTaskEvent,
  checkAndIncrementDailyQuota 
} = require('../firebase/admin');
const { validateTaskPayload } = require('../middleware/validate');
const { createScopedLogger } = require('../utils/logger');
const config = require('../config');

class AgentOrchestrator {
  constructor() {
    this.workerId = `worker_${process.pid}_${Math.random().toString(36).slice(2, 7)}`;
    this.logger = createScopedLogger('AgentOrchestrator');
    this.activeHeartbeats = new Map();
    this.isProcessing = false;
  }

  startHeartbeat(taskId) {
    if (this.activeHeartbeats.has(taskId)) return;
    
    // Heartbeat every 60 seconds to renew the 5-minute lease
    const interval = setInterval(async () => {
      try {
        const renewed = await renewTaskLease(taskId, this.workerId, 300000);
        if (!renewed) {
          this.logger.warn({ taskId }, 'Heartbeat lease renewal was rejected (lease lost or task completed)');
          this.stopHeartbeat(taskId);
        } else {
          this.logger.debug({ taskId }, 'Renewed task lease heartbeat');
        }
      } catch (err) {
        this.logger.warn({ taskId, err: err.message }, 'Error in lease renewal heartbeat');
      }
    }, 60000);

    this.activeHeartbeats.set(taskId, interval);
  }

  stopHeartbeat(taskId) {
    const interval = this.activeHeartbeats.get(taskId);
    if (interval) {
      clearInterval(interval);
      this.activeHeartbeats.delete(taskId);
    }
  }

  /**
   * Main entry point to process a detected task
   */
  async processTask(rawTask) {
    const taskId = rawTask.id || rawTask.taskId;
    if (!taskId) return;

    // 1. Atomic Lease Claiming (prevents race conditions & duplicate executions)
    const claimed = await claimTaskAtomic(taskId, this.workerId, 300000);
    if (!claimed) {
      this.logger.debug({ taskId }, 'Task already claimed or not in claimable state');
      return;
    }

    this.logger.info({ taskId, type: rawTask.type, workerId: this.workerId }, '🚀 Claimed task lease successfully');
    this.startHeartbeat(taskId);

    const taskType = rawTask.type;
    const payload = rawTask.payload || {};

    // 2. Validate Task Boundary Payload
    const validation = validateTaskPayload(taskType, payload);
    if (!validation.success) {
      const errMsg = `Payload validation rejected: ${validation.error?.issues?.map(i => i.message).join(', ')}`;
      this.logger.error({ taskId, errMsg }, 'Task payload rejected at worker boundary');
      await logTaskEvent(taskId, `❌ ${errMsg}`);
      await completeTaskAtomic(taskId, this.workerId, 'FAILED', { error: errMsg });
      this.stopHeartbeat(taskId);
      return;
    }
    const validatedPayload = validation.data || payload;

    // 3. Rate Limit Quota Check (for side-effecting operations like Easy Apply)
    if (taskType === 'APPLY_JOB') {
      const quotaCheck = await checkAndIncrementDailyQuota('easy_apply', config.MAX_DAILY_APPLICATIONS);
      if (!quotaCheck.allowed) {
        const quotaMsg = `Daily application limit reached (${quotaCheck.current}/${quotaCheck.limit}). Pausing task to prevent account flagging.`;
        this.logger.warn({ taskId, quotaCheck }, quotaMsg);
        await logTaskEvent(taskId, `⚠️ ${quotaMsg}`);
        await completeTaskAtomic(taskId, this.workerId, 'FAILED', { error: quotaMsg, quotaReached: true });
        this.stopHeartbeat(taskId);
        return;
      }
    }

    // 4. Resolve Agent from Registry
    const agent = agentRegistry.get(taskType);
    if (!agent) {
      const noAgentMsg = `No registered agent found for task type: ${taskType}`;
      this.logger.error({ taskId, taskType }, noAgentMsg);
      await logTaskEvent(taskId, `❌ ${noAgentMsg}`);
      await completeTaskAtomic(taskId, this.workerId, 'FAILED', { error: noAgentMsg });
      this.stopHeartbeat(taskId);
      return;
    }

    // 5. Initialize Compartmentalized Execution Context
    const context = await ExecutionContext.create(rawTask, agent.name);

    // 6. Execute with Differentiated Recovery Handling
    const maxAttempts = 3;
    let attempt = 0;
    let result = null;
    let finalError = null;

    while (attempt < maxAttempts) {
      attempt++;
      try {
        await context.telemetry.logEvent(`Executing agent [${agent.name}] (attempt ${attempt}/${maxAttempts})...`);
        const agentOutput = await agent.execute(context, validatedPayload);
        
        result = agent.formatResult(
          true,
          taskId,
          agentOutput,
          { durationMs: context.telemetry.getDurationMs(), attempts: attempt }
        );
        break; // Success!
      } catch (err) {
        finalError = err;
        this.logger.warn({ taskId, attempt, err: err.message }, `Agent execution error on attempt ${attempt}`);

        // Invoke agent's differentiated recovery logic
        const recoveryDecision = await agent.recover(context, err);
        await context.telemetry.logEvent(`⚠️ Recovery assessment: ${recoveryDecision.action} — ${recoveryDecision.message || err.message}`);

        if (recoveryDecision.retry && attempt < maxAttempts) {
          const backoffMs = Math.min(1000 * Math.pow(2, attempt), 6000);
          await new Promise(r => setTimeout(r, backoffMs));
          continue;
        } else {
          // Non-retryable error (e.g. application submission uncertainty, auth failure)
          break;
        }
      }
    }

    // 7. Commit Final State
    this.stopHeartbeat(taskId);
    context.credentials.clearCredentials(); // Wipe sensitive memory

    if (result && result.success) {
      await completeTaskAtomic(taskId, this.workerId, 'COMPLETED', result.data);
      await context.telemetry.logEvent(`✅ Agent [${agent.name}] completed task in ${result.metrics.durationMs}ms`);
      this.logger.info({ taskId, durationMs: result.metrics.durationMs }, 'Task completed successfully');
    } else {
      const errDetails = finalError ? finalError.message : 'Unknown execution failure';
      await completeTaskAtomic(taskId, this.workerId, 'FAILED', { error: errDetails, attempts: attempt });
      await context.telemetry.logEvent(`❌ Task failed: ${errDetails}`);
      this.logger.error({ taskId, err: errDetails }, 'Task failed after recovery attempts');
    }
  }
}

// Global orchestrator singleton
const agentOrchestrator = new AgentOrchestrator();

module.exports = {
  AgentOrchestrator,
  agentOrchestrator,
};

