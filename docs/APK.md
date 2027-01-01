# PROJECT BLACKLINE — APK, PWA e Capacitor (M5)

## Situação real nesta entrega

- **APK debug gerado:** sim, pelo GitHub Actions no repositório `awhuwu-cmd/layprow`
  (workflow **Build Android APK (M5)**, release
  [`m5-build-4`](https://github.com/awhuwu-cmd/layprow/releases/tag/m5-build-4),
  ~6,2 MB, arquivo `project-blackline-m5-debug.apk`; builds anteriores:
  `m4-build-3` e `m3-build-2`). O build passou pelos testes (`1437 passaram,
  0 falharam`), aplicou `sensorLandscape` e o modo imersivo (`applyImmersive()`
  em `MainActivity.java`) e compilou com sucesso. Uma cópia está em
  `Download/project-blackline-m5-debug.apk` (6.472.404 bytes; SHA-256
  `e0adcdf7c64886b3d92030bfe3636a0a0db7ea80b26ac62821bfba2c9b03d774`). Ainda
  **não foi instalado nem testado em aparelho real**.
- **PWA instalável:** sim. O jogo continua sendo um site estático com `manifest.webmanifest`,
  `sw.js` (cache offline `blackline-m5-v0.5.0`), ícones em `icons/` e registro opcional do
  service worker em `src/main.js`.
- **Projeto Capacitor:** preparado e compilado no CI (`.github/workflows/android.yml`):
  instala dependências, monta `www/`, roda `npx cap add android`, trava
  `sensorLandscape`, injeta o modo imersivo nativo e compila `./gradlew assembleDebug`. Existem `capacitor.config.json`,
  dependências declaradas em `package.json` (`@capacitor/core`, `@capacitor/cli`,
  `@capacitor/android` na linha 6.1) e o script `scripts/prepare-www.sh`.
- **Validação em aparelho:** o PWA e o APK **não** foram abertos/testados em nenhum
  aparelho real nesta etapa. Os testes automáticos cobrem lógica, DOM simulado e os
  arquivos de configuração; não cobrem WebView, GPU, toque, áudio ou ícone na launcher.

## Por que o APK não é gerado neste celular

O ambiente de desenvolvimento é um celular Android rodando Alpine Linux (proot), sem:

1. **JDK** (Java 17 é exigido pelo Capacitor 6 / Android Gradle Plugin);
2. **Android SDK** (cmdline-tools, platform-tools, `platforms;android-34`,
   `build-tools` com `aapt2`, `d8`, `apksigner`);
3. **Gradle** e cache de dependências do Android;
4. **npm/node_modules** do projeto (o `node` existe, mas o `npm` não está instalado);
5. **keystore** de assinatura (release exigiria chave própria).

Baixar e descompactar o toolchain Android ocuparia vários GB. O armazenamento livre no
momento era de cerca de **552 MB**. As dependências são grandes, então não baixei nada
sem confirmação; veja "Como gerar o APK em um PC" abaixo.

## O que já está pronto no repositório

| Arquivo | Função |
|---|---|
| `index.html` | Shell do jogo, IDs/CSS M4/M5 (tela cheia, VANTA, geladeira, mãos, alertas, modal de eventos, segurança, diário); carrega `src/main.js` como módulo ES |
| `manifest.webmanifest` | Nome, idioma `pt-BR`, `display: fullscreen`, `orientation: landscape`, tema e 4 ícones |
| `sw.js` | Service worker cache-first do shell `blackline-m5-v0.5.0` (inclui `src/data/m5.js`) |
| `icons/icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Ícones do PWA e base para o ícone Android |
| `capacitor.config.json` | `appId: com.vetka.blackline`, `appName: Project Blackline`, `webDir: www` |
| `scripts/prepare-www.sh` | Copia `index.html`, `manifest.webmanifest`, `sw.js`, `src/`, `vendor/` e `icons/` para `www/` |
| `package.json` | Versão `0.5.0`, scripts `prepare:www`, `cap:add`, `cap:sync` e dependências Capacitor |

Observação sobre permissões: neste armazenamento compartilhado o bit de execução não
persiste. Por isso rode **`sh scripts/prepare-www.sh`** ou **`npm run prepare:www`**;
não dependa de `./scripts/prepare-www.sh` nem de `chmod +x`.

## Como gerar o APK pelo GitHub Actions (sem usar o celular)

O repositório inclui `.github/workflows/android.yml`. O build roda em `ubuntu-latest`
com Node 20, JDK 17 e Android SDK 34, roda os testes, monta `www/`, cria o projeto
Android com Capacitor, trava `sensorLandscape`, injeta `applyImmersive()` (tela
cheia, barras escondidas, recorte de câmera) e compila `assembleDebug`.

1. Crie um repositório (de preferência público, ex.: `project-blackline`) no GitHub.
2. Envie os arquivos do projeto para a branch `main` (incluindo `.github/`).
3. O workflow **Build Android APK (M5)** dispara sozinho no push; também pode ser
   rodado à mão em **Actions → Build Android APK (M5) → Run workflow**.
4. Ao terminar (~2–5 min), o APK fica em dois lugares:
   - **Releases** do repositório, na tag `m5-build-<número>`, como
     `project-blackline-m5-debug.apk` (download direto no celular);
   - **Actions → run → Artifacts**, como `project-blackline-m5-debug-apk` (zip).
5. Baixe no celular e instale (permita instalar de fonte desconhecida/este navegador).

Se a publicação em Releases falhar por permissão do `GITHUB_TOKEN`, o artifact na
aba Actions continua disponível. O APK é **debug** (assinado com a chave de debug
do Gradle); para release assinado com chave própria, troque `assembleDebug` por
`assembleRelease` e configure `signingConfigs` com secrets do repositório.

## Como gerar o APK em um PC

Pré-requisitos (fora do aparelho):

- **Node.js 20 LTS** (ou versão suportada pelo Capacitor 6) e `npm`;
- **JDK 17** (ex.: Eclipse Temurin 17);
- **Android Studio** ou **Android SDK Command-line Tools** com:
  - `ANDROID_HOME` definido;
  - `platform-tools`, `platforms;android-34` e `build-tools;34.0.0` (ou versões
    compatíveis com o Gradle gerado);
- Espaço livre: reserve **2–3 GB** para SDK, Gradle e caches;
- Conexão com a internet para baixar pacotes npm e artefatos Gradle.

Passos:

```sh
cd project-blackline

# 1) Dependências (o projeto não tem plugin nativo além do core)
npm install

# 2) Monta www/ (equivale a "sh scripts/prepare-www.sh")
npm run prepare:www

# 3) Cria o projeto Android nativo na primeira vez
npx cap add android
# ou: npm run cap:add

# 4) Sempre que mudar código web, sincronize
npm run cap:sync
# (roda prepare-www.sh e depois "npx cap sync android")
```

Build de depuração:

```sh
cd android
./gradlew assembleDebug
# saída: android/app/build/outputs/apk/debug/app-debug.apk
```

Build de release assinado (exemplo; use sua própria keystore, nunca versione a senha):

```sh
keytool -genkeypair -v -keystore blackline-release.jks -alias blackline \
  -keyalg RSA -keysize 2048 -validity 10000

cd android
./gradlew assembleRelease
# configure signingConfigs no Gradle ou assine manualmente com apksigner
```

Instalar no aparelho conectado por USB (depuração USB ativada):

```sh
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

> O Capacitor 6 exige JDK 17. Se o Gradle reclamar de versão de Java ou de
> `compileSdk`, ajuste `android/variables.gradle` para versões instaladas no seu SDK.

## Ajustes nativos recomendados depois do `cap add android`

O projeto web já obriga paisagem por CSS (`#rotate` cobre a tela em retrato) e o
manifest PWA declara `orientation: landscape`, mas o projeto Android gerado pelo
Capacitor não herda isso automaticamente. Antes de distribuir:

1. **Travar paisagem no Android**: em `android/app/src/main/AndroidManifest.xml`,
   adicione `android:screenOrientation="sensorLandscape"` na `activity` principal
   (ou use o plugin `@capacitor/screen-orientation`). Mantenha o `#rotate` como
   fallback visual.
2. **Tela cheia / barras**: avalie `@capacitor/status-bar` ou `@capacitor/system-bars`
   para esconder as barras de sistema e respeitar notch/áreas seguras.
3. **Ícone e splash**: troque os recursos em `android/app/src/main/res/` pelos ícones
   de `icons/` (o `icon-maskable-512.png` serve de base para o ícone adaptativo).
   `@capacitor/assets` pode gerar todos os tamanhos a partir de um PNG 1024×1024.
4. **Ciclo de vida**: o save síncrono em `localStorage` e o autosave/`visibilitychange`
   já são tratados no código web; confira `pause`/`resume` do WebView no aparelho.
5. **Botão voltar**: hoje `Esc`/pausa é tratado no jogo; mapeie o botão físico para
   abrir a pausa ou fechar o VANTA se desejar comportamento nativo.
6. **Service worker**: em `https://`/`localhost` o PWA usa `sw.js`. Em WebView do
   Capacitor os arquivos já são locais em `www/`; o registro é ignorado fora de
   `http(s)`, sem quebrar o app.

## Checklist de verificação no aparelho (ainda não executado)

- [ ] Instala e abre em paisagem; rotação para retrato mostra "GIRE O APARELHO".
- [ ] Boot/menu, nova campanha e continuar save existente.
- [ ] WebGL2/NullEngine não vale aqui: conferir FPS e draw calls em celular real.
- [ ] Toque: joystick flutuante, olhar, PULAR, CORRER/FREIO, E/SAIR, VANTA.
- [ ] Áudio: primeiro gesto destrava o Web Audio; sirene, passos, cliques.
- [ ] VANTA em tela pequena: tela inicial INÍCIO com 3 grupos, dock com 14 botões,
      fontes legíveis, janelas arrastáveis/redimensionáveis.
- [ ] Tela cheia: botão `⛶` do HUD e do VANTA, entrada automática ao iniciar e
      barras do sistema escondidas no APK (modo imersivo).
- [ ] Tecla/botão de foto (`C` no teclado; no toque, usar Minha Loja → TIRAR FOTO).
- [ ] Minimapa com anel norte, serviços do bairro, banco Atlas e federais.
- [ ] Carro em terceira pessoa, câmera atrás do sedan e setas/faixas do anel norte.
- [ ] Mercado e Correios visitáveis: entrar pela fachada, usar o balcão e sair.
- [ ] Mãos visíveis: preparo manual no app Encomendas e animação de entrega.
- [ ] Rivais (Corvo, Vespa, Mula), TV com 3 canais e geladeira grátis no apto.
- [ ] M5 — Segurança: ativar a central, ver os 3 sites, comprar melhoria,
      responder alerta de defesa e recuperar site danificado.
- [ ] M5 — botão `▲ ALERTAS` no HUD, modal de eventos/defesa/Correios e fila.
- [ ] M5 — Correios interativos no balcão (conferir, embalagem, selar, despachar)
      e acompanhar rastreio/incidente na Carteira, Loja e Encomendas.
- [ ] M5 — Diário com missão ativa (contexto, motivo, passos, recompensa,
      consequência), eventos recorrentes e aliases do terminal.
- [ ] Salvar, fechar o app, reabrir e continuar (inclusive save M4 sem campos M5).
- [ ] Instalar como PWA no Chrome Android ("Adicionar à tela inicial") e testar offline
      com o service worker.

## Resumo honesto

| Item | Estado |
|---|---|
| Site estático / PWA | Pronto para servir por HTTP e instalar no Chrome |
| `www/` para Capacitor | Gerado por `sh scripts/prepare-www.sh` (testado) e no CI |
| Configuração Capacitor | Pronta no repositório |
| Projeto `android/` | Gerado no CI pelo `npx cap add android` (não fica no repositório) |
| APK debug | **Gerado pelo GitHub Actions** — workflow M5, release `m5-build-4` (~6,2 MB) |
| APK release assinado | Não gerado (exige keystore própria) |
| Teste em aparelho real | **Não realizado** |
