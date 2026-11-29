import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mount} from '../dist/air-sales-ui.mjs';

const offer={id:'found',amount:'140.00',currency:'USD',expiresAt:'2099-04-10T12:00:00Z',passengerCount:1,requiresPassport:true,conditions:{change:{allowed:true,amount:"20.00",currency:"USD"},refund:{allowed:false}},slices:[{origin:'GRU',destination:'LIS',segments:[{origin:'GRU',destination:'LIS',departingAt:'2099-04-08T19:35:00',arrivingAt:'2099-04-09T07:20:00',carrier:'Companhia de teste',flightNumber:'XX 143',baggage:[{passenger:1,type:'checked',quantity:1}],termsUrl:'https://example.test/terms'}]}]};
const trip={id:'t1',client:'c1',title:'Pedido Portugal',start:'2099-04-08',end:'',travelers:1};
const confirmed={id:'order',status:'issued',mode:'test',providerOrderId:'ord_test',reference:'TEST01',tickets:['0123'],passengers:[{name:'ANA LIMA',tickets:['0123']}],amount:'150.00',currency:'USD',slices:offer.slices};
const tick=()=>new Promise(r=>setTimeout(r,2));
async function setup(t,options={}){
  const dom=new JSDOM('<main id="desk"></main>',{url:'http://localhost/portal.html'});t.after(()=>dom.window.close());
  const {window:w}=dom,root=w.document.querySelector('main'),calls=[],notices=[];
  const config={mode:'test',canSearch:true,canIssue:true,...options.status};
  let order=options.order,download;
  w.URL.createObjectURL=blob=>{download=blob;return 'blob:test';};
  w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
  const api={async request(path,settings){
    calls.push({path,settings});
    if(path.startsWith('/air/status'))return {...config,order};
    if(path==='/air/search')return {mode:config.mode,offers:[offer]};
    if(path==='/air/reprice')return {mode:options.reviewMode||config.mode,offer:{...offer,id:'reviewed',amount:'150.00'}};
    if(path==='/air/orders'){
      if(options.fail){order=options.afterFailure;throw Object.assign(Error('Resposta pendente'),{status:0});}
      order=confirmed;return {order};
    }
    throw Error(path);
  }};
  await mount(root,{api,esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),tripId:options.global?'':trip.id,trips:[trip],client:()=>({name:'Ana',email:'ana@example.test',phone:'+5511999999999'}),onOrder:(...args)=>notices.push(args)});
  function form(name){const f=root.querySelector('[data-air-form="'+name+'"]');assert.ok(f,name);return f;}
  async function send(name,values={}){
    const f=form(name);for(const [key,value] of Object.entries(values))f.elements.namedItem(key).value=value;
    f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();
  }
  async function click(key){const b=root.querySelector('[data-air="'+key+'"]');assert.ok(b,key);b.click();await tick();}
  return {root,calls,notices,form,send,click,download:()=>download};
}
async function choose(f){
  await f.send('search',{origin:'GRU',destination:'LIS',start:trip.start,travelers:'1'});
  assert.match(f.root.textContent,/XX 143/);assert.match(f.root.textContent,/multa de USD/);assert.match(f.root.textContent,/despachada · 1 volume/);assert.ok(f.root.querySelector('a[href="https://example.test/terms"]'));await f.click('offer');
}
async function review(f){
  await choose(f);
  assert.match(f.root.textContent,/preço foi atualizado/);
  await f.send('passengers',{'p0-givenName':'Ana','p0-familyName':'Lima','p0-bornOn':'1997-05-23','p0-gender':'f','p0-title':'ms','p0-number':'ABC123','p0-country':'br','p0-expiresOn':'2099-12-31'});
  assert.match(f.root.textContent,/Revisar e emitir/);
}
test('linked air checkout revalidates, requires explicit consent and downloads a provider-backed receipt',async t=>{
  const f=await setup(t,{global:true,status:{localDemo:true}});
  await f.send('trip',{trip:'t1'});await review(f);
  assert.match(f.root.textContent,/Demonstração local/);assert.match(f.root.textContent,/Simular emissão/);
  await f.send('issue');assert.equal(f.calls.filter(x=>x.path==='/air/orders').length,0);
  f.form('issue').elements.confirmed.checked=true;await f.send('issue');
  const order=f.calls.find(x=>x.path==='/air/orders').settings;
  assert.ok(order.signal);assert.equal(order.body.offerId,'reviewed');assert.equal(order.body.amount,'150.00');assert.equal(order.body.currency,'USD');assert.equal(order.body.mode,'test');assert.equal(order.body.confirmed,true);
  assert.deepEqual(order.body.passengers[0].passport,{number:'ABC123',country:'BR',expiresOn:'2099-12-31'});
  assert.match(f.root.textContent,/Bilhetes emitidos/);assert.match(f.root.textContent,/TEST01/);assert.match(f.root.textContent,/ANA LIMA/);assert.match(f.root.textContent,/0123/);
  await f.click('download');assert.equal(f.download().type,'text/html;charset=utf-8');assert.equal(f.notices.length,1);
});
test('a lost order response reconciles without resending, and distinguishes a booking from ticket issuance',async t=>{
  const f=await setup(t,{fail:true,afterFailure:{...confirmed,status:'booked',tickets:[],passengers:[]}});
  await review(f);f.form('issue').elements.confirmed.checked=true;await f.send('issue');
  assert.match(f.root.textContent,/Reserva confirmada/);assert.doesNotMatch(f.root.textContent,/Bilhetes emitidos/);
  await f.click('status');assert.equal(f.calls.filter(x=>x.path==='/air/orders').length,1);
});
test('uncertain orders only permit status reads, even when a status read has no record yet',async t=>{
  const f=await setup(t,{fail:true});await review(f);f.form('issue').elements.confirmed.checked=true;await f.send('issue');await f.click('status');
  assert.match(f.root.textContent,/Confirmando o resultado/);assert.equal(f.root.querySelector('form'),null);assert.equal(f.calls.filter(x=>x.path==='/air/orders').length,1);
});
test('unavailable agencies and read-only agents never see a purchase control',async t=>{
  const off=await setup(t,{status:{mode:'unavailable',canSearch:false,canIssue:false}});
  assert.match(off.root.textContent,/indisponível/);assert.equal(off.root.querySelector('form'),null);
  const readOnly=await setup(t,{status:{mode:'live',canIssue:false}});await choose(readOnly);
  assert.match(readOnly.root.textContent,/Tarifa revalidada/);assert.equal(readOnly.root.querySelector('form'),null);
});
test('a changed service mode requires a fresh review before passengers can be entered',async t=>{
  const f=await setup(t,{reviewMode:'live'});await choose(f);assert.match(f.root.textContent,/ambiente da venda mudou/);assert.equal(f.root.querySelector('form'),null);
});
test('existing tickets remain accessible when the connection is offline',async t=>{
  const f=await setup(t,{status:{mode:'unavailable',canSearch:false},order:confirmed});assert.match(f.root.textContent,/TEST01/);assert.match(f.root.textContent,/Ambiente de teste/);assert.equal(f.root.querySelector('[data-air="search-form"]'),null);
});
