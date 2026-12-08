import test from 'node:test';
import assert from 'node:assert/strict';
import {FOODS,TESTS,CASES} from './data.js';
import {ROOM,teamValid,foodsValid,roomCode,newRoom,publicState,register,save,byCell,verdict} from './core.js';
const A='a'.repeat(32),B='b'.repeat(32),C='c'.repeat(32),D='d'.repeat(32);
function active(){
 const s=newRoom('ZX9M7C');
 assert.equal(register(s,{team:1,foods:['bread','apple'],token:A}),null);
 assert.equal(register(s,{team:2,foods:['bread','white'],token:B}),null);
 return s;
}
test('12 selectable foods, four complete guides, three fictional meal options',()=>{
 assert.equal(FOODS.length,12);
 assert.equal(TESTS.length,4);
 for(const t of TESTS){assert.ok(t.steps.length>=5);assert.equal(t.colors.length,3);assert.ok(t.tools.length>=4&&t.positive&&t.negative);}
 assert.ok(CASES.every(c=>c.tests.length===2));assert.ok(ROOM.test(roomCode()));assert.equal(foodsValid(['bread','bread']),false);
 assert.equal(foodsValid(['bread','toString']),false);assert.equal(teamValid(31),false);
});
test('shared food keeps both findings after persistence and refresh',()=>{
 const s=active();
 assert.equal(save(s,1,{test:'starch',results:['yes','no'],guesses:['yes','no'],req:A}),null);
 assert.equal(save(s,2,{test:'starch',results:['no','unclear'],guesses:['no','unclear'],req:B}),null);
 const p=publicState(JSON.parse(JSON.stringify(s)));
 assert.equal(p.records.length,4);
 const m=byCell(p.records);
 assert.deepEqual(m['bread:starch'].map(r=>[r.team,r.result]),[[1,'yes'],[2,'no']]);
 assert.equal(verdict(m['bread:starch']),'mixed');
 assert.equal(verdict(m['white:starch']),'unclear');assert.equal(verdict(m['milk:starch']),'empty');
 assert.equal(Object.hasOwn(p,'token'),false);assert.ok(!JSON.stringify(p.teams).includes(A));
});
test('a retry cannot duplicate a result and editing one team leaves the other',()=>{
 const s=active(), msg={test:'protein',results:['yes','no'],guesses:['yes','no'],req:A};
 assert.equal(save(s,1,msg),null); const revision=s.revision;
 assert.equal(save(s,1,msg),null); assert.equal(s.revision,revision);
 assert.equal(save(s,2,{...msg,req:B}),null);
 assert.equal(save(s,1,{...msg,req:C,results:['unclear','no']}),null);
 assert.deepEqual(byCell(publicState(s).records)['bread:protein'].map(x=>x.result),['unclear','yes']);
});
test('isolated rooms, duplicate team rejection, malformed records, and reassignment lock',()=>{
 const s=active(),fresh=newRoom('ABC789');
 assert.equal(publicState(fresh).records.length,0);
 assert.equal(register(s,{team:1,foods:['bread','apple'],token:B}),'taken');
 assert.equal(register(s,{team:1,foods:['banana','apple'],token:A}),'locked');
 assert.equal(register(s,{team:1,foods:['bread','apple'],token:A}),null);
 assert.equal(save(s,1,{test:'protein',results:['yes','no'],guesses:['','no'],req:D}),'invalid');
 assert.equal(save(s,1,{test:'__proto__',results:['yes','no'],guesses:['yes','no'],req:D}),'invalid');
});
