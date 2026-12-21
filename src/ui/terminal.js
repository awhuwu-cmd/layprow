// Terminal do VANTA: interpretador de comandos fictício com histórico, autocomplete e temas.
// Nenhum comando executa qualquer ação fora deste estado de jogo simulado.
import { listDir, readFile, fileTree, completePath, resolvePath, normalizePath, getNode, isDir } from '../data/fs.js';
import { escapeHtml, formatMoney } from '../core/ui.js';

const APP_ALIASES = {
  terminal: 'terminal', term: 'terminal',
  arquivos: 'files', files: 'files', arquivo: 'files',
  mensagens: 'messages', mensageiro: 'messages', msg: 'messages',
  carteira: 'wallet', wallet: 'wallet',
  monitor: 'monitor',
  diario: 'journal', journal: 'journal', notas: 'journal',
  ajustes: 'settings', settings: 'settings',
  encomendas: 'orders', orders: 'orders', pedidos: 'orders', entregas: 'orders',
  fornecedores: 'suppliers', suppliers: 'suppliers', fornecedor: 'suppliers',
  loja: 'store', store: 'store', minha_loja: 'store',
  cameras: 'cameras', 'câmeras': 'cameras', camera: 'cameras', central: 'cameras',
  navegador: 'browser', browser: 'browser', net: 'browser', nos: 'browser', 'nós': 'browser'
};

const RIVAL_TABS = ['vazio', 'corvina', 'meridiano', 'atlas', 'loja'];

const THEMES = {
  ciano: '#7ee0ff',
  roxo: '#c08cff',
  ambar: '#f6c453',
  verde: '#8dffb0'
};

const HELP = {
  help: 'lista os comandos disponíveis',
  ls: 'lista arquivos e pastas (ls [caminho])',
  cd: 'entra em uma pasta (cd <caminho>)',
  pwd: 'mostra a pasta atual',
  cat: 'mostra o conteúdo de um arquivo (cat <arquivo>)',
  tree: 'desenha a árvore de arquivos',
  whoami: 'mostra a sessão atual',
  date: 'mostra data e hora do jogo',
  clear: 'limpa a tela',
  open: 'abre um app do VANTA (open terminal|arquivos|mensagens|carteira|encomendas|fornecedores|loja|cameras|monitor|diario|ajustes|navegador)',
  fornecedores: 'abre o app Fornecedores (lotes de insumo)',
  loja: 'abre o app Minha Loja (anúncios, fotos e pedidos)',
  cameras: 'abre a Central de Câmeras (desligar câmeras de rota)',
  banco: 'abre o Banco Atlas no navegador (expurgo de registros)',
  wallet: 'saldo e extrato; "wallet pagar" quita o aluguel',
  net: 'abre a rede NÓS (net feed | net mercado | net loja | net atlas | net vazio | net corvina | net meridiano)',
  status: 'mostra calor/procurado, fome, risco federal, estoque, VPN, câmeras e entrega ativa',
  monitor: 'abre o monitor do sistema',
  diario: 'abre o diário e o objetivo atual',
  note: 'anota um lembrete no diário (note <texto>)',
  theme: 'troca a cor do terminal (theme ciano|roxo|ambar|verde)',
  save: 'salva a campanha',
  history: 'mostra os comandos já digitados',
  echo: 'repete o texto',
  vanta: 'mostra a assinatura do sistema',
  man: 'ajuda sobre um comando (man <comando>)',
  exit: 'desliga o computador'
};

const COMMANDS = Object.keys(HELP).concat(['vanta', 'sudo', 'net']).filter((v, i, a) => a.indexOf(v) === i).sort();

function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
  return out;
}

function shortPath(cwd) {
  if (cwd === '/home/lok3s') return '~';
  if (cwd.startsWith('/home/lok3s/')) return '~' + cwd.slice('/home/lok3s'.length);
  return cwd || '/';
}

export class Terminal {
  constructor(opts) {
    this.state = opts.state;
    this.audio = opts.audio || null;
    this.actions = opts.actions || {};
    this.cwd = '/home/lok3s';
    this.history = [];
    this.hIndex = 0;
    this.theme = 'ciano';
    this.accent = THEMES.ciano;
    this.root = null;
    this.out = null;
    this.input = null;
    this.promptEl = null;
  }

