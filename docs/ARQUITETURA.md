# PROJECT BLACKLINE — Arquitetura Técnica (v0.5.0 / Milestone 5)

## 1. Visão geral

PROJECT BLACKLINE é um simulador de vida dupla em primeira pessoa, em pt-BR, feito para rodar no navegador (desktop e celular), instalável como PWA e empacotado como APK Android via Capacitor no GitHub Actions.

A experiência tem três camadas acopladas por um estado central:

1. **Mundo físico contínuo** — Apartamento 04 embutido no mesmo mundo 3D da Rua 9, com 6 quadras, anel norte, streaming por chunks, interiores visitáveis (Mercado e Correios), sedan, viatura policial, SUV e agentes federais, carros e pedestres NPC, rivais, chuva e dia/noite. Sem troca de cena ou tela de carregamento entre apto e rua.
2. **Mundo digital** — sistema operacional fictício VANTA (terminal, arquivos, mensagens, carteira, encomendas, fornecedores, minha loja, central de câmeras, **Segurança**, diário, ajustes e navegador com rede NÓS, sites rivais, Mercado Bairro e Banco Atlas).
3. **Simulação** — relógio, dinheiro, fome, estoque e qualidade, fornecedores→loja→Correios interativos, fotos e luvas, VPN/rastreio fictício, câmeras de rota, calor/procurado, patrulha e captura policial, registros, risco federal, eventos de bairro, **sites próprios com renda/reputação/defesa**, **ocorrências recorrentes**, **campanha de 6 missões** e `processTime`.

Tudo que existe no jogo é inventado: produtos, empresas, rede, sites, bancos, fornecedores, facções, VPN, "sobrecargas", "defesa digital", "botnets", "vazamentos" e narrativa. Não há instruções nem mecânicas do mundo real; os eventos de defesa e de ataque a sites rivais são escolhas abstratas com indicadores e consequências.

## 2. Stack e decisões do Milestone 5

| Camada | Escolha | Situação |
|---|---|---|
| Render 3D | Babylon.js 9.40 (UMD vendorizado em `vendor/babylon.js`) | Ativo |
| Linguagem | JavaScript ES Modules com JSDoc (migração para TypeScript prevista) | Ativo |
| Build | Sem build no M5 (roda direto em servidor estático) | Ativo |
| Vite + TypeScript | `package.json`, `vite.config.js`, `tsconfig.json` prontos | Preparado |
| Persistência | IndexedDB (com espelho/fallback em localStorage), estado v3 | Ativo |
| Áudio | Web Audio API, 100% sintetizado em tempo real | Ativo |
| Testes | Node + `NullEngine` do Babylon + shim DOM (`tests/`) | Ativo (1437 asserções) |
| PWA | `manifest.webmanifest`, `sw.js` (cache `blackline-m5-v0.5.0`), `icons/` | Ativo |
| Android | Workflow GitHub Actions: Capacitor 6 + `scripts/prepare-www.sh` | APK debug gerado na nuvem (`docs/APK.md`) |

**Por que sem build local no M5:** o ambiente de desenvolvimento é um celular Android sem npm, JDK ou Android SDK. Um único `babylon.js` vendorizado + módulos ES nativos mantém o projeto real, modular e offline; o build Android acontece no CI. O código continua separado em módulos e os arquivos de configuração permitem adotar Vite/TypeScript localmente sem reescrever a lógica.

## 3. Estrutura de pastas

