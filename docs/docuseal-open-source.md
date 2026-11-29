# DocuSeal aberto no TravelPro

## Estado desta entrega

Fonte oficial 3.3.1 baixada em services/docuseal/upstream, commit c6a7555f545ea8ea96207f198c2d8e42d16b091f. O repositório TravelPro guarda o instalador reproduzível; a cópia do fornecedor fica ignorada pelo Git. Não há contratação, token de API ou uso de recursos Pro nesta entrega.

O TravelPro oferece acesso ao painel próprio por agência, orientação e preparação de signatários. Não transfere automaticamente documentos, usuários, mensagens ou estado de assinatura. O DocuSeal mantém seu login. Um rascunho no TravelPro não comprova assinatura. O documento final e o comprovante devem ser anexados manualmente, sem sobrescrever o original.

A instalação não foi iniciada: o computador está sem Docker e WSL. A configuração de containers e o fluxo completo de assinatura ainda precisam ser testados com o serviço real.

## Preparação local

1. Disponibilize um mecanismo Docker para containers Linux (no Windows, normalmente requer WSL2 e pode exigir reinicialização). Consulte a licença do mecanismo escolhido para uso empresarial.
2. Na raiz do TravelPro, execute powershell -NoProfile -ExecutionPolicy Bypass -File services/docuseal/prepare.ps1. O script baixa e verifica a versão; não modifica instalações existentes.
3. Execute docker compose -f services/docuseal/compose.yml up --build -d. A imagem será construída a partir do código aberto oficial sem modificações.
4. Abra http://127.0.0.1:3090 e crie a conta de administrador de teste. Use apenas documentos e signatários fictícios. O volume docuseal_data preserva banco SQLite e arquivos entre reinícios.
5. No ambiente LOCAL do TravelPro, configure TRAVELPRO_DOCUSEAL_WORKSPACES como JSON associando o ID real do workspace de teste ao endereço do painel. Exemplo: {"ID-DO-WORKSPACE-DE-TESTE":"http://127.0.0.1:3090"}. Nunca copie credenciais de produção para o piloto.
6. Em Conexões → Assinatura eletrônica ou no editor de documentos → Painel de assinaturas, abra o painel. Faça login, carregue um PDF fictício, posicione os campos e teste a assinatura pelo link local. Não há SMTP configurado no piloto. Links locais não funcionam para clientes externos.
7. Baixe o PDF concluído e o comprovante e anexe ao documento correto no TravelPro. Confirme o conteúdo e os signatários no próprio DocuSeal; o TravelPro não valida criptograficamente um arquivo anexado.
8. Para parar: docker compose -f services/docuseal/compose.yml stop. Não use down -v: apagaria o volume de documentos.

## Isolamento e produção

A configuração de endereços pertence ao servidor, é consultada após autenticação e usa o workspace da sessão, nunca um ID enviado pelo navegador. Nenhum endereço global é usado como alternativa. Isso limita a exibição de links; a autorização dos documentos continua sendo responsabilidade do DocuSeal.

Não associe agências independentes à mesma conta DocuSeal. Antes de disponibilizar para múltiplas agências, valide contas isoladas ou mantenha instâncias/volumes/domínios separados. Nunca trate o link como isolamento de dados ou login único.

Para produção são necessários hospedagem persistente, HTTPS, domínio, backups testados e configuração de e-mail caso sejam usados convites. A Vercel do portal não executa este servidor Rails persistente. A implantação local só escuta 127.0.0.1. Não foi feita publicação nesta entrega.

A integração automática e login único ficam pendentes de desenvolvimento e validação no código aberto, sem contornar recursos comerciais do fornecedor. Não apresentar o acesso atual como sincronização completa.

## Licença e origem

Fonte: https://github.com/docusealco/docuseal/tree/3.3.1
O projeto possui AGPL-3.0 com termos adicionais, presentes em upstream/LICENSE e upstream/LICENSE_ADDITIONAL_TERMS. A compilação preserva os arquivos de licença e a atribuição DocuSeal. Nenhum código do fornecedor foi alterado. Futuras alterações distribuídas/servidas devem observar os termos aplicáveis e manter uma forma de obter o código correspondente.
