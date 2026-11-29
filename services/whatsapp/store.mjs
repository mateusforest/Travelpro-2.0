import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
export function openStore(directory,key,codec=JSON){
 if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('WHATSAPP_STORAGE_KEY must be 64 hex characters');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const db=new DatabaseSync(join(directory,'gateway.sqlite'));try{chmodSync(join(directory,'gateway.sqlite'),0o600);}catch{}
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS sessions(wid TEXT PRIMARY KEY,generation TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,phone TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS vault(wid TEXT NOT NULL,name TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(wid,name));
 CREATE TABLE IF NOT EXISTS outbox(wid TEXT NOT NULL,id TEXT NOT NULL,fingerprint TEXT NOT NULL,status TEXT NOT NULL,remote TEXT,PRIMARY KEY(wid,id));
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,wid TEXT NOT NULL,value TEXT NOT NULL,next INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS nonces(id TEXT PRIMARY KEY,expires INTEGER NOT NULL);`);
 const encrypt=(scope,value)=>{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);c.setAAD(Buffer.from(scope));const bytes=Buffer.concat([c.update(JSON.stringify(value,codec.replacer)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),bytes]).toString('base64');};
 const decrypt=(scope,value)=>{const b=Buffer.from(value,'base64'),c=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),b.subarray(0,12));c.setAAD(Buffer.from(scope));c.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]).toString(),codec.reviver);};
 return {db,
 get(wid,name){const r=db.prepare('SELECT value FROM vault WHERE wid=? AND name=?').get(wid,name);return r?decrypt(wid+':'+name,r.value):null;},
 put(wid,name,value){if(value==null){db.prepare('DELETE FROM vault WHERE wid=? AND name=?').run(wid,name);return;}db.prepare('INSERT OR REPLACE INTO vault VALUES(?,?,?)').run(wid,name,encrypt(wid+':'+name,value));},
 reset(wid){db.prepare('DELETE FROM vault WHERE wid=?').run(wid);db.prepare('DELETE FROM events WHERE wid=?').run(wid);db.prepare('UPDATE sessions SET active=0,phone=NULL WHERE wid=?').run(wid);},
 enqueue(id,wid,value){db.prepare('INSERT OR IGNORE INTO events(id,wid,value) VALUES(?,?,?)').run(id,wid,encrypt(wid+':event',value));},
 event(row){return decrypt(row.wid+':event',row.value);},
 nonce(id){db.prepare('DELETE FROM nonces WHERE expires<?').run(Date.now());try{db.prepare('INSERT INTO nonces VALUES(?,?)').run(id,Date.now()+120000);return true;}catch{return false;}},
 close(){db.close();}
 };
}
