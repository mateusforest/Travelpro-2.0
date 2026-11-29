# TravelPro por atendimento

Uma família que pede dez dias em Portugal gera um atendimento. Nele a agência reúne a conversa, as datas, as ofertas, a proposta escolhida e os comprovantes da viagem. O destino pode mudar durante a negociação e o atendimento continua sendo o mesmo. A meta de produto é que a agência consiga vender e acompanhar essa viagem inteira dentro do TravelPro. A equipe TravelPro cuida das conexões de oferta e emissão.

## Navegação

- **Hoje** reúne compromissos, propostas com validade próxima, prazos de emissão e embarques. A pessoa abre o registro que precisa de atenção ou começa um pedido em **Novo atendimento**.
- **Comercial** reúne Atendimentos, Cotações e Propostas. A cotação vinculada leva os valores e as condições até a proposta. A avulsa atende a quem quer apresentar um preço sem cadastrar o cliente.
- **Operação** reúne Viagens, Clientes e Financeiro. A ficha da viagem guarda serviços e documentos. O financeiro acompanha recebimentos, despesas e comissões.
- **Mais** dá acesso à agenda, roteiros, documentos, canais e configurações. No celular também dá acesso aos módulos que ficam fora da barra inferior.

## Fluxo principal

1. **Receber o pedido.** Escolha um cliente existente ou informe um nome. Datas e quantidade de viajantes podem ficar para depois. Quem já tem uma conversa pode usar **Organizar pedido** e revisar os dados extraídos.
2. **Cotar para o cliente.** Abra um atendimento existente ou crie um e continue diretamente na cotação. Guarde o pedido, consulte tarifas quando o fornecedor estiver habilitado ou registre uma oferta recebida. O pedido reaparece em **Cotações → Em atendimentos**.
3. **Preparar a proposta.** Selecione a oferta com validade confirmada. Revise serviços, apresentação e preço. A agência pode gerar o PDF e registrar a resposta do cliente. O envio pelo WhatsApp depende do canal habilitado.
4. **Acompanhar a venda.** Após a aprovação, registre separadamente a reserva, o pagamento e a emissão informados pelo fornecedor. O prazo de emissão chega à tela Hoje. Com as três confirmações, a agência pode preparar o roteiro.

Cada proposta fica ligada ao pedido que lhe deu origem. Duas viagens da mesma pessoa podem ter fornecedores e condições diferentes. Materiais antigos sem vínculo continuam nos módulos próprios.

## Assistente COS

O botão discreto abre um painel lateral sobre a tela atual. O rascunho da conversa sobrevive ao fechamento do painel. Conversar e anexar arquivos não substitui o formulário em edição. O contexto do atendimento acompanha a conversa quando se está nele ou em um material vinculado.

O painel indica quando a IA está configurada. A extração de texto e prints oferece uma revisão antes de criar o cliente e o atendimento. O preenchimento manual também está disponível. [Fluxo de entrada do COS](cos-entrada-inteligente.md)

## Próximas entregas de produto

**1. Validar a jornada com agentes.** Usar o mesmo pedido de exemplo com um agente experiente e outro recém-chegado. Pedir que transformem a conversa em proposta e encontrem a próxima pendência. Medir o tempo até a primeira proposta, os campos digitados novamente e os pontos em que precisaram de ajuda. Esses resultados orientam a próxima revisão de tela.

**2. Homologar a emissão aérea.** Em Cotações, abra a venda de passagem, selecione o atendimento e pesquise voos. O responsável revisa a oferta, os passageiros, a moeda e o total antes de emitir. Depois, pode consultar o localizador e os números de bilhete devolvidos pela companhia. Para usar tarifas comerciais, a equipe TravelPro precisa habilitar uma conta de produção com a Duffel e autorizar a agência. O primeiro piloto comercial está pendente de conta habilitada e conferência com o fornecedor. [Configuração da emissão aérea](emissao-aerea.md)

**3. Pilotar a passagem de conversa do Atenda.** O Atenda organiza conversas por responsável e já tem campos para destino, origem, datas, passageiros e orçamento. A proposta é oferecer “Abrir no TravelPro” quando a conversa estiver pronta para cotar. A agência revisa um rascunho com os campos conhecidos e o vínculo à conversa. Reprocessar o mesmo pedido precisa abrir o mesmo atendimento. Uma instalação piloto deve vincular as duas contas de agência, verificar o acesso e validar o retorno ao atendimento. A parceria e o conector estão em avaliação. [Ficha de viagem do Atenda](https://github.com/mateusforest/atenda/blob/26828a7d135ce479327e87381bc4f12ed105ef52/dist/central.js#L371-L390)

**4. Automatizar o acompanhamento comercial.** Começar com uma tarefa de retorno quando uma proposta enviada se aproximar da validade e continuar sem resposta. Usar o atendimento para mostrar quem precisa agir. A aprovação, a recusa ou uma tarefa já aberta para aquela proposta devem impedir um lembrete duplicado. Comparar o percentual de propostas respondidas no prazo, a conversão em vendas confirmadas e o tempo gasto pela equipe antes de ampliar os envios automáticos.

## Prévia local isolada

Execute `node scripts/preview-operations.mjs` a partir da raiz e abra [a prévia do portal](http://127.0.0.1:4187/portal.html). O script cria uma base temporária nova a cada execução e usa somente registros fictícios. Escuta apenas em `127.0.0.1`.

- E-mail fictício: `preview@travelpro.test`
- Senha da prévia: `TravelPro-preview-2026`

Nenhum dado da agência de produção é usado ou alterado por esse script. As credenciais acima servem somente para a conta local criada por ele.

## Verificação

Os testes de operação cobrem datas e validades, dados vazios, busca, vínculos e não alteração do estado durante renderização. Os testes do portal cobrem persistência, cliente existente, propostas vinculadas, conclusão de compromisso, URLs antigas, chat concorrente e preservação de edição durante anexos.
