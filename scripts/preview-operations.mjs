// Local-only preview: synthetic records, a temporary database and no provider credentials.
import {mkdtempSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createApp} from '../backend/app.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const origin='http://127.0.0.1:4187';
const directory=mkdtempSync(path.join(os.tmpdir(),'travelpro-operations-preview-'));
const app=createApp({directory,dist:path.join(root,'dist'),env:{},origin});
await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(4187,'127.0.0.1',resolve);});
let cookie='',csrf='';
async function request(route,method='GET',body){
  const headers={Origin:origin,Cookie:cookie,'X-CSRF-Token':csrf};
  if(body)headers['Content-Type']='application/json';
  const response=await fetch(origin+'/api'+route,{method,headers,body:body?JSON.stringify(body):undefined});
  if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
  const data=await response.json();
  if(!response.ok)throw new Error(JSON.stringify(data));
  if(data.csrf)csrf=data.csrf;
  return data;
}
function date(offset=0){const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
try{
  await request('/auth/register','POST',{name:'Agente de exemplo',agency:'Agência exemplo · prévia',email:'preview@travelpro.test',password:'TravelPro-preview-2026'});
  const {state,version}=await request('/workspace');
  state.clients=[{id:'preview-c1',name:'Marina Costa',email:'marina@example.invalid',phone:'',notes:'Prefere hotéis próximos ao centro e tempo livre para explorar.'},{id:'preview-c2',name:'Rafael Lima',email:'rafael@example.invalid',phone:'',notes:'Viagem em família.'},{id:'preview-c3',name:'Beatriz Alves',email:'beatriz@example.invalid',phone:'',notes:'Primeira viagem para a Europa.'}];
  state.trips=[{id:'preview-t1',client:'preview-c1',title:'Portugal a dois',destination:'Lisboa e Porto',start:date(40),end:date(48),travelers:2,value:0,status:'Em cotação',notes:'Apresentar duas opções de hotel e manter um dia livre em Lisboa.',participants:['preview-c1']},{id:'preview-t2',client:'preview-c2',title:'Férias em família',destination:'Santiago',start:'',end:'',datesPending:true,travelers:1,travelersPending:true,value:0,status:'Novo pedido',notes:'Ainda vai confirmar as datas e a quantidade de viajantes.',participants:['preview-c2']},{id:'preview-t3',client:'preview-c3',title:'Itália com calma',destination:'Roma e Florença',start:date(7),end:date(17),travelers:2,value:0,status:'Confirmada',notes:'Conferir os documentos e as orientações antes do embarque.',participants:['preview-c3']}];
  state.budgets=[{id:'preview-b1',client:'preview-c1',trip:'preview-t1',name:'Portugal a dois · opção central',destination:'Lisboa e Porto',start:date(40),end:date(48),travelers:2,valid:date(),status:'Enviado',items:[{name:'Pacote ilustrativo para duas pessoas',qty:1,unit:14800}],discount:0}];
  state.events=[{id:'preview-e1',trip:'preview-t1',title:'Retornar sobre a proposta de Portugal',date:date(),time:'15:00',type:'Retorno'},{id:'preview-e2',trip:'preview-t3',title:'Conferir documentos de embarque',date:date(1),time:'10:00',type:'Tarefa'}];
  await request('/workspace','PUT',{state,version});
  console.log('Prévia isolada: '+origin+'/portal.html');
  console.log('Conta fictícia: preview@travelpro.test / TravelPro-preview-2026');
  console.log('Dados temporários: '+directory);
}catch(error){await app.close();throw error;}
process.on('SIGINT',async()=>{await app.close();process.exit(0);});
