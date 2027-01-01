# PROJECT BLACKLINE — Roadmap

Cada milestone entrega funcionalidade real e testável. Nada é marcado como pronto antes de existir no jogo.

## M1 — Protótipo jogável (concluído)

**Status:** implementado e incorporado ao M2/M3/M4/M5 (saves v1 são migrados automaticamente).

- Apartamento mobiliado, rua Rua 9, sedan preto dirigível, ciclo dia/noite e chuva.
- Movimento em primeira pessoa, colisão, interação e controles de toque básicos.
- VANTA com terminal e apps iniciais; salvar/continuar em IndexedDB; ajustes; paisagem obrigatória.
- Abertura VETKA em `splash-screen-v3/`.

## M2 — Mundo contínuo, encomendas, rede e calor (concluído)

**Status:** implementado e preservado no M5 (saves v2 também são migrados).

- Mundo contínuo: Apartamento 04 embutido na Rua 9, sem telas de carregamento nem fade ao cruzar a porta; porta que abre para dentro, trava se houver alguém no vão e fecha sozinha após ~6 s.
- Rua refeita: avenida (hoje estendida para ±176 m e com anel norte no M4), fachadas mescladas por material, neon dos dois lados, neblina dia/noite, chuva que segue o jogador, postes e vitrines.
- Pulo (`Espaço` / botão PULAR), joystick flutuante na metade esquerda e corrida alternável no toque.
- App **Encomendas**: compra de lote de insumos, mini-game de selagem em 3 selos, qualidade, 3 ofertas, entrega ativa com marcador verde na calçada, bônus de qualidade, expiração e histórico.
- Navegador NÓS: feed com composer `@lok3s`, mercado com 3 nós VPN e reservas, sites rivais fictícios VAZIO/CORVINA/MERIDIANO com requisitos de VPN e mini-game de sobrecarga (pressão × rastreio, queda temporária).
- Calor/procurado (0–100%, níveis 1–5), resfriamento após 4 s, viatura policial com patrulha, perseguição, giroflex/sirene, multa, apreensão de pacotes e retorno à calçada.
- VANTA: apps, terminal com `status`, janelas arrastáveis/redimensionáveis/maximizáveis, badges de mensagens e encomendas.
- Identidade lok3s (`/home/lok3s`, `lok3s@vanta`); sons M2 sintetizados; save v2 com migração v1→v2.

## M3 — Seis quadras, loja, fome e federal (concluído)

**Status:** implementado e preservado no M5 (validado pela suíte headless).

- **Mapa e ruas:** avenida com 6 quadras, `worldmap.js` com limites/spawns/região/quadra, streaming por chunks (raio 62 m; Q4 sempre ativa), 5 POIs interativos (Oficina, Correios, Mercado do Bairro, Lanchonete 24H, EPI & Tech), 6 câmeras de rota com LED, carros e pedestres NPC (`crowd.js`, ampliado no M4).
- **Fome e sofá:** saciedade com faixas e efeito no ritmo a pé, 4 comidas no mercado/lanchonete, sofá funcional.
- **Cadeia fornecedor → loja → Correios:** 3 fornecedores com prazo/qualidade/risco, app **Minha Loja** (até 6 anúncios, fotos, preço, pacotes, pedidos de compradores, despacho), vitrine **Mercado Bairro** com vendedores NPC, prévia de risco e despacho nos Correios com taxa e líquido (fluxo interativo M5 adicionado depois).
- **Fotos, luvas e câmeras:** câmera compacta (`C` ou botão no app) e luvas descartáveis na EPI & Tech; **Central de Câmeras** desliga temporariamente as câmeras de rota com VPN.
- **Banco Atlas e risco federal:** registros de nome/rosto gravados em abordagem policial, site fictício Banco Atlas com expurgo em mini-game abstrato, estágios federal, SUV + 4 agentes federais em cena (`feds.js`), `federalRaid` com multa/acordo e apreensão.
- **Eventos dinâmicos:** 6 eventos do bairro (demanda, preço, risco de despacho, desconto de fornecedor, calor, câmeras).
- **Direção, viatura e HUD:** sedan, colisão de parede, viatura com patrulha, antecipação de alvo, desistência no apto e giroflex de 3 fases; minimapa semi-transparente e suavizado; chips de fome, federal e quadra.
- **Interface e base:** estado v3 com migração v1/v2→v3, PWA (`manifest.webmanifest`, `sw.js`, `icons/`), `capacitor.config.json`, `scripts/prepare-www.sh`.

## M4 — Bairro aberto, mãos, interiores e rivais (concluído)

**Status:** implementado, validado por testes headless e com APK debug gerado no GitHub Actions (`m4-build-3`).

