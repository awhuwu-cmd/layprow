// Conteúdo M3 — quarteirões, pontos de serviço, fornecedores, mercado, eventos e risco federal.
// Tudo é fictício e abstrato: nenhuma instrução ou serviço do mundo real.

export const BLOCKS = [
  { id: 1, name: 'Quadra 1 · Oficina', short: 'Q1', minX: -150, maxX: -100 },
  { id: 2, name: 'Quadra 2 · Correios', short: 'Q2', minX: -100, maxX: -50 },
  { id: 3, name: 'Quadra 3 · Mercado', short: 'Q3', minX: -50, maxX: 0 },
  { id: 4, name: 'Quadra 4 · Apto 04', short: 'Q4', minX: 0, maxX: 50 },
  { id: 5, name: 'Quadra 5 · Clube', short: 'Q5', minX: 50, maxX: 100 },
  { id: 6, name: 'Quadra 6 · Posto', short: 'Q6', minX: 100, maxX: 150 }
];

export const POIS = [
  { id: 'oficina', kind: 'oficina', name: 'Oficina Rua 9', short: 'OFICINA', x: -122, z: -9.4, side: -1, block: 1, color: '#c08cff', radius: 2.6, label: 'Falar com a oficina' },
  { id: 'correios', kind: 'correios', name: 'Correios', short: 'CORREIOS', x: -70, z: -9.4, side: -1, block: 2, color: '#f6c453', radius: 2.7, label: 'Entrar nos Correios' },
  { id: 'market', kind: 'market', name: 'Mercado do Bairro', short: 'MERCADO', x: -36, z: -9.4, side: -1, block: 3, color: '#7dffb0', radius: 2.6, label: 'Entrar no Mercado do Bairro' },
  { id: 'diner', kind: 'diner', name: 'Lanchonete 24H', short: 'LANCHES', x: -18, z: 9.4, side: 1, block: 3, color: '#ffb84a', radius: 2.6, label: 'Comer na lanchonete' },
  { id: 'gear', kind: 'gear', name: 'EPI & Tech', short: 'EPI & TECH', x: 24, z: 9.4, side: 1, block: 4, color: '#7ee0ff', radius: 2.6, label: 'Comprar equipamento' }
];

// Câmeras de rota fictícias (monitoradas pelo app Central de Câmeras do VANTA).
export const CAMERAS = [
  { id: 'cam_01', name: 'Câmera 01 · Apto 04', x: -12, z: -7.6, side: -1, block: 4 },
  { id: 'cam_02', name: 'Câmera 02 · Calçada sul', x: -32, z: 7.6, side: 1, block: 3 },
  { id: 'cam_03', name: 'Câmera 03 · Correios', x: -56, z: 7.6, side: 1, block: 2 },
  { id: 'cam_04', name: 'Câmera 04 · Oficina', x: -104, z: -7.6, side: -1, block: 1 },
  { id: 'cam_05', name: 'Câmera 05 · Clube', x: 62, z: -7.6, side: -1, block: 5 },
  { id: 'cam_06', name: 'Câmera 06 · Posto', x: 112, z: 7.6, side: 1, block: 6 }
];

export const CAMERA_OFF_MINUTES = 120;
export const CAMERA_DETECT_RADIUS = 9.5;

export const FOOD_ITEMS = [
  { id: 'cafe', name: 'Café preto', price: 12, hunger: 14, desc: 'Café da garrafa térmica. Desce rápido e segura a fome.' },
  { id: 'lanche', name: 'Lanche natural', price: 24, hunger: 28, desc: 'Pão, queijo e salada. Comida de verdade, mais ou menos.' },
  { id: 'marmita', name: 'Marmita do dia', price: 42, hunger: 46, desc: 'Arroz, feijão, ovo e legumes. Mata a fome de verdade.' },
  { id: 'cesta', name: 'Cesta da semana', price: 68, hunger: 74, desc: 'Comida suficiente para vários dias de fome fraca.' }
];

export const GEAR_ITEMS = [
  { id: 'gloves', name: 'Luvas descartáveis', price: 90, desc: 'Evitam resíduos e digitais nos pacotes. Reduzem rastro no manuseio e no despacho.' },
  { id: 'camera', name: 'Câmera compacta', price: 180, desc: 'Tira fotos dos produtos para o catálogo da sua loja no mercado.' }
];

export const SUPPLIERS = [
  { id: 'sul', name: 'Lotes do Sul', lotCost: 120, units: 12, qualityBias: 0, risk: 3, leadMin: 25, rating: 4.2, desc: 'Barato e discreto. Qualidade básica, entrega em 25 min de jogo.' },
  { id: 'norte', name: 'Norte Prime', lotCost: 190, units: 12, qualityBias: 12, risk: 7, leadMin: 45, rating: 4.7, desc: 'Insumo melhor avaliado: +12% de qualidade na selagem. Entrega em 45 min.' },
  { id: 'express', name: 'Express Lab', lotCost: 260, units: 14, qualityBias: 18, risk: 12, leadMin: 15, rating: 4.5, desc: 'Chega rápido e rende 14 unidades, +18% de qualidade. Mais risco de rastro.' }
];

