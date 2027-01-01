# PROJECT BLACKLINE — Estratégia de Desempenho

Alvo: 30–60 fps em celulares Android intermediários, com WebGL2 e 4 GB de RAM. O jogo precisa continuar jogável mesmo com qualidade "Baixo". As medições reais em aparelho ainda não foram feitas (sem dispositivo/WebView conectado); o que segue é o que está aplicado no código.

## Base contínua (M2)

- **Mundo contínuo sem carregamento**: apartamento e rua vivem na mesma cena; não há troca de cena, reconstrução de malhas nem fade ao cruzar a porta.
- **Fachadas mescladas por material**: a rua usa `BABYLON.Mesh.MergeMeshes` para agrupar prédios, vitrines e pinturas de pista; materiais são compartilhados (`WorldMaterials`).
- **Geometria de rua enxuta**: letreiros neon são planos simples com `backFaceCulling=false`; fachadas usam texturas procedurais em vez de muitos objetos.
- **Resolução adaptativa**: presets de qualidade ajustam `engine.setHardwareScalingLevel` (Baixo 1.35, Médio 1.0, Alto 0.82).
- **Sombras opcionais**: `ShadowGenerator` 512 px (1024 no Alto) só nos presets Médio/Alto quando suportado; desligado no Baixo.
- **Chuva em pool fixo**: `ParticleSystem` com limite de partículas (900 no Médio, 1600 no Alto, 0 no Baixo), sem alocação por quadro; o emissor segue o jogador.
- **Poucas luzes dinâmicas**: PointLights limitadas no apto e nas vitrines; a rua usa materiais emissivos em vez de muitas PointLights. `maxSimultaneousLights` fixado nos materiais.
- **Neblina controlada por horário**: `scene.fogDensity` varia de 0,006 (dia) a 0,016 (noite), escondendo a distância e reduzindo a necessidade de geometria distante.
- **Materiais StandardMaterial** e texturas procedurais (`DynamicTexture`); os materiais ficam como campos compartilhados de `WorldMaterials` (`std`/`dyn`).
- **Sem pós-processamento**: sem glow/bloom/SSAO para preservar GPUs fracas.
- **Colisão por AABB/círculos própria**: `_blocked` percorre listas pequenas por quadro; viatura e jogador usam a mesma checagem simples.
- **Render só quando necessário**: com o jogo pausado/menu não há `scene.render()`; com o VANTA aberto o 3D não é renderizado (só tempo e sistemas rodam); `document.hidden` pausa.
- **Mini-games com um único timer**: cada app usa um `setInterval` de 30 ms (selagem, sobrecarga) ou 650 ms (relógio), limpo ao fechar/destruir o app.
- **Áudio sintetizado**: zero arquivos grandes; nós de áudio são criados e descartados por disparo.
- **Estado único e leve**: IndexedDB grava um JSON pequeno (KB), com históricos limitados.

## M3: chunks, crowd, HUD e minimapa

- **Streaming por chunks (6 quadras):** a avenida tem 6 chunks de 50 m (`street.js`), cada um com nó raiz próprio. `updateStreaming({x,z})` ativa a quadra quando `|x − centro| ≤ 62 m` e mantém a Quadra 4 (apartamento) sempre ativa (`ALWAYS_ON_CHUNKS = [4]`). Quadra desativada chama `node.setEnabled(false)` e desliga também as luzes daquele chunk (`applyChunkPower`).
- **Malhas mescladas e congeladas por chunk:** dentro de cada quadra, fachadas, vitrines, placas e pinturas são fundidas por material com `MergeMeshes`, marcadas `isPickable = false` e `freezeWorldMatrix()`. O apartamento também congela a matriz mundial dos filhos do nó raiz.
- **Materiais M3 compartilhados:** NPCs, federais e giroflex usam materiais únicos em `WorldMaterials` (`npcPaintA/B`, `npcSkin`, `npcCloth`, `fedSuit`, `fedBeacon`, `policeStripe`); o beacon federal é emissivo e pulsa mudando só a cor, sem luz extra.
- **Crowd em pool fixo:** exatamente **8 carros e 8 pedestres** (sem crescimento dinâmico), primitivas simples, `isPickable = false`, sem física nem colisão com o jogador, wrap em x ±148 e `dt` limitado a 0,1 s. Pedestres animam só duas pernas por rotação de nó.
- **Federais sob demanda:** SUV + 4 agentes com primitivas simples e `isPickable = false`; em `idle` (estágio ≤ 1) o nó inteiro fica desabilitado (`_setVisible(false)`). Perseguição usa movimento linear por eixo, sem pathfinding.
- **Viatura e sedan:** giroflex de 3 fases só troca emissivos; direção e patrulha são cálculo vetorial simples por quadro.
- **Minimapa leve em Canvas 2D:** um canvas 180×110 redesenhado por quadro com `fillRect`/`arc`, recorte de itens fora da janela visível, câmera suavizada por exponencial (`1 − exp(−6·dt)`) e nenhum elemento DOM por objeto do mundo.
- **HUD com atualização por diferença:** chips de fome, risco federal, quadra, calor, relógio, saldo e modo só escrevem no DOM quando o valor muda (`_last.*`).
- **Tempo de jogo unificado:** `state.processTime(minutos)` roda uma vez por avanço de relógio e resolve fornecedores, entrega, eventos, pedidos e risco passivo, sem timers paralelos por sistema.
- **Telemetria pronta:** `window.Blackline.stats()` expõe `fps` (`engine.getFps()`), contagem de malhas/materiais, fome, calor e estágio federal para diagnóstico pelo console remoto.
- **PWA offline:** `sw.js` faz cache-first de 43 entradas do shell (sem CDN), incluindo `src/data/m5.js` no M5. O service worker só registra em `http(s)`.