```
project-blackline/
├── index.html                 # Shell: canvas, menu, HUD M3, minimapa, pausa, VANTA, modais, alertas M5, CSS
├── manifest.webmanifest       # Metadados PWA (paisagem, fullscreen, pt-BR, 4 ícones)
├── sw.js                      # Service worker offline (cache blackline-m5-v0.5.0)
├── icons/                     # icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png
├── capacitor.config.json      # appId com.vetka.blackline, webDir www
├── README.md                  # Execução, controles, sistemas M3/M4/M5, testes e limites
├── package.json               # Versão 0.5.0; scripts test/prepare:www/cap:add/cap:sync
├── vite.config.js             # Config preparada (não usada localmente)
├── tsconfig.json              # allowJs + checkJs para migração gradual
├── .github/workflows/
│   └── android.yml            # Testes + Capacitor + modo imersivo/paisagem + APK debug e releases m5-build-* (atual: m5-build-4)
├── scripts/
│   └── prepare-www.sh         # Copia o shell estático para www/ (rodar com sh)
├── vendor/
│   └── babylon.js             # Babylon.js 9.40 UMD (Apache-2.0)
├── src/
│   ├── main.js                # Bootstrap, loop, interações, M3/M4/M5, alertas, Correios, save
│   ├── core/
│   │   ├── config.js          # Versão 0.5.0/M5, ajustes padrão, presets, teclas
│   │   ├── state.js           # GameState v3, migração v1/v2→v3, IndexedDB, regras M2/M3/M4/M5
│   │   ├── fullscreen.js      # Tela cheia + paisagem (null-safe, observador)
│   │   ├── input.js           # Teclado, mouse/pointer lock, toque (joystick + pulo)
│   │   ├── audio.js           # Barramentos e síntese Web Audio
│   │   ├── perf.js            # Otimizações de cena (materiais, luzes, etc.)
│   │   ├── time.js            # Relógio, ciclo dia/noite, neblina
│   │   └── ui.js              # Toasts, modal, helpers DOM e formatação
│   ├── world/
│   │   ├── worldmap.js        # Limites ±176/anel norte, spawns, região (apto/lojas/rua), chão e quadras
│   │   ├── materials.js       # Texturas procedurais e materiais compartilhados
│   │   ├── apartment.js       # Apartamento 04 + interativos (TV, geladeira, sofá) + luzes
│   │   ├── street.js          # Rua 9 em 6 chunks, streaming, POIs, câmeras, chuva, porta
│   │   ├── interiors.js       # M4: salas visitáveis do Mercado e dos Correios
│   │   ├── rivals.js          # M4: Corvo, Vespa e Mula (roubo, dedurada, fuga)
│   │   ├── crowd.js           # 12 carros + 12 pedestres NPC (avenida + anel norte)
│   │   ├── vehicle.js         # Sedan com clamp na rede viária e câmera em 3ª pessoa
│   │   ├── police.js          # Viatura + apoios: patrulha, perseguição, giroflex, captura
│   │   ├── feds.js            # SUV + 4 agentes federais (idle/observe/pursuit/surround)
│   │   └── player.js          # Andar, correr, pular, colidir, interagir, dirigir, ritmo por fome
│   ├── data/
│   │   ├── m3.js              # POIs, câmeras, comida, EPI, fornecedores, eventos, risco
│   │   ├── m5.js              # M5: OWN_SITES, REP_LEVELS, SITE_UPGRADES, DEFENSE_THREATS,
│   │   │                      #     PACKAGING, CORREIOS_INCIDENTS, OCCURRENCES, MISSIONS
│   │   ├── roadnet.js         # M4: rede viária (avenida + anel norte), rotas e nomes de rua
│   │   ├── fs.js              # Sistema de arquivos fictício (/home/lok3s, seguranca/, correios/)
│   │   ├── messages.js        # Contatos, threads, posts da rede NÓS, mercado
│   │   └── network.js         # Estoque, catálogo VPN, sites rivais, pontos de entrega
│   └── ui/
│       ├── menu.js            # Menu principal, pausa, créditos, novo/continuar
│       ├── hud.js             # HUD: relógio, calor, fome, federal, quadra, prompts, objetivo, tela cheia
│       ├── hands.js           # M4: preparo manual (CraftHands) e mãos de entrega (HandsUI)
│       ├── minimap.js         # Minimapa 180×110 semi-transparente e suavizado
│       ├── touch.js           # Joystick flutuante + botões de toque
│       ├── settings.js        # Ajustes (gráficos, áudio, teclas, HUD/toque)
│       ├── computer.js        # Desktop em 3 grupos, 12 apps, dock 14 botões, badges e janelas
│       ├── terminal.js        # Terminal (lok3s@vanta): comandos M2/M3/M4 + M5 (sitios, defesa, eventos, correios, missoes)
│       └── apps.js            # Apps: Encomendas, Fornecedores, Loja, Câmeras, Segurança (monitor),
│                              #       Diário, Carteira, Mensagens, Arquivos, Navegador, Ajustes
├── tests/
│   ├── smoke.cjs              # Suíte headless M5 (1437 asserções)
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
                       │       index.html     │  (manifest, sw opcional, shell/CSS M4/M5)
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
   ui/computer ──► ui/terminal ──► data/fs, data/m5               │
        │                                                         │
        ├──► ui/apps ──► data/messages, data/network, data/m3, data/m5
        └──► core/state ◄──── (dinheiro, fome, estoque, calor, federal, M5, save)
                                                                  │
   world/worldmap ──► data/m3 (BLOCKS/POIS), data/roadnet, apartment.APT_ORIGIN
   world/street ──► worldmap, materials, data/m3 (POIs, câmeras), data/roadnet
   world/crowd, world/feds, world/police, world/vehicle, world/rivals ──► materials
   world/player ──► worldmap, vehicle, data/roadnet
   ui/minimap ──► data/m3 (BLOCKS, POIS, CAMERAS) + canvas 2D
```

