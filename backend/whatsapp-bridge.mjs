import {signedHeaders,verifySignature,workspacePattern,directJidPattern} from './whatsapp-protocol.mjs';
import {remote,safeEndpoint} from './providers.mjs';
import {fail} from './validation.mjs';
export function bridgeAvailable(env=process.env){return !!env.TRAVELPRO_WHATSAPP_URL&&/^[a-f0-9]{64}$/i.test(env.TRAVELPRO_WHATSAPP_SECRET||'');}
export async function bridgeCall(wid,action,data={}, {env=process.env,request=remote}={}){
 if(!bridgeAvailable(env))fail(503,'A conexão por QR Code está preparada, mas o servidor de WhatsApp ainda precisa ser ativado pela equipe TravelPro.');
 if(!workspacePattern.test(wid)||!['status','connect','disconnect','send'].includes(action))fail(422,'Conexão inválida.');
 const base=new URL(safeEndpoint(env.TRAVELPRO_WHATSAPP_URL));if(base.pathname!=='/'||base.search)fail(503,'Revise o endereço do servidor de WhatsApp.');
 const path='/v1/sessions/'+wid+'/'+action,body=JSON.stringify(data);
 return request(base.origin+path,{method:'POST',headers:signedHeaders(env.TRAVELPRO_WHATSAPP_SECRET,'POST',path,body),body});
}
export function parseBridgeEvent(raw,headers,env=process.env){
 if(Buffer.byteLength(raw)>64000)fail(413,'Evento muito grande.');
 if(!verifySignature(env.TRAVELPRO_WHATSAPP_SECRET,'POST','/api/webhooks/whatsapp-baileys',raw,headers))fail(403,'Assinatura inválida.');
 let e;try{e=JSON.parse(raw);}catch{fail(400,'Evento inválido.');}
 if(!workspacePattern.test(e.workspaceId)||!/^[a-f0-9]{32}$/.test(e.generation||'')||e.type!=='message'||!directJidPattern.test(e.jid||'')||typeof e.id!=='string'||!e.id||e.id.length>200||typeof e.text!=='string'||e.text.length>10000||!Number.isFinite(e.timestamp)||e.timestamp>Date.now()+60000)fail(422,'Evento inválido.');
 return e;
}