- **Rede viária e carro:** avenida ampliada até x ±176 e anel norte (Rua 18 Oeste/Leste e Rua 21) com 4 cruzamentos; carro em câmera de terceira pessoa; mais NPCs e viatura de apoio.
- **Interiores visitáveis:** Mercado do Bairro e Correios com salas 3D próprias, balcões e saída para a Rua 9.
- **Mãos visíveis:** preparo manual com marcador e animação de entrega (`hands.js`).
- **Apartamento:** TV com 3 canais e geladeira grátis.
- **Rivais do bairro:** Corvo, Vespa e Mula (roubo do ponto, dedurada e fuga).
- **Tela cheia e VANTA:** botões `⛶`, modo imersivo nativo no APK, VANTA com tela inicial por grupos, dock e alvos maiores.
- **APK via GitHub Actions:** workflow passa a rodar testes, montar `www/`, aplicar `sensorLandscape` + `applyImmersive()` e publicar o APK debug em Releases.

## M5 — Operação, defesa e campanha (atual, concluído em código)

**Status:** implementado e validado por **1437 asserções headless** (`node tests/smoke.cjs`, 0 falhas). APK debug M5 gerado pelo workflow **Build Android APK (M5)** em Releases ([`m5-build-4`](https://github.com/awhuwu-cmd/layprow/releases/tag/m5-build-4)). Falta conferência visual/áudio/toque em aparelho real.

- **Sites próprios e renda:** Lok3s Supply (R$ 20/h, rep 0), Nó 04 (R$ 14/h, rep 4) e Rádio Rua 9 (R$ 26/h, rep 10); renda passiva por minuto de jogo enquanto online e com integridade > 50%; cura lenta, queda e recuperação.
- **Reputação e melhorias:** 0–100 com 5 níveis (INICIANTE → LENDA DA RUA 9); Escudo de tráfego (R$ 180), Backup automático (R$ 150) e Sensores de acesso (R$ 140) por site, com contra-medida nas ameaças.
- **Defesa digital fictícia:** 5 ameaças abstratas (botnet, intrusão, vazamento, disputa digital, página alterada), 3 respostas cada, custo opcional, consequência ao expirar, limite de 3 alertas ativos e agendamento automático.
- **Eventos recorrentes:** 10 ocorrências (polícia, fiscalização, cliente, Corvina, retaliação, fornecedor, Íris, Nara, disputa, energia) elegíveis por flags, com escolhas, efeitos e expiração.
- **Correios interativos:** fluxo de 4 passos no balcão (conferência, embalagem, selagem com luvas, despacho com prévia real de risco), 3 embalagens, rastreio `preparado → triagem → em rota → entregue`, incidentes fictícios com escolhas e resolução também na Carteira/alerta/terminal; `shipOrder` legado preservado.
- **Campanha reconstruída:** 6 capítulos encadeados com contexto, motivo, objetivo, passos verificáveis, recompensa e consequência, visíveis no app Diário e no terminal.
- **VANTA e interface:** app `monitor` vira **Segurança**; Diário, Carteira, Mensagens (thread sintética Central do Bairro), Arquivos (`seguranca/`, `correios/`), Loja e Encomendas mostram o M5; botão `▲ ALERTAS` no HUD com contador e modal de fila; terminal ganha `sitios`, `defesa`, `eventos`, `evento`, `correios`, `missoes`.
- **Versão e base:** `v0.5.0` / M5, cache `blackline-m5-v0.5.0`, módulo `src/data/m5.js`; save continua `version: 3` com normalização dos campos M5; toda a base M2/M3/M4 preservada.

### Pendências do M5 (ambiente, não código)

- Conferir em aparelho real: FPS/WebGL, layout em telas pequenas, toque, áudio, PWA offline, instalação do APK e as novas telas M5.
- Rotinas de NPC por horário, faixas de trânsito com IA e mais interiores continuam para milestones futuros.

## M6 — Investigação e consequências

- Sistema de atenção institucional ampliado a partir do risco federal, evidências narrativas, testemunhos e contradições.
- Fases de investigação, surpresas de roteiro e possibilidade de detenção.
- Finais múltiplos: BLACKLINE TERMINATED, COLAPSO TOTAL, FALÊNCIA, TRAIÇÃO, DESAPARECIMENTO, INDEPENDÊNCIA.
- Sequência cinematográfica de prisão com áudio, luz e câmera.
- IRONMAN: falha definitiva apaga/inutiliza saves da campanha.

## M7 — Conteúdo de mundo e áudio gravado

- Rádio do carro e estações fictícias; música original em camadas reagindo a tensão/horário.
- Mais bairros, interiores de comércios, estacionamentos e garagem.
- Rotinas de NPCs por horário, pathfinding simples em grade e trânsito com IA de faixa.
- Assets `.glb`/texturas otimizadas e sons gravados/sintetizados adicionais.

## M8 — Polimento, mobile e lançamento

- Build Vite + migração para TypeScript; projeto Android nativo local (`npx cap add android`), ícones, splash, permissões e ciclo de vida.
- Testes em aparelhos intermediários; orçamento de memória e draw calls; geração e assinatura de APK de release.
- Acessibilidade: remapeamento completo, escala de HUD, daltonismo nos marcadores.
- Balanceamento de economia e investigação, QA de saves/migrações e versão web estática.
