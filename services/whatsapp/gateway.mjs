import {createHash} from 'node:crypto';
import {directJidPattern} from '../../backend/whatsapp-protocol.mjs';
const problem=(status,message)=>Object.assign(new Error(message),{status});
export function incoming(message,normalize=x=>x){
 const jid=message.key?.remoteJid;
 if(message.key?.fromMe||!directJidPattern.test(jid||'')||!message.key.id)return null;
 const m=normalize(message.message);if(!m)return null;
 const text=m.conversation||m.extendedTextMessage?.text||
  (m.imageMessage?'[Imagem recebida. Confira no WhatsApp.]':m.documentMessage?'[Documento recebido. Confira no WhatsApp.]':m.audioMessage?'[Áudio recebido. Confira no WhatsApp.]':m.videoMessage?'[Vídeo recebido. Confira no WhatsApp.]':'');
 if(!text)return null;
 const phoneJid=jid.endsWith('@s.whatsapp.net')?jid:message.key.remoteJidAlt;
 return {type:'message',id:String(message.key.id).slice(0,200),jid,phone:/^\d{5,20}@s\.whatsapp\.net$/.test(phoneJid||'')?phoneJid.split('@')[0]:'',name:String(message.pushName||'Contato WhatsApp').slice(0,120),text:text.slice(0,10000),timestamp:Number(message.messageTimestamp)*1000||Date.now()};
}
export function createGateway({store,makeSocket,initCreds,proto,normalize,logger,qrImage,fetcher=fetch,callbackURL,secret,sign,maxSessions=100}){
 const live=new Map(),timers=new Set();let stopped=false,delivering=false;
 const session=wid=>store.db.prepare('SELECT * FROM sessions WHERE wid=?').get(wid);
 const later=(fn,ms)=>{const t=setTimeout(()=>{timers.delete(t);if(!stopped)fn();},ms);t.unref?.();timers.add(t);return t;};
 function connect(wid,generation){
  const existing=live.get(wid);if(existing?.generation===generation&&['connecting','qr','connected','reconnecting'].includes(existing.status))return;
  const active=store.db.prepare('SELECT count(*) AS n FROM sessions WHERE active=1').get().n;
  if(!session(wid)?.active&&active>=maxSessions)throw problem(503,'Limite de conexões atingido.');
  if(existing){existing.stopping=true;existing.socket?.end(new Error('Session replaced'));live.delete(wid);}
  if(session(wid)?.generation!==generation)store.reset(wid);
  store.db.prepare('INSERT INTO sessions(wid,generation,active) VALUES(?,?,1) ON CONFLICT(wid) DO UPDATE SET generation=excluded.generation,active=1').run(wid,generation);
  const creds=store.get(wid,'creds')||initCreds();store.put(wid,'creds',creds);
  const entry={generation,status:'connecting',qr:null,socket:null,stopping:false,retries:0};live.set(wid,entry);
  function start(){
   if(entry.stopping||stopped)return;
   const auth={creds,keys:{async get(type,ids){return Object.fromEntries(ids.map(id=>{let value=store.get(wid,'key:'+type+':'+id);if(type==='app-state-sync-key'&&value)value=proto.Message.AppStateSyncKeyData.fromObject(value);return [id,value];}));},async set(values){store.db.exec('BEGIN');try{for(const [type,rows]of Object.entries(values))for(const [id,value]of Object.entries(rows))store.put(wid,'key:'+type+':'+id,value);store.db.exec('COMMIT');}catch(e){store.db.exec('ROLLBACK');throw e;}}}};
   const sock=makeSocket({auth,logger,browser:['TravelPro','Chrome','1.0.0'],markOnlineOnConnect:false,syncFullHistory:false,shouldSyncHistoryMessage:()=>false,shouldIgnoreJid:jid=>!directJidPattern.test(jid),getMessage:async key=>store.get(wid,'sent:'+key.id)||undefined});entry.socket=sock;
   sock.ev.on('creds.update',updates=>{if(entry.stopping||entry.socket!==sock)return;Object.assign(creds,updates);try{store.put(wid,'creds',creds);}catch{entry.status='error';sock.end(new Error('Storage unavailable'));}});
   sock.ev.on('connection.update',update=>{
    if(entry.stopping||entry.socket!==sock)return;
    if(update.qr){entry.qr=update.qr;entry.qrAt=Date.now();entry.status='qr';}
    if(update.connection==='open'){
     const phone=String(sock.user?.id||'').split('@')[0].split(':')[0];
     const owner=store.db.prepare('SELECT wid FROM sessions WHERE phone=? AND active=1 AND wid<>?').get(phone,wid);
     if(owner){entry.status='number_in_use';entry.stopping=true;entry.qr=null;sock.end(new Error('Number already connected'));store.reset(wid);return;}
     store.db.prepare('UPDATE sessions SET phone=? WHERE wid=?').run(phone||null,wid);entry.qr=null;entry.status='connected';entry.retries=0;
    }
    if(update.connection==='close'){
     entry.qr=null;const code=update.lastDisconnect?.error?.output?.statusCode;
     if([401,403,411,440,500].includes(code)){entry.status='disconnected';entry.stopping=true;store.reset(wid);return;}
     entry.retries++;if(entry.retries>10){entry.status='error';return;}
     entry.status='reconnecting';later(()=>{try{start();}catch{entry.status='error';}},Math.min(60000,1000*2**entry.retries));
    }
   });
   sock.ev.on('messages.upsert',upsert=>{
    if(entry.stopping||entry.socket!==sock||upsert.type!=='notify')return;
    for(const m of upsert.messages){const event=incoming(m,normalize);if(!event)continue;
     const id=createHash('sha256').update([wid,generation,event.jid,event.id].join(':')).digest('hex');
     store.enqueue(id,wid,{...event,workspaceId:wid,generation});
    }
    void deliver();
   });
  }
  try{start();}catch{entry.status='error';throw problem(503,'Não foi possível iniciar a conexão.');}
 }
 async function status(wid,generation){const row=session(wid);if(!row||row.generation!==generation)return {status:'disconnected'};const e=live.get(wid);return {status:e?.status||'disconnected',phone:row.phone||'',qr:e?.qr&&Date.now()-e.qrAt<45000?await qrImage(e.qr):null,queued:store.db.prepare('SELECT count(*) AS n FROM events WHERE wid=?').get(wid).n};}
 async function disconnect(wid,generation){const row=session(wid);if(!row||row.generation!==generation)return;const e=live.get(wid);if(e){e.stopping=true;e.qr=null;try{await Promise.race([e.socket?.logout(),new Promise(resolve=>{const t=setTimeout(resolve,5000);t.unref?.();})]);}catch{}e.socket?.end(new Error('Disconnected'));live.delete(wid);}store.reset(wid);}
 async function send(wid,data){
  const row=session(wid),e=live.get(wid);
  if(!row?.active||row.generation!==data.generation||e?.status!=='connected')throw problem(409,'WhatsApp desconectado. Conecte novamente.');
  if(!directJidPattern.test(data.jid||'')||typeof data.id!=='string'||!/^[a-zA-Z0-9_.:-]{1,120}$/.test(data.id)||typeof data.text!=='string'||!data.text.trim()||data.text.length>4000)throw problem(422,'Mensagem inválida.');
  const fp=createHash('sha256').update(JSON.stringify([data.jid,data.text,data.document||null])).digest('hex');
  const old=store.db.prepare('SELECT * FROM outbox WHERE wid=? AND id=?').get(wid,data.id);
  if(old){if(old.fingerprint!==fp)throw problem(409,'Este envio já possui outro conteúdo.');return {status:old.status,remoteId:old.remote};}
  let content={text:data.text};
  if(data.document){const d=data.document;if(d.mimetype!=='application/pdf'||typeof d.base64!=='string'||d.base64.length>3500000||!/^JVBER/.test(d.base64)||typeof d.filename!=='string'||d.filename.length>150)throw problem(422,'PDF inválido ou muito grande.');content={document:Buffer.from(d.base64,'base64'),mimetype:d.mimetype,fileName:d.filename,caption:data.text};}
  store.db.prepare('INSERT INTO outbox(wid,id,fingerprint,status) VALUES(?,?,?,?)').run(wid,data.id,fp,'sending');
  try{const result=await e.socket.sendMessage(data.jid,content);const remoteId=result?.key?.id;if(!remoteId)throw Error('Unconfirmed');if(result.message)store.put(wid,'sent:'+remoteId,result.message);store.db.prepare('UPDATE outbox SET status=?,remote=? WHERE wid=? AND id=?').run('sent',remoteId,wid,data.id);return {status:'sent',remoteId};}
  catch{store.db.prepare('UPDATE outbox SET status=? WHERE wid=? AND id=?').run('unknown',wid,data.id);throw problem(502,'Envio não confirmado. Confira no WhatsApp antes de tentar novamente.');}
 }
 async function deliver(){
  if(delivering||stopped)return;delivering=true;
  try{for(const row of store.db.prepare('SELECT * FROM events WHERE next<=? ORDER BY next LIMIT 20').all(Date.now())){
   const event=store.event(row),s=session(row.wid);if(!s?.active||s.generation!==event.generation){store.db.prepare('DELETE FROM events WHERE id=?').run(row.id);continue;}
   const body=JSON.stringify(event),path=new URL(callbackURL).pathname;
   try{const r=await fetcher(callbackURL,{method:'POST',headers:sign(secret,'POST',path,body),body,redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Callback failed');store.db.prepare('DELETE FROM events WHERE id=?').run(row.id);}
   catch{store.db.prepare('UPDATE events SET attempts=attempts+1,next=? WHERE id=?').run(Date.now()+Math.min(300000,5000*2**Math.min(row.attempts,6)),row.id);}
  }}finally{delivering=false;}
 }
 return {connect,status,disconnect,send,deliver,
  restore(){store.db.prepare("UPDATE outbox SET status='unknown' WHERE status='sending'").run();for(const row of store.db.prepare('SELECT * FROM sessions WHERE active=1').all()){if(store.get(row.wid,'creds')?.registered)connect(row.wid,row.generation);else store.reset(row.wid);}const tick=()=>{void deliver();later(tick,5000);};tick();},
  stop(){stopped=true;for(const t of timers)clearTimeout(t);for(const e of live.values()){e.stopping=true;e.socket?.end(new Error('Shutdown'));}}
 };
}
