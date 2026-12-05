import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = dirname(fileURLToPath(import.meta.url));
const HTML_PATH = resolve(__dirname, '..', 'index.html');
const MANIFEST_PATH = resolve(__dirname, '..', 'manifest.json');
const SW_PATH = resolve(__dirname, '..', 'sw.js');

function createDOM() {
  const html = readFileSync(HTML_PATH, 'utf-8');
  const dom = new JSDOM(html, {
    url: 'https://pratheek17.github.io/launchpad/',
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
  });
  return dom;
}

// ─── File integrity ───────────────────────────────────────────────────

describe('File integrity', () => {
  it('index.html exists and is non-empty', () => {
    const content = readFileSync(HTML_PATH, 'utf-8');
    assert.ok(content.length > 100, 'index.html should have substantial content');
  });

  it('manifest.json is valid JSON', () => {
    const content = readFileSync(MANIFEST_PATH, 'utf-8');
    const manifest = JSON.parse(content);
    assert.ok(manifest.name, 'manifest should have a name');
  });

  it('sw.js exists and is non-empty', () => {
    const content = readFileSync(SW_PATH, 'utf-8');
    assert.ok(content.length > 50, 'sw.js should have content');
  });

  it('icon PNGs exist', () => {
    const icon192 = readFileSync(resolve(__dirname, '..', 'icons', 'icon-192.png'));
    const icon512 = readFileSync(resolve(__dirname, '..', 'icons', 'icon-512.png'));
    assert.ok(icon192.length > 100, 'icon-192.png should exist');
    assert.ok(icon512.length > 100, 'icon-512.png should exist');
  });
});

// ─── PWA manifest ─────────────────────────────────────────────────────

describe('PWA manifest', () => {
  let manifest;

  before(() => {
    manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8'));
  });

  it('has required fields', () => {
    assert.ok(manifest.name);
    assert.ok(manifest.short_name);
    assert.ok(manifest.start_url);
    assert.ok(manifest.display);
    assert.ok(manifest.icons);
  });

  it('display is standalone', () => {
    assert.equal(manifest.display, 'standalone');
  });

  it('has 192 and 512 icons', () => {
    const sizes = manifest.icons.map(i => i.sizes);
    assert.ok(sizes.includes('192x192'), 'should have 192x192 icon');
    assert.ok(sizes.includes('512x512'), 'should have 512x512 icon');
  });

  it('icon paths are relative', () => {
    for (const icon of manifest.icons) {
      assert.ok(!icon.src.startsWith('/'), `icon src "${icon.src}" should be relative`);
    }
  });

  it('theme matches index.html', () => {
    const html = readFileSync(HTML_PATH, 'utf-8');
    const metaMatch = html.match(/name="theme-color"\s+content="([^"]+)"/);
    assert.ok(metaMatch, 'should have theme-color meta tag');
    assert.equal(manifest.theme_color, metaMatch[1], 'manifest theme should match meta tag');
  });
});

// ─── HTML structure ───────────────────────────────────────────────────

describe('HTML structure', () => {
  let dom, doc;

  before(() => {
    dom = createDOM();
    doc = dom.window.document;
  });

  it('has PWA meta tags', () => {
    const metas = {
      'apple-mobile-web-app-capable': 'yes',
      'apple-mobile-web-app-status-bar-style': 'black-translucent',
      'theme-color': '#0f0f1a',
    };
    for (const [name, expected] of Object.entries(metas)) {
      const meta = doc.querySelector(`meta[name="${name}"]`);
      assert.ok(meta, `should have meta ${name}`);
      assert.equal(meta.content, expected, `meta ${name} should be "${expected}"`);
    }
  });

  it('has viewport with viewport-fit=cover', () => {
    const vp = doc.querySelector('meta[name="viewport"]');
    assert.ok(vp, 'should have viewport meta');
    assert.ok(vp.content.includes('viewport-fit=cover'), 'should have viewport-fit=cover for notch handling');
  });

  it('has manifest link', () => {
    const link = doc.querySelector('link[rel="manifest"]');
    assert.ok(link, 'should have manifest link');
    assert.equal(link.href, 'https://pratheek17.github.io/launchpad/manifest.json');
  });

  it('has apple-touch-icon', () => {
    const link = doc.querySelector('link[rel="apple-touch-icon"]');
    assert.ok(link, 'should have apple-touch-icon');
  });

  it('has header with title', () => {
    const h1 = doc.querySelector('.header h1');
    assert.ok(h1, 'should have header h1');
    assert.equal(h1.textContent, 'Launchpad');
  });

  it('has settings button', () => {
    const btn = doc.querySelector('.settings-btn');
    assert.ok(btn, 'should have settings button');
    assert.ok(btn.querySelector('svg'), 'settings button should have SVG icon');
  });

  it('has grid container', () => {
    const grid = doc.querySelector('#grid');
    assert.ok(grid, 'should have grid container');
  });

  it('has overlay/modal for settings', () => {
    const overlay = doc.querySelector('#overlay');
    assert.ok(overlay, 'should have overlay');
    const input = doc.querySelector('#ipInput');
    assert.ok(input, 'should have IP input');
    assert.equal(input.placeholder, '100.x.y.z');
  });
});

