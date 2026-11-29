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
import { db, auth } from './config';
import { API_BASE_URL, getAuthHeaders, apiFetch } from '../utils/api';

const SERVER_BASE_URL = API_BASE_URL;

// -------------------------------------------------------------
// Enqueue a Task for the Worker Agent
// (Uses Server Admin SDK bridge first, falls back to direct Firestore, with deterministic Idempotency)
// -------------------------------------------------------------
export async function enqueueTask(type, payload = {}, customTaskId = null) {
  const deterministicId = customTaskId || `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const res = await apiFetch('/api/tasks', {
      method: 'POST',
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
    await apiFetch('/api/settings/answer-bank', {
      method: 'POST',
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

export async function updateApplicationStatus(appId, newStatus, extraFields = {}) {
  if (!db || !appId) return;
  try {
    const docRef = doc(db, 'applications', appId);
    await updateDoc(docRef, {
      status: newStatus,
      ...extraFields,
      updated_at: serverTimestamp()
    });
  } catch (_) {}
}

export async function updateApplicationFields(appId, fields = {}) {
  if (!db || !appId) return;
  try {
    const docRef = doc(db, 'applications', appId);
    await setDoc(docRef, {
      ...fields,
      updated_at: serverTimestamp()
    }, { merge: true });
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
    await apiFetch('/api/leads', {
      method: 'POST',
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
    await apiFetch(`/api/leads/${leadId}`, {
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

export async function updateLeadStatusInFirestore(leadId, status, extra = {}) {
  try {
    await apiFetch('/api/leads', {
      method: 'POST',
      body: JSON.stringify({ id: leadId, status, ...extra }),
    });
  } catch (_) {}

  if (db && leadId) {
    try {
      const docRef = doc(db, 'leads', leadId);
      await setDoc(docRef, {
        status,
        ...extra,
        updated_at: serverTimestamp()
      }, { merge: true });
    } catch (_) {}
  }
}

export async function generateConnectionNoteApi(name, headline, goal = '', tone = 'direct', candidateSummary = '') {
  try {
    const res = await apiFetch('/api/networking/generate-note', {
      method: 'POST',
      body: JSON.stringify({ name, headline, goal, tone, candidateSummary }),
    });
    const data = await res.json();
    if (data.success && data.note) {
      return data.note;
    }
  } catch (_) {}
  
  const firstName = (name || '').split(' ')[0] || 'there';
  return `Hi ${firstName}, came across your recruiting profile. As a Full Stack Engineer, I'd love to connect and exchange industry insights!`.slice(0, 195);
}

export async function generateGeminiImageApi(topic, postText = '', customPrompt = '') {
  try {
    const res = await apiFetch('/api/content/generate-image', {
      method: 'POST',
      body: JSON.stringify({ topic, postText, customPrompt }),
    });
    const data = await res.json();
    if (data.success && data.url) {
      return data;
    }
  } catch (e) {
    console.warn('Backend server generate-image fallback:', e.message);
  }

  // Resilient client-side fallback with Gemini visual prompt
  const cleanPrompt = encodeURIComponent(`modern minimalist 3d tech illustration of ${topic}, deep navy and electric cyan palette, isometric perspective, 8k render`);
  const cdnUrl = `https://image.pollinations.ai/prompt/${cleanPrompt}?width=1200&height=628&model=sana&nologo=true&seed=${Math.floor(Math.random() * 1000000)}`;
  return { 
    success: true, 
    url: cdnUrl, 
    prompt: `modern minimalist 3d tech illustration of ${topic}`, 
    engine: 'gemini-sana' 
  };
}

export async function generatePostCopyApi(topic, tone = 'Visionary Thought Leadership') {
  try {
    const res = await apiFetch('/api/content/generate-post', {
      method: 'POST',
      body: JSON.stringify({ topic, tone }),
    });
    const data = await res.json();
    if (data.success && data.copy) {
      return data.copy;
    }
  } catch (e) {
    console.warn('Backend server generate-post fallback:', e.message);
  }

  return `Breaking down the shift in high-performance engineering:\n\nTopic: ${topic}\nTone: ${tone}\n\n1. Stop building single-point monoliths\n2. Adopt real-time decoupled event queues\n3. Leverage autonomous agent loops for repetitive toil\n\nThe developers winning right now aren't typing faster—they are orchestrating smarter systems.\n\nDrop your thoughts below 👇\n\n#SoftwareEngineering #AI #TechLeadership #CareerGrowth`;
}