Regras de dependência:

- `core/*` não importa `ui/*` nem `world/*` (exceto `ui.js` que é DOM puro).
- `world/*` depende de Babylon global, `core/config`, `world/materials`, `world/worldmap`, `data/m3` e `data/roadnet`.
- `ui/*` nunca manipula malhas; conversa com o mundo por callbacks fornecidos em `main.js` (ex.: `minimap.update` recebe um objeto com posições).
- `data/*` é dado puro, sem DOM.
- O estado da campanha vive em `GameState` (`core/state.js`) e é a única fonte de verdade persistida.
- `main.js` orquestra todos os sistemas M2/M3/M4/M5 (`runSystems`, `processTime`, `announceTimeEvents`, `syncEventAlert`, `renderEventModal`, `renderService`, `syncCameraLeds`, `updateMinimap`, `handleCaught`, `handleFederalRaid`, `handleDoor`, `openService`).

## 5. Mundo contínuo (M2 base + M3 + M4)

- `world/worldmap.js` exporta `WORLD_BOUNDS = { minX:-176, maxX:176, minZ:-80, maxZ:11 }`, `APT_SPAWN`, `STREET_SPAWN`, `regionOf(x,z)`, `groundY(x,z)`, `blockAt(x)`, `blockName(x)` e `nearestPOI(x,z,maxDist,list)`.
- **Quadras:** `data/m3.js` define `BLOCKS` de 50 m: Q1 Oficina (−150..−100), Q2 Correios (−100..−50), Q3 Mercado (−50..0), Q4 Apto 04 (0..50), Q5 Clube (50..100), Q6 Posto (100..150).
- **Rede viária (`data/roadnet.js`):** avenida Rua 9, anel norte (Rua 18 Oeste/Leste e Rua 21), 4 cruzamentos, rotas e nomes de via.
- **Apartamento 04:** `APT_ORIGIN = { x:0, y:0.04, z:-15.25 }`; interativos incluem cama, sofá (descanso M3), TV com 3 canais, luz, geladeira (comida grátis), janela e computador.
- **Porta externa:** eixo em `(2.3, 0.04, -11.6)`, abre para dentro; `DOOR_CLOSED_COLLIDER`, `isDoorTrapping`, `setDoorOpen`, `toggleDoor`, `getDoorCollider`; `main.js` fecha sozinha se o jogador estiver longe.
- **Rua 9 em 6 chunks:** `street.js` cria uma raiz `chunk_<id>` por quadra; conteúdo estático é mesclado por material (`MergeMeshes`), letreiros neon usam materiais emissivos compartilhados.
- **Streaming:** `STREAM_RADIUS = 62` e `ALWAYS_ON_CHUNKS = [4]`; `updateStreaming({x,z})`, `getActiveChunks()`, `chunkAtX(x)`, `chunkById(id)`.
- **Interiores visitáveis (`interiors.js`):** Mercado do Bairro e Correios em salas 3D próprias; a fachada na Rua 9 chama `enterInterior` e a saída devolve para a rua.
- **POIs (5):** Oficina Rua 9, Correios, Mercado do Bairro, Lanchonete 24H e EPI & Tech.
- **Câmeras de rota (6):** `cam_01`..`cam_06` com LED `ledOn`/`ledOff`; `street.setCameraOff(id, off)`.
- **Crowd (`crowd.js`):** 12 carros e 12 pedestres NPC na avenida e no anel norte.
- **Feds (`feds.js`):** SUV + 4 agentes; modos `idle` (estágio ≤ 1), `observe` (2), `pursuit` (3), `surround` (4). Nunca prendem dentro do apartamento/interiores.
- **Rivais (`rivals.js`):** Corvo, Vespa e Mula; roubo do ponto de entrega (+10 de calor), dedurada (+4) e fuga; bloqueados em ambientes internos.

