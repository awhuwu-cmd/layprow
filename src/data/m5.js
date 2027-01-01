// Conteúdo M5 — sites próprios, defesa digital fictícia, ocorrências recorrentes,
// Correios interativos e a campanha de missões reconstruída.
// Tudo é abstrato e inventado: nenhuma técnica, serviço ou alvo do mundo real.

export const M5_VERSION = '0.5.0';

// ================= SITES PRÓPRIOS =================
// O jogador administra sites fictícios dentro da rede NÓS. Eles rendem dinheiro
// enquanto estão online, sofrem alertas de defesa e melhoram com upgrades.
export const OWN_SITES = [
  {
    id: 'loja', name: 'Lok3s Supply', host: 'loja.nos', glyph: '▣', color: '#7ee0ff',
    tagline: 'Sua vitrine de lotes selados',
    desc: 'Catálogo simples com os anúncios da sua loja. É a porta de entrada da sua renda na rede.',
    unlockRep: 0, incomePerHour: 20,
    contract: 'Rende cerca de R$ 20 por hora de jogo enquanto estiver online e com integridade acima de 50%.'
  },
  {
    id: 'nodulo', name: 'Nó 04', host: 'nodulo.nos', glyph: '◈', color: '#b06bff',
    tagline: 'Boletim independente do bairro',
    desc: 'Um site pequeno com notícias da Rua 9, avaliações de clientes e avisos da vizinhança.',
    unlockRep: 4, incomePerHour: 14,
    contract: 'Rende cerca de R$ 14 por hora de jogo. Desbloqueia com 4 de reputação (ou na missão do balcão).'
  },
  {
    id: 'radio', name: 'Rádio Rua 9', host: 'radio.nos', glyph: '◉', color: '#f6c453',
    tagline: 'A voz da quebrada, 24 horas',
    desc: 'Transmissão fictícia de música e recados do bairro. Atrai audiência, disputas e elogios.',
    unlockRep: 10, incomePerHour: 26,
    contract: 'Rende cerca de R$ 26 por hora de jogo. Desbloqueia com 10 de reputação (ou na missão da rádio).'
  }
];

export function ownSiteById(id) { return OWN_SITES.find(s => s.id === id) || null; }

// ================= REPUTAÇÃO / PROGRESSÃO =================
export const REP_LEVELS = [
  { level: 1, min: 0, label: 'INICIANTE' },
  { level: 2, min: 6, label: 'AUTÔNOMO' },
  { level: 3, min: 14, label: 'OPERADOR' },
  { level: 4, min: 26, label: 'REFERÊNCIA' },
  { level: 5, min: 40, label: 'LENDA DA RUA 9' }
];

export const REP_MAX = 100;

// ================= MELHORIAS DOS SITES =================
export const SITE_UPGRADES = [
  {
    id: 'escudo', name: 'Escudo de tráfego', price: 180,
    desc: 'Filtra picos de acesso simulados. Reduz o dano de botnets e evita quedas.'
  },
  {
    id: 'backup', name: 'Backup automático', price: 150,
    desc: 'Cópia local fictícia do site. Recupera integridade com o tempo e ajuda em vazamentos.'
  },
  {
    id: 'sensores', name: 'Sensores de acesso', price: 140,
    desc: 'Avisos antecipados de visitas estranhas. Ajuda a conter intrusões e disputas.'
  }
];

export function upgradeById(id) { return SITE_UPGRADES.find(u => u.id === id) || null; }

