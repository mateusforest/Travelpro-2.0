import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeCall,bridgeAvailable,parseBridgeEvent} from '../backend/whatsapp-bridge.mjs';
import {signedHeaders,verifySignature} from '../backend/whatsapp-protocol.mjs';
const wid='11111111-1111-4111-8111-111111111111',secret='a'.repeat(64),env={TRAVELPRO_WHATSAPP_URL:'https://whatsapp.example.com',TRAVELPRO_WHATSAPP_SECRET:secret};
test('bridge signs scoped requests only to server-configured public origin',async()=>{
 assert.equal(bridgeAvailable({}),false);await assert.rejects(()=>bridgeCall(wid,'status',{}, {env:{}}),/servidor/);
 await assert.rejects(()=>bridgeCall('../other','send',{}, {env}),/inválida/);
 await assert.rejects(()=>bridgeCall(wid,'status',{}, {env:{...env,TRAVELPRO_WHATSAPP_URL:'http://localhost:3080'}}),/HTTPS/);
 await bridgeCall(wid,'status',{generation:'b'.repeat(32)},{env,request:async(url,opt)=>{assert.equal(new URL(url).origin,env.TRAVELPRO_WHATSAPP_URL);assert.equal(verifySignature(secret,'POST',new URL(url).pathname,opt.body,opt.headers),true);return {status:'disconnected'};}});
});
test('callback rejects spoofing and groups; preserves direct LID routing',()=>{
 const event={workspaceId:wid,generation:'b'.repeat(32),type:'message',id:'1',jid:'12345678@lid',text:'Hello',timestamp:Date.now()},raw=JSON.stringify(event),path='/api/webhooks/whatsapp-baileys';
 assert.equal(parseBridgeEvent(raw,signedHeaders(secret,'POST',path,raw),env).jid,event.jid);
 assert.throws(()=>parseBridgeEvent(raw,{},env),/Assinatura/);
 const bad=JSON.stringify({...event,jid:'123@g.us'});assert.throws(()=>parseBridgeEvent(bad,signedHeaders(secret,'POST',path,bad),env),/Evento/);
});
