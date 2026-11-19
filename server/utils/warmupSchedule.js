// ================================================================
//  server/utils/warmupSchedule.js
//  Progressive Account Warm-Up & Anti-Detection Jitter Scheduler
// ================================================================

const { db } = require('../firebase/admin');
const { logger } = require('./logger');

/**
 * Account Warm-Up Tiers to protect LinkedIn account trust score:
 * Tier 1 (New / Inactive < 7 days): Max 5 Easy Applies / day, 5 Connections / day
 * Tier 2 (Warming 7 - 14 days): Max 10 Easy Applies / day, 10 Connections / day
 * Tier 3 (Established 14 - 30 days): Max 15 Easy Applies / day, 15 Connections / day
 * Tier 4 (Trusted 30+ days): Max 20 Easy Applies / day, 25 Connections / day
 */
const WARMUP_TIERS = [
  { tier: 1, minDays: 0, maxDays: 6, maxApplies: 5, maxConnections: 5, label: 'Cautious Warm-Up (Tier 1)' },
  { tier: 2, minDays: 7, maxDays: 13, maxApplies: 10, maxConnections: 10, label: 'Moderate Ramp-Up (Tier 2)' },
  { tier: 3, minDays: 14, maxDays: 29, maxApplies: 15, maxConnections: 15, label: 'Active Pipeline (Tier 3)' },
  { tier: 4, minDays: 30, maxDays: 99999, maxApplies: 20, maxConnections: 25, label: 'Full Autonomous (Tier 4)' }
];

/**
 * Calculates human-like randomized jitter delays between automated actions
 */
function getJitterDelayMs(baseMinSec = 3, baseMaxSec = 7) {
  // Gaussian-like randomized jitter
  const r1 = Math.random();
  const r2 = Math.random();
  const factor = (r1 + r2) / 2; // Central limit theorem clustering
  const spanMs = (baseMaxSec - baseMinSec) * 1000;
  return Math.floor(baseMinSec * 1000 + factor * spanMs);
}

/**
 * Retrieves the current warm-up status and calculated safe daily quota
 */
async function getAccountWarmupStatus() {
  const fallback = {
    tier: 2,
    label: 'Standard Safe (Tier 2)',
    daysActive: 7,
    maxDailyApplies: 10,
    maxDailyConnections: 10,
    todayApplied: 0,
    todayConnected: 0,
    remainingApplies: 10,
    remainingConnections: 10
  };

  if (!db) return fallback;

  try {
    const today = new Date().toISOString().split('T')[0];

    // Read application history count
    const [appsSnap, quotasSnap] = await Promise.all([
      db.collection('applications').orderBy('applied_at', 'asc').limit(1).get().catch(() => null),
      db.collection('daily_quotas').doc(today).get().catch(() => null)
    ]);

    let daysActive = 7; // Default assumption if no history
    if (appsSnap && !appsSnap.empty) {
      const firstAppDate = appsSnap.docs[0].data()?.applied_at;
      if (firstAppDate) {
        const firstTime = new Date(firstAppDate.toDate ? firstAppDate.toDate() : firstAppDate).getTime();
        const diffDays = Math.max(0, Math.floor((Date.now() - firstTime) / (1000 * 60 * 60 * 24)));
        daysActive = diffDays;
      }
    }

    // Determine current tier
    const activeTier = WARMUP_TIERS.find(t => daysActive >= t.minDays && daysActive <= t.maxDays) || WARMUP_TIERS[1];

    const quotaData = quotasSnap?.exists ? quotasSnap.data() : {};
    const todayApplied = quotaData.daily_applications || 0;
    const todayConnected = quotaData.daily_connections || 0;

    return {
      tier: activeTier.tier,
      label: activeTier.label,
      daysActive,
      maxDailyApplies: activeTier.maxApplies,
      maxDailyConnections: activeTier.maxConnections,
      todayApplied,
      todayConnected,
      remainingApplies: Math.max(0, activeTier.maxApplies - todayApplied),
      remainingConnections: Math.max(0, activeTier.maxConnections - todayConnected)
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Could not calculate dynamic account warmup status');
    return fallback;
  }
}

module.exports = {
  WARMUP_TIERS,
  getJitterDelayMs,
  getAccountWarmupStatus
};
