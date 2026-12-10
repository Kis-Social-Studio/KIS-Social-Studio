import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudio,isProviderAllowed,canAccessApp} from '../shared/master360.mjs';
test('13 apps and two assistants',()=>{assert.equal(getStudio('lotus').apps.length,5);assert.equal(getStudio('kis').apps.length,8);assert.equal(getStudio('lotus').assistant,'LOTUS Lily');assert.equal(getStudio('kis').assistant,'KIS Buddy');});
test('Apple and Google only',()=>{assert.ok(isProviderAllowed('apple'));assert.ok(isProviderAllowed('google'));assert.equal(isProviderAllowed('email'),false);});
test('studio isolation',()=>{const s={subject:'test',studio:'lotus'};assert.ok(canAccessApp(s,'lotus','ia'));assert.equal(canAccessApp(s,'kis','social'),false);assert.equal(canAccessApp(null,'lotus','ia'),false);assert.equal(canAccessApp(s,'__proto__','ia'),false);});
