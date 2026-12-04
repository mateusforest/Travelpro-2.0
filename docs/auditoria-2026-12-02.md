# Auditoria geral — 02/12/2026

Revisão de backend, portal, páginas públicas, organização do repositório e documentação, seguida de correção e verificação.

## Resultado

- `npm test`: 400 de 400 testes passando. Antes eram 395/396, com uma falha recorrente no Windows.
- `npm run check`: sintaxe validada.
- Prévia local: as 20 telas do portal abrem sem erro de JavaScript e sem violação da política de segurança nova. Atendimento e cotação foram feitos de ponta a ponta. Landing, login e cadastro também foram conferidos, no desktop e no celular.
- Produção antes da correção: nenhum erro de execução na Vercel nos 7 dias anteriores; `/api/health` 200.
- Não foi encontrado acesso cruzado entre agências: todas as consultas, arquivos e funções do banco são filtrados pela agência da sessão.

## Corrigido

### Segurança e robustez do backend
- **Troca da chave do Atenda podia ser desfeita.** Uma chamada do parceiro em andamento regravava o hash antigo depois da troca, reativando a chave vazada. Agora o registro de "último uso" só grava se o hash ainda for o mesmo (Supabase e SQLite).
- **Limite diário do Atenda:** no máximo 300 pedidos novos por agência em 24 horas, para que uma chave vazada não lote a agência. Reenvios do mesmo `externalId` continuam respondendo.
- **Assinatura de webhooks na Vercel:** o corpo era reconvertido para JSON antes da conferência da assinatura. Mensagens com acento ou `\/` falhariam com 403. Agora os webhooks recebem os bytes originais.
- **Limite de login por endereço de origem**, além do limite por e-mail que já existia.
- **Corpo JSON `null`, endereço malformado e `Host` inválido** agora respondem 400, e não 500 ou 503.
- **Conversa de WhatsApp sem telefone** derrubava todos os webhooks da agência. O acesso ao telefone agora é seguro.
- **Política de segurança do navegador (CSP):** só scripts do próprio site podem rodar (`script-src 'self'`). Também foi incluído um `Permissions-Policy` que bloqueia câmera, microfone, localização e pagamento. O único `onclick` embutido do portal foi trocado por um ouvinte de evento.

### Portal
- **`travel-locations.js` não carregava em 26 páginas.** Quem abria `cotacao.html` direto ficava sem sugestões de cidades e aeroportos, e a origem era apagada ao trocar para voos. Agora todas as páginas carregam esse arquivo.
- **Versões de cache alinhadas:** `api.js` e `public.css` no login e no cadastro.
- **Código morto removido de `portal.js` (cerca de 10 KB):** telas antigas de integrações e segurança com textos "simulado/demonstrativo", ações de simulação de MFA e sessões, o simulador de plano, as prévias do marketplace com dados de exemplo e o aviso de Open Finance. Antes de remover, foi conferido que nenhuma tela ainda usava cada trecho.
- **Faturamento:** as faturas não aparecem mais como "demonstrativas", e o arquivo baixado deixou de dizer "fictício".

### Organização
- **31 arquivos mortos removidos**, cada um conferido por busca antes:
  - estilos e scripts antigos da landing;
  - páginas de proposta abandonadas;
  - o vídeo `hero-motion.mp4` (2,3 MB);
  - seis variações de logo sem uso (cerca de 2,5 MB);
  - GSAP e ScrollTrigger;
  - o `index.html` da raiz;
  - a pasta `proposta-02-motion`, que publicava arquivos internos (`BRIEF.md`, `package.json`) no site.
- **Dependências declaradas:** `pdfjs-dist`, `jszip` e `@napi-rs/canvas` já eram usadas, mas só chegavam como dependências de outros pacotes.
- **Teste que falhava no Windows:** apagava o banco SQLite antes de o servidor fechar. Agora espera o fechamento.
- **Documentação:**
  - README reescrito, mais curto, com a organização das pastas;
  - DEPLOY.md com o passo a passo de publicação, todas as variáveis de ambiente e as nove migrações em ordem;
  - BACKEND.md sem as afirmações desatualizadas (porta 4174, "não precisa de npm", "aplicação só local", recursos que já existem descritos como ausentes);
  - `.env.example` completo.

## Pendências que dependem de decisão ou acesso

1. **Encerramento de sessão inativa no servidor** (`TRAVELPRO_SERVER_IDLE_ENFORCEMENT=true` na Vercel). A migração necessária já está aplicada. Hoje o tempo limite configurado pela agência só vale no navegador. Ativar exige mudar uma variável de produção. **Atualização 04/12:** o relatório do Grupo MF mostrou que a tabela de sessões falta em produção. A migração `20261204_session_activity_record.sql` recria a tabela se faltar e passa a registrar o uso das sessões mesmo com o encerramento desligado. Colar no SQL Editor antes de ativar a variável.
2. **Tabelas-base do Supabase:** `profiles`, `workspaces` e `workspace_members` não têm migração no repositório. A produção funciona, mas outro ambiente não pode ser montado só com o repositório. Para criar a migração, é preciso exportar o esquema atual do Supabase.
3. ~~**Webhook direto da Meta:** no modo Supabase, ele não detecta pedidos de "falar com atendente" nem reabre conversas encerradas.~~ Corrigido depois da auditoria: agora segue as mesmas regras do SQLite e do WA-AKG, com teste próprio.
4. **Lançamentos de custo e comissão por viagem** podem ser editados por qualquer membro da agência, enquanto o catálogo financeiro exige gestor. Confirmar se é intencional.
5. **Recursos que aparecem no portal, mas dependem de ativação comercial:** passagens aéreas (Duffel, ocultas), assinatura eletrônica (DocuSeal por agência), cobrança da assinatura TravelPro, Travel Match e Vuei.
