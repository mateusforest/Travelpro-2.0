// Integração Atenda → TravelPro.
// Cada agência gera uma chave própria no portal. O Atenda envia a chave no cabeçalho
// Authorization e abre atendimentos nessa agência. Só o hash da chave fica guardado.
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {fail} from './validation.mjs';

export const ATENDA_SERVICE='atenda';
export const ATENDA_DAILY_LIMIT=300;
const sha=value=>createHash('sha256').update(value).digest('hex');
const KEY=/^tp_atenda_([a-f0-9]{32})_([A-Za-z0-9_-]{43})$/;
const DATE=/^\d{4}-\d{2}-\d{2}$/;

export function newAtendaKey(workspaceId,now=new Date()){
  const hex=String(workspaceId).replace(/-/g,'').toLowerCase();
  if(!/^[a-f0-9]{32}$/.test(hex))fail(500,'Identificador da agência inválido para gerar a chave.');
  const key='tp_atenda_'+hex+'_'+randomBytes(32).toString('base64url');
  return {key,record:{keyHash:sha(key),keyPreview:key.slice(0,14)+'…'+key.slice(-4),createdAt:now.toISOString()}};
}

// Lê "Authorization: Bearer <chave>" e devolve a chave e a agência embutida nela.
export function readAtendaKey(header){
  const match=/^Bearer\s+(\S+)$/.exec(String(header||''));
  const parts=match&&KEY.exec(match[1]);
  if(!parts)return null;
  const h=parts[1];
  return {key:match[1],workspaceId:`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`};
}

export function atendaKeyMatches(record,key){
  if(typeof record?.keyHash!=='string'||!/^[a-f0-9]{64}$/.test(record.keyHash))return false;
  const a=Buffer.from(record.keyHash,'hex'),b=Buffer.from(sha(key),'hex');
  return a.length===b.length&&timingSafeEqual(a,b);
}

export function atendaStatus(record){
  return {active:Boolean(record?.keyHash),keyPreview:record?.keyPreview||'',createdAt:record?.createdAt||'',lastUsedAt:record?.lastUsedAt||''};
}

const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const digits=value=>String(value||'').replace(/\D/g,'');
// Mesmo número com ou sem DDI (ex.: 5511988887777 e 11988887777).
const samePhone=(a,b)=>Boolean(a&&b)&&(a===b||(Math.min(a.length,b.length)>=10&&(a.endsWith(b)||b.endsWith(a))));

export function validateAtendaAttendance(input){
  if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Envie um objeto JSON.');
  const externalId=text(input.externalId,120);
  if(!externalId||!/^[A-Za-z0-9_.:-]+$/.test(externalId))fail(422,'Informe externalId com até 120 caracteres (letras, números, _ . : -).');
  const client=input.client&&typeof input.client==='object'?input.client:{};
  const name=text(client.name,120),phone=digits(client.phone).slice(0,15),email=text(client.email,254).toLowerCase();
  if(!name)fail(422,'Informe client.name.');
  if(email&&!/^\S+@\S+\.\S+$/.test(email))fail(422,'client.email inválido.');
  if(phone&&phone.length<8)fail(422,'client.phone inválido.');
  const start=text(input.start,10),end=text(input.end,10);
  if((start&&!DATE.test(start))||(end&&!DATE.test(end)))fail(422,'Use datas no formato AAAA-MM-DD.');
  if(start&&end&&end<start)fail(422,'A volta não pode ser antes da ida.');
  let travelers=null;
  if(input.travelers!==undefined&&input.travelers!==null){
    if(!Number.isInteger(input.travelers)||input.travelers<1||input.travelers>100)fail(422,'travelers deve ser um número inteiro entre 1 e 100.');
    travelers=input.travelers;
  }
  return {externalId,name,phone,email,destination:text(input.destination,200),origin:text(input.origin,200),request:text(input.request,4000),conversationUrl:text(input.conversationUrl,500),start,end,travelers};
}

// Cria (ou devolve, se o externalId já foi recebido) o cliente e o atendimento no estado da agência.
export function applyAtendaAttendance(state,input,{now=new Date(),uid=randomUUID}={}){
  const data=validateAtendaAttendance(input);
  const existing=state.trips.find(t=>t.atenda?.externalId===data.externalId);
  if(existing)return {created:false,trip:existing,client:state.clients.find(c=>c.id===existing.client)};
  // Uma chave vazada não pode lotar a agência: no máximo ATENDA_DAILY_LIMIT pedidos novos em 24 horas.
  const since=now.getTime()-864e5;
  if(state.trips.filter(t=>t.atenda&&Date.parse(t.atenda.receivedAt)>since).length>=ATENDA_DAILY_LIMIT)fail(429,"Limite diário de pedidos do Atenda atingido. Tente novamente amanhã ou fale com o suporte do TravelPro.");
  let client=state.clients.find(c=>!c.deletedAt&&(samePhone(digits(c.phone),data.phone)||(data.email&&String(c.email||'').toLowerCase()===data.email)));
  const newClient=!client;
  if(newClient){
    client={id:uid(),name:data.name,phone:data.phone,email:data.email,notes:'',origin:'Atenda',tag:'Lead',status:'Prospect'};
    state.clients.push(client);
  }
  const destination=data.destination||'A definir';
  const datesKnown=Boolean(data.start&&data.end);
  const link=data.conversationUrl&&/^https:\/\//i.test(data.conversationUrl)?'\nConversa no Atenda: '+data.conversationUrl:'';
  const trip={
    id:uid(),createdAt:now.toISOString(),client:client.id,
    title:destination==='A definir'?'Viagem de '+client.name:destination+' · '+client.name,
    destination,origin:data.origin,start:data.start,end:data.end,datesPending:!datesKnown,
    travelers:data.travelers||1,travelersPending:!data.travelers,value:0,status:'Novo pedido',
    notes:(data.request+link).trim(),participants:[client.id],reservations:[],
    atenda:{externalId:data.externalId,receivedAt:now.toISOString(),...(link?{conversationUrl:data.conversationUrl}:{})}
  };
  state.trips.push(trip);
  return {created:true,trip,client,newClient};
}

export function atendaResult(result,origin){
  return {id:result.trip.id,created:result.created,clientId:result.client?.id||result.trip.client,status:result.trip.status,url:origin+'/portal.html#viagem/'+encodeURIComponent(result.trip.id)};
}
