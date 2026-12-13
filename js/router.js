// Minimaler Router. Private Seiten (secret: true) tauchen nie in der URL auf.

const routes = {};
let current = { name: null, params: {} };
let renderHandler = () => {};

export function register(name, definition) {
    routes[name] = definition;
}

export function route(name) {
    return routes[name];
}

export function onRender(fn) {
    renderHandler = fn;
}

export function currentRoute() {
    return current;
}

export function go(name, params = {}, { replace = false } = {}) {
    if (!routes[name]) name = 'goals';
    current = { name, params };
    if (!routes[name].secret) {
        const hash = toHash(name, params);
        if (location.hash !== hash) {
            history[replace ? 'replaceState' : 'pushState'](null, '', hash);
        }
    }
    renderHandler(current);
    window.scrollTo(0, 0);
}

export function refresh() {
    renderHandler(current, { refresh: true });
}

export function fromHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [name, query] = raw.split('?');
    const params = Object.fromEntries(new URLSearchParams(query || ''));
    if (!name || !routes[name] || routes[name].secret) return { name: 'goals', params: {} };
    return { name, params };
}

function toHash(name, params) {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    return `#/${name}${query ? '?' + query : ''}`;
}
