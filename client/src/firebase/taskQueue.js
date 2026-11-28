import { 
  collection, 
  addDoc, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from './config';

const SERVER_BASE_URL = 'http://localhost:5000';

// -------------------------------------------------------------
// Enqueue a Task for the Worker Agent
// (Uses Server Admin SDK bridge first, falls back to direct Firestore, with deterministic Idempotency)
// -------------------------------------------------------------
export async function enqueueTask(type, payload = {}, customTaskId = null) {
  const deterministicId = customTaskId || `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const res = await fetch(`${SERVER_BASE_URL}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId: deterministicId, type, payload }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.taskId || deterministicId;
    }
  } catch (err) {
    console.warn('Backend server offline, falling back to direct Firestore:', err.message);
  }

  // Fallback to client Firestore SDK with deterministic document ID (prevents duplicates)
  if (db) {
    try {
      const taskRef = doc(db, 'tasks', deterministicId);
      await setDoc(taskRef, {
        type,
        payload,
        status: 'PENDING',
        logs: [
          {
            message: `Task ${type} dispatched from React UI`,
            timestamp: new Date().toISOString()
          }
        ],
        created_at: serverTimestamp(),
        updated_at: serverTimestamp()
      }, { merge: true });
      return deterministicId;
    } catch (e) {
      console.warn('Direct Firestore queue fallback notice:', e.message);
    }
  }

  return deterministicId;
}

// -------------------------------------------------------------
// Real-time Subscriptions (with Server Polling Fallback)
// -------------------------------------------------------------
export function subscribeToTasks(callback) {
  let unsubFirestore = () => {};
  let pollInterval = null;

  if (db) {
    try {
      const q = query(collection(db, 'tasks'), orderBy('created_at', 'desc'), limit(15));
      unsubFirestore = onSnapshot(q, (snapshot) => {
        const tasks = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        callback(tasks);
      }, () => {
        // Fallback: poll server API if client permissions are locked
        if (!pollInterval) {
          const fetchTasks = async () => {
            try {
              const res = await fetch(`${SERVER_BASE_URL}/api/tasks`);
              if (res.ok) {
                const data = await res.json();
                if (data.tasks) callback(data.tasks);
              }
            } catch (_) {}
          };
          fetchTasks();
          pollInterval = setInterval(fetchTasks, 3000);
        }
      });
    } catch (e) {
      // ignore
    }
  }

  return () => {
    unsubFirestore();
    if (pollInterval) clearInterval(pollInterval);
  };
}

export function subscribeToJobs(callback) {
  let unsubFirestore = () => {};
  let pollInterval = null;

  if (db) {
    try {
      const q = query(collection(db, 'jobs'), orderBy('created_at', 'desc'), limit(50));
      unsubFirestore = onSnapshot(q, (snapshot) => {
        const jobs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        callback(jobs);
      }, () => {
        if (!pollInterval) {
          const fetchJobs = async () => {
            try {
              const res = await fetch(`${SERVER_BASE_URL}/api/jobs`);
              if (res.ok) {
                const data = await res.json();
                if (data.jobs) callback(data.jobs);
              }
            } catch (_) {}
          };
          fetchJobs();
          pollInterval = setInterval(fetchJobs, 4000);
        }
      });
    } catch (e) {}
  }

  return () => {
    unsubFirestore();
    if (pollInterval) clearInterval(pollInterval);
  };
}

export function subscribeToApplications(callback) {
  let unsubFirestore = () => {};
  let pollInterval = null;

  if (db) {
    try {
      const q = query(collection(db, 'applications'), orderBy('applied_at', 'desc'), limit(100));
      unsubFirestore = onSnapshot(q, (snapshot) => {
        const apps = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        callback(apps);
      }, () => {
        if (!pollInterval) {
          const fetchApps = async () => {
            try {
              const res = await fetch(`${SERVER_BASE_URL}/api/applications`);
              if (res.ok) {
                const data = await res.json();
                if (data.applications) callback(data.applications);
              }
            } catch (_) {}
          };
          fetchApps();
          pollInterval = setInterval(fetchApps, 4000);
        }
      });
    } catch (e) {}
  }

  return () => {
    unsubFirestore();
    if (pollInterval) clearInterval(pollInterval);
  };
}

