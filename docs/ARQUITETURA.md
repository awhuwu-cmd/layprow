# PROJECT BLACKLINE — Arquitetura Técnica (v0.3.0 / Milestone 3)

## 1. Visão geral

PROJECT BLACKLINE é um simulador de vida dupla em primeira pessoa, em pt-BR, feito para rodar no navegador (desktop e celular), instalável como PWA e preparado para empacotamento Android via Capacitor.

A experiência tem três camadas acopladas por um estado central:

1. **Mundo físico contínuo** — Apartamento 04 embutido no mesmo mundo 3D da Rua 9, agora com 6 quadras e streaming por chunks; sedan, viatura policial, SUV e agentes federais, carros e pedestres NPC, chuva e dia/noite. Sem troca de cena ou tela de carregamento entre apto e rua.
2. **Mundo digital** — sistema operacional fictício VANTA (terminal, arquivos, mensagens, carteira, encomendas, fornecedores, minha loja, central de câmeras, monitor, diário, ajustes e navegador com rede NÓS, sites rivais, Mercado Bairro e Banco Atlas).
3. **Simulação** — relógio, dinheiro, fome, estoque e qualidade, fornecedores→loja→Correios, fotos e luvas, VPN/rastreio fictício, câmeras de rota, calor/procurado, patrulha e captura policial, registros, risco federal, eventos de bairro e `processTime`.

Tudo que existe no jogo é inventado: produtos, empresas, rede, sites, bancos, fornecedores, facções, VPN, "sobrecargas" e narrativa. Não há instruções nem mecânicas do mundo real.

## 2. Stack e decisão do Milestone 3

| Camada | Escolha | Situação |
|---|---|---|
| Render 3D | Babylon.js 9.40 (UMD vendorizado em `vendor/babylon.js`) | Ativo |
| Linguagem | JavaScript ES Modules com JSDoc (migração para TypeScript prevista) | Ativo |
| Build | Sem build no M3 (roda direto em servidor estático) | Ativo |
| Vite + TypeScript | `package.json`, `vite.config.js`, `tsconfig.json` prontos | Preparado |
| Persistência | IndexedDB (com espelho/fallback em localStorage), estado v3 | Ativo |
| Áudio | Web Audio API, 100% sintetizado em tempo real | Ativo |
| Testes | Node + `NullEngine` do Babylon + shim DOM (`tests/`) | Ativo (1025 asserções) |
| PWA | `manifest.webmanifest`, `sw.js` (cache `blackline-m3-v0.3.0`), `icons/` | Ativo |
| Android | Capacitor 6: `capacitor.config.json`, deps em `package.json`, `scripts/prepare-www.sh` | Preparado; **APK não gerado** (`docs/APK.md`) |

**Por que sem build no M3:** o ambiente de desenvolvimento é um celular Android sem npm, JDK ou Android SDK. Um único `babylon.js` vendorizado + módulos ES nativos mantém o projeto real, modular e offline. O código já está separado em módulos e os arquivos de configuração permitem adotar Vite/TypeScript/Capacitor sem reescrever a lógica.

## 3. Estrutura de pastas

