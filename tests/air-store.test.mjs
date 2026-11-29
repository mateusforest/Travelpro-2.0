import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {sqliteAirStore} from '../backend/air-store.mjs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const agency='00000000-0000-0000-0000-000000000001';
const other='00000000-0000-0000-0000-000000000002';
const offer={agency,trip:'trip-1',id:'off_1',mode:'test',expiresAt:'2099-01-01T12:00:00Z',payload:{amount:'71.20'}};
const attempt={agency,trip:'trip-1',id:'request-1',offerId:'off_1',mode:'test',createdAt:'2026-11-29T12:00:00Z'};

test('SQLite air ledger isolates quotes, serializes purchases and preserves supplier confirmation through retries',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys=ON; CREATE TABLE agencies(id TEXT PRIMARY KEY);');
    for (const id of [agency,other]) db.prepare('INSERT INTO agencies VALUES(?)').run(id);
    db.exec(file('backend/migrations/004_air_orders.sql'));
    db.exec(file('backend/migrations/005_air_authorization.sql'));
    const repo=sqliteAirStore(db);
    repo.saveOffer(offer);repo.saveOffer({...offer,id:'off_2'});
    assert.equal(repo.getOffer(other,offer.id),null);
    assert.throws(()=>repo.saveOffer({...offer,trip:'elsewhere'}),/outro pedido/);
    assert.throws(()=>repo.claimOrder({...attempt,agency:other}),/FOREIGN KEY/);
    assert.equal(repo.claimOrder({...attempt,actor:'agency-manager'}).created,true);
    assert.equal(db.prepare('SELECT authorized_by FROM air_orders WHERE agency=? AND id=?').get(agency,attempt.id).authorized_by,'agency-manager');
    assert.equal(repo.claimOrder(attempt).created,false);
    const collision=repo.claimOrder({...attempt,id:'request-2',offerId:'off_2'});
    assert.equal(collision.created,false);assert.equal(collision.row.id,attempt.id);
    repo.finishOrder(agency,attempt.id,'unknown',{});
    assert.equal(repo.claimOrder({...attempt,id:'request-3',offerId:'off_2'}).created,false);
    repo.finishOrder(agency,attempt.id,'booked',{reference:'REF'});
    assert.equal(repo.finishOrder(agency,attempt.id,'rejected',{}).status,'booked');
    repo.finishOrder(agency,attempt.id,'issued',{ticket:'12345'});
    assert.deepEqual(repo.finishOrder(agency,attempt.id,'unknown',{}).result,{ticket:'12345'});
    assert.equal(repo.getOrder(other,attempt.trip,'test'),null);
    repo.saveOffer({...offer,id:'off_live',mode:'live'});
    assert.equal(repo.claimOrder({...attempt,mode:'live',id:'live-1',offerId:'off_live'}).created,true);
    repo.finishOrder(agency,'live-1','rejected',{});
    assert.equal(repo.claimOrder({...attempt,mode:'live',id:'live-retry',offerId:'off_live'}).row.status,'rejected');
    repo.saveOffer({...offer,id:'off_live_2',mode:'live'});
    assert.equal(repo.claimOrder({...attempt,mode:'live',id:'live-2',offerId:'off_live_2'}).created,true);
  } finally {db.close();}
});

test('PostgreSQL air migration enforces atomic claims, immutable agency links and private server grants',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create table public.workspaces(id uuid primary key);');
  await db.query('insert into public.workspaces values ($1),($2)',[agency,other]);
  await db.exec(file('supabase/migrations/20261129134808_air_orders.sql'));
  const save=(id,trip='trip-1')=>db.query('select public.travelpro_save_air_offer($1,$2,$3,$4,$5,$6)',[agency,id,trip,'test',offer.expiresAt,JSON.stringify(offer.payload)]);
  const claim=async(id,offerId,trip='trip-1')=>(await db.query('select public.travelpro_claim_air_order($1,$2,$3,$4,$5,$6) as record',[agency,id,trip,'test',offerId,attempt.createdAt])).rows[0].record;
  await db.exec('set role service_role');
  await save('off_1');await save('off_2');
  await assert.rejects(save('off_1','other-trip'),/scope_conflict/);
  const pair=await Promise.all([claim('request-1','off_1'),claim('request-2','off_2')]);
  assert.equal(pair.filter(r=>r.created).length,1);
  assert.equal(pair[0].row.id,pair[1].row.id);
  const current=pair.find(r=>r.created).row;
  const unused=current.offer_id==='off_1'?'off_2':'off_1';
  await db.query("update public.travelpro_air_orders set status='rejected' where id=$1",[current.id]);
  assert.equal((await claim('same-offer',current.offer_id)).created,false);
  assert.equal((await claim('new-offer',unused)).created,true);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(db.query('select * from public.travelpro_air_orders'),/permission denied/);
  await assert.rejects(claim('forbidden','off_1'),/permission denied/);
  await db.exec('reset role; set role anon');
  await assert.rejects(save('forbidden'),/permission denied/);
});
