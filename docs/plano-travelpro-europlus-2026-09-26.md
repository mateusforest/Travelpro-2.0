# TravelPro: decisão de produto e proposta de piloto Europlus

Análise de 26/09/2026. Documento interno para decisão; não representa parceria contratada, integração homologada ou funcionalidades futuras já entregues.

**Decisão recomendada.** O TravelPro faz sentido como a área de trabalho da agência que transforma as informações da operadora em uma apresentação comercial no padrão da agência e acompanha a oportunidade até a venda. A base atual é aproveitável. A prioridade é fechar o caminho entre cotação recebida por e-mail, proposta revisada, prazo real, próximo contato e encaminhamento da reserva à Europlus, medindo tempo, qualidade e conversão com a agência da esposa do fundador. O usuário também confirmou como destino do produto um financeiro nativo com leitura bancária via Open Finance, substituindo o Granatum após uma transição validada. A carteira da Europlus é uma oportunidade de distribuição a validar depois da prova operacional.

O relacionamento de oito anos abre uma porta comercial valiosa. Ainda não comprova disposição da Europlus para distribuir o produto, investir, conceder exclusividade ou compartilhar sua carteira. Não é preciso esperar uma sociedade para provar o valor do primeiro fluxo.

**A dor que orienta o escopo.** Segundo o usuário, a esposa prepara 20 a 30 roteiros por semana; essa é a tarefa que mais consome tempo. Trello guarda notas e documentos; Granatum cuida do financeiro; Europlus fornece cotações. Falta um histórico comercial e operacional conectado.

**Esclarecimento confirmado pelo usuário:** esses 20 a 30 materiais são principalmente **apresentações para vender a viagem**, e não roteiros de viagens já fechadas. A primeira entrega, portanto, é proposta comercial assistida e acompanhamento da venda. O roteiro final vem depois, reaproveitando o mesmo atendimento. Uma cotação nunca pode aparecer como reserva confirmada.

**Fluxo atual relatado pelo usuário.** A cotação chega por e-mail, com validade curta e variável. A agência ajusta a comissão no portal Europlus antes de gerar/enviar a proposta. Quando o cliente demonstra interesse, a agência inicia a reserva na operadora. O cliente recebe um link de pagamento do fornecedor e informa o cartão nesse ambiente. Se a cotação venceu, é necessário revalidar preço, disponibilidade e condições antes de continuar. Esse relato orienta o desenho do produto; não comprova uma API homologada nem acesso técnico do TravelPro a essas etapas.

O TravelPro deve guardar o prazo da fonte, inclusive horário e fuso quando informados, sem inventar duração padrão. Quando faltar validade, mostrar **Validade a confirmar**. Quando vencer, mostrar **Cotação vencida — revalidar na Europlus**, mantendo o material como histórico. Interesse do cliente, reserva, pagamento, emissão e comissão precisam continuar distinguíveis.

**O que o produto entrega hoje.** Auditoria do código local e testes isolados; não foi uma homologação em produção com contas Europlus, Granatum ou dados de clientes.

| Área | Situação encontrada | Implicação |
| --- | --- | --- |
| Acesso e armazenamento | Backend Vercel/Supabase, autenticação, isolamento por agência, arquivos privados e controle de versões | Existe infraestrutura real para continuar; não é necessário reconstruir tudo |
| Clientes e viagens | Cadastros persistentes, participantes, notas, documentos e reservas | Boa base para histórico e organização; ainda falta um atendimento central ligando as etapas |
| Roteiros | Modelos, editor, capa, duplicação e PDF pela impressão do navegador | Motor de apresentação reaproveitável para o material comercial; não substitui hoje uma proposta completa |
| IA para roteiros | Recebe destino, estrutura do modelo, período e quantidade de viajantes | Não recebe o conjunto de reservas, voos, hotéis, horários e condições; não garante fidelidade à viagem |
| Propostas | Itens, totais, descontos e persistência | Maior lacuna para o caso real: aprovação é simulação e exportação permanece texto demonstrativo |
| Contratos | Modelos e edição de texto | Preenchimento de variáveis incompleto; assinatura eletrônica ausente |
| Europlus | Adaptador HTTP genérico para operadora | Não existe integração Europlus específica implementada |
| E-mail/PDF | É possível armazenar o documento original | Não existe fluxo pronto de extração automática do e-mail/PDF para os serviços da viagem |
| Financeiro | Parcelas, baixas, transferências, relatórios e leitura do Granatum | Base nativa aproveitável; a integração atual não escreve no Granatum e não equivale a Open Finance implementado |
| Open Finance | Meta confirmada pelo usuário para substituir o Granatum com financeiro nativo e leitura bancária por provedor | Provedor, conexão, cobertura, consentimento, sincronização e conciliação ainda precisam de implementação e validação |
| WhatsApp | Entrada de mensagens, histórico, rascunhos e envio por ação humana | Qualificação automática e ligação com o pipeline têm lacunas |
| Extras | Studio, Travel Match, Vuei e planos têm partes demonstrativas | Não são o núcleo do piloto |

