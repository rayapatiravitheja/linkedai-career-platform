// ================================================================
//  server/orchestrator/AgentRegistry.js
//  Registry & Factory for Autonomous Agents
// ================================================================

class AgentRegistry {
  constructor() {
    this.agents = new Map();
  }

  /**
   * Registers an agent instance under one or more task type keys
   */
  register(taskType, agentInstance) {
    this.agents.set(taskType, agentInstance);
  }

  /**
   * Retrieves registered agent by task type
   */
  get(taskType) {
    return this.agents.get(taskType) || null;
  }

  has(taskType) {
    return this.agents.has(taskType);
  }

  listRegisteredAgents() {
    return Array.from(this.agents.keys());
  }
}

// Global registry singleton
const globalRegistry = new AgentRegistry();

module.exports = {
  AgentRegistry,
  agentRegistry: globalRegistry,
};

