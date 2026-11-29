import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
export const workspacePattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const directJidPattern=/^\d{5,20}@(s\.whatsapp\.net|lid)$/;
const mac=(key,value)=>createHmac('sha256',key).update(value).digest('hex');
export function signedHeaders(key,method,path,body,now=Date.now()){
 const timestamp=String(now),nonce=randomBytes(16).toString('hex');
 return {'Content-Type':'application/json','x-tp-time':timestamp,'x-tp-nonce':nonce,'x-tp-signature':mac(key,[method,path,timestamp,nonce,body].join('\n'))};
}
export function verifySignature(key,method,path,body,headers,now=Date.now()){
 if(!/^[a-f0-9]{64}$/i.test(key||''))return false;
 const get=k=>typeof headers.get==='function'?headers.get(k):headers[k];
 const time=get('x-tp-time'),nonce=get('x-tp-nonce'),signature=get('x-tp-signature');
 if(!/^\d{13}$/.test(time||'')||Math.abs(now-Number(time))>60000||!/^[a-f0-9]{32}$/.test(nonce||'')||!/^[a-f0-9]{64}$/.test(signature||''))return false;
 return timingSafeEqual(Buffer.from(signature),Buffer.from(mac(key,[method,path,time,nonce,body].join('\n'))));
}
