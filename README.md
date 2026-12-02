# TravelPro

Plataforma para agências de viagem: atendimento, cotação, proposta, organização da viagem e financeiro em um só portal.

Produção: https://www.usetravelpro.com (Vercel + Supabase).

## Rodar localmente

Requer Node.js 24 ou superior.

```
npm install
cp .env.example .env
npm start
```

Abra http://127.0.0.1:4173 e crie a agência em `cadastro.html`. Não existe senha padrão.

- **Com** as três variáveis do Supabase no `.env`, o servidor local usa o mesmo Supabase da produção.
- **Sem** nenhuma delas, usa um banco SQLite em `data/`. Configuração parcial gera erro, para não abrir outra base sem querer.

Para conferir: `npm test` (testes isolados, não tocam no Supabase real) e `npm run check` (sintaxe).

## Organização

| Pasta | O que tem |
|---|---|
| `dist/` | Site e portal estáticos (HTML, CSS e JS sem etapa de build). |
| `api/index.mjs` | Função da Vercel; encaminha tudo para `backend/supabase/app.mjs`. |
| `backend/` | Regras compartilhadas (validação, cotação, financeiro, integrações) e o servidor SQLite local (`app.mjs`). |
| `backend/supabase/` | Servidor de produção: autenticação, estado da agência, arquivos e integrações no Supabase. |
| `supabase/migrations/` | Migrações do banco de produção, em ordem de data. |
| `server.mjs` | Servidor local (`npm start`). |
| `tests/` | Testes automatizados (`npm test`). |
| `scripts/` | Verificações ao vivo, prévias e ferramentas de operação. |
| `services/`, `deploy/` | Kits de auto-hospedagem do DocuSeal e do WA-AKG. |
| `docs/` | Guias de cada área e registros de verificação. |

## O que o portal faz

- **Atendimentos:** cliente, pedido e próximos contatos. O COS organiza uma conversa ou print em atendimento.
- **Cotações:** busca em fontes públicas (hotéis, voos, passeios, ingressos, carros) e registro de ofertas recebidas com custo, margem e taxas. Preços publicados são indicativos e precisam ser revalidados.
- **Propostas:** documento com a identidade da agência, PDF e envio.
- **Viagens:** reservas, viajantes, documentos e roteiros.
- **Financeiro:** contas, parcelas, baixas, fluxo de caixa, exportação e [integração Granatum](docs/granatum.md).
- **Conexões:** WhatsApp (WA-AKG), DocuSeal para assinaturas e a [integração Atenda](docs/integracao-atenda.md), que transforma conversas do Atenda em atendimentos.
- **Passagens aéreas** pela Duffel estão prontas no código, mas ocultas no portal até a ativação comercial (`airEnabled` em `dist/portal.js`). Veja [emissão aérea](docs/emissao-aerea.md).

## Mais documentação

- [DEPLOY.md](DEPLOY.md): publicação na Vercel, variáveis de ambiente e migrações.
- [BACKEND.md](BACKEND.md): API, segurança, integrações e o modo SQLite.
- [docs/](docs/): busca, cotação, financeiro, Granatum, WhatsApp, DocuSeal, Atenda e aéreo.

## Créditos das fotografias

- Positano: Ricardo Gomez Angel / Unsplash — https://unsplash.com/photos/village-in-shallow-focus-photography-2AQtPacdfp8
- Roma: Mathew Schwartz / Unsplash — https://unsplash.com/photos/the-colosseum-rome-Kyxejaf39vM
- Florença: Tom Podmore / Unsplash — https://unsplash.com/photos/a-view-of-a-city-with-a-river-running-through-it-AVQUqyNYZMM
- Licença: https://unsplash.com/license

Logo e ícone fornecidos pelo proprietário. Vídeo e mascote Dot fornecidos pelo Atenda.
