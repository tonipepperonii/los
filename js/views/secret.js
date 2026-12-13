import { icon } from '../icons.js';
import { list, get, save, remove } from '../store.js';
import { go } from '../router.js';
import { escapeHtml, isoWeekKey, shiftWeekKey, weekLabel, formatShortDate } from '../utils.js';
import { openSheet, areaChips, areaOptions, areaTag, emptyState, confirmAction } from '../ui.js';

export const POINTS_PER_REWARD = 10;

let selectedWeek = isoWeekKey(new Date());

export function points() {
    const earned = list('challenges').filter(c => c.done).length;
    const spent = list('rewards').filter(r => r.redeemedAt).length * POINTS_PER_REWARD;
    return earned - spent;
}

function challengesOf(week) {
    return list('challenges').filter(c => c.week === week).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function challengeRow(challenge) {
    return `
        <div class="check-row ${challenge.done ? 'done' : ''}">
            <button type="button" class="check" data-toggle="${challenge.id}" aria-pressed="${challenge.done}" aria-label="Erledigt">${challenge.done ? icon('check', 16) : ''}</button>
            <span class="check-label">${escapeHtml(challenge.title)}</span>
            <button type="button" class="icon-btn small ghost" data-del-challenge="${challenge.id}" aria-label="Löschen">${icon('close', 18)}</button>
        </div>
    `;
}

function wireChallengeRows(root) {
    root.querySelectorAll('[data-toggle]').forEach(btn => btn.addEventListener('click', () => {
        const challenge = get('challenges', btn.dataset.toggle);
        save('challenges', { ...challenge, done: !challenge.done });
    }));
    root.querySelectorAll('[data-del-challenge]').forEach(btn => btn.addEventListener('click', () => {
        const challenge = get('challenges', btn.dataset.delChallenge);
        if (confirmAction(`Challenge „${challenge.title}“ löschen?`)) remove('challenges', challenge.id);
    }));
}

// ---------- Übersicht ----------

function renderSecret(el) {
    const current = isoWeekKey(new Date());
    const challenges = challengesOf(selectedWeek);
    const score = points();
    const progress = Math.max(0, Math.min(score, POINTS_PER_REWARD));
    const rewards = list('rewards').filter(r => !r.redeemedAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const canRedeem = score >= POINTS_PER_REWARD;
    const beliefCount = list('beliefs').length;

    el.innerHTML = `
        <section class="section">
            <div class="section-title-row">
                <h2>Challenges</h2>
                <button type="button" class="text-btn" data-action="history">Verlauf${icon('right', 14)}</button>
            </div>
            <div class="date-nav compact">
                <button type="button" class="icon-btn small" data-week="-1" aria-label="Vorherige Woche">${icon('left', 18)}</button>
                <div class="date-nav-center">
                    <strong>${escapeHtml(weekLabel(selectedWeek))}</strong>
                    ${selectedWeek === current ? '' : '<button type="button" class="text-btn" data-action="this-week">Diese Woche</button>'}
                </div>
                <button type="button" class="icon-btn small" data-week="1" aria-label="Nächste Woche">${icon('right', 18)}</button>
            </div>
            <div class="check-list">${challenges.map(challengeRow).join('') || emptyState('Noch keine Challenges für diese Woche.')}</div>
            <form class="inline-add" data-form="challenge">
                <input name="title" placeholder="Neue Challenge …" autocomplete="off">
                <button type="submit" class="icon-btn" aria-label="Hinzufügen">${icon('plus')}</button>
            </form>
        </section>

        <section class="section score-card">
            <div class="score-head">
                <div>
                    <div class="stat-value">${score}<span class="stat-of"> / ${POINTS_PER_REWARD}</span></div>
                    <div class="stat-label">${canRedeem ? 'Belohnung verdient! 🎉' : `Noch ${POINTS_PER_REWARD - progress} Punkte bis zur Belohnung`}</div>
                </div>
            </div>
            <div class="bar"><i class="gut" style="width:${progress * 10}%"></i></div>
        </section>

        <section class="section">
            <h2>Belohnungen</h2>
            <div class="check-list">
                ${rewards.map(r => `
                    <div class="check-row">
                        <span class="check-label">${escapeHtml(r.title)}</span>
                        ${canRedeem ? `<button type="button" class="pill" data-redeem="${r.id}">Einlösen</button>` : ''}
                        <button type="button" class="icon-btn small ghost" data-del-reward="${r.id}" aria-label="Löschen">${icon('close', 18)}</button>
                    </div>
                `).join('') || emptyState('Was gönnst du dir, wenn du 10 Punkte hast?')}
            </div>
            <form class="inline-add" data-form="reward">
                <input name="title" placeholder="Mögliche Belohnung …" autocomplete="off">
                <button type="submit" class="icon-btn" aria-label="Hinzufügen">${icon('plus')}</button>
            </form>
        </section>

        <button type="button" class="tile" data-action="beliefs">
            <span>
                <strong>Glaubenssätze</strong>
                <span class="muted">${beliefCount} ${beliefCount === 1 ? 'Karte' : 'Karten'}</span>
            </span>
            <span class="tile-arrow">${icon('right', 22)}</span>
        </button>
    `;

    el.querySelectorAll('[data-week]').forEach(btn => btn.addEventListener('click', () => {
        selectedWeek = shiftWeekKey(selectedWeek, Number(btn.dataset.week));
        renderSecret(el);
    }));
    el.querySelector('[data-action=this-week]')?.addEventListener('click', () => {
        selectedWeek = current;
        renderSecret(el);
    });
    el.querySelector('[data-action=history]').addEventListener('click', () => go('challenge-history'));
    el.querySelector('[data-action=beliefs]').addEventListener('click', () => go('beliefs'));
    wireChallengeRows(el);

    el.querySelector('[data-form=challenge]').addEventListener('submit', event => {
        event.preventDefault();
        const title = event.currentTarget.title.value.trim();
        if (!title) return;
        save('challenges', { week: selectedWeek, title, done: false });
        refocus(el, 'challenge');
    });
    el.querySelector('[data-form=reward]').addEventListener('submit', event => {
        event.preventDefault();
        const title = event.currentTarget.title.value.trim();
        if (!title) return;
        save('rewards', { title, redeemedAt: null });
        refocus(el, 'reward');
    });
    el.querySelectorAll('[data-redeem]').forEach(btn => btn.addEventListener('click', () => {
        const reward = get('rewards', btn.dataset.redeem);
        if (!confirmAction(`„${reward.title}“ für ${POINTS_PER_REWARD} Punkte einlösen?`)) return;
        save('rewards', { ...reward, redeemedAt: new Date().toISOString() });
    }));
    el.querySelectorAll('[data-del-reward]').forEach(btn => btn.addEventListener('click', () => {
        const reward = get('rewards', btn.dataset.delReward);
        if (confirmAction(`„${reward.title}“ löschen?`)) remove('rewards', reward.id);
    }));
}

// Nach dem Hinzufügen bleibt das Eingabefeld fokussiert (die View wird neu gezeichnet).
function refocus(el, form) {
    requestAnimationFrame(() => requestAnimationFrame(() => el.querySelector(`[data-form=${form}] input`)?.focus()));
}

// ---------- Verlauf ----------

function renderHistory(el) {
    const weeks = {};
    list('challenges').forEach(c => { (weeks[c.week] = weeks[c.week] || []).push(c); });
    const keys = Object.keys(weeks).sort().reverse();
    const redeemed = list('rewards').filter(r => r.redeemedAt).sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt));
    const totalDone = list('challenges').filter(c => c.done).length;

    el.innerHTML = `
        <div class="stat-row">
            <div class="stat-card"><div class="stat-value">${totalDone}</div><div class="stat-label">Punkte gesamt</div></div>
            <div class="stat-card"><div class="stat-value">${redeemed.length}</div><div class="stat-label">Belohnungen eingelöst</div></div>
        </div>
        ${keys.map(week => {
            const items = weeks[week].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            const done = items.filter(c => c.done).length;
            return `
                <section class="section">
                    <div class="section-title-row">
                        <h2>${escapeHtml(weekLabel(week))}</h2>
                        <span class="muted">${done}/${items.length}</span>
                    </div>
                    <div class="check-list">${items.map(challengeRow).join('')}</div>
                </section>
            `;
        }).join('') || emptyState('Noch keine Challenges.')}
        ${redeemed.length ? `
            <section class="section">
                <h2>Eingelöste Belohnungen</h2>
                <div class="check-list">
                    ${redeemed.map(r => `
                        <div class="check-row">
                            <span class="check-label">${escapeHtml(r.title)}</span>
                            <span class="muted small">${formatShortDate(r.redeemedAt)}</span>
                        </div>
                    `).join('')}
                </div>
            </section>
        ` : ''}
    `;
    wireChallengeRows(el);
}

