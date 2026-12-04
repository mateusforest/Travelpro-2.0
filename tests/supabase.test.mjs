import * as waAKG from '../backend/wa-akg.mjs';
import * as travelPlans from '../backend/travel-plans.mjs';
import {docusealAccess} from '../backend/docuseal.mjs';
import {handleAir} from '../backend/air-service.mjs';
import {supabaseAirStore} from '../backend/air-store.mjs';
import * as atenda from '../backend/atenda.mjs';
import * as ecosystem from '../backend/ecosystem.mjs';
import * as travelSearch from '../backend/travel-search.mjs';
// Runs the actual API module with isolated Supabase substitutes. No real account or DB writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as crypto from 'node:crypto';
import * as validation from '../backend/validation.mjs';
import * as granatum from '../backend/granatum.mjs';
import * as financeAPI from '../backend/finance-api.mjs';
import * as providers from '../backend/providers.mjs';
import * as integrationAccess from '../backend/integration-access.mjs';
import * as cosSupport from '../backend/cos-support.mjs';
import * as intake from '../backend/intake.mjs';
import * as proposalDelivery from '../backend/proposal-delivery.mjs';
import * as visualItinerary from '../backend/visual-itinerary.mjs';
import * as templateExtraction from '../backend/template-extraction.mjs';
import * as grupoMfReport from '../backend/grupo-mf-report.mjs';
const initial=JSON.parse(readFileSync(new URL('../backend/initial-state.json',import.meta.url)));
const analyzedDraft={name:'Clara Intake',email:'',phone:'',destination:'Lisboa',start:'',end:'',notes:'Hotel central.',travelers:null};
async function fixture({role='owner',workspaceId='agency-a',version=1,platformAdminIds='',aiConfigured=false,integrationConfigs={},storedFiles={},connectHarness=false,metaConnections=null,encryptionKey='',signUpError=null,sessionId='session-a',noteSession={data:null,error:null}}={}){
  const env={TRAVELPRO_PLATFORM_ADMIN_IDS:platformAdminIds,...(encryptionKey?{TRAVELPRO_ENCRYPTION_KEY:encryptionKey}:{}),...(aiConfigured?{OPENAI_API_KEY:'fixture-openai-key',OPENAI_MODEL:'fixture-model'}:{})};
  const state=structuredClone(initial);state.agency='Agency A';
  let stored={data:structuredClone(state),version},writes=0;
  const calls=[],providerCalls=[];
  const db={from(table){const filters={};const q={select(){return q;},eq(k,v){filters[k]=v;return q;},order(){return q;},range(){return q;},maybeSingle(){return run();},single(){return run();},then(ok,bad){return run().then(ok,bad);}};
    async function run(){calls.push({table,filters:{...filters}});if(table==='travelpro_state')return {data:structuredClone(stored),error:null};if(table==='travelpro_integrations'&&metaConnections&&!filters.workspace_id)return {data:structuredClone(metaConnections),error:null};if(table==='workspaces')return {data:{id:filters.id,name:'Agency A',type:'operations'},error:null};if(table==='travelpro_integrations')return {data:integrationConfigs[filters.service]?{config:structuredClone(integrationConfigs[filters.service]),secret:null}:null,error:null};throw Error('Unexpected table '+table);}return q;},
    async rpc(name,args){if(name==='travelpro_note_session'){calls.push({rpc:name,args});if(noteSession instanceof Error)throw noteSession;return noteSession;}if(name==='travelpro_rate_limit'){if(args.p_key.startsWith('auth/'))return {data:true,error:null};if(args.p_key.endsWith(':travel-search'))assert.equal(args.p_key,'workspace:'+workspaceId+':travel-search');else assert.match(args.p_key,/^user-a:/);return {data:true,error:null};}assert.equal(name,'travelpro_save_state');assert.equal(args.p_workspace,workspaceId);if(args.p_version!==stored.version)return {error:{code:'40001'}};stored={data:structuredClone(args.p_data),version:stored.version+1};writes++;return {data:stored.version,error:null};}};
  const user={id:'user-a',email:'test@example.invalid',user_metadata:{name:'Test'}};
  db.storage={from(bucket){assert.equal(bucket,'travelpro-private');return {async upload(key,bytes,options){calls.push({bucket,key,options});if(/[^a-z0-9/_.-]/i.test(key))return {error:{message:'Invalid key'}};return {data:{path:key},error:null};},async createSignedUploadUrl(key,options){calls.push({bucket,key,options});return {data:{signedUrl:'https://example.supabase.co/storage/v1/object/upload/sign/'+key+'?token=test'},error:null};},async download(key){calls.push({bucket,key});return Object.hasOwn(storedFiles,key)?{data:new Blob([storedFiles[key]]),error:null}:{data:null,error:{message:'not found'}};}};}};
  const access={workspace:workspaceId?{id:workspaceId,name:'Agency A',type:'operations'}:null,membershipRole:role,profile:null};
  class ApiResponse extends Response{static json(body,init){return new ApiResponse(JSON.stringify(body),{...init,headers:{...init?.headers,'Content-Type':'application/json'}});}static redirect(url){return new ApiResponse(null,{status:307,headers:{Location:String(url)}});}}
  const imports={
    '../wa-akg.mjs':waAKG,
    '../travel-search.mjs':travelSearch,
    '../travel-plans.mjs':travelPlans,
    '../docuseal.mjs':{docusealAccess:wid=>docusealAccess(wid,env)},
    '../air-service.mjs':{handleAir},'../air-store.mjs':{supabaseAirStore},'../atenda.mjs':atenda,
    "../ecosystem.mjs":ecosystem,
    '../grupo-mf-report.mjs':grupoMfReport,
    '../exchange.mjs':{exchangeRates:async()=>({rates:{BRL:1,USD:5,EUR:6},dates:{USD:'2026-10-01',EUR:'2026-10-01'},stale:false})},
    '../template-extraction.mjs':templateExtraction,
    '../visual-itinerary.mjs':visualItinerary,
    '../cos-support.mjs':cosSupport,
    'node:crypto':crypto,'./runtime.mjs':{ApiResponse,after:()=>{},cookies:async()=>({get:()=>undefined,delete:key=>calls.push({deletedCookie:key})})},
    '@supabase/supabase-js':{createClient:()=>{throw Error('Unexpected external auth');}},
    './clients.mjs':{createSupabaseServerClient:async()=>({auth:{signUp:async()=>({data:{user:null,session:null},error:signUpError}),getUser:async()=>({data:{user}}),getSession:async()=>({data:{session:{access_token:'header.'+Buffer.from(JSON.stringify({session_id:sessionId})).toString('base64url')+'.signature'}}}),signOut:async options=>{calls.push({signOut:options});return {error:null};}}}),createSupabaseAdminClient:()=>db,supabaseConfigured:()=>true},
    './access.mjs':{getUserAccessForUser:async()=>access,ensureAppAccessForUser:async()=>({access}),canManageWorkspace:a=>['owner','admin'].includes(a.membershipRole),resolvePostAuthPath:()=>'/portal'},
    '../initial-state.json':{default:initial},'../granatum.mjs':connectHarness?{...granatum,connectGranatum:async(db,wid,token)=>{calls.push({connectWorkspace:wid});return {connected:true};}}:granatum,'../finance-api.mjs':connectHarness?{...financeAPI,handleFinance:async()=>({})}:financeAPI,'../validation.mjs':validation,'../providers.mjs':{...providers,cosReply:async()=>null,remote:async()=>{throw Error('Unexpected provider request');}},
    '../integration-access.mjs':{...integrationAccess,isPlatformAdmin:id=>integrationAccess.isPlatformAdmin(id,env),requirePlatformAdmin:id=>integrationAccess.requirePlatformAdmin(id,env)},
    '../proposal-delivery.mjs':proposalDelivery,
    '../intake.mjs':{...intake,analyzeIntake:(config,input)=>intake.analyzeIntake(config,input,{request:async(url,options)=>{providerCalls.push({url,options});assert.equal(url,'https://api.openai.com/v1/responses');return {status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({draft:analyzedDraft,summary:'Pedido para Lisboa.',warnings:['Revise os dados antes de salvar.']})}]}]};}})}
  };
  const context=vm.createContext({process:{env},URL,Buffer,console,structuredClone,fetch:async()=>{throw Error('Unexpected external request');}});
  const module=new vm.SourceTextModule(readFileSync(new URL('../backend/supabase/app.mjs',import.meta.url),'utf8'),{context});
  await module.link(async name=>{const values=imports[name];assert.ok(values,'Unexpected import '+name);return new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v]of Object.entries(values))this.setExport(k,v);},{context});});await module.evaluate();
  const request=(path,method='GET',body,extra={})=>module.namespace.handle(new Request('http://localhost:3000/api/'+path,{method,headers:{Host:'localhost:3000',Origin:'http://localhost:3000','Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)}));
  return {request,state,calls,providerCalls,get writes(){return writes;},get stored(){return structuredClone(stored);}};
}
test('authenticated workspace queries are scoped to the selected agency',async()=>{const f=await fixture();const res=await f.request('workspace');assert.equal(res.status,200);assert.equal((await res.json()).state.agency,'Agency A');assert.ok(f.calls.length>1);assert.ok(f.calls.every(c=>c.filters.workspace_id==='agency-a'));});
test('Grupo MF report stays closed without a configured key and never reaches the database',async()=>{const f=await fixture();const res=await f.request('grupo-mf/relatorio','GET',undefined,{Authorization:'Bearer '+'x'.repeat(48)});assert.equal(res.status,503);assert.equal(f.calls.length,0);});
test('user without workspace cannot reach database',async()=>{const f=await fixture({workspaceId:null});const res=await f.request('workspace');assert.equal(res.status,403);assert.equal(f.calls.length,0);});
test('Supabase travel search is scoped to an authenticated workspace and never persists supplier results',async()=>{
  const denied=await fixture({workspaceId:null});
  for(const [path,method,body]of [['travel-search/providers','GET'],['travel-search','POST',{}]])assert.equal((await denied.request(path,method,body)).status,403);
  const f=await fixture({role:'member'}),before=f.stored;
  const ready=await f.request('travel-search/providers');assert.equal(ready.status,200);
  const catalog=await ready.json();assert.ok(catalog.providers.some(p=>p.id==='gecko-booking'&&!p.configured));
  const start=new Date(Date.now()+30*86400000).toISOString().slice(0,10),end=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
  const response=await f.request('travel-search','POST',{category:'hotels',destination:'Lisboa',start,end,providers:['gecko-booking'],workspace:'another-agency'});
  assert.equal(response.status,200);const result=await response.json();assert.equal(result.offers.length,0);assert.equal(result.summary.callsUsed,0);assert.equal(result.providers[0].status,'unconfigured');
  assert.equal(f.writes,0);assert.deepEqual(f.stored,before);assert.equal(f.providerCalls.length,0);
});
test('ordinary member cannot change agency configuration',async()=>{const f=await fixture({role:'member'});f.state.agency='Another agency';const res=await f.request('workspace','PUT',{version:1,state:f.state});assert.equal(res.status,403);assert.equal(f.writes,0);});
test('ordinary member can save operational data',async()=>{const f=await fixture({role:'member'});f.state.clients.push({id:'new-client',name:'Client',email:'',phone:''});const res=await f.request('workspace','PUT',{version:1,state:f.state});assert.equal(res.status,200);assert.equal(f.writes,1);});
test('stale versions cannot overwrite a newer workspace',async()=>{const f=await fixture({version:2});const res=await f.request('workspace','PUT',{version:1,state:f.state});assert.equal(res.status,409);assert.equal(f.writes,0);});
test('concurrent saves permit only one write for each version',async()=>{const f=await fixture();const results=await Promise.all([f.request('workspace','PUT',{version:1,state:f.state}),f.request('workspace','PUT',{version:1,state:f.state})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(f.writes,1);});
test('agency owner, admin and member cannot set platform integration secrets',async()=>{
  for(const role of ['owner','admin','member']){
    const f=await fixture({role});
    for(const service of ['openai','operator','payments','whatsapp']){const res=await f.request('integrations/'+service,'PUT',{config:{key:'test'}});assert.equal(res.status,403,role+' / '+service);assert.match((await res.json()).error,/equipe TravelPro/);}
    assert.equal(f.calls.length,0);assert.equal(f.writes,0);
  }
});

test('integration status hides technical configuration except from an exact platform ID',async()=>{
  const integrationConfigs={openai:{key:'fixture-secret',model:'fixture-model'},operator:{endpoint:'https://operator.example.invalid/api',key:'fixture-operator-secret'}};
  for(const platformAdminIds of ['', 'owner,admin,test@example.invalid,user-a-extra', ' user-a , user-b ']){
    const allowed=platformAdminIds.includes(' user-a '),f=await fixture({platformAdminIds,integrationConfigs});
    for(const route of ['workspace','integrations']){
      const res=await f.request(route);assert.equal(res.status,200);const data=await res.json();assert.equal(data.capabilities.platformAdmin,allowed);
      assert.ok(!JSON.stringify(data).includes('fixture-secret'));assert.ok(!JSON.stringify(data).includes('fixture-operator-secret'));
      for(const service of data.services){assert.equal(service.management,'platform');assert.equal(Object.hasOwn(service,'config'),allowed);assert.equal(Object.hasOwn(service,'missing'),allowed);}
      const operator=data.services.find(item=>item.service==='operator');assert.equal(operator.configured,true);
      if(allowed){assert.equal(operator.config.endpoint,integrationConfigs.operator.endpoint);assert.equal(data.services.find(item=>item.service==='openai').config.model,'fixture-model');}
      else{assert.ok(!JSON.stringify(data.services).includes('fixture-model'));assert.ok(!JSON.stringify(data.services).includes('operator.example.invalid'));}
    }
  }
});

test('intake analysis requires configured AI and never persists text or a draft',async()=>{
  const missing=await fixture(),before=missing.stored;
  const unavailable=await missing.request('cos/intake/analyze','POST',{text:'Clara deseja ir para Lisboa.'});assert.equal(unavailable.status,503);assert.equal(missing.providerCalls.length,0);assert.equal(missing.writes,0);assert.deepEqual(missing.stored,before);
  const ready=await fixture({aiConfigured:true,role:'member'}),readyBefore=ready.stored;
  const analyzed=await ready.request('cos/intake/analyze','POST',{text:'Clara Intake deseja ir para Lisboa e prefere hotel central.'});assert.equal(analyzed.status,200);const result=await analyzed.json();assert.deepEqual(result.draft,analyzedDraft);assert.equal(result.mode,'ai');assert.equal(ready.providerCalls.length,1);assert.equal(ready.writes,0);assert.deepEqual(ready.stored,readyBefore);
});

test('reviewed intake persists once, replays an original version and rejects changed or stale requests',async()=>{
  const f=await fixture({role:'member'}),other=await fixture({workspaceId:'agency-b'});
  const payload={version:1,review:{requestId:crypto.randomUUID(),action:'attendance',draft:analyzedDraft}};
  const response=await f.request('cos/intake/execute','POST',payload);assert.equal(response.status,201);const created=await response.json();assert.equal(created.replayed,false);assert.equal(created.version,2);assert.equal(created.state.clients.length,1);assert.equal(created.state.trips.length,1);assert.equal(created.state.trips[0].client,created.clientId);assert.equal(created.state.trips[0].id,created.tripId);assert.equal(created.state.trips[0].datesPending,true);assert.equal(f.writes,1);
  const replayResponse=await f.request('cos/intake/execute','POST',payload);assert.equal(replayResponse.status,200);const replay=await replayResponse.json();assert.equal(replay.replayed,true);assert.equal(replay.version,created.version);assert.equal(replay.clientId,created.clientId);assert.equal(replay.tripId,created.tripId);assert.deepEqual(replay.state,created.state);assert.equal(f.writes,1);
  const changed=structuredClone(payload);changed.review.draft.destination='Madrid';assert.equal((await f.request('cos/intake/execute','POST',changed)).status,409);
  const stale={version:1,review:{requestId:crypto.randomUUID(),action:'client',draft:{name:'Stale client'}}};assert.equal((await f.request('cos/intake/execute','POST',stale)).status,409);assert.equal(f.writes,1);
  const foreign={version:1,review:{requestId:crypto.randomUUID(),action:'attendance',clientId:created.clientId,draft:{destination:'Porto'}}};assert.equal((await other.request('cos/intake/execute','POST',foreign)).status,422);assert.equal(other.writes,0);assert.equal(other.stored.data.clients.length,0);
  const ownResponse=await other.request('cos/intake/execute','POST',payload);assert.equal(ownResponse.status,201);const own=await ownResponse.json();assert.notEqual(own.clientId,created.clientId);assert.notEqual(own.tripId,created.tripId);assert.equal(own.replayed,false);
  assert.ok(f.calls.every(call=>call.filters.workspace_id==='agency-a'));assert.ok(other.calls.every(call=>call.filters.workspace_id==='agency-b'));
});

test('workspace saves cannot forge or erase server intake receipts',async()=>{
  const f=await fixture(),forged={requestId:crypto.randomUUID(),hash:'forged',clientId:'forged-client'};
  f.state.intakeReceipts=[forged];assert.equal((await f.request('workspace','PUT',{state:f.state,version:1})).status,200);assert.equal(Object.hasOwn(f.stored.data,'intakeReceipts'),false);
  const payload={version:2,review:{requestId:crypto.randomUUID(),action:'client',draft:{name:'Client only'}}};
  const response=await f.request('cos/intake/execute','POST',payload);assert.equal(response.status,201);const created=await response.json();assert.equal(created.state.trips.length,0);assert.equal(Object.hasOwn(created,'tripId'),false);
  const receipts=structuredClone(created.state.intakeReceipts);
  for(const incoming of [[],[forged],undefined]){
    const current=f.stored;current.data.intakeReceipts=incoming;
    assert.equal((await f.request('workspace','PUT',{state:current.data,version:current.version})).status,200);assert.deepEqual(f.stored.data.intakeReceipts,receipts);
  }
  const writes=f.writes,replayResponse=await f.request('cos/intake/execute','POST',payload);assert.equal(replayResponse.status,200);const replay=await replayResponse.json();assert.equal(replay.replayed,true);assert.equal(replay.state.clients.length,1);assert.equal(replay.version,f.stored.version);assert.equal(f.writes,writes);
});
test('member cannot trigger Granatum sync or restart',async()=>{const f=await fixture({role:'member'});const res=await f.request('finance/granatum/sync','POST',{restart:true});assert.equal(res.status,403);assert.equal(f.calls.length,0);});
test('ordinary members cannot connect Granatum or select another agency',async()=>{
 const f=await fixture({role:'member'});const res=await f.request('finance/granatum/connect','POST',{token:'test-token-not-a-real-credential',workspace:'another-agency'});
 assert.equal(res.status,403);assert.equal(f.calls.length,0);
});
test('Granatum setup uses the signed-in agency and ignores a supplied workspace id',async()=>{
 for(const role of ['owner','admin']){const f=await fixture({role,workspaceId:'wife-agency',connectHarness:true});const res=await f.request('finance/granatum/connect','POST',{token:'test-token-not-a-real-credential',workspace:'husband-agency'});assert.equal(res.status,200);assert.deepEqual(f.calls,[{connectWorkspace:'wife-agency'}]);assert.deepEqual(await res.json(),{connected:true});}
});
test('Granatum cron refuses requests without its dedicated credential',async()=>{const f=await fixture();const res=await f.request('cron/granatum','POST',{});assert.equal(res.status,401);assert.equal(f.calls.length,0);});

test('COS prepares attachment operations and executes them with concurrency protection in Supabase',async()=>{
  const f=await fixture();f.state.clients.push({id:'ana',name:'Ana Lima',email:'',phone:''});
  f.state.documents.push({id:'doc',name:'Voucher.pdf',type:'Anexo',content:'',file:{id:'file-one'}});
  assert.equal((await f.request('workspace','PUT',{state:f.state,version:1})).status,200);
  const chat=await f.request('cos/chat','POST',{text:'Vincule o voucher à Ana Lima',attachmentId:'file-one',version:2});
  assert.equal(chat.status,200);const prepared=await chat.json();assert.equal(prepared.mode,'operational');
  assert.equal(prepared.response.operation.clientId,'ana');assert.equal(f.stored.data.documents[0].clients,undefined);
  const wrong=await f.request('cos/documents/organize','POST',{operation:prepared.response.operation,version:2});assert.equal(wrong.status,409);
  const result=await f.request('cos/documents/organize','POST',{operation:prepared.response.operation,version:prepared.version});assert.equal(result.status,200);
  assert.deepEqual(f.stored.data.documents[0].clients,['ana']);assert.equal(f.stored.data.documents.length,1);
});

test('Supabase template extraction scopes private storage and leaves workspace unchanged',async()=>{
 const id='12345678-1234-4234-8234-123456789012/Modelo%20da%20ag%C3%AAncia.txt';
 const f=await fixture({role:'member',storedFiles:{['agency-a/'+id]:'Dia 1 - Lisboa\nTransfer contratado.'}});
 const res=await f.request('templates/extract','POST',{fileId:id});assert.equal(res.status,200);assert.match((await res.json()).days[0].text,/Transfer contratado/);assert.equal(f.writes,0);
 assert.equal(f.calls.find(c=>c.bucket).key,'agency-a/'+id);
 const other=await fixture({workspaceId:'agency-b',storedFiles:{['agency-a/'+id]:'private'}});
 assert.equal((await other.request('templates/extract','POST',{fileId:id})).status,404);
 assert.equal((await f.request('templates/extract','POST',{fileId:'../agency-b/'+id})).status,404);
 assert.equal(f.writes,0);
});

test('large original PDF upload is private, scoped and limited without passing bytes through serverless',async()=>{
 const f=await fixture();const res=await f.request('templates/upload','POST',{name:'Modelo da agência.pdf',size:6500000});assert.equal(res.status,200);const data=await res.json();assert.equal(data.direct,true);assert.ok(data.file.id);assert.equal(f.writes,0);const upload=f.calls.find(c=>c.bucket);assert.ok(upload.key.startsWith('agency-a/'));assert.equal(upload.options.upsert,false);
 for(const input of [{name:'../other.pdf',size:20},{name:'script.html',size:20},{name:'a.pdf',size:21000000}])assert.equal((await f.request('templates/upload','POST',input)).status,422);
 const noWorkspace=await fixture({workspaceId:null});assert.equal((await noWorkspace.request('templates/upload','POST',{name:'a.pdf',size:10})).status,403);
});

test('customer documents with spaces accents and symbols use valid private storage keys',async()=>{
 const f=await fixture();
 for(const name of ['Documento João.pdf','RG da Júlia (frente).jpg','Seguro 100% válido + cópia.pdf','证件.pdf']){
  const response=await f.request('files','POST',{name,base64:Buffer.from('isolated test document').toString('base64')});assert.equal(response.status,201);
  const file=await response.json();assert.equal(file.name,name);assert.match(file.id,/^[a-f0-9-]+\/[a-z0-9_-]+\.[a-z]+$/i);
  assert.equal(f.calls.at(-1).key,'agency-a/'+file.id);assert.equal(f.calls.at(-1).options.upsert,false);
 }
 const template=await f.request('templates/upload','POST',{name:'Roteiro São Paulo.pdf',size:1234});assert.equal(template.status,200);assert.match((await template.json()).file.id,/Roteiro-Sao-Paulo\.pdf$/);
});

test('ecosystem authorization requires the workspace owner and a confirmed email',async()=>{
 for(const role of ['member','admin','owner']){const f=await fixture({role});const res=await f.request('ecosystem/authorize','POST',{target:'vuei',challenge:'A'.repeat(43)});assert.equal(res.status,403);assert.equal(f.writes,0);}
});

test('Supabase organizer persists historical references with scope, version and revision guards',async()=>{
 const f=await fixture(),other=await fixture({workspaceId:'agency-b'});
 const body={version:1,plan:{name:'Pesquisa Lisboa',items:[{id:'published',category:'activities',title:'Passeio',provider:'native-civitatis',sourceUrl:'https://example.com/tour',price:{amount:150,currency:'BRL',basis:'from'},completeness:'complete',expiresAt:'2099-01-01T00:00:00Z'}]}};
 const created=await f.request('travel-plans','POST',body);assert.equal(created.status,201);const result=await created.json(),item=result.plan.items[0];
 assert.equal(item.savedReference,true);assert.equal(item.completeness,'unknown');assert.equal(item.expiresAt,'');assert.equal(result.version,2);
 assert.equal((await (await other.request('travel-plans')).json()).plans.length,0);assert.equal((await other.request('travel-plans/'+result.plan.id)).status,404);
 assert.equal((await f.request('travel-plans/'+result.plan.id,'PUT',{version:1,revision:1,plan:body.plan})).status,409);
 assert.equal((await f.request('travel-plans/'+result.plan.id,'DELETE',{version:2,revision:2})).status,409);
 const workspace=(await (await f.request('workspace')).json());workspace.state.travelPlans=[];assert.equal((await f.request('workspace','PUT',{version:workspace.version,state:workspace.state})).status,200);
 const listed=await (await f.request('travel-plans')).json();assert.equal(listed.plans.length,1);
 const updated=await f.request('travel-plans/'+result.plan.id,'PUT',{version:listed.version,revision:1,plan:{name:'Atualizado',items:[]}});assert.equal(updated.status,200);const changed=await updated.json();assert.equal(changed.plan.revision,2);
 const removed=await f.request('travel-plans/'+result.plan.id,'DELETE',{version:changed.version,revision:2});assert.equal(removed.status,200);assert.equal((await removed.json()).plans.length,0);
 assert.ok(f.calls.every(call=>call.filters.workspace_id==='agency-a'));
 const denied=await fixture({workspaceId:null});assert.equal((await denied.request('travel-plans')).status,403);assert.equal(denied.writes,0);
});

test('WA-AKG session controls require agency management and do not use submitted tenant ids',async()=>{
 const member=await fixture({role:'member'});assert.equal((await member.request('whatsapp/session')).status,403);assert.equal((await member.request('whatsapp/session','POST',{action:'start',workspaceId:'other'})).status,403);
 const owner=await fixture(),response=await owner.request('whatsapp/session');assert.equal(response.status,200);assert.equal((await response.json()).connected,false);assert.ok(owner.calls.every(c=>c.filters.workspace_id==='agency-a'));
});
test('Supabase WA-AKG signed callback saves to URL-scoped agency and rejects altered session',async()=>{
 const config={provider:'wa-akg',endpoint:'https://gateway.example.test',key:'fixture-key',sessionId:'travelpro-agency-a',webhookSecret:'fixture-secret'},f=await fixture({workspaceId:'11111111-1111-1111-1111-111111111111',integrationConfigs:{whatsapp:config}});
 const event={event:'message.received',sessionId:config.sessionId,timestamp:new Date().toISOString(),data:{key:{id:'inbound1',fromMe:false},from:'5511999999999@s.whatsapp.net',content:'Quero cotar Lisboa',chatType:'PERSONAL'}};
 const signature=e=>'sha256='+crypto.createHmac('sha256',config.webhookSecret).update(JSON.stringify(e)).digest('hex');
 assert.equal((await f.request('webhooks/wa-akg/11111111-1111-1111-1111-111111111111','POST',event,{'x-webhook-signature':'bad'})).status,403);
 const res=await f.request('webhooks/wa-akg/11111111-1111-1111-1111-111111111111','POST',event,{'x-webhook-signature':signature(event)});assert.equal(res.status,200,await res.clone().text());assert.equal(f.stored.data.whatsapp.threads.length,1);assert.equal(f.writes,1);
 await f.request('webhooks/wa-akg/11111111-1111-1111-1111-111111111111','POST',event,{'x-webhook-signature':signature(event)});assert.equal(f.writes,1);
 const changed={...event,sessionId:'other'};assert.equal((await f.request('webhooks/wa-akg/11111111-1111-1111-1111-111111111111','POST',changed,{'x-webhook-signature':signature(changed)})).status,403);assert.equal(f.writes,1);
});

test('logout remains available after workspace membership revocation',async()=>{const f=await fixture({workspaceId:null});const r=await f.request('auth/logout','POST',{});assert.equal(r.status,200);assert.deepEqual(JSON.parse(JSON.stringify(f.calls)),[{signOut:{scope:'local'}},{deletedCookie:'tp-recovery'}]);});
test('session reports an opaque stable activity scope and the server inactivity mode',async()=>{const f=await fixture();const r=await f.request('auth/session');assert.equal(r.status,200);const data=await r.json();assert.match(data.sessionKey,/^[a-f0-9]{64}$/);assert.equal(data.serverIdleEnforced,false);assert.equal(JSON.stringify(data).includes('signature'),false);});
test('session records activity without revoking when idle enforcement is off',async()=>{const sid='00000000-0000-4000-8000-0000000000aa';const f=await fixture({sessionId:sid});const r=await f.request('auth/session');assert.equal(r.status,200);const noted=f.calls.filter(c=>c.rpc==='travelpro_note_session');assert.equal(noted.length,1);assert.deepEqual({...noted[0].args},{p_session:sid,p_user:'user-a',p_workspace:'agency-a'});});
test('session activity is skipped for malformed session ids and never blocks the portal',async()=>{const plain=await fixture();assert.equal((await plain.request('auth/session')).status,200);assert.equal(plain.calls.some(c=>c.rpc==='travelpro_note_session'),false);const sid='00000000-0000-4000-8000-0000000000ab';const missing=await fixture({sessionId:sid,noteSession:{data:null,error:{code:'PGRST202'}}});assert.equal((await missing.request('auth/session')).status,200);const broken=await fixture({sessionId:sid,noteSession:new Error('network')});assert.equal((await broken.request('auth/session')).status,200);});

test('malformed WA-AKG callback credentials are rejected without querying the database',async()=>{const f=await fixture();assert.equal((await f.request('webhooks/wa-akg/not-a-uuid','POST',{})).status,403);assert.equal((await f.request('webhooks/wa-akg/not-a-uuid','POST',{}, {'x-webhook-signature':'sha256='+'a'.repeat(64)})).status,404);assert.equal(f.calls.length,0);});
test('air routes expose availability without secrets and require a trip owned by the authenticated workspace',async()=>{
  const f=await fixture();
  const status=await f.request('air/status');assert.equal(status.status,200);
  assert.deepEqual(await status.json(),{mode:'unavailable',canSearch:false,canIssue:false,order:null});
  const missing=await f.request('air/search','POST',{trip:'outside-agency'});assert.equal(missing.status,404);
  assert.ok(f.calls.every(c=>c.filters.workspace_id==='agency-a'));
  const guest=await fixture({workspaceId:null});assert.equal((await guest.request('air/status')).status,403);
});
test('DocuSeal access uses authenticated agency and stays disabled without installation',async()=>{const f=await fixture();const r=await f.request('signatures/access');assert.equal(r.status,200);assert.deepEqual(await r.json(),{provider:'docuseal',edition:'open-source',configured:false,automatic:false});});
test('Atenda key is manager-only and inbound calls need a valid key',async()=>{
  const member=await fixture({role:'member'});for(const method of ['GET','POST','DELETE'])assert.equal((await member.request('atenda/key',method,method==='GET'?undefined:{})).status,403);
  const f=await fixture();
  assert.equal((await f.request('atenda/v1/ping','GET',undefined,{Authorization:''})).status,401);
  assert.equal((await f.request('atenda/v1/attendances','POST',{externalId:'a',client:{name:'A'}},{Authorization:'Bearer tp_atenda_'+'0'.repeat(32)+'_'+'a'.repeat(43)})).status,401);
});

test('Supabase Meta webhook hands the conversation to the team on request and reopens a concluded one',async()=>{
 const key='ab'.repeat(32),appSecret='fixture-app-secret';
 const seal=value=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv),body=Buffer.concat([c.update(JSON.stringify(value)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64');};
 const f=await fixture({encryptionKey:key,metaConnections:[{workspace_id:'agency-a',service:'whatsapp',config:{phoneId:'123456789'},secret:seal({appSecret,verifyToken:'fixture-verify'})}]});
 const send=async(id,text)=>{const payload=({entry:[{changes:[{value:{metadata:{phone_number_id:'123456789'},contacts:[{wa_id:'5511988887777',profile:{name:'Cliente Meta'}}],messages:[{id,from:'5511988887777',timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body:text}}]}}]}]});
  return f.request('webhooks/whatsapp','POST',payload,{'x-hub-signature-256':'sha256='+crypto.createHmac('sha256',appSecret).update(JSON.stringify(payload)).digest('hex')});};
 let res=await send('wamid.meta1','Quero falar com um atendente, por favor');assert.equal(res.status,200,await res.clone().text());
 let thread=f.stored.data.whatsapp.threads.at(-1);assert.equal(thread.mode,'human');assert.equal(thread.channel,'live');assert.match(thread.events.at(-1),/atendimento humano/);
 const closed=f.stored;closed.data.whatsapp.threads.at(-1).mode='closed';
 res=await f.request('workspace','PUT',{version:closed.version,state:closed.data});assert.equal(res.status,200);
 res=await send('wamid.meta2','Oi, voltei com outra dúvida');assert.equal(res.status,200);
 thread=f.stored.data.whatsapp.threads.at(-1);assert.equal(thread.mode,'cos','a new message reopens a concluded conversation');assert.equal(thread.messages.length,2);
});
test('signup refusals from Supabase Auth explain the cause without echoing the e-mail',async()=>{
 const body={name:'Ana',agency:'Agência Teste',email:'ana@example.invalid',password:'senha-teste-123'};
 const cases=[[{code:'over_email_send_rate_limit',status:429},429,/Aguarde alguns minutos/],[{code:'weak_password',status:422},422,/vazamentos/],[{code:'email_address_invalid',status:400},422,/use outro/],[{code:'signup_disabled',status:422},503,/pausados/],[{code:'email_address_not_authorized',status:400},503,/ainda não está liberado/],[{code:'user_already_exists',status:422},409,/já tem uma conta/],[{status:500,name:'AuthApiError'},400,/Não foi possível criar a conta/]];
 const logged=[],original=console.error;console.error=(...args)=>logged.push(args.join(' '));
 try{for(const [error,status,message] of cases){const f=await fixture({signUpError:error});const res=await f.request('auth/register','POST',body);assert.equal(res.status,status,error.code);const text=(await res.json()).error;assert.match(text,message);}}
 finally{console.error=original;}
 assert.ok(logged.some(line=>line.includes('over_email_send_rate_limit')));
 assert.ok(!logged.some(line=>line.includes('ana@example.invalid')),'the e-mail never goes to the logs');
 const ok=await fixture();assert.match((await (await ok.request('auth/register','POST',body)).json()).message,/Confira seu e-mail/);
});