// ================= AMEAÇAS DE DEFESA (fictícias) =================
// Cada alerta tem opções abstratas com graus de resposta (best/ok/bad).
// O upgrade "counter" reduz o prejuízo quando o jogador escolhe a melhor resposta.
export const DEFENSE_THREATS = [
  {
    id: 'botnet', kind: 'botnet', title: 'Ataque de botnet fictícia', severity: 2,
    desc: 'Milhares de acessos simulados estão sobrecarregando o seu site.',
    damage: 16, downtimeMin: 25, repReward: 2, counter: 'escudo', bestOption: 'mitigar',
    options: [
      { id: 'mitigar', label: 'Ativar escudo e filtrar o tráfego', desc: 'Resposta direta: segura a maior parte da carga.', grade: 'best', result: 'O escudo absorveu o pico e o site voltou ao normal.' },
      { id: 'modo_leve', label: 'Colocar o site em modo leve', desc: 'Aceita lentidão temporária, mas evita queda total.', grade: 'ok', result: 'O site ficou lento, mas continuou no ar.' },
      { id: 'ignorar', label: 'Ignorar e seguir o dia', desc: 'Sem resposta, o site pode cair e perder reputação.', grade: 'bad', result: 'A carga derrubou o site e manchou a reputação.' }
    ],
    expireText: 'A botnet derrubou o site sem resposta.'
  },
  {
    id: 'intrusao', kind: 'intrusao', title: 'Tentativa de intrusão simulada', severity: 2,
    desc: 'Alguém está testando acessos ao painel do seu site na rede fictícia.',
    damage: 14, downtimeMin: 20, repReward: 2, counter: 'sensores', bestOption: 'bloquear',
    options: [
      { id: 'bloquear', label: 'Bloquear acessos suspeitos', desc: 'Fecha a porta e registra a tentativa.', grade: 'best', result: 'Os acessos foram bloqueados antes de qualquer dano.' },
      { id: 'reiniciar', label: 'Reiniciar o painel', desc: 'Resolve na hora, mas derruba o site por alguns minutos.', grade: 'ok', result: 'O painel reiniciou e o site ficou instável por um tempo.' },
      { id: 'ignorar', label: 'Deixar como está', desc: 'A visita indesejada pode mexer na página.', grade: 'bad', result: 'A intrusão simulada alterou partes do site.' }
    ],
    expireText: 'A tentativa de intrusão virou acesso indevido.'
  },
  {
    id: 'vazamento', kind: 'vazamento', title: 'Vazamento de dados fictício', severity: 3,
    desc: 'Um cadastro de teste do seu site apareceu num fórum inventado da cidade.',
    damage: 18, downtimeMin: 10, repReward: 3, counter: 'backup', bestOption: 'restaurar',
    options: [
      { id: 'restaurar', label: 'Restaurar backup e fechar o cadastro', desc: 'Volta a versão limpa e encerra o vazamento.', grade: 'best', result: 'O backup restaurou o site e o cadastro foi fechado.' },
      { id: 'avisar', label: 'Avisar clientes e trocar senhas', desc: 'Transparência ajuda, mas o site fica exposto por um tempo.', grade: 'ok', result: 'Os clientes foram avisados; a confiança oscilou.' },
      { id: 'ignorar', label: 'Não fazer nada', desc: 'O vazamento continua circulando e derruba a reputação.', grade: 'bad', result: 'O vazamento circulou e a reputação despencou.' }
    ],
    expireText: 'O vazamento fictício se espalhou sem resposta.'
  },
  {
    id: 'disputa', kind: 'disputa', title: 'Disputa digital com cliente', severity: 1,
    desc: 'Um cliente abriu uma reclamação pública sobre um pedido no fórum do bairro.',
    damage: 6, downtimeMin: 0, repReward: 1, counter: 'sensores', bestOption: 'responder',
    options: [
      { id: 'responder', label: 'Responder com transparência', desc: 'Explica o prazo e oferece solução.', grade: 'best', result: 'A resposta pública acalmou o cliente e rendeu reputação.' },
      { id: 'cupom', label: 'Enviar cupom de desconto', desc: 'Custa R$ 10, mas resolve rápido.', grade: 'ok', cost: 10, result: 'O cupom resolveu a reclamação, sem ganho de reputação.' },
      { id: 'ignorar', label: 'Ignorar a reclamação', desc: 'A reclamação esquenta e vira boato.', grade: 'bad', result: 'A reclamação virou boato e machucou a reputação.' }
    ],
    expireText: 'A disputa digital ficou sem resposta e virou boato.'
  },
  {
    id: 'desfiguracao', kind: 'desfiguracao', title: 'Página alterada por invasão simulada', severity: 3,
    desc: 'A página inicial do seu site foi trocada por uma mensagem falsa.',
    damage: 20, downtimeMin: 30, repReward: 3, counter: 'backup', bestOption: 'restaurar',
    options: [
      { id: 'restaurar', label: 'Restaurar a versão limpa', desc: 'Usa o backup para devolver a página original.', grade: 'best', result: 'A página original voltou e o site ficou estável.' },
      { id: 'recriar', label: 'Recriar a página do zero', desc: 'Custa R$ 20 e demora um pouco.', grade: 'ok', cost: 20, result: 'A página foi refeita, mas o site ficou instável.' },
      { id: 'ignorar', label: 'Deixar no ar assim', desc: 'Os visitantes veem a mensagem falsa.', grade: 'bad', result: 'A página falsa ficou no ar e afastou visitantes.' }
    ],
    expireText: 'A página alterada ficou no ar e derrubou a credibilidade do site.'
  }
];

