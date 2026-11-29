# Emissão de passagens no TravelPro

O primeiro produto é uma passagem de ida ou ida e volta em classe econômica para um a nove adultos. A agência faz a busca, confere o preço e solicita a emissão dentro do atendimento. A distribuição usa a conta Duffel do TravelPro. A cotação avulsa e o registro de confirmações recebidas de outros fornecedores continuam disponíveis.

## Como a agência vende

1. Em **Cotações**, abra a opção de passagem aérea. Escolha o atendimento ou crie um para o cliente.
2. Informe os aeroportos, datas e passageiros. A consulta traz os trechos, as companhias, os horários locais e o total na moeda da oferta.
3. Selecione o voo. O TravelPro consulta a oferta atualizada e pede os dados de cada passageiro. Informe o passaporte quando solicitado.
4. Revise o itinerário, os nomes e o valor total. Ao confirmar uma emissão em produção, o responsável autoriza uma compra usando o saldo da plataforma na Duffel. A cobrança do viajante é uma operação separada.
5. Abra o atendimento para acompanhar o pedido. **Reserva confirmada** indica que o fornecedor criou a ordem. **Bilhetes emitidos** aparece quando os documentos eletrônicos cobrem todos os passageiros. O comprovante reúne os dados retornados pela companhia.

## Ativação pela equipe TravelPro

- **Banco.** SQLite aplica a migração ao iniciar. No Supabase, aplique a [migração do aéreo](../supabase/migrations/20261129134808_air_orders.sql) antes de habilitar a versão do servidor. As ofertas e as ordens ficam em tabelas privadas, fora do estado editável da agência.
- **Homologação.** Configure `DUFFEL_ACCESS_TOKEN` no ambiente do servidor com um token de teste da conta TravelPro. Reinicie o servidor ou publique a configuração. Confira busca, alteração de tarifa, emissão e recuperação do comprovante no ambiente do fornecedor. [Ambiente de teste da Duffel](https://duffel.com/guides/getting-started)
- **Produção.** A plataforma precisa de acesso comercial autorizado, inventário e saldo disponível na Duffel. Use um token live no servidor e inclua em `DUFFEL_LIVE_AGENCY_IDS` apenas os identificadores das agências autorizadas a consumir esse saldo. A responsabilidade pelo acerto financeiro com cada agência é da plataforma. A autorização de agência e a permissão do responsável são verificadas pelo servidor. [Ordens e pagamento com saldo](https://duffel.com/docs/api/v2/orders/create-order)
- **Resposta incerta.** Use **Atualizar situação** para consultar o pedido existente. O servidor procura a ordem pelo identificador da oferta e pela referência gravada na Duffel. Enquanto o resultado estiver em processamento ou for desconhecido, novas compras para o mesmo atendimento e ambiente permanecem bloqueadas. Se a incerteza persistir, a equipe deve conferir a operação no painel do fornecedor. [Tratamento de respostas da Duffel](https://duffel.com/docs/api/overview/response-handling/order-and-booking-creation)

## Experimentar a interface

Execute `node scripts/preview-air.mjs` e abra a [prévia de Cotações](http://127.0.0.1:4188/cotacao.html). Entre com `preview@travelpro.test` e a senha `TravelPro-preview-2026`. O atendimento **Recife · Ana de Exemplo** permite experimentar todo o fluxo. A demonstração usa uma base local temporária e um fornecedor fictício. Os valores, localizadores e bilhetes desse ambiente são exemplos.

A homologação com um token da Duffel usa o servidor normal do projeto. A demonstração local sempre usa o fornecedor fictício, inclusive quando o computador tem credenciais comerciais configuradas.
