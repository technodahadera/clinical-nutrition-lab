import {GUESS} from './data.js?v=observations1';

export const FAT_DRY_STEP=5;
export function migrateLabFlow(d,id){
 if(id==='fat'&&!d.fatReferencesVersion){
  if(!d.saved&&!d.pending&&d.flow==='perform'&&(d.step>=2||d.drying)){
   // Earlier sheets had no reference zones. Re-mark any unfinished sheet instead of skipping the comparison.
   d.step=1;d.drying=false;d.observationFlowVersion=1;
  }
  d.fatReferencesVersion=1;
 }
 if(id==='sugar'){
  if(d.sugarFlowVersion===2)return;
  if(d.flow==='legend'||d.flow==='perform'&&d.step>=4){d.flow='report';d.step=3;}
  else if(d.flow==='perform'){d.step=({0:0,1:2,2:3,3:3})[d.step]??0;}
  d.sugarFlowVersion=2;return;
 }
 if(d.observationFlowVersion===1)return;
 if(d.flow==='legend'){d.flow='report';}
 else if(d.flow==='perform'){
  if(id==='fat')d.step=d.drying||d.step>=5?FAT_DRY_STEP:({0:0,1:1,2:1,3:2,4:3})[d.step]??0;
  if(id==='protein')d.step=({0:0,1:2,2:3,3:3})[d.step]??0;
  if(id==='starch'&&d.step>=2){d.flow='report';d.step=2;}
  else if(id==='starch')d.step=d.step===1?2:0;
 }
 d.observationFlowVersion=1;
}
export function workState(d,t) {
 const step=Math.max(0,Math.min(t.steps.length-2,Number.isInteger(d.step)?d.step:0));
 const guessing=d.guesses?.length===2&&d.guesses.every(x=>typeof x==="string"&&Object.hasOwn(GUESS,x));
 if(!guessing)return {phase:d.flow==='guess'?'guess':'intro',step:0};
 if(d.flow==='legend')return {phase:'report',step};
 if(['intro','guess','prep','perform','report'].includes(d.flow))return {phase:d.flow,step};
 if(d.saved||d.pending||d.stage===2)return {phase:'report',step};
 if(d.drying)return {phase:'perform',step:FAT_DRY_STEP};
 if(d.stage===1)return {phase:step?'perform':'prep',step};
 return {phase:'guess',step:0};
}
export function afterWorkStep(test,step){
 if(test.id==='fat'&&step===FAT_DRY_STEP-1)return 'pause';
 return step>=test.steps.length-2?'report':'perform';
}
