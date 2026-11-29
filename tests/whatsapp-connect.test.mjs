import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const source=readFileSync(new URL('../dist/whatsapp-connect.js',import.meta.url),'utf8');
function fixture(t,request){
 const dom=new JSDOM('<dialog><h2></h2><div id="body"></div></dialog>',{runScripts:'outside-only',url:'https://travelpro.test/agente.html'});t.after(()=>dom.window.close());const w=dom.window,d=w.document;w.eval(source);
 return {w,d,open:()=>w.TravelWhatsApp.open({api:{request},showDialog(title,html){d.querySelector('h2').textContent=title;d.querySelector('#body').innerHTML=html;d.querySelector('dialog').open=true;}})};
}
test('unconfigured gateway displays truthful status without QR or connect action',async t=>{
 const f=fixture(t,async()=>({available:false,status:'unavailable'}));await f.open();assert.match(f.d.body.textContent,/Falta ativar o servidor/);assert.equal(f.d.querySelector('[data-wa-command="connect"]'),null);assert.equal(f.d.querySelector('img'),null);
});
test('connection requires consent and displays errors inside modal',async t=>{
 let calls=0;const f=fixture(t,async(path,options)=>{calls++;if(path.endsWith('/connect')){assert.equal(options.body.consent,true);throw Error('Servidor indisponível');}return {available:true,status:'disconnected'};});await f.open();assert.equal(f.d.querySelector('[data-wa-command="connect"]').disabled,true);
 const checkbox=f.d.querySelector('input');checkbox.checked=true;checkbox.dispatchEvent(new f.w.Event('change',{bubbles:true}));f.d.querySelector('[data-wa-command="connect"]').click();await new Promise(r=>setImmediate(r));assert.equal(calls,2);assert.match(f.d.querySelector('[role="alert"]').textContent,/Servidor indisponível/);
});
test('QR renders only inline PNG and disconnect needs deliberate second action',async t=>{
 const calls=[];const f=fixture(t,async(path)=>{calls.push(path);return {available:true,status:path.endsWith('/disconnect')?'disconnected':'connected',phone:'5511999999999',qr:'https://untrusted.test/image'};});await f.open();assert.equal(f.d.querySelector('img'),null);f.d.querySelector('[data-wa-command="review"]').click();assert.equal(calls.length,1);f.d.querySelector('[data-wa-command="disconnect"]').click();await new Promise(r=>setImmediate(r));assert.equal(calls[1],'/whatsapp/disconnect');assert.match(f.d.body.textContent,/Número desconectado/);
});
