import { icon } from '../icons.js';
import { list, get, save, remove, settings, saveSettings, logout, exportAll, importAll, currentUser } from '../store.js';
import { go } from '../router.js';
import { escapeHtml, todayISO, WEEKDAYS } from '../utils.js';
import { emptyState, confirmAction, toast } from '../ui.js';
import {
    pushSupported, pushConfigured, currentSubscription, enablePush, disablePush,
    testNotification, isStandalone, isAppleMobile
} from '../push.js';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

function hourSelect(name, value) {
    return `<select name="${name}">${HOURS.map(h => `<option value="${h}" ${h === Number(value) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select>`;
}

function renderSettings(el) {
    const config = settings();
    const n = config.notifications;
    const templates = list('templates').sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
    const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];

    el.innerHTML = `
        <section class="section">
            <h2>Lebensbereiche</h2>
            <p class="info">Zum Filtern von Zielen, Learnings und Glaubenssätzen.</p>
            <div class="chips editable">
                ${config.areas.map((area, i) => `<span class="chip active">${escapeHtml(area)}<button type="button" data-remove-area="${i}" aria-label="${escapeHtml(area)} entfernen">${icon('close', 14)}</button></span>`).join('')}
            </div>
            <form class="inline-add" data-form="area">
                <input name="area" placeholder="Neuer Lebensbereich …" autocomplete="off">
                <button type="submit" class="icon-btn" aria-label="Hinzufügen">${icon('plus')}</button>
            </form>
        </section>

        <section class="section">
            <h2>Review-Vorlagen</h2>
            <p class="info">Abschnitte, mit denen ein neues Weekly/Monthly Review startet. Der Block „Aktive Ziele“ wird beim Anlegen durch je einen Abschnitt pro aktivem Ziel ersetzt.</p>
            <div class="list compact">
                ${templates.map(t => `
                    <button type="button" class="row-link" data-template="${t.id}">
                        <span>${escapeHtml(t.name)}</span>
                        <span class="muted">${t.type === 'weekly' ? 'Weekly' : 'Monthly'}${icon('right', 16)}</span>
                    </button>
                `).join('') || emptyState('Keine Vorlagen.')}
            </div>
            <button type="button" class="secondary" data-action="new-template">Neue Vorlage</button>
        </section>

        <section class="section">
            <h2>Erinnerungen</h2>
            <form class="reminders" data-form="reminders">
                <label class="toggle-row"><span>Daily Check-in</span><input type="checkbox" name="dailyEnabled" ${n.daily.enabled ? 'checked' : ''}></label>
                <div class="form-row">
                    <div class="form-group"><label>Uhrzeit</label>${hourSelect('dailyHour', n.daily.hour)}</div>
                </div>
                <label class="toggle-row"><span>Weekly Review</span><input type="checkbox" name="weeklyEnabled" ${n.weekly.enabled ? 'checked' : ''}></label>
                <div class="form-row">
                    <div class="form-group"><label>Tag</label>
                        <select name="weeklyWeekday">${weekdayOrder.map(d => `<option value="${d}" ${d === Number(n.weekly.weekday) ? 'selected' : ''}>${WEEKDAYS[d]}</option>`).join('')}</select>
                    </div>
                    <div class="form-group"><label>Uhrzeit</label>${hourSelect('weeklyHour', n.weekly.hour)}</div>
                </div>
                <label class="toggle-row"><span>Monthly Review <span class="muted small">(letzter Tag im Monat)</span></span><input type="checkbox" name="monthlyEnabled" ${n.monthly.enabled ? 'checked' : ''}></label>
                <div class="form-row">
                    <div class="form-group"><label>Uhrzeit</label>${hourSelect('monthlyHour', n.monthly.hour)}</div>
                </div>
            </form>
            <p class="info small">Erinnert wird nur, wenn das Review noch nicht erledigt ist. Der Versand läuft stündlich und kann sich um bis zu ~30 Minuten verzögern.</p>
            <div class="push-status connection-status"></div>
            <div class="push-actions"></div>
        </section>

        <section class="section">
            <h2>App installieren</h2>
            <div class="install-hint">
                <p><strong>iPhone:</strong> In Safari öffnen → Teilen-Symbol → <strong>Zum Home-Bildschirm</strong>. Push-Erinnerungen funktionieren nur in der installierten App.</p>
                <p><strong>Mac:</strong> In Safari öffnen → Menü <strong>Ablage → Zum Dock hinzufügen</strong>. Oder in Chrome über das Installieren-Symbol in der Adressleiste.</p>
            </div>
        </section>

        <section class="section">
            <h2>Backup</h2>
            <p class="info">Lädt alle Daten als JSON-Datei herunter. Speichere sie regelmäßig auf deinem eigenen Datenträger. Der Import überschreibt nur Einträge mit gleicher ID und löscht nichts. Auch Exporte der alten Daily-App können importiert werden.</p>
            <button type="button" class="secondary" data-action="export">Backup herunterladen</button>
            <label class="button secondary file-button">
                Backup importieren
                <input type="file" accept="application/json,.json" data-action="import" hidden>
            </label>
            ${config.lastBackupAt ? `<p class="muted small top-gap">Letztes Backup: ${new Date(config.lastBackupAt).toLocaleString('de-DE')}</p>` : ''}
        </section>

        <section class="section">
            <h2>Konto</h2>
            <p class="info">Angemeldet als ${escapeHtml(currentUser()?.email || '')}</p>
            <button type="button" class="danger" data-action="logout">Abmelden</button>
        </section>
    `;

    // Lebensbereiche
    el.querySelectorAll('[data-remove-area]').forEach(btn => btn.addEventListener('click', () => {
        const areas = [...config.areas];
        const [removed] = areas.splice(Number(btn.dataset.removeArea), 1);
        if (!confirmAction(`Lebensbereich „${removed}“ entfernen? Bestehende Einträge behalten ihn.`)) return;
        saveSettings({ areas });
    }));
    el.querySelector('[data-form=area]').addEventListener('submit', event => {
        event.preventDefault();
        const value = event.currentTarget.area.value.trim();
        if (!value || config.areas.includes(value)) return;
        saveSettings({ areas: [...config.areas, value] });
    });

    // Vorlagen
    el.querySelectorAll('[data-template]').forEach(btn => btn.addEventListener('click', () => go('template-edit', { id: btn.dataset.template })));
    el.querySelector('[data-action=new-template]').addEventListener('click', () => go('template-edit'));

    // Erinnerungen
    const reminders = el.querySelector('[data-form=reminders]');
    reminders.addEventListener('change', () => {
        const f = reminders.elements;
        saveSettings({
            notifications: {
                daily: { enabled: f.dailyEnabled.checked, hour: Number(f.dailyHour.value) },
                weekly: { enabled: f.weeklyEnabled.checked, weekday: Number(f.weeklyWeekday.value), hour: Number(f.weeklyHour.value) },
                monthly: { enabled: f.monthlyEnabled.checked, hour: Number(f.monthlyHour.value) }
            }
        });
    });
    renderPushStatus(el);

    // Backup
    el.querySelector('[data-action=export]').addEventListener('click', async () => {
        try {
            const payload = await exportAll();
            download(`life-os-backup-${todayISO()}.json`, JSON.stringify(payload, null, 2));
            saveSettings({ lastBackupAt: new Date().toISOString() });
            toast('Backup heruntergeladen');
        } catch (error) {
            console.error(error);
            toast('Backup fehlgeschlagen (offline?)', 'error');
        }
    });
    el.querySelector('[data-action=import]').addEventListener('change', async event => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        try {
            const payload = JSON.parse(await file.text());
            if (!confirmAction('Backup importieren? Einträge mit gleicher ID werden überschrieben.')) return;
            const count = await importAll(payload);
            toast(`${count} Einträge importiert`);
        } catch (error) {
            console.error(error);
            toast(`Import fehlgeschlagen: ${error.message}`, 'error');
        }
    });

    el.querySelector('[data-action=logout]').addEventListener('click', () => {
        if (confirmAction('Abmelden?')) logout();
    });
}

async function renderPushStatus(el) {
    const status = el.querySelector('.push-status');
    const actions = el.querySelector('.push-actions');
    const setStatus = (text, state = '') => {
        status.textContent = text;
        status.className = `push-status connection-status ${state}`;
    };

    if (!pushConfigured()) {
        setStatus('Push ist noch nicht eingerichtet (VAPID-Key fehlt in js/config.js).', 'disconnected');
        return;
    }
    if (!pushSupported()) {
        setStatus(isAppleMobile() && !isStandalone()
            ? 'Auf dem iPhone erst die App zum Home-Bildschirm hinzufügen, dann hier aktivieren.'
            : 'Dieser Browser unterstützt keine Push-Benachrichtigungen.', 'disconnected');
        return;
    }

    const subscription = await currentSubscription().catch(() => null);
    if (subscription && Notification.permission === 'granted') {
        setStatus('Auf diesem Gerät aktiv', 'connected');
        actions.innerHTML = `
            <div class="button-row">
                <button type="button" class="secondary" data-push="test">Test-Benachrichtigung</button>
                <button type="button" class="secondary" data-push="off">Deaktivieren</button>
            </div>`;
    } else {
        setStatus(Notification.permission === 'denied'
            ? 'Benachrichtigungen sind in den System-Einstellungen blockiert.'
            : 'Auf diesem Gerät nicht aktiv', 'disconnected');
        actions.innerHTML = Notification.permission === 'denied' ? '' : '<button type="button" class="primary" data-push="on">Auf diesem Gerät aktivieren</button>';
    }

    actions.querySelector('[data-push=on]')?.addEventListener('click', async () => {
        try {
            await enablePush();
            toast('Erinnerungen aktiviert');
        } catch (error) {
            console.error(error);
            toast(error.message || 'Aktivieren fehlgeschlagen', 'error');
        }
        renderPushStatus(el);
    });
    actions.querySelector('[data-push=off]')?.addEventListener('click', async () => {
        await disablePush().catch(console.error);
        renderPushStatus(el);
    });
    actions.querySelector('[data-push=test]')?.addEventListener('click', () => testNotification().catch(console.error));
}

function download(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Vorlage bearbeiten ----------

function renderTemplateEdit(el, params) {
    const existing = params.id ? get('templates', params.id) : null;
    const draft = existing
        ? structuredClone(existing)
        : { type: 'weekly', name: '', sections: [{ kind: 'text', heading: '' }, { kind: 'goals' }] };

    function draw() {
        el.innerHTML = `
            <div class="section">
                <div class="form-group">
                    <label for="tpl-name">Name</label>
                    <input id="tpl-name" class="tpl-name" value="${escapeHtml(draft.name)}" placeholder="z. B. Weekly Standard">
                </div>
                <div class="form-group">
                    <label for="tpl-type">Für</label>
                    <select id="tpl-type" class="tpl-type">
                        <option value="weekly" ${draft.type === 'weekly' ? 'selected' : ''}>Weekly Reviews</option>
                        <option value="monthly" ${draft.type === 'monthly' ? 'selected' : ''}>Monthly Reviews</option>
                    </select>
                </div>
            </div>
            <div class="section">
                <h2>Abschnitte</h2>
                <div class="tpl-sections">
                    ${draft.sections.map((s, i) => `
                        <div class="tpl-row" data-index="${i}">
                            ${s.kind === 'goals'
                                ? '<div class="tpl-goals">🎯 Aktive Ziele <span class="muted small">(ein Abschnitt pro Ziel)</span></div>'
                                : `<input class="tpl-heading" value="${escapeHtml(s.heading)}" placeholder="Überschrift">`}
                            <button type="button" class="icon-btn small ghost" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="Nach oben">${icon('up', 18)}</button>
                            <button type="button" class="icon-btn small ghost" data-move="1" ${i === draft.sections.length - 1 ? 'disabled' : ''} aria-label="Nach unten">${icon('down', 18)}</button>
                            <button type="button" class="icon-btn small ghost" data-remove aria-label="Entfernen">${icon('close', 18)}</button>
                        </div>
                    `).join('')}
                </div>
                <div class="button-row">
                    <button type="button" class="secondary" data-action="add">+ Abschnitt</button>
                    ${draft.sections.some(s => s.kind === 'goals') ? '' : '<button type="button" class="secondary" data-action="add-goals">+ Aktive Ziele</button>'}
                </div>
            </div>
            <button type="button" class="primary" data-action="save">Speichern</button>
            ${existing ? '<button type="button" class="danger" data-action="delete">Vorlage löschen</button>' : ''}
        `;

        el.querySelector('.tpl-name').addEventListener('input', e => { draft.name = e.target.value; });
        el.querySelector('.tpl-type').addEventListener('change', e => { draft.type = e.target.value; });
        el.querySelectorAll('.tpl-row').forEach(row => {
            const index = Number(row.dataset.index);
            row.querySelector('.tpl-heading')?.addEventListener('input', e => { draft.sections[index].heading = e.target.value; });
            row.querySelectorAll('[data-move]').forEach(btn => btn.addEventListener('click', () => {
                const target = index + Number(btn.dataset.move);
                [draft.sections[index], draft.sections[target]] = [draft.sections[target], draft.sections[index]];
                draw();
            }));
            row.querySelector('[data-remove]').addEventListener('click', () => {
                draft.sections.splice(index, 1);
                draw();
            });
        });
        el.querySelector('[data-action=add]').addEventListener('click', () => {
            draft.sections.push({ kind: 'text', heading: '' });
            draw();
            el.querySelector('.tpl-row:last-child .tpl-heading')?.focus();
        });
        el.querySelector('[data-action=add-goals]')?.addEventListener('click', () => {
            draft.sections.push({ kind: 'goals' });
            draw();
        });
        el.querySelector('[data-action=save]').addEventListener('click', () => {
            if (!draft.name.trim()) {
                toast('Bitte einen Namen eingeben', 'error');
                return;
            }
            draft.sections = draft.sections.filter(s => s.kind === 'goals' || s.heading.trim());
            save('templates', draft);
            go('settings', {}, { replace: true });
        });
        el.querySelector('[data-action=delete]')?.addEventListener('click', () => {
            if (!confirmAction('Vorlage löschen? Bestehende Reviews bleiben erhalten.')) return;
            remove('templates', existing.id);
            go('settings', {}, { replace: true });
        });
    }
    draw();
}

export const settingsRoutes = {
    settings: {
        title: 'Einstellungen',
        back: () => ['goals'],
        live: true,
        render: renderSettings
    },
    'template-edit': {
        title: params => (params.id ? 'Vorlage bearbeiten' : 'Neue Vorlage'),
        back: () => ['settings'],
        render: renderTemplateEdit
    }
};
