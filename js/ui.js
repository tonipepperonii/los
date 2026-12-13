import { icon } from './icons.js';
import { escapeHtml } from './utils.js';
import { areas } from './store.js';

export function toast(text, type = 'success') {
    const host = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = `message ${type}`;
    el.textContent = text;
    host.appendChild(el);
    setTimeout(() => el.remove(), 3200);
}

// Bottom-Sheet-Dialog. onMount(root, close) verdrahtet die Inhalte.
export function openSheet({ title, body, onMount }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet';
    dialog.innerHTML = `
        <div class="sheet-head">
            <h2>${escapeHtml(title)}</h2>
            <button type="button" class="icon-btn small" data-close aria-label="Schließen">${icon('close', 18)}</button>
        </div>
        <div class="sheet-body">${body}</div>
    `;
    document.body.appendChild(dialog);
    const close = () => {
        dialog.close();
        dialog.remove();
    };
    dialog.querySelector('[data-close]').addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) close();
    });
    dialog.showModal();
    if (onMount) onMount(dialog, close);
    const first = dialog.querySelector('input:not([type=checkbox]), textarea');
    if (first && !matchMedia('(pointer: coarse)').matches) first.focus();
    return close;
}

export function confirmAction(text) {
    return window.confirm(text);
}

export function areaOptions(selected) {
    const list = areas();
    const options = list.map(area => `<option value="${escapeHtml(area)}" ${area === selected ? 'selected' : ''}>${escapeHtml(area)}</option>`);
    if (selected && !list.includes(selected)) {
        options.push(`<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)}</option>`);
    }
    return `<option value="" ${selected ? '' : 'selected'}>Kein Lebensbereich</option>${options.join('')}`;
}

// Filter-Chips: "Alle" + Lebensbereiche.
export function areaChips(active) {
    const items = ['', ...areas()];
    return `<div class="chips" role="group" aria-label="Lebensbereich filtern">${items.map(area => `
        <button type="button" class="chip ${area === active ? 'active' : ''}" data-area="${escapeHtml(area)}">${area ? escapeHtml(area) : 'Alle'}</button>
    `).join('')}</div>`;
}

export function areaTag(area) {
    return area ? `<span class="tag">${escapeHtml(area)}</span>` : '';
}

export function emptyState(text) {
    return `<p class="empty">${escapeHtml(text)}</p>`;
}
