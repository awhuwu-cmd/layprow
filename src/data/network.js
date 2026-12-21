// Conteúdo fictício da rede: nós VPN, sites rivais e pontos de entrega.
// Tudo é abstrato e inventado — nenhum serviço, endereço ou técnica real.

export const STOCK = {
  loteCost: 140,      // R$ por lote de insumo
  loteUnits: 12,      // unidades de insumo por lote
  packsPerLote: 6     // pacotes selados por lote
};

export const VPN_CATALOG = [
  {
    id: 'vpn_edge', name: 'VPS de borda', price: 350, capacity: 1, kind: 'vpn', repeatable: true,
    desc: 'Um nó alugado fora da cidade. Some com parte do rastreio e ajuda a manter a pressão.'
  },
  {
    id: 'vpn_cyan', name: 'Nó VPN ciano', price: 520, capacity: 2, kind: 'vpn', repeatable: true,
    desc: 'Dois saltos fictícios em série. Mais pressão por pulso e rastreio mais lento.'
  },
  {
    id: 'vpn_purple', name: 'Nó VPN roxo', price: 780, capacity: 3, kind: 'vpn', repeatable: true,
    desc: 'Três saltos inventados e um painel bonito. Rastreio bem mais lento.'
  }
];

// Sites adversários (fictícios) que aparecem no navegador do VANTA.
export const RIVAL_SITES = [
  {
    id: 'vazio', name: 'VAZIO', host: 'vazio.social', theme: 'vazio',
    kicker: 'REDE SOCIAL · 4,2 MILHÕES DE CONTAS VAZIAS',
    title: 'VAZIO', tagline: 'Você posta. O algoritmo decide se você existe.',
    reward: 260, heatGain: 16, traceBase: 11, minVpn: 0, offlineMinutes: 90,
    cards: [
      ['Trends de hoje', '#segundaSemFiltro, #quemIndicou, #rua9'],
      ['Bolha em alta', 'Perfis de comida bonita e reclamações sobre o metrô'],
      ['Patrocinado', 'Assine VAZIO+ e veja menos gente que você não segue']
    ],
    ticker: ['VAZIO · o feed que nunca termina', 'novo recorde: 11 mil anúncios por minuto', 'seu perfil foi impulsionado (mentira)']
  },
  {
    id: 'corvina', name: 'CORVINA', host: 'corvina.corp', theme: 'corvina',
    kicker: 'GRUPO CORVINA · LOGÍSTICA E "CONSULTORIA"',
    title: 'CORVINA', tagline: 'Tudo que você vê também é nosso.',
    reward: 560, heatGain: 26, traceBase: 16, minVpn: 2, offlineMinutes: 100,
    cards: [
      ['Aquisições do mês', 'Três jornais, duas transportadoras e uma vizinhança inteira'],
      ['Nota ao mercado', 'A Corvina nega as acusações que ela mesma publicou'],
      ['Vagas abertas', 'Analista de silêncio pleno — modelo híbrido']
    ],
    ticker: ['CORVINA · presente em cada esquina', 'ações sobem 4% com a notícia de sempre', 'sinergia, eficiência e letras miúdas']
  },
  {
    id: 'meridiano', name: 'MERIDIANO', host: 'meridiano.tv', theme: 'meridiano',
    kicker: 'PORTAL MERIDIANO · NOTÍCIA 24H',
    title: 'MERIDIANO', tagline: 'A verdade, atualizada a cada 40 segundos.',
    reward: 900, heatGain: 38, traceBase: 20, minVpn: 4, offlineMinutes: 120,
    cards: [
      ['Urgente', 'Especialistas dizem que ainda é cedo para ter opinião'],
      ['Ao vivo', 'Painel discute o painel que discute a cidade'],
      ['Exclusivo', 'Vazou a lista de quem não vazou nada']
    ],
    ticker: ['MERIDIANO · AO VIVO', 'plantão: cidade segue funcionando', 'opinião: por que todo mundo está errado, menos nós']
  }
];

// Pontos de entrega na calçada (coordenadas do mundo contínuo) e clientes fictícios.
// Todas as coordenadas ficam longe de postes, bancos e lixeiras.
export const DELIVERY_TEMPLATES = [
  { client: 'Dona Bete · banca da rua 9', point: 'Calçada sul, perto da banca', x: 24, z: 8.5, need: 2, pay: 400, heat: 7, minutes: 70 },
  { client: 'Seu Tadeu · oficina da zona 2', point: 'Calçada norte, em frente à oficina', x: -22, z: -8.5, need: 2, pay: 430, heat: 8, minutes: 65 },
  { client: 'Clube Noturno 77', point: 'Calçada sul, entrada do clube', x: -40, z: 8.6, need: 3, pay: 560, heat: 10, minutes: 80 },
  { client: 'Mercado da esquina', point: 'Calçada norte, fim da avenida', x: 40, z: -8.6, need: 2, pay: 460, heat: 8, minutes: 70 },
  { client: 'Estúdio NÓS', point: 'Calçada sul, depois da praça', x: 62, z: 8.5, need: 4, pay: 720, heat: 12, minutes: 95 },
  { client: 'Posto antigo', point: 'Calçada norte, ponta oeste', x: -64, z: -8.6, need: 3, pay: 640, heat: 11, minutes: 90 }
];

export function vpnById(id) {
  return VPN_CATALOG.find(v => v.id === id) || null;
}

export function siteById(id) {
  return RIVAL_SITES.find(s => s.id === id) || null;
}
