import { icon } from '../icons.js';
import { list, get, save, remove } from '../store.js';
import { go } from '../router.js';
import {
    escapeHtml, sanitizeHtml, htmlToText, isHtmlEmpty, debounce, uid,
    defaultPeriod, periodLabel, shiftPeriod, formatShortDate
} from '../utils.js';
import { openSheet, emptyState, confirmAction } from '../ui.js';
import { editorHtml, mountEditors } from '../editor.js';
import { renderDaily } from './daily.js';
import { activeGoals } from './goals.js';

export const REVIEW_TYPES = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' }
];

const typeLabel = type => REVIEW_TYPES.find(t => t.id === type)?.label || type;

let lastType = 'daily';

export function templatesFor(type) {
    return list('templates').filter(t => t.type === type).sort((a, b) => a.name.localeCompare(b.name));
}

function reviewsOf(type) {
    return list('reviews').filter(r => r.type === type).sort((a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt));
}

// ---------- Liste ----------

function renderReviews(el, params) {
    const type = REVIEW_TYPES.some(t => t.id === params.type) ? params.type : lastType;
    lastType = type;

    if (el.dataset.page !== `reviews-${type}`) {
        el.dataset.page = `reviews-${type}`;
        el.innerHTML = `
            <div class="segmented" role="tablist">
                ${REVIEW_TYPES.map(t => `<button type="button" role="tab" class="${t.id === type ? 'active' : ''}" data-type="${t.id}">${t.label}</button>`).join('')}
            </div>
            <div class="reviews-body"></div>
        `;
        el.querySelectorAll('[data-type]').forEach(btn => {
            btn.addEventListener('click', () => go('reviews', { type: btn.dataset.type }, { replace: true }));
        });
    }

    const body = el.querySelector('.reviews-body');
    if (type === 'daily') {
        renderDaily(body);
        return;
    }

    const reviews = reviewsOf(type);
    body.innerHTML = `
        <button type="button" class="primary" data-action="new">Neues ${typeLabel(type)} Review</button>
        <div class="list">
            ${reviews.length ? reviews.map(reviewCard).join('') : emptyState(`Noch keine ${typeLabel(type)} Reviews.`)}
        </div>
    `;
    body.querySelector('[data-action=new]').addEventListener('click', () => startReview(type));
    body.querySelectorAll('[data-review]').forEach(card => {
        card.addEventListener('click', () => go('review', { id: card.dataset.review }));
    });
}

function reviewCard(review) {
    const excerpt = (review.sections || []).map(s => htmlToText(s.html)).filter(Boolean).join(' · ');
    return `
        <button type="button" class="card" data-review="${review.id}">
            <div class="card-head">
                <h3>${escapeHtml(review.title || periodLabel(review.type, review.period))}</h3>
            </div>
            ${review.title ? `<p class="card-meta">${escapeHtml(periodLabel(review.type, review.period))}</p>` : ''}
            <p class="card-text clamp-2">${escapeHtml(excerpt) || '<span class="muted">Leer</span>'}</p>
        </button>
    `;
}

function startReview(type) {
    const templates = templatesFor(type);
    if (templates.length <= 1) {
        go('review-edit', { type, template: templates[0]?.id || '' });
        return;
    }
    openSheet({
        title: 'Vorlage wählen',
        body: `<div class="stack">${templates.map(t => `<button type="button" class="secondary" data-tpl="${t.id}">${escapeHtml(t.name)}</button>`).join('')}</div>`,
        onMount(root, close) {
            root.querySelectorAll('[data-tpl]').forEach(btn => btn.addEventListener('click', () => {
                close();
                go('review-edit', { type, template: btn.dataset.tpl });
            }));
        }
    });
}

// ---------- Lesen ----------

function renderReview(el, params) {
    const review = get('reviews', params.id);
    if (!review) {
        el.innerHTML = emptyState('Review nicht gefunden.');
        return;
    }
    const sections = (review.sections || []).filter(s => s.heading || !isHtmlEmpty(s.html));
    el.innerHTML = `
        <article class="section post">
            <p class="card-meta">${typeLabel(review.type)} Review · ${escapeHtml(periodLabel(review.type, review.period))}</p>
            ${review.title ? `<h2 class="post-title">${escapeHtml(review.title)}</h2>` : ''}
            ${sections.map(s => `
                <section class="post-section">
                    ${s.heading ? `<h3>${escapeHtml(s.heading)}</h3>` : ''}
                    <div class="rich">${isHtmlEmpty(s.html) ? '<p class="muted">—</p>' : sanitizeHtml(s.html)}</div>
                </section>
            `).join('') || emptyState('Noch kein Inhalt.')}
            <p class="card-meta post-foot">Zuletzt bearbeitet ${formatShortDate(review.updatedAt)}</p>
        </article>
        <div class="button-row">
            <button type="button" class="primary" data-action="edit">Bearbeiten</button>
            <button type="button" class="danger" data-action="delete">Löschen</button>
        </div>
    `;
    el.querySelector('[data-action=edit]').addEventListener('click', () => go('review-edit', { id: review.id }));
    el.querySelector('[data-action=delete]').addEventListener('click', () => {
        if (!confirmAction('Dieses Review wirklich löschen?')) return;
        remove('reviews', review.id);
        go('reviews', { type: review.type }, { replace: true });
    });
}

// ---------- Bearbeiten ----------

function sectionsFromTemplate(template) {
    const sections = [];
    (template?.sections || [{ kind: 'text', heading: '' }]).forEach(item => {
        if (item.kind === 'goals') {
            activeGoals().forEach(goal => sections.push({
                key: uid(),
                heading: goal.title,
                goalId: goal.id,
                placeholder: 'Was habe ich dafür getan?',
                html: ''
            }));
        } else {
            sections.push({ key: uid(), heading: item.heading || '', html: '' });
        }
    });
    return sections;
}