// ─── Project cards ────────────────────────────────────────────────────

describe('Project cards', () => {
  let dom, doc;

  before(() => {
    dom = createDOM();
    doc = dom.window.document;
    // Simulate having an IP set
    dom.window.localStorage.setItem('tailscale_ip', '100.64.0.1');
    dom.window.renderGrid();
  });

  it('renders 7 project cards', () => {
    const cards = doc.querySelectorAll('.card');
    assert.equal(cards.length, 7);
  });

  it('all cards are <a> tags (not divs) for iOS PWA compatibility', () => {
    const cards = doc.querySelectorAll('.card');
    for (const card of cards) {
      assert.equal(card.tagName, 'A', `card ${card.dataset.id} should be an <a> tag`);
    }
  });

  it('all cards have target="_blank" and rel="noopener"', () => {
    const cards = doc.querySelectorAll('.card');
    for (const card of cards) {
      assert.equal(card.target, '_blank', `card ${card.dataset.id} should have target="_blank"`);
      assert.equal(card.rel, 'noopener', `card ${card.dataset.id} should have rel="noopener"`);
    }
  });

  it('local cards use tailscale IP in href', () => {
    const localIds = ['home-brain', 'rt', 'jarvis', 'mf-dashboard'];
    for (const id of localIds) {
      const card = doc.querySelector(`.card[data-id="${id}"]`);
      assert.ok(card, `card ${id} should exist`);
      assert.ok(card.href.includes('100.64.0.1'), `card ${id} href should contain tailscale IP`);
    }
  });

  it('local cards have correct ports', () => {
    const expected = { 'home-brain': 3000, rt: 4200, jarvis: 5000, 'mf-dashboard': 8091 };
    for (const [id, port] of Object.entries(expected)) {
      const card = doc.querySelector(`.card[data-id="${id}"]`);
      assert.ok(card.href.includes(`:${port}`), `card ${id} href should include port ${port}, got ${card.href}`);
    }
  });

  it('public cards have GitHub Pages URLs', () => {
    const dram = doc.querySelector('.card[data-id="dram"]');
    assert.ok(dram.href.includes('pratheek17.github.io/dram'), 'Dram should link to GitHub Pages');
    const trip = doc.querySelector('.card[data-id="trip-guide"]');
    assert.ok(trip.href.includes('pratheek17.github.io/trip-guide'), 'Trip Guide should link to GitHub Pages');
  });

  it('each card has an icon, label, and description', () => {
    const cards = doc.querySelectorAll('.card');
    for (const card of cards) {
      assert.ok(card.querySelector('.card-icon svg'), `card ${card.dataset.id} should have SVG icon`);
      assert.ok(card.querySelector('.card-label'), `card ${card.dataset.id} should have label`);
      assert.ok(card.querySelector('.card-desc'), `card ${card.dataset.id} should have description`);
    }
  });

  it('each card has a status dot', () => {
    const cards = doc.querySelectorAll('.card');
    for (const card of cards) {
      const dot = card.querySelector('.card-status');
      assert.ok(dot, `card ${card.dataset.id} should have status dot`);
      assert.ok(dot.id.startsWith('status-'), `status dot should have proper id`);
    }
  });

  it('cards have distinct data-id attributes', () => {
    const cards = doc.querySelectorAll('.card');
    const ids = [...cards].map(c => c.dataset.id);
    const unique = new Set(ids);
    assert.equal(unique.size, ids.length, 'all card data-ids should be unique');
  });
});

// ─── Settings / IP management ─────────────────────────────────────────