export function threatById(id) { return DEFENSE_THREATS.find(t => t.id === id) || null; }

// ================= CORREIOS M5 =================
export const PACKAGING = [
  {
    id: 'envelope', name: 'Envelope discreto', fee: 0, maxPacks: 2, protection: 35,
    desc: 'Barato e simples, vai até 2 pacotes. Protege pouco contra incidentes.'
  },
  {
    id: 'caixa', name: 'Caixa padrão', fee: 6, maxPacks: 4, protection: 70,
    desc: 'Equilíbrio entre custo e proteção. Aceita até 4 pacotes.'
  },
  {
    id: 'reforcada', name: 'Caixa reforçada', fee: 14, maxPacks: 6, protection: 95,
    desc: 'Mais cara, porém muito mais segura. Aceita até 6 pacotes.'
  }
];

export function packagingById(id) { return PACKAGING.find(p => p.id === id) || PACKAGING[1]; }

export const CORREIOS_GLOVES_COUNTER_PRICE = 35;

export const CORREIOS_INCIDENTS = [
  {
    id: 'extravio', title: 'Extravio na triagem', desc: 'O pacote sumiu na esteira fictícia dos Correios.',
    choices: [
      { id: 'reenviar', label: 'Reenviar com nova embalagem', desc: 'Custa R$ 18 e recupera o cliente.', money: -18, rep: 1, outcome: 'resolvido', result: 'Novo envio preparado e cliente atendido.' },
      { id: 'investigar', label: 'Abrir investigação nos Correios', desc: 'Sem custo, mas leva alguns minutos e rende reputação neutra.', money: -6, rep: 0, outcome: 'resolvido', result: 'A investigação fictícia localizou o pacote.' },
      { id: 'perder', label: 'Registrar como perdido', desc: 'Sem custo, porém o cliente e a reputação sofrem.', money: 0, rep: -2, integrity: -4, outcome: 'perdido', result: 'O pedido foi dado como perdido e a reputação caiu.' }
    ]
  },
  {
    id: 'avaria', title: 'Avaria no transporte', desc: 'Uma caixa chegou amassada no centro de triagem fictício.',
    choices: [
      { id: 'reembolsar', label: 'Reembolsar o cliente', desc: 'Custa R$ 16 e preserva a reputação.', money: -16, rep: 1, outcome: 'resolvido', result: 'Cliente reembolsado e pedido encerrado.' },
      { id: 'cupom', label: 'Enviar cupom de desconto', desc: 'Custa R$ 8, reputação estável.', money: -8, rep: 0, outcome: 'resolvido', result: 'O cupom acalmou o cliente.' },
      { id: 'perder', label: 'Deixar o cliente sem resposta', desc: 'Prejuízo de reputação.', money: 0, rep: -2, integrity: -4, outcome: 'perdido', result: 'O cliente reclamou publicamente.' }
    ]
  },
  {
    id: 'atraso', title: 'Atraso na triagem', desc: 'A triagem fictícia ficou congestionada e o envio pode atrasar.',
    choices: [
      { id: 'priorizar', label: 'Pagar envio prioritário', desc: 'Custa R$ 12 e salva o prazo.', money: -12, rep: 1, outcome: 'resolvido', result: 'O envio foi priorizado e seguiu viagem.' },
      { id: 'avisar', label: 'Avisar o cliente do atraso', desc: 'Sem custo, reputação estável.', money: 0, rep: 0, outcome: 'resolvido', result: 'O cliente entendeu o atraso.' },
      { id: 'perder', label: 'Ignorar o atraso', desc: 'O cliente cancela e a reputação cai.', money: 0, rep: -2, integrity: -4, outcome: 'perdido', result: 'O cliente cancelou a compra.' }
    ]
  }
];

