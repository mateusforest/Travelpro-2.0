import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {randomBytes} from 'node:crypto';
import {openStore} from '../store.mjs';
import {createGateway,incoming} from '../gateway.mjs';
import {httpServer} from '../server.mjs';
import {signedHeaders,verifySignature} from '../../../backend/whatsapp-protocol.mjs';
const wid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',generation='a'.repeat(32),secret='b'.repeat(64);
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'travelpro-whatsapp-')),store=openStore(dir,randomBytes(32).toString('hex'));
 const sockets=[],requests=[],sends=[];let failSend=false,failWebhook=false;
 const gateway=createGateway({store,makeSocket:opts=>{const socket={ev:new EventEmitter(),user:{id:(sockets.length?'5521999999999':'5511999999999')+':1@s.whatsapp.net'},end(){},logout:async()=>{},sendMessage:async(jid,value)=>{sends.push({jid,value});if(failSend)throw Error('Uncertain');return {key:{id:'sent-'+sends.length},message:{conversation:value.text||value.caption}};},opts};sockets.push(socket);return socket;},initCreds:()=>({registered:false}),proto:{Message:{AppStateSyncKeyData:{fromObject:x=>x}}},logger:{},qrImage:async value=>'data:image/png;base64,'+Buffer.from(value).toString('base64'),callbackURL:'https://travelpro.test/api/webhooks/whatsapp-baileys',secret,sign:signedHeaders,fetcher:async(url,opt)=>{requests.push({url,opt});return {ok:!failWebhook};}});
 t.after(()=>{gateway.stop();store.close();rmSync(dir,{recursive:true,force:true});});
 return {store,gateway,sockets,requests,sends,setFailSend:v=>failSend=v,setFailWebhook:v=>failWebhook=v};
}
test('signed requests bind tenant path, payload, method, time and nonce',()=>{
 const body='{"text":"hello"}',path='/v1/sessions/'+wid+'/send',headers=signedHeaders(secret,'POST',path,body);
 assert.equal(verifySignature(secret,'POST',path,body,headers),true);
 for(const [method,p,b]of [['GET',path,body],['POST',path.replace(wid,other),body],['POST',path,body+' ']])assert.equal(verifySignature(secret,method,p,b,headers),false);
 assert.equal(verifySignature(secret,'POST',path,body,headers,Date.now()+61000),false);
});
test('vault encrypts data with tenant binding and replay protection',t=>{
 const f=fixture(t);f.store.put(wid,'creds',{password:'PRIVATE_SESSION'});const row=f.store.db.prepare('SELECT value FROM vault').get();assert.ok(!row.value.includes('PRIVATE_SESSION'));assert.equal(f.store.get(wid,'creds').password,'PRIVATE_SESSION');assert.equal(f.store.get(other,'creds'),null);
 f.store.db.prepare('INSERT INTO vault VALUES(?,?,?)').run(other,'creds',row.value);assert.throws(()=>f.store.get(other,'creds'));
 assert.equal(f.store.nonce('once'),true);assert.equal(f.store.nonce('once'),false);
});
test('QR, status and independent credentials are scoped to agency',async t=>{
 const f=fixture(t);f.gateway.connect(wid,generation);f.gateway.connect(other,generation);
 f.sockets[0].ev.emit('connection.update',{qr:'qr-one'});assert.ok((await f.gateway.status(wid,generation)).qr);assert.equal((await f.gateway.status(other,generation)).qr,null);assert.equal((await f.gateway.status(wid,'c'.repeat(32))).status,'disconnected');
 f.sockets[0].ev.emit('connection.update',{connection:'open'});assert.equal((await f.gateway.status(wid,generation)).status,'connected');
 await f.gateway.disconnect(wid,generation);assert.equal(f.store.get(wid,'creds'),null);assert.ok(f.store.get(other,'creds'));
});
test('logout removes authentication; a duplicate number cannot attach to another agency',async t=>{
 const f=fixture(t);f.gateway.connect(wid,generation);f.sockets[0].ev.emit('connection.update',{connection:'open'});
 f.gateway.connect(other,generation);f.sockets[1].user.id=f.sockets[0].user.id;f.sockets[1].ev.emit('connection.update',{connection:'open'});
 assert.equal((await f.gateway.status(other,generation)).status,'number_in_use');assert.equal(f.store.get(other,'creds'),null);assert.ok(f.store.get(wid,'creds'));
 f.sockets[0].ev.emit('connection.update',{connection:'close',lastDisconnect:{error:{output:{statusCode:401}}}});assert.equal(f.store.get(wid,'creds'),null);assert.equal((await f.gateway.status(wid,generation)).status,'disconnected');
});
test('uncertain sends survive a process restart without being retried',t=>{
 const f=fixture(t);f.store.db.prepare('INSERT INTO outbox(wid,id,fingerprint,status) VALUES(?,?,?,?)').run(wid,'interrupted','hash','sending');f.gateway.restore();assert.equal(f.store.db.prepare('SELECT status FROM outbox WHERE wid=?').get(wid).status,'unknown');assert.equal(f.sends.length,0);
});
test('text/PDF sends are idempotent; unknown sends never retry',async t=>{
 const f=fixture(t);f.gateway.connect(wid,generation);f.sockets[0].ev.emit('connection.update',{connection:'open'});
 const data={generation,id:'request-1',jid:'5511999999999@s.whatsapp.net',text:'Olá'};
 assert.equal((await f.gateway.send(wid,data)).status,'sent');assert.equal((await f.gateway.send(wid,data)).remoteId,'sent-1');assert.equal(f.sends.length,1);
 await assert.rejects(()=>f.gateway.send(wid,{...data,text:'Changed'}),/outro conteúdo/);
 await assert.rejects(()=>f.gateway.send(other,data),/desconectado/);
 await assert.rejects(()=>f.gateway.send(wid,{...data,id:'group',jid:'123@g.us'}),/inválida/);
 await f.gateway.send(wid,{...data,id:'pdf',document:{base64:Buffer.from('%PDF-1.7 test').toString('base64'),filename:'Proposta.pdf',mimetype:'application/pdf'}});assert.equal(f.sends[1].value.mimetype,'application/pdf');
 f.setFailSend(true);await assert.rejects(()=>f.gateway.send(wid,{...data,id:'uncertain'}),/não confirmado/);assert.equal((await f.gateway.send(wid,{...data,id:'uncertain'})).status,'unknown');assert.equal(f.sends.length,3);
});
test('only new incoming direct messages are queued, signed and retried',async t=>{
 const f=fixture(t);f.gateway.connect(wid,generation);const socket=f.sockets[0];
 const message={key:{id:'incoming',remoteJid:'123456789@lid',remoteJidAlt:'5511999999999@s.whatsapp.net',fromMe:false},message:{conversation:'Texto privado'},messageTimestamp:Date.now()/1000,pushName:'Teste'};
 assert.equal(incoming({...message,key:{...message.key,fromMe:true}}),null);assert.equal(incoming({...message,key:{...message.key,remoteJid:'123@g.us'}}),null);
 socket.ev.emit('messages.upsert',{type:'append',messages:[message]});assert.equal(f.requests.length,0);
 f.setFailWebhook(true);socket.ev.emit('messages.upsert',{type:'notify',messages:[message]});await new Promise(r=>setImmediate(r));
 assert.equal(f.store.db.prepare('SELECT count(*) n FROM events').get().n,1);const request=f.requests[0];assert.equal(verifySignature(secret,'POST','/api/webhooks/whatsapp-baileys',request.opt.body,request.opt.headers),true);assert.equal(JSON.parse(request.opt.body).workspaceId,wid);
 f.setFailWebhook(false);f.store.db.prepare('UPDATE events SET next=0').run();await f.gateway.deliver();assert.equal(f.store.db.prepare('SELECT count(*) n FROM events').get().n,0);
});
test('gateway HTTP denies unsigned calls and replayed mutations',async t=>{
 const f=fixture(t),server=httpServer({gateway:f.gateway,store:f.store,secret});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const path='/v1/sessions/'+wid+'/connect',url='http://127.0.0.1:'+server.address().port+path,body=JSON.stringify({generation});
 assert.equal((await fetch(url,{method:'POST',body})).status,403);
 const headers=signedHeaders(secret,'POST',path,body);assert.equal((await fetch(url,{method:'POST',body,headers})).status,200);assert.equal((await fetch(url,{method:'POST',body,headers})).status,403);
});
