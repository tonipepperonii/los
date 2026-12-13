// ---------- Datum ----------

export function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function todayISO() {
    return toISODate(new Date());
}

export function parseISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
}

export function addDays(date, days) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + days);
    return copy;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export function formatDate(iso) {
    const date = parseISODate(iso);
    return `${WEEKDAYS[date.getDay()]}, ${date.getDate()}. ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatShortDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    return `${date.getDate()}. ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

// ISO-Woche: Schlüssel "2026-W50". Muss identisch zu scripts/reminders/send.mjs sein.
export function isoWeekKey(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function mondayOfWeekKey(key) {
    const [year, w] = key.split('-W').map(Number);
    const jan4 = new Date(year, 0, 4);
    const jan4Day = jan4.getDay() || 7;
    const mondayW1 = addDays(jan4, 1 - jan4Day);
    return addDays(mondayW1, (w - 1) * 7);
}

export function shiftWeekKey(key, delta) {
    return isoWeekKey(addDays(mondayOfWeekKey(key), delta * 7));
}

export function weekLabel(key) {
    const monday = mondayOfWeekKey(key);
    const sunday = addDays(monday, 6);
    const week = Number(key.split('-W')[1]);
    const sameMonth = monday.getMonth() === sunday.getMonth();
    const from = sameMonth ? `${monday.getDate()}.` : `${monday.getDate()}. ${MONTHS_SHORT[monday.getMonth()]}`;
    return `KW ${week} · ${from}–${sunday.getDate()}. ${MONTHS_SHORT[sunday.getMonth()]} ${sunday.getFullYear()}`;
}

export function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(key, delta) {
    const [y, m] = key.split('-').map(Number);
    return monthKey(new Date(y, m - 1 + delta, 1));
}

export function monthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
}

// Standard-Zeitraum für ein neues Review: Wer Montag/Dienstag reviewt, meint meist die Vorwoche,
// wer in der ersten Monatshälfte reviewt, meist den Vormonat.
export function defaultPeriod(type) {
    const now = new Date();
    if (type === 'weekly') {
        const key = isoWeekKey(now);
        const day = now.getDay();
        return day === 1 || day === 2 ? shiftWeekKey(key, -1) : key;
    }
    const key = monthKey(now);
    return now.getDate() < 15 ? shiftMonthKey(key, -1) : key;
}

export function periodLabel(type, period) {
    return type === 'weekly' ? weekLabel(period) : monthLabel(period);
}

export function shiftPeriod(type, period, delta) {
    return type === 'weekly' ? shiftWeekKey(period, delta) : shiftMonthKey(period, delta);
}

// ---------- Text / HTML ----------

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

const ALLOWED_TAGS = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A']);
const BLOCK_AS_P = new Set(['DIV', 'SECTION', 'ARTICLE', 'H1', 'H4', 'H5', 'H6']);

// Erlaubt nur eine kleine Menge an Formatierungen, alles andere wird zu Text.
export function sanitizeHtml(html) {
    const template = document.createElement('template');
    template.innerHTML = html || '';
    const out = document.createElement('div');

    function walk(node, target) {
        node.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
                target.appendChild(document.createTextNode(child.textContent));
                return;
            }
            if (child.nodeType !== Node.ELEMENT_NODE) return;
            let tag = child.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE') return;
            if (BLOCK_AS_P.has(tag)) tag = 'P';
            if (!ALLOWED_TAGS.has(tag)) {
                walk(child, target);
                return;
            }
            const el = document.createElement(tag);
            if (tag === 'A') {
                const href = child.getAttribute('href') || '';
                if (/^(https?:|mailto:)/i.test(href)) {
                    el.setAttribute('href', href);
                    el.setAttribute('target', '_blank');
                    el.setAttribute('rel', 'noopener noreferrer');
                }
            }
            walk(child, el);
            target.appendChild(el);
        });
    }

    walk(template.content, out);
    return out.innerHTML;
}

export function htmlToText(html) {
    const template = document.createElement('template');
    template.innerHTML = (html || '').replace(/<\/(p|li|h2|h3|blockquote)>/gi, ' </$1>').replace(/<br\s*\/?>/gi, ' ');
    return template.content.textContent.replace(/\s+/g, ' ').trim();
}

export function isHtmlEmpty(html) {
    return htmlToText(html) === '';
}

export function debounce(fn, ms) {
    let timer = null;
    let lastArgs = [];
    const debounced = (...args) => {
        lastArgs = args;
        clearTimeout(timer);
        timer = setTimeout(() => {
            timer = null;
            fn(...lastArgs);
        }, ms);
    };
    // Führt einen noch ausstehenden Aufruf sofort aus.
    debounced.flush = () => {
        if (timer === null) return;
        clearTimeout(timer);
        timer = null;
        fn(...lastArgs);
    };
    debounced.cancel = () => {
        clearTimeout(timer);
        timer = null;
    };
    return debounced;
}