describe('Settings and IP management', () => {
  let dom, doc, win;

  beforeEach(() => {
    dom = createDOM();
    doc = dom.window.document;
    win = dom.window;
  });

  it('shows setup overlay on first launch (no IP stored)', () => {
    const overlay = doc.querySelector('#overlay');
    assert.ok(!overlay.classList.contains('hidden'), 'overlay should be visible when no IP is set');
  });

  it('hides overlay when IP is already stored', () => {
    // Create a new DOM with IP pre-set
    const html = readFileSync(HTML_PATH, 'utf-8');
    const dom2 = new JSDOM(html, {
      url: 'https://pratheek17.github.io/launchpad/',
      runScripts: 'dangerously',
      resources: 'usable',
      pretendToBeVisual: true,
      beforeParse(window) {
        // Pre-set localStorage before script runs
        window.localStorage.setItem('tailscale_ip', '100.64.0.1');
      }
    });
    const overlay = dom2.window.document.querySelector('#overlay');
    assert.ok(overlay.classList.contains('hidden'), 'overlay should be hidden when IP is set');
  });

  it('saveIP stores to localStorage and hides overlay', () => {
    const input = doc.querySelector('#ipInput');
    input.value = '100.99.1.2';
    win.saveIP();
    assert.equal(win.localStorage.getItem('tailscale_ip'), '100.99.1.2');
    const overlay = doc.querySelector('#overlay');
    assert.ok(overlay.classList.contains('hidden'), 'overlay should hide after save');
  });

  it('saveIP does nothing with empty input', () => {
    const input = doc.querySelector('#ipInput');
    input.value = '   ';
    win.saveIP();
    assert.equal(win.localStorage.getItem('tailscale_ip'), null, 'should not save empty IP');
  });

  it('saveIP re-renders grid with updated hrefs', () => {
    const input = doc.querySelector('#ipInput');
    input.value = '100.88.77.66';
    win.saveIP();
    const jarvis = doc.querySelector('.card[data-id="jarvis"]');
    assert.ok(jarvis.href.includes('100.88.77.66:5000'), 'jarvis href should update after IP change');
  });

  it('showSettings pre-fills current IP', () => {
    win.localStorage.setItem('tailscale_ip', '100.1.2.3');
    win.showSettings();
    const input = doc.querySelector('#ipInput');
    assert.equal(input.value, '100.1.2.3');
  });

  it('showSettings shows Cancel button when IP already exists', () => {
    win.localStorage.setItem('tailscale_ip', '100.1.2.3');
    win.showSettings();
    const actions = doc.querySelector('#modalActions');
    assert.ok(actions.innerHTML.includes('Cancel'), 'should show Cancel button');
  });

  it('hideSettings adds hidden class to overlay', () => {
    win.showSettings();
    const overlay = doc.querySelector('#overlay');
    assert.ok(!overlay.classList.contains('hidden'));
    win.hideSettings();
    assert.ok(overlay.classList.contains('hidden'));
  });

  it('IP input has Enter key handler', () => {
    const input = doc.querySelector('#ipInput');
    assert.ok(input.getAttribute('onkeydown').includes('Enter'), 'should handle Enter key');
  });

  it('overlay dismisses on backdrop click', () => {
    const overlay = doc.querySelector('#overlay');
    assert.ok(overlay.getAttribute('onclick'), 'overlay should have onclick handler for backdrop dismiss');
  });
});

// ─── URL generation ───────────────────────────────────────────────────

describe('URL generation', () => {
  let dom, win;

  before(() => {
    dom = createDOM();
    win = dom.window;
  });

  it('getURL returns # when no IP is set for local projects', () => {
    win.localStorage.removeItem('tailscale_ip');
    const project = win.PROJECTS.find(p => p.id === 'jarvis');
    const url = win.getURL(project);
    assert.equal(url, '#');
  });

  it('getURL returns correct URL for local projects', () => {
    win.localStorage.setItem('tailscale_ip', '100.64.0.1');
    const project = win.PROJECTS.find(p => p.id === 'jarvis');
    const url = win.getURL(project);
    assert.equal(url, 'http://100.64.0.1:5000');
  });

  it('getURL returns hardcoded URL for public projects', () => {
    const dram = win.PROJECTS.find(p => p.id === 'dram');
    const url = win.getURL(dram);
    assert.equal(url, 'https://pratheek17.github.io/dram');
  });

  it('handleCardClick prevents default and shows settings when no IP', () => {
    win.localStorage.removeItem('tailscale_ip');
    win.renderGrid();
    let defaultPrevented = false;
    const fakeEvent = { preventDefault() { defaultPrevented = true; } };
    const result = win.handleCardClick(fakeEvent, 'jarvis');
    assert.equal(result, false, 'should return false to prevent navigation');
    assert.ok(defaultPrevented, 'should call preventDefault');
  });

  it('handleCardClick returns true when URL is valid', () => {
    win.localStorage.setItem('tailscale_ip', '100.64.0.1');
    const fakeEvent = { preventDefault() {} };
    const result = win.handleCardClick(fakeEvent, 'jarvis');
    assert.equal(result, true, 'should return true to allow navigation');
  });
});

// ─── Project data ─────────────────────────────────────────────────────