```
project-blackline/
├── index.html                 # Shell: canvas, menu, HUD M3, minimapa, pausa, VANTA, modais, CSS
├── manifest.webmanifest       # Metadados PWA (paisagem, fullscreen, pt-BR, 4 ícones)
├── sw.js                      # Service worker offline (cache blackline-m3-v0.3.0)
├── icons/                     # icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png
├── capacitor.config.json      # appId com.vetka.blackline, webDir www
├── README.md                  # Execução, controles, sistemas M3, testes e limites
├── package.json               # Versão 0.3.0; scripts test/prepare:www/cap:add/cap:sync
├── vite.config.js             # Config preparada (não usada no M3)
├── tsconfig.json              # allowJs + checkJs para migração gradual
├── scripts/
│   └── prepare-www.sh         # Copia o shell estático para www/ (rodar com sh)
├── vendor/
│   └── babylon.js             # Babylon.js 9.40 UMD (Apache-2.0)
├── src/
│   ├── main.js                # Bootstrap, loop, interações, sistemas M2/M3, save, polícia/federal
│   ├── core/
│   │   ├── config.js          # Versão 0.3.0/M3, ajustes padrão, presets, teclas
│   │   ├── state.js           # GameState v3, migração v1/v2→v3, IndexedDB, regras M2/M3
│   │   ├── input.js           # Teclado, mouse/pointer lock, toque (joystick + pulo)
│   │   ├── audio.js           # Barramentos e síntese Web Audio (M1 + M2)
│   │   ├── time.js            # Relógio, ciclo dia/noite, neblina
│   │   └── ui.js              # Toasts, modal, helpers DOM e formatação
│   ├── world/
│   │   ├── worldmap.js        # Limites, spawns, região, altura do chão e quadra por x
│   │   ├── materials.js       # Texturas procedurais e materiais compartilhados (inclui M3)
│   │   ├── apartment.js       # Apartamento 04 + interativos (inclui sofá) + luzes
│   │   ├── street.js          # Rua 9 em 6 chunks, streaming, POIs, câmeras, chuva, porta
│   │   ├── crowd.js           # 8 carros NPC + 8 pedestres com wrap e animação de pernas
│   │   ├── vehicle.js         # Sedan executivo dirigível (física ajustada no M3)
│   │   ├── police.js          # Viatura: patrulha x ±146, perseguição, giroflex 3 fases, captura
│   │   ├── feds.js            # SUV + 4 agentes federais (idle/observe/pursuit/surround)
│   │   └── player.js          # Andar, correr, pular, colidir, interagir, dirigir, ritmo por fome
│   ├── data/
│   │   ├── m3.js              # Blocks, POIs, câmeras, comida, EPI, fornecedores, eventos, risco
│   │   ├── fs.js              # Sistema de arquivos fictício do VANTA (/home/lok3s)
│   │   ├── messages.js        # Contatos, threads, posts da rede NÓS, mercado
│   │   └── network.js         # Estoque, catálogo VPN, sites rivais, pontos de entrega
│   └── ui/
│       ├── menu.js            # Menu principal, pausa, créditos, novo/continuar
│       ├── hud.js             # HUD: relógio, calor, fome, federal, quadra, prompts, objetivo
│       ├── minimap.js         # Minimapa 180×110 semi-transparente e suavizado
│       ├── touch.js           # Joystick flutuante + botões de toque
│       ├── settings.js        # Ajustes (gráficos, áudio, teclas, HUD/toque)
│       ├── computer.js        # Desktop em 3 grupos, 12 ícones, badges e janelas
│       ├── terminal.js        # Comandos M2/M3, histórico, autocomplete (lok3s@vanta)
│       └── apps.js            # 11 apps M2/M3 + Navegador (NÓS, Mercado Bairro, Banco Atlas)
├── tests/
│   ├── smoke.cjs              # Suíte headless M3 (1025 asserções)
│   └── dom-shim.cjs           # DOM mínimo (elementos, innerHTML, dataset, canvas 2D, eventos)
└── docs/
    ├── ARQUITETURA.md         # Este documento
    ├── ROADMAP.md             # Milestones
    ├── ASSETS.md              # Requisitos de assets
    ├── PERFORMANCE.md         # Estratégia de desempenho
    └── APK.md                 # Situação do PWA/APK, bloqueio e passo a passo
```

## 4. Diagrama de dependências

```
                       ┌──────────────────────┐
                       │       index.html     │  (manifest, sw opcional, shell/CSS)
                       └──────────┬───────────┘
                                  │
                             src/main.js
        ┌───────────────┬─────────┼──────────────┬────────────────┐
        ▼               ▼         ▼              ▼                ▼
   core/config    core/state  core/input    core/audio       core/time
        │               │         │              │                │
        ├───────────────┴─────────┴──────────────┘                │
        ▼                                                         ▼
   ui/menu, ui/hud, ui/minimap, ui/touch, ui/settings  ◄── world/* (Babylon)
        │                                                         ▲
        ▼                                                         │
   ui/computer ──► ui/terminal ──► data/fs                       │
        │                                                         │
        ├──► ui/apps ──► data/messages, data/network, data/m3    │
        └──► core/state ◄──── (dinheiro, fome, estoque, calor, federal, save)
                                                                  │
   world/worldmap ──► data/m3 (BLOCKS/POIS), apartment.APT_ORIGIN
   world/street ──► worldmap, materials, data/m3 (POIs, câmeras)
   world/crowd, world/feds, world/police, world/vehicle ──► materials
   world/player ──► worldmap, vehicle
   ui/minimap ──► data/m3 (BLOCKS, POIS, CAMERAS) + canvas 2D
```

