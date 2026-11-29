import test from 'node:test';
import assert from 'node:assert/strict';
import {docusealAccess} from '../backend/docuseal.mjs';
const config=(map,mode='production')=>({NODE_ENV:mode,TRAVELPRO_DOCUSEAL_WORKSPACES:JSON.stringify(map)});
test('DocuSeal only exposes the current workspace destination',()=>{
 const env=config({a:'https://sign-a.example',b:'https://sign-b.example'});
 assert.equal(docusealAccess('a',env).url,'https://sign-a.example');
 assert.equal(docusealAccess('c',env).configured,false);
 assert.equal(docusealAccess('a',env).automatic,false);
 assert.equal(docusealAccess('toString',env).configured,false);
});
test('DocuSeal rejects unsafe destinations and malformed configuration',()=>{
 for(const value of ['javascript:alert(1)','http://sign.example','http://localhost:3090','https://user:password@sign.example','https://sign.example/?token=secret','https://sign.example/#token','https://sign.example/admin',null])assert.equal(docusealAccess('a',config({a:value})).configured,false);
 for(const value of ['null','[]','{'])assert.equal(docusealAccess('a',{TRAVELPRO_DOCUSEAL_WORKSPACES:value}).configured,false);
 assert.equal(docusealAccess('a',config({a:'http://127.0.0.1:3090'},'development')).url,'http://127.0.0.1:3090');
});
