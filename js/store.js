import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
    collection, doc, setDoc, deleteDoc, onSnapshot, getDocs, writeBatch
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { FIREBASE_CONFIG } from './config.js';
import { uid } from './utils.js';

// Alle Collections, die die App synchronisiert (und die das Backup enthält).
export const COLLECTIONS = ['goals', 'daily', 'reviews', 'templates', 'learnings', 'beliefs', 'challenges', 'rewards', 'meta'];

export const DEFAULT_AREAS = ['Gesundheit', 'Beziehungen', 'Karriere', 'Finanzen', 'Persönlichkeit', 'Freizeit'];

export const DEFAULT_SETTINGS = {
    areas: DEFAULT_AREAS,
    notifications: {
        daily: { enabled: true, hour: 21 },
        weekly: { enabled: true, weekday: 0, hour: 18 },
        monthly: { enabled: true, hour: 18 }
    }
};

const DEFAULT_TEMPLATES = [
    {
        id: 'weekly-default',
        type: 'weekly',
        name: 'Weekly Standard',
        sections: [
            { kind: 'text', heading: 'Was lief diese Woche gut?' },
            { kind: 'text', heading: 'Was lief nicht so gut?' },
            { kind: 'goals' },
            { kind: 'text', heading: 'Fokus für nächste Woche' }
        ]
    },
    {
        id: 'monthly-default',
        type: 'monthly',
        name: 'Monthly Standard',
        sections: [
            { kind: 'text', heading: 'Highlights des Monats' },
            { kind: 'goals' },
            { kind: 'text', heading: 'Was habe ich gelernt?' },
            { kind: 'text', heading: 'Fokus für nächsten Monat' }
        ]
    }
];

const firebaseApp = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(firebaseApp);
const db = initializeFirestore(firebaseApp, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

export const data = Object.fromEntries(COLLECTIONS.map(name => [name, {}]));
const listeners = new Set();
let unsubscribers = [];
let seeded = false;

export function onDataChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function emit(collectionName) {
    listeners.forEach(fn => fn(collectionName));
}

export function watchAuth(callback) {
    onAuthStateChanged(auth, user => {
        unsubscribers.forEach(unsub => unsub());
        unsubscribers = [];
        COLLECTIONS.forEach(name => { data[name] = {}; });
        const ready = user ? subscribeAll() : Promise.resolve();
        callback(user, ready);
    });
}

export function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
    return signOut(auth);
}

export function currentUser() {
    return auth.currentUser;
}

// Resolved, sobald jede Collection einmal geladen wurde (aus Cache oder Server).
function subscribeAll() {
    const pending = COLLECTIONS.map(name => new Promise(resolve => {
        const unsub = onSnapshot(collection(db, name), snapshot => {
            const next = {};
            snapshot.docs.forEach(d => { next[d.id] = { id: d.id, ...d.data() }; });
            data[name] = next;
            if (name === 'templates' && !snapshot.metadata.fromCache) seedTemplates();
            emit(name);
            resolve();
        }, error => {
            console.error(`Fehler beim Laden von ${name}`, error);
            emit('error');
            resolve();
        });
        unsubscribers.push(unsub);
    }));
    // Nie länger als 4 s auf den ersten Stand warten.
    return Promise.race([Promise.all(pending), new Promise(resolve => setTimeout(resolve, 4000))]);
}

// Legt beim ersten Start die Standard-Vorlagen an.
function seedTemplates() {
    if (seeded) return;
    seeded = true;
    if (Object.keys(data.templates).length > 0) return;
    DEFAULT_TEMPLATES.forEach(tpl => save('templates', { ...tpl }));
}

export function list(name) {
    return Object.values(data[name]);
}

export function get(name, id) {
    return data[name][id] || null;
}

// Speichert sofort lokal (Offline-Cache) und synchronisiert im Hintergrund.
export function save(name, item) {
    const now = new Date().toISOString();
    const record = { ...item, id: item.id || uid(), updatedAt: now };
    if (!record.createdAt) record.createdAt = now;
    const { id, ...payload } = record;
    data[name][id] = record;
    emit(name);
    setDoc(doc(db, name, id), payload).catch(error => {
        console.error('Speichern fehlgeschlagen', error);
        emit('error');
    });
    return record;
}

export function remove(name, id) {
    delete data[name][id];
    emit(name);
    deleteDoc(doc(db, name, id)).catch(error => {
        console.error('Löschen fehlgeschlagen', error);
        emit('error');
    });
}

export function settings() {
    const stored = data.meta.settings || {};
    return {
        ...DEFAULT_SETTINGS,
        ...stored,
        notifications: {
            daily: { ...DEFAULT_SETTINGS.notifications.daily, ...(stored.notifications?.daily || {}) },
            weekly: { ...DEFAULT_SETTINGS.notifications.weekly, ...(stored.notifications?.weekly || {}) },
            monthly: { ...DEFAULT_SETTINGS.notifications.monthly, ...(stored.notifications?.monthly || {}) }
        }
    };
}

export function saveSettings(patch) {
    const current = settings();
    save('meta', { ...current, ...patch, id: 'settings' });
}

export function areas() {
    return settings().areas;
}

// ---------- Push-Abos (werden nicht live gelesen, nur geschrieben) ----------

export async function savePushSubscription(subscription) {
    const json = subscription.toJSON();
    const id = await hash(json.endpoint);
    await setDoc(doc(db, 'pushSubscriptions', id), {
        endpoint: json.endpoint,
        keys: json.keys,
        userAgent: navigator.userAgent,
        createdAt: new Date().toISOString()
    });
}

export async function removePushSubscription(endpoint) {
    const id = await hash(endpoint);
    await deleteDoc(doc(db, 'pushSubscriptions', id));
}

async function hash(text) {
    const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

// ---------- Backup ----------

export async function exportAll() {
    const result = { app: 'life-os', version: 1, exportedAt: new Date().toISOString(), collections: {} };
    for (const name of COLLECTIONS) {
        const snapshot = await getDocs(collection(db, name));
        result.collections[name] = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    return result;
}

// Importiert ein Life-OS-Backup oder einen Export der alten Daily-App.
// Bestehende Dokumente mit gleicher ID werden überschrieben, nichts wird gelöscht.
export async function importAll(payload) {
    const writes = [];
    if (payload && payload.app === 'life-os' && payload.collections) {
        Object.entries(payload.collections).forEach(([name, items]) => {
            if (!COLLECTIONS.includes(name) || !Array.isArray(items)) return;
            items.forEach(item => writes.push([name, item]));
        });
    } else if (payload && payload.entries && typeof payload.entries === 'object') {
        Object.values(payload.entries).forEach(entry => {
            if (entry && entry.date) writes.push(['daily', { ...entry, id: entry.date }]);
        });
    } else {
        throw new Error('Unbekanntes Format');
    }

    for (let i = 0; i < writes.length; i += 400) {
        const batch = writeBatch(db);
        writes.slice(i, i + 400).forEach(([name, item]) => {
            const { id, ...payloadData } = item;
            batch.set(doc(db, name, String(id)), payloadData);
        });
        await batch.commit();
    }
    return writes.length;
}