export const NPC_SELLERS = [
  { id: 'nara', name: 'NaraSupply', rating: 4.8, bark: 'Entrega rápida e embalagem discreta.' },
  { id: 'kiko', name: 'KikoLotes', rating: 4.3, bark: 'Preço de feira, qualidade honesta.' },
  { id: 'marea', name: 'MareaDistro', rating: 4.6, bark: 'Estoque grande, foto bonita, nota boa.' },
  { id: 'zero', name: 'ZeroGrau', rating: 4.1, bark: 'Promoção relâmpago a cada lote.' },
  { id: 'iris', name: 'Íris Atacado', rating: 4.9, bark: 'Só vende para quem paga em dia.' },
  { id: 'bento', name: 'Bento & Cia', rating: 4.4, bark: 'Lote pequeno, acabamento caprichado.' }
];

export const BUYER_NAMES = [
  'Cliente anônimo', 'Rafa da oficina', 'Bia do bloco C', 'Moça do 302', 'Seu Osvaldo',
  'DJ Kadu', 'Júlia noturna', 'Vizinho da praça', 'Tati delivery', 'Bruno do clube'
];

// Eventos dinâmicos do mercado e da cidade (duram alguns minutos de jogo).
export const MARKET_EVENTS = [
  {
    id: 'festa_rua9', title: 'Festa na Rua 9', durationMin: 80, demand: 0.55, price: 1.08,
    shippingRisk: 1.0, supplierDiscount: 0, heat: 0, cameraRisk: 1.0, fedRisk: 0,
    desc: 'A rua encheu. Os pedidos aumentam e os clientes pagam um pouco melhor.'
  },
  {
    id: 'seca_estoque', title: 'Estoque curto na cidade', durationMin: 95, demand: 0.35, price: 1.18,
    shippingRisk: 1.0, supplierDiscount: 0, heat: 0, cameraRisk: 1.0, fedRisk: 0,
    desc: 'Os outros vendedores estão sem estoque. Bom momento para anunciar mais caro.'
  },
  {
    id: 'operacao_correios', title: 'Operação nos Correios', durationMin: 70, demand: 0.0, price: 1.0,
    shippingRisk: 1.55, supplierDiscount: 0, heat: 0, cameraRisk: 1.2, fedRisk: 4,
    desc: 'A triagem está mais rígida. Despachar sem luvas ou com câmeras ligadas pesa mais.'
  },
  {
    id: 'promo_fornecedor', title: 'Feira de fornecedores', durationMin: 75, demand: 0.1, price: 0.98,
    shippingRisk: 1.0, supplierDiscount: 0.18, heat: 0, cameraRisk: 1.0, fedRisk: 0,
    desc: 'Fornecedores com desconto de 18% nos lotes durante o evento.'
  },
  {
    id: 'blitz_avenida', title: 'Blitz na avenida', durationMin: 60, demand: 0.0, price: 1.0,
    shippingRisk: 1.2, supplierDiscount: 0, heat: 3, cameraRisk: 1.35, fedRisk: 2,
    desc: 'Mais viaturas nas ruas. Câmeras e entregas chamam mais atenção.'
  },
  {
    id: 'calmaria', title: 'Calmaria no bairro', durationMin: 70, demand: -0.15, price: 0.96,
    shippingRisk: 0.85, supplierDiscount: 0, heat: 0, cameraRisk: 0.8, fedRisk: 0,
    desc: 'Pouco movimento. Vendas mais lentas, mas despacho tranquilo.'
  }
];

export const PHOTO_LABELS = ['Pacote selado', 'Lote dourado', 'Edição limitada', 'Combo semanal'];

// Fatores de risco federal — tudo dentro da ficção do jogo.
export const FED_RISK_TIPS = [
  { id: 'records', title: 'Nome ou rosto no registro do banco', detail: 'Cada abordagem policial grava nome e rosto no banco de dados fictício. Enquanto os registros existirem, o processo federal continua aberto.' },
  { id: 'gloves', title: 'Manusear pacotes sem luvas', detail: 'Selar, fotografar ou despachar sem luvas aumenta o rastro e o risco federal.' },
  { id: 'cameras', title: 'Passar pelas câmeras de rota com pacotes', detail: 'As câmeras da avenida registram quem carrega pacotes. Desligue-as temporariamente pela Central de Câmeras no VANTA.' },
  { id: 'correios', title: 'Despachar sem proteção nos Correios', detail: 'Enviar pedidos com câmeras ligadas ou sem luvas faz a triagem fictícia subir o risco federal.' },
  { id: 'heat', title: 'Calor alto (nível 3+)', detail: 'Muito procurado pela polícia local chama atenção federal. Esfrie o calor ou apague os registros no banco.' },
  { id: 'photos', title: 'Fotos e catálogo descuidados', detail: 'Fotos boas vendem mais, mas manter muitos pedidos parados nos Correios também chama atenção.' },
  { id: 'bank', title: 'Invadir o banco e falhar', detail: 'Se o mini-game de expurgo do banco falhar, o rastreio sobe e o risco federal aumenta.' }
];

export const FED_STAGE_LABELS = ['', 'MONITORADO', 'INVESTIGADO', 'MANDADO EMITIDO', 'CERCO NA PORTA'];

export const HUNGER_RATE = 0.006; // por segundo real (fome fraca: ~4,6 h reais de 100 a 0)
