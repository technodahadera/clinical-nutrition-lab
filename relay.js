import {box,unbox,createPair,shared,readPrivate,publicValid,digestHex} from './secure.js?v=roles1';

const ENDPOINT='wss://broker.emqx.io:8084/mqtt';
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('');
const topicFor=async s=>'technoda/nutrition-lab/v4/'+(await digestHex('topic|'+s)).slice(0,40);
const outerKey=async secret=>crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode('room|'+secret)),'AES-GCM',false,['encrypt','decrypt']);

class Events{
 constructor(){this.handlers={};}
 on(e,f){(this.handlers[e]??=[]).push(f);return this;}
 emit(e,...v){for(const f of this.handlers[e]||[])f(...v);}
}
class Conn extends Events{
 constructor(peer,who,key){super();this.p=peer;this.to=who;this.key=key;this.open=false;this.seen=Date.now();this.inSeq=-1;this.challenge=null;this.outSeq=0;this.sendQueue=Promise.resolve();}
 send(data){if(this.open)this.p.secureSend(this,{kind:'data',data});}
 close(report=true){if(!this.open)return;this.open=false;if(report)this.p.secureSend(this,{kind:'close'});this.emit('close');}
}
export class RelayPeer extends Events{
 constructor(host=null){
  super();this.host=host;this.isHost=!!host;this.uid=uid();this.cs=new Map();this.inbox=Promise.resolve();this.outbox=Promise.resolve();this.destroyed=false;this.disconnected=false;
  queueMicrotask(()=>this.isHost?this.attach(host):this.emit('open',this.uid));
 }
 async attach(invite,c){
  try{
   if(typeof window.mqtt?.connect!=='function')throw Error('Relay unavailable');
   this.invite=invite;
   [this.topic,this.outer]=await Promise.all([topicFor(invite.secret),outerKey(invite.secret)]);
   const pair=this.isHost?invite:await createPair();
   this.privateKey=await readPrivate(pair.privateJwk);
   if(c){c.key=await shared(this.privateKey,invite.pub);this.pub=pair.pub;}
   if(this.destroyed)return;
   const name=this.isHost?'host':this.uid;
   this.client=window.mqtt.connect(ENDPOINT,{clientId:'nutri-'+this.uid,connectTimeout:6500,reconnectPeriod:0,keepalive:25,clean:true});
   this.client.on('connect',()=>{
    this.client.subscribe(this.topic+'/'+name,{qos:1},err=>{
     if(err){this.fail(err);return;}if(this.destroyed)return;
     if(this.isHost){this.emit('open',this.uid);this.gc=setInterval(()=>{for(const [name,one] of this.cs)if(Date.now()-one.seen>38000){one.close(false);this.cs.delete(name);}},12000);}
     else {const knock=()=>this.send('host',{from:this.uid,kind:'join',pub:this.pub});knock();this.joinTimer=setInterval(knock,1600);}
    });
   });
   this.client.on('message',(_,packet)=>{this.inbox=this.inbox.then(()=>this.receive(String(packet))).catch(()=>{});});
   this.client.on('error',e=>this.fail(e));this.client.on('close',()=>this.fail(Error('Relay disconnected')));
  }catch(e){this.fail(e);}
 }
 connect(invite){const c=new Conn(this,'host',null);this.cs.set('host',c);this.attach(invite,c);return c;}
 fail(e){if(this.destroyed||this.disconnected)return;this.disconnected=true;clearInterval(this.gc);clearInterval(this.joinTimer);this.emit('error',e);for(const c of this.cs.values())c.close(false);}
 aad(c,fromHost){return this.topic+'|'+(this.isHost?c.to:this.uid)+'|'+(fromHost?'host':'student');}
 secureSend(c,p){
  c.sendQueue=c.sendQueue.then(async()=>{
   if(!c.key||this.destroyed)return;
   const payload=await box(c.key,{...p,seq:c.outSeq++,challenge:c.challenge},this.aad(c,this.isHost));
   this.send(c.to,{from:this.isHost?'host':this.uid,kind:'packet',payload});
  }).catch(()=>{});
 }
 async receive(packet){
  if(this.destroyed||!this.outer||packet.length>90000)return;
  const own=this.isHost?'host':this.uid;
  const outer=await unbox(this.outer,packet,this.topic+'|'+own);
  if(!outer||typeof outer.from!=='string')return;
  if(this.isHost){
   if(!/^[a-f0-9]{24}$/.test(outer.from))return;
   if(outer.kind==='join'){
    if(this.cs.has(outer.from)||!publicValid(outer.pub)||this.cs.size>=42)return;
    const c=new Conn(this,outer.from,await shared(this.privateKey,outer.pub));
    if(this.destroyed)return;
    c.challenge=uid();this.cs.set(outer.from,c);this.emit('connection',c);c.open=true;c.emit('open');this.secureSend(c,{kind:'ready'});return;
   }
  }else if(outer.from!=='host')return;
  const c=this.cs.get(outer.from);
  if(!c?.key||outer.kind!=='packet')return;
  const p=await unbox(c.key,outer.payload,this.aad(c,!this.isHost));
  if(!p||!Number.isSafeInteger(p.seq)||p.seq<=c.inSeq)return;
  if(this.isHost&&p.challenge!==c.challenge)return;
  if(!this.isHost&&p.kind==='ready'&&!c.open)c.challenge=p.challenge;
  if(p.challenge!==c.challenge)return;
  c.inSeq=p.seq;c.seen=Date.now();
  if(p.kind==='ready'&&!this.isHost&&!c.open){
   clearInterval(this.joinTimer);c.open=true;c.emit('open');
   this.gc=setInterval(()=>{if(c.open){if(Date.now()-c.seen>22000)this.fail(Error('Teacher connection timed out'));else this.secureSend(c,{kind:'alive'});}},9000);
  }
  if(p.kind==='alive'&&this.isHost&&c.open)this.secureSend(c,{kind:'aliveAck'});
  if(p.kind==='data'&&c.open)c.emit('data',p.data);
  if(p.kind==='close'&&c.open){c.close(false);this.cs.delete(c.to);}
 }
 send(to,data){
  this.outbox=this.outbox.then(async()=>{
   if(this.destroyed||!this.outer||!this.client?.connected)return;
   const payload=await box(this.outer,data,this.topic+'|'+to);
   if(!this.destroyed)this.client.publish(this.topic+'/'+to,payload,{qos:1,retain:false});
  }).catch(()=>{});
 }
 destroy(){if(this.destroyed)return;this.destroyed=true;clearInterval(this.gc);clearInterval(this.joinTimer);for(const c of this.cs.values())c.close(false);this.cs.clear();this.client?.end(true);}
}
