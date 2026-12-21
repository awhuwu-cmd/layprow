# PROJECT BLACKLINE — Roadmap

Cada milestone entrega funcionalidade real e testável. Nada é marcado como pronto antes de existir no jogo.

## M1 — Protótipo jogável (concluído)

**Status:** implementado e incorporado ao M2/M3 (saves v1 são migrados automaticamente).

- Apartamento mobiliado, rua Rua 9, sedan preto dirigível, ciclo dia/noite e chuva.
- Movimento em primeira pessoa, colisão, interação e controles de toque básicos.
- VANTA com terminal e apps iniciais; salvar/continuar em IndexedDB; ajustes; paisagem obrigatória.
- Abertura VETKA em `splash-screen-v3/`.

## M2 — Mundo contínuo, encomendas, rede e calor (concluído)

**Status:** implementado e preservado no M3 (saves v2 também são migrados).

- Mundo contínuo: Apartamento 04 embutido na Rua 9, sem telas de carregamento nem fade ao cruzar a porta; porta que abre para dentro, trava se houver alguém no vão e fecha sozinha após ~6 s.
- Rua refeita: avenida ±104 m (hoje estendida para ±150 m no M3), fachadas mescladas por material, neon dos dois lados, neblina dia/noite, chuva que segue o jogador, postes e vitrines.
- Pulo (`Espaço` / botão PULAR), joystick flutuante na metade esquerda e corrida alternável no toque.
- App **Encomendas**: compra de lote de insumos, mini-game de selagem em 3 selos, qualidade, 3 ofertas, entrega ativa com marcador verde na calçada, bônus de qualidade, expiração e histórico.
- Navegador NÓS: feed com composer `@lok3s`, mercado com 3 nós VPN e reservas, sites rivais fictícios VAZIO/CORVINA/MERIDIANO com requisitos de VPN e mini-game de sobrecarga (pressão × rastreio, queda temporária).
- Calor/procurado (0–100%, níveis 1–5), resfriamento após 4 s, viatura policial com patrulha, perseguição, giroflex/sirene, multa, apreensão de pacotes e retorno à calçada.
- VANTA: 8 apps, terminal com `status`, janelas arrastáveis/redimensionáveis/maximizáveis (botão, duplo toque, `Esc` restaura), badges de mensagens e encomendas.
- Identidade lok3s (`/home/lok3s`, `lok3s@vanta`); sons M2 sintetizados; save v2 com migração v1→v2.

## M3 — Seis quadras, loja, fome e federal (atual, concluído em código)

**Status:** implementado no código e validado por **1025 asserções headless** (`node tests/smoke.cjs`, 0 falhas). PWA e scaffold Capacitor prontos. **APK ainda não gerado** (ambiente sem JDK/SDK/Gradle/npm e com ~552 MB livres — ver `docs/APK.md`). Falta conferência visual/áudio/toque em aparelho real.

