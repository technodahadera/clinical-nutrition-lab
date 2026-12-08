// Anonymous classroom relay. The six-character classroom code is the room key;
// AES-GCM keeps findings off the broker in clear text. No names or identifiers.
const utf=new TextEncoder(),txt=new TextDecoder();
const topicRoot='technoda/nutrition-lab/v2/';
const ENDPOINT='wss://broker.emqx.io:8084/mqtt';
const chars=(buf)=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
const id=()=>chars(crypto.getRandomValues(new Uint8Array(12)));
const b64=(a)=>btoa(String.fromCharCode(...new Uint8Array(a)));
const bin=(s)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const digest=(s)=>crypto.subtle.digest('SHA-256',utf.encode(s));
async function spec(code){
 const [t,k]=await Promise.all([digest('nutri-lab-topic|'+code),digest('nutri-lab-encryption|'+code)]);
 return {topic:topicRoot+chars(t).slice(0,32),key:await crypto.subtle.importKey('raw',k,'AES-GCM',false,['encrypt','decrypt'])};
}
class Events {
 constructor(){this.handlers={};}
 on(e,f){(this.handlers[e]??=[]).push(f);return this;}
 emit(e,...v){for(const f of this.handlers[e]||[])f(...v);}
}
class Conn extends Events {
 constructor(p,to){super();this.p=p;this.to=to;this.open=false;}
 send(data){if(!this.open)return;this.p.send(this.to,{kind:'data',data});}
 close(report=true){if(!this.open)return;this.open=false;if(report)this.p.send(this.to,{kind:'close'});this.emit('close');}
}
export class RelayPeer extends Events {
 constructor(code){
  super();this.code=typeof code==='string'?code:null;this.isHost=!!this.code;this.uid=id();this.gc=0;this.destroyed=false;this.disconnected=false;
  this.cs=new Map();this.inbox=Promise.resolve();this.outbox=Promise.resolve();
  queueMicrotask(()=>this.isHost?this.attach(this.code):this.emit('open',this.uid));
 }
 async attach(code,c=null){
  try{
   if(typeof window.mqtt?.connect!=='function')throw Error('Relay unavailable');
   this.spec=await spec(code);if(this.destroyed)return;
   const name=this.isHost?'host':'team/'+this.uid;
   this.client=window.mqtt.connect(ENDPOINT,{clientId:'nutri-'+this.uid,connectTimeout:6500,reconnectPeriod:0,keepalive:25,clean:true});
   this.client.on('connect',()=>{
    this.client.subscribe(this.spec.topic+'/'+name,{qos:1},err=>{
     if(err){this.fail(err);return;}if(this.destroyed)return;
     if(this.isHost){this.emit('open',this.uid);clearInterval(this.gc);this.gc=setInterval(()=>{for(const [name,one] of this.cs){if(Date.now()-(one.seen||0)>38000){one.close(false);this.cs.delete(name);}}},14000);}
     else this.send('host',{kind:'join'});
    });
   });
   this.client.on('message',(_,packet)=>{
    this.inbox=this.inbox.then(()=>this.receive(String(packet))).catch(()=>{});
   });
   this.client.on('error',e=>this.fail(e));this.client.on('close',()=>this.fail(Error('Relay disconnected')));
  }catch(e){this.fail(e);}
 }
 connect(code){
  const c=new Conn(this,'host');this.cs.set('host',c);this.attach(code,c);return c;
 }
 fail(e){if(this.destroyed||this.disconnected)return;this.disconnected=true;this.emit('error',e);for(const c of this.cs.values())c.close(false);}
 recv(c,p){if(!c)return;c.seen=Date.now();
  if(p.kind==='alive'&&this.isHost&&c.open)this.send(c.to,{kind:'aliveAck'});
  if(p.kind==='data'&&c.open)c.emit('data',p.data);
  if(p.kind==='close'&&c.open){c.close(false);this.cs.delete(c.to);}
 }
 async receive(s){
  if(this.destroyed||!this.spec||s.length>65000)return;
  const [iv,body]=s.split('.');
  if(!iv||!body||iv.length!==16)return;
  const p=JSON.parse(txt.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bin(iv)},this.spec.key,bin(body))));
  if(!p||!p.kind)return;
  if(this.isHost){
   if(!/^[a-f0-9]{24}$/.test(p.from||''))return;
   const to='team/'+p.from;
   if(p.kind==='join'){
    const prev=this.cs.get(to);if(prev?.open){prev.seen=Date.now();this.send(to,{kind:'ready'});return;}
    if(this.cs.size>=42)return;
    const c=new Conn(this,to);this.cs.set(to,c);c.seen=Date.now();this.emit('connection',c);c.open=true;c.emit('open');this.send(to,{kind:'ready'});
   }else this.recv(this.cs.get(to),p);
  } else if(p.from==='host'){
   const c=this.cs.get('host');if(p.kind==='ready'&&!c?.open&&c){c.open=true;c.seen=Date.now();c.emit('open');clearInterval(this.gc);this.gc=setInterval(()=>{if(!c.open)return;if(Date.now()-c.seen>22000)this.fail(Error('Teacher connection timed out'));else this.send('host',{kind:'alive'});},9000);}else this.recv(c,p);
  }
 }
 send(to,data){
  this.outbox=this.outbox.then(async()=>{
   if(this.destroyed||!this.spec||!this.client?.connected)return;
   const iv=crypto.getRandomValues(new Uint8Array(12));const payload=utf.encode(JSON.stringify({...data,from:this.isHost?'host':this.uid}));
   const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},this.spec.key,payload);
   if(!this.destroyed)this.client.publish(this.spec.topic+'/'+to,b64(iv)+'.'+b64(body),{qos:1,retain:false});
  }).catch(()=>{});
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;clearInterval(this.gc);for(const c of this.cs.values())c.close(false);this.cs.clear();this.client?.end(true);}
}