export function subscribeToLeads(callback) {
  if (!db) return () => {};
  try {
    const q = query(collection(db, 'leads'), orderBy('updated_at', 'desc'), limit(50));
    return onSnapshot(q, (snapshot) => {
      const leads = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(leads);
    }, () => {});
  } catch (e) {
    return () => {};
  }
}

export function subscribeToPosts(callback) {
  if (!db) return () => {};
  try {
    const q = query(collection(db, 'posts'), orderBy('created_at', 'desc'), limit(30));
    return onSnapshot(q, (snapshot) => {
      const posts = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(posts);
    }, () => {});
  } catch (e) {
    return () => {};
  }
}

export function subscribeToSettings(callback) {
  if (!db) return () => {};
  try {
    const docRef = doc(db, 'settings', 'answer_bank');
    return onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        callback(docSnap.data());
      } else {
        callback(null);
      }
    }, () => {});
  } catch (e) {
    return () => {};
  }
}

// -------------------------------------------------------------
// Mutation Helpers
// -------------------------------------------------------------
export async function updateAnswerBank(settings) {
  try {
    await fetch(`${SERVER_BASE_URL}/api/settings/answer-bank`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
  } catch (_) {}

  if (db) {
    try {
      const docRef = doc(db, 'settings', 'answer_bank');
      await setDoc(docRef, {
        ...settings,
        updated_at: serverTimestamp()
      }, { merge: true });
    } catch (_) {}
  }
}

export async function updateApplicationStatus(appId, newStatus) {
  if (!db || !appId) return;
  try {
    const docRef = doc(db, 'applications', appId);
    await updateDoc(docRef, {
      status: newStatus,
      updated_at: serverTimestamp()
    });
  } catch (_) {}
}

export async function saveJobToFirestore(job) {
  if (!db) return;
  try {
    const id = job.id || `job_${Date.now()}`;
    const docRef = doc(db, 'jobs', id);
    await setDoc(docRef, {
      ...job,
      created_at: serverTimestamp()
    }, { merge: true });
  } catch (_) {}
}

export async function saveApplicationToFirestore(app) {
  if (!db) return;
  try {
    const id = app.id || `app_${Date.now()}`;
    const docRef = doc(db, 'applications', id);
    await setDoc(docRef, {
      ...app,
      applied_at: serverTimestamp()
    }, { merge: true });
  } catch (_) {}
}

export async function saveLeadToFirestore(lead) {
  try {
    await fetch(`${SERVER_BASE_URL}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lead),
    });
  } catch (_) {}

  if (db) {
    try {
      const id = lead.id || `lead_${Date.now()}`;
      const docRef = doc(db, 'leads', id);
      await setDoc(docRef, {
        ...lead,
        updated_at: serverTimestamp()
      }, { merge: true });
    } catch (_) {}
  }
}

export async function deleteLeadFromFirestore(leadId) {
  try {
    await fetch(`${SERVER_BASE_URL}/api/leads/${leadId}`, {
      method: 'DELETE',
    });
  } catch (_) {}

  if (db && leadId) {
    try {
      const docRef = doc(db, 'leads', leadId);
      await deleteDoc(docRef);
    } catch (_) {}
  }
}

export async function updateLeadNoteInFirestore(leadId, note) {
  if (db && leadId) {
    try {
      const docRef = doc(db, 'leads', leadId);
      await updateDoc(docRef, {
        note: (note || '').slice(0, 195),
        updated_at: serverTimestamp()
      });
    } catch (_) {}
  }
}

export async function generateConnectionNoteApi(name, headline, goal = '', tone = 'direct') {
  try {
    const res = await fetch(`${SERVER_BASE_URL}/api/networking/generate-note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, headline, goal, tone }),
    });
    const data = await res.json();
    if (data.success && data.note) {
      return data.note;
    }
  } catch (_) {}
  
  const firstName = (name || '').split(' ')[0] || 'there';
  return `Hi ${firstName}, came across your recruiting profile. As a Full Stack Engineer, I'd love to connect and exchange industry insights!`.slice(0, 195);
}
