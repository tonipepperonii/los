import { icon } from '../icons.js';
import { data, save } from '../store.js';
import { escapeHtml, todayISO, parseISODate, toISODate, addDays, formatDate } from '../utils.js';

// Gleiches Datenformat wie die alte Daily-App, damit ein Import 1:1 klappt.
export const CATEGORIES = [
    { id: 'sleep', label: 'Schlaf' },
    { id: 'nahrung', label: 'Nahrung' },
    { id: 'bewegung', label: 'Bewegung' },
    { id: 'soziales', label: 'Soziales' },
    { id: 'ziele', label: 'Ziele' },
    { id: 'stress', label: 'Stress' }
];

const RATINGS = [
    { id: 'schlecht', label: 'Schlecht' },
    { id: 'mittel', label: 'Mittel' },
    { id: 'gut', label: 'Gut' }
];

export function getEntry(date) {
    const stored = data.daily[date] || {};
    const entry = { ...stored, id: date, date };
    CATEGORIES.forEach(cat => {
        const value = stored[cat.id] || {};
        entry[cat.id] = { rating: value.rating || null, notes: value.notes || '' };
    });
    return entry;
}

export function ratedCount(entry) {
    return CATEGORIES.filter(cat => entry[cat.id].rating).length;
}

export function isComplete(entry) {
    return ratedCount(entry) === CATEGORIES.length;
}

let selectedDate = todayISO();
const noteTimers = {};

export function renderDaily(container) {
    if (!container.querySelector('.daily')) {
        container.innerHTML = `
            <div class="daily">
                <div class="section date-nav-card">
                    <div class="date-nav">
                        <button type="button" class="icon-btn" data-shift="-1" aria-label="Vorheriger Tag">${icon('left')}</button>
                        <div class="date-nav-center">
                            <input type="date" class="date-input" aria-label="Datum">
                            <div class="date-label"></div>
                            <button type="button" class="text-btn today-btn">Heute</button>
                        </div>
                        <button type="button" class="icon-btn" data-shift="1" aria-label="Nächster Tag">${icon('right')}</button>
                    </div>
                    <div class="progress-line"></div>
                </div>
                <div class="category-cards"></div>
            </div>
        `;
        const dateInput = container.querySelector('.date-input');
        dateInput.addEventListener('click', () => {
            try { dateInput.showPicker?.(); } catch (error) { /* nicht unterstützt */ }
        });
        dateInput.addEventListener('change', () => {
            selectedDate = dateInput.value || todayISO();
            renderDaily(container);
        });
        container.querySelectorAll('[data-shift]').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedDate = toISODate(addDays(parseISODate(selectedDate), Number(btn.dataset.shift)));
                renderDaily(container);
            });
        });
        container.querySelector('.today-btn').addEventListener('click', () => {
            selectedDate = todayISO();
            renderDaily(container);
        });
    }

    const entry = getEntry(selectedDate);
    container.querySelector('.date-input').value = selectedDate;
    container.querySelector('.date-label').textContent = formatDate(selectedDate);
    container.querySelector('.today-btn').classList.toggle('hidden', selectedDate === todayISO());

    const rated = ratedCount(entry);
    container.querySelector('.progress-line').innerHTML = rated === 0
        ? 'Noch nichts bewertet'
        : `<strong>${rated}/${CATEGORIES.length}</strong> bewertet${isComplete(entry) ? ' · fertig ✓' : ''}`;

    renderCards(container.querySelector('.category-cards'), entry);
}

function renderCards(host, entry) {
    // Offene Notizfelder nicht neu zeichnen, während man tippt.
    const active = document.activeElement;
    if (active && active.classList.contains('notes-field') && host.contains(active)) {
        host.querySelectorAll('.category-card').forEach(card => {
            const cat = card.dataset.category;
            card.querySelectorAll('.rating-btn').forEach(btn => {
                btn.classList.toggle('active', entry[cat].rating === btn.dataset.rating);
            });
        });
        return;
    }

    host.innerHTML = CATEGORIES.map(cat => {
        const value = entry[cat.id];
        const hasNotes = Boolean(value.notes);
        return `
            <article class="category-card" data-category="${cat.id}">
                <h3>${cat.label}</h3>
                <div class="rating-row">
                    ${RATINGS.map(r => `
                        <button type="button" class="rating-btn ${value.rating === r.id ? 'active' : ''}" data-rating="${r.id}">${r.label}</button>
                    `).join('')}
                </div>
                <button type="button" class="notes-toggle">${hasNotes ? 'Notiz bearbeiten' : 'Notiz hinzufügen'}</button>
                <textarea class="notes-field ${hasNotes ? '' : 'hidden'}" placeholder="Optionale Notiz…">${escapeHtml(value.notes)}</textarea>
            </article>
        `;
    }).join('');

    host.querySelectorAll('.category-card').forEach(card => {
        const cat = card.dataset.category;
        card.querySelectorAll('.rating-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const current = getEntry(selectedDate);
                current[cat].rating = current[cat].rating === btn.dataset.rating ? null : btn.dataset.rating;
                save('daily', current);
            });
        });
        const field = card.querySelector('.notes-field');
        card.querySelector('.notes-toggle').addEventListener('click', () => {
            field.classList.toggle('hidden');
            if (!field.classList.contains('hidden')) field.focus();
        });
        field.addEventListener('input', () => {
            const date = selectedDate;
            clearTimeout(noteTimers[cat]);
            noteTimers[cat] = setTimeout(() => {
                const current = getEntry(date);
                current[cat].notes = field.value;
                save('daily', current);
            }, 500);
        });
    });
}