## 6. Estado e persistência

`GameState` continua na **versão 3**; os campos M5 são normalizados em `_normalize()` com padrões seguros (listas recriadas, números limitados).

Campos principais:

- `player`, `time`, `flags`, `threads`, `feed`, `orders`, `notes`, `transactions`, `vehicle`, `stats`.
- `stock` (insumos, pacotes, qualidade, `bias`), `vpn.owned`, `deliveries`, `sites`, `heat`, `lastHeatAt`.
- **M3:** `hunger`, `gear { gloves, camera }`, `photos`, `suppliers`, `store` (listings/orders), `market`, `shipping.history`, `cameras.off`, `records`, `recordSeq`, `fedRisk`, `bank`, `lastProcessedMin`.
- **M4:** `tvChannel`, `world`/posição no mundo contínuo, flags de interiores/rivais.
- **M5:**
  - `ownSites`: para cada site (`loja`, `nodulo`, `radio`) — `unlocked`, `online`, `integrity`, `upgrades {}`, `incomeFrac`, `totalIncome`, `downtimeUntil`, `lastAttackAt`.
  - `m5`: `enabled`, `rep`, `nextDefenseAt`, `nextOccurrenceAt`, `alertSeq`, `alerts[]`, `defenseResolved`, `defenseHistory[]`, `disputedResolved`, `occurrences { seq, pending[], history[], resolved? }`, `occurrencesResolved`, `incidents[]`, `missions { completed[], history[], activeId }`.
  - `correios`: `shipments[]`, `draft`, `seq`, `incidentSeq`.

Persistência:

- IndexedDB `blackline` → store `saves` → registro `slot1` (um slot).
- Espelho/fallback síncrono em `localStorage` (`blackline.save.slot1`); vence o `savedAt` mais recente.
- **Migração v1 → v2:** posição local do apto em `z` desloca −15,25.
- **Migração v2 → v3:** saves M2 recebem campos M3; saves M3/M4 recebem campos M4/M5 via `_normalize()`; chaves internas de save/DB continuam `blackline`, `slot1`.
- Ajustes em `localStorage` (`blackline.settings.v1`), separados da campanha.
- Save manual: pausa, comando `save`, dormir na cama, ao fechar/esconder a página; autosave a cada 60 s.

## 7. APIs internas principais

