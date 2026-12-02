import test from 'node:test';
import assert from 'node:assert/strict';
import {grupoMfAuthorized, grupoMfReport} from '../backend/grupo-mf-report.mjs';

const key = 'k'.repeat(48);

test('a rota fica fechada sem chave configurada e só aceita a chave exata', () => {
  assert.equal(grupoMfAuthorized('Bearer ' + key, undefined), null);
  assert.equal(grupoMfAuthorized('Bearer ' + key, 'curta'), null);
  assert.equal(grupoMfAuthorized(null, key), false);
  assert.equal(grupoMfAuthorized(key, key), false);
  assert.equal(grupoMfAuthorized('Bearer ' + key.slice(1) + 'x', key), false);
  assert.equal(grupoMfAuthorized('Bearer ' + key + 'k', key), false);
  assert.equal(grupoMfAuthorized('Bearer ' + key, key), true);
});

function fakeDb({states, finance, sessions}, now) {
  return {
    from(table) {
      const filters = [];
      const query = {
        select(_columns, options) { this.head = options?.head; return this; },
        gte(column, value) { filters.push(row => row[column] >= value); return this; },
        limit() { return this; },
        then(resolve) {
          const rows = {travelpro_state: states, travelpro_finance_entries: finance, travelpro_session_activity: sessions}[table];
          const kept = rows.filter(row => filters.every(f => f(row)));
          resolve(this.head ? {count: kept.length, error: null} : {data: kept, error: null});
        },
      };
      return query;
    },
  };
}

test('o relatório traz só contagens, no formato que o Grupo MF valida', async () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const recent = new Date(now - 5 * 86_400_000).toISOString(), old = new Date(now - 60 * 86_400_000).toISOString();
  const db = fakeDb({
    states: [{workspace_id: 'a', updated_at: recent}, {workspace_id: 'b', updated_at: old}, {workspace_id: 'c', updated_at: recent}],
    finance: [{id: '1'}, {id: '2'}],
    sessions: [{user_id: 'u1', last_activity: recent}, {user_id: 'u1', last_activity: recent}, {user_id: 'u2', last_activity: old}],
  }, now);
  const report = await grupoMfReport(db, now);
  assert.deepEqual(report, {
    version: 1, source: 'TravelPro · API', capturedAt: '2026-12-02T12:00:00.000Z',
    metrics: {companies: 3, activeCompanies30d: 2, activeAccounts30d: 1, financeEntries: 2},
  });
  for (const value of Object.values(report.metrics)) assert.ok(Number.isSafeInteger(value) && value >= 0);
  assert.doesNotMatch(JSON.stringify(report), /@|u1|u2|workspace/);
});

test('uma falha do banco não vira um relatório com zeros', async () => {
  const db = {from: () => ({select() { return this; }, gte() { return this; }, limit() { return this; },
    then(resolve) { resolve({count: null, data: null, error: {code: 'PGRST301', message: 'falha'}}); }})};
  await assert.rejects(grupoMfReport(db), {message: 'falha'});
});

test('uma tabela ausente tira só o número dela do relatório', async () => {
  const db = {from(table) { return {select() { return this; }, gte() { return this; }, limit() { return this; },
    then(resolve) { resolve(table === 'travelpro_session_activity' ? {data: null, count: null, error: {code: 'PGRST205', message: 'tabela ausente'}} : {data: [], count: 4, error: null}); }}; }};
  const report = await grupoMfReport(db, Date.parse('2026-12-02T12:00:00Z'));
  assert.deepEqual(report.metrics, {companies: 4, activeCompanies30d: 4, financeEntries: 4});
});

test('sem nenhuma tabela o relatório falha em vez de vir vazio', async () => {
  const db = {from: () => ({select() { return this; }, gte() { return this; }, limit() { return this; },
    then(resolve) { resolve({data: null, count: null, error: {code: '42P01', message: 'tabela ausente'}}); }})};
  await assert.rejects(grupoMfReport(db), /Nenhuma tabela/);
});
