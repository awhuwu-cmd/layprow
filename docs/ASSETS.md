# PROJECT BLACKLINE — Requisitos de Assets

## Situação no M5

Todos os visuais e sons do M5 continuam **procedurais**, gerados em tempo de execução; não há modelos, texturas, músicas ou efeitos externos (além do Babylon.js vendorizado). Os únicos arquivos de imagem são os ícones do PWA em `icons/`. O M4 adicionou os interiores visitáveis, as mãos em primeira pessoa, a TV e os rivais; o M5 não criou assets de cena novos, apenas telas e alertas em HTML/CSS para sites próprios, defesa, eventos, missões e Correios interativos.

- **Texturas 2D em `DynamicTexture` (canvas):** as texturas M1/M2 (reboco, madeira, tecido, azulejo, asfalto, calçada, fachadas com janelas acesas, monitor com wallpaper do VANTA, TV, céu, chuva e placa da porta) continuam; o M3 adiciona os letreiros neon próprios de cada POI via `mats.neon('poi_<id>', ...)` — Oficina, Correios, Mercado, Lanches e EPI & Tech.
- **Malhas procedurais (primitivas Babylon):**
  - 6 quadras de rua com fachadas, vitrines, letreiros, postes, bancos, lixeiras, hidrantes, toldos e fachada de cada POI; malhas estáticas mescladas por material e congeladas por chunk.
  - 6 câmeras de rota (poste, braço, corpo, lente e par de LEDs `ledOn`/`ledOff`, vermelho/verde).
  - **Crowd:** 8 carros NPC (carroceria, cabine, vidro, faróis, lanternas e 4 rodas em 2 pinturas) e 8 pedestres (torso, cabeça, braços e 2 pernas articuladas).
  - **Federais:** SUV preto (carroceria, cabine, vidro, capô, faixas laterais, faróis, lanternas, giroflex e 4 rodas) e 4 agentes (pernas articuladas, tronco/paletó, camisa, gravata, cabeça e distintivo) com materiais próprios (`fedSuit`, `npcSkin`, `fedBeacon`).
  - Viatura policial com giroflex de 3 fases e sedan preto com rodas, setas e faróis continuam primitivos.
- **Interiores visitáveis (M4):** salas 3D próprias do Mercado do Bairro e dos Correios, com balcões, luzes internas e saída para a Rua 9 (`world/interiors.js`).
- **Interface:** HTML/CSS modernizado no M3/M4/M5 (botões grandes, HUD com chips, minimapa em canvas 2D, modais de serviço, janelas e apps do VANTA, botão `▲ ALERTAS` e modal de eventos/defesa/Correios, telas de Segurança e Diário) e SVG inline (coroa VETKA, ícone do PWA). Sem fontes externas, sem CDN, sem requisições de rede.
- **Ícones do PWA (`icons/`):** `icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` — usados pelo `manifest.webmanifest` e como base para o ícone Android.
- **Áudio:** 100% síntese Web Audio — sons M1/M2 (cliques, passos, chuva, cidade, motor, música ambiente, pulo, pouso, selagem, entrega, dinheiro, ofertas, pulsos/ataques, alerta de calor, sirene/rádio policial, portas, marcador de entrega e janelas do VANTA); o M3/M4/M5 reutilizam esses barramentos (foto, serviços, alertas M5 e Correios usam confirmação/erro/entrega já existentes, sem arquivos de áudio).

Isso mantém o jogo leve, offline e sem licenças de terceiros além do Babylon.js (Apache-2.0).

## Assets previstos (M6+)

| Asset | Formato | Orçamento | Observação |
|---|---|---|---|
| Personagens NPC | `.glb` esquelético | ≤ 12k tris, 1 material, ≤ 3 MB | 4–6 variações por troca de textura; hoje Crowd/Feds são primitivas |
| Mais interiores de comércio | `.glb` ou modular | ≤ 25k tris por cena | Mercado e Correios já têm interior visitável (M4); demais POIs ainda abrem modal |
| Props de rua adicionais | `.glb` instanciáveis | ≤ 800 tris cada | Bancos, lixeiras, placas, hidrantes |
| Texturas de superfície | `.webp`/`.ktx2` | 512–1024 px, atlas | Base color + normal opcional |
| Sedan detalhado | `.glb` | ≤ 30k tris | Interior incluso, rodas separadas |
| Viatura e SUV federais detalhados | `.glb` | ≤ 30k tris cada | Giroflex e luzes separadas |
| Música | `.ogg`/`.mp3` | 1–2 min em loop por faixa | 3 faixas (calma, noite, tensão) |
| SFX gravados/sintetizados | `.ogg` | ≤ 150 KB cada | Passos, portas, carro, interface |
| Ícones de app/launcher | SVG/PNG | 192/512 px + maskable | Já usados no VANTA e no PWA (`icons/`) |

## Convenções

- Unidade: 1 unidade = 1 metro (Babylon em modo destros).
- Origem dos props no chão, centro da base.
- Nomes: `snake_case` para arquivos, prefixo por categoria (`npc_`, `prop_`, `veh_`, `snd_`, `mus_`).
- Todo asset pesado deve ser carregado sob demanda e descartado ao sair da cena (no M5 tudo ainda é primitivo/procedural, exceto os ícones do PWA).
- Licenças de assets externos registradas em `docs/ASSETS.md` antes de entrar no repositório.