- **Mapa e ruas:** avenida com 6 quadras (x de −150 a +150 m), `worldmap.js` com limites/spawns/região/quadra, streaming por chunks (raio 62 m; Q4 sempre ativa), 5 POIs interativos (Oficina, Correios, Mercado do Bairro, Lanchonete 24H, EPI & Tech), 6 câmeras de rota com LED, 8 carros e 8 pedestres NPC (`crowd.js`).
- **Fome e sofá:** saciedade com faixas e efeito no ritmo a pé, 4 comidas no mercado/lanchonete, sofá funcional (descansa 1 h de jogo, reduz calor e avança o relógio).
- **Cadeia fornecedor → loja → Correios:** 3 fornecedores com prazo/qualidade/risco, app **Minha Loja** (até 6 anúncios, fotos, preço, pacotes, pedidos de compradores, despacho), vitrine **Mercado Bairro** com vendedores NPC, prévia de risco e despacho nos Correios com taxa e líquido.
- **Fotos, luvas e câmeras:** câmera compacta (`C` ou botão no app) e luvas descartáveis na EPI & Tech; **Central de Câmeras** desliga temporariamente as câmeras de rota com VPN.
- **Banco Atlas e risco federal:** registros de nome/rosto gravados em abordagem policial, site fictício Banco Atlas com expurgo em mini-game abstrato, estágios federal (monitorado → investigado → mandado → cerco), SUV + 4 agentes federais em cena (`feds.js`), `federalRaid` com multa/acordo e apreensão.
- **Eventos dinâmicos:** 6 eventos do bairro (demanda, preço, risco de despacho, desconto de fornecedor, calor, câmeras).
- **Direção, viatura e HUD:** sedan mais fácil de dirigir, colisão de parede, viatura com patrulha x ±146, antecipação de alvo, desistência no apto e giroflex de 3 fases; minimapa semi-transparente e suavizado (`ui/minimap.js`); chips de fome, federal e quadra.
- **VANTA:** desktop em 3 grupos (OPERAÇÃO/REDE/SISTEMA) com 12 ícones e descrições, 3 apps novos, badges, terminal com `fornecedores`, `loja`, `cameras`, `banco`, `net` ampliado e `status` M3.
- **Interface e entrega:** botões grandes/restyle, modais de serviço, estado v3 com migração v1/v2→v3, `manifest.webmanifest`, `sw.js` (cache `blackline-m3-v0.3.0`), ícones em `icons/`, `capacitor.config.json`, `scripts/prepare-www.sh` e `docs/APK.md`.

### Pendências do M3 (ambiente, não código)

- Gerar o APK em máquina com Node/npm, JDK 17 e Android SDK (`docs/APK.md`).
- Conferir em aparelho real: FPS/WebGL, layout, toque, áudio, PWA offline e instalação.
- Rotinas de NPC por horário, faixas de trânsito com IA, interiores de comércio, facções e investigação narrativa ficam para M4+.

## M4 — NPCs, trânsito, facções e economia

- Rotinas de NPCs por horário (casa, trabalho, comércio), pathfinding simples em grade e diálogo contextual.
- Trânsito com IA de faixa e mais veículos dirigíveis; pedestres com guarda-chuva; LOD/pool de NPCs.
- Facções rivais (nome, personalidade, caixa, reputação, metas e conflitos internos), decisões autônomas e alianças.
- Economia abstrata ampliada: contratos fictícios, demanda, prazos, avaliações, inadimplência; evolução da loja do jogador com painel administrativo e mensagens de clientes.

## M5 — Investigação e consequências

- Sistema de atenção institucional ampliado a partir do risco federal do M3, evidências narrativas, testemunhos e contradições.
- Fases de investigação, surpresas de roteiro e possibilidade de detenção.
- Finais múltiplos: BLACKLINE TERMINATED, COLAPSO TOTAL, FALÊNCIA, TRAIÇÃO, DESAPARECIMENTO, INDEPENDÊNCIA.
- Sequência cinematográfica de prisão com áudio, luz e câmera.
- IRONMAN: falha definitiva apaga/inutiliza saves da campanha.

## M6 — Conteúdo de mundo e áudio gravado

- Rádio do carro e estações fictícias; música original em camadas reagindo a tensão/horário.
- Mais bairros, interiores de comércios, estacionamentos e garagem.
- Assets `.glb`/texturas otimizadas e sons gravados/sintetizados adicionais.

## M7 — Polimento, mobile e lançamento

- Build Vite + migração para TypeScript; projeto Android nativo (`npx cap add android`), ícones, splash, permissões e ciclo de vida.
- Testes em aparelhos intermediários; orçamento de memória e draw calls; geração e assinatura do APK.
- Acessibilidade: remapeamento completo, escala de HUD, daltonismo nos marcadores.
- Balanceamento de economia e investigação, QA de saves/migrações e versão web estática.
