import {BY_TEST,FOOD,RESULT,GUESS} from './data.js';
export const ROOM=/^[A-Z2-9]{6}$/;
export const teamValid=n=>(Number.isInteger(n)&&n>=1&&n<=30)||(typeof n==='string'&&/^[a-f0-9]{32}$/.test(n));
export function parseNames(value){
 if(typeof value!=='string'||value.length>100)return null;
 const names=value.normalize('NFC').trim().split(/[,،;]+/).map(n=>n.trim());
 const first=/^\p{L}[\p{L}\p{M}׳’'־-]{0,23}$/u;
 return names.length>=1&&names.length<=5&&names.every(n=>first.test(n))?names:null;
}
export const labelFor=(team,order=[])=>{
 const known=order.indexOf(team);
 const pos=known>=0?known+1:typeof team==='number'?team:0;
 return pos?'דיווח '+pos:'דיווח צוות';
};
export const foodsValid=f=>Array.isArray(f)&&f.length===2&&f[0]!==f[1]&&f.every(x=>Object.hasOwn(FOOD,x));
const validToken=x=>typeof x==='string'&&/^[a-f0-9]{24,64}$/.test(x);
export const ident=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
export const roomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('');
export const validResult=x=>typeof x==='string'&&Object.hasOwn(RESULT,x);
export function readObj(store,key,fallback){try{return JSON.parse(store.getItem(key))??fallback;}catch{return fallback;}}
export const sameFoods=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===2&&b.length===2&&a.every((x,i)=>x===b[i]);
export const newRoom=code=>({code,teams:{},records:{},revision:0,started:Date.now()});
export const publicState=s=>({code:s.code,teams:Object.keys(s.teams).map(k=>/^\d{1,2}$/.test(k)?Number(k):k),records:Object.values(s.records).map(({team,food,test,result,guess})=>({team,food,test,result,guess})),revision:s.revision});
export function register(s,p){
 if(!p||!teamValid(p.team)||!foodsValid(p.foods)||!validToken(p.token))return 'invalid';
 const names=typeof p.team==='number'?[]:parseNames(p.names);
 if(!names)return 'invalid';
 const prev=s.teams[p.team];
 if(!prev&&Object.keys(s.teams).length>=30)return 'full';
 if(prev&&prev.token!==p.token)return 'taken';
 if(prev&&!sameFoods(prev.foods,p.foods))return 'locked';
 if(!prev){s.teams[p.team]={token:p.token,foods:[...p.foods],names};s.revision++;}
 return null;
}
export function save(s,team,m){
 if(!teamValid(team)||!s.teams[team]||!m||!Object.hasOwn(BY_TEST,m.test)||!validToken(m.req)||!Array.isArray(m.results)||m.results.length!==2||!m.results.every(validResult))return 'invalid';
 const foods=s.teams[team].foods;
 const guesses=Array.isArray(m.guesses)&&m.guesses.length===2?m.guesses.map(x=>typeof x==='string'&&Object.hasOwn(GUESS,x)?x:null):[null,null];
 if(!guesses.every(Boolean))return 'invalid';
 const rows=foods.map((f,i)=>({team,food:f,test:m.test,result:m.results[i],guess:guesses[i]}));
 if(rows.every(r=>s.records[`${r.team}:${r.test}:${r.food}`]?.lastReq===m.req))return null;
 for(const r of rows)s.records[`${r.team}:${r.test}:${r.food}`]={...r,lastReq:m.req};
 s.revision++;
 return null;
}
export function byCell(records){
 const cells={};
 for(const r of records){
  if(!r||!Object.hasOwn(FOOD,r.food)||!Object.hasOwn(BY_TEST,r.test)||!teamValid(r.team)||!validResult(r.result))continue;
  (cells[`${r.food}:${r.test}`]??=[]).push(r);
 }

 return cells;
}
export function verdict(rows=[]){
 const kinds=new Set(rows.map(r=>r.result));
 if(!kinds.size)return 'empty';
 if(kinds.has('yes')&&kinds.has('no'))return 'mixed';
 if(kinds.has('yes'))return 'yes';
 if(kinds.has('no'))return 'no';
 return 'unclear';
}
