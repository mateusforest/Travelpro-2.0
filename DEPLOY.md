# Publicação do TravelPro

## Como a produção funciona

- A Vercel serve as páginas de `dist/` e a função Node.js `api/index.mjs`. O `vercel.json` encaminha `/api/*` para a função.
- A função usa Supabase Auth, Postgres e o bucket privado `travelpro-private`. Não há SQLite nem arquivos em disco na Vercel.
- O build roda `node scripts/verify-serverless-startup.mjs`, que só confirma que a função inicia. Não existe etapa de build do frontend.
- **Deploy é manual.** Um push no GitHub não publica sozinho. Para publicar, faça o merge em `main` e crie um deploy de produção da Vercel a partir do commit de `main`.

## Publicar uma versão

1. `npm test` e `npm run check` sem falhas.
2. Se a versão traz migração nova, aplique-a no Supabase **antes** do deploy (veja a lista abaixo).
3. Merge em `main` e deploy de produção da Vercel com o commit de `main`.
4. Depois do deploy, confira:
   - `GET /api/health` responde 200 com `storage: "supabase"`;
   - `GET /api/auth/session` sem cookie responde 401 em JSON (nunca 404 nem HTML);
   - a página alterada mostra a versão nova (os arquivos usam `?v=` para evitar cache antigo).

Alterações nas variáveis da Vercel só valem depois de um novo deploy.

## Variáveis de ambiente

Obrigatórias na Vercel (Production e Preview):

| Variável | Uso |
|---|---|
| `TRAVELPRO_PUBLIC_URL` | `https://www.usetravelpro.com` em produção. Em Preview, a API usa `VERCEL_URL`. |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública do projeto. |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave administrativa, usada só no servidor. Nunca vai ao navegador. |
| `TRAVELPRO_ENCRYPTION_KEY` | 64 caracteres hexadecimais. Necessária para guardar segredos de integrações. Nunca troque depois de ter segredos cifrados. |

Opcionais:

| Variável | Uso |
|---|---|
| `TRAVELPRO_PLATFORM_ADMIN_IDS` | IDs de usuários (separados por vírgula) que podem gerenciar integrações técnicas. Vazio = ninguém. |
| `TRAVELPRO_SERVER_IDLE_ENFORCEMENT` | `true` encerra sessões inativas no servidor. Ative só depois de aplicar `20260929_session_activity.sql`. |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_OPERATIONS_MODEL` | IA do COS. Sem chave, o COS funciona em modo guiado. |
| `TRAVELPRO_NATIVE_SEARCH` | `false` desliga os coletores de sites públicos (ligados por padrão). |
| `GECKO_API_KEY`, `SEARCHAPI_API_KEY`, `SERPAPI_API_KEY` | Fontes de busca externas e pagas. |
| `DUFFEL_ACCESS_TOKEN`, `DUFFEL_LIVE_AGENCY_IDS` | Passagens aéreas. Um token de teste só cria pedidos de teste. |
| `TRAVELPRO_DOCUSEAL_WORKSPACES` | JSON `{"<id da agência>":"https://docuseal.exemplo.com/"}` com o DocuSeal de cada agência. |
| `GRUPO_MF_REPORT_KEY` | Chave (32+ caracteres) do relatório `GET /api/grupo-mf/relatorio` lido pelo portal do Grupo MF. O mesmo valor vai no portal como `MF_REPORT_KEY_TRAVELPRO`. Sem ela a rota fica fechada. |
| `GRANATUM_API_TOKEN` | Usada só pelos scripts do Granatum. Na produção, o token fica no Vault do Supabase. |

Não configure `PUBLIC_ORIGIN` com endereço local na Vercel. `HOST`, `PORT`, `DATA_DIR`, `MASTER_KEY` e `RESET_EMAIL_*` valem só para o servidor local com SQLite.

## Banco de dados

O projeto Supabase de produção já tinha as tabelas `profiles`, `workspaces` e `workspace_members` antes do TravelPro. As migrações deste repositório não as criam, e todas dependem de `public.workspaces`. Para montar outro ambiente, essas três tabelas precisam existir antes.

Migrações, nesta ordem:

| Arquivo | O que faz |
|---|---|
| `20260911_travelpro_portal.sql` | Estado da agência, arquivos, integrações, auditoria e funções do portal. |
| `20260917_finance.sql` | Financeiro. |
| `20260918_finance_conflicts.sql` | Conflitos de edição no financeiro. |
| `20260919_granatum.sql` | Integração Granatum. |
| `20260921_granatum_opening.sql` | Saldos de abertura do Granatum. |
| `20260920_granatum_schedule.sql` | Leitura periódica do Granatum. Aplique depois das duas anteriores e de vincular a credencial. |
| `20260922_document_originals.sql` | Limite de 20 MB para PDFs originais no bucket privado. |
| `20260929_session_activity.sql` | Atividade de sessão para encerrar sessões inativas. |
| `20261129134808_air_orders.sql` | Ofertas e pedidos de passagens aéreas. |
| `20261204_session_activity_record.sql` | Garante a tabela de sessões e registra o uso de cada sessão (sem encerrar ninguém), para o relatório do Grupo MF contar contas ativas. Pode rodar mais de uma vez. |

Todas, menos a `20261204_session_activity_record.sql`, já estão aplicadas no projeto de produção. Veja [o guia financeiro](docs/financeiro.md) e [o guia do Granatum](docs/granatum.md) para os detalhes dessas áreas.

## Autenticação

Em Supabase → Authentication → URL Configuration:

- Site URL: o domínio público.
- Callbacks permitidos: `https://www.usetravelpro.com/api/auth/callback`, inclusive com `?flow=recovery`, e os equivalentes locais para desenvolvimento.

Os links de confirmação e recuperação usam PKCE e precisam ser abertos no mesmo navegador que iniciou o fluxo. A API confere a identidade e a agência em cada requisição e guarda os tokens em cookies HttpOnly/SameSite.

## Verificação ao vivo

- `npm run test:supabase:live`: com o servidor rodando, cria duas contas técnicas temporárias (sem enviar e-mail), confere login, sessão, dados, isolamento entre agências, arquivos e logout, e apaga o que criou. `TEST_ORIGIN` aponta para outro endereço, como o domínio publicado.
- `npm run test:native:live`: consulta as fontes públicas de busca.

Limite de upload pelo portal: 3 MB no modo Supabase.

Nunca envie `.env`, `data/`, bancos ou chaves privadas ao GitHub.
