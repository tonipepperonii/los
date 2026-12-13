import { list, get, save, remove } from '../store.js';
import { go } from '../router.js';
import { escapeHtml, sanitizeHtml, htmlToText, debounce, uid, formatShortDate } from '../utils.js';
import { areaChips, areaOptions, areaTag, emptyState, confirmAction } from '../ui.js';
import { editorHtml, mountEditors } from '../editor.js';

const filter = { area: '', query: '' };

function sorted() {
    return list('learnings').sort((a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt));
}

function renderLearnings(el) {
    if (el.dataset.page !== 'learnings') {
        el.dataset.page = 'learnings';
        el.innerHTML = `
            <button type="button" class="primary" data-action="new">Neues Learning</button>
            <input type="search" class="search" placeholder="Suchen …" value="${escapeHtml(filter.query)}" aria-label="Learnings durchsuchen">
            <div class="chips-host"></div>
            <div class="list learnings-list"></div>
        `;
        el.querySelector('[data-action=new]').addEventListener('click', () => go('learning-edit'));
        el.querySelector('.search').addEventListener('input', event => {
            filter.query = event.target.value;
            renderList(el);
        });
    }
    const chipsHost = el.querySelector('.chips-host');
    chipsHost.innerHTML = areaChips(filter.area);
    chipsHost.querySelectorAll('[data-area]').forEach(chip => chip.addEventListener('click', () => {
        filter.area = chip.dataset.area;
        renderLearnings(el);
    }));
    renderList(el);
}

function renderList(el) {
    const query = filter.query.trim().toLowerCase();
    const items = sorted().filter(item => {
        if (filter.area && item.area !== filter.area) return false;
        if (!query) return true;
        return `${item.title} ${htmlToText(item.html)}`.toLowerCase().includes(query);
    });
    const host = el.querySelector('.learnings-list');
    host.innerHTML = items.length ? items.map(item => `
        <button type="button" class="card" data-learning="${item.id}">
            <div class="card-head">
                <h3>${item.pinned ? '<span class="pin" aria-label="Angepinnt">📌</span>' : ''}${escapeHtml(item.title)}</h3>
                ${areaTag(item.area)}
            </div>
            <p class="card-text clamp-2">${escapeHtml(htmlToText(item.html))}</p>
            <p class="card-meta">${formatShortDate(item.createdAt)}</p>
        </button>
    `).join('') : emptyState(list('learnings').length ? 'Nichts gefunden.' : 'Noch keine Learnings.');
    host.querySelectorAll('[data-learning]').forEach(card => {
        card.addEventListener('click', () => go('learning', { id: card.dataset.learning }));
    });
}

function renderLearning(el, params) {
    const item = get('learnings', params.id);
    if (!item) {
        el.innerHTML = emptyState('Learning nicht gefunden.');
        return;
    }
    el.innerHTML = `
        <article class="section post">
            <div class="card-head">
                <p class="card-meta">${formatShortDate(item.createdAt)}</p>
                ${areaTag(item.area)}
            </div>
            <h2 class="post-title">${escapeHtml(item.title)}</h2>
            <div class="rich">${sanitizeHtml(item.html) || '<p class="muted">Kein Text.</p>'}</div>
        </article>
        <div class="button-row">
            <button type="button" class="primary" data-action="edit">Bearbeiten</button>
            <button type="button" class="secondary" data-action="pin">${item.pinned ? 'Lösen' : 'Anpinnen'}</button>
            <button type="button" class="danger" data-action="delete">Löschen</button>
        </div>
    `;
    el.querySelector('[data-action=edit]').addEventListener('click', () => go('learning-edit', { id: item.id }));
    el.querySelector('[data-action=pin]').addEventListener('click', () => save('learnings', { ...item, pinned: !item.pinned }));
    el.querySelector('[data-action=delete]').addEventListener('click', () => {
        if (!confirmAction(`„${item.title}“ wirklich löschen?`)) return;
        remove('learnings', item.id);
        go('learnings', {}, { replace: true });
    });
}

function renderLearningEdit(el, params) {
    const existing = params.id ? get('learnings', params.id) : null;
    const draft = existing ? { ...existing } : { id: uid(), title: '', html: '', area: filter.area || '', pinned: false };
    let persisted = Boolean(existing);

    el.innerHTML = `
        <div class="section">
            <div class="form-group">
                <input class="title-input big" placeholder="Titel" value="${escapeHtml(draft.title)}">
            </div>
            <div class="form-group">
                <select class="area-select" aria-label="Lebensbereich">${areaOptions(draft.area)}</select>
            </div>
            ${editorHtml({ html: draft.html, placeholder: 'Was habe ich gelernt?', key: 'body' })}
        </div>
        <div class="editor-footer">
            <span class="save-state muted"></span>
            <button type="button" class="primary" data-action="done">Fertig</button>
        </div>
    `;

    const saveState = el.querySelector('.save-state');
    const persist = debounce(() => {
        if (!draft.title.trim() && !htmlToText(draft.html)) return;
        if (!draft.title.trim()) draft.title = 'Ohne Titel';
        draft.createdAt = save('learnings', draft).createdAt;
        persisted = true;
        saveState.textContent = 'Gespeichert';
    }, 700);
    const changed = () => {
        saveState.textContent = 'Speichert …';
        persist();
    };

    el.querySelector('.title-input').addEventListener('input', event => {
        draft.title = event.target.value;
        changed();
    });
    el.querySelector('.area-select').addEventListener('change', event => {
        draft.area = event.target.value;
        changed();
    });
    mountEditors(el, (key, html) => {
        draft.html = html;
        changed();
    });
    el.querySelector('[data-action=done]').addEventListener('click', () => {
        persist.flush();
        go(persisted ? 'learning' : 'learnings', persisted ? { id: draft.id } : {}, { replace: true });
    });
    if (!existing) el.querySelector('.title-input').focus();

    return () => persist.flush();
}

export const learningRoutes = {
    learnings: {
        title: 'Learnings',
        subtitle: 'Was ich mitnehmen will',
        tab: 'learnings',
        live: true,
        render: renderLearnings
    },
    learning: {
        title: 'Learning',
        back: () => ['learnings'],
        live: true,
        render: renderLearning
    },
    'learning-edit': {
        title: params => (params.id ? 'Learning bearbeiten' : 'Neues Learning'),
        back: params => (params.id ? ['learning', { id: params.id }] : ['learnings']),
        render: renderLearningEdit
    }
};
