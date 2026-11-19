// ================================================================
//  worker/firebase/admin.js
//  Firebase Admin SDK initialization & Firestore collections helper
// ================================================================

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const config = require('../config');

function initFirebase() {
  if (admin.apps.length > 0) return admin.app();

  // Priority 1: Service Account JSON String in Environment Variable
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      admin.initializeApp({
        credential: admin.credential.cert(sa),
        projectId: config.FIREBASE_PROJECT_ID,
        storageBucket: `${config.FIREBASE_PROJECT_ID}.appspot.com`,
      });
      console.log(`🔥 Firebase Admin initialized via FIREBASE_SERVICE_ACCOUNT_JSON env`);
      return admin.app();
    } catch (e) {
      console.warn(`[Firebase] In-memory service account JSON parse failed: ${e.message}`);
    }
  }

  // Priority 2: Service Account Base64 in Environment Variable
  if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    try {
      const decoded = Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8');
      const sa = JSON.parse(decoded);
      admin.initializeApp({
        credential: admin.credential.cert(sa),
        projectId: config.FIREBASE_PROJECT_ID,
        storageBucket: `${config.FIREBASE_PROJECT_ID}.appspot.com`,
      });
      console.log(`🔥 Firebase Admin initialized via FIREBASE_SERVICE_ACCOUNT_BASE64 env`);
      return admin.app();
    } catch (e) {
      console.warn(`[Firebase] In-memory service account Base64 parse failed: ${e.message}`);
    }
  }

  // Priority 3: Service Account Key File on Disk
  if (fs.existsSync(config.FIREBASE_SERVICE_ACCOUNT_PATH)) {
    try {
      const sa = JSON.parse(fs.readFileSync(config.FIREBASE_SERVICE_ACCOUNT_PATH, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(sa),
        projectId: config.FIREBASE_PROJECT_ID,
        storageBucket: `${config.FIREBASE_PROJECT_ID}.appspot.com`,
      });
      console.log(`🔥 Firebase Admin initialized via ${config.FIREBASE_SERVICE_ACCOUNT_PATH}`);
      return admin.app();
    } catch (e) {
      console.warn(`[Firebase] Service account load failed: ${e.message}`);
    }
  }

  // Priority 4: Project ID Default / ADC
  try {
    admin.initializeApp({
      projectId: config.FIREBASE_PROJECT_ID,
      storageBucket: `${config.FIREBASE_PROJECT_ID}.appspot.com`,
    });
    console.log(`🔥 Firebase Admin initialized with project: ${config.FIREBASE_PROJECT_ID}`);
    return admin.app();
  } catch (e) {
    console.error(`❌ Firebase Admin initialization failed: ${e.message}`);
    return null;
  }
}

initFirebase();

const db = admin.apps.length > 0 ? admin.firestore() : null;
const FieldValue = admin.firestore.FieldValue;