## M4/M5: otimização em tempo de execução e custo do M5

- **Prioridade e limite de luzes (`core/perf.js`):** `optimizeWorld` ordena luzes por proximidade a cada 0,3 s, reordena `lightSources` das malhas só quando muda e limita `maxSimultaneousLights` a 5; luzes internas iluminam apenas o apartamento/interiores e luzes de rua não atravessam paredes.
- **Fusão de malhas estáticas por chunk:** `mergeStatic` agrupa malhas do mesmo material/atributos com `MergeMeshes`, marca `isPickable = false` e congela a matriz mundial; aplicado a chunks e anel norte.
- **Resolução dinâmica:** se o FPS cai abaixo de 38, o hardware scaling sobe em passos de 0,15 até +0,5; acima de 55, recupera 0,1; o `baseScale` continua vindo do preset de qualidade.
- **Sombras e imagem:** mapa de sombra do apartamento atualizado a 30 Hz; tone mapping ACES, exposição, contraste e vinheta configurados uma vez; asfalto molhado com brilho especular barato.
- **Minimapa a 15 Hz:** `main.js` acumula `minimapClock` e só atualiza/desenha o canvas a cada 1/15 s (antes era por quadro), reduzindo custo de Canvas 2D sem afetar a direção.
- **M5 sem geometria nova:** sites próprios, defesa, ocorrências, missões, alertas e Correios interativos vivem em `GameState`, HTML/CSS e DOM sob demanda; nenhum modelo, textura ou partícula extra entra na cena. `processTime` continua unificado e os históricos/listas M5 são limitados na normalização para o save não crescer sem controle.
- **Sons M5 reaproveitados:** alertas e Correios usam sons sintetizados já existentes (`confirm`, `error`, `delivery`), sem novos buffers.

## Próximos passos de otimização

1. Instanciar props repetidos (postes, lixeiras, janelas, placas) com `InstancedMesh`/thin instances.
2. LOD por distância para Crowd/Feds e para quadras vizinhas (reduzir detalhe antes de desligar o chunk).
3. Fusão adicional de malhas do sedan, viatura, SUV e federais (hoje são dezenas de boxes por veículo).
4. `scene.freezeActiveMeshes()` e revisão de `isPickable` em todos os nós para cortar custo de picking.
5. Medir `engine.getFps()` e draw calls em aparelho real; criar painel de debug opcional (ex.: tecla `F3`) e calibrar o raio de streaming (62 m) e os presets de qualidade.
6. Compressão de texturas (`basis`/`.ktx2`) e áudio (`.ogg`) quando assets externos forem adotados.
7. Pausar Crowd/Feds fora do campo de visão ou em qualidade Baixa.
8. Revisar o custo de `processTime` e dos re-renders das janelas M5 (Segurança/Diário) em sessões longas, mantendo os históricos limitados.

## Metas

| Métrica | Meta mobile |
|---|---|
| FPS (Médio, intermediário) | ≥ 30 |
| Draw calls (rua, chunks ativos) | ≤ 180 |
| Triângulos visíveis | ≤ 150 mil |
| Memória JS + GPU | ≤ 350 MB |
| Tamanho inicial carregado (fora Babylon, HTML+CSS+JS+ícones) | ≤ 350 KB (hoje ~450 KB de JS/HTML; meta de redução) |