// ---------- Glaubenssätze ----------

const beliefFilter = { area: '' };

function filteredBeliefs() {
    return list('beliefs')
        .filter(b => !beliefFilter.area || b.area === beliefFilter.area)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function renderBeliefs(el) {
    const beliefs = filteredBeliefs();
    el.innerHTML = `
        <div class="button-row">
            <button type="button" class="primary" data-action="new">Neuer Glaubenssatz</button>
            <button type="button" class="secondary" data-action="practice" ${beliefs.length ? '' : 'disabled'}>Karten üben</button>
        </div>
        ${areaChips(beliefFilter.area)}
        <div class="card-grid">
            ${beliefs.map(b => `
                <div class="flip-card" data-belief="${b.id}" tabindex="0" role="button" aria-label="${escapeHtml(b.title)} umdrehen">
                    <div class="flip-inner">
                        <div class="flip-front">
                            <p class="flip-title">${escapeHtml(b.title)}</p>
                            ${areaTag(b.area)}
                        </div>
                        <div class="flip-back">
                            <p>${b.description ? escapeHtml(b.description) : '<span class="muted">Keine Beschreibung</span>'}</p>
                            <button type="button" class="text-btn" data-edit="${b.id}">Bearbeiten</button>
                        </div>
                    </div>
                </div>
            `).join('') || emptyState('Noch keine Glaubenssätze.')}
        </div>
    `;
    el.querySelectorAll('[data-area]').forEach(chip => chip.addEventListener('click', () => {
        beliefFilter.area = chip.dataset.area;
        renderBeliefs(el);
    }));
    el.querySelector('[data-action=new]').addEventListener('click', () => editBelief());
    el.querySelector('[data-action=practice]').addEventListener('click', () => go('beliefs-practice'));
    el.querySelectorAll('.flip-card').forEach(card => {
        const flip = () => card.classList.toggle('flipped');
        card.addEventListener('click', event => {
            if (event.target.closest('[data-edit]')) return;
            flip();
        });
        card.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                flip();
            }
        });
    });
    el.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => editBelief(get('beliefs', btn.dataset.edit))));
}