Regras de dependência:

- `core/*` não importa `ui/*` nem `world/*` (exceto `ui.js` que é DOM puro).
- `world/*` depende de Babylon global, `core/config`, `world/materials`, `world/worldmap` e `data/m3`.
- `ui/*` nunca manipula malhas; conversa com o mundo por callbacks fornecidos em `main.js` (ex.: `minimap.update` recebe um objeto com posições).
- `data/*` é dado puro, sem DOM.
- O estado da campanha vive em `GameState` (`core/state.js`) e é a única fonte de verdade persistida.
- `main.js` orquestra todos os sistemas M2/M3 (`runSystems`, `processTime`, `syncCameraLeds`, `updateMinimap`, `handleCaught`, `handleFederalRaid`, `handleDoor`, `openService`).

## 5. Mundo contínuo (M2 base + M3)

- `world/worldmap.js` exporta `WORLD_BOUNDS = { minX:-150, maxX:150, minZ:-19.2, maxZ:11.0 }`, `APT_SPAWN`, `STREET_SPAWN`, `regionOf(x,z)`, `groundY(x,z)`, `blockAt(x)`, `blockName(x)` e `nearestPOI(x,z,maxDist,list)`.
- **Quadras:** `data/m3.js` define `BLOCKS` de 50 m: Q1 Oficina (−150..−100), Q2 Correios (−100..−50), Q3 Mercado (−50..0), Q4 Apto 04 (0..50), Q5 Clube (50..100), Q6 Posto (100..150).
- **Apartamento 04:** `APT_ORIGIN = { x:0, y:0.04, z:-15.25 }`; fachada em `z ≈ -11,45`; região `apartment` é `|x| <= 4,45 && -19,1 <= z <= -11,5`. Interativos incluem cama, sofá (descanso M3), TV, luz, geladeira, janela e computador.
- **Porta externa:** eixo em `(2.3, 0.04, -11.6)`, abre para dentro até `rotation.y = 1.75`; `DOOR_CLOSED_COLLIDER` e `isDoorTrapping`; `setDoorOpen`, `toggleDoor`, `getDoorCollider`; `main.js` fecha sozinha após ~6 s se o jogador estiver longe.
- **Rua 9 em 6 chunks:** `street.js` cria uma raiz `chunk_<id>` por quadra; conteúdo estático é mesclado por material (`MergeMeshes`), letreiros neon usam materiais emissivos compartilhados e o asfalto/calçadas/pinturas são malhas únicas.
- **Streaming:** `STREAM_RADIUS = 62` (distância do centro da quadra) e `ALWAYS_ON_CHUNKS = [4]`; `updateStreaming({x,z})`, `getActiveChunks()`, `chunkAtX(x)`, `chunkById(id)`. Chunk desativado desliga o nó correspondente (malhas, luzes e câmeras).
- **POIs (5):** Oficina Rua 9 (−122, −9,4), Correios (−70, −9,4), Mercado do Bairro (−36, −9,4), Lanchonete 24H (−18, 9,4), EPI & Tech (24, 9,4). Cada POI gera um interativo `poi_<id>` que abre `#serviceModal` em `main.js`.
- **Câmeras de rota (6):** `cam_01`..`cam_06` com LED `ledOn`/`ledOff`; `street.cameraNodes` expõe os pares e `setCameraOff(id, off)` troca o LED (retorna `false` para id desconhecido).
- **Crowd (`crowd.js`):** 8 carros NPC em duas faixas (z = ±2,2) e 8 pedestres em duas calçadas (z = ±8,8/9,8); wrap em x ±148; `setEnabled(bool)`, `update(dt)`. Sem colisão com o jogador.
- **Feds (`feds.js`):** SUV preto + 4 agentes (paletó, camisa, gravata, distintivo). Modos: `idle` (estágio ≤ 1, escondidos), `observe` (estágio 2, postos fixos), `pursuit` (estágio 3, SUV segue o x do jogador e agentes perseguem na rua; captura a 2,0 m), `surround` (estágio 4, agentes cercam a porta do apto; interceptam quem está na rua a até 14 m da porta). Dentro do apartamento nunca prendem. Cooldown de 8 s após captura. Beacon pulsante em `mats.fedBeacon`. `update(dt, { px, pz, stage, indoor, now })`.
- **Materiais M3:** `materials.js` adiciona `policeStripe`, `npcPaintA/B`, `npcSkin`, `npcCloth`, `fedSuit`, `fedBeacon` (emissivo) além dos materiais compartilhados do M2.