- `GameState` (M2): `newGame()`, `load()`, `save()`, `hasSave()`, `addMoney(v,label)`, `setFlag(k,v)`, `addHeat(n)`, `coolHeat(dt,nowMs)`, `wantedLevel(h)`, `caughtByPolice(nowMs)`, `buyInsumos()`, `finishPack(q)`, `refreshOffers()`, `acceptDelivery(id)`, `deliverActive()`, `expireDelivery(minutes)`, `vpnCapacity()`, `vpnMitigation()`, `vpnPush()`, `attackSuccess(id)`, `attackFail(id)`, `isSiteOffline(id)`, `subscribe(fn)`.
- `GameState` (M3): `tickHunger`, `moveScale`, `hungerLabel`, `eatFood`, `restOnSofa`, `hasGear`, `buyGear`, `takePhoto`, `orderFromSupplier`, `pendingSupplierOrders`, `createListing`, `toggleListing`, `removeListing`, `openStoreOrders`, `spawnBuyerOrder`, `previewShipping`, `shipOrder`, `activeEvent`, `eventMods`, `npcMarket`, `isCameraOff`, `camerasOffCount`, `camerasOnCount`, `disableCamera`, `activeRecords`, `addFedRisk`, `fedStage`, `fedStageLabel`, `riskFactors`, `startBankBreach`, `finishBankBreach`, `federalRaid`, `processTime`.
- `GameState` (M5):
  - Ativação e reputação: `enableM5()`, `reputation()`, `addRep(n)`, `progressionLevel()`, `repProgress()`, `unlockOwnSite(id, opts)`, `syncOwnSiteUnlocks()`.
  - Sites: `ownSite(id)`, `ownSiteList(now)`, `siteIntegrity(id)`, `siteOnline(id, now)`, `_damageOwnSite(id, amount, now)`, `buySiteUpgrade(siteId, upgradeId)`, `restoreOwnSite(siteId, nowMin)`.
  - Defesa: `activeDefenseAlerts(now)`, `spawnDefenseAlert(opts)`, `triggerDefenseAlert(opts)`, `resolveDefenseAlert(alertId, optionId, nowMin)`, `_expireDefenseAlert(alert, now)`.
  - Ocorrências: `_eligibleOccurrences()`, `activeOccurrences(now)`, `spawnOccurrence(opts)`, `triggerOccurrence(defId, opts)`, `resolveOccurrence(occId, choiceIdOrIdx, nowMin)`, `_expireOccurrence(occ, now)`.
  - Correios: `checkCorreiosOrder(orderId, nowMin)`, `setCorreiosPackaging(packId)`, `packCorreiosOrder(orderId, opts)`, `confirmCorreiosShipment(opts)`, `pendingCorreiosIncidents()`, `resolveCorreiosIncident(shipmentId, choiceId, nowMin)`, `_advanceCorreios(now, res)`, `_rollCorreiosIncident(shipment, now, res)`.
  - Campanha: `activeMission()`, `missionProgress(mission)`, `checkMissions()`, `_missionStepDone(check)`.
  - Efeitos: `_applyM5Effects(effects, label)`, `_applySiteIntegrity(spec, now)`.
- `AudioEngine`: `init()`, `setVolumes()`, `uiClick()`, `footstep()`, `engineStart/Stop/Update()`, `jump()`, `land()`, `packOk/packBad/packDone()`, `delivery()`, `cash()`, `orderNew/orderFail()`, `attackPulse/attackHit/attackMiss/attackWin/attackFail()`, `alertHeat()`, `heatDown()`, `browserTab()`, `pageLoad()`, `windowOpen/windowMax/windowResize()`, `policeRadio()`, `caught()`, `dropMarker()`, `doorCreak()`, `sirenStart/sirenStop()`.
- `Input`: `moveVector()`, `running()`, `consumeJump()`, `consumeMouse()`, `consumeTouchLook()`, `wasCode()`, `wasPressed()`, `enable(bool)`, `setBindings(keys)`.
- `Player`: `setWorld`, `teleport`, `update`, `enterCar()`, `exitCar(colliders)`, `_blocked()`, `region()`, `groundAt()`.
- `Street`: `setDoorOpen`, `toggleDoor`, `isDoorTrapping`, `getDoorCollider`, `setDropPoint`, `getDropPoint`, `setRain`, `getRain`, `setEnabled`, `update`, `updateStreaming`, `getActiveChunks`, `chunkAtX`, `chunkById`, `setCameraOff`.
- `Crowd`: `setEnabled(bool)`, `update(dt, info)`; arrays `cars` e `peds`.
- `Feds`: `setEnabled(bool)`, `update(dt, info)`; `mode`, `stage`, `suv`, `agents`, `cooldown`; callback `onCatch`.
- `Minimap`: `resize(w,h)`, `setVisible(on)`, `update(dt, info)`, `draw()`; helper `worldToMap`.
- `Computer`: `open()`, `close(reason)`, `openApp(id, opts)`, `closeWindow(id)`, `focusWindow(id)`, `_refreshBadges()`; desktop em `GROUPS` (`operacao`, `rede`, `sistema`).
- `main.js`: máquina de estados `menu → boot → playing → paused → gameover`; `window.Blackline` expõe estado, jogador, carro, mundo, feds, minimapa, interiores, rivais, mãos, helpers M5 (`enableM5`, `spawnDefenseAlert`, `resolveDefenseAlert`, `spawnOccurrence`, `resolveOccurrence`, `confirmCorreiosShipment`, `resolveCorreiosIncident`, `ownSiteList`, `activeMission`, `missionProgress`, `openEventModal`, `closeEventModal`, `syncEventAlert`), tela cheia, `takePhoto`, `restOnSofa` e `stats()`.

