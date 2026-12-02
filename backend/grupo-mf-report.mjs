// Relatório agregado para o painel do Grupo MF (GET /api/grupo-mf/relatorio).
// Só contagens: nenhum nome, e-mail, telefone ou conteúdo de agência sai daqui.
import {timingSafeEqual} from 'node:crypto';

const DAY = 86_400_000;
const MAX_IDS = 20_000;
// Tabela ou função ausente neste banco: o número correspondente sai do relatório, os demais seguem.
const MISSING = new Set(['42P01', 'PGRST205', 'PGRST202', '42883']);

// Compara a chave em tempo constante. Sem chave configurada (ou curta demais), a rota fica fechada.
export function grupoMfAuthorized(header, key = process.env.GRUPO_MF_REPORT_KEY) {
  if (typeof key !== 'string' || key.length < 32) return null;
  const given = /^Bearer (\S{32,200})$/.exec(header || '')?.[1];
  if (!given) return false;
  const a = Buffer.from(given), b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

function read(result, value) {
  if (result.error) {
    if (MISSING.has(result.error.code)) return undefined;
    throw result.error;
  }
  const n = value(result);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Contagem indisponível.');
  return n;
}

export async function grupoMfReport(db, now = Date.now()) {
  const since = new Date(now - 30 * DAY).toISOString();
  const [companies, activeCompanies30d, financeEntries, sessions] = await Promise.all([
    db.from('travelpro_state').select('workspace_id', {count: 'exact', head: true}),
    db.from('travelpro_state').select('workspace_id', {count: 'exact', head: true}).gte('updated_at', since),
    db.from('travelpro_finance_entries').select('id', {count: 'exact', head: true}),
    db.from('travelpro_session_activity').select('user_id').gte('last_activity', since).limit(MAX_IDS),
  ]);
  const counted = r => r.count;
  const metrics = Object.fromEntries(Object.entries({
    companies: read(companies, counted),
    activeCompanies30d: read(activeCompanies30d, counted),
    activeAccounts30d: read(sessions, r => new Set((r.data || []).map(row => row.user_id)).size),
    financeEntries: read(financeEntries, counted),
  }).filter(([, n]) => n !== undefined));
  if (!Object.keys(metrics).length) throw Object.assign(new Error('Nenhuma tabela do relatório está disponível.'), {code: '42P01'});
  return {version: 1, source: 'TravelPro · API', capturedAt: new Date(now).toISOString(), metrics};
}
