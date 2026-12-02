import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../backend/app.mjs';
import {newAtendaKey,readAtendaKey,atendaKeyMatches,atendaStatus,applyAtendaAttendance,ATENDA_DAILY_LIMIT} from '../backend/atenda.mjs';
import {validateState} from '../backend/validation.mjs';

const wid='3f2a9c1e-5b7d-4e8f-a1c2-d3e4f5a6b7c8';
const emptyState=()=>{const s=JSON.parse(readFileSync(new URL('../backend/initial-state.json',import.meta.url),'utf8'));s.agency=s.agency||'Agência';return s;};

test('Atenda keys embed the agency, are stored only as a hash and compare in constant time',()=>{
  const {key,record}=newAtendaKey(wid);
  assert.match(key,/^tp_atenda_[a-f0-9]{32}_[A-Za-z0-9_-]{43}$/);
  assert.equal(JSON.stringify(record).includes(key),false,'the full key is never stored');
  assert.equal(readAtendaKey('Bearer '+key).workspaceId,wid);
  assert.equal(atendaKeyMatches(record,key),true);
  assert.equal(atendaKeyMatches(record,newAtendaKey(wid).key),false);
  assert.equal(atendaKeyMatches(null,key),false);
  for(const header of ['',key,'Bearer x','Basic '+key,'Bearer '+key+'x'])assert.equal(readAtendaKey(header),null,header);
  assert.deepEqual(atendaStatus(null),{active:false,keyPreview:'',createdAt:'',lastUsedAt:''});
  assert.equal(atendaStatus(record).keyPreview.includes(key.slice(20,40)),false,'preview hides the secret part');
});

test('Atenda attendance creates client and pending trip once per conversation',()=>{
  const state=emptyState();let n=0;const uid=()=>'id'+(++n);
  const input={externalId:'conv-1',client:{name:'Marina Souza',phone:'+55 (11) 98888-7777',email:'Marina@Example.com'},destination:'Lisboa',request:'Casal, 10 dias em maio.',conversationUrl:'https://atenda.example/c/1'};
  const first=applyAtendaAttendance(state,input,{uid});
  const before={clients:state.clients.length-1,trips:state.trips.length-1};
  assert.equal(first.created,true);assert.equal(before.clients>=0&&before.trips>=0,true);
  const trip=first.trip;
  assert.equal(trip.status,'Novo pedido');assert.equal(trip.datesPending,true);assert.equal(trip.travelersPending,true);
  assert.equal(trip.destination,'Lisboa');assert.match(trip.notes,/Casal, 10 dias em maio\.\nConversa no Atenda: https:\/\/atenda\.example\/c\/1/);
  assert.equal(trip.atenda.conversationUrl,'https://atenda.example/c/1');
  assert.equal(first.client.phone,'5511988887777');assert.equal(first.client.email,'marina@example.com');assert.equal(first.client.origin,'Atenda');
  validateState({...JSON.parse(JSON.stringify(state))});
  const replay=applyAtendaAttendance(state,input,{uid});
  const trips=state.trips.length;assert.equal(replay.created,false);assert.equal(replay.trip.id,trip.id);assert.equal(state.trips.length,trips);
  const second=applyAtendaAttendance(state,{externalId:'conv-2',client:{name:'Marina',phone:'11988887777'},destination:'Porto',start:'2027-05-01',end:'2027-05-10',travelers:2},{uid});
  assert.equal(second.client.id,first.client.id,'existing client is matched by phone');
  assert.equal(second.trip.atenda.conversationUrl,undefined);assert.equal(second.trip.datesPending,false);assert.equal(second.trip.travelers,2);
  for(const bad of [{},{externalId:'x y',client:{name:'A'}},{externalId:'a',client:{}},{externalId:'a',client:{name:'A'},start:'01/05/2027'},{externalId:'a',client:{name:'A'},start:'2027-05-10',end:'2027-05-01'},{externalId:'a',client:{name:'A'},travelers:0}])
    assert.throws(()=>applyAtendaAttendance(emptyState(),bad),e=>e.status===422||e.status===400);
});