function editBelief(belief) {
    const isNew = !belief;
    belief = belief || { title: '', description: '', area: beliefFilter.area };
    openSheet({
        title: isNew ? 'Neuer Glaubenssatz' : 'Glaubenssatz bearbeiten',
        body: `
            <form class="stack">
                <div class="form-group">
                    <label for="belief-title">Glaubenssatz</label>
                    <input id="belief-title" name="title" required value="${escapeHtml(belief.title)}">
                </div>
                <div class="form-group">
                    <label for="belief-desc">Beschreibung</label>
                    <textarea id="belief-desc" name="description" rows="4">${escapeHtml(belief.description)}</textarea>
                </div>
                <div class="form-group">
                    <label for="belief-area">Lebensbereich</label>
                    <select id="belief-area" name="area">${areaOptions(belief.area)}</select>
                </div>
                <button type="submit" class="primary">Speichern</button>
                ${isNew ? '' : '<button type="button" class="danger" data-delete>Löschen</button>'}
            </form>
        `,
        onMount(root, close) {
            const form = root.querySelector('form');
            form.addEventListener('submit', event => {
                event.preventDefault();
                const title = form.title.value.trim();
                if (!title) return;
                save('beliefs', { ...belief, title, description: form.description.value.trim(), area: form.area.value });
                close();
            });
            root.querySelector('[data-delete]')?.addEventListener('click', () => {
                if (!confirmAction('Diesen Glaubenssatz löschen?')) return;
                remove('beliefs', belief.id);
                close();
            });
        }
    });
}

function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function renderPractice(el) {
    const deck = shuffle(filteredBeliefs());
    let index = 0;

    function draw() {
        if (!deck.length) {
            el.innerHTML = emptyState('Keine Karten in diesem Filter.');
            return;
        }
        const card = deck[index];
        el.innerHTML = `
            <p class="muted center">${index + 1} / ${deck.length}${beliefFilter.area ? ` · ${escapeHtml(beliefFilter.area)}` : ''}</p>
            <div class="flip-card practice" tabindex="0" role="button" aria-label="Karte umdrehen">
                <div class="flip-inner">
                    <div class="flip-front"><p class="flip-title">${escapeHtml(card.title)}</p>${areaTag(card.area)}</div>
                    <div class="flip-back"><p>${card.description ? escapeHtml(card.description) : '<span class="muted">Keine Beschreibung</span>'}</p></div>
                </div>
            </div>
            <div class="button-row">
                <button type="button" class="secondary" data-step="-1" ${index === 0 ? 'disabled' : ''}>Zurück</button>
                <button type="button" class="primary" data-step="1">${index === deck.length - 1 ? 'Von vorn' : 'Weiter'}</button>
            </div>
        `;
        const flipCard = el.querySelector('.flip-card');
        flipCard.addEventListener('click', () => flipCard.classList.toggle('flipped'));
        flipCard.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                flipCard.classList.toggle('flipped');
            }
        });
        el.querySelectorAll('[data-step]').forEach(btn => btn.addEventListener('click', () => {
            index = (index + Number(btn.dataset.step) + deck.length) % deck.length;
            draw();
        }));
    }
    draw();
}

export const secretRoutes = {
    secret: {
        title: 'Privat',
        secret: true,
        live: true,
        back: () => ['goals'],
        render: renderSecret
    },
    'challenge-history': {
        title: 'Challenge-Verlauf',
        secret: true,
        live: true,
        back: () => ['secret'],
        render: renderHistory
    },
    beliefs: {
        title: 'Glaubenssätze',
        secret: true,
        live: true,
        back: () => ['secret'],
        render: renderBeliefs
    },
    'beliefs-practice': {
        title: 'Karten üben',
        secret: true,
        back: () => ['beliefs'],
        render: renderPractice
    }
};