describe('Project data', () => {
  let projects;

  before(() => {
    const dom = createDOM();
    projects = dom.window.PROJECTS;
  });

  it('has exactly 7 projects', () => {
    assert.equal(projects.length, 7);
  });

  it('each project has required fields', () => {
    for (const p of projects) {
      assert.ok(p.id, `project should have id`);
      assert.ok(p.name, `project ${p.id} should have name`);
      assert.ok(p.desc, `project ${p.id} should have desc`);
      assert.ok(p.icon, `project ${p.id} should have icon`);
      assert.equal(typeof p.local, 'boolean', `project ${p.id} should have boolean local`);
    }
  });

  it('local projects have port numbers', () => {
    const locals = projects.filter(p => p.local);
    for (const p of locals) {
      assert.ok(typeof p.port === 'number' && p.port > 0, `${p.id} should have numeric port`);
    }
  });

  it('public projects have URLs', () => {
    const publics = projects.filter(p => !p.local);
    for (const p of publics) {
      assert.ok(p.url && p.url.startsWith('https://'), `${p.id} should have HTTPS URL`);
    }
  });

  it('all project IDs are valid CSS identifiers', () => {
    for (const p of projects) {
      assert.ok(/^[a-z][a-z0-9-]*$/.test(p.id), `${p.id} should be a valid CSS identifier`);
    }
  });

  it('no duplicate ports among local projects', () => {
    const locals = projects.filter(p => p.local);
    const ports = locals.map(p => p.port);
    const unique = new Set(ports);
    assert.equal(unique.size, ports.length, 'all ports should be unique');
  });

  it('all icon SVGs are valid', () => {
    for (const p of projects) {
      assert.ok(p.icon.startsWith('<svg'), `${p.id} icon should be an SVG`);
      assert.ok(p.icon.includes('</svg>'), `${p.id} icon should be a complete SVG`);
    }
  });
});

// ─── Service worker ───────────────────────────────────────────────────

describe('Service worker', () => {
  let swContent;

  before(() => {
    swContent = readFileSync(SW_PATH, 'utf-8');
  });

  it('defines a versioned cache name', () => {
    assert.ok(swContent.includes('CACHE_NAME'), 'should have CACHE_NAME constant');
    assert.match(swContent, /launchpad-v\d+/, 'cache name should be versioned');
  });

  it('handles install event with skipWaiting', () => {
    assert.ok(swContent.includes("addEventListener('install'"), 'should handle install');
    assert.ok(swContent.includes('skipWaiting'), 'should call skipWaiting');
  });

  it('handles activate event with cache cleanup', () => {
    assert.ok(swContent.includes("addEventListener('activate'"), 'should handle activate');
    assert.ok(swContent.includes('caches.delete'), 'should clean old caches');
    assert.ok(swContent.includes('clients.claim'), 'should call clients.claim');
  });

  it('handles fetch with cache-first for same-origin', () => {
    assert.ok(swContent.includes("addEventListener('fetch'"), 'should handle fetch');
    assert.ok(swContent.includes('self.location.origin'), 'should only cache same-origin');
    assert.ok(swContent.includes('caches.match'), 'should use cache-first strategy');
  });

  it('does not cache cross-origin requests (status pings)', () => {
    // The SW should have a same-origin check to avoid caching status pings
    assert.ok(swContent.includes('self.location.origin'), 'should filter by origin');
  });
});

// ─── CSS / Responsive ─────────────────────────────────────────────────

describe('CSS and responsive design', () => {
  let html;

  before(() => {
    html = readFileSync(HTML_PATH, 'utf-8');
  });

  it('has 2-column grid by default', () => {
    assert.ok(html.includes('grid-template-columns: 1fr 1fr'), 'should have 2-column grid');
  });

  it('has 3-column grid for wider screens', () => {
    assert.ok(html.includes('repeat(3, 1fr)'), 'should have 3-column breakpoint');
  });

  it('uses safe-area insets for notch handling', () => {
    assert.ok(html.includes('safe-area-inset-top'), 'should handle top notch');
    assert.ok(html.includes('safe-area-inset-bottom'), 'should handle bottom notch');
  });

  it('uses dvh for full-height', () => {
    assert.ok(html.includes('100dvh'), 'should use dynamic viewport height');
  });

  it('has card icon color styles for each project', () => {
    const expectedIds = ['home-brain', 'rt', 'jarvis', 'mf-dashboard', 'dram', 'trip-guide', 'jellykit'];
    for (const id of expectedIds) {
      assert.ok(html.includes(`data-id="${id}"]`), `should have color style for ${id}`);
    }
  });

  it('disables tap highlight for cards', () => {
    assert.ok(html.includes('-webkit-tap-highlight-color: transparent'), 'should disable tap highlight');
  });

  it('has press feedback (scale transform)', () => {
    assert.ok(html.includes('scale(0.97)'), 'should have press scale effect');
  });
});
