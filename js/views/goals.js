import { icon } from '../icons.js';
import { list, save, remove, get, settings } from '../store.js';
import { go } from '../router.js';
import { escapeHtml, todayISO, isoWeekKey, monthKey } from '../utils.js';
import { openSheet, areaOptions, areaTag, emptyState, confirmAction } from '../ui.js';
import { getEntry, ratedCount, CATEGORIES } from './daily.js';

const STATUS = [
    { id: 'aktiv', label: 'Aktiv' },
    { id: 'erreicht', label: 'Erreicht' },
    { id: 'archiviert', label: 'Archiviert' }
];

export function activeGoals() {
    return sortGoals(list('goals').filter(g => (g.status || 'aktiv') === 'aktiv'));
}

function sortGoals(goals) {
    return goals.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
}

function renderGoals(el) {
    const goals = list('goals');
    const active = activeGoals();
    const reached = sortGoals(goals.filter(g => g.status === 'erreicht'));
    const archived = sortGoals(goals.filter(g => g.status === 'archiviert'));

    el.innerHTML = `
        ${todayCards()}
        <div class="list">
            ${active.length ? active.map(goalCard).join('') : emptyState('Noch keine aktiven Ziele. Leg dein erstes Ziel an.')}
        </div>
        <button type="button" class="primary" data-action="add">Ziel hinzufügen</button>
        ${collapsed('Erreicht', reached)}
        ${collapsed('Archiviert', archived)}
    `;

    el.querySelector('[data-action=add]').addEventListener('click', () => editGoal());
    el.querySelectorAll('[data-goal]').forEach(card => {
        card.addEventListener('click', () => editGoal(get('goals', card.dataset.goal)));
    });
    el.querySelectorAll('[data-go]').forEach(btn => {
        btn.addEventListener('click', () => go('reviews', { type: btn.dataset.go }));
    });
}

function todayCards() {
    const entry = getEntry(todayISO());
    const rated = ratedCount(entry);
    const cards = [];
    if (rated < CATEGORIES.length) {
        cards.push(`
            <button type="button" class="banner-link" data-go="daily">
                <span>Daily Check-in</span>
                <strong>${rated ? `${rated}/${CATEGORIES.length} bewertet` : 'noch offen'}${icon('right', 16)}</strong>
            </button>
        `);
    }
    const now = new Date();
    const { weekly } = settings().notifications;
    const weeklyDone = list('reviews').some(r => r.type === 'weekly' && r.period === isoWeekKey(now));
    if (now.getDay() === Number(weekly.weekday) && !weeklyDone) {
        cards.push(`<button type="button" class="banner-link" data-go="weekly"><span>Weekly Review</span><strong>heute fällig${icon('right', 16)}</strong></button>`);
    }
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthlyDone = list('reviews').some(r => r.type === 'monthly' && r.period === monthKey(now));
    if (now.getDate() === lastDay && !monthlyDone) {
        cards.push(`<button type="button" class="banner-link" data-go="monthly"><span>Monthly Review</span><strong>heute fällig${icon('right', 16)}</strong></button>`);
    }
    return cards.join('');
}

function goalCard(goal) {
    return `
        <button type="button" class="card goal-card" data-goal="${goal.id}">
            <div class="card-head">
                <h3>${escapeHtml(goal.title)}</h3>
                ${areaTag(goal.area)}
            </div>
            ${goal.description ? `<p class="card-text clamp-3">${escapeHtml(goal.description)}</p>` : ''}
        </button>
    `;
}

function collapsed(label, goals) {
    if (!goals.length) return '';
    return `
        <details class="collapse">
            <summary>${label} (${goals.length})</summary>
            <div class="list">${goals.map(goalCard).join('')}</div>
        </details>
    `;
}

function editGoal(goal) {
    const isNew = !goal;
    goal = goal || { title: '', description: '', area: '', status: 'aktiv' };
    openSheet({
        title: isNew ? 'Neues Ziel' : 'Ziel bearbeiten',
        body: `
            <form class="stack">
                <div class="form-group">
                    <label for="goal-title">Titel</label>
                    <input id="goal-title" name="title" required value="${escapeHtml(goal.title)}" placeholder="z. B. Marathon laufen">
                </div>
                <div class="form-group">
                    <label for="goal-desc">Beschreibung</label>
                    <textarea id="goal-desc" name="description" rows="4" placeholder="Warum ist mir das wichtig? Woran merke ich, dass ich es geschafft habe?">${escapeHtml(goal.description)}</textarea>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label for="goal-area">Lebensbereich</label>
                        <select id="goal-area" name="area">${areaOptions(goal.area)}</select>
                    </div>
                    <div class="form-group">
                        <label for="goal-status">Status</label>
                        <select id="goal-status" name="status">
                            ${STATUS.map(s => `<option value="${s.id}" ${s.id === (goal.status || 'aktiv') ? 'selected' : ''}>${s.label}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <button type="submit" class="primary">Speichern</button>
                ${isNew ? '' : '<button type="button" class="danger" data-delete>Ziel löschen</button>'}
            </form>
        `,
        onMount(root, close) {
            const form = root.querySelector('form');
            form.addEventListener('submit', event => {
                event.preventDefault();
                const title = form.title.value.trim();
                if (!title) return;
                save('goals', {
                    ...goal,
                    title,
                    description: form.description.value.trim(),
                    area: form.area.value,
                    status: form.status.value,
                    order: goal.order ?? Date.now()
                });
                close();
            });
            root.querySelector('[data-delete]')?.addEventListener('click', () => {
                if (!confirmAction(`„${goal.title}“ wirklich löschen?`)) return;
                remove('goals', goal.id);
                close();
            });
        }
    });
}

export const goalsRoutes = {
    goals: {
        title: 'Ziele',
        subtitle: 'Worauf arbeite ich gerade hin?',
        tab: 'goals',
        live: true,
        render: renderGoals
    }
};