// -------------------------------------------------------------
// AI Mock Interview Suite APIs (Resume + JD, Follow-ups, Reports, User-Scoped Sessions)
// -------------------------------------------------------------
export async function generatePersonalizedQuestionsApi(params) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${SERVER_BASE_URL}/api/interview/personalized-questions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function generateLiveFollowUpApi(params) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${SERVER_BASE_URL}/api/interview/follow-up`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function generateComprehensiveReportApi(params) {
  const headers = await getAuthHeaders();
  const res = await fetch(`${SERVER_BASE_URL}/api/interview/comprehensive-report`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function saveInterviewSessionApi(sessionData) {
  // Never transmit raw audio blobs to shared server/Firestore unless explicitly kept locally
  const sanitizedForCloud = {
    ...sessionData,
    turns: (sessionData.turns || []).map(({ audioUrl, audioBlob, ...rest }) => rest),
  };

  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${SERVER_BASE_URL}/api/interview/sessions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(sanitizedForCloud),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.session) return data.session;
    }
  } catch (e) {
    console.warn('Server session save notice, caching locally:', e.message);
  }

  // Scoped local fallback keyed cleanly
  const uid = auth?.currentUser?.uid || 'local_user';
  const storageKey = `linkedai_interview_sessions_${uid}`;
  const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
  const updated = [sanitizedForCloud, ...existing.filter(s => s.id !== sanitizedForCloud.id)].slice(0, 25);
  localStorage.setItem(storageKey, JSON.stringify(updated));
  return sanitizedForCloud;
}

export async function fetchInterviewSessionsApi() {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${SERVER_BASE_URL}/api/interview/sessions`, { headers });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.sessions)) return data.sessions;
    }
  } catch (_) {}

  const uid = auth?.currentUser?.uid || 'local_user';
  const storageKey = `linkedai_interview_sessions_${uid}`;
  return JSON.parse(localStorage.getItem(storageKey) || '[]');
}

export async function deleteInterviewSessionApi(sessionId) {
  try {
    const headers = await getAuthHeaders();
    await fetch(`${SERVER_BASE_URL}/api/interview/sessions/${sessionId}`, {
      method: 'DELETE',
      headers,
    });
  } catch (_) {}

  const uid = auth?.currentUser?.uid || 'local_user';
  const storageKey = `linkedai_interview_sessions_${uid}`;
  const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
  localStorage.setItem(storageKey, JSON.stringify(existing.filter(s => s.id !== sessionId)));
  return true;
}

// -------------------------------------------------------------
// Task Lifecycle Controls (Cancel / Retry) & Shared Resume Profile
// -------------------------------------------------------------
export async function cancelTaskApi(taskId) {
  if (!taskId) return false;
  try {
    const res = await apiFetch(`/api/tasks/${taskId}/cancel`, { method: 'POST' });
    if (res.ok) return true;
  } catch (_) {}
  if (db) {
    try {
      await updateDoc(doc(db, 'tasks', taskId), {
        status: 'CANCELLED',
        updated_at: serverTimestamp(),
      });
      return true;
    } catch (_) {}
  }
  return false;
}

export async function retryTaskApi(task) {
  if (!task || !task.type) return null;
  return enqueueTask(task.type, task.payload || {});
}

export function saveSharedResumeProfile(profile) {
  try {
    localStorage.setItem('linkedai_shared_resume_profile', JSON.stringify(profile));
  } catch (_) {}
  if (db && profile) {
    setDoc(doc(db, 'settings', 'resume_profile'), {
      ...profile,
      updated_at: serverTimestamp(),
    }, { merge: true }).catch(() => {});
  }
}

export function getSharedResumeProfile() {
  try {
    const raw = localStorage.getItem('linkedai_shared_resume_profile');
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export async function evaluateInterviewAudioApi({ question, answerText = '', targetRole = '', evalCriteria = '', audioBlob = null }) {
  const formData = new FormData();
  formData.append('question', question);
  formData.append('answerText', answerText);
  formData.append('targetRole', targetRole);
  formData.append('evalCriteria', evalCriteria);
  if (audioBlob) {
    formData.append('audio', audioBlob, 'interview_response.webm');
  }
  const res = await apiFetch('/api/interview/evaluate', {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}