  mount(container) {
    const root = this.root = document.createElement('div');
    root.className = 'term';
    root.innerHTML =
      '<div class="term-out"></div>' +
      '<div class="term-chips">' +
        '<button data-cmd="help" type="button">help</button>' +
        '<button data-cmd="ls" type="button">ls</button>' +
        '<button data-cmd="cat projetos/blackline.md" type="button">cat blackline.md</button>' +
        '<button data-cmd="net" type="button">net</button>' +
        '<button data-cmd="wallet" type="button">wallet</button>' +
        '<button data-cmd="save" type="button">save</button>' +
        '<button data-cmd="theme" type="button">theme</button>' +
        '<button data-cmd="exit" type="button">exit</button>' +
      '</div>' +
      '<div class="term-in"><span class="term-prompt"></span><input type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Comando do terminal"></div>';
    container.appendChild(root);
    container.style.overflow = 'hidden';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    root.style.flex = '1';
    root.style.minHeight = '0';
    this.out = root.querySelector('.term-out');
    this.input = root.querySelector('.term-in input');
    this.promptEl = root.querySelector('.term-prompt');
    this._updatePrompt();

    root.querySelector('.term-chips').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cmd]');
      if (!b) return;
      if (this.audio) this.audio.uiClick();
      this.exec(b.dataset.cmd);
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const line = this.input.value;
        this.input.value = '';
        this.exec(line);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.hIndex > 0) { this.hIndex--; this.input.value = this.history[this.hIndex] || ''; }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (this.hIndex < this.history.length - 1) { this.hIndex++; this.input.value = this.history[this.hIndex] || ''; }
        else { this.hIndex = this.history.length; this.input.value = ''; }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this._autocomplete();
      } else if (e.key.length === 1 || e.key === 'Backspace') {
        if (this.audio) this.audio.terminalKey();
      }
    });

    this._banner();
    return this;
  }

  focus() {
    if (this.input) { try { this.input.focus({ preventScroll: true }); } catch (e) { this.input.focus(); } }
  }

  destroy() { this.root = null; this.out = null; this.input = null; }

  // ---------- saída ----------
  _line(html, cls) {
    if (!this.out) return;
    const d = document.createElement('div');
    if (cls) d.className = cls;
    d.innerHTML = html;
    this.out.appendChild(d);
    this.out.scrollTop = this.out.scrollHeight;
  }

  _text(s, cls) {
    for (const line of String(s).split('\n')) this._line(line ? escapeHtml(line) : '&nbsp;', cls);
  }

  _ok(s) { this._line(escapeHtml(s), 'ok'); }
  _err(s) { this._line(escapeHtml(s), 'err'); }
  _dim(s) { this._line(escapeHtml(s), 'dim'); }

  _banner() {
    this._line('<span class="pur">VANTA OS 1.0.0</span> · terminal local · sessão lok3s');
    this._line('<span class="dim">rede local · nó 04 · tudo aqui é simulado e inventado</span>');
    this._line('<span class="dim">digite</span> help <span class="dim">para ver os comandos, ou use os botões abaixo.</span>');
    this._line('&nbsp;');
  }

  _updatePrompt() {
    if (this.promptEl) this.promptEl.innerHTML = '<span style="color:' + this.accent + '">lok3s@vanta</span>:<span class="dim">' + escapeHtml(shortPath(this.cwd)) + '</span>$&nbsp;';
  }

  setTheme(name) {
    if (!THEMES[name]) return false;
    this.theme = name; this.accent = THEMES[name];
    this._updatePrompt();
    return true;
  }

  _echo(cmd) {
    if (!cmd) return;
    this._line('<span style="color:' + this.accent + '">❯</span> <span class="cmd">' + escapeHtml(cmd) + '</span>');
  }

  // ---------- autocomplete ----------
  _autocomplete() {
    const val = this.input.value;
    if (!val.trim()) return;
    const endsSpace = /\s$/.test(val);
    const tokens = val.trim().split(/\s+/);
    if (tokens.length === 1 && !endsSpace) {
      const hits = COMMANDS.filter(c => c.startsWith(tokens[0].toLowerCase()));
      this._applyCompletion(hits, val, tokens[0]);
      return;
    }
    const cmd = tokens[0].toLowerCase();
    if (cmd === 'open') {
      const frag = endsSpace ? '' : tokens[tokens.length - 1];
      const names = Object.keys(APP_ALIASES).filter(n => n.startsWith(frag.toLowerCase()));
      if (!names.length) return;
      if (names.length === 1) this.input.value = 'open ' + names[0];
      else this._dim(names.join('  '));
      return;
    }
    if (cmd === 'theme') {
      const frag = endsSpace ? '' : tokens[tokens.length - 1];
      const names = Object.keys(THEMES).filter(n => n.startsWith(frag.toLowerCase()));
      if (names.length === 1) this.input.value = 'theme ' + names[0];
      else if (names.length > 1) this._dim(names.join('  '));
      return;
    }
    if (['cd', 'ls', 'cat', 'man'].includes(cmd)) {
      const frag = endsSpace ? '' : tokens[tokens.length - 1];
      if (cmd === 'man') {
        const hits = COMMANDS.filter(c => c.startsWith(frag.toLowerCase()));
        if (hits.length === 1) this.input.value = 'man ' + hits[0];
        return;
      }
      const res = completePath(this.cwd, frag);
      if (!res) return;
      if (res.hits.length === 1) {
        let tail = res.path;
        if (res.path.startsWith('/home/lok3s')) tail = '~' + res.path.slice('/home/lok3s'.length);
        else if (!res.dir && res.path.startsWith(this.cwd === '/' ? '/' : this.cwd + '/')) tail = res.path.slice(this.cwd.length + 1);
        this.input.value = tokens[0] + ' ' + tail + (res.dir ? '/' : '');
      } else {
        this._dim(res.hits.join('  '));
      }
    }
  }

  _applyCompletion(hits, val, fragment) {
    if (!hits.length) return;
    if (hits.length === 1) { this.input.value = hits[0] + ' '; return; }
    // completa o prefixo comum
    let common = hits[0];
    for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
    if (common.length > fragment.length) this.input.value = common;
    this._dim(hits.join('  '));
  }

  // ---------- execução ----------
  exec(rawLine) {
    const line = String(rawLine == null ? '' : rawLine).trim();
    if (!line) return { ok: true };
    if (this.history[this.history.length - 1] !== line) this.history.push(line);
    if (this.history.length > 60) this.history.shift();
    this.hIndex = this.history.length;
    this._echo(line);
    const args = tokenize(line);
    const cmd = (args.shift() || '').toLowerCase();
    const a = args;
    let res = { ok: true };

    switch (cmd) {
      case 'help': {
        this._line('<span class="ok">Comandos</span> <span class="dim">(TAB completa, ↑/↓ histórico)</span>');
        for (const c of COMMANDS) this._line('  <span style="color:' + this.accent + '">' + c.padEnd(9) + '</span> <span class="dim">' + escapeHtml(HELP[c] || '') + '</span>');
        this._line('&nbsp;');
        this._dim('Teclas fora do terminal: E interage · ESPAÇO pula · ESC pausa · no carro: F faróis, Q/R setas, H buzina, SHIFT freio.');
        break;
      }
      case 'man': {
        const c = (a[0] || '').toLowerCase();
        if (!c) this._err('uso: man <comando>');
        else if (!HELP[c]) this._err('sem manual para "' + c + '"');
        else { this._line('<span class="ok">' + c + '</span> — ' + escapeHtml(HELP[c])); }
        break;
      }
      case 'ls': {
        const target = resolvePath(this.cwd, a[0] || '.');
        const node = getNode(target);
        if (!node) { this._err('ls: não existe: ' + target); res.ok = false; break; }
        if (!isDir(node)) { this._line(escapeHtml(target.split('/').pop())); break; }
        const names = listDir(target) || [];
        if (!names.length) { this._dim('(vazio)'); break; }
        const html = names.map(n => isDir(node[n])
          ? '<span style="color:' + this.accent + '">' + escapeHtml(n) + '/</span>'
          : escapeHtml(n)).join('&nbsp;&nbsp;&nbsp;');
        this._line(html);
        break;
      }
      case 'cd': {
        const target = resolvePath(this.cwd, a[0] || '~');
        const node = getNode(target);
        if (!node) { this._err('cd: pasta não encontrada: ' + target); res.ok = false; break; }
        if (!isDir(node)) { this._err('cd: não é uma pasta: ' + target); res.ok = false; break; }
        this.cwd = target;
        this._updatePrompt();
        break;
      }
      case 'pwd': this._line(escapeHtml(this.cwd)); break;
      case 'cat': {
        if (!a[0]) { this._err('uso: cat <arquivo>'); res.ok = false; break; }
        const target = resolvePath(this.cwd, a[0]);
        const node = getNode(target);
        if (!node) { this._err('cat: arquivo não encontrado: ' + a[0]); res.ok = false; break; }
        if (isDir(node)) { this._err('cat: "' + a[0] + '" é uma pasta'); res.ok = false; break; }
        this._text(node.content, '');
        break;
      }
      case 'tree': this._text(fileTree(), ''); break;
      case 'whoami': this._line('lok3s <span class="dim">(usuário local · sessão sem rede externa)</span>'); break;
      case 'date': this._line(escapeHtml('Dia ' + this.state.data.time.day + ' · ' + this.state.clock())); break;
      case 'clear': if (this.out) this.out.innerHTML = ''; break;
      case 'echo': this._line(escapeHtml(a.join(' '))); break;
      case 'history': {
        this.history.forEach((h, i) => this._line('<span class="dim">' + String(i + 1).padStart(2, ' ') + '</span>  ' + escapeHtml(h)));
        break;
      }
      case 'sudo': this._err('lok3s não está na lista de administradores. Este computador é seu, mas o VANTA não confia em ninguém.'); break;
      case 'vanta': {
        ofVanta(this);
        break;
      }
      case 'open': {
        const key = (a[0] || '').toLowerCase();
        if (key === 'banco' || key === 'atlas') {
          if (this.actions.open) this.actions.open('browser', { tab: 'atlas' });
          this._dim('abrindo navegador · atlas…');
          break;
        }
        const app = APP_ALIASES[key];
        if (!app) { this._err('open: app desconhecido. Tente: ' + Object.keys(APP_ALIASES).slice(0, 12).join(', ') + '…'); res.ok = false; break; }
        if (this.actions.open) this.actions.open(app);
        this._dim('abrindo ' + app + '…');
        break;
      }
      case 'fornecedores':
        if (this.actions.open) this.actions.open('suppliers');
        this._dim('abrindo fornecedores…');
        break;
      case 'loja':
        if (this.actions.open) this.actions.open('store');
        this._dim('abrindo minha loja…');
        break;
      case 'cameras':
        if (this.actions.open) this.actions.open('cameras');
        this._dim('abrindo central de câmeras…');
        break;
      case 'banco':
        if (this.actions.open) this.actions.open('browser', { tab: 'atlas' });
        this._dim('abrindo banco atlas…');
        break;
      case 'wallet': {
        if ((a[0] || '').toLowerCase() === 'pagar') {
          const r = this.state.payRent();
          if (r.ok) { this._ok('Aluguel de R$ 320 pago. Apartamento 04 em dia.'); res.ok = true; }
          else { this._err('wallet: ' + r.reason); res.ok = false; }
          break;
        }
        const d = this.state.data;
        this._line('Saldo: <span style="color:#f6c453">' + escapeHtml(formatMoney(d.player.money)) + '</span>');
        for (const t of d.transactions.slice(0, 4)) {
          const sign = t.amount < 0 ? '-' : '+';
          this._line('  <span class="dim">' + escapeHtml(new Date(t.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })) + '</span>  ' + sign + escapeHtml(formatMoney(Math.abs(t.amount))) + '  <span class="dim">' + escapeHtml(t.label) + '</span>');
        }
        this._dim('Dica: "wallet pagar" quita o aluguel; "open carteira" abre o app.');
        break;
      }
      case 'net': {
        const sub = (a[0] || '').toLowerCase();
        let tab = 'feed';
        if (sub === 'mercado' || sub === 'market') tab = 'market';
        else if (sub === 'banco' || sub === 'atlas') tab = 'atlas';
        else if (sub === 'loja' || sub === 'bairro') tab = 'loja';
        else if (RIVAL_TABS.includes(sub)) tab = sub;
        else if (sub && sub !== 'feed' && sub !== 'inicio' && sub !== 'início') {
          this._err('net: use feed, mercado, loja, atlas, vazio, corvina ou meridiano');
          res.ok = false;
          break;
        }
        if (this.actions.open) this.actions.open('browser', { tab });
        this._dim('abrindo rede NÓS · ' + tab + '…');
        break;
      }
      case 'status': {
        const d = this.state.data;
        const lvl = this.state.wantedLevel();
        const a2 = d.deliveries.active;
        this._line('<span class="ok">CALOR</span> ' + Math.round(d.heat || 0) + '% · procurado nível ' + lvl +
          ' · <span class="ok">SALDO</span> ' + escapeHtml(formatMoney(d.player.money)));
        this._line('<span class="dim">insumos:</span> ' + d.stock.insumos + '  <span class="dim">pacotes:</span> ' + d.stock.pacotes +
          '  <span class="dim">qualidade:</span> ' + Math.round(this.state.avgQuality()) + '%' +
          '  <span class="dim">VPN:</span> ' + this.state.vpnCapacity() + ' nó(s) (−' + Math.round(this.state.vpnMitigation() * 100) + '% rastreio)');
        if (a2) this._line('<span class="warn">entrega ativa:</span> ' + escapeHtml(a2.client) + ' · ' + a2.need + ' pacote(s) · expira em ' + Math.max(0, Math.ceil(a2.expiresAt - d.time.minutes)) + ' min');
        else this._dim('nenhuma entrega ativa · use "open encomendas"');
        {
          const hunger = Math.max(0, Math.min(100, Math.round(Number(d.hunger) || 0)));
          const fedRisk = Math.round(Number(d.fedRisk) || 0);
          const stage = this.state.fedStage();
          const recs = this.state.activeRecords().length;
          const off = this.state.camerasOffCount();
          const sup = this.state.pendingSupplierOrders().length;
          this._line('<span class="ok">FOME</span> ' + (100 - hunger) + '% (' + escapeHtml(this.state.hungerLabel()) + ')' +
            ' · <span class="ok">FEDERAL</span> ' + fedRisk + '%' + (stage > 0 ? ' (' + escapeHtml(this.state.fedStageLabel()) + ')' : '') +
            ' · registros: ' + recs + ' · câmeras: ' + (6 - off) + '/6 ligadas · fornecedores: ' + sup + ' em rota');
        }
        break;
      }
      case 'monitor': if (this.actions.open) this.actions.open('monitor'); break;
      case 'diario': if (this.actions.open) this.actions.open('journal'); break;
      case 'note': {
        const text = a.join(' ').trim();
        if (!text) { this._err('uso: note <texto>'); res.ok = false; break; }
        this.state.addNote(text);
        this._ok('Nota salva no diário.');
        break;
      }
      case 'theme': {
        let name = (a[0] || '').toLowerCase();
        name = name.normalize ? name.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : name;
        if (!name) {
          const keys = Object.keys(THEMES);
          name = keys[(keys.indexOf(this.theme) + 1) % keys.length];
        }
        if (!this.setTheme(name)) { this._err('theme: use ciano, roxo, ambar ou verde'); res.ok = false; break; }
        this._ok('Tema do terminal: ' + this.theme + '.');
        if (this.actions.theme) this.actions.theme(this.theme);
        break;
      }
      case 'save': {
        const p = this.actions.save ? this.actions.save(false) : null;
        if (p && p.then) {
          p.then((ok) => { if (ok) this._ok('Campanha salva.'); else this._err('Falha ao salvar.'); });
        } else this._ok('Campanha salva.');
        break;
      }
      case 'exit':
        this._dim('desligando o VANTA…');
        if (this.actions.close) this.actions.close();
        break;
      default:
        this._err(cmd + ': comando não encontrado. Digite "help".');
        res.ok = false;
    }
    if (this.out) this.out.scrollTop = this.out.scrollHeight;
    return res;
  }
}

function ofVanta(term) {
  const accent = term.accent;
  const art = [
    '    /\\        /\\        /\\    ',
    '   /  \\      /  \\      /  \\   ',
    '  / /\\ \\    / /\\ \\    / /\\ \\  ',
    ' /_/  \\_\\  /_/  \\_\\  /_/  \\_\\ '
  ];
  term._line('<span style="color:' + accent + '">' + art[0] + '</span>');
  term._line('<span style="color:' + accent + '">' + art[1] + '</span>');
  term._line('<span style="color:' + accent + '">' + art[2] + '</span>');
  term._line('<span style="color:' + accent + '">' + art[3] + '</span>');
  term._line('<span class="dim">VETKA</span> · <span class="pur">VANTA OS 1.0.0</span>');
  term._line('<span class="dim">usuário:</span> lok3s   <span class="dim">rede:</span> nó 04   <span class="dim">hora:</span> ' + term.state.clock());
  term._line('<span class="dim">sistema de arquivos fictício · nada sai desta máquina</span>');
}
