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
  return {setAttribute(k,v){this[k]=v},addEventListener(k,v){this[k]=v},replaceChildren(){},focus(){this.focused=true}};
}
async function run(mode) {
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
