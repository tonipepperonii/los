import { watchAuth, login, onDataChange } from './store.js';
import { register, route, go, onRender, currentRoute, fromHash, refresh } from './router.js';
import { toast } from './ui.js';
import { goalsRoutes } from './views/goals.js';
import { reviewRoutes } from './views/reviews.js';
import { learningRoutes } from './views/learnings.js';
import { secretRoutes } from './views/secret.js';
import { settingsRoutes } from './views/settings.js';

[goalsRoutes, reviewRoutes, learningRoutes, secretRoutes, settingsRoutes].forEach(group => {
    Object.entries(group).forEach(([name, def]) => register(name, def));
});

const els = {
    login: document.getElementById('login-screen'),
    app: document.getElementById('app'),
    title: document.getElementById('page-title'),
    subtitle: document.getElementById('page-subtitle'),
    back: document.getElementById('back-btn'),
    nav: document.getElementById('tab-nav'),
    view: document.getElementById('view'),
    settingsBtn: document.getElementById('settings-btn')
};

let cleanup = null;
let started = false;

onRender(renderRoute);

function renderRoute(state, { refresh: isRefresh = false } = {}) {
    const def = route(state.name);
    if (isRefresh && !def.live) return;
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;

    const title = typeof def.title === 'function' ? def.title(state.params) : def.title;
    const subtitle = typeof def.subtitle === 'function' ? def.subtitle(state.params) : (def.subtitle || '');
    els.title.textContent = title;
    els.subtitle.textContent = subtitle;
    els.subtitle.hidden = !subtitle;
    document.title = def.secret ? 'Life OS' : `${title} · Life OS`;

    const backTarget = def.back ? def.back(state.params) : null;
    els.back.hidden = !backTarget;
    els.back.onclick = backTarget ? () => go(backTarget[0], backTarget[1] || {}) : null;

    els.nav.hidden = !def.tab;
    els.nav.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.route === def.tab);
    });
    els.settingsBtn.hidden = Boolean(def.secret);
    document.body.classList.toggle('is-secret', Boolean(def.secret));

    if (!isRefresh) {
        els.view.innerHTML = '';
        els.view.dataset.page = '';
    }
    const scroll = isRefresh ? window.scrollY : 0;
    cleanup = def.render(els.view, state.params) || null;
    if (isRefresh) window.scrollTo(0, scroll);
}

// ---------- Navigation ----------

els.nav.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => go(btn.dataset.route));
});
els.settingsBtn.addEventListener('click', () => go('settings'));
window.addEventListener('popstate', () => {
    const state = fromHash();
    go(state.name, state.params, { replace: true });
});

// Versteckter Zugang: 3× schnell auf den Titel der Ziele-Seite tippen.
let taps = [];
els.title.addEventListener('click', () => {
    if (currentRoute().name !== 'goals') return;
    const now = Date.now();
    taps = taps.filter(t => now - t < 900);
    taps.push(now);
    if (taps.length >= 3) {
        taps = [];
        go('secret');
    }
});

// Private Seiten schließen, sobald die App in den Hintergrund geht.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && route(currentRoute().name)?.secret) {
        go('goals', {}, { replace: true });
    }
});

// ---------- Daten ----------

let refreshQueued = false;
onDataChange(name => {
    if (name === 'error') {
        toast('Synchronisierung fehlgeschlagen – Änderungen bleiben lokal gespeichert.', 'error');
        return;
    }
    if (!started || refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
        refreshQueued = false;
        refresh();
    });
});

// ---------- Login ----------

document.getElementById('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = document.getElementById('login-error');
    const button = form.querySelector('button');
    error.hidden = true;
    button.disabled = true;
    try {
        await login(form.email.value.trim(), form.password.value);
        form.reset();
    } catch (err) {
        console.error(err);
        error.textContent = err.code === 'auth/network-request-failed'
            ? 'Keine Verbindung. Bitte später erneut versuchen.'
            : 'Anmeldung fehlgeschlagen. E-Mail oder Passwort falsch.';
        error.hidden = false;
    } finally {
        button.disabled = false;
    }
});

watchAuth(async (user, ready) => {
    document.body.classList.remove('booting');
    els.login.hidden = Boolean(user);
    els.app.hidden = !user;
    if (!user) {
        started = false;
        if (typeof cleanup === 'function') cleanup();
        cleanup = null;
        els.view.innerHTML = '';
        return;
    }
    els.view.innerHTML = '<p class="empty">Lädt …</p>';
    await ready;
    started = true;
    const state = fromHash();
    go(state.name, state.params, { replace: true });
});

// ---------- Service Worker ----------

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(registration => {
        registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            worker?.addEventListener('statechange', () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    toast('Update verfügbar – App neu öffnen, um es zu laden.');
                }
            });
        });
    }).catch(error => console.warn('Service Worker nicht registriert', error));
}

window.addEventListener('error', event => {
    console.error(event.error);
});