As verificações de sintaxe passaram e os 37 testes existentes passaram, sem falhas ou testes ignorados. Foram executados localmente no Node 22.16 com a opção equivalente de isolamento compatível com essa versão; o projeto declara Node 24 ou superior. Não executei testes que criam usuários em produção, nem validei credenciais reais. Testes aprovados demonstram as verificações cobertas, não completude do produto.

**Correções indispensáveis antes de usar o fluxo com clientes.**

| Prioridade | Problema concreto | Resultado esperado |
| --- | --- | --- |
| P0 | Novo orçamento insere ida 10/10/2026, volta 19/10/2026 e validade 20/09/2026 | Datas vêm do atendimento; ausência fica a definir; validade preserva o prazo real da fonte, sem prazo padrão inventado |
| P0 | Oferta convertida em orçamento perde referência, inclusões e condições | Preservar origem e versão da oferta, valores, inclusões, exclusões e validade |
| P0 | Documento de orçamento nasce sem vínculo com a viagem | Um atendimento liga cliente, cotação, proposta, reservas e roteiro |
| P0 | Proposta persiste, mas exporta TXT demonstrativo | Gerar apresentação/PDF profissional com identidade da agência, serviços, preço final, validade e condições |
| P0 | Roteiro IA não usa os serviços reais | Fatos vêm de dados revisados; IA organiza a redação e sugestões identificadas |
| P0 | Documento pode misturar dados internos e comerciais | Separar comissão/líquido de conteúdo permitido ao viajante |
| P0 | O fluxo comercial precisa respeitar prazo e recotação | Identificar cotação vencida, exigir revalidação para apresentar condições como atuais e comparar mudanças antes de gerar nova versão |
| P0 | Confirmações de interesse, reserva, pagamento e emissão podem ser confundidas | Registrar cada estado, sua fonte e sua data; um status não confirma automaticamente os demais |
| P1 | Contratos não interpolam seus marcadores como os roteiros | Preencher e revisar o modelo aprovado pela agência, sem confundir com assinatura |
| P1 | Formulários e navegação apresentam muitos módulos cedo | Primeiro contato curto, informações progressivas e próxima ação evidente |

