# TravelPro

Aplicação local para agências de viagem, com landing page, portal, COS e frente de atendimento WhatsApp.

## Abrir

A instalação atual funciona em http://127.0.0.1:4174. Execute `npm install` e `npm start`. Com as três variáveis do Supabase preenchidas no `.env`, entre em `login.html` usando sua conta existente do Supabase. `cadastro.html` cria uma nova conta. Não há senha padrão.

Login, cadastros, viagens, agenda, documentos, roteiros, financeiro, orçamentos, leads e conversas ficam salvos por agência no servidor. Sem chave de IA, o COS funciona em modo guiado. A busca tem coletores próprios de sites públicos que funcionam sem chave de extração; APIs externas continuam como opções. Nenhum preço ilustrativo substitui uma fonte indisponível.

Consulte [DEPLOY.md](DEPLOY.md) para publicar na Vercel com Supabase e [BACKEND.md](BACKEND.md) para os contratos dos provedores e o modo SQLite local. O arquivo `.env.example` contém as opções de ambiente. Requer Node.js 24 ou superior.

## Estado da entrega

O [coletor próprio](docs/native-search.md) acessa sites públicos, extrai dados e evidencia a origem de cada preço. A validação ao vivo obteve tarifas completas de quartos Laghetto e referências publicadas de GOL, Azul, Civitatis, Siga Turismo, Tiqets e Movida Pré-Pago. A tela inclui seis categorias, busca da viagem completa, seleção de quartos e organizador exportável. A cobertura é finita: preços publicados não equivalem à disponibilidade para datas e ocupação. O [motor de busca unificada](docs/travel-search.md) mantém os nove conectores GeckoAPI, SearchApi e SerpApi como fontes opcionais.

A [continuidade da pesquisa](docs/search-continuity.md) inclui sugestões de destinos/aeroportos, cobertura explícita, planos salvos por agência e reconsulta de tarifas com comparação da mesma oferta.

As cotações manuais permitem definir custo líquido, acréscimo ou margem, taxa de serviço e custos de pagamento. O resumo interno fica separado do documento do cliente. Veja [cotação independente](docs/cotacao-independente.md) para o escopo entregue e as dependências da busca e reserva por API.

O financeiro possui contas e saldos, categorias, clientes/fornecedores, parcelas, baixas parciais, estornos, transferências internas, fluxo de caixa e exportação CSV. Veja [o guia financeiro](docs/financeiro.md), incluindo a migração do histórico anterior e a preparação para o Granatum.

A [integração Granatum](docs/granatum.md) importa o histórico e os compromissos futuros já disponíveis, com atualização periódica e credencial cifrada por agência.

O portal usa a mesma API `/api/` localmente e na Vercel. Supabase fornece autenticação, sessões, banco e arquivos privados. Sem as três variáveis do Supabase, o servidor local usa o SQLite anterior; as contas e dados de SQLite não são migrados automaticamente. IA e operadora dependem da configuração das integrações. No modo Supabase, os rascunhos do WhatsApp são processados durante a invocação do webhook, sem a fila persistente do modo SQLite.

Passagens aéreas têm um fluxo próprio de pesquisa, revalidação e emissão pela Duffel, com credencial da plataforma. Cobrança do viajante e os lançamentos internos da agência são processos separados. [Operação e ativação do aéreo](docs/emissao-aerea.md)

## Créditos das fotografias

- Positano: Ricardo Gomez Angel / Unsplash — https://unsplash.com/photos/village-in-shallow-focus-photography-2AQtPacdfp8
- Roma: Mathew Schwartz / Unsplash — https://unsplash.com/photos/the-colosseum-rome-Kyxejaf39vM
- Florença: Tom Podmore / Unsplash — https://unsplash.com/photos/a-view-of-a-city-with-a-river-running-through-it-AVQUqyNYZMM
- Licença: https://unsplash.com/license

Logo e ícone fornecidos pelo proprietário. As fotografias estão salvas localmente; Google Fonts possui alternativas de sistema.
