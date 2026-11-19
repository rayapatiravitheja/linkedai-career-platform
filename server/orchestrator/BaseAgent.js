// ================================================================
//  server/orchestrator/BaseAgent.js
//  Abstract Standardized Base Contract for Autonomous Agents
// ================================================================

class BaseAgent {
  /**
   * @param {string} name - Unique identifier for the agent (e.g. 'job-scout')
   */
  constructor(name) {
    if (!name) throw new Error('Agent must define a unique name');
    this.name = name;
  }

  /**
   * Validates incoming payload against agent requirements prior to execution
   * @param {import('./ExecutionContext').ExecutionContext} context
   * @param {object} payload
   * @returns {Promise<boolean>}
   */
  async validate(context, payload) {
    return true;
  }

  /**
   * Core execution unit
   * @param {import('./ExecutionContext').ExecutionContext} context
   * @param {object} payload
   * @returns {Promise<object>} - Execution result data
   */
  async execute(context, payload) {
    throw new Error(`Agent [${this.name}] has not implemented execute()`);
  }

  /**
   * Differentiated recovery handler when execution encounters an error
   * @param {import('./ExecutionContext').ExecutionContext} context
   * @param {Error} error
   * @returns {Promise<{ recovered: boolean, retry: boolean, action: string }>}
   */
  async recover(context, error) {
    return {
      recovered: false,
      retry: false,
      action: 'HALT',
      message: error.message,
    };
  }

  /**
   * Inspects agent health and readiness
   */
  async getStatus(context) {
    return {
      name: this.name,
      status: 'READY',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Helper to format standardized agent execution output
   */
  formatResult(success, taskId, data = {}, metrics = {}, error = null) {
    return {
      success,
      agent: this.name,
      taskId,
      data,
      metrics: {
        durationMs: metrics.durationMs || 0,
        ...metrics,
      },
      error: error ? (error.message || String(error)) : null,
    };
  }
}

module.exports = {
  BaseAgent,
};

