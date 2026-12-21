// Sistema de arquivos fictício do VANTA — dados puros, sem DOM.
const FILES = {
  'leia-me.txt': `Bem-vindo ao VANTA OS.

Este é o seu ambiente. Tudo aqui é local e inventado.
Nenhum comando sai deste computador.

Digite "help" para ver os comandos.
Digite "ls" para listar os arquivos.`,
  'notas': {
    'primeiro_contato.txt': `ÍRIS VALEN — primeira conversa

Ela não usa o nome verdadeiro. Ninguém usa.
O contrato 12 é uma entrega selada no ponto da rua 9.
Não abra o pacote. Não pergunte o que tem dentro.
Não chegue atrasado.

Ela disse que paga em três dias.
Eu disse que preciso de dois.

Ela riu. Achei que era um bom sinal.`,
    'regras_da_casa.txt': `REGRAS DESTE APARTAMENTO

1. Nada de nomes reais no terminal.
2. O aluguel vence todo dia 1.
3. Se a rua estiver estranha, use o farol do sedan.
4. Não confie em alguém que só fala por texto.
5. Durma. A cidade não fica mais gentil de madrugada.`,
    'contatos.txt': `CONTATOS

Íris Valen ......... intermediária (mensageiro)
Célio ................ mecânico, oficina da zona 2
Nara ................. jornalista da rede NÓS
Corvina .............. organização rival (evitar)
`
  },
  'projetos': {
    'blackline.md': `# BLACKLINE

Um nome para o que eu faço entre a noite e o dia.
Não é uma empresa. Não é um trabalho. É uma linha.

O plano era simples:
- juntar o suficiente para sumir
- não deixar rastro
- não dever nada a ninguém

O plano continua simples. O problema é todo o resto.

TODO:
[x] montar o terminal
[ ] pagar o aluguel
[ ] aceitar o contrato 12
[ ] descobrir quem está falando com a Corvina
[ ] preparar lotes no app Encomendas
[ ] comprar nós VPN no mercado NÓS
`,
    'vanta_atalhos.txt': `ATALHOS DO VANTA (usuário lok3s)

E abre o computador no jogo.
No terminal:
  help        lista comandos
  ls          lista arquivos
  cd <dir>    entra em pasta
  cat <arq>   lê arquivo
  open <app>  abre um app (ex.: open encomendas)
  wallet      saldo e aluguel
  net         abre a rede NÓS (net vazio | net corvina | net meridiano)
  status      saldo, calor, estoque, VPN
  save        salva a campanha
  theme       alterna o tema do terminal
  exit        desliga o VANTA

Janelas do VANTA: arraste a barra de título, o canto inferior direito
para redimensionar, ou use o botão □ / toque duplo para maximizar.

Fora do computador:
  WASD      andar          SHIFT  correr
  ESPAÇO    pular          E      interagir / entrar e sair do carro
  ESC       pausa          F      faróis do carro
  Q / R     setas          H      buzina
`
  },
  'diario': {
    '01.txt': `DIA 1

O apartamento ainda cheira a tinta.
A janela dá para uma rua que não dorme.
O computador liga. A rede local responde.
A porta agora dá direto para a calçada — sem corredor, sem espera.

Amanhã eu decido se isso é uma vida ou uma espera.
`
  }
};

export function rootFS() { return FILES; }

export function isDir(node) { return !!node && typeof node === 'object' && !Array.isArray(node) && !('content' in node); }

export function normalizePath(path) {
  const parts = [];
  for (const p of String(path || '/').split('/')) {
    if (!p || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return '/' + parts.join('/');
}

export function resolvePath(cwd, path) {
  if (!path) return normalizePath(cwd);
  if (path.startsWith('/')) return normalizePath(path);
  if (path === '~') return '/home/lok3s';
  if (path.startsWith('~/')) return normalizePath('/home/lok3s/' + path.slice(2));
  return normalizePath(cwd + '/' + path);
}

// O root lógico do jogador é /home/lok3s; mapeamos para FILES.
export function fsRoot() { return FILES; }

export function getNode(path) {
  const norm = normalizePath(path);
  if (norm === '/' || norm === '/home' || norm === '/home/lok3s') return FILES;
  let node = FILES;
  const parts = norm.split('/').filter(Boolean);
  if (parts[0] === 'home' && parts[1] === 'lok3s') parts.splice(0, 2);
  for (const p of parts) {
    if (!isDir(node) || !(p in node)) return null;
    node = node[p];
  }
  // folhas são guardadas como texto puro; expomos sempre a forma { content } para quem lê
  return typeof node === 'string' ? { content: node } : node;
}

export function listDir(path) {
  const node = getNode(path);
  if (!isDir(node)) return null;
  return Object.keys(node).sort((a, b) => {
    const da = isDir(node[a]), db = isDir(node[b]);
    if (da !== db) return da ? -1 : 1;
    return a.localeCompare(b, 'pt-BR');
  });
}

export function readFile(path) {
  const node = getNode(path);
  if (!node || isDir(node)) return null;
  return node.content;
}

export function fileTree() {
  function walk(node, prefix, out) {
    const keys = Object.keys(node).sort();
    keys.forEach((k, i) => {
      const last = i === keys.length - 1;
      out.push(prefix + (last ? '└─ ' : '├─ ') + k + (isDir(node[k]) ? '/' : ''));
      if (isDir(node[k])) walk(node[k], prefix + (last ? '   ' : '│  '), out);
    });
  }
  const out = ['/home/lok3s/'];
  walk(FILES, '', out);
  return out.join('\n');
}

export function completePath(cwd, fragment) {
  const norm = resolvePath(cwd, fragment || '');
  const idx = norm.lastIndexOf('/');
  const dir = idx <= 0 ? '/' : norm.slice(0, idx);
  const base = norm.slice(idx + 1);
  const names = listDir(dir) || [];
  const hits = names.filter(n => n.startsWith(base));
  if (!hits.length) return null;
  const full = (dir === '/' ? '' : dir) + '/' + hits[0];
  const node = getNode(full);
  return { path: full, dir: isDir(node), hits };
}
