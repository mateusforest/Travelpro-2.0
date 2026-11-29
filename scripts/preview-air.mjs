// Local UI preview. All supplier responses, prices and tickets in this process are fictional.
import {randomUUID} from 'node:crypto';
import {existsSync,mkdtempSync,realpathSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createApp} from '../backend/app.mjs';

const requests=new Map(),offers=new Map(),orders=new Map();
const id=prefix=>prefix+'_'+randomUUID().replaceAll('-','');
function supplier(url,options) {
  const endpoint=new URL(url);
  if(endpoint.origin!=='https://api.duffel.com')throw Error('Fornecedor externo indisponível nesta prévia.');
  const route=endpoint.pathname,body=options.body&&JSON.parse(options.body).data;
  const send=(data,status=200)=>Response.json({data},{status});
  if(route==='/air/offer_requests'&&options.method==='POST'){
    const requestId=id('orq');
    const choices=[0,1].map(index=>{
      const passengers=body.passengers.map(()=>({id:id('pas')}));
      const slices=body.slices.map(s=>{
        const time=index===0?'08':'16',arrival=index===0?'10':'18';
        return {segments:[{origin:{iata_code:s.origin},destination:{iata_code:s.destination},
          departing_at:s.departure_date+'T'+time+':00:00',arriving_at:s.departure_date+'T'+arrival+':15:00',
          marketing_carrier:{iata_code:'XX'},operating_carrier:{name:'Companhia de demonstração'},marketing_carrier_flight_number:String(100+index),
          passengers:passengers.map(p=>({passenger_id:p.id,baggages:[{type:'carry_on',quantity:1},{type:'checked',quantity:index}]}))}]};
      });
      const offer={id:id('off'),live_mode:false,passengers,slices,expires_at:new Date(Date.now()+20*60000).toISOString(),
        total_currency:'BRL',total_amount:((420+index*145)*slices.length*passengers.length).toFixed(2),passenger_identity_documents_required:false,
        conditions:{change_before_departure:{allowed:true,penalty_amount:index?'0.00':'75.00',penalty_currency:'BRL'},
          refund_before_departure:{allowed:Boolean(index),penalty_amount:index?'50.00':null,penalty_currency:index?'BRL':null}}};
      offers.set(offer.id,offer);return offer;
    });
    requests.set(requestId,choices);
    return send({id:requestId,live_mode:false},201);
  }
  if(route==='/air/offers')return send(requests.get(endpoint.searchParams.get('offer_request_id'))||[]);
  if(route.startsWith('/air/offers/'))return send(offers.get(route.split('/').at(-1))||null);
  if(route==='/air/orders'&&options.method==='POST'){
    const offer=offers.get(body.selected_offers[0]);
    if(!offer||Date.parse(offer.expires_at)<=Date.now())return Response.json({errors:[{code:'offer_expired'}]},{status:422});
    const reference='DEMO'+randomUUID().slice(0,4).toUpperCase();
    const receipt={id:id('ord'),metadata:body.metadata,offer_id:offer.id,live_mode:false,booking_reference:reference,
      total_amount:offer.total_amount,total_currency:offer.total_currency,slices:offer.slices,
      payment_status:{awaiting_payment:false},passengers:body.passengers.map(({id,given_name,family_name})=>({id,given_name,family_name})),
      documents:body.passengers.map((p,i)=>({type:'electronic_ticket',unique_identifier:reference+'-'+(i+1),passenger_ids:[p.id]}))};
    orders.set(offer.id,receipt);return send(receipt,201);
  }
  if(route==='/air/orders'&&options.method==='GET'){
    const receipt=orders.get(endpoint.searchParams.get('offer_id'));return send(receipt?[receipt]:[]);
  }
  return Response.json({errors:[{code:'unknown_preview_route'}]},{status:404});
}

const origin='http://127.0.0.1:4188';
const resume=process.argv[2];
const directory=resume?realpathSync(resume):mkdtempSync(path.join(os.tmpdir(),'travelpro-air-preview-'));
if(resume&&(path.dirname(directory)!==realpathSync(os.tmpdir())||!path.basename(directory).startsWith('travelpro-air-preview-')||!existsSync(path.join(directory,'travelpro.sqlite'))))throw Error('Use uma base temporária desta prévia.');
const app=createApp({directory,dist:fileURLToPath(new URL('../dist/',import.meta.url)),
  env:{DUFFEL_ACCESS_TOKEN:'duffel_test_local_preview'},origin,airPreview:{fetch:supplier}});
await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(4188,'127.0.0.1',resolve);});
const email='preview@travelpro.test',password='TravelPro-preview-2026';
async function seed(){
  const register=await fetch(origin+'/api/auth/register',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({name:'Agente de exemplo',agency:'Agência de demonstração',email,password})});
  if(!register.ok)throw Error('Não foi possível iniciar a agência temporária.');
  const session=await register.json();
  const headers={Origin:origin,'Content-Type':'application/json',Cookie:register.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':session.csrf};
  const {state,version}=await (await fetch(origin+'/api/workspace',{headers})).json();
  const start=new Date(Date.now()+35*86400000).toISOString().slice(0,10),end=new Date(Date.now()+42*86400000).toISOString().slice(0,10);
  state.clients.push({id:'air-preview-c',name:'Ana de Exemplo',email:'ana@example.invalid',phone:'',notes:''});
  state.trips.push({id:'air-preview-t',client:'air-preview-c',title:'Recife · Ana de Exemplo',destination:'Recife',origin:'GRU',
    start,end,travelers:1,value:0,status:'Novo pedido',participants:['air-preview-c'],notes:'Viagem para Recife.'});
  const saved=await fetch(origin+'/api/workspace',{method:'PUT',headers,body:JSON.stringify({state,version})});
  if(!saved.ok)throw Error('Não foi possível criar o atendimento fictício.');
}
try {
  if(!resume)await seed();
  console.log('Demonstração local com preços fictícios: '+origin+'/cotacao.html');
  console.log('Acesso da demonstração: '+email+' / '+password);
} catch (error) {await app.close();throw error;}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await app.close();process.exit(0);});