test('SQLite: agency generates, uses and revokes its Atenda key',async t=>{
  const app=createApp({directory:mkdtempSync(path.join(os.tmpdir(),'travelpro-atenda-')),dist:path.resolve('dist'),env:{}});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  const session={cookie:'',csrf:''};
  const call=async(route,method='GET',body,extra={})=>{const headers={Origin:origin,...extra};if(session.cookie)headers.Cookie=session.cookie;if(session.csrf)headers['X-CSRF-Token']=session.csrf;if(body!==undefined)headers['Content-Type']='application/json';const res=await fetch(origin+'/api'+route,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});if(res.headers.has('set-cookie'))session.cookie=res.headers.get('set-cookie').split(';')[0];const data=await res.json();if(data.csrf)session.csrf=data.csrf;return {status:res.status,data};};
  const partner=(route,method='GET',body,key)=>fetch(origin+'/api'+route,{method,headers:{...(key?{Authorization:'Bearer '+key}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}).then(async r=>({status:r.status,data:await r.json()}));

  assert.equal((await call('/auth/register','POST',{name:'Ana',agency:'Agência Atenda',email:'atenda@example.com',password:'a-secure-password'})).status,201);
  assert.equal((await call('/atenda/key')).data.active,false);
  assert.equal((await partner('/atenda/v1/ping')).status,401);

  const created=await call('/atenda/key','POST',{});
  assert.equal(created.status,201);const key=created.data.key;assert.equal(created.data.active,true);
  assert.equal((await call('/atenda/key')).data.key,undefined,'the key is only returned once');
  assert.equal((await partner('/atenda/v1/ping','GET',undefined,key)).data.agency,'Agência Atenda');

  const body={externalId:'conv-9',client:{name:'Paulo Lima',phone:'11977776666'},destination:'Gramado',request:'Família de 4 em julho.'};
  const sent=await partner('/atenda/v1/attendances','POST',body,key);
  assert.equal(sent.status,201);assert.equal(sent.data.created,true);assert.match(sent.data.url,/\/portal\.html#viagem\//);
  const again=await partner('/atenda/v1/attendances','POST',body,key);
  assert.equal(again.status,200);assert.equal(again.data.id,sent.data.id);
  const workspace=(await call('/workspace')).data.state;
  assert.equal(workspace.trips.filter(t=>t.atenda?.externalId==='conv-9').length,1);
  assert.ok((await call('/atenda/key')).data.lastUsedAt);

  const rotated=(await call('/atenda/key','POST',{})).data.key;
  assert.equal((await partner('/atenda/v1/ping','GET',undefined,key)).status,401,'old key stops working after rotation');
  assert.equal((await partner('/atenda/v1/ping','GET',undefined,rotated)).status,200);
  assert.equal((await call('/atenda/key','DELETE',{})).data.active,false);
  assert.equal((await partner('/atenda/v1/ping','GET',undefined,rotated)).status,401);
});

test('a leaked Atenda key cannot flood the agency: new requests are capped per 24 hours',()=>{
  const state=emptyState(),now=new Date('2027-01-10T12:00:00Z');let n=0;const uid=()=>'cap'+(++n);
  const client={id:'c-cap',name:'Cliente',phone:'',email:''};state.clients.push(client);
  for(let i=0;i<ATENDA_DAILY_LIMIT;i++)state.trips.push({id:'t'+i,client:client.id,title:'x',destination:'x',travelers:1,value:0,datesPending:true,atenda:{externalId:'old-'+i,receivedAt:new Date(now.getTime()-3600e3).toISOString()}});
  assert.throws(()=>applyAtendaAttendance(state,{externalId:'over',client:{name:'Novo'}},{now,uid}),e=>e.status===429);
  assert.equal(applyAtendaAttendance(state,{externalId:'old-1',client:{name:'Novo'}},{now,uid}).created,false,'replays still answer while capped');
  for(const t of state.trips)t.atenda.receivedAt=new Date(now.getTime()-25*3600e3).toISOString();
  assert.equal(applyAtendaAttendance(state,{externalId:'next-day',client:{name:'Novo'}},{now,uid}).created,true);
});

test('SQLite API answers 400, not 500, for a JSON null body or a malformed path',async t=>{
  const app=createApp({directory:mkdtempSync(path.join(os.tmpdir(),'travelpro-null-')),dist:path.resolve('dist'),env:{}});
  await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
  const origin='http://127.0.0.1:'+app.server.address().port;app.setOrigin(origin);
  const login=await fetch(origin+'/api/auth/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'null'});
  assert.equal(login.status,400);
  assert.equal((await fetch(origin+'/%E0%A4%A')).status,400);
});