## 6. Estado e persistência

`GameState` (versão 3) guarda, além dos campos M1/M2:

- `player`: mundo/região, posição no mundo contínuo, yaw/pitch, dinheiro.
- `time`: minutos totais e dia.
- `flags`: progresso M1/M2 + `boughtGloves`, `restedOnce` e demais flags M3.
- `threads`/`feed`: mensagens e rede NÓS.
- `orders`, `notes`, `transactions`, `vehicle` e `stats`.
- `stock`: insumos, pacotes, soma/contagem de qualidade, `bias` (bônus de qualidade acumulado dos fornecedores).
- `vpn.owned`, `deliveries`, `sites`, `heat`, `lastHeatAt` (M2).
- **M3:** `hunger` (começa em 80), `gear { gloves, camera }`, `photos` (até 8), `suppliers { orders, seq }`, `store { listings (até 6), orders, sales, revenue, history }`, `market { npc, eventId, eventUntil, nextEventAt, eventSeq, npcStamp }`, `shipping { history }`, `cameras { off: { id: untilMinute } }`, `records` (até 8), `recordSeq`, `fedRisk` (0–100), `bank { attempts, lastAt }`, `lastProcessedMin`.

Persistência:

- IndexedDB `blackline` → store `saves` → registro `slot1` (um slot).
- Espelho/fallback síncrono em `localStorage` (`blackline.save.slot1`); vence o `savedAt` mais recente; em falha de IndexedDB o save local é usado.
- **Migração v1 → v2:** saves do M1 guardavam a posição do apto em `z` local; se `world === 'apartment'` e `z > -10`, soma-se `-15.25`.
- **Migração v2 → v3:** saves M2 recebem os campos M3 com padrões via `_normalize()`; nenhuma chave interna de save/DB mudou (`blackline`, `slot1`).
- Ajustes em `localStorage` (`blackline.settings.v1`), separados da campanha.
- Save manual: menu de pausa, comando `save`, dormir na cama, e ao fechar/esconder a página; autosave a cada 60 s.

## 7. APIs internas principais

