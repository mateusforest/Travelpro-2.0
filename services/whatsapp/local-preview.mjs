// Isolated loopback preview: never loads the portal .env or production database.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {start} from './server.mjs';
import {signedHeaders} from '../../backend/whatsapp-protocol.mjs';
import {parseBridgeEvent} from '../../backend/whatsapp-bridge.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),directory=join(root,'services/whatsapp/data/local-preview');mkdirSync(directory,{recursive:true,mode:0o700});
const secrets=join(directory,'local.json');if(!existsSync(secrets))writeFileSync(secrets,JSON.stringify({key:randomBytes(32).toString('hex'),storage:randomBytes(32).toString('hex'),generation:randomBytes(16).toString('hex')}),{mode:0o600});
const local=JSON.parse(readFileSync(secrets)),origin='http://127.0.0.1:4174',wid='00000000-0000-4000-8000-000000000001';
await start({NODE_ENV:'development',HOST:'127.0.0.1',PORT:'3080',WHATSAPP_DATA_DIR:directory,WHATSAPP_STORAGE_KEY:local.storage,TRAVELPRO_WHATSAPP_SECRET:local.key,TRAVELPRO_WHATSAPP_CALLBACK:origin+'/api/webhooks/whatsapp-baileys'});
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TravelPro · teste local do WhatsApp</title><link rel="stylesheet" href="/portal.css"><link rel="stylesheet" href="/connections.css"><style>body{padding:32px;background:#f3f4f2}main{max-width:740px;margin:auto}.commerce-panel{padding:28px}button{margin-top:16px}dialog{width:min(620px,92vw);max-height:90vh;overflow:auto;border:0;border-radius:24px;padding:28px}dialog::backdrop{background:#15251eb0}</style><main><h1>WhatsApp TravelPro</h1><section class="commerce-panel"><h2>Teste local do conector próprio</h2><p>Este ambiente está isolado da produção. Use um número de teste. O QR Code vincula esse número somente a este computador.</p><p>Podemos verificar a conexão e o recebimento. Nenhuma resposta será enviada automaticamente. Fechar o serviço interrompe o teste.</p><button class="primary-button" id="open">Conectar número de teste</button><p id="received" role="status">Nenhuma mensagem de teste recebida nesta execução.</p></section></main><dialog id="portal-dialog"><div class="dialog-top"><h2 id="title"></h2><button class="outline-button" id="close">Fechar</button></div><div id="dialog-body"></div></dialog><script src="/whatsapp-connect.js"></script><script>const dialog=document.querySelector('dialog');document.querySelector('#close').onclick=()=>dialog.close();const api={async request(path,options={}){const r=await fetch('/api'+path,{method:options.method||'GET',headers:{'Content-Type':'application/json'},body:options.body?JSON.stringify(options.body):undefined});const result=await r.json();if(!r.ok)throw Error(result.error);return result;}};document.querySelector('#open').onclick=()=>TravelWhatsApp.open({api,showDialog(title,body){document.querySelector('#title').textContent=title;document.querySelector('#dialog-body').innerHTML=body;dialog.showModal();}});setInterval(async()=>{const d=await(await fetch('/received')).json();document.querySelector('#received').textContent=d.count+' mensagem(ns) de teste recebida(s) nesta execução. Conteúdo não exibido nem salvo pelo painel de teste.';},5000);</script></html>`;
const seen=new Set();
const server=createServer(async(req,res)=>{
 const send=(status,data,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(typeof data==='string'?data:JSON.stringify(data));};
 try{
  if(req.headers.host!=='127.0.0.1:4174')return send(403,{error:'Localhost only'});
  if(req.method==='GET'&&req.url==='/')return send(200,html,'text/html; charset=utf-8');
  if(req.method==='GET'&&['/portal.css','/connections.css','/whatsapp-connect.js'].includes(req.url))return send(200,readFileSync(join(root,'dist',req.url.slice(1)),'utf8'),req.url.endsWith('.js')?'text/javascript':'text/css');
  if(req.method==='GET'&&req.url==='/received')return send(200,{count:seen.size});
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>64000)return send(413,{error:'Too large'});chunks.push(chunk);}const raw=Buffer.concat(chunks).toString('utf8');
  if(req.url==='/api/webhooks/whatsapp-baileys'&&req.method==='POST'){const e=parseBridgeEvent(raw,req.headers,{TRAVELPRO_WHATSAPP_SECRET:local.key});if(e.workspaceId!==wid||e.generation!==local.generation)return send(403,{error:'Wrong session'});seen.add(e.id);return send(200,{ok:true});}
  const action={'/api/whatsapp/connection':'status','/api/whatsapp/connect':'connect','/api/whatsapp/disconnect':'disconnect'}[req.url];
  if(!action)return send(404,{error:'Not found'});
  if(action==='status'?req.method!=='GET':req.method!=='POST'||req.headers.origin!==origin)return send(403,{error:'Origem inválida.'});
  if(action==='connect'&&JSON.parse(raw).consent!==true)return send(422,{error:'Confirme a autorização.'});
  const path='/v1/sessions/'+wid+'/'+action,body=JSON.stringify({generation:local.generation});const r=await fetch('http://127.0.0.1:3080'+path,{method:'POST',headers:signedHeaders(local.key,'POST',path,body),body,signal:AbortSignal.timeout(15000)});send(r.status,{available:true,...await r.json()});
 }catch(e){send(e.status||500,{error:e.status?e.message:'Não foi possível concluir o teste local.'});}
});server.listen(4174,'127.0.0.1',()=>console.log('Isolated preview: '+origin));
