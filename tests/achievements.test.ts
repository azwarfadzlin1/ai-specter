import test from 'node:test';import assert from 'node:assert/strict';
import {emptyProgress,recordProgress,parseProgress,progressKey} from '../src/achievements.ts';
test('badges count only confirmed saved tokens once and remain separate by normalized runner name',()=>{
 const run={token:'a',coins:20,distance:510,score:6000,seconds:63,route:'office'};
 const first=recordProgress(emptyProgress(),run);assert.deepEqual(first.unlocked,['first','distance','minute','score']);assert.equal(first.progress.runs,1);
 const retry=recordProgress(first.progress,run);assert.equal(retry.progress.runs,1);assert.equal(retry.progress.coins,20);assert.deepEqual(retry.unlocked,[]);
 let progress=first.progress;for(const route of ['outdoor','suburban','racing'])progress=recordProgress(progress,{...run,token:route,route,coins:30}).progress;
 assert.equal(progress.maps.length,4);assert.equal(progress.coins,110);assert.equal(progress.runs,4);
 assert.equal(progressKey(' Azwar '),progressKey('azwar'));assert.notEqual(progressKey('Azwar'),progressKey('Izzah'));
});
test('invalid device progress does not break the game or unlock badges',()=>{
 assert.deepEqual(parseProgress('broken'),emptyProgress());const parsed=parseProgress('{"runs":-3,"coins":"999","maps":["office","office","bad"],"tokens":null}');assert.equal(parsed.runs,0);assert.equal(parsed.coins,0);assert.deepEqual(parsed.maps,['office']);
});