## 8. Regras M5 resumidas

- **Ativação:** `enableM5()` é idempotente; liga `m5.enabled`, agenda primeiro alerta em +25 min e primeira ocorrência em +30 min, libera `loja` e chama `checkMissions()`. `buildGame()` ativa ao iniciar/continuar campanha. Sem ativação, `processTime` não cria defesa/ocorrências nem paga renda.
- **Sites próprios:** `loja` (R$ 20/h, rep 0), `nodulo` (R$ 14/h, rep 4), `radio` (R$ 26/h, rep 10). Renda por hora de jogo (`incomePerHour × delta / 60` com fração acumulada) apenas se `siteOnline` e integridade > 50%. Cura 0,04/min (0,18/min com `backup`). Dano zera integridade → offline e `downtimeUntil = now + 60`; ao fim da queda só religa se integridade > 0. `restoreOwnSite` custa R$ 40 (grátis se saldo < 40) e garante 75% (100% com `backup`).
- **Reputação:** 0–100; níveis 0 INICIANTE, 6 AUTÔNOMO, 14 OPERADOR, 26 REFERÊNCIA, 40 LENDA DA RUA 9. `addRep` também chama `syncOwnSiteUnlocks()`.
- **Melhorias:** `escudo` R$ 180 (contra-medida de botnet), `backup` R$ 150 (+10 de integridade e cura/recuperação melhores; contra-medida de vazamento/desfiguração), `sensores` R$ 140 (contra-medida de intrusão/disputa). Uma por tipo por site.
- **Defesa:** 5 ameaças com 3 opções (`best`/`ok`/`bad`), dano e queda base; `best` causa 45% do dano (15% com contra-medida, queda 0), `ok` 70% do dano e 60% da queda, `bad` dano e queda cheios e −1 de reputação. Opções com `cost` debitam antes (saldo insuficiente = recusado sem efeito). `triggerDefenseAlert` força alerta mesmo desligado; `spawnDefenseAlert` respeita M5 ligado, site desbloqueado e limite de 3 ativos. Expirar aplica dano/queda cheios e −1 de reputação.
- **Ocorrências:** 10 eventos com `windowMin` 30–45, pesos e requisitos de flag; até 2 pendentes no tempo (limite manual 3), escolhas por id ou índice; expirar aplica `expire.effects` sem contar como resolvida. `oc_retaliacao` só entra após `m5ContraRival` (resposta de sobrecarga em `oc_rival`).
- **Correios:** `checkCorreiosOrder` valida pedido aberto, prazo e pacotes e cria rascunho `checked`; `setCorreiosPackaging` valida capacidade (`envelope` 2, `caixa` 4, `reforcada` 6); `packCorreiosOrder` sela e marca `usedGloves`; `confirmCorreiosShipment` recalcula `previewShipping` com `opts` (câmeras, procurado, saída), cobra taxa base + embalagem, credita líquido, soma calor/federal, cria `cr_<seq>` em `preparado` com `nextStageAt = now + 5` e marca `shippedOnce`, `correiosInteractiveDone` e `m5Dispatched`. Rastreio: `preparado` +5 → `triagem` +15 → `em rota` +25 → `entregue` (+1 de reputação). Incidentes: forçados (`forceIncident`) ou chance `clamp((risco + 22 − proteção)/100, 0.03, 0.6)`; opções alteram dinheiro, reputação, integridade e status (`resolvido` volta para `em rota` em +10 min; `perdido` encerra).
- **Missões:** 6 capítulos encadeados com passos verificados por `_missionStepDone`; recompensas (dinheiro, rep, `unlockSite`) pagas uma vez; `m5DisputeResolved` aceita flag ou contador `disputedResolved > 0`.