Referências do código: [propostas e simulação](../dist/portal.js#L61), [datas fixas](../dist/portal.js#L88), [conversão de oferta](../dist/portal.js#L72), [modelo e impressão de roteiro](../dist/portal.js#L147), [geração de roteiro no servidor](../backend/supabase/app.mjs#L161), [adaptador de operadora](../backend/supabase/app.mjs#L166), [integração Granatum](granatum.md), [importação revisada](../backend/agency-import.mjs).

**O que a pesquisa Europlus mostrou.** A operadora já oferece EuroEasy para hotelaria/locações, Eurolazer para pacotes e acesso a faturas. Os ambientes oficiais usam Cangooroo e Infotravel. Isso favorece um produto que complete o trabalho da agência ao redor da cotação e da venda. [Portal oficial do agente](https://europlus.com.br/portal-do-agente/).

Já existe importação de vendas Europlus Easy no Monde. Sua documentação, de 27/06/2025, registra limitações como taxas não importadas e alguns preenchimentos manuais. Portanto, ter CRM, roteiro ou importação de uma operadora não basta para alegar inovação. O diferencial precisa ser comprovado no uso: começar facilmente, reutilizar os dados corretamente e entregar o material no padrão da agência. [Documentação oficial Monde](https://ajuda.monde.com.br/pt-BR/articles/11556314-como-configurar-a-integracao-com-a-europlus-easy).

Há um caminho técnico plausível: Cangooroo prevê credenciais de API fornecidas pelo operador e métodos de listagem/detalhe de reservas. Infotravel também publica documentação de API. Isso não confirma acesso para TravelPro, custo, campos disponíveis ou suporte ao fluxo de cotações por e-mail usado pela esposa. Importação de reservas e importação de cotações são capacidades distintas. [API direta Cangooroo](https://support.cangooroo.com/pt-BR/support/solutions/articles/39000014796-integrac%C3%A3o-cangooroo-api-direta), [API Infotravel](https://developers.infotravel.com.br/).

**Primeira entrega: da cotação por e-mail à proposta que ajuda a vender.** Este é o fluxo proposto para implementar, não uma descrição de automação já pronta:

1. **Começar.** Selecionar/criar cliente no próprio atendimento e colar o texto da cotação recebida por e-mail; anexar o original quando houver. Nome e fonte bastam para iniciar. Datas/documentos pessoais só são pedidos quando necessários. Importar ou extrair automaticamente dados do e-mail/PDF é implementação futura, não capacidade presumida no piloto.
2. **Conferir.** Apresentar serviços e condições com a fonte ao lado: destino, período, viajantes, hotéis, transporte, inclusões, exclusões, preço final, moeda e prazo real de validade. Distinguir valor por pessoa de total, parcelas de preço à vista, e opções alternativas de itens somáveis. Preservar o valor após o ajuste de comissão realizado no portal Europlus, sem aplicar margem novamente. Sinalizar ausências e diferenças entre versões. Não inventar o que não veio da fonte.
3. **Preparar a apresentação comercial.** Aplicar o modelo, marca, seções e tom da agência. Dados críticos entram diretamente dos registros revisados. A IA ajuda com descrição do destino e organização do conteúdo; condições comerciais e cálculos permanecem determinísticos. Sugestões e serviços opcionais ficam identificados. A proposta não confirma disponibilidade nem reserva.
4. **Revisar e exportar.** Mostrar material e pontos a conferir juntos. A agente revisa e gera o PDF. O envio pode continuar pelo e-mail que ela já utiliza; a primeira entrega não depende de acesso à caixa postal ou disparo automático. A conversão da cotação deve preservar preço, condições, fonte e validade. Não apresentar uma proposta vencida como vigente.
5. **Acompanhar dentro do prazo.** Ao marcar como enviada, guardar versão, data e próximo contato. A fila Hoje destaca retorno pendente, prazo próximo e cotação vencida. A agente escolhe o contato adequado; o sistema não inventa disponibilidade nem dispara mensagens em seu nome sem uma ação autorizada. Interesse ou recusa do cliente ficam registrados separadamente dos estados da operadora.
6. **Revalidar e comparar.** Quando a validade expirar ou a operadora alterar condições, registrar a nova cotação e mostrar as diferenças de preço, serviços, disponibilidade informada, prazo e condições. A agente confere as mudanças antes de gerar/enviar nova versão. O documento anterior permanece no histórico e fica sinalizado como desatualizado. Revalidação ocorre com a Europlus; não é uma renovação automática do prazo pelo TravelPro.
7. **Encaminhar à Europlus.** Após o interesse do cliente e a revisão das condições atuais, a agência inicia a reserva no portal da operadora. O TravelPro registra referência, responsável e pendências. O pagamento segue pelo link do fornecedor, onde o cliente informa o cartão. Registrar envio do link não significa pagamento confirmado, e pagamento não significa emissão confirmada. Consultar ou executar essas etapas via API depende de acordo e homologação futuros.

Depois da confirmação dos serviços, o mesmo atendimento recebe reservas, passageiros, contrato, tarefas e roteiro final, preservando quais informações estão confirmadas ou pendentes. Isso evita recadastrar o cliente e oferece continuidade, sem condicionar o primeiro ganho de produtividade à conclusão de todo o pós-venda.

O diferencial a validar é a sequência completa **cotação recebida → proposta no padrão da agência → prazo real → acompanhamento do cliente → comparação de recotação → encaminhamento à Europlus**. A inovação não deve ser apresentada como um novo motor de reservas já conectado, mas como menos trabalho repetido e melhor continuidade comercial, com tempo e conversão medidos.

O exemplo ideal para construir esse fluxo é um par anonimizado: uma cotação realmente recebida e a apresentação comercial que a esposa preparou a partir dela. A qualidade deve ser comparada com esse material, não com um modelo genérico inventado para demonstração.

**Comissão e financeiro.** Segundo o relato, a agência ajusta a comissão no portal Europlus. O TravelPro deve preservar o preço final resultante, sem aplicar uma segunda margem. Antes de qualquer cálculo, confirmar a base comissionável e a regra do produto: percentual sobre venda, acréscimo sobre líquido e repasse não são a mesma coisa.

Valores internos ficam separados de textos para o viajante. O PDF deve ser montado a partir de campos expressamente permitidos; copiar o e-mail inteiro pode expor líquido ou comissão. Preparar roteiro ou importar cotação não cria receita, despesa ou comissão financeira automaticamente. Um lançamento já importado do Granatum não deve ser duplicado por uma ação manual relacionada à mesma venda.

**Destino confirmado: financeiro TravelPro com Open Finance, substituindo Granatum.** A leitura bancária por um provedor deve alimentar contas e transações; o financeiro nativo continua responsável por lançamentos previstos, parcelas, vencimentos, comissões, categorias e conciliação. Um extrato bancário não reconstrói compromissos futuros nem o histórico comercial sozinho. Provedor, bancos cobertos, custos, consentimento, atualização, identificação de transações e tratamento de falhas ainda precisam ser definidos e validados. Não há conexão Open Finance pronta comprovada por esta auditoria.

O Granatum fica como origem de migração e referência durante a transição, não como solução permanente recomendada. A troca exige preservar e conferir saldos por conta/data, lançamentos liquidados, compromissos futuros, parcelas, transferências, categorias, anexos/referências e comissões. Importar extrato não pode duplicar uma baixa já trazida do Granatum. Definir uma data de corte por conta, conciliar o saldo inicial com os movimentos, manter rastreabilidade e executar um período paralelo até os saldos e obrigações coincidirem. Só então encerrar a dependência operacional do Granatum, com exportação e recuperação verificadas.

**Pagamento do passageiro e dinheiro da agência são fatos diferentes.** Como o cliente paga diretamente no link do fornecedor, esse pagamento pode não aparecer na conta bancária da agência. Seu Open Finance não comprova pagamento à Europlus, reserva ou emissão. Essas confirmações precisam vir de uma fonte da operadora ou de conferência da agente com evidência registrada. A comissão pode ter outro prazo e outra transação; tratá-la como prevista, a receber ou recebida conforme a informação e a conciliação disponíveis.

| Dimensão | Exemplos de estado | Evidência a registrar |
| --- | --- | --- |
| Interesse comercial | Aguardando retorno, interessado, recusado | Contato do cliente e registro da agente |
| Cotação | A conferir, vigente, vencida, substituída | E-mail/documento da operadora, versão e prazo real |
| Reserva | Não iniciada, solicitada, confirmada, cancelada | Referência e confirmação da operadora; não inferir pelo interesse |
| Pagamento ao fornecedor | Link enviado, aguardando confirmação, confirmado | Informação do fornecedor ou evidência conferida; envio do link não é baixa |
| Emissão/serviço | Pendente, emitido/confirmado, alterado, cancelado | Bilhete, voucher ou confirmação correspondente; não inferir pelo pagamento |
| Comissão da agência | Prevista, a receber, recebida, ajustada | Regra/valor informado pela operadora e conciliação do recebimento da agência |

O financeiro futuro também precisa de uma decisão própria sobre NFS-e. Leitura bancária não emite nota, e substituir Granatum não transfere automaticamente suas funcionalidades fiscais. O Granatum oferece automação de NFS-e, mas isso não significa que ela esteja contratada pela agência nem integrada ao TravelPro. Contratos e documentos fiscais precisam de modelos/configuração adequados à operação; a IA não decide essas regras. [NFS-e Granatum](https://www.granatum.com.br/financeiro/automacao-de-notas-fiscais).

**Como preservar a qualidade.** A conferência deve cobrir nomes, datas, trechos, aeroportos, horários locais, hotéis, categoria/quarto, regime de alimentação, bagagem quando informada, traslados, serviços incluídos, opcionais e condições. Não apresentar informação não encontrada como confirmada. Alteração de serviço deve marcar o material anterior como desatualizado; original, versão e revisão permanecem consultáveis.

Começar com texto colado e PDF digital como referência reduz dependências. OCR de digitalizações, conexão à caixa de e-mail e consulta direta à Europlus entram depois de medir necessidade e confiabilidade. Instruções presentes em anexos são conteúdo da fonte, não autorização para a IA enviar, cobrar ou alterar dados.

**Interface proposta.** Navegação principal: Hoje, Atendimentos, Clientes e Financeiro. Modelos e configurações ficam em Mais. Dentro de cada atendimento ficam cotação, proposta, roteiro, documentos e tarefas. O assistente aparece nas ações concretas, como Preparar roteiro ou Resumir atendimento.

A página Hoje mostra o que precisa de atenção, propostas próximas do vencimento, cotações que exigem revalidação, próximos embarques e Novo atendimento. Para preparar os materiais, a lista usa A preparar, Em revisão e Enviadas. O CRM comercial acompanha Novo pedido, Em preparação, Enviado, Acompanhar, Interessado ou Encerrado, com motivo ao encerrar. Reserva, pagamento, emissão e comissão permanecem em indicadores próprios do mesmo atendimento. São visões do mesmo registro, não cadastros separados. Cada atendimento precisa de responsável e próximo contato; só armazenar nomes não resolve acompanhamento comercial.

No piloto, a ação principal deve ser **Preparar proposta**: cliente + texto da cotação. Depois aparecem Conferir informações, Revisar apresentação e Marcar como enviada. Com a cotação vencida, a próxima ação é **Revalidar na Europlus**; ao registrar uma nova versão, **Conferir alterações**. Após o interesse e a revisão, **Continuar reserva na Europlus** representa um encaminhamento ao portal, não uma reserva executada pelo TravelPro. Ocultar simulações e recursos periféricos da navegação. Novo cliente pede nome e contato; documentos pessoais aparecem na etapa apropriada. Se a informação ainda não existe, a interface permite a definir. Evitar exigir comando de chat para realizar uma tarefa básica.

**Arquitetura a preservar e completar.**

| Papel | Responsabilidade |
| --- | --- |
| Europlus / fornecedor | Fonte de cotação, validade, condições comerciais, ajuste de comissão, reserva, link de pagamento e confirmações, conforme o fluxo relatado e as capacidades a validar |
| TravelPro | Atendimento, dados revisados, versões e prazos, materiais, acompanhamento comercial, financeiro nativo e próximos passos |
| Provedor de Open Finance a selecionar | Leitura autorizada de contas e transações bancárias com cobertura e comportamento a validar; não confirma pagamento direto ao fornecedor |
| Granatum durante a transição | Origem histórica e referência para migrar e conferir saldos, lançamentos e obrigações; deixa de ser dependência operacional após a validação |
| Agente de viagens | Curadoria, decisão comercial, revisão e relacionamento com o cliente |

O registro central deve ligar cliente, cotação com versões e prazo real, serviços com estado cotado/confirmado/cancelado, proposta, reserva, confirmação de pagamento, emissão, comissão, roteiro e tarefas. Esses fatos se relacionam, mas têm estados e fontes independentes. Cada item importado precisa de identificador de origem; uma atualização não pode apagar silenciosamente a edição da agente. O importador revisado existente já traz princípios úteis de reexecução e preservação de mudanças.

Para poucas agências, aproveitar a base atual e concluir o fluxo. Antes de ampliar uso simultâneo, reduzir o estado geral armazenado em um único documento por agência: hoje edições em áreas diferentes podem disputar a mesma versão. Evoluir atendimentos, serviços e documentos para registros próprios com versões e trilha de alteração. Financeiro já segue estrutura separada. Esse é trabalho para escala, não motivo para reconstruir o piloto.

Uma parceria com carteira de agências também pede provisionamento por convite, credenciais por agência, suporte, recuperação de dados e administração da operadora separada. Permitir métricas agregadas acordadas; não entregar acesso irrestrito aos passageiros, margens e documentos das agências. A autenticação e o isolamento existentes ajudam, mas não equivalem a um portal de parceria pronto.

**Piloto que decide se vale continuar.**

| Etapa | Escopo | Critério para avançar |
| --- | --- | --- |
| Amostra | Cinco cotações representativas: simples, família, vários serviços, opções alternativas e recotação com mudança de preço | Fonte e apresentação comercial final permitem comparar fidelidade e esforço |
| Agência da esposa | Rodar o fluxo com seus modelos e casos, inicialmente acompanhado | Ela conclui e revisa sozinha, sem reconstruir o documento fora do sistema |
| Financeiro em transição | Conferir histórico Granatum, saldo de corte, compromissos futuros e comissões; validar leitura bancária e conciliação com o provedor escolhido | Sem perda ou duplicação, saldos explicáveis, obrigações preservadas e confirmações da operadora separadas do extrato da agência |
| Pequeno grupo Europlus | Proposta de 3–5 agências indicadas, após validação do primeiro uso | Uso recorrente, suporte viável e economia de tempo também fora da agência inicial |
| Expansão | Integração oficial e distribuição com regras comerciais definidas | Operação, acesso, custos e responsabilidades acordados; indicadores sustentáveis |

Cronometrar o processo inteiro: trazer a informação, corrigir extração, editar, revisar e exportar. Medir mediana por tipo de caso, redigitações, retrabalho, erros e satisfação da agente. Não medir apenas o tempo que a IA leva para responder.

Meta proposta para decisão, não resultado prometido: reduzir pelo menos 30% do tempo total nos casos comparáveis, sem erros críticos de preço, data, inclusão, validade ou condição comercial no material aprovado e com qualidade aceita pela esposa. Toda proposta enviada deve ter histórico, prazo conhecido ou pendência explícita e próximo contato. Acompanhar também tempo até envio, respostas, interesses, solicitações de reserva, reservas confirmadas, pagamentos confirmados pelo fornecedor, emissões, perdas e recotações após vencimento. Definir qual confirmação caracteriza venda para calcular conversão, sem somar interesse como venda. Comparar casos e períodos semelhantes; uma amostra pequena não prova aumento de conversão. Se a comparação falhar, revisar o fluxo antes de acrescentar recursos.

| Economia por apresentação, se comprovada | Com 20 por semana | Com 30 por semana |
| --- | --- | --- |
| 10 minutos | 3h20 | 5h |
| 20 minutos | 6h40 | 10h |
| 30 minutos | 10h | 15h |

Esses cálculos são cenários sobre o volume informado, não previsão de ganho. Ainda faltam tempo atual por roteiro, custo de suporte/IA, disposição das agências a pagar e conversão comercial para estimar retorno econômico.

**Parceria e eventual sociedade.** Minha recomendação é propor um piloto exclusivo por prazo, público e objetivos definidos, condicionado a participação e acesso técnico. Acesso ao dono facilita a conversa; o argumento deve mostrar uma viagem concluída com menos esforço e igual qualidade. Benefícios para a Europlus — agências mais ativas, menos retrabalho e maior recorrência — são hipóteses a medir.

Antes de discutir participação societária, explicitar o que cada parte aporta: investimento, desenvolvimento, distribuição efetiva, equipe, suporte e acesso técnico. Comparar indicação comercial, licença patrocinada para agências e participação em receita antes de escolher sociedade. Não fixar percentual de equity sem aportes e responsabilidades definidos. Evitar exclusividade ampla e indefinida que impeça evolução do produto sem contrapartida verificável.

Pauta objetiva para a conversa: quais portais a carteira-alvo usa; por que agências ainda trabalham manualmente; quais integrações e concorrentes a Europlus já recomenda; exemplos de cotação, recotação e reserva; validade e revalidação; comissão e campos internos; credenciais de teste/leitura; referências para consulta de pagamento e emissão; responsáveis por suporte; grupo inicial; indicadores e condição de expansão. Confirmar expressamente quais dados e ações podem ser disponibilizados, pois o relato da operação não demonstra acesso por API. Não foi encontrado programa público que garanta essas condições ao TravelPro.

**Landing: manter a limpeza da proposta 02 e tornar a entrega evidente.** A proposta atual identifica o público melhor do que a original, mas o slogan ocupa a explicação principal. A original destaca leads, alcance e campanhas; isso não explica o benefício que a esposa mais precisa. A proposta 02 ainda dispersa atenção com legendas e IA genérica. A demonstração deve mostrar uma cotação se transformando na apresentação comercial que a agência entrega, seguida do próximo contato com o cliente.

Estrutura sugerida, com quatro blocos curtos. Texto abaixo é uma proposta de comunicação para o fluxo após implementação/validação; enquanto for conceito, identificá-lo como tal.

| Bloco | Conteúdo |
| --- | --- |
| Abertura | Para agências de viagens. **Da cotação à proposta. Sem refazer tudo.** Prepare apresentações com a sua marca, confira a validade e acompanhe cada cliente até a decisão. CTA: Ver uma proposta na prática |
| Demonstração | Um caso único: cotação recebida por e-mail → proposta revisada com prazo real → próximo contato. Ao vencer, mostrar revalidação e comparação de alterações, com encaminhamento da reserva à Europlus após interesse |
| Entrega | Sua marca na apresentação. Condições e validade à vista. Cada cliente com um próximo passo. Mostrar o documento e a conferência, com pouca legenda |
| Fechamento | Comece com uma viagem da sua agência. Repetir o mesmo CTA. Assinatura: Sua agência. Voando mais rápido |

Preservar TravelPro como marca própria. Na apresentação privada, usar **TravelPro — proposta de piloto para agências Europlus**, deixando explícito o caráter proposto. A identidade da operadora pode orientar uma versão conjunta após alinhamento; o material do viajante deve continuar valorizando a agência. Não anunciar integrado, parceiro oficial ou exclusivo antes da validação correspondente.

O novo protótipo local criado em `/proposta-europlus.html` é **conceitual e destinado à avaliação privada**. Seus exemplos não provam extração de documentos, consulta de preços, reserva, pagamento, emissão, leitura bancária ou integração funcionando. A eventual combinação de marcas representa uma proposta de parceria, não um acordo vigente. A página pública não é substituída por esse estudo.

O movimento deve explicar a passagem da fonte à proposta revisada, sem esconder conteúdo atrás de efeitos ou sugerir que uma extração ainda inexistente já funciona. O roteiro final pode aparecer como continuidade após a venda, sem disputar o foco da demonstração principal.

**Ordem de execução a partir deste diagnóstico.** Hoje ficam definidos o foco, o fluxo, os bloqueios e os critérios do piloto. O primeiro pacote de desenvolvimento é corrigir dados demonstrativos, conectar atendimento/cotação/proposta e preparar revisão e PDF com o modelo da agência, prazo real, próximo contato, comparação de recotação e encaminhamento à Europlus. Em seguida, testar os exemplos reais e ajustar a interface, medindo tempo e conversão com definições consistentes. Em paralelo, definir o provedor de leitura bancária e o plano de migração Granatum para o financeiro TravelPro, com conciliação, saldos de corte, lançamentos futuros e comissões preservados. A apresentação à Europlus deve distinguir demonstração conceitual de operação comprovada e vir acompanhada de uma proposta curta de piloto. Roteiro final, integração oficial, expansão da carteira e sociedade avançam de acordo com suas dependências e evidências.

Este documento registra análise e plano. O protótipo local associado é um estudo conceitual; não constitui publicação da aplicação nem anúncio de parceria existente.
