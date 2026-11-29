import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {verifySignature,signedHeaders,workspacePattern} from '../../backend/whatsapp-protocol.mjs';
import {openStore} from './store.mjs';
import {createGateway} from './gateway.mjs';
export function httpServer({gateway,store,secret}){
 const limits=new Map();
 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(code,body)=>{res.writeHead(code);res.end(JSON.stringify(body));};
  try{
   if(req.method==='GET'&&req.url==='/health')return reply(200,{ok:true,service:'travelpro-whatsapp'});
   const match=/^\/v1\/sessions\/([^/]+)\/(status|connect|disconnect|send)$/.exec(req.url||'');
   if(req.method!=='POST'||!match||!workspacePattern.test(match[1]))return reply(404,{error:'Rota não encontrada.'});
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>4000000){reply(413,{error:'Solicitação muito grande.'});return;}chunks.push(chunk);}const raw=Buffer.concat(chunks).toString('utf8');
   if(!verifySignature(secret,'POST',req.url,raw,req.headers)||!store.nonce(req.headers['x-tp-nonce']))return reply(403,{error:'Acesso não autorizado.'});
   const [_,wid,action]=match;let data;try{data=JSON.parse(raw);}catch{return reply(400,{error:'Dados inválidos.'});}
   if(!/^[a-f0-9]{32}$/.test(data?.generation||''))return reply(422,{error:'Sessão inválida.'});
   const now=Date.now();for(const [key,v]of limits)if(now-v.at>60000)limits.delete(key);const key=wid+':'+action,v=limits.get(key)||{at:now,n:0};if(++v.n>(action==='status'?30:action==='send'?30:10))return reply(429,{error:'Aguarde antes de tentar novamente.'});limits.set(key,v);
   if(action==='status')return reply(200,await gateway.status(wid,data.generation));
   if(action==='connect'){gateway.connect(wid,data.generation);return reply(200,await gateway.status(wid,data.generation));}
   if(action==='disconnect'){await gateway.disconnect(wid,data.generation);return reply(200,{status:'disconnected'});}
   reply(200,await gateway.send(wid,data));
  }catch(e){reply(e.status||500,{error:e.status?e.message:'Não foi possível concluir no servidor de WhatsApp.'});}
 });
}
export async function start(env=process.env){
 const secret=env.TRAVELPRO_WHATSAPP_SECRET;if(!/^[a-f0-9]{64}$/i.test(secret||''))throw Error('Configure TRAVELPRO_WHATSAPP_SECRET');
 const callback=new URL(env.TRAVELPRO_WHATSAPP_CALLBACK||'');
 if(callback.pathname!=='/api/webhooks/whatsapp-baileys'||callback.username||callback.password||callback.search||callback.hash||(callback.protocol!=='https:'&&!(env.NODE_ENV!=='production'&&callback.protocol==='http:'&&['localhost','127.0.0.1'].includes(callback.hostname))))throw Error('Invalid callback URL');
 const {default:makeSocket,initAuthCreds,proto,BufferJSON,normalizeMessageContent}=await import('@whiskeysockets/baileys');
 const {default:pino}=await import('pino'),{default:qr}=await import('qrcode');
 const store=openStore(env.WHATSAPP_DATA_DIR||'./data',env.WHATSAPP_STORAGE_KEY,BufferJSON);
 const gateway=createGateway({store,makeSocket,initCreds:initAuthCreds,proto,normalize:normalizeMessageContent,logger:pino({level:'silent'}),qrImage:value=>qr.toDataURL(value,{width:280,margin:2}),callbackURL:callback.href,secret,sign:signedHeaders,maxSessions:Number(env.WHATSAPP_MAX_SESSIONS)||100});
 const server=httpServer({gateway,store,secret});server.requestTimeout=30000;server.headersTimeout=10000;
 await new Promise(resolve=>server.listen(Number(env.PORT)||3080,env.HOST||'127.0.0.1',resolve));gateway.restore();
 console.log('TravelPro WhatsApp ready on port '+server.address().port);
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{gateway.stop();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),5000).unref();});
 return {server,gateway,store};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))start().catch(e=>{console.error(e.message);process.exitCode=1;});