export function incidentDefById(id) { return CORREIOS_INCIDENTS.find(i => i.id === id) || CORREIOS_INCIDENTS[0]; }

export const TRACKING_STAGES = ['preparado', 'triagem', 'em rota', 'entregue'];

// ================= OCORRÊNCIAS RECORRENTES =================
// Eventos que exigem atenção mesmo durante outras atividades. Cada escolha
// altera dinheiro, calor, risco federal, reputação, integridade ou flags que
// influenciam ocorrências futuras. Ignorar aplica a consequência de expiração.
export const OCCURRENCES = [
  {
    id: 'oc_blitz', kind: 'policia', title: 'Blitz na Rua 9', severity: 2, windowMin: 35, weight: 3,
    requires: 'always',
    desc: 'Viaturas fecharam parte da avenida perto do apto 04. Quem passa com pacotes chama atenção.',
    choices: [
      { id: 'desviar', label: 'Desviar pela Rua 21', desc: 'Perde tempo, mas evita a revista.', effects: { heat: -4, flag: 'm5DesviouBlitz' }, result: 'Você contornou a blitz pela Rua 21. Calor −4.' },
      { id: 'encarar', label: 'Passar devagar e tranquilo', desc: 'Mantém a calma e a postura.', effects: { rep: 1 }, result: 'Você passou pela blitz sem chamar atenção. Calor estável, reputação +1.' },
      { id: 'acelerar', label: 'Acelerar e sumir', desc: 'Chama atenção da polícia e da fiscalização.', effects: { heat: 8, fedRisk: 2 }, result: 'A fuga chamou atenção: calor +8 e risco federal +2.' }
    ],
    expire: { effects: { heat: 4 }, text: 'A blitz fechou a rua e você perdeu tempo: calor +4.' }
  },
  {
    id: 'oc_fiscal', kind: 'federal', title: 'Fiscalização na triagem', severity: 2, windowMin: 45, weight: 2,
    requires: 'shippedOnce',
    desc: 'A fiscalização fictícia quer conferir os despachos recentes da sua loja.',
    choices: [
      { id: 'conferir', label: 'Conferir notas e seguir', desc: 'Tudo em ordem acalma a fiscalização.', effects: { fedRisk: -3, flag: 'm5ConferiuFiscal' }, result: 'Documentos conferidos: risco federal −3.' },
      { id: 'adiar', label: 'Adiar os despachos do dia', desc: 'Evita a fiscalização, mas clientes reclamam.', effects: { rep: -1 }, result: 'Você adiou os envios. Reputação −1.' },
      { id: 'ignorar', label: 'Ignorar a notificação', desc: 'A fiscalização marca sua loja.', effects: { fedRisk: 5 }, result: 'A fiscalização marcou sua loja: risco federal +5.' }
    ],
    expire: { effects: { fedRisk: 4 }, text: 'A fiscalização não foi atendida: risco federal +4.' }
  },
  {
    id: 'oc_cliente', kind: 'correios', title: 'Cliente reclamando no balcão', severity: 1, windowMin: 40, weight: 2,
    requires: 'listingCreated',
    desc: 'Um comprador diz que o pedido atrasou e quer uma resposta agora.',
    choices: [
      { id: 'reenvio', label: 'Oferecer reenvio', desc: 'Custa R$ 35 e agrada o cliente.', effects: { money: -35, rep: 2 }, result: 'Reenvio oferecido: reputação +2 e R$ 35 a menos no caixa.' },
      { id: 'explicar', label: 'Explicar o prazo com calma', desc: 'Sem custo.', effects: {}, result: 'O cliente entendeu o prazo. Tudo segue como antes.' },
      { id: 'ignorar', label: 'Ignorar a reclamação', desc: 'A fama da loja sofre.', effects: { rep: -2 }, result: 'O cliente saiu reclamando: reputação −2.' }
    ],
    expire: { effects: { rep: -1 }, text: 'O cliente desistiu de esperar: reputação −1.' }
  },
  {
    id: 'oc_rival', kind: 'rival', title: 'Corvina sondando sua loja', severity: 2, windowMin: 40, weight: 2,
    requires: 'ownSite',
    desc: 'A Corvina está bisbilhotando seus anúncios e testando a segurança dos seus sites.',
    choices: [
      { id: 'reforcar', label: 'Reforçar a defesa dos sites', desc: 'Custa R$ 25 e melhora a integridade.', effects: { money: -25, siteIntegrity: 8 }, result: 'Você reforçou os sites: integridade +8 e R$ 25 investidos.' },
      { id: 'contra', label: 'Responder com sobrecarga em site rival', desc: 'Rende dinheiro, mas esquenta o calor e atrai retaliação.', effects: { heat: 6, money: 60, flag: 'm5ContraRival' }, result: 'Você respondeu à altura: +R$ 60 e calor +6. A Corvina não vai esquecer.' },
      { id: 'ignorar', label: 'Deixar pra depois', desc: 'A Corvina mexe na sua vitrine.', effects: { siteIntegrity: { loja: -8 } }, result: 'A Corvina mexeu na sua vitrine: integridade −8.' }
    ],
    expire: { effects: { siteIntegrity: -10, rep: -1 }, text: 'A Corvina agiu sem resposta: integridade −10 e reputação −1.' }
  },
  {
    id: 'oc_retaliacao', kind: 'rival', title: 'Corvina contra-ataca', severity: 3, windowMin: 35, weight: 3,
    requires: 'm5ContraRival',
    desc: 'Depois da sua sobrecarga, a Corvina mirou os seus sites. A retaliação era esperada.',
    choices: [
      { id: 'defender', label: 'Defender os sites e registrar tudo', desc: 'Custa R$ 30 e preserva a integridade.', effects: { money: -30, rep: 1, flag: 'm5DefendeuRetaliacao' }, result: 'Você conteve o contra-ataque: reputação +1, custo de R$ 30.' },
      { id: 'expor', label: 'Expor a retaliação na rede NÓS', desc: 'Ganha apoio público e algum calor.', effects: { rep: 2, heat: 3 }, result: 'A rede NÓS comprou sua briga: reputação +2 e calor +3.' },
      { id: 'ignorar', label: 'Recuar e não responder', desc: 'Os sites apanham.', effects: { siteIntegrity: -12, rep: -1 }, result: 'Os sites ficaram expostos: integridade −12 e reputação −1.' }
    ],
    expire: { effects: { siteIntegrity: -14, rep: -1 }, text: 'A retaliação da Corvina derrubou a integridade dos sites: −14 e reputação −1.' }
  },
  {
    id: 'oc_fornecedor', kind: 'fornecedor', title: 'Lote preso na transportadora', severity: 1, windowMin: 40, weight: 1,
    requires: 'orderedSupplier',
    desc: 'O fornecedor avisa que um lote atrasou e pede paciência.',
    choices: [
      { id: 'cobrar', label: 'Cobrar desconto pelo atraso', desc: 'Rende um abatimento.', effects: { money: 20, rep: 1 }, result: 'O fornecedor deu R$ 20 de abatimento: reputação +1.' },
      { id: 'aguardar', label: 'Aguardar mais um pouco', desc: 'Sem custo.', effects: { flag: 'm5AguardouLote' }, result: 'Você decidiu aguardar o lote.' },
      { id: 'cancelar', label: 'Cancelar e recomprar em outro lugar', desc: 'Custa R$ 30.', effects: { money: -30, rep: -1 }, result: 'Você cancelou o lote: R$ 30 e reputação −1.' }
    ],
    expire: { effects: { rep: -1 }, text: 'O lote atrasou sem resposta: reputação −1.' }
  },
  {
    id: 'oc_iris', kind: 'campanha', title: 'Íris cobrando postura', severity: 1, windowMin: 45, weight: 1,
    requires: 'repliedIris',
    desc: 'Íris quer saber se você está pronto para os próximos contratos.',
    choices: [
      { id: 'alinhar', label: 'Manter o combinado', desc: 'Palavra dada é palavra cumprida.', effects: { rep: 1, flag: 'm5IrisAlinhada' }, result: 'Íris anotou o compromisso: reputação +1.' },
      { id: 'negociar', label: 'Negociar um adiantamento', desc: 'Rende R$ 30 e mantém a parceria.', effects: { money: 30, rep: 1 }, result: 'Íris adiantou R$ 30: reputação +1.' },
      { id: 'cortar', label: 'Cortar contato', desc: 'Íris não gosta e a rede comenta.', effects: { rep: -1, flag: 'm5IrisCortada' }, result: 'Você cortou Íris: reputação −1.' }
    ],
    expire: { effects: { rep: -2 }, text: 'Íris cobrou o silêncio: reputação −2.' }
  },
  {
    id: 'oc_nara', kind: 'campanha', title: 'Nara quer entrevista', severity: 1, windowMin: 45, weight: 1,
    requires: 'checkedFeed',
    desc: 'Nara, do feed da NÓS, quer ouvir sua versão sobre o bairro.',
    choices: [
      { id: 'falar', label: 'Dar entrevista à Nara', desc: 'Ganha reputação e alguma exposição.', effects: { rep: 2, heat: 2 }, result: 'A entrevista repercutiu: reputação +2 e calor +2.' },
      { id: 'recusar', label: 'Recusar com educação', desc: 'Sem consequências.', effects: { flag: 'm5RecusouNara' }, result: 'Nara aceitou a recusa.' },
      { id: 'vazar', label: 'Contar o que sabe da Corvina', desc: 'A cidade comenta e a Corvina reage.', effects: { rep: 1, heat: 4, flag: 'm5NaraVazou' }, result: 'A denúncia rendeu reputação +1 e calor +4.' }
    ],
    expire: { effects: { rep: -1 }, text: 'Nara publicou sem a sua versão: reputação −1.' }
  },
  {
    id: 'oc_disputa', kind: 'defesa', title: 'Disputa digital sobre sua loja', severity: 2, windowMin: 40, weight: 2,
    requires: 'listingCreated',
    desc: 'Um perfil anônimo questiona a procedência dos seus lotes no fórum local.',
    choices: [
      { id: 'responder', label: 'Responder com transparência', desc: 'Defende a loja em público.', effects: { rep: 2, flag: 'm5DisputeResolved' }, result: 'A resposta pública encerrou a disputa: reputação +2.' },
      { id: 'mediacao', label: 'Pedir mediação do fórum', desc: 'Custa R$ 15 e resolve com calma.', effects: { money: -15, rep: 1, flag: 'm5DisputeResolved' }, result: 'A mediação encerrou a disputa: reputação +1 e R$ 15.' },
      { id: 'ignorar', label: 'Ignorar a acusação', desc: 'O boato se espalha.', effects: { rep: -2, siteIntegrity: -4 }, result: 'O boato se espalhou: reputação −2 e integridade −4.' }
    ],
    expire: { effects: { rep: -1, siteIntegrity: -4 }, text: 'A disputa ficou sem resposta: reputação −1 e integridade −4.' }
  },
  {
    id: 'oc_energia', kind: 'sistema', title: 'Queda de energia na quadra', severity: 1, windowMin: 30, weight: 1,
    requires: 'ownSite',
    desc: 'A energia da quadra caiu. Os sites próprios podem ficar instáveis.',
    choices: [
      { id: 'gerador', label: 'Ligar o gerador alugado', desc: 'Custa R$ 20 e mantém tudo online.', effects: { money: -20, rep: 1 }, result: 'O gerador segurou os sites: R$ 20 e reputação +1.' },
      { id: 'esperar', label: 'Esperar a energia voltar', desc: 'Os sites perdem integridade.', effects: { siteIntegrity: -5 }, result: 'Os sites oscilaram: integridade −5.' }
    ],
    expire: { effects: { siteIntegrity: -5 }, text: 'A energia demorou a voltar: integridade −5.' }
  }
];

