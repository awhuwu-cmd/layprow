# PROJECT BLACKLINE — M5 (operação, defesa e campanha)

Simulador de vida dupla em primeira pessoa, 3D, em português brasileiro.
Você vive **lok3s** no Apartamento 04, na Rua 9: usa o **VANTA** (sistema
operacional fictício dentro do jogo), compra lotes de fornecedores, prepara
pacotes, publica anúncios na sua loja, despacha nos Correios, controla o
**calor** antes que a viatura te alcance e tenta não chamar atenção da
**federal** enquanto apaga registros no Banco Atlas fictício. O bairro do M4
continua lá — **anel norte**, **Mercado** e **Correios** visitáveis, **mãos à
vista**, TV, geladeira e **rivais** na avenida — e o M5 coloca a operação de
pé: **sites próprios** que rendem sozinhos, **defesa digital fictícia**,
**eventos recorrentes**, **Correios interativos** no balcão e uma **campanha
de 6 capítulos** movida a reputação.

> Tudo é ficção: VANTA, VETKA, rede NÓS, VAZIO, CORVINA, MERIDIANO, Banco Atlas,
> fornecedores, contratos, valores, VPN, câmeras e "sobrecargas" são mecânicas
> abstratas inventadas. Nenhum sistema, banco, serviço ou alvo real é acessado
> ou ensinado. "Fugir do FBI" aqui significa só controlar fatores de risco
> dentro do jogo.

---

## Como rodar

O jogo não tem etapa de build: são arquivos estáticos (ES Modules + Babylon.js
embutido em `vendor/`). Sirva a pasta `Download` por HTTP e abra no navegador:

```sh
cd /storage/emulated/0/Download
python3 -m http.server 8765 --bind 0.0.0.0
```

- Jogo: `http://localhost:8765/project-blackline/`
- Abertura (VETKA): `http://localhost:8765/splash-screen-v3/` (o link **JOGAR** abre o jogo)

No celular, use o navegador (Chrome recomendado) no mesmo aparelho. O jogo foi
feito para **paisagem**: em pé aparece a tela "GIRE O APARELHO". Também dá para
instalar como PWA (manifest + service worker + ícones).

### PWA e APK

- **PWA:** `manifest.webmanifest`, `sw.js` (cache `blackline-m5-v0.5.0`) e `icons/`
  estão prontos e são servidos junto com o jogo.
- **Pasta `www/` do Capacitor:**
  ```sh
  sh scripts/prepare-www.sh     # ou: npm run prepare:www
  ```
  O bit de execução não persiste neste armazenamento; use `sh`/npm em vez de `./`.
