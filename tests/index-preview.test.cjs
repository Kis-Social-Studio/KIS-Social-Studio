const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const html = readFileSync(__dirname+'/../index.html','utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
new vm.Script(script);
function source(a,b) {
  const start=script.indexOf(a), end=script.indexOf(b,start);
  assert.ok(start>=0 && end>start,a);
  return script.slice(start,end);
}
function element() {
  return {dataset:{},setAttribute(k,v){this[k]=v},addEventListener(k,v){this[k]=v},replaceChildren(){},focus(){this.focused=true}};
}
async function run(mode, checkAccountReset = false) {
  const ids=['social','moments','pulse','video','flash','vibes','discussions','york'];
  const buttons=ids.map(panel=>Object.assign(element(),{dataset:{panel}}));
  const elements={};
  const el=id=>elements[id]??=element();
  const requests=[];
  el('social-audience').options=[{},{}];
  const account={handle:'recette',privacy:{mode:'private',requested:{}}};
  const noop=()=>{};
  const context=vm.createContext({URLSearchParams,location:{search:mode?'?apercu=ipad':''},el,settings:{},document:{querySelectorAll:()=>buttons},modules:Object.fromEntries(ids.map(id=>[id,[id,'Fil social et publications.']])),showPersonalModule:noop,cancelYork:noop,act:noop,resetPersonalSession:noop,closeMedia:noop,renderSafety:noop,renderPrivacy:noop,readSettings:()=>({}),api:async path=>{requests.push(path);return path==='social'?{posts:[],sharingAvailable:false}:account}});
  vm.runInContext([
    'let currentModule=null,signedIn=false,authVersion=0,pendingMessage,threadVersion=0,confirmedPrivacy,messageCursor,pendingCall;',
    source('const ipadPreview =','\n'),
    source('const moduleButtons =',"el('settings').setAttribute('aria-controls'"),
    source('function showAccount(', 'async function refreshContacts('),
    source('async function refreshSocial(', "el('social-refresh').addEventListener"),
    source('function renderModuleAction(', "el('module-action').addEventListener")
  ].join('\n'),context);
  assert.ok(html.includes('id="return-to-modules" hidden'));
  if(mode) {
    for(const button of buttons) {
      button.click();
      assert.equal(button['aria-pressed'],'true');
      assert.equal(el('return-to-modules').hidden,false);
      button.focused=false;
      el('return-to-modules').click();
      assert.equal(button.focused,true);
      assert.equal(button['aria-pressed'],'false');
    }
  }
  buttons[0].click();
  assert.equal(el('social-feed').hidden,mode);
  assert.equal(el('module-action').hidden,mode);
  await vm.runInContext("api('login').then(showAccount)",context);
  await vm.runInContext("api('me').then(showAccount)",context);
  assert.deepEqual(requests,mode?['login','me']:['login','social','me','social']);
  assert.match(script,/event\.preventDefault\(\);\s*if \(ipadPreview\) return;/);
  if (checkAccountReset) {
    el('call-status').textContent = 'Appel audio entrant de ancien-compte.';
    el('social-status').textContent = 'Ancienne publication';
    el('older-messages').dataset.before = 'ancien-curseur';
    const hidden = ['accept-call', 'decline-call', 'older-messages'];
    const disabled = ['call-audio', 'call-video', 'read-thread', 'block-peer', 'message-text', 'send-message'];
    for (const id of hidden) el(id).hidden = false;
    for (const id of disabled) el(id).disabled = false;
    vm.runInContext('showAccount(null);', context);
    assert.equal(el('call-status').textContent, '');
    assert.equal(el('older-messages').dataset.before, '');
    for (const id of hidden) assert.equal(el(id).hidden, true, id);
    for (const id of disabled) assert.equal(el(id).disabled, true, id);
    await vm.runInContext("api('login').then(showAccount)", context);
    assert.equal(el('social-status').textContent, '');
    assert.equal(el('call-status').textContent, '');
    for (const id of hidden) assert.equal(el(id).hidden, true, id);
    for (const id of disabled) assert.equal(el(id).disabled, true, id);
  }
}
test('8 modules, retour, focus, zéro requête fil après connexion et session restaurée',()=>run(true));
test('hors aperçu, fil conservé',()=>run(false));

test('ordre de navigation cohérent avec le cercle des pictogrammes', () => {
  const nav = html.match(/<nav aria-label="Modules">([\s\S]*?)<\/nav>/)[1];
  const order = [...nav.matchAll(/<button[^>]+data-panel="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(order, ['social', 'pulse', 'moments', 'discussions', 'flash', 'vibes', 'video', 'york']);
});

test('un refus 401 tardif ne déconnecte pas le nouveau compte', async () => {
  let respond;
  let signOuts = 0;
  const context = vm.createContext({
    AbortSignal,
    fetch: () => new Promise(resolve => { respond = resolve; }),
    showAccount: account => { assert.equal(account, null); signOuts++; }
  });
  vm.runInContext('let signedIn = true, authVersion = 1;\n' +
    source('async function api(', 'function showAccount('), context);
  const unauthorized = () => ({
    headers: { get: () => 'application/json' },
    ok: false, status: 401,
    json: async () => ({ error: 'Session absente' })
  });
  const stale = vm.runInContext("api('me')", context);
  vm.runInContext('authVersion++', context);
  respond(unauthorized());
  await assert.rejects(stale, { status: 401 });
  assert.equal(signOuts, 0);

  const current = vm.runInContext("api('me')", context);
  respond(unauthorized());
  await assert.rejects(current, { status: 401 });
  assert.equal(signOuts, 1);
});

test('la galerie porte le nom Kis Life sans modifier ses identifiants internes', () => {
  assert.match(script, /moments: \['Galerie Kis Life'/);
  assert.doesNotMatch(script, /Galerie Moments/);
});

test('les commandes et informations du compte précédent sont effacées avant une nouvelle session', () => run(true, true));

test('les consentements reçus en retard ne modifient pas une nouvelle session', async () => {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  let respond, reject, pending;
  const rendered = [];
  let refreshes = 0;
  const accountStatus = {textContent: ''};
  const context = vm.createContext({el, accountStatus,
    act: (control, operation) => { pending = operation(); },
    api: () => new Promise((resolve, fail) => { respond = resolve; reject = fail; }),
    renderSafety: safety => rendered.push(safety),
    refreshContacts: async () => { refreshes++; }
  });
  vm.runInContext('let authVersion = 1;\n' + source("el('consent-form').addEventListener", 'function cancelYork()'), context);
  const submit = () => el('consent-form').submit({preventDefault(){}, currentTarget:el('consent-form')});
  submit();
  vm.runInContext('authVersion++', context);
  respond({age:'adult', communications:true, music:true});
  await pending;
  assert.deepEqual(rendered, []);
  assert.equal(refreshes, 0);
  assert.equal(accountStatus.textContent, '');

  submit();
  vm.runInContext('authVersion++', context);
  reject(Error('Réponse du compte précédent'));
  await pending;
  assert.equal(accountStatus.textContent, '');

  submit();
  const current = {age:'minor', communications:false, music:false};
  respond(current);
  await pending;
  assert.deepEqual(rendered, [current]);
  assert.equal(refreshes, 1);
  assert.equal(accountStatus.textContent, 'Consentements enregistrés.');
  submit();
  reject(Error('Échec de la session actuelle'));
  await assert.rejects(pending, /Échec de la session actuelle/);
});
