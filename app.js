import {RelayPeer} from './relay.js?v=roles1';
import {createPair,digestHex,joinSecret,validInvite} from './secure.js?v=roles1';
import {ACCESS_HASH} from './access.js?v=roles1';
import {FOODS,FOOD,TESTS,BY_TEST,RESULT,GUESS,CASES} from './data.js';
import {ROOM,teamValid,parseNames,labelFor,foodsValid,ident,roomCode,readObj,newRoom,publicState,register,save,byCell,verdict} from './core.js?v=roles1';
const main=document.querySelector('#main'),bar=document.querySelector('#session'), toast=document.querySelector('#toast');
const key='technoda-nutrition-lab-v1/', fragment=new URLSearchParams(location.hash.slice(1));
const teacherPage=document.body.dataset.role==='teacher', slot=teacherPage?'active-coach-v4':'active-student-v4';
const incoming=fragment.get('join')?.split('.')||[];
const inviteCandidate={code:incoming[0],secret:incoming[1],pub:incoming[2]};
const studentInvite=!teacherPage&&validInvite(inviteCandidate)?inviteCandidate:null;
let teacherOpen=false, showRoster=false, opening=false;
const $=(id)=>document.getElementById(id);
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(label,act,kind='secondary',extra='')=>`<button class="btn ${kind}" type="button" data-action="${act}" ${extra}>${label}</button>`;
const chip=(s,k='')=>`<span class="chip ${k}">${s}</span>`;
const tag=(s,k='')=>`<span class="chip pulse ${k}">${s}</span>`;
const formErr='<p class="error" id="formError" role="alert"></p>';
const list=(a)=>`<ul class="list">${a.map(t=>`<li>${t}</li>`).join('')}</ul>`;
const option=(id,t,sel)=>`<option value="${id}" ${String(id)===String(sel)?'selected':''}>${t}</option>`;
const foodOptions=(selected)=>option('','בחרו מזון',selected)+FOODS.map(([id,n])=>option(id,n,selected)).join('');
const choiceOptions=(map,sel)=>option('','בחרו אפשרות',sel)+Object.entries(map).map(([id,name])=>option(id,name,sel)).join('');
const load=(x,d)=>readObj(localStorage,key+x,d);
const active=(x)=>{try{if(x)sessionStorage.setItem(key+slot,JSON.stringify(x));else sessionStorage.removeItem(key+slot);}catch{}};
const persist=(x,d)=>{try{localStorage.setItem(key+x,JSON.stringify(d));return true;}catch{return false;}};
const coachMsg={idle:'ממתינים לפתיחת סבב',starting:'מתחברים…',online:'מחובר',offline:'נותק · מתחברים מחדש',busy:'אין חיבור כרגע',taken:'לא ניתן להירשם לסבב'};
const status=(kind='')=>tag(coachMsg[net]||coachMsg.idle,net==='online'?'good':kind||'warn');
const roomLnk=()=>{const x=new URL('students.html',location.href);x.hash='join='+[room,host.access.secret,host.access.pub].join('.');return x.href;};
const displayNames=(t)=>screen==='host'&&showRoster&&!project&&host?.teams[t]?.names?.length?host.teams[t].names.join(', '):labelFor(t,snap.teams);
let screen=teacherPage?'locked':studentInvite?'join':'home', tab='research', mode=studentInvite?'live':'', room='', net='idle', host=null, draft=null, snap={records:[],teams:[],revision:-1}, peer=null, conn=null, peers=new Map(), initTimer=0, retryTimer=0, noticeTimer=0, gen=0, currentTest='', stage=0, step=0, project=false, joinOptions={};
let draftKey='';
function notify(msg){clearTimeout(noticeTimer);toast.textContent=msg;toast.hidden=false;noticeTimer=setTimeout(()=>toast.hidden=true,5200);}
function error(msg){if($('formError'))$('formError').textContent=msg;else notify(msg);}
function focusTop(){main.focus({preventScroll:true});window.scrollTo(0,0);}
function menu(to){if(teacherPage&&!teacherOpen&&to!=='locked')return;screen=to;render();focusTop();}
const getRecord=(tid)=>draft?.tests?.[tid]||{guesses:['',''],results:['',''],saved:false,pending:null,step:0,stage:0};
const touchRecord=()=>draft.tests[currentTest]??=(getRecord(currentTest));
const storeDraft=()=>persist(draftKey,draft);
const contacts=()=>[...peers.keys()].filter(c=>c.open&&peers.get(c)?.team).length;
function safeSend(c,m){try{if(c?.open)c.send(m);}catch{}}
function closeNet(){++gen;clearTimeout(initTimer);clearTimeout(retryTimer);try{conn?.close();peer?.destroy();}catch{}conn=null;peer=null;peers.clear();}
function header(){
 if(screen==='host'||screen==='student'){bar.innerHTML=`<div class="sessionline">${tag(mode==='demo'?'תרגול':mode==='local'?'עבודה מקומית':room,'info')} ${mode==='live'||screen==='host'?status():''}</div>`;}
 else bar.innerHTML='';
}
function syncUI(){
 header();
 if($('nettext'))$('nettext').innerHTML=status();
 if($('onlineCount'))$('onlineCount').textContent=contacts();
 if($('recordCount'))$('recordCount').textContent=snap.records.length;
 if($('teamCount'))$('teamCount').textContent=snap.teams.length;
 if($('rosterRows'))$('rosterRows').innerHTML=rosterList();
 if($('waiting'))$('waiting').textContent=net==='online'?'':'הנתונים המוצגים הם העדכון האחרון. אין חיבור חי כרגע.';
 if($('queue'))$('queue').textContent=Object.values(draft?.tests||{}).some(x=>x.pending)?'יש ממצאים שמורים במכשיר שטרם נקלטו בכיתה.':'';
 refreshTable();
 if(screen==='student'&&tab==='meal')refreshEvidence();
 if($('progressCards'))$('progressCards').innerHTML=cards();
}
function maybeReconnect(current){
 if(current!==gen||mode!=='live'&&screen!=='host')return;
 clearTimeout(retryTimer);retryTimer=setTimeout(()=>{
 if(current!==gen)return;
 if(screen==='host')startHost(true);
 else if(screen==='student')startStudent(true);
 },3200);
}
const broadcast=()=>{
 snap=publicState(host);
 for(const [c,who] of peers)if(who?.team)safeSend(c,{type:'snapshot',state:snap});
 syncUI();
};
function saveHost(){
 if(!persist('host:'+room,host)){notify('האחסון בדפדפן לא זמין. הורידו גיבוי CSV לפני סגירת המסך.');}
 persist('lastHost',room);
 const recent=load('recentHosts',[]); if(!recent.includes(room))persist('recentHosts',[room,...recent].slice(0,12));
}
function startHost(reconnect=false){
 closeNet();const current=gen;
 net='starting';syncUI();
 if(typeof window.mqtt?.connect!=='function'){net='busy';syncUI();notify('רכיב התקשורת לא נטען. רעננו את העמוד.');return;}
 try{peer=new RelayPeer(host.access);}catch{net='busy';syncUI();return;}
 initTimer=setTimeout(()=>{if(current===gen&&net==='starting'){net='busy';syncUI();}},12500);
 peer.on('open',()=>{if(current!==gen)return;clearTimeout(initTimer);net='online';syncUI();});
 peer.on('disconnected',()=>{if(current!==gen)return;net='offline';syncUI();maybeReconnect(current);});
 peer.on('error',e=>{if(current!==gen)return;clearTimeout(initTimer);
   if(e.type==='unavailable-id'){net='busy';syncUI();notify('הסבב כבר פתוח בחלון אחר. עברו לחלון שבו פתחתם אותו.');}
   else{net='offline';syncUI();maybeReconnect(current);}
 });
 peer.on('connection',c=>{
  if(current!==gen)return;
  if(peers.size>=42){c.on('open',()=>c.close());return;}
  peers.set(c,null);
  const cut=setTimeout(()=>{if(!peers.get(c)&&c.open)c.close();},18000);
  c.on('data',m=>{
    if(current!==gen||!m||typeof m!=='object')return;
    if(m.type==='hello'&&!peers.get(c)){
      const bad=register(host,m);
      if(bad){safeSend(c,{type:'denied',reason:bad});setTimeout(()=>c.close(),240);return;}
      clearTimeout(cut);peers.set(c,{team:m.team});saveHost();broadcast();
    } else if(m.type==='save'&&peers.get(c)){
      const bad=save(host,peers.get(c).team,m);
      if(bad){safeSend(c,{type:'declined',req:m.req,test:m.test});return;}
      saveHost();safeSend(c,{type:'ack',req:m.req,test:m.test});broadcast();
    }
  });
  const drop=()=>{clearTimeout(cut);peers.delete(c);if(current===gen)syncUI();};
  c.on('close',drop);c.on('error',drop);
 });
}
function flush(){
 if(net!=='online'||!conn?.open)return;
 for(const v of Object.values(draft.tests))if(v.pending)safeSend(conn,v.pending);
}
function startStudent(reconnect=false){
 closeNet();const current=gen;if(mode!=='live')return;
 if(typeof window.mqtt?.connect!=='function'){net='busy';syncUI();return;}
 net=reconnect?'offline':'starting';syncUI();
 try{peer=new RelayPeer();}catch{net='busy';syncUI();return;}
 const offline=()=>{if(current!==gen||net==='taken')return;net='offline';syncUI();maybeReconnect(current);};
 initTimer=setTimeout(offline,9300);
 peer.on('open',()=>{
  if(current!==gen)return;
  conn=peer.connect(studentInvite);
  conn.on('open',()=>safeSend(conn,{type:'hello',team:draft.team,names:draft.names.join(', '),foods:draft.foods,token:draft.token}));
  conn.on('data',m=>{
   if(current!==gen||!m)return;
   if(m.type==='denied'){clearTimeout(initTimer);net='taken';render();notify(m.reason==='full'?'הסבב מלא. פנו למדריך.':'פרטי ההצטרפות לא התקבלו. פנו למדריך או סרקו שוב את הקוד.');return;}
   if(m.type==='snapshot'&&m.state?.code===room&&Array.isArray(m.state.records)&&m.state.records.length<=240&&Array.isArray(m.state.teams)&&m.state.teams.length<=30&&Number.isSafeInteger(m.state.revision)&&m.state.revision>=0){
    clearTimeout(initTimer);const was=net;net='online';snap=m.state;draft.cache=snap;storeDraft();if(was!=='online'){flush();if(tab==='test')render();}syncUI();
   }
   if(m.type==='ack'){
     const v=draft.tests[m.test];if(v?.pending?.req!==m.req)return;v.saved=true;v.pending=null;storeDraft();notify('שתי התוצאות נקלטו במאגר הכיתתי.');
     if(tab==='test'&&currentTest===m.test){const out=$('saveState');if(out){out.textContent='נקלט במאגר הכיתתי ✓';out.className='chip good';}}syncUI();
   }
   if(m.type==='declined')notify('המאגר לא קיבל את הרשומה. בדקו ששתי התוצאות וההשערות סומנו.');
  });
  conn.on('close',offline);conn.on('error',offline);
 });
 peer.on('error',offline);peer.on('disconnected',offline);
}
function demoData(){
 const s=newRoom('DEMO');
 const ds=[[1,['bread','apple'],{starch:['yes','no'],sugar:['no','yes'],fat:['unclear','no'],protein:['no','no']}],[2,['bread','white'],{starch:['no','no'],sugar:['unclear','no'],fat:['no','no'],protein:['unclear','yes']}],[3,['margarine','potato'],{fat:['yes','no'],starch:['no','yes'],protein:['no','no'],sugar:['no','unclear']}]];
 for(const [team,foods,tests] of ds){register(s,{team,foods,token:ident()});for(const [test,results] of Object.entries(tests))save(s,team,{test,results,guesses:['unclear','unclear'],req:ident()});}
 return publicState(s);
}
async function startRoom(code){
 if(!teacherPage||!teacherOpen||opening)return;
 opening=true;
 try{
  const current=load('host:'+code,null)||newRoom(code);
  if(!current.access){const pair=await createPair();current.access={...pair,secret:joinSecret()};}
  mode='live';room=code;host=current;screen='host';tab='board';project=false;showRoster=false;saveHost();active({role:'host',code});snap=publicState(host);render();focusTop();startHost();
 }catch{notify('לא ניתן לפתוח את הסבב המאובטח. נסו לרענן את העמוד.');}
 finally{opening=false;}
}
function begin(names,foods,code,kind,team=ident()){
 if(teacherPage||kind==='live'&&studentInvite?.code!==code)return;
 closeNet();mode=kind;room=code;draftKey='team:'+kind+':'+code+':'+team;
 draft=load(draftKey,null)||{team,names,foods,token:ident(),tests:{},meal:{caseId:CASES[0].id,foods:['',''],reason:'',saved:false},cache:null};
 if(!storeDraft())notify('האחסון המקומי לא זמין. אל תסגרו את הטאב לפני סיום העבודה.');
 snap=(kind==='demo'?(draft.cache||demoData()):draft.cache)||{records:[],teams:[],revision:-1};net=kind==='live'?'starting':'idle';
 tab='research';screen='student';active({role:'team',team,code,kind});render();focusTop();if(kind==='live')startStudent();
}
function locked(){
 return `<section class="panel lab-top"><p class="eyebrow">כניסת מדריך</p><h1>מסך המדריך נעול</h1><p>כדי לפתוח ולנהל סבב, יש לפתוח את הקישור הפרטי של המדריך.</p></section>`;
}
function welcome(){
 return `<section class="hero"><div class="hero-copy"><p class="eyebrow">מערכת חקר כיתתית · 30 דקות</p><h1>מה מסתתר<br>במזון שלנו?</h1><p>במעבדה לתזונה קלינית תבדקו שני מזונות, תאספו את הממצאים של הכיתה ותשתמשו בהם כדי לבחור ארוחות למטופלים בדיוניים.</p><div class="tags"><span class="chip info">2 דגימות לצוות</span><span class="chip info">4 בדיקות</span></div></div><img src="assets/visual-0.webp" alt="מגש מזונות עם חלב, ביצה, לחם, תפוחי אדמה ופירות"></section>
 <section class="panel lab-top"><p class="eyebrow">כניסת תלמידים</p><h2>מצטרפים לסבב כיתתי</h2><p>סרקו את ה־QR שמופיע בכיתה, או פתחו את הקישור שקיבלתם מהמדריך.</p>${studentInvite?btn('להצטרפות לסבב','join','primary'):''}</section>
 <div class="panel callout row between"><div><strong>רוצים להכיר את הפלטפורמה לפני השיעור?</strong><br><small>התרגול משתמש בממצאים לדוגמה ולא משנה אף סבב כיתתי.</small></div>${btn('פתיחת תרגול','demo','ghost')}</div>`;
}
function join(){
 return `<section class="hero compact"><div class="hero-copy"><p class="eyebrow">כניסת צוות · משימת החקר</p><h1>קחו את שני המזונות שקיבלתם</h1><p>בכל בדיקה העלו השערה לכל מזון, בדקו בכלים נפרדים והשוו לביקורות לפני שתשמרו. התחילו בכתם השומן כדי שהנייר יתייבש בזמן שתמשיכו.</p></div><img src="assets/visual-0.webp" alt="מגש המזונות של המעבדה"></section>
 <section class="panel"><h2>${mode==='demo'?'פתיחת תרגול':'הרשמה ובחירת דגימות'}</h2><form id="joinForm" class="stack">
 <label for="names">השמות הפרטיים של חברי הצוות</label><input id="names" aria-describedby="names-help" maxlength="100" autocomplete="off" spellcheck="false" placeholder="למשל: נועה, אורי" value="${esc(joinOptions.names||'')}" required><small id="names-help">עד חמישה שמות פרטיים, מופרדים בפסיקים. בלי שמות משפחה. השמות לא מוצגים בטבלת התלמידים או במצב הקרנה.</small>
 <div class="fieldrow"><label>מזון א׳<select id="foodA" required>${foodOptions(joinOptions.a||'')}</select></label><label>מזון ב׳<select id="foodB" required>${foodOptions(joinOptions.b||'')}</select></label></div>
 ${formErr}<div class="row"><button type="submit" class="btn">להתחלת החקר</button>${btn('חזרה','home')}</div></form>
 <div class="notice warn"><strong>בטיחות לפני הכול:</strong> לא טועמים מהדגימות. עובדים בכלים נפרדים ומסומנים, לפי כללי המעבדה ובפיקוח המדריך. החימום נעשה בפיקוח ישיר של המדריך בלבד.</div></section>`;
}
function coach(){
 const last=load('lastHost','');const archive=load('recentHosts',[]).filter(x=>ROOM.test(x)&&x!==last);
 return `<section class="panel lab-top"><p class="eyebrow">למדריכים · מסך הקרנה</p><h1>פתיחת סבב כיתתי</h1><p>פתחו את המאגר במחשב הכיתה, והשאירו את הלשונית פתוחה בזמן העבודה. לתלמידים מספיק לסרוק את ה־QR, להזין שמות פרטיים ולבחור שני מזונות.</p><div class="actions">${btn('פתיחת סבב חדש','newRoom','primary')}${ROOM.test(last)?btn(`חזרה לסבב ${esc(last)}`,'resume'):''}</div><div class="notice">השמות הפרטיים נשמרים בדפדפן המדריך ומוסתרים במצב הקרנה. אפשר להוריד גיבוי CSV.</div>${archive.length?`<details><summary>סבבים שמורים נוספים</summary><div class="actions">${archive.map(x=>btn(`סבב ${x}`,'resumeCode:'+x)).join('')}</div></details>`:''}</section>`;
}
function tabs(){return `<nav class="subnav" aria-label="ניווט במעבדה">${[['research','בדיקות'],['board','מאגר כיתתי'],['meal','משימת ארוחות']].map(([a,n])=>`<button type="button" data-action="nav:${a}" class="${tab===a||tab==='test'&&a==='research'?'active':''}" aria-current="${tab===a?'page':'false'}">${n}</button>`).join('')}${btn('יציאה','leave')}</nav>`;}
function readyBadge(t){const d=getRecord(t.id); if(d.pending)return chip('ממתין לסנכרון','warn');if(d.saved)return chip('הושלם ✓','good');if(t.id==='fat'&&d.drying)return chip('ממתין לייבוש','warn');if(d.guesses.some(Boolean))return chip('בתהליך','info');return chip('טרם התחיל');}
function cards(){return TESTS.map(t=>`<button type="button" class="testcard" style="--accent:${t.color}" data-action="test:${t.id}"><span class="ic" aria-hidden="true">${t.symbol}</span><strong>${t.name}</strong><small>${t.method}</small><span>${readyBadge(t)}</span></button>`).join('');}
function research(){
 const done=TESTS.filter(t=>getRecord(t.id).saved).length;
 return `<section class="panel lab-top"><div class="row between"><div><p class="eyebrow">${esc(draft.names.join(', '))} · מעבדת חקר המזון</p><h2>ארבע בדיקות לשתי דגימות</h2></div>${chip(`${done} מתוך 4 הושלמו`,'info')}</div><p>מזון א׳: <b>${FOOD[draft.foods[0]]}</b> · מזון ב׳: <b>${FOOD[draft.foods[1]]}</b></p><div class="progress" role="progressbar" aria-label="בדיקות שהושלמו" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="4"><span style="width:${done*25}%"></span></div><p id="queue" class="muted"></p>${mode==='live'&&net==='taken'?btn('חזרה לטופס ההרשמה','switchTeam','danger'):''}</section>
 <section class="card-grid four" id="progressCards" aria-label="בדיקות המעבדה">${cards()}</section><div class="notice">זכרו: ״לא זוהה״ פירושו שלא זיהינו את הרכיב בתנאי הבדיקה. הוא אינו הוכחה שהרכיב לא נמצא במזון.</div>
 <section class="panel"><h3>רכיבי המזון בגוף</h3><p>בכל בדיקה תמצאו המחשה קצרה. <a href="https://drive.google.com/file/d/1okTlqBX9hW5XoWAPjHAxDAxKGhZxB_ij/view?usp=drive_link" target="_blank" rel="noopener">לסרטון המבוא בדרייב</a> (נדרשת הרשאה לקובץ).</p></section>`;
}
function model(t){
 const [a,b,c]=t.model;
 const pict=t.id==='fat'?'<path d="M91 20c22 28 34 42 34 60a34 34 0 1 1-68 0c0-18 12-32 34-60Z" fill="#df9d3e"/><circle cx="81" cy="67" r="6" fill="#ffe3a1"/>':t.id==='protein'?'<path d="M61 80q7-65 42-28t39 35q-17 37-64 14" fill="none" stroke="#8060b6" stroke-width="15" stroke-linecap="round"/><circle cx="59" cy="85" r="11" fill="#d38bb6"/>':'<path d="m54 76 32-22 36 21 33-18" fill="none" stroke="#4e7b94" stroke-width="8"/><g fill="#39a78c"><circle cx="54" cy="76" r="14"/><circle cx="86" cy="54" r="14"/><circle cx="122" cy="75" r="14"/><circle cx="155" cy="57" r="14"/></g>';
 return `<figure class="visual" style="margin:0"><svg viewBox="0 0 420 165" role="img" aria-label="${[a,b,c].join(', ')}"><rect width="420" height="165" fill="#eef0fa"/><rect x="30" y="22" width="142" height="117" rx="22" fill="#fbfbff"/>${pict}<path d="M186 78h38m-13-11 13 11-13 11" fill="none" stroke="#34756d" stroke-width="3" stroke-linecap="round"/><rect x="242" y="34" width="145" height="40" rx="16" fill="#cfe9e0"/><rect x="242" y="84" width="145" height="40" rx="16" fill="#d8ede7"/><g text-anchor="middle" direction="rtl" font-family="Rubik,Arial" font-size="15" fill="#17453e"><text x="102" y="154">${a}</text><text x="316" y="59">${b}</text><text x="316" y="109">${c}</text></g></svg><figcaption style="padding:7px 11px" class="tiny muted">המחשה מושגית, לא תמונת תוצאה מהבדיקה.</figcaption></figure>`;
}
function examImage(t,i){
 if(t.id==='fat')return `<figure class="visual" style="margin:0"><img src="assets/visual-${i+1}.webp" alt="המחשת שלב ${i+1}: ${esc(t.steps[i])}"><figcaption style="padding:7px 11px" class="tiny muted">${i===7?'מסך להזנת תוצאות לדוגמה. הזינו רק תוצאות שקיבלתם.':'המחשה לשלב '+(i+1)}</figcaption></figure>`;
 const colors=t.colors, dishes=t.id==='starch', action=i===0?'סימון דגימות':i===1?'הוספת תמיסה לפי הפרוטוקול':t.id==='sugar'&&i<=3?'עמדת חימום אצל המדריך':i===t.steps.length-1?'תיעוד נפרד לשתי הדגימות':'השוואה לביקורות';
 const instances=[['א׳',124,colors[1][0]],['ב׳',296,colors[0][0]]];
 return `<figure class="visual" style="margin:0"><svg viewBox="0 0 420 185" role="img" aria-label="${action}: דגימה א ודגימה ב בכלים נפרדים"><rect width="420" height="185" fill="#eef0fa"/><text x="210" y="29" text-anchor="middle" direction="rtl" font-family="Rubik,Arial" font-size="17" fill="#17453e">${action}</text>${instances.map(([n,x,h])=>dishes?`<ellipse cx="${x}" cy="95" rx="52" ry="35" fill="#fff" stroke="#7dad9f" stroke-width="3"/><ellipse cx="${x}" cy="98" rx="36" ry="20" fill="${i>=2?h:'#dac299'}"/><text x="${x}" y="151" text-anchor="middle" direction="rtl" font-family="Rubik" fill="#203d38">מזון ${n}</text>`:`<path d="M${x-18} 48v64a18 18 0 0 0 36 0V48" fill="#fff" stroke="#78a99d" stroke-width="3"/><path d="M${x-14} 82v28a14 14 0 0 0 28 0V82Z" fill="${i>=t.steps.length-3?h:'#cddccf'}"/><path d="M${x-24} 48h48" stroke="#497d73" stroke-width="4"/><text x="${x}" y="156" text-anchor="middle" direction="rtl" font-family="Rubik" fill="#203d38">מזון ${n}</text>`).join('')}</svg><figcaption style="padding:7px 11px" class="tiny muted">המחשה בלבד. הצבעים אינם תחזית לתוצאות שלכם.</figcaption></figure>`;
}
function sectionNo(n,t){return `<h3 class="section-title"><span class="stepno">${n}</span>${t}</h3>`;}
function gear(t){return `<section class="panel">${sectionNo(3,'מה צריך על המגש?')}${list(t.tools)}<div class="notice">ביקורת חיובית: <b>${t.positive}</b> · ביקורת שלילית: <b>${t.negative}</b></div><div class="notice warn">${t.safety}</div></section>`;}
function testBody(){
 const t=BY_TEST[currentTest], d=getRecord(t.id), show=d.pending?chip('ממתין לסנכרון','warn'):readyBadge(t);
 const upper=`<section class="panel lab-top" style="--accent:${t.color}"><div class="row between"><div><p class="eyebrow">${t.time} · ${esc(draft.names.join(', '))}</p><h2>${t.name} <small>· ${t.method}</small></h2></div>${show}</div><p>${t.question}</p><div class="subnav" style="margin:0">${['רקע והשערה','ציוד וביצוע','פענוח ודיווח'].map((n,i)=>`<button type="button" data-action="stage:${i}" class="${stage===i?'active':''}">${n}</button>`).join('')}</div></section>`;
 if(stage===0)return upper+`<div class="overview"><section class="panel">${sectionNo(1,'מה תפקיד הרכיב בגוף?')}<p>${t.bio}</p>${model(t)}</section><section class="panel">${sectionNo(2,'מה יקרה לדעתכם?')}<form id="guessForm" class="stack">${draft.foods.map((f,i)=>`<label>${FOOD[f]}<select id="guess${i}" required>${choiceOptions(GUESS,d.guesses[i])}</select></label>`).join('')}${formErr}<button class="btn" type="submit">שמירת השערות והמשך לציוד</button></form></section></div>`;
 if(stage===1)return upper+gear(t)+`<section class="panel">${sectionNo(4,'מבצעים את הבדיקה')}<div class="overview"><div><div class="notice"><strong>שלב ${step+1} מתוך ${t.steps.length}</strong><br>${t.steps[step]}</div>${examImage(t,step)}<div class="actions">${step?btn('הקודם','prevStep'):''}${step<t.steps.length-1?btn('לשלב הבא','nextStep','primary'):btn('לפענוח ודיווח','stage:2','primary')}</div>${t.id==='fat'&&step>=4? `<div class="actions">${btn('הנייר בייבוש, נחזור אליו','dry','ghost')}</div>`:''}</div><ol class="readthrough" aria-label="כל שלבי הבדיקה">${t.steps.map((s,i)=>`<li class="${step===i?'current':''}"><button class="stepno" type="button" style="border:0;cursor:pointer" data-action="goStep:${i}" aria-label="שלב ${i+1}">${i+1}</button><span>${s}</span></li>`).join('')}</ol></div></section>`;
 const judging=`<section class="panel">${sectionNo(5,'איך מפענחים?')}${t.colors.map(([h,k,v])=>`<div class="legend-line"><span class="swatch" style="background:${h}" aria-hidden="true"></span><span><b>${k}:</b> ${v}</span></div>`).join('')}<div class="notice">ביקורת חיובית: ${t.positive}. ביקורת שלילית: ${t.negative}. אם הביקורות אינן תקינות או שהצבע אינו חד־משמעי, בחרו ״תוצאה לא ברורה״.</div></section>`;
 return upper+judging+`<section class="panel">${sectionNo(6,'מתעדים שתי תוצאות')}${t.id==='fat'?'<p class="notice warn">לפני הזנת התוצאה ודאו שנייר הבדיקה התייבש. אם הוא עדיין לח, חזרו לבדיקה בהמשך.</p>':''}
 <form id="resultForm" class="stack"><div class="fieldrow">${draft.foods.map((f,i)=>`<label>${FOOD[f]}<small>השערה: ${GUESS[d.guesses[i]]||'טרם סומנה'}</small><select id="res${i}" required>${choiceOptions(RESULT,d.results[i])}</select></label>`).join('')}</div>${formErr}
 <div class="actions"><button class="btn" type="submit">${mode==='live'?'שמירת הממצאים במאגר הכיתתי':'שמירת הממצאים'}</button>${btn('חזרה לבדיקות','nav:research')}<span id="saveState" class="chip ${d.saved?'good':d.pending?'warn':''}">${d.saved?'נשמר ✓':d.pending?'ממתין לחיבור':'טרם נשמר'}</span></div></form>
 <p id="queue" class="muted" style="margin-top:10px"></p></section>`;
}
function matrixCell(rows,food,test){
 if(!rows?.length)return '<span class="blank">טרם הוזן</span>';
 const totals=Object.fromEntries(Object.keys(RESULT).map(k=>[k,rows.filter(r=>r.result===k).length]));
 return `<details data-cell="${food}:${test}"><summary>${verdict(rows)==='mixed'?chip('תוצאות שונות','warn')+'<br>':''}${Object.entries(totals).filter(([,n])=>n).map(([k,n])=>chip(`${RESULT[k]} · ${n}`,k==='yes'?'good':k==='no'?'bad':'warn')).join(' ')}</summary><div>${rows.map(r=>`<div>${esc(displayNames(r.team))}: <b>${RESULT[r.result]}</b></div>`).join('')}</div></details>`;
}
function table(){
 const cells=byCell(snap.records);
 return `<table class="matrix"><caption class="print-only">תוצאות בדיקות המזון לפי צוות</caption><thead><tr><th scope="col">מזון</th>${TESTS.map(t=>`<th scope="col">${t.name}</th>`).join('')}</tr></thead><tbody>${FOODS.map(([f,n])=>`<tr><th scope="row">${n}</th>${TESTS.map(t=>`<td>${matrixCell(cells[f+':'+t.id],f,t.id)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function refreshTable(){const m=$('matrixBody');if(!m)return;
 const prev=m.dataset.r; if(prev===String(snap.revision))return;
 const open=new Set([...m.querySelectorAll('[data-cell][open]')].map(x=>x.dataset.cell));
 m.innerHTML=table();m.dataset.r=snap.revision;
 m.querySelectorAll('[data-cell]').forEach(x=>x.open=open.has(x.dataset.cell));
}
function boardBlock(){return `<section class="panel"><div class="row between"><div><h2>מאגר הממצאים הכיתתי</h2><p>פתחו תא בטבלה כדי לראות איזו תוצאה דיווח כל צוות. תוצאות שונות נשארות זו לצד זו.</p></div><div class="tags">${chip('<span id="recordCount">'+snap.records.length+'</span> ממצאים','info')}</div></div>${mode==='demo'?'<p class="notice">תרגול בלבד: המאגר כולל נתונים מדומים כדי שתוכלו לבדוק איך משתמשים בו.</p>':mode==='local'?'<p class="notice warn">עבודה מקומית: הטבלה מציגה רק נתונים מהמכשיר הזה.</p>':'<p id="waiting" class="muted"></p>'}<div class="table-scroll" id="matrixBody" data-r="${snap.revision}" tabindex="0" aria-label="טבלת ממצאים, גלילה לרוחב">${table()}</div></section>`;}
function rosterList(){return snap.teams.length?list(snap.teams.map(t=>esc(labelFor(t,snap.teams)+' · '+(host.teams[t]?.names?.join(', ')||'ללא שמות')))):'<p>עדיין לא נרשמו צוותים.</p>';}
function hostBody(){
 return `${project?`<div class="row between title-row"><strong>סבב ${room}</strong>${btn('יציאה ממצב הקרנה','projection')}</div>`: `<section class="panel live-head lab-top"><div><p class="eyebrow">מסך מדריך · סבב פעיל</p><h2>הצטרפות למעבדה</h2><p>לכניסת תלמידים, סרקו את ה־QR או שתפו את הקישור. סבב: <b class="mono" dir="ltr">${room}</b></p><div class="row"><span id="nettext">${status()}</span>${chip('<span id="onlineCount">'+contacts()+'</span> מכשירים מחוברים','info')}${chip('<span id="teamCount">'+snap.teams.length+'</span> צוותים רשומים')}</div><div class="actions">${btn('העתקת קישור','copy','primary')}${btn('מצב הקרנה','projection')}${btn(showRoster?'הסתרת שמות':'הצגת שמות','roster')}${btn('ייצוא CSV','csv')}${btn('סבב חדש','reset','ghost')}${btn('חיבור מחדש','retry')}${btn('יציאה','leave')}</div><small>השאירו את הלשונית פתוחה. פתיחת סבב חדש אינה מוחקת את הקודם.</small></div><div class="qr" id="qr" aria-label="קוד QR להצטרפות לסבב"></div></section>`}${!project&&showRoster?`<section class="panel"><h2>שמות חברי הצוותים</h2><p>למדריך בלבד. הסתירו את השמות לפני שיתוף המסך.</p><div id="rosterRows">${rosterList()}</div></section>`:''}${boardBlock()}`;
}
function meal(){
 const d=draft.meal,c=CASES.find(x=>x.id===d.caseId)||CASES[0];
 return `<section class="panel lab-top"><p class="eyebrow">משימת סיום · יישום הממצאים</p><h2>מתאימים ארוחת הדגמה למטופל</h2><p>בחרו מקרה בדיוני, התאימו שני מזונות לפי ממצאי הכיתה והסבירו על איזה צוות או בדיקה הסתמכתם. זו משימת לימוד, לא המלצה רפואית.</p>
 <form id="mealForm" class="stack"><label>מקרה לדוגמה<select id="caseId">${CASES.map(x=>option(x.id,x.name,c.id)).join('')}</select></label><p class="notice">${c.brief}</p>
 <div class="fieldrow">${c.tests.map((t,i)=>`<label>מקור ל${BY_TEST[t].name}<select id="meal${i}" required>${foodOptions(d.foods[i])}</select></label>`).join('')}</div>
 <div id="evidence" class="stack"></div><label>הסבר קצר<textarea id="reason" maxlength="480" required placeholder="בחרנו ב… כי צוות … דיווח ש… אם היו תוצאות שונות, ציינו זאת.">${esc(d.reason)}</textarea></label>${formErr}
 <div class="actions"><button class="btn" type="submit">שמירת בחירת הארוחה</button><span id="mealSaved" class="chip ${d.saved?'good':''}">${d.saved?'הבחירה נשמרה במכשיר ✓':'טרם נשמר'}</span></div></form></section>
 <details class="panel" open><summary><strong>מאגר פתוח להשוואה בזמן המשימה</strong></summary><div style="padding-top:10px">${boardBlock()}</div></details>`;
}
function refreshEvidence(){
 const o=$('evidence');if(!o)return;const d=draft.meal,c=CASES.find(x=>x.id===d.caseId)||CASES[0];const cells=byCell(snap.records);
 o.innerHTML=c.tests.map((t,i)=>{
  const f=d.foods[i];if(!Object.hasOwn(FOOD,f))return '';
  const rows=cells[f+':'+t]||[];const v=verdict(rows);
  const msg={mixed:'יש תוצאות סותרות. ציינו זאת והסבירו למה בחרתם.',yes:'לפחות צוות אחד זיהה את הרכיב.',no:'בדיווחים הקיימים הרכיב לא זוהה. בדקו מזון אחר.',unclear:'התוצאות הקיימות אינן חד־משמעיות.',empty:'טרם התקבל ממצא עבור מזון ובדיקה אלה.'}[v];
  return `<div class="notice ${v==='yes'?'':'warn'}"><b>${FOOD[f]} · ${BY_TEST[t].name}:</b> ${msg} ${rows.length?rows.map(r=>chip(`${esc(displayNames(r.team))}: ${RESULT[r.result]}`)).join(' '):''}</div>`;
 }).join('');
}
function render(){
 header();main.innerHTML=screen==='locked'?locked():screen==='home'?welcome():screen==='join'?join():screen==='coach'?coach():screen==='host'?hostBody():tabs()+(tab==='test'?testBody():tab==='board'?boardBlock():tab==='meal'?meal():research());
 if(screen==='host'&&$('qr')&&typeof window.qrcode==='function'){
  const code=window.qrcode(0,'M');code.addData(roomLnk());code.make();$('qr').innerHTML=code.createSvgTag({cellSize:5,margin:12,scalable:true});
 }
 syncUI();
}
function openTest(id){
 if(!Object.hasOwn(BY_TEST,id))return;
 currentTest=id; const d=touchRecord();stage=d.stage||0;step=d.step||0;tab='test';render();focusTop();
}
function goStage(which){
 const d=touchRecord();if(which>0&&!d.guesses.every(Boolean)){notify('סמנו תחילה השערה נפרדת לכל מזון.');which=0;}
 stage=which;d.stage=stage;storeDraft();render();focusTop();
}
function nextStep(i){step=Math.max(0,Math.min(BY_TEST[currentTest].steps.length-1,i));touchRecord().step=step;storeDraft();render();focusTop();}
function csv(){
 const rows=host?Object.values(host.records):snap.records;
 const data=['שמות פרטיים,מזון,בדיקה,תוצאה,השערה',...rows.map(r=>[host?.teams[r.team]?.names?.join(', ')||labelFor(r.team,snap.teams),FOOD[r.food],BY_TEST[r.test].name,RESULT[r.result],GUESS[r.guess]||''].map(s=>'"'+String(s).replaceAll('"','""')+'"').join(','))];
 const blob=new Blob(['\ufeff'+data.join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`nutrition-lab-${room}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),400);
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const [a,v]=b.dataset.action.split(':');
 if(teacherPage&&!teacherOpen||['newRoom','resume','resumeCode','reset','projection','roster','csv','copy'].includes(a)&&!teacherPage)return;
 if(a==='home'||a==='leave'){
  if(a==='leave'&&screen==='host'&&!confirm('סגירת מסך המדריך תנתק את הטאבלטים. הנתונים יישארו בדפדפן ותוכלו לחזור לסבב. לצאת?'))return;
  closeNet();active(null);mode='';net='idle';joinOptions={};menu(teacherPage?'coach':'home');
 }else if(a==='join'&&studentInvite&&!teacherPage){mode='live';menu('join');}
 else if(a==='demo'&&!teacherPage){mode='demo';joinOptions={names:'נועה, אורי',a:'bread',b:'apple'};menu('join');}
 else if(a==='newRoom')startRoom(roomCode());
 else if(a==='resume'){const c=load('lastHost','');if(ROOM.test(c))startRoom(c);}
 else if(a==='resumeCode'&&ROOM.test(v))startRoom(v);
 else if(a==='reset'){if(confirm('לפתוח סבב חדש עם קוד חדש? הסבב הנוכחי יישמר במכשיר ואפשר לייצא את תוצאותיו לפני המעבר.'))startRoom(roomCode());}
 else if(a==='retry'){if(screen==='host')startHost();else startStudent();}
 else if(a==='projection'){project=!project;showRoster=false;render();focusTop();}
 else if(a==='roster'&&screen==='host'&&!project){showRoster=!showRoster;render();focusTop();}
 else if(a==='copy'){
  const url=roomLnk();try{await navigator.clipboard.writeText(url);notify('קישור ההצטרפות הועתק.');}catch{prompt('העתיקו את הקישור:',url);}
 }else if(a==='csv')csv();
 else if(a==='nav'){tab=v;render();focusTop();}
 else if(a==='test')openTest(v);
 else if(a==='stage')goStage(Number(v));
 else if(a==='prevStep')nextStep(step-1);
 else if(a==='nextStep')nextStep(step+1);
 else if(a==='goStep')nextStep(Number(v));
 else if(a==='dry'){
  const d=touchRecord();d.drying=true;d.stage=1;d.step=6;storeDraft();tab='research';render();focusTop();notify('הושאר לייבוש. חזרו לפענוח כתם השומן בסיום הבדיקות האחרות.');
 }else if(a==='switchTeam'){closeNet();active(null);joinOptions={names:draft.names.join(', '),a:draft.foods[0],b:draft.foods[1]};menu('join');}
});
document.addEventListener('input',e=>{
 const x=e.target;
 if(!draft||screen!=='student')return;
 if(x.id==='reason'){draft.meal.reason=x.value;draft.meal.saved=false;storeDraft();if($('mealSaved')){$('mealSaved').textContent='טרם נשמר';$('mealSaved').className='chip';}}
});
document.addEventListener('change',e=>{
 const x=e.target;if(!draft||screen!=='student')return;
 if(x.id==='caseId'){draft.meal={caseId:x.value,foods:['',''],reason:'',saved:false};storeDraft();render();}
 if(/^meal[01]$/.test(x.id)){draft.meal.foods[Number(x.id.at(-1))]=x.value;draft.meal.saved=false;storeDraft();refreshEvidence();$('mealSaved').textContent='טרם נשמר';$('mealSaved').className='chip';}
 if(/^res[01]$/.test(x.id)){const d=touchRecord();d.results[Number(x.id.at(-1))]=x.value;d.saved=false;storeDraft();$('saveState').textContent='שינויים טרם נשמרו';$('saveState').className='chip warn';}
 if(/^guess[01]$/.test(x.id)){const d=touchRecord();d.guesses[Number(x.id.at(-1))]=x.value;storeDraft();}
});
document.addEventListener('submit',e=>{
 const form=e.target;if(!['joinForm','guessForm','resultForm','mealForm'].includes(form.id))return;
 e.preventDefault();
 if(form.id==='joinForm'){
  const names=parseNames($('names').value),foods=[$('foodA').value,$('foodB').value],code=mode==='demo'?'DEMO':studentInvite?.code;
  if(!names){error('כתבו עד חמישה שמות פרטיים, והפרידו ביניהם בפסיקים.');return;}
  if(!foodsValid(foods)){error('בחרו שני מזונות שונים מהרשימה.');return;}
  if(!code){error('כדי להצטרף לסבב סרקו את הקוד שעל מסך הכיתה.');return;}
  begin(names,foods,code,mode==='demo'?'demo':'live');
 }else if(form.id==='guessForm'){
  const d=touchRecord();d.guesses=[$('guess0').value,$('guess1').value];storeDraft();goStage(1);
 }else if(form.id==='resultForm'){
  const d=touchRecord();d.results=[$('res0').value,$('res1').value];
  if(!d.guesses.every(x=>Object.hasOwn(GUESS,x))){error('לפני השמירה מלאו גם את שתי ההשערות.');return;}
  if(!d.results.every(x=>Object.hasOwn(RESULT,x))){error('סמנו תוצאה לכל אחד משני המזונות.');return;}
  d.drying=false;
  if(mode==='live'){
    if(net==='taken'){error('ההרשמה לא הושלמה. חזרו לטופס ההרשמה או פנו למדריך.');return;}
    d.pending={type:'save',test:currentTest,results:[...d.results],guesses:[...d.guesses],req:ident()};
    d.saved=false;
    if(!storeDraft())notify('השמירה המקומית אינה זמינה. השאירו את המסך פתוח עד לקליטת התוצאה.');
    $('saveState').textContent=net==='online'?'שולח למאגר…':'נשמר במכשיר, ממתין לחיבור';$('saveState').className='chip warn';flush();syncUI();
  } else {
    d.saved=true;d.pending=null;storeDraft();
    const own=draft.foods.map((f,i)=>({team:draft.team,food:f,test:currentTest,result:d.results[i],guess:d.guesses[i]}));
    snap={...snap,teams:snap.teams.includes(draft.team)?snap.teams:[...snap.teams,draft.team],records:snap.records.filter(r=>r.team!==draft.team||r.test!==currentTest).concat(own),revision:snap.revision+1};draft.cache=snap;storeDraft();
    render();notify('הממצאים נשמרו בתרגול.');
  }
 }else {
  const d=draft.meal;
  if(!foodsValid(d.foods)){error('בחרו שני מזונות שונים.');return;}
  if(d.reason.trim().length<10){error('כתבו נימוק קצר שמסתמך על הממצאים או מציין מה עדיין חסר.');return;}
  d.saved=true;storeDraft();$('mealSaved').textContent='הבחירה נשמרה במכשיר ✓';$('mealSaved').className='chip good';error('');notify('בחירת הארוחה נשמרה במכשיר הזה.');
 }
});
window.addEventListener('online',()=>{if(screen==='host'&&net!=='online')startHost(true);if(screen==='student'&&mode==='live'&&net!=='online')startStudent(true);});
window.addEventListener('pageshow',()=>{if(screen==='student')flush();});
setInterval(flush,8000);
async function boot(){
 const previous=readObj(sessionStorage,key+slot,null);
 if(teacherPage){
  const supplied=fragment.get('access');
  if(supplied!==null)history.replaceState(null,'',location.pathname+location.search);
  const saved=readObj(sessionStorage,key+'coach-pass-v4','');
  const pass=supplied||saved;
  teacherOpen=/^[a-f0-9]{48}$/.test(pass)&&await digestHex(pass)===ACCESS_HASH;
  if(!teacherOpen){render();return;}
  try{sessionStorage.setItem(key+'coach-pass-v4',JSON.stringify(pass));}catch{}
  screen='coach';render();
  if(previous?.role==='host'&&ROOM.test(previous.code)&&load('host:'+previous.code,null))await startRoom(previous.code);
  return;
 }
 if(previous?.role==='team'&&teamValid(previous.team)&&['live','demo'].includes(previous.kind)&&(previous.kind==='demo'&&!studentInvite||previous.kind==='live'&&studentInvite?.code===previous.code)){
  const saved=load('team:'+previous.kind+':'+previous.code+':'+previous.team,null);
  if(saved?.names?.length&&foodsValid(saved.foods)){begin(saved.names,saved.foods,previous.code,previous.kind,previous.team);return;}
 }
 render();
}
boot().catch(()=>render());
