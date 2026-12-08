const text=new TextEncoder(), decoder=new TextDecoder();
const curve={name:'ECDH',namedCurve:'P-256'};
export const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const from64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export const publicValid=s=>typeof s==='string'&&/^B[A-Za-z0-9_-]{86}$/.test(s);
export const joinSecret=()=>b64url(crypto.getRandomValues(new Uint8Array(24)));
export async function createPair(){
 const {privateKey,publicKey}=await crypto.subtle.generateKey(curve,true,['deriveKey']);
 return {pub:b64url(await crypto.subtle.exportKey('raw',publicKey)),privateJwk:await crypto.subtle.exportKey('jwk',privateKey)};
}
export const readPrivate=jwk=>crypto.subtle.importKey('jwk',jwk,curve,false,['deriveKey']);
export async function shared(privateKey,pub){
 if(!publicValid(pub))throw new Error('Invalid public key');
 const publicKey=await crypto.subtle.importKey('raw',from64(pub),curve,false,[]);
 return crypto.subtle.deriveKey({name:'ECDH',public:publicKey},privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const options=(iv,label)=>({name:'AES-GCM',iv,additionalData:text.encode(label)});
export async function box(key,data,label){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt(options(iv,label),key,text.encode(JSON.stringify(data)));
 return b64url(iv)+'.'+b64url(cipher);
}
export async function unbox(key,data,label){
 if(typeof data!=='string'||data.length>64000||!/^[-\w]{16}\.[-\w]+$/.test(data))throw Error('Invalid packet');
 const [iv,cipher]=data.split('.');
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt(options(from64(iv),label),key,from64(cipher))));
}
export async function digestHex(s){
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',text.encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export const validInvite=x=>x&&/^[A-Z2-9]{6}$/.test(x.code)&&/^[A-Za-z0-9_-]{32}$/.test(x.secret)&&publicValid(x.pub);