- **APK:** o APK de depuração M5 foi gerado na nuvem pelo GitHub Actions do
  repositório [`awhuwu-cmd/layprow`](https://github.com/awhuwu-cmd/layprow) e
  publicado em
  [Releases — `m5-build-4`](https://github.com/awhuwu-cmd/layprow/releases/tag/m5-build-4)
  (~6,2 MB, `project-blackline-m5-debug.apk`; o build passou pelos **1437 testes
  headless**, compilou e publicou o APK). Uma cópia está em
  `Download/project-blackline-m5-debug.apk`. As builds M4/M3 anteriores continuam
  em `m4-build-3` e `m3-build-2`. O workflow está em `.github/workflows/android.yml`;
  ele não ocupa espaço no celular e mantém o **modo imersivo** (tela cheia, barras
  escondidas, recorte de câmera) na `MainActivity`, além de `sensorLandscape`.
  Ainda **não foi instalado/testado em aparelho real** nesta etapa. Passo a passo,
  bloqueios e checklist em [`docs/APK.md`](docs/APK.md).

> O agente não consegue ver a tela, ouvir o áudio nem tocar no aparelho neste
> ambiente. O M5 foi validado por testes automáticos (ver "Testes"), não por
> inspeção visual/áudio/toque em dispositivo real. Se alguma tela ou som falhar,
> abra o console remoto (`chrome://inspect`) e envie a mensagem; `window.Blackline`
> expõe estado, jogador, carro, mundo, interiores, rivais, mãos, feds, minimapa,
> helpers de tela cheia/rota, ações M5 (`enableM5`, `spawnDefenseAlert`,
> `spawnOccurrence`, `openEventModal`, `resolveOccurrence`, `confirmCorreiosShipment`…)
> e `stats()`.

---

## O que mudou no M3

- **Mapa maior:** avenida com **6 quadras** (x de −150 a 150 m) e streaming por
  chunks (raio 62 m; a Quadra 4 do apartamento fica sempre ativa). A pista vai
  até x ±146 m e a viatura patrulha todo esse trecho.
- **Rua viva:** 5 pontos de serviço interativos (**Oficina Rua 9**, **Correios**,
  **Mercado do Bairro**, **Lanchonete 24H**, **EPI & Tech**), 6 câmeras de rota
  com LED, **8 carros e 8 pedestres** NPC circulando.
- **Fome leve e mercado:** saciedade cai devagar (mais rápido andando/correndo),
  comida no Mercado do Bairro ou na Lanchonete 24H (+15%), e fome forte reduz o
  ritmo a pé. O **sofá** agora é funcional: descansa 1 h de jogo, reduz um pouco
  o calor e avança o relógio.
- **Fornecedores → loja → Correios:** app **Fornecedores** (3 catálogos com
  prazo, qualidade, risco e desconto em evento), app **Minha Loja** (fotos do
  catálogo, até 6 anúncios, preço/pacotes, pausar/ativar/remover, pedidos de
  compradores, prévia de despacho e histórico) e despacho também pelo serviço
  dos Correios na rua. A vitrine fictícia **Mercado Bairro** no navegador lista
  outros vendedores e os seus anúncios ativos.
- **Câmera de fotos e luvas:** EPI & Tech vende luvas descartáveis (R$ 90) e
  câmera compacta (R$ 180). Com a câmera, `C` no teclado (ou **TIRAR FOTO** no
  app) fotografa pacotes para o catálogo; luvas melhoram a qualidade e reduzem
  rastro.
- **Central de Câmeras:** com pelo menos 1 nó VPN, desliga temporariamente cada
  uma das 6 câmeras de rota por 120 min de jogo (cada desligamento soma +1 de
  risco federal). Câmeras desligadas reduzem o risco no despacho.
- **Registros, Banco Atlas e risco federal:** ser abordado pela polícia grava
  nome/rosto num banco fictício. O site **Banco Atlas** (no navegador) mostra
  risco, estágio federal, registros e 7 fatores; o **expurgo** é um mini-game
  abstrato de 14 s para apagar os registros. Sucesso apaga os registros, reduz
  calor (−40) e risco federal (−30); falhar soma +14 federal e +8 de calor;
  cancelar não gasta a tentativa. Há espera de 10 min de jogo entre tentativas.
- **Federal em cena:** SUV e 4 agentes com skins distintas; estágio 2 observa,
  estágio 3 persegue na rua, estágio 4 cerca a porta do Apartamento 04. Eles
  nunca prendem dentro do apto; se interceptarem na rua, há multa/acordo,
  apreensão de pacotes e o risco volta para 22%.
- **Carros, viatura e giroflex:** sedan mais fácil de dirigir (esterço maior,
  aceleração ajustada), colisão de parede que não atravessa, colisores do
  próprio carro ignorados; viatura com patrulha estendida, antecipação de alvo
  (lead de 0,35 s), desistência quando você entra no apto, raios de captura
  distintos a pé/no carro e giroflex de 3 fases.
- **Minimapa e HUD:** minimapa semi-transparente com câmera suavizada
  (exponencial), desenhando carros, pedestres, polícia, federais, câmeras,
  entrega e eventos; chips de fome, risco federal e quadra no HUD.
- **VANTA reorganizado:** desktop com 3 grupos (**OPERAÇÃO**, **REDE**,
  **SISTEMA**) e 12 ícones com glifo, nome e descrição; novos apps
  Fornecedores, Minha Loja e Central de Câmeras, badges de pedidos/loja/câmeras;
  terminal com `fornecedores`, `loja`, `cameras`, `banco`, `net loja`,
  `net atlas` e `status` ampliado.
- **Interface:** botões grandes de padrão moderno, modais de serviço, novo CSS
  do VANTA, banner de versão `v0.3.0` e `VANTA OS 1.0.0`.
- **Eventos dinâmicos:** 6 eventos do bairro (Festa na Rua 9, Estoque curto,
  Operação nos Correios, Feira de fornecedores, Blitz na avenida, Calmaria) que
  alteram demanda, preço, risco de despacho, desconto de fornecedores ou calor.
- **Estado v3:** saves v1/v2 são migrados automaticamente; chaves internas de
  save/DB continuam `blackline`.

---

## O que mudou no M4

- **Tela cheia / modo imersivo:** botão `⛶` no HUD (centro do topo) e no topo do
  VANTA; o jogo tenta entrar em tela cheia + travar paisagem no gesto de
  **NOVO JOGO/CONTINUAR** quando o navegador suporta (em WebView sem Fullscreen
  API vira no-op). No APK, a `MainActivity` recebe `applyImmersive()` com
  `IMMERSIVE_STICKY`, barras transparentes e `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`.
- **VANTA redesenhado e mais legível:** fonte e alvos de toque maiores, tela
  inicial **INÍCIO** com 3 grupos (OPERAÇÃO, REDE, SISTEMA) e botões grandes com
  glifo, nome e descrição; dock com **⌂ INÍCIO + 12 apps + APPS**; janelas
  continuam arrastáveis/redimensionáveis/maximizáveis.
- **Preparo manual com as mãos:** no app Encomendas, **PREPARO MANUAL (mãos)**
  abre uma faixa com marcador em movimento e 3 marcas na faixa verde; a qualidade
  média define o lote como na selagem. A **entrega de pacote** também mostra as
  mãos entregando o pacote (animação sobre o HUD, sem travar o jogo).
- **Bairro maior e com curvas de verdade:** avenida Rua 9 ampliada para x ±176 e
  **anel norte** (Rua 18 Oeste/Leste e Rua 21) com 4 cruzamentos e pistas
  dirigíveis; o carro agora tem **câmera em terceira pessoa** (atrás do sedan,
  com olhar livre) e já está disponível desde o início.
- **Mercado e Correios visitáveis:** as fachadas na Rua 9 agora **entram** no
  interior 3D (salas próprias com balcão, luzes, prateleiras/esteira e caixas).
  Lá dentro, `E` no balcão abre o serviço (mercado/despacho) e `E` na porta ao
  sul volta para a Rua 9. Polícia e federais não entram nos interiores.
- **Apartamento mais vivo:** **geladeira** funcional (comida grátis, repõe a
  saciedade sem gastar dinheiro) e **TV com 3 canais** (ligar/desligar e trocar
  de canal com `E`).
- **Rivais do bairro:** **Corvo**, **Vespa** e **Mula** circulam pela avenida e
  pelo anel norte; podem mexer no ponto de entrega (roubo: +10 de calor),
  dedurar quem carrega pacotes por perto (+4 de calor) e fogem de jogador
  procurado. Aparecem no minimapa; dentro de casa/lojas não agem.
- **NPCs e polícia mais espertos:** 12 carros e 12 pedestres (avenida + anel
  norte), carros freiam por obstáculos e pelo jogador, pedestres se assustam com
  velocidade/sirene; a viatura ganhou 3 unidades de apoio, perseguição por rota
  com curvas, interceptação em nível alto e patrulha pela avenida e pelo anel.
- **HUD/minimapa:** chip de via atual (Rua 9, Rua 18, Rua 21), nomes de blocos e
  interiores, minimapa desenha as novas ruas, todas as viaturas, rivais e
  jogador; botão de tela cheia.
- **Versão:** `v0.4.0` / M4, service worker `blackline-m4-v0.4.0`, novos módulos
  `roadnet.js`, `interiors.js`, `rivals.js`, `hands.js` e `fullscreen.js`;
  chaves de save/banco continuam `blackline` e a base M2/M3 foi preservada.

## O que mudou no M5

- **Central de Segurança e sites próprios:** o app `monitor` virou **Segurança**.
  Ao ativar a Central (automático ao iniciar a campanha; também em Segurança ou
  `defesa ativar`), a **Lok3s Supply** entra no ar. **Nó 04** e **Rádio Rua 9**
  desbloqueiam com reputação 4 e 10 (ou por recompensa de missão).
  - Renda passiva: Lok3s Supply R$ 20/h, Nó 04 R$ 14/h, Rádio Rua 9 R$ 26/h,
    paga em minutos de jogo enquanto o site está online e com integridade > 50%.
  - Integridade recupera 0,04/min (0,18/min com Backup). Site zerado fica
    offline por até 60 min; **Recuperar site** custa R$ 40 (grátis se não houver
    saldo) e devolve 75% (100% com Backup).
  - Melhorias por site: **Escudo de tráfego** R$ 180, **Backup automático**
    R$ 150 (também soma +10 de integridade) e **Sensores de acesso** R$ 140.
- **Reputação (0–100):** níveis INICIANTE (0), AUTÔNOMO (6), OPERADOR (14),
  REFERÊNCIA (26) e LENDA DA RUA 9 (40). Vem de entregas, defesas, eventos e
  missões, e destrava sites.
- **Defesa digital fictícia:** alertas abstratos surgem com o tempo (o primeiro
  em +25 min, depois a cada 42–69 min; até 3 ativos, janela de 40–50 min).
  São 5 ameaças inventadas (botnet, intrusão, vazamento, disputa digital e
  página alterada) com 3 respostas cada (melhor, intermediária e ruim), custo
  opcional e uma melhoria que funciona como contra-medida. Responder rende
  reputação; ignorar ou deixar expirar causa dano, queda, perda de reputação
  e, se a integridade zerar, site offline.
- **Eventos recorrentes:** 10 ocorrências do bairro (blitz, fiscalização,
  cliente, Corvina, retaliação da Corvina, fornecedor, Íris, Nara, disputa
  digital e queda de energia) que aparecem conforme as flags da campanha
  (primeira em +30 min, depois a cada 34–56 min; até 2 pendentes). Cada uma
  tem escolhas com efeitos em dinheiro, calor, risco federal, reputação,
  integridade ou flags, e uma consequência se expirar.
- **Correios interativos:** no balcão da Quadra 2 o despacho virou um fluxo de
  4 passos — conferir o pedido, escolher a embalagem (**Envelope discreto**
  grátis/até 2 pacotes/proteção 35, **Caixa padrão** R$ 6/até 4/70, **Caixa
  reforçada** R$ 14/até 6/95), preparar e selar (com ou sem luvas) e confirmar
  o despacho com prévia real de risco. O envio entra no rastreio
  `preparado → triagem (+5 min) → em rota (+15 min) → entregue (+25 min)`,
  pode sofrer incidentes fictícios (extravio, avaria, atraso) e ser resolvido
  no balcão, na Carteira, no alerta do HUD ou pelo terminal. A venda legada
  (`shipOrder`, botão CONFERIR ENVIO da Minha Loja) continua funcionando.
- **Campanha M5:** 6 capítulos encadeados (`m1_giro` a `m6_estavel`), cada um
  com contexto, motivo, objetivo, passos verificáveis, recompensa em dinheiro/
  reputação/site e consequência — visíveis no app Diário e em `missoes`.
- **Central de alertas:** botão `▲ ALERTAS` no HUD com contador de pendências
  (eventos, defesa e Correios) e modal com fila, respostas e resultado; o alerta
  abre sozinho quando surge algo novo.
- **Apps e terminal:** Segurança (sites, melhorias, alertas, histórico e
  recuperação), Diário (missão ativa, eventos e resumo de defesa), Carteira e
  Mensagens (incidentes dos Correios e renda dos sites), Mensagens ganham a
  thread sintética **Central do Bairro**, Arquivos ganham `seguranca/` e
  `correios/`, Loja e Encomendas mostram o rastreio. Terminal ganhou `sitios`,
  `defesa`, `eventos`, `evento`, `correios`, `missoes`/`missao` e aliases.
- **Versão:** `v0.5.0` / M5, service worker `blackline-m5-v0.5.0`, novo módulo
  `src/data/m5.js`; o save continua `version: 3` (campos `ownSites`, `m5` e
  `correios` normalizados em `_normalize`) e a base M2/M3/M4 foi preservada.

### Base M2/M3/M4 preservada

Mundo contínuo sem carregamento, porta funcional, pulo e joystick flutuante,
encomendas com selagem, rede NÓS com feed/mercado VPN/sites rivais VAZIO,
CORVINA e MERIDIANO, mini-game de sobrecarga, calor/procurado, ciclo dia/noite,
chuva, áudio sintetizado, pausa, ajustes e save continuam funcionando — junto
com os sistemas M3 (fome, fornecedores, loja, câmeras, Banco Atlas e federais)
e M4 (bairro aberto, interiores visitáveis, mãos, rivais, TV, geladeira e tela
cheia).

---

## Controles

### Teclado e mouse
| Ação | Padrão | Observação |
|---|---|---|
| Andar | `W A S D` | setas podem ser remapeadas |
| Olhar | mouse | clique na tela para capturar o mouse (pointer lock) |
| Correr | `Shift` | a pé |
| Pular | `Espaço` | também no botão de toque |
| Interagir / entrar e sair do carro | `E` | o prompt aparece perto do alvo |
| Foto do catálogo | `C` | a pé, com câmera comprada e ao menos 1 pacote selado |
| Pausa | `Esc` | também pausa ao soltar o mouse; fecha serviço aberto |
| Acelerar / Ré | `W` / `S` | no sedan |
| Esterçar | `A` / `D` | no sedan |
| Freio de mão | `Shift` | no sedan |
| Faróis | `F` | no sedan |
| Seta esquerda / direita | `Q` / `R` | no sedan |
| Buzina | `H` | no sedan |

Teclas remapeáveis em **Configurações → Controles** (clique na tecla, aperte a
nova; `Esc` cancela; conflito troca as teclas). No carro, `Espaço` não pula e
`Q`/`R` ficam fixas para as setas.

### Toque (celular)
- **Joystick flutuante**: toque na metade esquerda; o joystick nasce no ponto do
  dedo e move o jogador (ou acelera/reverte no carro).
- **Arrastar na tela** (lado direito): olhar.
- **CORRER / FREIO**: alterna correr a pé ou freio de mão no carro.
- **PULAR**: pula a pé (some no modo carro).
- **E / SAIR**: interage, entra e sai do carro, entrega encomenda, abre serviços e o computador.
- **II**: pausa.
- Não há botão de toque dedicado para foto: use **Minha Loja → TIRAR FOTO**.
- Em **Configurações → HUD**: `Automático`, `Sempre` ou `Desligado`.

### Computador (VANTA)
- Abre com `E` perto do computador. `Esc` (ou **DESLIGAR**) fecha; se houver
  janela maximizada, o primeiro `Esc` restaura a janela. O botão `⛶` no topo
  alterna tela cheia.
- Tela inicial **INÍCIO** com 3 grupos clicáveis: **OPERAÇÃO** (Encomendas,
  Fornecedores, Minha Loja, Central de Câmeras), **REDE** (Navegador, Mensagens)
  e **SISTEMA** (Terminal, Arquivos, Carteira, Diário, Monitor, Ajustes). O dock
  tem **⌂ INÍCIO**, os 12 apps e **APPS** (visão em grupos do desktop).
- Janelas: arraste pela barra de título; redimensione pelo canto inferior
  direito; maximize/restaure pelo botão, duplo toque/clique no título ou `Esc`.
- Terminal (VANTA OS 1.0.0): `help`, `ls`, `cd`, `pwd`, `cat`, `tree`, `open`,
  `fornecedores`, `loja`, `cameras`, `banco`, `wallet`, `net`, `status`, `note`,
  `missoes`, `sitios`, `defesa`, `eventos`, `evento`, `correios`, `theme`,
  `save`, `history`, `echo`, `vanta`, `man`, `exit`… (`TAB` completa, `↑/↓`
  navega histórico).
- `net`: `feed`, `mercado`, `loja`/`bairro`, `atlas`/`banco`, `vazio`,
  `corvina`, `meridiano`.
- Apps (12 + Terminal): Arquivos, Mensagens, Carteira, **Encomendas**,
  **Fornecedores**, **Minha Loja**, **Central de Câmeras**, **Segurança**
  (`monitor`: sites próprios, defesa, melhorias), Diário (missão M5, eventos e
  notas), Ajustes e Navegador (rede NÓS com feed, mercado, **Mercado Bairro** e
  **Banco Atlas**).

---

## Cadeia de objetivos (M2 + M3 + M4 + M5)

O HUD mostra o objetivo atual; o Diário repete a lista. Os passos M2 continuam
válidos (ligar o PC, ler/responder Íris, pagar aluguel, abrir a rede NÓS, sair,
dirigir, preparar lote, fazer entrega, comprar VPN e testar sobrecarga). Em M3
o fluxo de negócio ganha:

1. **Comprar equipamento** na EPI & Tech (Quadra 4): luvas e câmera compacta.
2. **Pedir lote a um fornecedor** no app Fornecedores (chega com o relógio do jogo).
3. **Selar pacotes** no app Encomendas (ou usar insumos de lotes de fornecedor).
4. **Fotografar** com `C` ou pelo botão TIRAR FOTO da Minha Loja.
5. **Publicar um anúncio** com título, preço (R$ 8–600), 1–4 pacotes por pedido
   e uma foto disponível.
6. **Aguardar pedidos** de compradores (eventos do bairro aumentam a demanda).
7. **Conferir o despacho** nos Correios ou na Minha Loja: veja taxa, líquido,
   risco e fatores ativos (luvas, câmeras, evento, procurado, saída vigiada).
8. **Desligar câmeras de rota** na Central de Câmeras (exige VPN; duram 120 min).
9. **Despachar** e receber o pagamento líquido; cuidar do calor e do risco federal.
10. **Se for abordado**, o registro de nome/rosto entra no Banco Atlas: use o
    expurgo (com VPN) para apagá-lo e reduzir calor/risco federal.
11. **Observar os federais:** estágio 2 = monitoramento; 3 = perseguição;
    4 = cerco na porta do apto. Dormir/ficar no apto não prende, mas o cerco
    espera na porta.

No M5 a campanha própria tem 6 capítulos: preparar lote e entregar; publicar
anúncio e despachar no balcão; resolver defesa e instalar melhoria; resolver
3 eventos, manter integridade ≥ 60% e instalar Backup; desbloquear a Rádio Rua 9
e resolver uma disputa digital; fechar a operação com os 3 sites, 5 eventos e
R$ 2.500 em caixa. Os sites rendem sozinhos e os alertas do HUD continuam
correndo mesmo fora da missão.

Extras M2/M3/M4/M5: cama, sofá, **TV com 3 canais**, luz do teto, **geladeira
grátis**, janela, computador, oficina (guincho R$ 40), lanchonete, mercado,
EPI & Tech, Correios (interiores visitáveis e balcão interativo), minimapa
com anel norte, chuva, carros e pedestres NPC, eventos do bairro, rivais,
preparo manual com as mãos, sites próprios, defesa digital fictícia e eventos
recorrentes.

---

## Sistemas M3 (base preservada no M5)

### Mundo, chunks e POIs
- Limites M4: `x` de −176 a 176; `z` de −80,0 a 11,0 (avenida Rua 9 em |z| ≤ 7,
  Rua 18 em x ∈ [−97,−83] ∪ [83,97] e z ∈ [−77,−7], Rua 21 em z ∈ [−77,−63]).
  O asfalto fica em y=0 e calçadas/quadras/interiores em y=0,04. Streaming por
  chunks de 50 m: Q1 Oficina (−150..−100), Q2 Correios (−100..−50), Q3 Mercado
  (−50..0), Q4 Apto 04 (0..50, sempre ativa), Q5 Clube (50..100), Q6 Posto
  (100..150). Chunk é ativado quando `|x − centro| ≤ 62`.
- POIs interativos: Oficina Rua 9 (−122, −9,4), Correios (−70, −9,4), Mercado
  do Bairro (−36, −9,4), Lanchonete 24H (−18, 9,4), EPI & Tech (24, 9,4).
  Mercado e Correios entram para salas internas próprias (x=∓60, z=130).
- Câmeras de rota: 6 postes com LED vermelho (ligada) ou verde (desligada) nas
  quadras 1–6; `street.setCameraOff(id, bool)` troca o LED e o app Central de
  Câmeras mantém o estado até `minutos + 120`.

### Fome, comida, sofá e ritmo
- Saciedade começa em 80 (HUD `FOME 20%`). `tickHunger` perde 0,006/s real
  (×1,35 em movimento). Faixas: `SACIADO` ≥ 70, `FOME LEVE` ≥ 35, `FAMINTO` ≥ 15,
  `SEM ENERGIA` < 15. Abaixo de 18 a pé o ritmo cai para 0,9×; em 0, 0,78×.
- Comida: Café R$ 12 (+14), Lanche R$ 24 (+28), Marmita R$ 42 (+46), Cesta
  R$ 68 (+74). Na Lanchonete 24H os preços têm +15%; no Mercado do Bairro, não.
- Sofá (`E`): descansa 60 min de jogo, reduz o calor em 3 e gasta um pouco da
  saciedade (60 × 0,03), avançando o relógio e processando eventos/entregas.

### Equipamento e fotos
- Luvas descartáveis R$ 90: qualidade da foto +10 e reduzem risco no manuseio
  (com luvas, selar/fotografar/despachar não rende risco federal por luvas).
- Câmera compacta R$ 180: libera `C` e o botão TIRAR FOTO.
- `takePhoto`: qualidade 58–88 + bônus de luvas (+10), limitada a 40–100;
  rótulos ciclam `Pacote selado`, `Lote dourado`, `Edição limitada`,
  `Combo semanal`; até 8 fotos. Sem luvas, +1 de risco federal.

### Fornecedores
- **Lotes do Sul:** R$ 120, 12 insumos, +0% qualidade, risco 3, chega em 25 min.
- **Norte Prime:** R$ 190, 12 insumos, +12% qualidade, risco 7, chega em 45 min.
- **Express Lab:** R$ 260, 14 insumos, +18% qualidade, risco 12, chega em 15 min.
- Até 3 pedidos em rota; o lote chega sozinho com o relógio do jogo (inclusive
  ao reabrir a campanha). O pedido soma calor (`round(risco × 0,5)`) e risco 12
  ou mais soma +1 federal. O evento Feira de fornecedores dá 18% de desconto.
- `processTime` também faz chegar lote, expira entrega/pedido, inicia/termina
  evento, gera pedidos da loja e aplica risco federal passivo.

### Minha Loja e Mercado Bairro
- Até 6 anúncios; título 2–40 caracteres; preço R$ 8–600; 1–4 pacotes por
  pedido; cada anúncio usa uma foto livre.
- Pedidos de compradores (10 nomes fictícios) surgem com o tempo: preço unitário
  = `preço × modificador do evento × bônus da foto`, total = unitário × pacotes,
  validade 50–90 min de jogo. Até 6 pedidos abertos; pedidos parados expiram.
- **Mercado Bairro** (aba do navegador): mostra 12 anúncios de 6 vendedores NPC
  (atualizados a cada 20 min de jogo) e, abaixo, seus anúncios ativos e pedidos
  abertos. Também há `npcMarket` no estado para consulta/testes.

### Correios: prévia e despacho
- Base M2/M3 preservada pelo `shipOrder` e pelo botão CONFERIR ENVIO da loja;
  o fluxo M5 no balcão adiciona embalagem, conferência, rastreio e incidentes
  (veja `src/data/m5.js` e a seção M5 abaixo).
- Taxa fixa: R$ 8 + R$ 4 por pacote. Líquido = total do pedido − taxa.
- Risco (0–100%): sem luvas +12; câmeras de rota ativas +9 (× risco de câmera
  do evento); evento com risco de envio > 1 acrescenta `(riscoEvento − 1) × 30`;
  procurado pela polícia +8 × nível (até 3); saída vigiada +4. O total é
  multiplicado pelo risco de envio do evento.
- `RISCO ≤ 8%` é despacho seguro. Calor sobe `round(risco × 0,5)` e risco
  federal `round(risco × 0,4)`. O despacho baixa os pacotes, credita o líquido,
  registra venda/receita e entra no histórico (últimos 12).
- O mesmo despacho legado pode ser feito pelo botão CONFIRMAR ENVIO da loja;
  no balcão da rua o fluxo interativo M5 é o padrão.

### Câmeras, registros e Banco Atlas
- `disableCamera(id)`: exige VPN ≥ 1, desliga por 120 min de jogo, marca a flag
  e soma +1 de risco federal; não pode desligar a mesma câmera duas vezes.
- Cada abordagem policial grava um registro (até 8) com nível, multa, hora e
  status. `caughtByPolice` aplica multa `80 + 70 × nível`, zera pacotes, reduz o
  calor para 8 e soma `3 + 2 × nível` de risco federal.
- Risco federal (0–100): 12 → `MONITORADO`, 34 → `INVESTIGADO`, 58 →
  `MANDADO EMITIDO`, 82 → `CERCO NA PORTA`. Sem registros, calor baixo e risco
  > 0, ele cai lentamente com o tempo.
- **Expurgo (Banco Atlas):** requer VPN, ao menos 1 registro e 10 min de jogo
  desde a última tentativa. Mini-game abstrato de 14 s com faixa de 24%: 3
  passos com 1 nó VPN (2 passos com 2 ou mais nós); cada erro tira 1,5 s.
  Sucesso apaga os registros ativos, reduz calor em 40 e risco federal em 30;
  falha soma +14 federal e +8 de calor; cancelar não conta tentativa.

### Fatores de risco federal (dentro da ficção)
1. Nome ou rosto no registro do banco (cada registro ativo).
2. Manusear pacotes sem luvas.
3. Passar pelas câmeras de rota com pacotes.
4. Despachar nos Correios sem proteção (sem luvas ou com câmeras ligadas).
5. Calor alto (nível 3+, calor ≥ 48).
6. Catálogo descuidado: 3 ou mais pedidos abertos parados na loja.
7. Invadir o banco (expurgo) e falhar.

### Polícia e federais
- Viatura: patrulha em loop pela avenida (±166 m) e, com 3 unidades de apoio,
  também pelo anel norte; acelera/freia, antecipa o alvo em 0,35 s, captura a
  2,4 m (a pé) ou 3,4 m (no carro), desiste dentro do apto/lojas, aplica
  cooldown de 5 s e usa giroflex de 3 fases.
- Federais (`src/world/feds.js`): SUV + 4 agentes. Estágio 0–1 escondidos;
  estágio 2 observam em postos; estágio 3 perseguem na rua; estágio 4 cercam a
  porta do apto 04. Dentro do apartamento não prendem. Ao interceptar:
  `federalRaid` aplica multa/acordo (R$ 300 + R$ 150 × estágio, limitado ao
  saldo), apreende pacotes, encerra pedidos abertos da loja como apreendidos,
  reduz o calor ao máximo de 10 e fixa o risco federal em 22.

### Eventos dinâmicos
- Começam por volta de 21:50 (primeiro evento) e duram 60–95 min de jogo;
  depois de terminar, o próximo surge em 55–95 min. Efeitos:
  Festa na Rua 9 (demanda +55%, preço +8%), Estoque curto na cidade (+35%
  demanda, +18% preço), Operação nos Correios (risco de envio ×1,55, câmeras
  ×1,2, fed +), Feira de fornecedores (−18% nos lotes), Blitz na avenida (calor
  +, câmeras ×1,35, fed +), Calmaria no bairro (demanda −15%, preço −4%, risco
  de envio ×0,85).

### Minimapa e HUD
- Minimapa 180×110, fundo semi-transparente, câmera exponencial
  (`1 − exp(−6·dt)`), desenha avenida, quadras, pontos de serviço, câmeras
  (ligadas/desligadas), polícia, federais, carros, pedestres, entrega e evento.
  Rótulo mostra a quadra atual e uma linha extra mostra o evento ativo.
- HUD ganhou chips de fome, risco federal e quadra, além de relógio, calor com
  estrelas, saldo, modo e prompt de interação.

---

## Sistemas M4

### Rede viária e carro
- `src/data/roadnet.js` concentra tudo: `ROADS` (avenida + 3 trechos do anel),
  `INTERSECTIONS` (−90,0), (90,0), (−90,−70), (90,−70), `NORTH_LOOP`,
  `NORTH_LOOP_REV`, `AVENUE_LOOP`, `isAsphalt`, `clampToRoads`, `lineOnRoads`,
  `routeVia`, `roadNameAt` e `nearestIntersection`.
- O sedan anda com `clampToRoads` (pista da avenida em x ±174 e z ±5,95; Rua 18
  em x ∈ [−95,95,−84,05] ∪ [84,05,95,95]; Rua 21 em z ∈ [−75,95,−64,05]).
  A câmera é em terceira pessoa: 6,2 m atrás, 2,7 m de altura, orbitando com o
  olhar livre (limites ±1,35 rad horizontal e ±0,55 rad vertical).
- Polícia e trânsito usam `lineOnRoads`/`routeVia`; carros NPC freiam por
  carros/pedestres à frente e o jogador; pedestres fogem de sirene/velocidade.

### Interiores visitáveis
- **Mercado do Bairro** (spawn −60, 134,5) e **Correios** (60, 134,5): salas 3D
  em coordenadas próprias com paredes, letreiro neon, balcão, móveis, 2 luzes
  cada e colisores. A fachada `poi_market`/`poi_correios` na Rua 9 chama
  `enterInterior`, troca os limites do jogador para a sala e teletransporta;
  sair pelo balcão/porta (`int_exit_*`) devolve para a Rua 9 e restaura os
  limites do mundo. Entrar/sair toca `door`, mostra toast e atualiza a região.
- Interativos: `int_service_market` (abre o serviço do mercado),
  `int_service_correios` (despacho) e as duas saídas `int_exit_*`.

### Mãos visíveis
- `src/ui/hands.js`: `CraftHands` (lógica pura: 3 etapas, zona verde com
  `start`/`width`, pontuação 100 dentro e 15–99 fora, qualidade média) e
  `HandsUI` (overlay `#handsLayer`, z-index 68).
- No app Encomendas, **PREPARO MANUAL (mãos)** inicia `startCraft` com marcador
  animado (`setInterval` 30 ms) e botão **MARCAR**; 3 marcas concluem o lote e
  chamam o mesmo `finishPack` da selagem. Cancelar ou fechar o app limpa o timer.
- `playDelivery` mostra mãos + pacote + legenda por 1,6 s e chama `onDone`; a
  entrega no mundo usa essa animação (com fallback imediato se não houver DOM).

### Rivais do bairro
- `RIVAL_DEFS`: **Corvo** (x −34, z −8,7), **Vespa** (42, 8,7) e **Mula**
  (−18, −61,8), cada um com faixa/cor e marcador que acende quando age.
- Com ponto de entrega ativo a até 3,3 m, o rival fica 2,4 s mexendo (`deal`) e
  emite `steal` (+10 de calor, +1 toque de sirene/alerta e toast). Com pacotes a
  até 6,5 m e fora do raio de fuga, fica 1,1 s (`snitch`) e emite `snitch`
  (+4 de calor). Jogador procurado (nível ≥ 2) a até 10 m ou alguém a até 5,2 m
  faz o rival fugir (`flee`, 2,6 s, velocidade ×2,15). `indoor` (apto, lojas,
  VANTA aberto) bloqueia ações; cooldowns de 24 s (roubo) e 20 s (dedurada).

### Apartamento: TV e geladeira
- **TV:** `E` alterna desligada → canal 0 (`CANAL NÓS · 24H`) → canal 1
  (`CLIMA`) → canal 2 (`CINEMA`) → desligada. O canal fica salvo em
  `state.data.tvChannel` e `mats.setTv(on, ch)` redesenha a textura dinâmica.
- **Geladeira:** `E` abre o modal `#fridgeModal` com Café, Lanche, Marmita e
  Cesta por R$ 0 (`state.eatFood(id, { price: 0, place: 'Geladeira do
  Apartamento 04' })`), sem gastar dinheiro; `Esc`/×/fundo fecham.

### Tela cheia e HUD
- `src/core/fullscreen.js`: `fullscreenSupported`, `isFullscreen`,
  `enterFullscreen`, `exitFullscreen`, `toggleFullscreen`, `onFullscreenChange`
  (retorna função para cancelar). Tenta `requestFullscreen({ navigationUI:
  'hide' })` e `screen.orientation.lock('landscape')`; tudo null-safe.
- Botões `#btnFullscreen` (HUD) e `#vantaFull` (VANTA) mostram `⛶`/`⤡` e classe
  `.active`; `hud.setFullscreen(on)` e `computer.syncFullscreen(on)` mantêm o
  estado. O modo imersivo nativo fica no patch do workflow Android.

## Sistemas M5

- **Sites próprios (`OWN_SITES`):** `loja` (Lok3s Supply, R$ 20/h, rep 0),
  `nodulo` (Nó 04, R$ 14/h, rep 4) e `radio` (Rádio Rua 9, R$ 26/h, rep 10).
  `ownSiteList()` combina definição e estado; `siteOnline(id, now)` exige
  desbloqueado, online, integridade > 0 e fora de queda; `buySiteUpgrade`,
  `restoreOwnSite`, `_damageOwnSite` e `progressionLevel`/`repProgress` vivem em
  `core/state.js`.
- **Defesa (`DEFENSE_THREATS`):** `spawnDefenseAlert` respeita M5 ligado, site
  desbloqueado e limite de 3 alertas ativos (o primeiro em +25 min); cada
  ameaça tem dano, queda, recompensa de reputação, contra-medida e opções
  `best`/`ok`/`bad`. `resolveDefenseAlert` aplica custo, dano, queda,
  contra-medida e reputação; `_expireDefenseAlert` (via `processTime`) aplica o
  dano cheio e −1 de reputação. Tudo é indicador abstrato — não existe ataque,
  varredura ou técnica real.
- **Ocorrências (`OCCURRENCES`):** elegibilidade por flags (`always`, `ownSite`,
  `shippedOnce`, `listingCreated`, `m5ContraRival`, `orderedSupplier`,
  `repliedIris`, `checkedFeed`); até 2 pendentes no tempo (primeira em +30 min),
  escolhas por id ou índice, `_expireOccurrence` quando vence. Efeitos são
  dinheiro, calor, risco federal, reputação, integridade de sites e flags.
- **Correios M5 (`PACKAGING`, `CORREIOS_INCIDENTS`):** `checkCorreiosOrder` →
  `setCorreiosPackaging`/`packCorreiosOrder` → `confirmCorreiosShipment`.
  Taxa total = taxa base + taxa da embalagem; risco vem de `previewShipping`
  com `camerasOn`, `wanted` e `coldExit` (o balcão passa `serviceShipOpts()`);
  despacho seguro exige risco ≤ 8 e proteção ≥ 60. `processTime` avança o
  rastreio (`_advanceCorreios`), rola incidentes por chance
  `clamp((risco + 22 − proteção)/100, 0,03, 0,6)` e o incidente é resolvido por
  `resolveCorreiosIncident` (reenvio, prioridade, cupom, reembolso etc.).
- **Missões (`MISSIONS`):** `_missionStepDone` cobre flags e contadores
  (`packedOnce`, `deliveredOnce`, `listingCreated`, `dispatchDone`, `hasUpgrade`,
  `allSitesUnlocked`, `defenseResolved>=N`, `occResolved>=N`,
  `siteIntegrityMax>=N`, `money>=N`, `site:<id>:unlocked`, `m5DisputeResolved`);
  `checkMissions` paga recompensas uma única vez e encadeia os 6 capítulos.
- **Ativação:** `state.enableM5()` é idempotente, liga `m5.enabled`, agenda
  defesa/ocorrência e libera a Lok3s Supply; `buildGame()` chama no início da
  campanha. Sem ativação, `processTime` não gera defesa/eventos nem renda.
- **UI:** o botão `#eventAlert` mostra pendências; `#eventModal` lista a fila e
  renderiza o card certo (evento, defesa ou incidente) com respostas e
  resultados; apps Segurança/Diário/Carteira/Mensagens/Loja/Encomendas/Arquivos
  leem o mesmo estado; `#serviceModal` dos Correios executa o fluxo de 4 passos.

---

## Estrutura do projeto

```
project-blackline/
├── index.html            shell: canvas, menu, HUD, pausa, ajustes, VANTA, serviço, geladeira, mãos, alertas M5, CSS M4/M5
├── manifest.webmanifest  metadados PWA (paisagem, fullscreen, pt-BR, ícones)
├── sw.js                 service worker offline (cache blackline-m5-v0.5.0)
├── icons/                ícones SVG/PNG do PWA
├── capacitor.config.json configuração Capacitor (webDir www)
├── vendor/babylon.js     Babylon.js 9.40.0 (UMD, Apache-2.0)
├── scripts/
│   └── prepare-www.sh    monta www/ para o Capacitor (rodar com sh)
├── src/
│   ├── main.js           orquestrador: boot → menu → campanha, loop, interação, M3/M4/M5, alertas e Correios
│   ├── core/
│   │   ├── config.js     constantes, padrões, qualidades, teclas (v0.5.0/M5)
│   │   ├── fullscreen.js tela cheia + paisagem (null-safe, observador)
│   │   ├── state.js      GameState v3 + migração + IndexedDB/localStorage + regras M2/M3/M4/M5
│   │   ├── input.js      teclado/mouse/pointer lock + toque (inclui pulo)
│   │   ├── audio.js      AudioEngine (Web Audio, sons M1–M4 sintetizados)
│   │   ├── time.js       DayNight (céu, luz, névoa, relógio, fases)
│   │   └── ui.js         helpers de DOM, toast, fade, formatação
│   ├── data/
│   │   ├── roadnet.js    M4: avenida, anel norte, cruzamentos, asfalto, rota e nomes das ruas
│   │   ├── m5.js         M5: sites próprios, reputação, melhorias, defesa, pacotes, incidentes, ocorrências e missões
│   │   ├── m3.js         quadras, POIs, câmeras, comida, EPI, fornecedores, eventos, risco federal
│   │   ├── fs.js         sistema de arquivos fictício (/home/lok3s, inclui seguranca/ e correios/)
│   │   ├── messages.js   conversas, feed e mercado
│   │   └── network.js    catálogo de estoque, VPN, sites rivais e pontos de entrega
│   ├── world/
│   │   ├── worldmap.js   limites ±176/anel norte, spawns, região (apto/lojas/rua), chão e quadras
│   │   ├── materials.js  texturas procedurais e materiais compartilhados
│   │   ├── apartment.js  Apartamento 04 (embutido em z=-15,25) com 8 interativos
│   │   ├── street.js     Rua 9 em chunks, POIs, câmeras, streaming, chuva, porta, marcador
│   │   ├── interiors.js  M4: salas visitáveis do Mercado e dos Correios
│   │   ├── rivals.js     M4: Corvo, Vespa e Mula (roubo, dedurada, fuga)
│   │   ├── crowd.js      12 carros e 12 pedestres NPC (avenida + anel norte, freada/fuga)
│   │   ├── vehicle.js    sedan preto + física arcade + clamp na rede viária
│   │   ├── police.js     viatura + 3 apoios: patrulha avenida/anel, rota, giroflex 3 fases, captura
│   │   ├── feds.js       SUV + 4 agentes federais (observar/perseguir/cercar)
│   │   └── player.js     jogador em 1ª pessoa, pulo, colisão, região, ritmo e câmera 3ª pessoa do carro
│   └── ui/
│       ├── menu.js       menu principal, pausa e boot
│       ├── hud.js        HUD: relógio, calor, fome, federal, quadra/via, modo, objetivo, tela cheia
│       ├── hands.js      M4: preparo manual (CraftHands) e mãos de entrega (HandsUI)
│       ├── minimap.js    minimapa semi-transparente e suavizado
│       ├── touch.js      joystick flutuante + botões de toque
│       ├── settings.js   painel de configurações
│       ├── terminal.js   terminal do VANTA (lok3s@vanta, VANTA OS 1.0.0) com comandos M5
│       ├── apps.js       apps do VANTA: M2/M3 + Segurança/Diário/Carteira/Arquivos/Loja com M5
│       └── computer.js   VANTA M4/M5: launcher INÍCIO por grupos, dock 14 botões, janelas, badges
├── tests/
│   ├── smoke.cjs         suíte headless M5 (Node + NullEngine + shim DOM)
│   └── dom-shim.cjs      DOM mínimo para testar apps/janelas sem navegador
├── docs/                 ARQUITETURA.md, ROADMAP.md, ASSETS.md, PERFORMANCE.md, APK.md
├── package.json          versão 0.5.0 + scripts (teste, prepare:www, Capacitor)
├── vite.config.js        configuração preparada para migração futura
└── tsconfig.json         configuração preparada para TypeScript
```

Observação honesta sobre a stack: o plano original previa TypeScript + Vite +
Capacitor com build npm. Neste ambiente não há `npm`, Vite, TypeScript, JDK nem
Android SDK. Por isso o M5 roda **sem build** (JavaScript ESM + Babylon UMD); os
arquivos de configuração e o scaffold Capacitor ficam prontos para a migração.

---

## Testes

```sh
cd /storage/emulated/0/Download/project-blackline
node --check src/main.js        # ou todos os arquivos de src/ e tests/
node tests/smoke.cjs            # ou: npm test (quando houver npm)
```

`tests/smoke.cjs` usa o `NullEngine` do Babylon para montar o mundo real e um
shim de DOM para exercitar os apps e janelas do VANTA. Cobre, além de toda a
base M2:

- M3 mundo: 6 chunks, streaming e limites, 5 POIs, porta, sofá, LEDs das câmeras;
- Crowd: carros/pedestres, wrap, clamp de dt, pernas e ligar/desligar;
- Feds: idle, observar, perseguir, cerco na porta, captura, cooldown e beacon;
- fome, comida, sofá, equipamento, fotos e selagem M3;
- fornecedores, chegadas por `processTime`, eventos, mercado NPC, anúncios,
  pedidos, prévia de despacho, risco e Correios;
- câmeras, registros, risco federal, estágios, expurgo do banco (sucesso, falha,
  cancelamento, cooldown) e `federalRaid`;
- minimapa (conversão, suavização, desenho, visibilidade, resize, null-safe);
- chips do HUD (fome, federal, quadra);
- sedan/jogador/polícia M3 (esterço, colisão, ritmo, patrulha, perseguição,
  raios, cooldown, giroflex de 3 fases, reset);
- apps Fornecedores, Minha Loja, Central de Câmeras, Mercado Bairro e Banco Atlas;
- terminal M3, desktop em grupos/badges, PWA/manifest/sw/capacitor/scripts;
- M4: rede viária/anel norte/cruzamentos/rotas/nomes, limites ±176, interiores
  (construção, interativos, luzes, limites e enable), rivais (roam, roubo,
  dedurada, fuga, indoor, cooldown, desligar), mãos (CraftHands, preparo manual
  via Encomendas, cancelamento, entrega e singleton), TV com 3 canais,
  geladeira grátis, HUD/botões de tela cheia, API de fullscreen com mock,
  VANTA redesenhado (launcher, 12 apps, dock 14) e fiação do main/HTML/workflow;
- M5: ativação/normalização, reputação/níveis, renda passiva, integridade,
  melhorias, recuperação, defesa (ameaças, respostas, contra-medida, custo,
  expiração, alerta automático), ocorrências (10 eventos, elegibilidade,
  escolhas, expiração, automático), Correios interativos (conferência,
  embalagem, luvas, rastreio, incidentes, chance, `shipOrder` legado),
  campanha de 6 missões, comandos/aliases do terminal, apps Segurança, Diário,
  Mensagens (thread sintética), Carteira/Correios, Arquivos, Minha Loja e
  Encomendas, além da fiação do main/HTML/CSS/SW/workflow;
- render headless com apartamento, rua, interiores e rivais habilitados e descarte limpo.

Último resultado: **1437 passaram, 0 falharam** (`node tests/smoke.cjs`).

O que os testes **não** cobrem: renderização visual em GPU/WebView, aparência dos
modelos e das novas telas do VANTA (inclusive Segurança, Diário e modal de
alertas M5), skins/animações dos federais/rivais, layout
real em telas pequenas, animações CSS das mãos, modo imersivo nativo, áudio em
aparelho físico, pointer lock, toque multitoque real, desempenho em celular e a
instalação/execução de um APK. Isso precisa ser conferido no aparelho.

---

## Limites conhecidos e próximos passos

- **APK:** debug gerado pelo GitHub Actions (M5 em `m5-build-4`; M4 em `m4-build-3`; M3 em `m3-build-2`); build assinado de produção ainda não; veja `docs/APK.md`.
- **Sem verificação em aparelho real** nesta etapa (visual, áudio, toque, WebView).
- Ainda não há rotinas de NPC por horário, pathfinding completo, trânsito com
  semáforos/faixas completos, mais interiores, investigação narrativa com
  evidências/testemunhos ou finais múltiplos — estão no roadmap (M6+).
- O áudio é 100% sintetizado; não há arquivos de música ou efeitos gravados.
- O código continua em JavaScript ESM sem bundler; TypeScript/Vite permanecem
  preparados para uma migração futura.
- Veja `docs/ROADMAP.md`, `docs/ARQUITETURA.md`, `docs/PERFORMANCE.md`,
  `docs/ASSETS.md` e `docs/APK.md`.
