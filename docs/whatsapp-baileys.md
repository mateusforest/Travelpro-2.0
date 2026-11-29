# Conector próprio WhatsApp — TravelPro

Implementação local de 07/10/2026. Não publicada, conforme a escolha de testar localmente primeiro. Não há contratação de servidor ou número pareado nesta entrega.

## Componentes

- `services/whatsapp`: serviço Node 24 persistente, Baileys 7.0.0-rc14 fixado em lockfile (versão RC, exige homologação antes de produção), QR Code, sessões por workspace e reconexão com espera progressiva.
- `backend/whatsapp-bridge.mjs`: comunicação servidor-servidor. Não entrega chaves ao navegador.
- `backend/supabase/app.mjs`: autorização owner/admin para QR/desconexão, webhook, histórico, leads, rascunhos e envio revisado de texto.
- `backend/proposal-delivery.mjs`: envio do PDF personalizado pelo conector, preservando revisão, vínculo ao cliente e registro de envio.
- `dist/whatsapp-connect.js`: modal de conexão em Meu agente e Conexões. Mostra indisponibilidade se o serviço não estiver configurado, sem afirmar que o número está conectado.

O agente atende clientes; COS permanece interno ao portal. Não há canal de comandos internos do COS pelo WhatsApp nesta etapa. Novas conversas Baileys começam em atendimento humano: a equipe pode ativar sugestões por conversa. Nenhuma resposta é enviada automaticamente.

## Teste local isolado

Não execute o servidor principal para este teste: a `.env` da raiz pode apontar para produção.

Na pasta `services/whatsapp`, com Node 24 e pnpm 11:

```powershell
pnpm install --frozen-lockfile --ignore-scripts
node --use-system-ca local-preview.mjs
```

Abra `http://127.0.0.1:4174`. O gateway usa `127.0.0.1:3080`. O painel usa o mesmo componente de QR do portal, um workspace exclusivamente local e chaves aleatórias próprias. Não lê `.env` da raiz nem chama Supabase/IA/produção. Dados de teste ficam em `services/whatsapp/data/local-preview`, ignorados pelo Git.

1. Clique em Conectar número de teste, leia a autorização e gere o QR.
2. No celular de teste: Aparelhos conectados → Conectar um aparelho.
3. Confira o estado conectado. Uma mensagem enviada por outro número ao número pareado incrementa o contador local. O painel não mostra nem salva o conteúdo recebido; a fila cifrada do gateway o mantém somente até confirmar o recebimento local.
4. Desconecte no painel ao terminar; alternativamente remova o aparelho TravelPro no celular. Parar o processo preserva credenciais para reconexão, não equivale a desconectar o aparelho.

Este painel de teste não expõe envio para destinatários. Texto/PDF, persistência do portal e isolamento são cobertos por testes com provedores substitutos. Envio/recebimento com um número real, reinício após pareamento e execução Docker ainda precisam de homologação. A geração do QR real foi verificada sem parear nem enviar mensagens.

## Preparação para hospedagem (não executada)

Use um processo único com disco persistente. Não execute duas réplicas sobre as mesmas sessões. Uma VPS ou serviço de containers persistentes poderá hospedar o gateway; o portal permanece separado.

No gateway configure `.env` a partir de `.env.example`:

- `TRAVELPRO_WHATSAPP_SECRET`: 32 bytes aleatórios em hexadecimal, compartilhados apenas com o backend TravelPro.
- `WHATSAPP_STORAGE_KEY`: outra chave de 32 bytes, somente no gateway; necessária para recuperar as sessões e filas do disco.
- `TRAVELPRO_WHATSAPP_CALLBACK`: `https://www.usetravelpro.com/api/webhooks/whatsapp-baileys`.
- `WHATSAPP_DATA_DIR`: diretório persistente privado. Proteja backups junto das chaves, separadamente.

Para gerar cada chave, individualmente em ambiente administrativo: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Nunca coloque chaves em código, logs compartilhados ou arquivos versionados.

O Compose fornecido expõe a porta somente em loopback. Configure proxy HTTPS na frente antes de ativar. O contexto Docker exclui dados, `.env`, repositórios e arquivos pessoais. O container roda sem privilégios como usuário node. Docker não foi executado nesta máquina.

No backend TravelPro configure `TRAVELPRO_WHATSAPP_URL` (origem HTTPS pública do gateway, sem caminho) e o mesmo `TRAVELPRO_WHATSAPP_SECRET`. O servidor faz chamadas assinadas por HMAC com workspace no caminho, nonce e validade de 60 segundos. O gateway rejeita replay de solicitações. Webhooks são assinados e o portal confere geração da conexão e deduplica mensagens no estado versionado.

Usa a tabela existente `travelpro_integrations`, serviço `whatsapp-baileys`, sem nova migração. O campo `secret` permanece vazio: as credenciais do WhatsApp ficam cifradas no disco do gateway. Não publique antes de provisionar, parear e homologar o fluxo completo.

## Limites operacionais

- Conexão não oficial via WhatsApp Web, sujeita a alterações e restrições da plataforma. Não há promessa de disponibilidade ou proteção contra banimento.
- Uma sessão por agência. Não vincular o mesmo número a agências distintas. O serviço detecta números repetidos entre suas sessões ativas.
- Apenas mensagens individuais novas; grupos, status, newsletters, histórico antigo e mensagens enviadas no próprio celular não são importados. LIDs são mantidos como identificadores de roteamento; não são tratados como telefones. Quando o telefone não estiver disponível, o cliente deve ser vinculado manualmente.
- Texto recebido é registrado; mídia recebida gera aviso para conferir no WhatsApp. Download/armazenamento de anexos e transcrição de áudio não foram implementados.
- Envio: texto revisado e PDF da proposta de até aproximadamente 2,6 MB. Não há disparos em massa, agendamento, recibos de leitura nem confirmação de entrega. “Enviado” significa aceito pelo cliente Baileys, não recebido/lido pelo destinatário.
- Cada envio usa identificador idempotente. Falhas ambíguas ficam pendentes/unknown; não são reenviadas automaticamente. Revise no celular antes de qualquer tentativa nova.
- A fila de entrada persiste cifrada e tenta novamente com espera progressiva. Monitorar quantidade pendente, disco e saúde do processo na hospedagem; ainda não é uma implantação monitorada.
- A conexão oficial existente continua disponível para conversas originadas nela. Regras de 24 horas da Meta continuam aplicadas apenas ao conector oficial. Ao habilitar Baileys, o envio de proposta usa uma conversa Baileys vinculada ao cliente.
- O backend SQLite legado do portal não ganhou estas rotas. A integração de produção foi implementada no backend Supabase; o painel isolado existe para testar sem tocar no banco real.

## Verificação

Na raiz: `pnpm test` e `node scripts/check.mjs`.
No gateway: `node --test test/*.test.mjs`.

Testes cobrem: assinatura/expiração/replay, escopo de agência, controle de papéis, consentimento, QR, cifragem, isolamento de sessão, fila/retry, exclusão de grupos/histórico, duplicação, PDF e falhas ambíguas. Não substituem o teste final com o celular.

Base: [Baileys](https://github.com/WhiskeySockets/Baileys), licença MIT. Dependências e avisos de licença permanecem distribuídos em seus pacotes; não se trata de software oficial do WhatsApp.