- `GameState` (M2): `newGame()`, `load()`, `save()`, `hasSave()`, `addMoney(v,label)`, `setFlag(k,v)`, `addHeat(n)`, `coolHeat(dt,nowMs)`, `wantedLevel(h)`, `caughtByPolice(nowMs)`, `buyInsumos()`, `finishPack(q)`, `refreshOffers()`, `acceptDelivery(id)`, `deliverActive()`, `expireDelivery(minutes)`, `vpnCapacity()`, `vpnMitigation()`, `vpnPush()`, `attackSuccess(id)`, `attackFail(id)`, `isSiteOffline(id)`, `subscribe(fn)`.
- `GameState` (M3): `tickHunger(dt, opts)`, `moveScale()`, `hungerLabel()`, `eatFood(itemId, opts)`, `restOnSofa(minutes)`, `hasGear(id)`, `buyGear(id)`, `takePhoto(label)`, `orderFromSupplier(supplierId)`, `pendingSupplierOrders()`, `createListing(opts)`, `toggleListing(id, active)`, `removeListing(id)`, `openStoreOrders()`, `spawnBuyerOrder(listingId, atMinute)`, `previewShipping(orderId, opts)`, `shipOrder(orderId, opts)`, `activeEvent(now)`, `eventMods(now)`, `npcMarket(now)`, `isCameraOff(id, now)`, `camerasOffCount(now)`, `camerasOnCount(now)`, `disableCamera(id, now)`, `activeRecords()`, `addFedRisk(n)`, `fedStage(risk)`, `fedStageLabel()`, `riskFactors()`, `startBankBreach()`, `finishBankBreach(success, nowMin)`, `federalRaid(nowMs)`, `processTime(nowMinutes)`.
- `AudioEngine`: `init()`, `setVolumes()`, `uiClick()`, `footstep()`, `engineStart/Stop/Update()`, `jump()`, `land()`, `packOk/packBad/packDone()`, `delivery()`, `cash()`, `orderNew/orderFail()`, `attackPulse/attackHit/attackMiss/attackWin/attackFail()`, `alertHeat()`, `heatDown()`, `browserTab()`, `pageLoad()`, `windowOpen/windowMax/windowResize()`, `policeRadio()`, `caught()`, `dropMarker()`, `doorCreak()`, `sirenStart/sirenStop()`.
- `Input`: `moveVector()`, `running()`, `consumeJump()`, `consumeMouse()`, `consumeTouchLook()`, `wasCode()`, `wasPressed()`, `enable(bool)`, `setBindings(keys)`.
- `Player`: `setWorld(world,x,z,yaw,pitch,bounds)`, `teleport(x,z,yaw,pitch)`, `update(dt, ctx)`, `enterCar()`, `exitCar(colliders)`, `_blocked()`, `region()`, `groundAt()`, `moveScale` via estado.
- `Street`: `setDoorOpen(bool,instant)`, `toggleDoor(px,pz)`, `isDoorTrapping(px,pz)`, `getDoorCollider()`, `setDropPoint(x,z,on)`, `getDropPoint()`, `setRain(n)`, `getRain()`, `setEnabled(bool)`, `update(dt,now,focus)`, `updateStreaming(pos)`, `getActiveChunks()`, `chunkAtX(x)`, `chunkById(id)`, `setCameraOff(id, off)`.
- `Crowd`: `setEnabled(bool)`, `update(dt, info)`; arrays `cars` e `peds` com `{ x, z, dir, speed }`.
- `Feds`: `setEnabled(bool)`, `update(dt, info)`; propriedades `mode`, `stage`, `suv`, `agents`, `cooldown`; callback `onCatch`.
- `Minimap`: `resize(w,h)`, `setVisible(on)`, `update(dt, info)`, `draw()`; helper `worldToMap(wx,wz,camX,camZ,w,h,scale)`.
- `Computer`: `open()`, `close(reason)`, `openApp(id, opts)`, `closeWindow(id)`, `focusWindow(id)`, `_refreshBadges()`; desktop em `GROUPS` (`operacao`, `rede`, `sistema`), janelas arrastáveis/redimensionáveis/maximizáveis.
- `main.js`: máquina de estados `menu → boot → playing → paused → gameover` e `mode` do jogador (`walk`/`drive`); `window.Blackline` expõe estado, jogador, carro, mundo, feds, minimapa, `openService`, `takePhoto` e `stats()`.

## 8. Regras M3 resumidas

- **Fome:** `tickHunger` perde 0,006/s real (×1,35 em movimento). Faixas: `SACIADO` ≥ 70, `FOME LEVE` ≥ 35, `FAMINTO` ≥ 15, `SEM ENERGIA` < 15. `moveScale` = 1 / 0,9 (< 18) / 0,78 (= 0). Comidas: Café R$ 12 (+14), Lanche R$ 24 (+28), Marmita R$ 42 (+46), Cesta R$ 68 (+74); lanchonete cobra +15%.
- **Sofá:** descansa 15–240 min (padrão 60), reduz calor em 3 e saciedade em `min × 0,03`.
- **Fotos:** exige câmera e pacote; qualidade 58–88 + 10 com luvas, limitada a 40–100; rótulos de `PHOTO_LABELS`; sem luvas +1 de risco federal.
- **Fornecedores:** sul R$ 120/12 un./risco 3/25 min; norte R$ 190/12 un./+12 qualidade/risco 7/45 min; express R$ 260/14 un./+18 qualidade/risco 12/15 min. Até 3 pedidos em rota; chegada processada por `processTime`.
- **Loja:** até 6 anúncios, título 2–40, preço R$ 8–600, 1–4 pacotes, foto livre; pedidos com validade 50–90 min, até 6 abertos; `Mercado Bairro` com 12 anúncios de 6 vendedores NPC atualizados a cada 20 min.
- **Correios:** taxa `8 + 4 × pacotes`; risco = fatores (sem luvas +12, câmeras ativas +9 × risco de câmera do evento, evento de risco `(mult−1)×30`, procurado +8×nível até 3, saída vigiada +4) × multiplicador de risco do evento; `RISCO ≤ 8%` é seguro; calor `round(risco×0,5)`, federal `round(risco×0,4)`.
- **Câmeras:** `disableCamera` exige VPN ≥ 1, desliga por 120 min de jogo e soma +1 de risco federal.
- **Registros/Polícia:** `caughtByPolice` grava registro, multa `80 + 70 × nível`, zera pacotes, calor → 8, federal `3 + 2 × nível`.
- **Risco federal:** estágios 12/34/58/82 → `MONITORADO` / `INVESTIGADO` / `MANDADO EMITIDO` / `CERCO NA PORTA`; 7 fatores em `riskFactors()`.
- **Expurgo (Banco Atlas):** `startBankBreach`/`finishBankBreach`; 14 s, 3 passos (2 com ≥ 2 nós VPN), faixa de 24% da largura; sucesso apaga registros ativos, calor −40 (mínimo 0) e federal −30; falha federal +14 e calor +8; cooldown de 10 min de jogo; cancelar não conta.
- **`federalRaid`:** multa/acordo `min(dinheiro, 300 + 150 × max(1, estágio))`, apreende pacotes, encerra pedidos abertos como `seized`, calor → mínimo 10, `fedRisk` → 22.
- **Eventos:** 6 eventos (`MARKET_EVENTS`) com duração 60–95 min, primeiro por volta de 21:50 e intervalo de 55–95 min; modificam demanda, preço, risco de câmera/envio, desconto de fornecedor e calor.

