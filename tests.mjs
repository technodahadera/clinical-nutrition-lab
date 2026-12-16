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
 for(const t of TESTS){assert.ok(t.steps.length>=4);assert.ok(t.tools.length>=6);assert.doesNotMatch(t.steps.join(' '),/ביקורת|ביקורות/);}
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

test('each practical step has an illustration and each test has an equipment tray',async()=>{
 const {access}=await import('node:fs/promises');
 const {OVERVIEW_ART,STEPS_ART,stageVisual}=await import('./visual-guide.js');
 for(const t of TESTS){
  assert.equal(OVERVIEW_ART[t.id].length,2);
  await access(new URL('assets/lab-visuals/'+t.id+'-0.webp',import.meta.url));
  assert.equal(STEPS_ART[t.id].length,t.steps.length-1);
  for(let step=0;step<t.steps.length-1;step++)await access(new URL(stageVisual(t.id,step),import.meta.url));
  await access(new URL('assets/lab-visuals/'+(t.id==='sugar'?'benedict':t.id)+'-tray.svg',import.meta.url));
 }
});

test('flow keeps a completed report and substitutes the new screen for legacy comparisons',async()=>{
 const {workState,afterWorkStep,migrateLabFlow,FAT_DRY_STEP}=await import('./student-flow.js');
 const [fat,protein]=TESTS;const guesses=['yes','no'];
 for(const t of TESTS){
  assert.equal(afterWorkStep(t,t.steps.length-2),'report');
  assert.deepEqual(workState({flow:'legend',step:3,guesses},t),{phase:'report',step:Math.min(3,t.steps.length-2)});
 }
 assert.deepEqual(workState({flow:'perform',step:3,guesses:['yes','']},fat),{phase:'intro',step:0});
 assert.deepEqual(workState({stage:2,step:0,guesses,saved:true},protein),{phase:'report',step:0});
 assert.equal(afterWorkStep(fat,FAT_DRY_STEP-1),'pause');
 for(const [id,oldStep,drying,phase,newStep] of [['fat',6,true,'perform',1],['protein',1,false,'perform',2],['starch',2,false,'report',2],['sugar',4,false,'report',3]]){
  const d={flow:'perform',step:oldStep,guesses,drying};migrateLabFlow(d,id);migrateLabFlow(d,id);
  assert.deepEqual(workState(d,TESTS.find(t=>t.id===id)),{phase,step:newStep});
 }
});

test('form converts only chosen appearances to the unchanged classroom result codes',async()=>{
 const {OBSERVATIONS,observedResult}=await import('./lab-observation.js');
 for(const [test,values] of Object.entries({fat:['yes','no','unclear'],protein:['yes','no','unclear'],starch:['yes','no','unclear'],sugar:['no','yes','yes','yes','yes','unclear']})){
  assert.deepEqual(OBSERVATIONS[test].choices.map(c=>observedResult(test,c.id)),values);
  for(const invalid of ['','toString','__proto__',undefined])assert.equal(observedResult(test,invalid),'');
 }
 assert.equal(observedResult('bogus','blue'),'');
});

test('hypothesis feedback is never scored and does not call unclear observations a mismatch',async()=>{
 const {hypothesisStatus}=await import('./lab-observation.js');
 for(const hypothesis of ['yes','no','unclear']){
  assert.equal(hypothesisStatus(hypothesis,'unclear'),'inconclusive');
  assert.equal(hypothesisStatus(hypothesis,''),'');
 }
 assert.equal(hypothesisStatus('yes','yes'),'matched');
 assert.equal(hypothesisStatus('no','no'),'matched');
 assert.equal(hypothesisStatus('yes','no'),'different');
 assert.equal(hypothesisStatus('no','yes'),'different');
 assert.equal(hypothesisStatus('unclear','yes'),'noPrediction');
 assert.equal(hypothesisStatus('unclear','no'),'noPrediction');
});

test('fat references, built-in reagent tips, and Biuret quantities match the student flow',async()=>{
 const {FAT_DRY_STEP,migrateLabFlow,afterWorkStep}=await import('./student-flow.js');
 const [fat,protein,starch,sugar]=TESTS;
 for(const t of TESTS)assert.match(t.question,/האם להשערתכם המזונות שקיבלתם מכילים/);
 assert.match(fat.steps[1],/מזון א׳, מזון ב׳, שמן ומים/);
 assert.match(fat.steps[2],/טיפת שמן.*טיפת מים/);
 assert.equal(afterWorkStep(fat,FAT_DRY_STEP-1),'pause');
 assert.equal(afterWorkStep(fat,FAT_DRY_STEP),'report');
 const d={flow:'perform',step:FAT_DRY_STEP,drying:true,fatReferencesVersion:1,observationFlowVersion:1};
 migrateLabFlow(d,'fat');
 assert.equal(d.step,FAT_DRY_STEP);
 assert.equal(d.drying,true);
 assert.match(protein.steps[2],/לכל מבחנה 20 טיפות ביורט A ו־20 טיפות ביורט B/);
 assert.doesNotMatch(protein.steps[2],/מדריך/);
 for(const t of [protein,starch,sugar])assert(t.tools.some(x=>/טפטפ.+מובנ/.test(x)));
});
