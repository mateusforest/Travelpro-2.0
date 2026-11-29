# Landing page — proposta 02

Abra `/proposta-02.html` no servidor do projeto. A página original é `/index.html` e foi preservada.

## Estrutura

1. O que é: plataforma para agências, com a assinatura “Sua agência. Voando mais rápido.”
2. Entregas: organizar, apresentar e criar com apoio de IA.
3. Funcionamento: exemplo interativo em três etapas, acessível por mouse e teclado.
4. Fechamento com link para o cadastro existente.

Usa os PNGs do estudo de identidade aprovado, sem alterar os arquivos da marca em uso. Fotos e dados de viagem são ilustrativos. Não promete publicação automática, reserva ou emissão.

## HyperFrames

A composição independente está em `dist/proposta-02-motion`. Tem resolução 800 × 620, 10 segundos, sem áudio e uma única timeline GSAP pausada registrada em `window.__timelines['travelpro-demo']`. Todos os recursos estão na própria pasta.

Na landing, o script hospedeiro ajusta a escala, reproduz a timeline em loop e pausa quando a seção está fora da tela ou a aba está oculta. Quem prefere movimento reduzido vê a composição parada e pode iniciar manualmente. Há controle de pausa visível.

Para editar a composição, execute `npm run preview` na pasta dela. Para validar, `npm run check`. Não é necessário MP4 para usar esta proposta.

## Escopo

Template alternativo local, sem substituir a landing principal, sem commit ou publicação. Os links de login e cadastro usam a aplicação existente; o servidor estático de prévia serve apenas para avaliar a landing.