export function occurrenceById(id) { return OCCURRENCES.find(o => o.id === id) || null; }

// ================= MISSÕES RECONSTRUÍDAS =================
// Cada missão tem contexto, motivo, objetivo, passos verificáveis, recompensa e consequência.
export const MISSIONS = [
  {
    id: 'm1_giro', chapter: 1, title: 'Primeiro giro', tag: 'CAPÍTULO 1',
    context: 'O aluguel venceu e Íris só paga por entrega concluída. O bairro está de olho em quem some.',
    motive: 'Provar que você consegue fechar o contrato sem chamar a polícia e sem atrasar.',
    objective: 'Prepare um lote no app Encomendas e conclua uma entrega no ponto marcado da Rua 9.',
    steps: [
      { id: 'packed', label: 'Preparar um lote no app Encomendas', check: 'packedOnce', hint: 'VANTA → Encomendas → Preparar lote' },
      { id: 'delivered', label: 'Concluir uma entrega na rua', check: 'deliveredOnce', hint: 'Aceite uma oferta e siga até o marcador verde' }
    ],
    reward: { money: 160, rep: 3, text: 'R$ 160 e +3 de reputação' },
    consequence: 'Se a entrega expirar ou você ignorar o contrato, o calor sobe e Íris cobra explicações.'
  },
  {
    id: 'm2_balcao', chapter: 2, title: 'Balcão dos Correios', tag: 'CAPÍTULO 2',
    context: 'Sua vitrine precisa girar. Os Correios do bairro são o único ponto de despacho e a triagem anda atenta.',
    motive: 'Transformar pacotes em renda e abrir espaço para os seus próprios sites na rede.',
    objective: 'Publique um anúncio na Minha Loja e despache um pedido com embalagem adequada e luvas.',
    steps: [
      { id: 'listing', label: 'Publicar um anúncio na Minha Loja', check: 'listingCreated', hint: 'VANTA → Minha Loja → publicar com foto' },
      { id: 'dispatch', label: 'Despachar um pedido nos Correios', check: 'dispatchDone', hint: 'Vá aos Correios (Quadra 2) e atenda no balcão' }
    ],
    reward: { money: 200, rep: 4, unlockSite: 'nodulo', text: 'R$ 200, +4 de reputação e o site Nó 04 desbloqueado' },
    consequence: 'Pedidos esquecidos expiram, derrubam vendas e mancham sua reputação.'
  },
  {
    id: 'm3_escudo', chapter: 3, title: 'Seu nome na rede', tag: 'CAPÍTULO 3',
    context: 'Com o Nó 04 no ar, gente estranha começou a testar seus acessos. Alertas de defesa fictícios viraram rotina.',
    motive: 'Proteger a renda dos sites e aprender a responder alertas antes que virem prejuízo.',
    objective: 'Abra o app Segurança, resolva um alerta de defesa e instale uma melhoria em qualquer site.',
    steps: [
      { id: 'defense', label: 'Resolver um alerta de defesa', check: 'defenseResolved>=1', hint: 'VANTA → Segurança (ou botão de alerta no HUD)' },
      { id: 'upgrade', label: 'Instalar uma melhoria em um site', check: 'hasUpgrade', hint: 'VANTA → Segurança → Melhorias' }
    ],
    reward: { money: 220, rep: 5, text: 'R$ 220 e +5 de reputação' },
    consequence: 'Alertas ignorados derrubam integridade, geram downtime e perdem reputação.'
  },
  {
    id: 'm4_rotina', chapter: 4, title: 'Rotina de operação', tag: 'CAPÍTULO 4',
    context: 'Os eventos do bairro não esperam. Polícia, fiscalização, clientes e rivais disputam sua atenção enquanto você trabalha.',
    motive: 'Manter os sites online e a reputação em alta para destravar a Rádio Rua 9.',
    objective: 'Resolva 3 eventos recorrentes, mantenha um site com integridade em 60% ou mais e instale o Backup automático.',
    steps: [
      { id: 'events', label: 'Resolver 3 eventos recorrentes', check: 'occResolved>=3', hint: 'Botão de alerta no HUD ou app Diário' },
      { id: 'integrity', label: 'Manter um site com integridade ≥ 60%', check: 'siteIntegrityMax>=60', hint: 'Defenda os sites e use Backup automático' },
      { id: 'backup', label: 'Instalar o Backup automático em um site', check: 'hasUpgrade:backup', hint: 'VANTA → Segurança → Melhorias' }
    ],
    reward: { money: 350, rep: 6, text: 'R$ 350 e +6 de reputação' },
    consequence: 'Eventos vencidos aplicam consequências sozinhos: calor, risco federal, dinheiro ou reputação.'
  },
  {
    id: 'm5_radio', chapter: 5, title: 'Rádio Rua 9 no ar', tag: 'CAPÍTULO 5',
    context: 'A Rádio Rua 9 é o último site que falta. Ela dá voz ao bairro — e atrai disputas públicas.',
    motive: 'Colocar a rádio no ar e atravessar uma disputa digital sem perder a reputação.',
    objective: 'Desbloqueie a Rádio Rua 9 e resolva uma disputa digital.',
    steps: [
      { id: 'radio', label: 'Desbloquear a Rádio Rua 9', check: 'site:radio:unlocked', hint: 'Reputação 10 ou recompensa da missão anterior' },
      { id: 'dispute', label: 'Resolver uma disputa digital', check: 'm5DisputeResolved', hint: 'Evento "Disputa digital" ou alerta de defesa' }
    ],
    reward: { money: 500, rep: 8, text: 'R$ 500 e +8 de reputação' },
    consequence: 'Sem resposta, a disputa vira boato e derruba a reputação e a integridade do site.'
  },
  {
    id: 'm6_estavel', chapter: 6, title: 'Operação estável', tag: 'CAPÍTULO 6',
    context: 'Três sites, uma loja e uma rádio. O bairro inteiro acompanha o que você faz — e o que deixa de fazer.',
    motive: 'Fechar o ciclo do M5 com a operação de pé, os sites online e caixa para o próximo mês.',
    objective: 'Coloque os 3 sites no ar, resolva 5 eventos recorrentes e acumule R$ 2.500.',
    steps: [
      { id: 'sites', label: 'Desbloquear os 3 sites próprios', check: 'allSitesUnlocked', hint: 'Lok3s Supply, Nó 04 e Rádio Rua 9' },
      { id: 'events', label: 'Resolver 5 eventos recorrentes', check: 'occResolved>=5', hint: 'Fique atento ao botão de alerta' },
      { id: 'cash', label: 'Acumular R$ 2.500 em caixa', check: 'money>=2500', hint: 'Entregas, vendas e renda dos sites' }
    ],
    reward: { money: 800, rep: 10, text: 'R$ 800 e +10 de reputação' },
    consequence: 'Se os sites caírem ou os eventos acumularem, a operação perde fôlego e os ganhos param.'
  }
];

export function missionById(id) { return MISSIONS.find(m => m.id === id) || null; }
