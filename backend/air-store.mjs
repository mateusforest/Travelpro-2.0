import {fail} from './validation.mjs';

function order(row) {
  if (!row) return null;
  return {
    id:row.id, agency:row.agency, trip:row.trip, mode:row.mode, offerId:row.offer_id,
    status:row.status, createdAt:row.created_at, result:row.result ?? null
  };
}

function claim(created, row, attempt) {
  if (!row || row.trip !== attempt.trip || row.mode !== attempt.mode || (row.id === attempt.id && row.offer_id !== attempt.offerId)) {
    fail(409,'Esta tentativa já está vinculada a outra cotação.');
  }
  return {created, row:order(row)};
}

// A late timeout or rejection must never erase a confirmed order or ticket.
function predecessors(status) {
  if (status === 'issued' || status === 'booked') return ['pending','unknown','booked'];
  if (status === 'unknown' || status === 'rejected') return ['pending','unknown'];
  throw Error('Estado de emissão inválido.');
}

function sqliteRow(row) {
  return row && {...row, result:row.result ? JSON.parse(row.result) : null};
}

export function sqliteAirStore(db) {
  return {
    saveOffer({id,agency,trip,mode,expiresAt,payload}) {
      const horizon=new Date(Date.now()-86400000).toISOString();
      db.prepare(`DELETE FROM air_offers WHERE agency=? AND expires_at<?
        AND NOT EXISTS (SELECT 1 FROM air_orders r WHERE r.agency=air_offers.agency AND r.offer_id=air_offers.id)`).run(agency,horizon);
      const changed=db.prepare(`INSERT INTO air_offers(agency,id,trip,mode,expires_at,payload) VALUES(?,?,?,?,?,?)
        ON CONFLICT(agency,id) DO UPDATE SET expires_at=excluded.expires_at,payload=excluded.payload
        WHERE air_offers.trip=excluded.trip AND air_offers.mode=excluded.mode`).run(agency,id,trip,mode,expiresAt,JSON.stringify(payload));
      if (!changed.changes) fail(409,'A oferta já está vinculada a outro pedido.');
    },
    getOffer(agency,id) {
      const row=db.prepare('SELECT * FROM air_offers WHERE agency=? AND id=?').get(agency,id);
      return row ? {agency,id,trip:row.trip,mode:row.mode,expiresAt:row.expires_at,payload:JSON.parse(row.payload)} : null;
    },
    claimOrder(attempt) {
      const {id,agency,trip,mode,offerId,createdAt}=attempt;
      db.exec('BEGIN IMMEDIATE');
      try {
        const inserted=db.prepare(`INSERT INTO air_orders(agency,id,trip,mode,offer_id,created_at,authorized_by,status)
          VALUES(?,?,?,?,?,?,?,'pending') ON CONFLICT DO NOTHING`).run(agency,id,trip,mode,offerId,createdAt,attempt.actor??null);
        const row=db.prepare(`SELECT * FROM air_orders WHERE agency=? AND
          (id=? OR (mode=? AND offer_id=?) OR (trip=? AND mode=? AND status<>'rejected'))
          ORDER BY (id=?) DESC,(status<>'rejected') DESC LIMIT 1`).get(agency,id,mode,offerId,trip,mode,id);
        const result=claim(Boolean(inserted.changes),sqliteRow(row),attempt);
        db.exec('COMMIT');
        return result;
      } catch (error) {db.exec('ROLLBACK');throw error;}
    },
    finishOrder(agency,id,status,result) {
      const allowed=predecessors(status);
      db.prepare('UPDATE air_orders SET status=?,result=? WHERE agency=? AND id=? AND status IN ('+allowed.map(()=>'?').join(',')+')')
        .run(status,JSON.stringify(result??null),agency,id,...allowed);
      return order(sqliteRow(db.prepare('SELECT * FROM air_orders WHERE agency=? AND id=?').get(agency,id)));
    },
    getOrder(agency,trip,mode) {
      const query='SELECT * FROM air_orders WHERE agency=? AND trip=?'+(mode?' AND mode=?':'')+' ORDER BY created_at DESC,rowid DESC LIMIT 1';
      return order(sqliteRow(db.prepare(query).get(agency,trip,...(mode?[mode]:[]))));
    }
  };
}

function read({data,error}) {
  if (!error) return data;
  if (['42P01','42883','PGRST202','PGRST205'].includes(error.code)) fail(503,'A equipe TravelPro precisa aplicar a migração de emissão aérea.');
  if (error.code==='PT409') fail(409,'A oferta já está vinculada a outro pedido.');
  throw Object.assign(new Error('Não foi possível consultar ou guardar a operação aérea.'),{status:503});
}

export function supabaseAirStore(db) {
  const orders=()=>db.from('travelpro_air_orders');
  return {
    async saveOffer({id,agency,trip,mode,expiresAt,payload}) {
      read(await db.rpc('travelpro_save_air_offer',{p_agency:agency,p_id:id,p_trip:trip,p_mode:mode,p_expires:expiresAt,p_payload:payload}));
    },
    async getOffer(agency,id) {
      const row=read(await db.from('travelpro_air_offers').select('*').eq('agency',agency).eq('id',id).maybeSingle());
      return row ? {id,agency,trip:row.trip,mode:row.mode,expiresAt:row.expires_at,payload:row.payload} : null;
    },
    async claimOrder(attempt) {
      const {id,agency,trip,mode,offerId,createdAt}=attempt;
      const result=read(await db.rpc('travelpro_claim_air_order',{p_agency:agency,p_id:id,p_trip:trip,p_mode:mode,p_offer:offerId,p_created:createdAt,p_actor:attempt.actor??null}));
      return claim(result.created,result.row,attempt);
    },
    async finishOrder(agency,id,status,result) {
      const changed=read(await orders().update({status,result}).eq('agency',agency).eq('id',id).in('status',predecessors(status)).select('*').maybeSingle());
      return order(changed||read(await orders().select('*').eq('agency',agency).eq('id',id).maybeSingle()));
    },
    async getOrder(agency,trip,mode) {
      let query=orders().select('*').eq('agency',agency).eq('trip',trip);
      if (mode) query=query.eq('mode',mode);
      return order(read(await query.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle()));
    }
  };
}
