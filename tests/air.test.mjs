import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleAir} from '../backend/air-service.mjs';
import {sqliteAirStore} from '../backend/air-store.mjs';

const trip = 'trip-1', now = Date.parse('2099-02-01T14:00:00Z');
const query = {trip, origin:'GRU',destination:'LIS',start:'2099-04-23',end:'',travelers:1};
const pax = {givenName:'Nome',familyName:'Fictício',bornOn:'2050-01-01',gender:'f',title:'ms',email:'synthetic@example.invalid',phone:'+5511988880000'};
const slices = [{segments:[{origin:{iata_code:'GRU'},destination:{iata_code:'LIS'},departing_at:'2099-04-23T20:00:00',arriving_at:'2099-04-24T09:00:00',
  operating_carrier:{name:'Test airline'},marketing_carrier:{iata_code:'ZZ'},marketing_carrier_flight_number:'100'}]}];
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE agencies(id TEXT PRIMARY KEY); INSERT INTO agencies VALUES('agency'),('other');");
  db.exec(readFileSync(new URL('../backend/migrations/004_air_orders.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../backend/migrations/005_air_authorization.sql',import.meta.url),'utf8'));
  const repo = sqliteAirStore(db);
  const fixture = {db, repo, env:{DUFFEL_ACCESS_TOKEN:'duffel_test_synthetic'}, manager:true, agencies:['agency','other'],
    offer:{id:'off_example',live_mode:false,total_amount:'1500.52',total_currency:'EUR',expires_at:'2099-02-01T14:25:00Z',passengers:[{id:'pas_example'}],slices:structuredClone(slices)}, created:[], calls:[]};
  const getWorkspace = ()=>({state:{trips:[{id:trip,client:'client'},{id:'otherTrip',client:'client'}]}});
  const json = (data,status=200)=>Response.json({data},{status});
  async function fetcher(url,opts) {
    const {pathname,searchParams} = new URL(url);
    assert.equal(new URL(url).origin,'https://api.duffel.com');
    assert.equal(opts.redirect,'error');
    const body = opts.body ? JSON.parse(opts.body).data : undefined;
    fixture.calls.push({pathname,method:opts.method,body});
    if(pathname==='/air/offer_requests') {
      assert.equal(opts.headers['Duffel-Version'],'v2');assert.equal(opts.headers.Authorization,'Bearer '+fixture.env.DUFFEL_ACCESS_TOKEN);
      assert.equal(searchParams.get('return_offers'),'false');
      return json({id:'orq_example',live_mode:fixture.offer.live_mode},201);
    }
    if(pathname==='/air/offers')return json([fixture.offer]);
    if(pathname==='/air/offers/off_example')return json(fixture.offer);
    if(pathname==='/air/orders' && opts.method==='POST'){
      const result = {id:'ord_example',live_mode:fixture.offer.live_mode,offer_id:fixture.offer.id,metadata:body.metadata,booking_reference:'TESTPNR',slices,
        total_amount:fixture.offer.total_amount,total_currency:fixture.offer.total_currency,passengers:body.passengers,
        documents:[{type:'electronic_ticket',unique_identifier:'0001000000000',passenger_ids:['pas_example']}]};
      fixture.created.push(result);
      return fixture.onOrder ? fixture.onOrder(result) : json(result,201);
    }
    if(pathname==='/air/orders' && opts.method==='GET') {
      assert.equal(searchParams.get('offer_id'),fixture.offer.id);
      return json(fixture.created);
    }
    throw Error('Unexpected request');
  }
  fixture.run=(action,input={},extra={})=>handleAir({action,method:action==='status'?'GET':'POST',input,env:fixture.env,agency:'agency',manager:fixture.manager,
    repo,getWorkspace,fetcher,clock:()=>now,...extra});
  fixture.prepare=async()=>{
    const {offers}=await fixture.run('search',query);
    const {offer}=await fixture.run('reprice',{trip,offerId:offers[0].id});
    return {trip,offerId:offer.id,amount:offer.amount,currency:offer.currency,mode:'test',confirmed:true,passengers:[pax]};
  };
  return fixture;
}

test('airline offer and issued ticket use the reviewed price, workspace and one durable claim', async t=>{
  const f=fixture(t),checkout=await f.prepare();
  const results=await Promise.all([f.run('orders',checkout),f.run('orders',checkout)]);
  assert.ok(results.some(r=>r.order.status==='issued'));assert.equal(results[0].order.id,results[1].order.id);
  assert.equal(f.created.length,1);
  const payload=f.calls.find(call=>call.pathname==='/air/orders'&&call.method==='POST').body;
  assert.deepEqual(payload.selected_offers,['off_example']);
  assert.deepEqual(payload.payments,[{type:'balance',amount:'1500.52',currency:'EUR'}]);
  assert.equal(payload.passengers[0].id,'pas_example');
  const {order}=await f.run('status',{trip});
  assert.equal(order.reference,'TESTPNR');assert.equal(order.mode,'test');assert.deepEqual(order.tickets,['0001000000000']);
  assert.equal(order.slices[0].segments[0].carrier,'Test airline');
  assert.ok(!JSON.stringify(f.db.prepare('SELECT payload FROM air_offers').all()).includes(pax.email));
  assert.deepEqual(order.passengers,[{name:pax.givenName+' '+pax.familyName,tickets:['0001000000000']}]);
  for(const privateValue of [pax.email,pax.phone,pax.bornOn])assert.ok(!JSON.stringify(f.db.prepare('SELECT result FROM air_orders').all()).includes(privateValue));
  await f.run('orders',checkout);assert.equal(f.created.length,1);
});

