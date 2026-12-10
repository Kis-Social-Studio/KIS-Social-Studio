import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFeedback,reviewOptions} from '../shared/feedback360.mjs';
test('all ratings accepted equally',()=>{for(let rating=1;rating<=5;rating++)assert.equal(validateFeedback({studio:'lotus',app:'ia',rating}).rating,rating)});
test('reject invalid app and rating',()=>{assert.throws(()=>validateFeedback({studio:'kis',app:'ia',rating:5}));assert.throws(()=>validateFeedback({studio:'kis',app:'social',rating:6}));});
test('store options independent of rating',()=>{assert.deepEqual(reviewOptions('ios'),['internal','app-store']);assert.deepEqual(reviewOptions('android'),['internal','google-play']);});