function renderReviewEdit(el, params) {
    const existing = params.id ? get('reviews', params.id) : null;
    if (params.id && !existing) {
        el.innerHTML = emptyState('Review nicht gefunden.');
        return;
    }
    const type = existing?.type || (params.type === 'monthly' ? 'monthly' : 'weekly');
    const templateId = params.template || templatesFor(type)[0]?.id || '';
    const draft = existing
        ? structuredClone(existing)
        : {
            id: uid(),
            type,
            period: defaultPeriod(type),
            title: '',
            templateId,
            sections: sectionsFromTemplate(get('templates', templateId))
        };
    draft.sections.forEach(s => { s.key = s.key || uid(); });
    let persisted = Boolean(existing);

    el.innerHTML = `
        <div class="section">
            <div class="date-nav">
                <button type="button" class="icon-btn" data-shift="-1" aria-label="Zeitraum zurück">${icon('left')}</button>
                <div class="date-nav-center"><strong class="period-label"></strong></div>
                <button type="button" class="icon-btn" data-shift="1" aria-label="Zeitraum vor">${icon('right')}</button>
            </div>
            <p class="period-hint hidden"></p>
            <div class="form-group top-gap">
                <input class="title-input" placeholder="Titel (optional)" value="${escapeHtml(draft.title)}">
            </div>
        </div>
        <div class="sections"></div>
        <button type="button" class="secondary" data-action="add-section">Abschnitt hinzufügen</button>
        <div class="editor-footer">
            <span class="save-state muted"></span>
            <button type="button" class="primary" data-action="done">Fertig</button>
        </div>
    `;

    const saveState = el.querySelector('.save-state');
    const persist = debounce(() => {
        draft.sections.forEach(s => { s.html = sanitizeHtml(s.html); });
        draft.createdAt = save('reviews', draft).createdAt;
        persisted = true;
        saveState.textContent = 'Gespeichert';
    }, 700);
    const changed = () => {
        saveState.textContent = 'Speichert …';
        persist();
    };

    function renderPeriod() {
        el.querySelector('.period-label').textContent = periodLabel(type, draft.period);
        const duplicate = list('reviews').find(r => r.type === type && r.period === draft.period && r.id !== draft.id);
        const hint = el.querySelector('.period-hint');
        hint.classList.toggle('hidden', !duplicate);
        if (duplicate) {
            hint.innerHTML = `Für diesen Zeitraum gibt es schon ein Review. <button type="button" class="text-btn">Öffnen</button>`;
            hint.querySelector('button').addEventListener('click', () => go('review', { id: duplicate.id }));
        }
    }

    function renderSections() {
        const host = el.querySelector('.sections');
        host.innerHTML = draft.sections.map((s, index) => `
            <div class="section review-section" data-index="${index}">
                <div class="section-head">
                    <input class="heading-input" value="${escapeHtml(s.heading)}" placeholder="Überschrift">
                    <button type="button" class="icon-btn small ghost" data-remove="${index}" aria-label="Abschnitt entfernen">${icon('close', 18)}</button>
                </div>
                ${editorHtml({ html: s.html, placeholder: s.placeholder || 'Schreiben …', key: s.key })}
            </div>
        `).join('');
        host.querySelectorAll('.review-section').forEach(node => {
            const section = draft.sections[Number(node.dataset.index)];
            node.querySelector('.heading-input').addEventListener('input', event => {
                section.heading = event.target.value;
                changed();
            });
        });
        host.querySelectorAll('[data-remove]').forEach(btn => btn.addEventListener('click', () => {
            const section = draft.sections[Number(btn.dataset.remove)];
            if (!isHtmlEmpty(section.html) && !confirmAction('Abschnitt mit Inhalt entfernen?')) return;
            draft.sections.splice(Number(btn.dataset.remove), 1);
            renderSections();
            changed();
        }));
        mountEditors(host, (key, html) => {
            const section = draft.sections.find(s => s.key === key);
            if (section) section.html = html;
            changed();
        });
    }

    el.querySelectorAll('[data-shift]').forEach(btn => btn.addEventListener('click', () => {
        draft.period = shiftPeriod(type, draft.period, Number(btn.dataset.shift));
        renderPeriod();
        if (persisted) changed();
    }));
    el.querySelector('.title-input').addEventListener('input', event => {
        draft.title = event.target.value;
        changed();
    });
    el.querySelector('[data-action=add-section]').addEventListener('click', () => {
        draft.sections.push({ key: uid(), heading: '', html: '' });
        renderSections();
        el.querySelector('.review-section:last-child .heading-input').focus();
    });
    el.querySelector('[data-action=done]').addEventListener('click', () => {
        persist.flush();
        if (persisted) {
            go('review', { id: draft.id }, { replace: true });
        } else {
            go('reviews', { type }, { replace: true });
        }
    });

    renderPeriod();
    renderSections();

    return () => persist.flush();
}

export const reviewRoutes = {
    reviews: {
        title: 'Reviews',
        subtitle: 'Daily, Weekly, Monthly',
        tab: 'reviews',
        live: true,
        render: renderReviews
    },
    review: {
        title: params => {
            const review = get('reviews', params.id);
            return review ? `${typeLabel(review.type)} Review` : 'Review';
        },
        back: params => ['reviews', { type: get('reviews', params.id)?.type }],
        live: true,
        render: renderReview
    },
    'review-edit': {
        title: params => (params.id ? 'Review bearbeiten' : `Neues ${typeLabel(params.type)} Review`),
        back: params => (params.id ? ['review', { id: params.id }] : ['reviews', { type: params.type }]),
        render: renderReviewEdit
    }
};
