// Relatório agregado para o painel do Grupo MF (GET /api/grupo-mf/relatorio).
// Só contagens: nenhum nome, e-mail, telefone ou conteúdo de agência sai daqui.
import {timingSafeEqual} from 'node:crypto';

const DAY = 86_400_000;
const MAX_IDS = 20_000;

// Compara a chave em tempo constante. Sem chave configurada (ou curta demais), a rota fica fechada.
export function grupoMfAuthorized(header, key = process.env.GRUPO_MF_REPORT_KEY) {
  if (typeof key !== 'string' || key.length < 32) return null;
  const given = /^Bearer (\S{32,200})$/.exec(header || '')?.[1];
  if (!given) return false;
  const a = Buffer.from(given), b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

function count(result) {
  if (result.error) throw result.error;
  if (!Number.isSafeInteger(result.count) || result.count < 0) throw new Error('Contagem indisponível.');
  return result.count;
}

export async function grupoMfReport(db, now = Date.now()) {
  const since = new Date(now - 30 * DAY).toISOString();
  const [companies, activeCompanies30d, financeEntries, sessions] = await Promise.all([
    db.from('travelpro_state').select('workspace_id', {count: 'exact', head: true}),
    db.from('travelpro_state').select('workspace_id', {count: 'exact', head: true}).gte('updated_at', since),
    db.from('travelpro_finance_entries').select('id', {count: 'exact', head: true}),
    db.from('travelpro_session_activity').select('user_id').gte('last_activity', since).limit(MAX_IDS),
  ]);
  if (sessions.error) throw sessions.error;
  return {
    version: 1,
    source: 'TravelPro · API',
    capturedAt: new Date(now).toISOString(),
    metrics: {
      companies: count(companies),
      activeCompanies30d: count(activeCompanies30d),
      activeAccounts30d: new Set((sessions.data || []).map(row => row.user_id)).size,
      financeEntries: count(financeEntries),
    },
  };
}