## 9. Fluxo de uma sessão

1. `index.html` carrega → tela de boot/splash VANTA → menu principal (com checagem de rotação paisagem).
2. **NOVA CAMPANHA** cria estado v3 e monta o mundo contínuo (apto + 6 quadras habilitados juntos, streaming em Q4) às 21:30.
3. Jogador explora a pé, pula, interage com o computador (`E`) → overlay VANTA pausa o ponteiro e o movimento.
4. Dentro do VANTA: terminal e 11 apps atualizam o mesmo `GameState`; fornecedores, loja, câmeras, banco e navegador refletem o estado; badges e HUD reagem.
5. Porta → rua sem carregamento; streaming ativa/desativa quadras conforme `x`; POIs abrem modais de serviço (mercado, lanchonete, EPI & Tech, Correios, oficina).
6. Sistemas rodam a cada quadro (`runSystems`), inclusive com o VANTA aberto para tempo (`processTime`), fome, resfriamento, câmeras e risco; Crowd, polícia e federais atualizam no mundo; a viatura não entra no apartamento e os federais não prendem dentro dele.
7. `C` (ou botão no app) tira foto; a loja recebe pedidos; o despacho nos Correios aplica risco/fatores e o pagamento líquido.
8. Pausa (`Esc`): retomar, salvar, ajustes, sair para o menu (com save). Continuar carrega o slot, migra se necessário e reconstrói o mundo na mesma posição.

## 10. Segurança e escopo

- Nenhum comando executa ação real; o terminal só manipula um sistema de arquivos fictício em memória.
- A rede NÓS, o mercado, o Mercado Bairro, o Banco Atlas, os sites rivais, os nós VPN, a "central de câmeras", o expurgo do banco e o mini-game de sobrecarga são metáforas abstratas de jogo; não representam serviços, bancos, endereços, técnicas ou ataques reais. O "expurgo" é um mini-game de timing; "desligar câmeras" é um estado de jogo; "risco federal" é um contador fictício com fatores listados dentro do próprio jogo.
- Todo o conteúdo narrativo (clientes, empresas, fornecedores, contratos, valores, agentes, estágios) é inventado.

## 11. Testes

`tests/smoke.cjs` roda em Node com `NullEngine` + `tests/dom-shim.cjs` (sem navegador) e cobre M1/M2 + M3: mundo/chunks/streaming/POIs/câmeras, Crowd, Feds, minimapa, HUD, fome/sofá/equipamento/fotos, fornecedores/eventos/mercado NPC, anúncios/pedidos/despacho, câmeras/registros/risco federal/banco/`federalRaid`, direção/colisão/ritmo/viatura, apps M3, terminal M3, desktop em grupos/badges, PWA/manifest/service worker/Capacitor/`prepare-www.sh` e descarte limpo da cena. Último resultado: **1025 passaram, 0 falharam**. Itens visuais, de áudio, toque, WebView e APK não são cobertos por esses testes.
