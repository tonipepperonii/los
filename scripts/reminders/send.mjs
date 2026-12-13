// Verschickt Push-Erinnerungen für Daily/Weekly/Monthly Reviews.
// Läuft stündlich per GitHub Action (.github/workflows/reminders.yml).
// Alle Zugangsdaten kommen aus GitHub Secrets – nichts davon steht im Repo.
import admin from 'firebase-admin';
import webpush from 'web-push';

const TZ = 'Europe/Berlin';
const CATEGORIES = ['sleep', 'nahrung', 'bewegung', 'soziales', 'ziele', 'stress'];
const DEFAULTS = {
  daily: { enabled: true, hour: 21 },
  weekly: { enabled: true, weekday: 0, hour: 18 },
  monthly: { enabled: true, hour: 18 }
};

const required = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`Fehlende Secrets: ${missing.join(', ')}`);
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

function berlinNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short'
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  return {
    year, month, day,
    hour: Number(parts.hour),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
    date: `${parts.year}-${parts.month}-${parts.day}`,
    monthKey: `${parts.year}-${parts.month}`,
    lastDayOfMonth: new Date(Date.UTC(year, month, 0)).getUTCDate()
  };
}

// Identisch zu isoWeekKey() in js/utils.js
function isoWeekKey(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

async function reviewExists(type, period) {
  const snap = await db.collection('reviews').where('type', '==', type).where('period', '==', period).limit(1).get();
  return !snap.empty;
}

async function dailyComplete(date) {
  const snap = await db.collection('daily').doc(date).get();
  if (!snap.exists) return false;
  const entry = snap.data();
  return CATEGORIES.every(cat => entry[cat] && entry[cat].rating);
}

async function sendToAll(payload) {
  const subs = await db.collection('pushSubscriptions').get();
  if (subs.empty) {
    console.log('Keine Push-Abos vorhanden.');
    return 0;
  }
  let sent = 0;
  await Promise.all(subs.docs.map(async doc => {
    const { endpoint, keys } = doc.data();
    try {
      await webpush.sendNotification({ endpoint, keys }, JSON.stringify(payload), { TTL: 60 * 60 * 6 });
      sent += 1;
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        console.log(`Abgelaufenes Abo entfernt: ${doc.id}`);
        await doc.ref.delete();
      } else {
        console.error(`Push fehlgeschlagen (${doc.id}):`, error.statusCode, error.body || error.message);
      }
    }
  }));
  return sent;
}

async function main() {
  const now = berlinNow();
  console.log(`Berlin: ${now.date} ${now.hour}:00, Wochentag ${now.weekday}`);

  if (process.env.TEST_PUSH === 'true') {
    const count = await sendToAll({ title: 'Life OS', body: 'Test: Push-Erinnerungen funktionieren.', url: './#/goals', tag: 'test' });
    console.log(`Test-Push an ${count} Gerät(e) gesendet.`);
    return;
  }

  const settingsSnap = await db.collection('meta').doc('settings').get();
  const stored = (settingsSnap.exists && settingsSnap.data().notifications) || {};
  const config = {
    daily: { ...DEFAULTS.daily, ...(stored.daily || {}) },
    weekly: { ...DEFAULTS.weekly, ...(stored.weekly || {}) },
    monthly: { ...DEFAULTS.monthly, ...(stored.monthly || {}) }
  };
  const stateRef = db.collection('meta').doc('reminderState');
  const state = (await stateRef.get()).data() || {};
  const update = {};
  const weekKey = isoWeekKey(now.year, now.month, now.day);

  // "hour >= x" statt "==", weil GitHub-Cronjobs sich verspäten oder ausfallen können.
  // Der gespeicherte Zustand verhindert doppelte Erinnerungen.
  if (config.daily.enabled && now.hour >= Number(config.daily.hour) && state.daily !== now.date) {
    if (!(await dailyComplete(now.date))) {
      await sendToAll({ title: 'Daily Check-in', body: 'Wie war dein Tag? Kurz bewerten.', url: './#/reviews?type=daily', tag: 'daily' });
      console.log('Daily-Erinnerung gesendet.');
    }
    update.daily = now.date;
  }

  if (config.weekly.enabled && now.weekday === Number(config.weekly.weekday)
      && now.hour >= Number(config.weekly.hour) && state.weekly !== weekKey) {
    if (!(await reviewExists('weekly', weekKey))) {
      await sendToAll({ title: 'Weekly Review', body: 'Zeit für deinen Wochenrückblick.', url: './#/review-edit?type=weekly', tag: 'weekly' });
      console.log('Weekly-Erinnerung gesendet.');
    }
    update.weekly = weekKey;
  }

  if (config.monthly.enabled && now.day === now.lastDayOfMonth
      && now.hour >= Number(config.monthly.hour) && state.monthly !== now.monthKey) {
    if (!(await reviewExists('monthly', now.monthKey))) {
      await sendToAll({ title: 'Monthly Review', body: 'Der Monat ist rum – Zeit für deinen Rückblick.', url: './#/review-edit?type=monthly', tag: 'monthly' });
      console.log('Monthly-Erinnerung gesendet.');
    }
    update.monthly = now.monthKey;
  }

  if (Object.keys(update).length) {
    await stateRef.set(update, { merge: true });
  } else {
    console.log('Nichts zu tun.');
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
