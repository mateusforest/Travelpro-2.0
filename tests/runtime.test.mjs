import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import * as runtime from '../backend/supabase/runtime.mjs';

test('production API starts with Vercel default module restrictions',()=>{
  const result=spawnSync(process.execPath,['scripts/verify-serverless-startup.mjs'],{
    cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:25000
  });
  assert.equal(result.error,undefined);
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/API inicializada/);
});

test('cookie contexts remain isolated across simultaneous requests',async()=>{
  const run=value=>runtime.withRequest(new Request('https://example.com/api/auth/session',{headers:{Cookie:'session='+value}}),async()=>{
    await new Promise(resolve=>setImmediate(resolve));
    const jar=runtime.cookies();assert.equal(jar.get('session').value,value);
    jar.set('session',value+'-refreshed',{httpOnly:true,secure:true,sameSite:'lax',path:'/'});
    return runtime.ApiResponse.json({ok:true});
  });
  const [a,b]=await Promise.all([run('first'),run('second')]);
  assert.match(a.headers.getSetCookie()[0],/^session=first-refreshed;/);
  assert.match(b.headers.getSetCookie()[0],/^session=second-refreshed;/);
  assert.match(a.headers.getSetCookie()[0],/HttpOnly; Secure; SameSite=lax/);
});

test('Vercel adapter restores rewritten API path and preserves independent cookies',async()=>{
  const saved=Object.fromEntries(['VERCEL','VERCEL_ENV','TRAVELPRO_PUBLIC_URL'].map(k=>[k,process.env[k]]));
  Object.assign(process.env,{VERCEL:'1',VERCEL_ENV:'production',TRAVELPRO_PUBLIC_URL:'https://www.usetravelpro.com'});
  try{
    let calls=0;
    const imports={
      './app.mjs':{async handle(request){calls++;assert.equal(new URL(request.url).pathname,'/api/auth/login');assert.equal((await request.json()).email,'test@example.com');const jar=runtime.cookies();jar.set('first','one',{httpOnly:true,secure:true});jar.set('second','two',{httpOnly:true,secure:true});return runtime.ApiResponse.json({ok:true});}},
      './runtime.mjs':runtime
    };
    const module=new vm.SourceTextModule(readFileSync(new URL('../backend/supabase/node-handler.mjs',import.meta.url),'utf8'));
    await module.link(async name=>{const values=imports[name];return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,value] of Object.entries(values))this.setExport(key,value);});});await module.evaluate();
    const req={url:'/api/index?route=auth/login',method:'POST',headers:{host:'www.usetravelpro.com',origin:'https://www.usetravelpro.com','content-type':'application/json'},body:{email:'test@example.com'}};
    const headers={};const res={setHeader(k,v){headers[k.toLowerCase()]=v;},end(body){this.body=JSON.parse(body.toString());}};
    await module.namespace.default(req,res);assert.equal(res.statusCode,200);assert.equal(headers['set-cookie'].length,2);assert.equal(calls,1);
    await module.namespace.default({...req,headers:{...req.headers,host:'evil.example'}},res);assert.equal(res.statusCode,403);assert.equal(calls,1);
    for(const error of [new SyntaxError('Invalid JSON'),Object.assign(new Error('Invalid JSON'),{statusCode:400})]){const malformed={...req};Object.defineProperty(malformed,'body',{get(){throw error;}});await module.namespace.default(malformed,res);assert.equal(res.statusCode,400);assert.equal(calls,1);assert.deepEqual(res.body,{error:'Dados inválidos.'});}
  }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});

test('Vercel adapter passes webhook bodies byte for byte so signatures over escaped JSON still match',async()=>{
  const saved=Object.fromEntries(['VERCEL','VERCEL_ENV','TRAVELPRO_PUBLIC_URL'].map(k=>[k,process.env[k]]));
  Object.assign(process.env,{VERCEL:'1',VERCEL_ENV:'production',TRAVELPRO_PUBLIC_URL:'https://www.usetravelpro.com'});
  try{
    const raw='{"text":"Ol\u00e1","url":"https:\/\/x"}';let received;
    const imports={'./app.mjs':{async handle(request){received=await request.text();return runtime.ApiResponse.json({ok:true});}},'./runtime.mjs':runtime};
    const module=new vm.SourceTextModule(readFileSync(new URL('../backend/supabase/node-handler.mjs',import.meta.url),'utf8'));
    await module.link(async name=>{const values=imports[name];return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,value] of Object.entries(values))this.setExport(key,value);});});await module.evaluate();
    const req={url:'/api/webhooks/whatsapp',method:'POST',headers:{host:'www.usetravelpro.com','content-type':'application/json'},body:JSON.parse(raw),async *[Symbol.asyncIterator](){yield Buffer.from(raw);}};
    const res={setHeader(){},end(){}};
    await module.namespace.default(req,res);
    assert.equal(res.statusCode,200);assert.equal(received,raw,'the handler sees the original bytes, not JSON.stringify of the parsed body');
  }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
