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
 for(const t of TESTS){assert.ok(t.steps.length>=5);assert.equal(t.colors.length,3);assert.ok(t.tools.length>=4&&(t.id==='sugar'||t.positive&&t.negative));}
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

test('named teams use independent IDs and do not expose first names in the shared snapshot', async () => {
 const {parseNames,labelFor,ident}=await import('./core.js');
 assert.deepEqual(parseNames(' יוסי, חיים ויונתן '),['יוסי, חיים ויונתן']);
 assert.deepEqual(parseNames('  נועה    אורי וליה '),['נועה אורי וליה']);
 assert.equal(parseNames(''),null);
 assert.equal(parseNames('<img>'),null);
 const room=newRoom('MN478F');
 const a=ident(),b=ident();
 for(const team of [a,b]){
  assert.equal(register(room,{team,foods:['bread','apple'],names:'נועה, אורי',token:ident()}),null);
 }
 const view=publicState(room);
 assert.deepEqual(view.teams,[a,b]);
 assert.equal(labelFor(b,view.teams),'דיווח 2');
 assert.deepEqual(room.teams[b].names,['נועה, אורי']);
 assert.doesNotMatch(JSON.stringify(view),/נועה|אורי|token|names/);
});

test('only paired teacher and enrolled device can decrypt named payloads',async()=>{
 const {box,unbox,createPair,shared,readPrivate,publicValid,joinSecret,validInvite}=await import('./secure.js');
 const [owner,student,outsider]=await Promise.all([createPair(),createPair(),createPair()]);
 assert(publicValid(owner.pub));
 assert(validInvite({code:'MN478F',secret:joinSecret(),pub:owner.pub}));
 const [out,inbound,wrong]=await Promise.all([
  shared(await readPrivate(student.privateJwk),owner.pub),
  shared(await readPrivate(owner.privateJwk),student.pub),
  shared(await readPrivate(outsider.privateJwk),student.pub)
 ]);
 const cipher=await box(out,{names:'נועה, אורי'},'session|student');
 assert.doesNotMatch(cipher,/נועה|אורי/);
 assert.deepEqual(await unbox(inbound,cipher,'session|student'),{names:'נועה, אורי'});
 await assert.rejects(unbox(wrong,cipher,'session|student'));
 await assert.rejects(unbox(inbound,cipher,'session|host'));
});

test('each lab explanation, instruction and comparison references a shipped illustration',async()=>{
 const {access}=await import('node:fs/promises');
 const {OVERVIEW_ART,STEPS_ART,COMPARE_STEP,stageVisual}=await import('./visual-guide.js');
 for(const t of TESTS){
  assert.equal(OVERVIEW_ART[t.id].length,2);
  await access(new URL('assets/lab-visuals/'+t.id+'-0.webp',import.meta.url));
  for(let step=0;step<t.steps.length;step++)await access(new URL(stageVisual(t.id,step),import.meta.url));
  if(t.id!=='fat')assert.equal(STEPS_ART[t.id].length,t.steps.length);
  if(t.id==='sugar')await access(new URL('assets/lab-visuals/benedict-tray.svg',import.meta.url));
  else assert(COMPARE_STEP[t.id]>=0&&COMPARE_STEP[t.id]<t.steps.length-1);
 }
});

test('step flow preserves saved and drying records, with no advance past a pending hypothesis',async()=>{
 const {INSTRUCTION,COLOR_HINT,workState,afterWorkStep}=await import('./student-flow.js');
 for(const t of TESTS){assert.equal(INSTRUCTION[t.id].length,t.steps.length);assert.equal(COLOR_HINT[t.id].length,t.colors.length);assert.equal(afterWorkStep(t,t.steps.length-2),t.id==='sugar'?'report':'legend');}
 const [fat,protein]=TESTS;const guesses=['yes','no'];
 assert.deepEqual(workState({flow:'perform',step:3,guesses:['yes','']},fat),{phase:'intro',step:0});
 assert.deepEqual(workState({flow:'perform',step:3,guesses},protein),{phase:'perform',step:3});
 assert.deepEqual(workState({stage:2,step:0,guesses,saved:true},protein),{phase:'report',step:0});
 assert.deepEqual(workState({stage:1,step:6,guesses,drying:true},fat),{phase:'perform',step:6});
 assert.equal(afterWorkStep(fat,5),'pause');assert.equal(afterWorkStep(protein,1),'perform');
});

test('Benedict maps observed colors, not the food or amount; previous comparison advances to the color form', async()=>{
 const {BENEDICT_COLORS,benedictResult}=await import('./benedict.js');
 const {workState,migrateSugarFlow}=await import('./student-flow.js');
 assert.deepEqual(BENEDICT_COLORS.map(({id})=>benedictResult(id)),['no','yes','yes','yes','yes','unclear']);
 for(const value of ['','toString','__proto__',undefined])assert.equal(benedictResult(value),'');
 assert.deepEqual(workState({flow:'legend',step:4,guesses:['yes','no']},TESTS.find(t=>t.id==='sugar')),{phase:'report',step:3});
 for(const [oldStep,phase,newStep] of [[0,'perform',0],[1,'perform',2],[2,'perform',3],[3,'perform',3],[4,'report',3]]){
  const d={flow:'perform',step:oldStep,guesses:['yes','no']}; migrateSugarFlow(d);migrateSugarFlow(d);
  assert.deepEqual(workState(d,TESTS.find(t=>t.id==='sugar')),{phase,step:newStep});
 }
});