test('missing central activation, foreign offers, unreviewed fares, changed prices and missing passports cannot book',async t=>{
  const f=fixture(t);
  const availability=await f.run('status',{}, {env:{},getWorkspace:()=>assert.fail('global status does not load workspace')});
  assert.deepEqual(availability,{mode:'unavailable',canSearch:false,canIssue:false,order:null});
  await assert.rejects(f.run('search',query,{env:{}}),/ativada/);
  await assert.rejects(f.run('search',{...query,trip:'foreign'}),/Atendimento/);
  const {offers}=await f.run('search',query);
  let checkout={trip,offerId:offers[0].id,mode:'test',confirmed:true,amount:'1500.52',currency:'EUR',passengers:[pax]};
  await assert.rejects(f.run('orders',checkout),/Atualize e confira/);
  await assert.rejects(f.run('reprice',checkout,{agency:'other'}),/Oferta não/);
  await assert.rejects(f.run('reprice',{...checkout,trip:'otherTrip'}),/Oferta não/);
  checkout=await f.prepare();
  await assert.rejects(f.run('orders',{...checkout,confirmed:false}),/confirme/);
  await assert.rejects(f.run('orders',{...checkout,mode:'live'}),/ambiente/);
  await assert.rejects(f.run('orders',{...checkout,currency:'BRL'}),/Atualize/);
  await assert.rejects(f.run('orders',checkout,{manager:false}),/responsável/);
  f.offer.total_amount='1500.53';
  await assert.rejects(f.run('orders',checkout),/mudou/);
  f.offer.passenger_identity_documents_required=true;f.offer.supported_passenger_identity_document_types=['passport'];
  checkout=await f.prepare();
  await assert.rejects(f.run('orders',checkout),/passaporte/);
  await assert.rejects(f.run('orders',checkout,{clock:()=>now+3600000}),/venceu/);
  assert.equal(f.created.length,0);
});

test('unknown, including a lost 201 response, is recovered by read-only lookup and all tickets must be present',async t=>{
  const f=fixture(t);
  const checkout=await f.prepare();
  f.onOrder=order=>{order.documents=[];throw Error('lost response');};
  assert.equal((await f.run('orders',checkout)).order.status,'unknown');
  const another=await f.prepare();
  assert.equal((await f.run('orders',another)).order.status,'unknown');
  const order=f.created[0], meta=order.metadata;
  order.metadata={travelpro_order:'someone-else'};
  assert.equal((await f.run('status',{trip})).order.status,'unknown');
  order.metadata=meta;
  assert.equal((await f.run('status',{trip})).order.status,'booked');
  order.documents=[{type:'electronic_ticket',unique_identifier:'0001000000000',passenger_ids:['pas_unrelated']}];
  assert.equal((await f.run('status',{trip})).order.status,'booked');
  order.documents[0].passenger_ids=['pas_example'];
  assert.equal((await f.run('status',{trip})).order.status,'issued');assert.equal(f.created.length,1);
});

test('live requires platform authorization and explicit live intent; documented rejection is terminal for that offer',async t=>{
  const f=fixture(t);f.env.DUFFEL_ACCESS_TOKEN='duffel_live_synthetic';f.offer.live_mode=true;
  assert.equal((await f.run('status')).canSearch,false);
  f.env.DUFFEL_LIVE_AGENCY_IDS='unrelated, agency';
  const checkout=await f.prepare();
  await assert.rejects(f.run('orders',checkout),/ambiente/);
  f.onOrder=()=>Response.json({errors:[{code:'insufficient_balance'}]},{status:422});
  const rejected=await f.run('orders',{...checkout,mode:'live'});
  assert.equal(rejected.order.status,'rejected');assert.match(rejected.order.message,/Saldo/);
  const next=await f.prepare();
  await assert.rejects(f.run('orders',{...next,mode:'live'}),/encerrada/);
  assert.equal(f.created.length,1);
  f.env.DUFFEL_ACCESS_TOKEN='duffel_test_synthetic';
  assert.equal((await f.run('status',{trip})).order.mode,'live');
});

test('fare conditions and baggage retain unknown values, penalty currencies, passenger and segment scope',async t=>{
  const f=fixture(t);
  f.offer.conditions={change_before_departure:{allowed:true,penalty_amount:'0.00',penalty_currency:'USD'},refund_before_departure:{allowed:true,penalty_amount:null,penalty_currency:null}};
  f.offer.slices[0].conditions={change_before_departure:{allowed:false}};
  f.offer.slices[0].segments[0].passengers=[{passenger_id:'pas_example',baggages:[{type:'checked',quantity:0},{type:'carry_on',quantity:1}]}];
  const {offers}=await f.run('search',query);
  const shown=offers[0];
  assert.deepEqual(shown.conditions,{change:{allowed:true,amount:'0.00',currency:'USD'},refund:{allowed:true,amount:null,currency:null}});
  assert.equal(shown.slices[0].change.allowed,false);
  assert.deepEqual(shown.slices[0].segments[0].baggage,[{passenger:1,type:'checked',quantity:0},{passenger:1,type:'carry_on',quantity:1}]);
  const checkout=await f.prepare();
  f.offer.slices[0].segments[0].passengers[0].baggages[1].quantity=0;
  await assert.rejects(f.run('orders',checkout),/mudou/);
  f.offer.intended_payment_methods=[{type:'card'}];
  assert.deepEqual((await f.run('search',query)).offers,[]);
  await assert.rejects(f.run('reprice',{trip,offerId:shown.id}),/pagamento/);
  assert.equal(f.created.length,0);
});