module.exports = {
  admin,
  db,
  FieldValue,

  // Task listener
  listenToTasks(handler) {
    if (!db) {
      console.warn('⚠️ Firestore not available. Task listener disabled.');
      return () => {};
    }
    console.log('👀 Listening for PENDING tasks in Firestore collection "tasks"...');
    return db.collection('tasks')
      .where('status', '==', 'PENDING')
      .onSnapshot(snapshot => {
        snapshot.docChanges().forEach(change => {
          if (change.type === 'added') {
            const task = { id: change.doc.id, ...change.doc.data() };
            handler(task);
          }
        });
      }, err => console.error('Firestore task listener error:', err.message));
  },

  async updateTask(taskId, updates) {
    if (!db || !taskId) return;
    try {
      await db.collection('tasks').doc(taskId).set({
        ...updates,
        updated_at: FieldValue.serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.error(`Error updating task ${taskId}:`, e.message);
    }
  },

  async logTaskEvent(taskId, message) {
    if (!db || !taskId) return;
    try {
      await db.collection('tasks').doc(taskId).update({
        logs: FieldValue.arrayUnion({
          message,
          timestamp: new Date().toISOString(),
        }),
      });
    } catch (_) {}
  },

  async saveJob(job) {
    if (!db) return;
    const id = job.id || `job_${Date.now()}`;
    await db.collection('jobs').doc(id).set({
      ...job,
      created_at: FieldValue.serverTimestamp(),
    }, { merge: true });
  },

  async saveApplication(app) {
    if (!db) return;
    const id = app.id || `app_${Date.now()}`;
    await db.collection('applications').doc(id).set({
      ...app,
      applied_at: FieldValue.serverTimestamp(),
    }, { merge: true });
  },

  async saveLead(lead) {
    if (!db) return;
    const id = lead.id || `lead_${Date.now()}`;
    await db.collection('leads').doc(id).set({
      ...lead,
      updated_at: FieldValue.serverTimestamp(),
    }, { merge: true });
  },

  async savePost(post) {
    if (!db) return;
    const id = post.id || `post_${Date.now()}`;
    await db.collection('posts').doc(id).set({
      ...post,
      created_at: FieldValue.serverTimestamp(),
    }, { merge: true });
  },

  async getAnswerBank() {
    const defaults = {
      years_experience: '4',
      work_authorization: 'Yes',
      sponsorship_required: 'No',
      current_city: 'Bengaluru',
      english_proficiency: 'Professional',
      notice_period: 'Immediately',
      expected_salary: 'Open to discussion',
      phone: '+1 555-019-2834',
    };
    if (!db) return defaults;
    try {
      const doc = await db.collection('settings').doc('answer_bank').get();
      if (doc.exists) return { ...defaults, ...doc.data() };
    } catch (e) {
      console.warn('Failed to load answer bank:', e.message);
    }
    return defaults;
  },

  async logActivity(type, icon, message) {
    if (!db) return;
    try {
      await db.collection('activity_logs').add({
        type,
        icon,
        message,
        timestamp: FieldValue.serverTimestamp(),
      });
    } catch (_) {}
  },

  /**
   * Atomic Transaction Rate Limiter:
   * Checks current daily quota and increments atomically.
   */
  async checkAndIncrementDailyQuota(quotaKey, maxLimit) {
    if (!db) return { allowed: true, current: 0 };
    const today = new Date().toISOString().split('T')[0];
    const quotaRef = db.collection('daily_quotas').doc(today);

    return db.runTransaction(async (transaction) => {
      const snap = await transaction.get(quotaRef);
      const data = snap.exists ? snap.data() : {};
      const current = data[quotaKey] || 0;

      if (current >= maxLimit) {
        return { allowed: false, current, limit: maxLimit, date: today };
      }

      transaction.set(quotaRef, {
        [quotaKey]: current + 1,
        updated_at: FieldValue.serverTimestamp(),
      }, { merge: true });

      return { allowed: true, current: current + 1, limit: maxLimit, date: today };
    });
  },

  /**
   * Atomic Task Lease Claiming:
   * Prevents two workers from claiming the same PENDING task.
   */
  async claimTaskAtomic(taskId, workerId, leaseMs = 300000) {
    if (!db || !taskId) return false;
    const taskRef = db.collection('tasks').doc(taskId);

    return db.runTransaction(async (transaction) => {
      const snap = await transaction.get(taskRef);
      if (!snap.exists) return false;
      const data = snap.data();

      const now = Date.now();
      const leaseExpires = data.lease_expires_at ? data.lease_expires_at.toMillis() : 0;
      const isClaimable = data.status === 'PENDING' || (data.status === 'RUNNING' && leaseExpires < now);

      if (!isClaimable) {
        return false;
      }

      transaction.update(taskRef, {
        status: 'RUNNING',
        locked_by: workerId,
        lease_expires_at: admin.firestore.Timestamp.fromMillis(now + leaseMs),
        started_at: new Date().toISOString(),
        updated_at: FieldValue.serverTimestamp(),
      });

      return true;
    });
  },

  /**
   * Heartbeat to renew lease on long-running task
   */
  async renewTaskLease(taskId, workerId, leaseMs = 300000) {
    if (!db || !taskId) return false;
    const taskRef = db.collection('tasks').doc(taskId);

    return db.runTransaction(async (transaction) => {
      const snap = await transaction.get(taskRef);
      if (!snap.exists) return false;
      const data = snap.data();

      if (data.locked_by !== workerId || data.status !== 'RUNNING') {
        return false;
      }

      const now = Date.now();
      transaction.update(taskRef, {
        lease_expires_at: admin.firestore.Timestamp.fromMillis(now + leaseMs),
        updated_at: FieldValue.serverTimestamp(),
      });

      return true;
    });
  },

  /**
   * Atomic task completion with lease ownership verification
   */
  async completeTaskAtomic(taskId, workerId, status, result = {}) {
    if (!db || !taskId) return false;
    const taskRef = db.collection('tasks').doc(taskId);

    return db.runTransaction(async (transaction) => {
      const snap = await transaction.get(taskRef);
      if (!snap.exists) return false;
      const data = snap.data();

      // Ensure worker owns the task lease
      if (data.locked_by && data.locked_by !== workerId) {
        console.warn(`Worker ${workerId} tried to complete task owned by ${data.locked_by}`);
        return false;
      }

      transaction.update(taskRef, {
        status,
        result,
        completed_at: new Date().toISOString(),
        locked_by: null,
        lease_expires_at: null,
        updated_at: FieldValue.serverTimestamp(),
      });

      return true;
    });
  }
};