## 9. Fluxo de uma sessão

1. `index.html` carrega → tela de boot/splash VANTA → menu principal (com checagem de rotação paisagem).
2. **NOVA CAMPANHA** cria estado v3 e monta o mundo contínuo (apto + 6 quadras + anel norte) às 21:30; `buildGame()` ativa o M5.
3. Jogador explora a pé ou de carro, interage com o computador (`E`) → overlay VANTA pausa o ponteiro e o movimento.
4. Dentro do VANTA: terminal e apps atualizam o mesmo `GameState` (incluindo Segurança, Diário, Carteira, Mensagens, Loja, Encomendas, Arquivos e Navegador).
5. Porta → rua sem carregamento; POIs abrem modais de serviço; Mercado e Correios têm interiores visitáveis; o balcão dos Correios executa o fluxo interativo M5 de 4 passos.
6. Sistemas rodam a cada quadro (`runSystems`), inclusive com o VANTA aberto para tempo (`processTime`), fome, resfriamento, câmeras, risco, renda dos sites, defesa, ocorrências e rastreio; alertas novos aparecem no botão `▲ ALERTAS` e podem abrir o modal de alertas.
7. Eventos, defesa e incidentes podem ser respondidos pelo modal, pelo app correspondente (Diário/Segurança/Carteira), pelo balcão ou pelo terminal; o tempo continua correndo e alertas não respondidos expiram com consequência.
8. Pausa (`Esc`): retomar, salvar, ajustes, sair para o menu. Continuar carrega o slot, normaliza/migra campos M5 e reconstrói o mundo na mesma posição.

## 10. Segurança e escopo

- Nenhum comando executa ação real; o terminal só manipula um sistema de arquivos fictício em memória.
- A rede NÓS, o mercado, o Mercado Bairro, o Banco Atlas, os sites rivais, os sites próprios, os nós VPN, a "central de câmeras", o expurgo do banco, o mini-game de sobrecarga, a "defesa digital" e os incidentes dos Correios são metáforas abstratas de jogo; não representam serviços, bancos, endereços, técnicas ou ataques reais. "Mitigar botnet", "restaurar backup", "bloquear acessos" e "responder a sobrecarga" são apenas escolhas de menu com efeitos numéricos no estado.
- Todo o conteúdo narrativo (clientes, empresas, fornecedores, contratos, valores, agentes, estágios, ameaças, ocorrências e missões) é inventado.

## 11. Testes

`tests/smoke.cjs` roda em Node com `NullEngine` + `tests/dom-shim.cjs` (sem navegador) e cobre M1/M2 + M3 + M4 + M5: mundo/chunks/streaming/POIs/câmeras, Crowd, Feds, minimapa, HUD, fome/sofá/equipamento/fotos, fornecedores/eventos/mercado NPC, anúncios/pedidos/despacho, câmeras/registros/risco federal/banco/`federalRaid`, direção/colisão/ritmo/viatura, apps M3, terminal M3, rede viária/interiores/rivais/mãos/TV/geladeira/tela cheia, ativação/normalização M5, reputação/renda/integridade/melhorias, defesa (ameaças, respostas, expiração), ocorrências (elegibilidade, escolhas, expiração), Correios interativos (conferência, embalagem, rastreio, incidentes, chance, legado), campanha de 6 missões, terminal M5, apps Segurança/Diário/Mensagens/Carteira/Arquivos/Loja/Encomendas, fiação do main/HTML/CSS/SW/workflow e descarte limpo da cena. Último resultado: **1437 passaram, 0 falharam**. Itens visuais, de áudio, toque, WebView e instalação do APK não são cobertos por esses testes.
