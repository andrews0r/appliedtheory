// A very small stand-in for the browser, enough to load js/forms.js in Node and exercise its tracker and attribution.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadForms({ search = '', hash = '', referrer = '', hostname = 'appliedtheory.si' } = {}) {
  const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const noop = () => {};
  const el = { getAttribute: () => null, classList: { add: noop, remove: noop, contains: () => false, toggle: noop }, style: {}, appendChild: noop, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop };
  const window = {
    location: { search, hash, hostname, pathname: '/programs/', href: `https://${hostname}/programs/${search}${hash}` },
    document: { body: el, referrer, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ ...el }) },
    sessionStorage: store(), localStorage: store(),
    matchMedia: () => ({ matches: false }),
    URL, Date, Math, JSON, Object, String, Array, Error, FormData: class {},
    gtagCalls: [],
  };
  window.window = window;
  window.gtag = (...args) => window.gtagCalls.push(args);
  window.location.toString = () => window.location.href;
  const ctx = vm.createContext(window);
  const src = fs.readFileSync(path.join(ROOT, 'js', 'forms.js'), 'utf8');
  vm.runInContext(src, ctx, { filename: 'forms.js' });
  return window;
}

export { ROOT };
