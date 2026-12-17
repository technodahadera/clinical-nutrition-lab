import {OBSERVATIONS,observedResult,hypothesisStatus} from './lab-observation.js?v=3';
import {workState,afterWorkStep,migrateLabFlow,FAT_DRY_STEP} from './student-flow.js?v=5';
import {OVERVIEW_ART,STEPS_ART,stageVisual} from './visual-guide.js?v=biuret1';
import {RelayPeer} from './relay.js?v=roles1';
import {createPair,digestHex,joinSecret,validInvite} from './secure.js?v=roles1';
import {ACCESS_HASH} from './access.js?v=roles1';
import {FOODS,FOOD,TESTS,BY_TEST,RESULT,GUESS,CASES} from './data.js?v=biuret1';
import {ROOM,teamValid,parseNames,labelFor,foodsValid,ident,roomCode,readObj,newRoom,publicState,register,save,byCell,verdict} from './core.js?v=flow1';
const main=document.querySelector('#main'),bar=document.querySelector('#session'), toast=document.querySelector('#toast');
const key='technoda-nutrition-lab-v1/', fragment=new URLSearchParams(location.hash.slice(1));
const teacherPage=document.body.dataset.role==='teacher', slot=teacherPage?'active-coach-v4':'active-student-v4';
const incoming=fragment.get('join')?.split('.')||[];
const inviteCandidate={code:incoming[0],secret:incoming[1],pub:incoming[2]};
const studentInvite=!teacherPage&&validInvite(inviteCandidate)?inviteCandidate:null;
let teacherOpen=false, showRoster=true, showProjectedNames=false, opening=false;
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
const namesVisible=()=>teacherPage&&teacherOpen&&screen==='host'&&(project?showProjectedNames:showRoster);
const displayNames=(t)=>namesVisible()&&host?.teams[t]?.names?.length?host.teams[t].names.join(', '):labelFor(t,snap.teams);
let screen=teacherPage?'locked':studentInvite?'join':'home', tab='research', mode=studentInvite?'live':'', room='', net='idle', host=null, draft=null, snap={records:[],teams:[],revision:-1}, peer=null, conn=null, peers=new Map(), initTimer=0, retryTimer=0, noticeTimer=0, gen=0, currentTest='', phase='intro', step=0, project=false, joinOptions={};
let draftKey='', returnAfterAck='';
function notify(msg){clearTimeout(noticeTimer);toast.textContent=msg;toast.hidden=false;noticeTimer=setTimeout(()=>toast.hidden=true,5200);}
function error(msg){if($('formError'))$('formError').textContent=msg;else notify(msg);}
function focusTop(){($('researchHeading')||main).focus({preventScroll:true});window.scrollTo(0,0);}
function returnToTests(){tab='research';render();focusTop();}
function menu(to){if(teacherPage&&!teacherOpen&&to!=='locked')return;screen=to;render();focusTop();}
const getRecord=(tid)=>draft?.tests?.[tid]||{guesses:['',''],results:['',''],saved:false,pending:null,step:0,flow:'intro'};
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
 if($('queue'))$('queue').textContent=Object.values(draft?.tests||{}).some(x=>x.pending&&x.pending.req!==returnAfterAck)?'יש ממצאים שמורים במכשיר שטרם נקלטו בכיתה.':'';
 refreshTable();
 if(screen==='student'&&tab==='meal')refreshEvidence();
 if($('progressCards')){
  const cardGrid=$('progressCards'), markup=cards();
  if(cardGrid.dataset.latest!==markup){
   const focused=document.activeElement?.dataset.action;
   const inside=cardGrid.contains(document.activeElement);
   cardGrid.innerHTML=markup;cardGrid.dataset.latest=markup;
   if(inside&&focused)[...cardGrid.querySelectorAll('button')].find(b=>b.dataset.action===focused)?.focus({preventScroll:true});
  }
  const done=TESTS.filter(t=>getRecord(t.id).saved).length, progress=$('testProgress');
  $('testProgressSummary').textContent=done+' מתוך '+TESTS.length+' הושלמו';
  progress.setAttribute('aria-valuenow',done);
  progress.firstElementChild.style.width=done/TESTS.length*100+'%';
 }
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
     const v=draft.tests[m.test];if(v?.pending?.req!==m.req)return;v.saved=!v.submittedColors||v.submittedColors.every((c,i)=>c===v.colorsSeen?.[i]);v.pending=null;storeDraft();
     const shouldReturn=returnAfterAck===m.req;
     if(shouldReturn)returnAfterAck='';
     if(v.saved&&shouldReturn&&screen==='student'&&tab==='test'&&phase==='report'&&currentTest===m.test)returnToTests();
     if(v.saved)notify('שתי התוצאות נקלטו במאגר הכיתתי.');
     if(v.saved&&tab==='test'&&currentTest===m.test){const out=$('saveState');if(out){out.textContent='נקלט במאגר הכיתתי ✓';out.className='chip good';}}syncUI();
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
  mode='live';room=code;host=current;screen='host';tab='board';project=false;showRoster=true;showProjectedNames=false;saveHost();active({role:'host',code});snap=publicState(host);render();focusTop();startHost();
 }catch{notify('לא ניתן לפתוח את הסבב המאובטח. נסו לרענן את העמוד.');}
 finally{opening=false;}
}
function begin(names,foods,code,kind,team=ident()){
 returnAfterAck='';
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
const OPENING_FILM='https://res.cloudinary.com/gstuiyt9/video/upload/v1796749549/%D7%A8%D7%9B%D7%99%D7%91%D7%99_%D7%94%D7%9E%D7%96%D7%95%D7%9F_-_%D7%9B%D7%AA%D7%95%D7%91%D7%99%D7%95%D7%AA_%D7%95%D7%97%D7%99%D7%A6%D7%99%D7%9D_1.mp4';
const OPENING_POSTER='https://res.cloudinary.com/gstuiyt9/video/upload/so_2,w_980,q_auto/v1796749549/%D7%A8%D7%9B%D7%99%D7%91%D7%99_%D7%94%D7%9E%D7%96%D7%95%D7%9F_-_%D7%9B%D7%AA%D7%95%D7%91%D7%99%D7%95%D7%AA_%D7%95%D7%97%D7%99%D7%A6%D7%99%D7%9D_1.jpg';
function openingFilm(){
 return `<section class="panel opening-film" aria-labelledby="openingFilmTitle"><div class="opening-film-copy"><p class="eyebrow">לפני שמתחילים</p><h2 id="openingFilmTitle">רכיבי המזון</h2><p>לפני שתתחילו לעבוד, צפו בסיפור שבסרטון על רכיבי המזון. הוא יעזור לכם להבין מה אתם חוקרים ולמה.</p><a href="${OPENING_FILM}" target="_blank" rel="noopener">פתיחת הסרטון בחלון נפרד</a></div><video controls playsinline preload="none" poster="${OPENING_POSTER}" width="960" height="540" aria-labelledby="openingFilmTitle"><source src="${OPENING_FILM}" type="video/mp4">לא ניתן להפעיל את הסרטון כאן. השתמשו בקישור לפתיחה בחלון נפרד.</video></section>`;
}
function welcome(){
 return `${openingFilm()}<section class="hero"><div class="hero-copy"><p class="eyebrow">מערכת חקר כיתתית · 30 דקות</p><h1>מה מסתתר<br>במזון שלנו?</h1><p>במעבדה לתזונה קלינית תבדקו שני מזונות, תאספו את הממצאים של הכיתה ותשתמשו בהם כדי לבחור ארוחות למטופלים בדיוניים.</p><div class="tags"><span class="chip info">2 דגימות לצוות</span><span class="chip info">4 בדיקות</span></div></div><img src="assets/visual-0.webp" alt="מגש מזונות עם חלב, ביצה, לחם, תפוחי אדמה ופירות"></section>
 <section class="panel lab-top"><p class="eyebrow">כניסת תלמידים</p><h2>מצטרפים לסבב כיתתי</h2><p>סרקו את ה־QR שמופיע בכיתה, או פתחו את הקישור שקיבלתם מהמדריך.</p>${studentInvite?btn('להצטרפות לסבב','join','primary'):''}</section>
 <div class="panel callout row between"><div><strong>רוצים להכיר את הפלטפורמה לפני השיעור?</strong><br><small>התרגול משתמש בממצאים לדוגמה ולא משנה אף סבב כיתתי.</small></div>${btn('פתיחת תרגול','demo','ghost')}</div>`;
}
function join(){
 return `${studentInvite&&mode!=='demo'?openingFilm():''}<section class="hero compact"><div class="hero-copy"><p class="eyebrow">כניסת צוות · משימת החקר</p><h1>קחו את שני המזונות שקיבלתם</h1><p>בכל בדיקה העלו השערה לכל מזון, בדקו בכלים נפרדים ופענחו את התוצאות לפני שתשמרו. התחילו בכתם השומן כדי שהנייר יתייבש בזמן שתמשיכו.</p></div><img src="assets/visual-0.webp" alt="מגש המזונות של המעבדה"></section>
 <section class="panel"><h2>${mode==='demo'?'פתיחת תרגול':'הרשמה ובחירת דגימות'}</h2><form id="joinForm" class="stack">
 <label for="names">השמות הפרטיים של חברי הצוות</label><input id="names" aria-describedby="names-help" maxlength="100" autocomplete="off" spellcheck="false" placeholder="למשל: יוסי, חיים ויונתן" value="${esc(joinOptions.names||'')}" required><small id="names-help">שמות פרטיים בלבד, איך שנוח לכם לכתוב. לא צריך פסיקים.</small>
 <div class="fieldrow"><label>מזון א׳<select id="foodA" required>${foodOptions(joinOptions.a||'')}</select></label><label>מזון ב׳<select id="foodB" required>${foodOptions(joinOptions.b||'')}</select></label></div>
 ${formErr}<div class="row"><button type="submit" class="btn">להתחלת החקר</button>${btn('חזרה','home')}</div></form>
 <div class="notice warn"><strong>בטיחות לפני הכול:</strong> לא טועמים מהדגימות. עובדים בכלים נפרדים ומסומנים, לפי כללי המעבדה ובפיקוח המדריך. החימום נעשה בפיקוח ישיר של המדריך בלבד.</div></section>`;
}
function teacherArt(){
 return `<div class="teacher-art"><img src="assets/teacher-lab-hero.webp" width="1200" height="600" alt="" decoding="async"></div>`;
}
function coach(){
 const last=load('lastHost','');const archive=load('recentHosts',[]).filter(x=>ROOM.test(x)&&x!==last);
 return `<section class="panel teacher-hero teacher-welcome"><div class="teacher-hero-copy"><span class="teacher-pill">✦ עמדת המדריך</span><h1>ברוכים הבאים<br>למעבדה!</h1><p>פתחו סבב, הקרינו את ה־QR, ותנו לצוותים לגלות מה מסתתר במזון.</p><div class="actions">${btn('פתיחת סבב חדש','newRoom','primary')}${ROOM.test(last)?btn(`חזרה לסבב ${esc(last)}`,'resume'):''}</div></div>${teacherArt()}</section>
 <section class="panel teacher-notes"><h2>לפני שהחוקרים מצטרפים</h2><p>השאירו את הלשונית פתוחה במהלך הפעילות. בהקרנה השמות מוסתרים עד שתבחרו להציג אותם.</p>${archive.length?`<details><summary>סבבים שמורים נוספים</summary><div class="actions">${archive.map(x=>btn(`סבב ${esc(x)}`,'resumeCode:'+x)).join('')}</div></details>`:''}</section>`;
}
function tabs(){return `<nav class="subnav" aria-label="ניווט במעבדה">${[['research','בדיקות'],['board','מאגר כיתתי'],['meal','משימת ארוחות']].map(([a,n])=>`<button type="button" data-action="nav:${a}" class="${tab===a||tab==='test'&&a==='research'?'active':''}" aria-current="${tab===a?'page':'false'}">${n}</button>`).join('')}${btn('יציאה','leave')}</nav>`;}
function readyBadge(t){const d=getRecord(t.id); if(d.pending)return chip('ממתין לסנכרון','warn');if(d.saved)return chip('הושלם ✓','good');if(t.id==='fat'&&d.drying)return chip('ממתין לייבוש','warn');if(d.guesses.some(Boolean))return chip('בתהליך','info');return chip('טרם התחיל');}
function cards(){
 return TESTS.map((t,i)=>{
  const d=getRecord(t.id), begun=d.guesses?.some(Boolean);
  const action=d.saved?'לממצאים':begun?'להמשך הבדיקה':'לפתיחת הבדיקה';
  return `<button type="button" class="testcard research-card research-${t.id}" data-action="test:${t.id}">
  <span class="research-card-visual"><img src="assets/dashboard/${t.id}.webp" width="480" height="480" alt="" decoding="async"><span class="research-card-index" aria-hidden="true">${String(i+1).padStart(2,'0')}</span></span>
  <span class="research-card-copy"><strong>${t.name}</strong><small>${t.method}</small><span class="research-card-status">${readyBadge(t)}</span><span class="research-card-action" aria-hidden="true">${action}<span>←</span></span></span></button>`;
 }).join('');
}
function research(){
 const done=TESTS.filter(t=>getRecord(t.id).saved).length;
 return `<section class="panel research-hero" aria-labelledby="researchHeading">
  <div class="research-hero-copy"><p class="eyebrow">${esc(draft.names.join(', '))} · מעבדת חקר המזון</p><h2 id="researchHeading" tabindex="-1">ארבע בדיקות לשתי דגימות</h2>
  <div class="research-samples"><span>מזון א׳: <b>${FOOD[draft.foods[0]]}</b></span><span>מזון ב׳: <b>${FOOD[draft.foods[1]]}</b></span></div>
  <div class="research-progress"><div class="progress" id="testProgress" role="progressbar" aria-label="בדיקות שהושלמו" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="4"><span style="width:${done*25}%"></span></div>
  ${chip(`<span id="testProgressSummary">${done} מתוך 4 הושלמו</span>`,'info')}</div>
  <p id="queue" class="muted"></p>${mode==='live'&&net==='taken'?btn('חזרה לטופס ההרשמה','switchTeam','danger'):''}
  </div><img class="research-hero-art" src="assets/teacher-lab-hero.webp" alt="" width="1200" height="600" decoding="async"></section>
  <section class="research-grid" id="progressCards" aria-label="בדיקות המעבדה">${cards()}</section>
  <p class="research-note"><span aria-hidden="true">✦</span><span>זכרו: ״לא זוהה״ פירושו שלא זיהינו את הרכיב בתנאי הבדיקה, ולא בהכרח שהוא לא נמצא במזון.</span></p>`;
}
function artFigure(src,alt,caption,kind=''){
 return `<figure class="visual visual-guide ${kind}"><img src="${src}" alt="${esc(alt)}" decoding="async">${caption?`<figcaption>${esc(caption)}</figcaption>`:''}</figure>`;
}
function model(t){
 const [alt,caption]=OVERVIEW_ART[t.id];
 return artFigure('assets/lab-visuals/'+t.id+'-0.webp',alt,caption,'visual-model');
}
function examImage(t,i){
 return artFigure(stageVisual(t.id,i),STEPS_ART[t.id][i][0],'','visual-steps');
}
function testTop(t){
 return `<div class="flow-top"><span class="eyebrow">${t.name} · ${t.method}</span>${btn('לכל הבדיקות','nav:research','secondary')}</div>`;
}
function colorSwatch(c){
 if(!c.paint)return '<span class="benedict-unknown" aria-hidden="true">?</span>';
 const [light,mid,dark]=c.paint,brick=c.id==='brick';
 return `<span class="benedict-tube swatch-${c.shape||'tube'} ${c.id==='plain'?'swatch-plain':''}" aria-hidden="true" style="--liquid-light:${light};--liquid:${mid};--liquid-dark:${dark};${brick?'--sediment:1;':''}"><i></i></span>`;
}
function resultFeedback(id,color){
 const outcome=observedResult(id,color), f=OBSERVATIONS[id].feedback[outcome];
 return f?`<div class="benedict-feedback ${outcome}"><b>${f[0]}</b><small>${f[1]}</small></div>`:'';
}
const hypothesisCopy={
 matched:'כל הכבוד! התוצאה תאמה את ההשערה שלכם.',
 different:'שימו לב: התוצאה שונה ממה ששיערתם.',
 inconclusive:'התוצאה לא ברורה, ולכן עדיין אי אפשר לדעת אם היא תומכת בהשערה.',
 noPrediction:'סימנתם שלא הייתם בטוחים. עכשיו יש לכם ממצא שלא היה לכם קודם.'
};
function hypothesisFeedback(id,guess,color){
 const outcome=observedResult(id,color),status=hypothesisStatus(guess,outcome);
 if(!status)return '';
 const prediction=guess==='yes'?'שיערתם שהרכיב יזוהה.':guess==='no'?'שיערתם שהרכיב לא יזוהה.':'';
 return `<p class="hypothesis-feedback"><b>${hypothesisCopy[status]}</b>${prediction?`<small>${prediction}</small>`:''}</p>`;
}
function reflectionReady(id,d){
 return [0,1].every(i=>Boolean(observedResult(id,d.colorsSeen?.[i])));
}
function visualReport(id,d){
 const spec=OBSERVATIONS[id];
 return `<p class="flow-hint">${spec.hint}</p>
 <form id="resultForm" class="stack"><div class="benedict-grid">${draft.foods.map((food,i)=>`<fieldset class="benedict-sample"><legend>${FOOD[food]}</legend>
 <div class="benedict-choices">${spec.choices.map(c=>`<label class="benedict-choice">
 <input type="radio" name="observation${i}" value="${c.id}" ${d.colorsSeen?.[i]===c.id?'checked':''} required>
 <span class="benedict-tile">${colorSwatch(c)}<span>${c.label}</span></span></label>`).join('')}</div>
 <div id="observationFeedback${i}" role="status" aria-live="polite" aria-atomic="true">${resultFeedback(id,d.colorsSeen?.[i])}${hypothesisFeedback(id,d.guesses[i],d.colorsSeen?.[i])}</div></fieldset>`).join('')}</div>
 <p id="hypothesisReflection" class="hypothesis-reflection" ${reflectionReady(id,d)?'':'hidden'}><b>במדע זו לא תחרות.</b> ניבוי נותן לנו רעיון שאפשר לבדוק. לומדים מהשערה שלא קיבלה תמיכה לא פחות מאשר מהשערה שקיבלה תמיכה.</p>
 ${formErr}<div class="actions flow-actions"><button class="btn" type="submit">שמירת התוצאות</button>${btn('חזרה','flowBack')}<span id="saveState" class="chip ${d.saved?'good':d.pending?'warn':''}">${d.saved?'נשמר ✓':d.pending?'ממתין לחיבור':'טרם נשמר'}</span></div>
 </form><p id="queue" class="muted flow-hint"></p>`;
}
function equipmentTray(t){
 const common=['samples','board','knife'], extras={
  sugar:['goggles','tubes','rack','reagent'],
  fat:['paper','pencil','spread','drying','oil','water','dropper'],
  protein:['goggles','tubes','rack','reagents'],
  starch:['goggles','dishes','reagent']
 };
 const labels=t.id==='sugar'?['דגימות מזון','קרש חיתוך קטן','סכין פלסטיק חד־פעמית','משקפי מגן','מבחנות מסומנות','מעמד למבחנות','בנדיקט עם טפטפת מובנית']:t.tools;
 return `<figure class="sugar-tray tray-kind-${t.id}" aria-label="מגש הציוד: ${t.name}"><img src="assets/lab-visuals/${t.id==='sugar'?'benedict':t.id}-tray.svg?v=refs1" alt="" width="720" height="565">${[...common,...extras[t.id]].map((k,i)=>`<span class="tray-label tray-${k}">${labels[i]}</span>`).join('')}</figure>`;
}
function testBody(){
 const t=BY_TEST[currentTest],d=getRecord(t.id);
 const last=t.steps.length-1;
 const card=(body,cls='')=>`<section class="panel lab-flow ${cls}" style="--accent:${t.color}" aria-labelledby="flowTitle">${testTop(t)}${body}</section>`;
 const title=text=>`<h1 id="flowTitle" tabindex="-1">${text}</h1>`;
 const controls=(label,act,back='')=>`<div class="actions flow-actions">${btn(label,act,'primary')}${back?btn('חזרה','flowBack'):''}</div>`;
 const counter=i=>`<p class="flow-count">שלב ${i+1} מתוך ${t.steps.length}</p>`;
 if(phase==='intro')return card(`${title('מה תפקיד הרכיב בגוף?')}<p>${t.bio}</p><div class="flow-hero">${model(t)}</div>${controls('להשערה','flowNext')}`);
 if(phase==='guess')return card(`${title(esc(t.question))}<p>בחרו השערה לכל מזון בנפרד.</p><form id="guessForm" class="stack"><div class="fieldrow">${draft.foods.map((f,i)=>`<label>${FOOD[f]}<select id="guess${i}" required>${choiceOptions(GUESS,d.guesses[i])}</select></label>`).join('')}</div>${formErr}<div class="actions flow-actions"><button class="btn" type="submit">שמירה והמשך</button>${btn('חזרה','flowBack')}</div></form>`);
 if(phase==='prep')return card(`${title('הכינו את מגש הציוד')}${equipmentTray(t)}<p class="flow-hint">${t.id==='sugar'?'הרכיבו משקפי מגן. אין לטעום מהדגימות.':t.safety}</p>${controls('הציוד מוכן','flowNext','prep')}`,'flow-sugar-prep');
 if(phase==='perform'){
  const note=step===0?`<p class="flow-hint">על קרש החיתוך, <b>בסכין חד־פעמית מפלסטיק בלבד</b>. הפרידו בין הדגימות. דגימה נוזלית לא חותכים.</p>`:
   t.id==='fat'&&step===2?`<p class="flow-hint">השתמשו בטפטפת אחת לשמן ובטפטפת אחרת למים.</p>`:
   t.id==='fat'&&step===3?`<p class="flow-hint">השתמשו בכלי מריחה נפרד לכל דגימה.</p>`:
   t.id==='fat'&&step===FAT_DRY_STEP?`<p class="flow-hint">כתם שקוף־למחצה שנשאר כמו בדוגמת השמן יכול להעיד על שומן. טיפת המים אמורה להתייבש בלי להשאיר כתם שקוף.</p>`:
   t.id==='protein'&&step===2?`<p class="flow-hint">טפטפו ישירות מהבקבוקונים, עם משקפי מגן ובהשגחת מדריך.</p>`:
   t.id==='fat'&&step===FAT_DRY_STEP-1?`<p class="flow-hint">בזמן הייבוש תוכלו להמשיך לבדיקה אחרת.</p>`:
   t.id==='sugar'&&step===3?`<p class="flow-hint"><b>ממתינים לאישור המדריך.</b> לא נוגעים בפלטה או במבחנות החמות.</p>`:'';
  return card(`<div class="overview flow-step"><div>${counter(step)}${title(esc(t.steps[step]))}${note}<div class="actions flow-actions">${btn('ביצעתי שלב זה','flowNext','primary')}${btn('חזרה','flowBack')}${t.id==='fat'&&step===FAT_DRY_STEP?btn('עדיין לא יבש','pauseFat','ghost'):''}</div></div>${examImage(t,step)}</div>`,'flow-action-card');
 }
 return card(`${counter(last)}${title(t.id==='fat'?'איזה כתם ראיתם?':'איזה צבע ראיתם?')}${visualReport(t.id,d)}`,'flow-benedict');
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
function boardBlock(){return `<section class="panel${screen==='host'?' teacher-board':''}"><div class="row between"><div><h2>מאגר הממצאים הכיתתי</h2><p>פתחו תא בטבלה כדי לראות איזו תוצאה דיווח כל צוות. תוצאות שונות נשארות זו לצד זו.</p></div><div class="tags">${chip('<span id="recordCount">'+snap.records.length+'</span> ממצאים','info')}</div></div>${mode==='demo'?'<p class="notice">תרגול בלבד: המאגר כולל נתונים מדומים כדי שתוכלו לבדוק איך משתמשים בו.</p>':mode==='local'?'<p class="notice warn">עבודה מקומית: הטבלה מציגה רק נתונים מהמכשיר הזה.</p>':'<p id="waiting" class="muted"></p>'}<div class="table-scroll" id="matrixBody" data-r="${snap.revision}" tabindex="0" aria-label="טבלת ממצאים, גלילה לרוחב">${table()}</div></section>`;}
function rosterList(){
 if(!namesVisible()||!snap.teams.length)return '<div class="teacher-empty"><span aria-hidden="true">✦</span><p><strong>מעבדת החוקרים מחכה לצוותים</strong><br>כשצוות יצטרף, הכרטיס שלו יופיע כאן.</p></div>';
 const completed=new Map();
 for(const r of snap.records){
  if(!completed.has(r.team))completed.set(r.team,new Set());
  completed.get(r.team).add(r.test);
 }
 return '<ul class="roster-grid">'+snap.teams.map((t,i)=>{
  const team=host.teams[t], names=team?.names?.join(', ')||labelFor(t,snap.teams);
  const foods=(team?.foods||[]).map(id=>FOOD[id]).filter(Boolean),total=TESTS.length,count=completed.get(t)?.size||0;
  const ornaments=['✦','✿','✧','✶'];
  return `<li><div class="teacher-team-name"><span aria-hidden="true">${ornaments[i%ornaments.length]}</span><h3>${esc(names)}</h3></div><p class="muted">${esc(foods.join(' · '))}</p><div class="teacher-team-progress" aria-hidden="true">${Array.from({length:total},(_,n)=>`<span${n<count?' class="done"':''}></span>`).join('')}</div>${chip(count+' מתוך '+total+' בדיקות דווחו',count===total?'good':'info')}</li>`;
 }).join('')+'</ul>';
}
function hostBody(){
 const nameToggle=(projection=false)=>{
  const visible=projection?showProjectedNames:showRoster;
  const label=projection?(visible?'הסתרת שמות בהקרנה':'הצגת שמות בהקרנה'):(visible?'הסתרת שמות':'הצגת שמות');
  return btn(label,'roster','secondary',`aria-pressed="${visible}"`);
 };
 const projection=`<section class="panel teacher-projection"><div class="teacher-project-title">${teacherArt()}<div><p class="eyebrow">מסך כיתתי · סבב <bdi>${room}</bdi></p><h1>מה גילינו במעבדה?</h1></div></div><div class="actions">${nameToggle(true)}${btn('יציאה ממצב הקרנה','projection')}</div></section>`;
 const dashboard=`<div class="teacher-live-grid">
 <section class="panel teacher-hero teacher-live-hero"><div class="teacher-hero-copy"><span class="teacher-pill">✦ המעבדה פעילה</span><h1>החוקרים בעבודה!</h1><div class="row teacher-stats"><span id="nettext">${status()}</span>${chip('<span id="onlineCount">'+contacts()+'</span> מכשירים מחוברים','info')}${chip('<span id="teamCount">'+snap.teams.length+'</span> צוותים רשומים')}</div></div>${teacherArt()}</section>
 <section class="panel teacher-join"><div><p class="eyebrow">הצטרפות למעבדה</p><h2>סרקו כדי להצטרף</h2><p>סבב <b class="mono" dir="ltr">${room}</b></p>${btn('העתקת קישור','copy','primary')}</div><div class="qr" id="qr" role="img" aria-label="קוד QR להצטרפות לסבב"></div></section></div>
 <nav class="panel teacher-actionbar actions" aria-label="ניהול הסבב">${btn('מצב הקרנה','projection','primary')}${nameToggle()}${btn('ייצוא CSV','csv')}${btn('חיבור מחדש','retry')}${btn('סבב חדש','reset','ghost')}${btn('יציאה','leave','ghost')}</nav>`;
 const roster=namesVisible()?`<section class="panel roster-panel"><div class="teacher-section-title"><span aria-hidden="true">✦</span><div><h2>צוותי החוקרים</h2><p>${project?'כל צוות והתגליות שלו.':'הצוותים וההתקדמות שלהם מתעדכנים בזמן אמת.'}</p></div></div><div id="rosterRows">${rosterList()}</div></section>`:'';
 return `${project?projection:dashboard}${roster}${boardBlock()}`;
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
 document.body.classList.toggle('student-research-view',screen==='student'&&tab==='research');
 header();main.innerHTML=screen==='locked'?locked():screen==='home'?welcome():screen==='join'?join():screen==='coach'?coach():screen==='host'?hostBody():tab==='test'?testBody():tabs()+(tab==='board'?boardBlock():tab==='meal'?meal():research());
 if(screen==='host'&&$('qr')&&typeof window.qrcode==='function'){
  const code=window.qrcode(0,'M');code.addData(roomLnk());code.make();$('qr').innerHTML=code.createSvgTag({cellSize:5,margin:12,scalable:true});
 }
 syncUI();
}
function focusFlow(){
 const h=$('flowTitle');
 if(h){h.focus({preventScroll:true});window.scrollTo(0,0);}else focusTop();
}
function openTest(id){
 if(screen!=='student'||!Object.hasOwn(BY_TEST,id))return;
 currentTest=id;const d=touchRecord();migrateLabFlow(d,id);storeDraft();const s=workState(d,BY_TEST[id]);phase=s.phase;step=s.step;tab='test';render();focusFlow();
}
function setFlow(next,i=step){
 if(screen!=='student'||tab!=='test'||!currentTest)return;
 const d=touchRecord();phase=next;step=i;d.flow=phase;d.step=step;storeDraft();render();focusFlow();
}
function pauseFat(){
 const d=touchRecord();d.drying=true;d.flow='perform';d.step=FAT_DRY_STEP;storeDraft();
 tab='research';render();focusTop();notify('הנייר בייבוש. חזרו לבדיקת השומן כשהוא יבש.');
}
function advanceFlow(){
 const t=BY_TEST[currentTest],d=touchRecord();
 if(phase==='intro')return setFlow('guess');
 if(phase==='prep')return setFlow('perform',0);
 if(phase!=='perform')return;
 const next=afterWorkStep(t,step);
 if(next==='pause')return pauseFat();
 if(t.id==='fat'&&step===FAT_DRY_STEP)d.drying=false;
 if(next==='report')return setFlow(next);
 setFlow('perform',step+1);
}
function rewindFlow(){
 if(phase==='guess')return setFlow('intro');
 if(phase==='prep')return setFlow('guess');
 if(phase==='perform')return step?setFlow('perform',step-1):setFlow('prep',0);
 if(phase==='report')return setFlow('perform',BY_TEST[currentTest].steps.length-2);
}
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
 else if(a==='demo'&&!teacherPage){mode='demo';joinOptions={names:'נועה ואורי',a:'bread',b:'apple'};menu('join');}
 else if(a==='newRoom')startRoom(roomCode());
 else if(a==='resume'){const c=load('lastHost','');if(ROOM.test(c))startRoom(c);}
 else if(a==='resumeCode'&&ROOM.test(v))startRoom(v);
 else if(a==='reset'){if(confirm('לפתוח סבב חדש עם קוד חדש? הסבב הנוכחי יישמר במכשיר ואפשר לייצא את תוצאותיו לפני המעבר.'))startRoom(roomCode());}
 else if(a==='retry'){if(screen==='host')startHost();else startStudent();}
 else if(a==='projection'&&screen==='host'){project=!project;showProjectedNames=false;render();focusTop();}
 else if(a==='roster'&&screen==='host'){if(project)showProjectedNames=!showProjectedNames;else showRoster=!showRoster;render();main.querySelector('[data-action=roster]')?.focus({preventScroll:true});}
 else if(a==='copy'){
  const url=roomLnk();try{await navigator.clipboard.writeText(url);notify('קישור ההצטרפות הועתק.');}catch{prompt('העתיקו את הקישור:',url);}
 }else if(a==='csv')csv();
 else if(a==='nav'){tab=v;render();focusTop();}
 else if(a==='test')openTest(v);
 else if(a==='flowNext'&&screen==='student'&&tab==='test')advanceFlow();
 else if(a==='flowBack'&&screen==='student'&&tab==='test')rewindFlow();
 else if(a==='pauseFat'&&screen==='student'&&tab==='test'&&currentTest==='fat'&&phase==='perform'&&step===FAT_DRY_STEP)pauseFat();
 else if(a==='switchTeam'){closeNet();active(null);joinOptions={names:draft.names.join(', '),a:draft.foods[0],b:draft.foods[1]};menu('join');}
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
 if(tab==='test'&&phase==='report'&&x.checked&&/^observation[01]$/.test(x.name)&&observedResult(currentTest,x.value)){
  const d=touchRecord(),i=Number(x.name.at(-1));d.colorsSeen??=['',''];d.colorsSeen[i]=x.value;
  d.saved=false;storeDraft();$('observationFeedback'+i).innerHTML=resultFeedback(currentTest,x.value)+hypothesisFeedback(currentTest,d.guesses[i],x.value);
  $('hypothesisReflection').hidden=!reflectionReady(currentTest,d);error('');
  $('saveState').textContent='שינויים טרם נשמרו';$('saveState').className='chip warn';
 }
 if(/^guess[01]$/.test(x.id)){const d=touchRecord();d.guesses[Number(x.id.at(-1))]=x.value;storeDraft();}
});
document.addEventListener('submit',e=>{
 const form=e.target;if(!['joinForm','guessForm','resultForm','mealForm'].includes(form.id))return;
 e.preventDefault();
 if(form.id==='joinForm'){
  const names=parseNames($('names').value),foods=[$('foodA').value,$('foodB').value],code=mode==='demo'?'DEMO':studentInvite?.code;
  if(!names){error('כתבו את השמות הפרטיים של חברי הצוות.');return;}
  if(!foodsValid(foods)){error('בחרו שני מזונות שונים מהרשימה.');return;}
  if(!code){error('כדי להצטרף לסבב סרקו את הקוד שעל מסך הכיתה.');return;}
  begin(names,foods,code,mode==='demo'?'demo':'live');
 }else if(form.id==='guessForm'){
  const d=touchRecord();d.guesses=[$('guess0').value,$('guess1').value];if(!d.guesses.every(x=>Object.hasOwn(GUESS,x))){error('בחרו השערה לכל מזון.');return;}setFlow('prep',0);
 }else if(form.id==='resultForm'){
  const d=touchRecord();
  d.colorsSeen=[0,1].map(i=>form.querySelector(`input[name=observation${i}]:checked`)?.value||'');
  d.results=d.colorsSeen.map(x=>observedResult(currentTest,x));
  if(!d.guesses.every(x=>Object.hasOwn(GUESS,x))){error('לפני השמירה מלאו גם את שתי ההשערות.');return;}
  if(!d.results.every(x=>Object.hasOwn(RESULT,x))){error('סמנו תוצאה לכל אחד משני המזונות.');return;}
  d.drying=false;
  if(mode==='live'){
    if(net==='taken'){error('ההרשמה לא הושלמה. חזרו לטופס ההרשמה או פנו למדריך.');return;}
    d.submittedColors=[...d.colorsSeen];
    d.pending={type:'save',test:currentTest,results:[...d.results],guesses:[...d.guesses],req:ident()};
    d.saved=false;
    if(storeDraft()){
     returnAfterAck='';returnToTests();
     notify(net==='online'?'התוצאות נשמרו במכשיר ונשלחות למאגר הכיתתי.':'התוצאות נשמרו במכשיר ויישלחו כשהחיבור יחזור.');
    }else{
     returnAfterAck=d.pending.req;
     error('לא ניתן לשמור במכשיר. השאירו את המסך פתוח עד שהמאגר הכיתתי יאשר את הקליטה.');
     $('saveState').textContent=net==='online'?'ממתינים לקליטה במאגר…':'ממתינים לחיבור';$('saveState').className='chip warn';
    }
    flush();
  } else {
    d.saved=true;d.pending=null;
    const own=draft.foods.map((f,i)=>({team:draft.team,food:f,test:currentTest,result:d.results[i],guess:d.guesses[i]}));
    const next={...snap,teams:snap.teams.includes(draft.team)?snap.teams:[...snap.teams,draft.team],records:snap.records.filter(r=>r.team!==draft.team||r.test!==currentTest).concat(own),revision:snap.revision+1};
    draft.cache=next;
    if(!storeDraft()){draft.cache=snap;d.saved=false;error('לא ניתן לשמור את הממצאים במכשיר. נסו שוב.');return;}
    snap=next;returnToTests();notify('הממצאים נשמרו בתרגול.');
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
