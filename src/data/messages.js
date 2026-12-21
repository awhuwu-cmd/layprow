// Conteúdo narrativo fictício — mensagens, rede NÓS, mercado abstrato.
import { VPN_CATALOG } from './network.js';
export function initialThreads() {
  return [
    {
      id: 'iris', name: 'Íris Valen', role: 'intermediária', color: '#c9a6ff', unread: 1,
      messages: [
        { from: 'them', text: 'Você sumiu por três dias.', at: '22:04' },
        { from: 'them', text: 'O contrato 12 continua de pé. Cliente quer entrega selada no ponto da rua 9.', at: '22:04' },
        { from: 'them', text: 'Nada de perguntas. Aceita ou recusa — mas responde.', at: '22:05' }
      ],
      replies: [
        { label: 'Aceito o contrato.', text: 'Aceito o contrato.', response: 'Ponto da rua 9, 23h40. Não se atrase.', flag: 'acceptedContract' },
        { label: 'Preciso de mais detalhes.', text: 'Preciso de mais detalhes.', response: 'Detalhe é o que você recebe depois. Antes, é só uma caixa.', flag: 'askedIris' },
        { label: 'Agora não.', text: 'Agora não.', response: 'Entendido. A porta continua aberta. Por enquanto.', flag: 'declinedIris' }
      ]
    },
    {
      id: 'celio', name: 'Célio', role: 'mecânico · zona 2', color: '#7ee0ff', unread: 1,
      messages: [
        { from: 'them', text: 'O sedan tá pronto. Freio novo, farol trocado, óleo no lugar.', at: '19:12' },
        { from: 'them', text: 'Deixei na vaga em frente. A chave tá no contato. Não me bata com ele.', at: '19:13' }
      ],
      replies: [
        { label: 'Valeu, Célio.', text: 'Valeu, Célio.', response: 'Tranquilo. Se ouvir barulho no eixo, me chama.', flag: 'thankedCelio' },
        { label: 'Quanto ficou?', text: 'Quanto ficou?', response: 'Já tá pago. Depois você me deve um favor, não dinheiro.', flag: 'askedCelio' }
      ]
    },
    {
      id: 'nara', name: 'Nara', role: 'jornalista · rede NÓS', color: '#f6c453', unread: 0,
      messages: [
        { from: 'them', text: 'Você apareceu no feed da NÓS. O pessoal da zona 4 está falando do seu nome.', at: '20:47' },
        { from: 'them', text: 'A Corvina está comprando silêncio. Cuidado com quem você atende.', at: '20:48' }
      ],
      replies: [
        { label: 'Quem te contou?', text: 'Quem te contou?', response: 'Uma fonte que gosta de viver. Não force a sorte.', flag: 'askedNara' },
        { label: 'Obrigado pelo aviso.', text: 'Obrigado pelo aviso.', response: 'Não é aviso. É uma dívida. Um dia eu cobro.', flag: 'thankedNara' }
      ]
    }
  ];
}

export const FEED_POSTS = [
  {
    id: 'post_rua9', author: 'ponto_nove', tag: 'ZONA 2', time: 'há 12 min',
    title: 'Movimento estranho na rua 9',
    body: 'Três carros parados perto do antigo posto. Ninguém desce. Se você tem entrega marcada ali hoje, repense a rota.'
  },
  {
    id: 'post_corvina', author: 'olho_aberto', tag: 'CORVINA', time: 'há 40 min',
    title: 'A Corvina trocou de gerente?',
    body: 'Dizem que a linha antiga caiu. A nova gente não negocia: compra. Se te oferecerem proteção, leia o contrato duas vezes.'
  },
  {
    id: 'post_vanTA', author: 'vanta_mod', tag: 'SISTEMA', time: 'há 2 h',
    title: 'Atualização 0.9.4 do VANTA',
    body: 'O terminal ganhou autocomplete com TAB. A carteira agora registra cada movimento. O monitor mente menos.'
  },
  {
    id: 'post_mercado', author: 'feira_livre', tag: 'MERCADO', time: 'há 3 h',
    title: 'Lote de contratos selados',
    body: 'A feira abriu três vagas para entrega na zona 4. Reputação acima de 12. Pagamento em créditos, prazo de 48 h.'
  }
];

export const MARKET_ITEMS = [
  {
    id: 'frag_codigo', name: 'Fragmento de código — compressão', price: 180,
    desc: 'Rotina antiga de compressão de pacotes. Funciona. Ninguém sabe quem escreveu.'
  },
  {
    id: 'chave_servidor', name: 'Chave de servidor compartilhado', price: 420,
    desc: 'Acesso a um nó da rede NÓS por 30 dias. Sem garantia, sem reembolso.'
  },
  {
    id: 'licenca_forum', name: 'Licença de fórum privado', price: 90,
    desc: 'Um espaço só seu na rede. Serve para combinar entregas sem plateia.'
  },
  {
    id: 'radio_pirata', name: 'Rádio pirata — frequência morta', price: 240,
    desc: 'Uma frequência que ninguém monitora. Toca o que você quiser. Ou nada.'
  },
  ...VPN_CATALOG
];

export function initialFeedState() {
  return { followed: {}, reacted: {}, myPosts: [] };
}
