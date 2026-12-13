import { sanitizeHtml, escapeHtml } from './utils.js';

const TOOLS = [
    { cmd: 'bold', label: '<b>B</b>', title: 'Fett' },
    { cmd: 'italic', label: '<i>I</i>', title: 'Kursiv' },
    { cmd: 'h3', label: 'H', title: 'Zwischenüberschrift' },
    { cmd: 'insertUnorderedList', label: '•', title: 'Liste' },
    { cmd: 'insertOrderedList', label: '1.', title: 'Nummerierte Liste' },
    { cmd: 'blockquote', label: '❝', title: 'Zitat' },
    { cmd: 'link', label: '🔗', title: 'Link' }
];

// Erzeugt das Markup für einen Rich-Text-Editor.
export function editorHtml({ html = '', placeholder = '', key = '' } = {}) {
    return `
        <div class="rte" data-editor="${escapeHtml(key)}">
            <div class="rte-toolbar" role="toolbar">
                ${TOOLS.map(tool => `<button type="button" class="rte-btn" data-cmd="${tool.cmd}" title="${tool.title}" aria-label="${tool.title}">${tool.label}</button>`).join('')}
            </div>
            <div class="rte-body rich" contenteditable="true" data-placeholder="${escapeHtml(placeholder)}">${sanitizeHtml(html)}</div>
        </div>
    `;
}

// Verdrahtet alle Editoren in root. onChange(key, html) bei jeder Änderung.
export function mountEditors(root, onChange) {
    root.querySelectorAll('.rte').forEach(wrapper => {
        const body = wrapper.querySelector('.rte-body');
        const key = wrapper.dataset.editor;
        const changed = () => onChange && onChange(key, getEditorHtml(wrapper));

        wrapper.querySelector('.rte-toolbar').addEventListener('mousedown', event => {
            // Fokus/Selektion im Editor behalten.
            if (event.target.closest('.rte-btn')) event.preventDefault();
        });
        wrapper.querySelectorAll('.rte-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                body.focus();
                runCommand(btn.dataset.cmd);
                changed();
            });
        });

        body.addEventListener('input', changed);
        body.addEventListener('paste', event => {
            event.preventDefault();
            const text = event.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, text);
        });
        body.addEventListener('keydown', event => {
            if (!(event.metaKey || event.ctrlKey)) return;
            const key = event.key.toLowerCase();
            if (key === 'b' || key === 'i') {
                event.preventDefault();
                runCommand(key === 'b' ? 'bold' : 'italic');
                changed();
            }
        });
    });
}

export function getEditorHtml(wrapper) {
    const html = sanitizeHtml(wrapper.querySelector('.rte-body').innerHTML);
    return html.replace(/^(<br>|\s)+$/, '');
}

function currentBlock() {
    const selection = window.getSelection();
    if (!selection.rangeCount) return null;
    let node = selection.anchorNode;
    while (node && node.nodeType !== Node.ELEMENT_NODE) node = node.parentNode;
    return node ? node.closest('h3, blockquote, p, li, div') : null;
}

function runCommand(cmd) {
    if (cmd === 'h3' || cmd === 'blockquote') {
        const block = currentBlock();
        const tag = cmd === 'h3' ? 'H3' : 'BLOCKQUOTE';
        const isActive = block && block.tagName === tag;
        document.execCommand('formatBlock', false, isActive ? 'p' : tag.toLowerCase());
        return;
    }
    if (cmd === 'link') {
        const url = window.prompt('Link-Adresse (https://…)');
        if (!url) return;
        const href = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`;
        const selection = window.getSelection();
        if (selection && selection.toString()) {
            document.execCommand('createLink', false, href);
        } else {
            document.execCommand('insertHTML', false, `<a href="${escapeHtml(href)}">${escapeHtml(url)}</a>`);
        }
        return;
    }
    document.execCommand(cmd, false, null);
}
