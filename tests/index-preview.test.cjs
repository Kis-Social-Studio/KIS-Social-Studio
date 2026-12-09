const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const source = (start, end) => {
  const offset = script.indexOf(start);
  assert.notEqual(offset, -1);
  const limit = script.indexOf(end, offset);
  assert.notEqual(limit, -1);
  return script.slice(offset, limit);
};
function element() {
  return {
    children: {},
    setAttribute(key, value) { this[key] = value; },
    addEventListener(name, callback) { this[name] = callback; },
    querySelector(selector) { return this.children[selector] ??= element(); },
    replaceChildren() {},
    focus() { this.focused = true; }
  };
}
async function preview(mode) {
  const ids = ['social','pulse','moments','video','flash','vibes','discussions','york'];
  const elements = {};
  const buttons = ids.map(panel => Object.assign(element(), {dataset: {panel}}));
  const panels = ids.map(referencePanel => Object.assign(element(), {dataset: {referencePanel}}));
  const el = key => elements[key] ??= element();
  el('social-audience').options = [{}, {}];
  const requests = [];
  const noop = () => {};
  const account = {handle: 'recette', privacy: {mode: 'strict', requested: {}}};
  const context = vm.createContext({
    URLSearchParams, el, settings: {}, location: {search: mode ? '?apercu=ipad' : ''},
    document: {
      querySelector: selector => selector === '[data-reference-panel="social"]'
        ? panels[0] : buttons.find(button => button['aria-pressed'] === 'true'),
      querySelectorAll: selector => selector === '[data-panel]' ? buttons : panels
    },
    modules: Object.fromEntries(ids.map(id => [id, [id, id]])),
    showPersonalModule: noop, cancelYork: noop, act: noop, resetPersonalSession: noop,
    closeMedia: noop, renderSafety: noop, renderExternalLogin: noop, renderPrivacy: noop,
    readSettings: () => ({}), refreshSafety: noop,
    api: async path => {
      requests.push(path);
      return path === 'social' ? {posts: [], sharingAvailable: false} : account;
    }
  });
  vm.runInContext([
    "let currentModule, signedIn, authVersion = 0, pendingMessage, threadVersion = 0, confirmedPrivacy, messageCursor, pendingCall;",
    source('const ipadPreview', "el('settings').setAttribute('aria-controls'"),
    source('function showAccount(', 'async function refreshContacts('),
    source('async function refreshSocial(', "el('social-refresh').addEventListener"),
    source('function renderModuleAction(', "for (const id of ['module-action'")
  ].join('\n'), context);
  assert.match(html, /id="return-to-modules" hidden/);
  if (mode) {
    for (const [index, button] of buttons.entries()) {
      button.click();
      assert.equal(button['aria-pressed'], 'true');
      assert.deepEqual(panels.map(panel => panel.hidden), panels.map((_, i) => i !== index));
      assert.equal(el('heading').focused, true);
      assert.equal(el('return-to-modules').hidden, false);
      button.focused = false;
      el('return-to-modules').click();
      assert.equal(button.focused, true);
    }
  }
  buttons[0].click();
  assert.equal(el('social-feed').hidden, mode);
  assert.equal(el('module-action').hidden, mode);
  if (mode) {
    assert.equal(panels[0].querySelector('img').hidden, true);
    assert.equal(panels[0].querySelector('[href="#social-form"]').hidden, true);
    assert.deepEqual(requests, []);
  }
  await vm.runInContext("api('login').then(showAccount)", context);
  await vm.runInContext("api('me').then(showAccount)", context);
  assert.deepEqual(requests, mode ? ['login','me'] : ['login','social','me','social']);
}
test('l’aperçu iPad ouvre les huit modules, rend le focus et garde le fil inactif', async () => {
  await preview(true);
});

test('la connexion et la restauration de session actualisent le fil hors aperçu', async () => {
  await preview(false);
});
