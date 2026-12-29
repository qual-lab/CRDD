// リポジトリの外への書込み（作成・変更・移動・削除）を、道具の実行前に止める。
// 許可するのは、リポジトリの中と、このリポジトリ用の記憶フォルダーだけ。
// 読み取れるのは、コマンドの字面と、そこから直接起動する .crdd-tmp のスクリプトまで。
// プログラムが内部で決める書込み先は分からないため、隔離の代わりにはならない。
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
export const MEMORY = join(CONFIG, 'projects', ROOT.replace(/[^A-Za-z0-9]/g, '-'), 'memory');
const WIN = process.platform === 'win32';
const UNKNOWN = '\u0002'; // 実行するまで分からない値
const DOLLAR = '\u0001'; // 展開しない $

class Denied extends Error {}
const deny = (target, why) => {
  throw new Denied(`${why}: ${target.replaceAll(UNKNOWN, '…').replaceAll(DOLLAR, '$')}`);
};

// ---- 書込み先の判定 ----

function real(path) {
  // まだない場所は、いちばん近い既存の親の実体で判定する（リンクで外へ出る場合を含む）。
  let head = path;
  let tail = '';
  while (!existsSync(head) && dirname(head) !== head) {
    tail = join(basename(head), tail);
    head = dirname(head);
  }
  try {
    return join(realpathSync.native(head), tail);
  } catch {
    return path;
  }
}
const fold = (path) => (WIN ? path.toLowerCase() : path);
function inside(path, base) {
  const [p, b] = [fold(resolve(real(path))), fold(resolve(real(base)))];
  return p === b || p.startsWith(b + sep);
}

/** 書込み先を1つ調べる。外なら止める。 */
function target(raw, cwd) {
  let path = raw.replaceAll(DOLLAR, '$').trim();
  if (!path) return;
  if (/^(\/dev\/(null|stdout|stderr|tty|fd\/\d+)|nul|\$null)$/i.test(path)) return;
  if (/^(env|variable|function|alias):/i.test(path)) return;
  if (path.startsWith(UNKNOWN)) deny(raw, '書込み先を読み取れません。行き先を直接書いてください');
  if (/^[A-Za-z][A-Za-z]+:/.test(path)) deny(raw, 'リポジトリの外への書込みです');
  if (path === '~' || /^~[\\/]/.test(path)) path = homedir() + path.slice(1);
  else if (path.startsWith('~')) deny(raw, 'リポジトリの外への書込みです');
  if (WIN) {
    if (/^\/[A-Za-z](\/|$)/.test(path)) path = `${path[1]}:/${path.slice(3)}`;
    else if (/^[\\/]/.test(path)) deny(raw, 'リポジトリの外への書込みです');
    else if (/^[A-Za-z]:(?![\\/])/.test(path)) deny(raw, '書込み先を読み取れません');
  }
  const absolute = WIN ? /^[A-Za-z]:/.test(path) : path.startsWith('/');
  if (!absolute && cwd === null) deny(raw, '今いるフォルダーを読み取れないため、相対の書込み先を確かめられません');
  // ワイルドカードより後ろは、そこまでの親で判定する。
  const full = resolve(cwd ?? ROOT, path.replace(/[*?[][^\\/]*$/, 'x'));
  if (!inside(full, ROOT) && !inside(full, MEMORY)) deny(raw, 'リポジトリの外への書込みです');
  return full;
}

// ---- シェルの読み取り ----

/** 単語・区切り・出力先・ヒアドキュメントへ分ける。 */
function lex(src, ps) {
  const out = [];
  const waiting = [];
  let word = null;
  let i = 0;
  const add = (s) => {
    word = (word ?? '') + s;
  };
  const end = () => {
    if (word !== null) out.push({ t: 'word', v: word });
    word = null;
  };
  /** $( … ) の中身。閉じ括弧の次へ進める。 */
  const nested = () => {
    let depth = 1;
    let quote = '';
    const from = i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === quote) quote = '';
        else if (c === '\\' && quote === '"' && !ps) i++;
      } else if (c === "'" || c === '"') quote = c;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) break;
    }
    const body = src.slice(from, i);
    i++;
    out.push({ t: 'sub', v: body });
    return /^\s*pwd\s*$/i.test(body) ? '$PWD' : UNKNOWN;
  };
  while (i < src.length) {
    const c = src[i];
    const rest = src.slice(i, i + 3);
    if (ps && /^@['"]\r?\n?/.test(rest) && word === null) {
      const q = src[i + 1];
      const stop = src.indexOf(`\n${q}@`, i + 2);
      const body = src.slice(i + 2, stop < 0 ? src.length : stop);
      add(q === "'" ? body.replaceAll('$', DOLLAR) : body);
      i = stop < 0 ? src.length : stop + 3;
    } else if (c === "'") {
      const stop = src.indexOf("'", i + 1);
      add(src.slice(i + 1, stop < 0 ? src.length : stop).replaceAll('$', DOLLAR));
      i = stop < 0 ? src.length : stop + 1;
    } else if (c === '"') {
      add('');
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === (ps ? '`' : '\\') && i + 1 < src.length) {
          const n = src[i + 1];
          if (ps || '$`"\\\n'.includes(n)) add(n === '$' ? DOLLAR : n === '\n' ? '' : n);
          else add(`\\${n}`);
          i += 2;
        } else if (src[i] === '$' && src[i + 1] === '(') {
          i += 2;
          add(nested());
        } else add(src[i++]);
      }
      i++;
    } else if (c === (ps ? '`' : '\\')) {
      const n = src[i + 1] ?? '';
      if (n === '\r') i++;
      else if (n !== '\n') add(n === '$' ? DOLLAR : n);
      i += 2;
    } else if (!ps && c === '`') {
      const stop = src.indexOf('`', i + 1);
      out.push({ t: 'sub', v: src.slice(i + 1, stop < 0 ? src.length : stop) });
      add(UNKNOWN);
      i = stop < 0 ? src.length : stop + 1;
    } else if (c === '$' && src[i + 1] === '(') {
      i += 2;
      add(nested());
    } else if (c === '$' && src[i + 1] === '{') {
      const stop = src.indexOf('}', i);
      add(src.slice(i, stop < 0 ? src.length : stop + 1));
      i = stop < 0 ? src.length : stop + 1;
    } else if (ps && c === '<' && src[i + 1] === '#') {
      const stop = src.indexOf('#>', i);
      i = stop < 0 ? src.length : stop + 2;
    } else if (c === '#' && word === null) {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (c === '\n') {
      end();
      out.push({ t: 'op', v: '\n' });
      i++;
      while (waiting.length) {
        const doc = waiting.shift();
        const lines = [];
        while (i < src.length) {
          const stop = src.indexOf('\n', i);
          const line = src.slice(i, stop < 0 ? src.length : stop);
          i = stop < 0 ? src.length : stop + 1;
          if ((doc.tabs ? line.replace(/^\t+/, '') : line).replace(/\r$/, '') === doc.tag) break;
          lines.push(line);
        }
        doc.token.v = lines.join('\n');
      }
    } else if (/\s/.test(c)) {
      end();
      i++;
    } else if (!ps && src.startsWith('<<<', i)) {
      end();
      i += 3;
    } else if (!ps && src.startsWith('<<', i)) {
      end();
      const m = /^<<(-?)\s*(['"]?)([^\s'"<>|;&()]+)\2/.exec(src.slice(i));
      if (!m) {
        i += 2;
        continue;
      }
      const token = { t: 'doc', v: '' };
      out.push(token);
      waiting.push({ tag: m[3].replace(/^\\/, ''), tabs: Boolean(m[1]), token });
      i += m[0].length;
    } else if (c === '>' || (c === '&' && src[i + 1] === '>')) {
      if (word !== null && !/^(\d|\*)$/.test(word)) end();
      word = null;
      i += c === '&' ? 2 : 1;
      while (src[i] === '>' || src[i] === '|') i++;
      const dup = /^&(\d|-)/.exec(src.slice(i, i + 2));
      if (dup) i += 2;
      else if (src[i] === '(') continue;
      else {
        if (src[i] === '&') i++;
        out.push({ t: 'to' });
      }
    } else if (/[;|&(){}]/.test(c) || (ps && c === ',')) {
      // {a,b} や ${…} の一部は単語のまま扱う。
      if (!ps && (c === '{' || c === '}') && (word !== null || !/[\s]/.test(src[i + 1] ?? ' '))) {
        add(c);
        i++;
        continue;
      }
      end();
      out.push({ t: 'op', v: c });
      i++;
    } else if (c === '<') {
      end();
      i++;
    } else {
      add(c);
      i++;
    }
  }
  end();
  return out;
}

const TEMP = process.env.TEMP || process.env.TMPDIR || '/tmp';
const KNOWN = {
  HOME: homedir(),
  USERPROFILE: homedir(),
  TEMP,
  TMP: TEMP,
  TMPDIR: TEMP,
  LOCALAPPDATA: process.env.LOCALAPPDATA,
  APPDATA: process.env.APPDATA,
  CLAUDE_PROJECT_DIR: ROOT,
  null: '$null',
};

/** 変数を、分かる値へ置き換える。値が複数あれば全部を返す。 */
function expand(word, vars, cwd) {
  let found = [word];
  const pattern = /\$(?:env:)?(?:\{(?:env:)?(\w+)([^}]*)\}|(\w+)|([@*?#!$]))/i;
  for (let n = 0; n < 20 && found.some((w) => pattern.test(w)); n++) {
    found = found.flatMap((w) => {
      const m = pattern.exec(w);
      if (!m) return [w];
      const name = m[1] ?? m[3];
      let values = [UNKNOWN];
      if (name && !m[2]) {
        const key = vars.has(name) ? name : name.toUpperCase();
        if (/^pwd$/i.test(name)) values = [cwd ?? UNKNOWN];
        else if (vars.has(key)) values = vars.get(key);
        else if (KNOWN[name] ?? KNOWN[key]) values = [KNOWN[name] ?? KNOWN[key]];
      }
      return values.map((v) => w.slice(0, m.index) + v.replaceAll('$', DOLLAR) + w.slice(m.index + m[0].length));
    });
    if (found.length > 200) return [UNKNOWN];
  }
  return found;
}

const SKIP = new Set('do then else elif if while until time sudo command exec builtin nohup ! & .'.split(' '));
const PS_WRITE = {
  'remove-item': 'all', ri: 'all', rd: 'all', del: 'all', erase: 'all', 'clear-content': 'all', clc: 'all',
  'new-item': 'all', ni: 'all', md: 'all', 'move-item': 'all', mi: 'all', move: 'all', 'rename-item': 'first', rni: 'first', ren: 'first',
  'set-content': 'first', 'add-content': 'first', ac: 'first', 'out-file': 'first', 'tee-object': 'first',
  'export-csv': 'first', 'export-clixml': 'first', 'set-itemproperty': 'first', 'new-itemproperty': 'first', 'remove-itemproperty': 'first',
  'set-acl': 'first', 'copy-item': 'last', copy: 'last', cpi: 'last', 'expand-archive': 'last', 'compress-archive': 'last',
  'invoke-webrequest': 'none', iwr: 'none', 'invoke-restmethod': 'none', irm: 'none', 'start-bitstransfer': 'last',
};
const PS_PATH = /^-(path|literalpath|lp|pspath|destination|destinationpath|dest|filepath|outfile|redirectstandardoutput|redirectstandarderror)$/i;
const PS_SOURCE = /^(copy-item|copy|cpi|expand-archive|compress-archive|start-bitstransfer)$/;
const PS_VALUE = /^-(value|encoding|itemtype|type|filter|include|exclude|name|newname|target|erroraction|ea|uri|method|headers|body|inputobject|argumentlist|depth|width|delimiter|propertytype|source|credential|stream)$/i;

/** シェルの1まとまりを調べる。 */
export function shell(src, cwd, ps, vars = new Map(), depth = 0) {
  if (depth > 6) return cwd;
  const tokens = lex(src, ps);
  if (ps) for (const m of src.matchAll(/::(?:WriteAll|AppendAll|Create|GetTemp|Delete)\w*\([^)]*\)/g)) code(m[0].replace('Delete(', 'remove('), cwd, cwd);
  let words = [];
  let docs = [];
  let subs = [];
  let looping = null;
  let previous = cwd;
  const outer = [];
  const flush = () => {
    const [w, d] = [words, docs];
    for (const s of subs) shell(s, cwd, ps, new Map(vars), depth + 1);
    words = [];
    docs = [];
    subs = [];
    if (!w.length && !d.length) return;
    const before = cwd;
    cwd = !ps && w[0] === 'cd' && w[1] === '-' ? previous : simple(w, d, cwd, ps, vars, depth);
    if (cwd !== before) previous = before;
  };
  for (let n = 0; n < tokens.length; n++) {
    const token = tokens[n];
    if (token.t === 'word') words.push(token.v);
    else if (token.t === 'sub') subs.push(token.v);
    else if (token.t === 'doc') docs.push(token);
    else if (token.t === 'to') {
      while (tokens[n + 1]?.t === 'sub') subs.push(tokens[++n].v);
      const to = tokens[++n];
      if (to?.t === 'word') for (const p of expand(to.v, vars, cwd)) target(p, cwd);
    } else if (ps && token.v === ',') continue;
    else if (ps && token.v === '(' && /^foreach$/i.test(words.at(-1) ?? '')) {
      looping = words.length;
    } else if (looping !== null && token.v === ')') {
      const [name, , ...values] = words.slice(looping);
      if (name) vars.set(name.replace('$', ''), values.flatMap((v) => expand(v, vars, cwd)));
      words = [];
      looping = null;
    } else {
      flush();
      // ( … ) の中の移動は、外へ残らない。
      if (!ps && token.v === '(') outer.push(cwd);
      else if (!ps && token.v === ')' && outer.length) cwd = outer.pop();
    }
  }
  flush();
  return cwd;
}

function simple(raw, docs, cwd, ps, vars, depth) {
  let words = [...raw];
  // 代入
  if (ps && /^\$[\w:]+$/.test(words[0] ?? '') && words[1] === '=') {
    const name = words[0].replace(/^\$(env:)?/i, '');
    const values = words.slice(2);
    const literal = values.every((v) => !/^[A-Za-z]+-[A-Za-z]+$|^\[/.test(v));
    vars.set(name, literal && values.length ? values.flatMap((v) => expand(v, vars, cwd)) : [UNKNOWN]);
    words = words.slice(2);
  }
  for (;;) {
    const set = !ps && /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(words[0] ?? '');
    if (set) vars.set(set[1], expand(set[2], vars, cwd));
    else if (/^(export|local|readonly|declare)$/.test(words[0] ?? '')) {
      words.shift();
      continue;
    } else if (words[0] === 'timeout') {
      words = words.slice(1).filter((w, i, all) => !(all.slice(0, i + 1).every((x) => /^-|^\d/.test(x))));
      continue;
    } else if (words[0] === 'env' || words[0] === 'xargs' || words[0] === 'nice') {
      words.shift();
      while (/^-/.test(words[0] ?? '')) words.splice(0, /^-[InPLdu]$/.test(words[0]) ? 2 : 1);
      continue;
    } else if (!SKIP.has(words[0])) break;
    words.shift();
  }
  if (words[0] === 'for') {
    if (words[2] === 'in') vars.set(words[1], words.slice(3).flatMap((v) => expand(v, vars, cwd)));
    return cwd;
  }
  if (!words.length) return cwd;
  const args = words.slice(1).flatMap((w) => expand(w, vars, cwd));
  const name = basename((expand(words[0], vars, cwd)[0] ?? '').replaceAll('\\', '/')).replace(/\.exe$/i, '');
  const plain = args.filter((a) => !a.startsWith('-'));
  const write = (list) => {
    for (const a of list) if (a !== undefined) target(a, cwd);
  };
  const after = (...flags) =>
    args.flatMap((a, i) => {
      if (flags.includes(a)) return [args[i + 1]];
      const long = flags.find((f) => f.startsWith('--') && a.startsWith(`${f}=`));
      return long ? [a.slice(long.length + 1)] : [];
    });
  const lower = name.toLowerCase();

  // 移動
  if (/^(cd|chdir|pushd|set-location|sl|push-location)$/.test(lower)) {
    const to = plain[0];
    if (to === undefined) return lower === 'cd' && !args.length && !ps ? homedir() : args[0] === '-' ? null : cwd;
    if (to.includes(UNKNOWN)) return null;
    let path = to.replaceAll(DOLLAR, '$').replace(/^~(?=$|[\\/])/, homedir());
    if (WIN) {
      if (/^\/[A-Za-z](\/|$)/.test(path)) path = `${path[1]}:/${path.slice(3)}`;
      else if (path === '/tmp' || path.startsWith('/tmp/')) path = TEMP + path.slice(4);
    }
    return cwd === null && !/^([A-Za-z]:|\/)/.test(path) ? null : resolve(cwd ?? ROOT, path);
  }
  if (/^(popd|pop-location)$/.test(lower)) return null;

  // 別のシェル・処理系
  if (/^(bash|sh|zsh|dash|eval|powershell|pwsh|cmd|invoke-expression|iex)$/.test(lower)) {
    const other = /^(powershell|pwsh|invoke-expression|iex)$/.test(lower);
    const at = args.findIndex((a) => /^(-l?c|-command|\/c)$/i.test(a));
    if (/^(eval|iex|invoke-expression)$/.test(lower)) shell(args.join(' '), cwd, other, new Map(vars), depth + 1);
    else if (at >= 0) shell((other || lower === 'cmd' ? args.slice(at + 1).join(' ') : args[at + 1]) ?? '', cwd, other || lower === 'cmd', new Map(vars), depth + 1);
    else script(plain, cwd, depth, other);
    for (const d of docs) shell(d.v, cwd, other, new Map(vars), depth + 1);
    return cwd;
  }
  if (/^(node|python3?|py|tsx|bun|deno)$/.test(lower)) {
    const inline = after('-e', '--eval', '-c', '-p', '-pe');
    for (const text of [...docs.map((d) => d.v), ...inline]) if (text) code(text.replaceAll(DOLLAR, '$'), cwd, cwd, /^py/.test(lower));
    if (!inline.length && !docs.length) script(plain, cwd, depth, ps);
    return cwd;
  }

  if (ps) {
    const mode = PS_WRITE[lower] ?? ({ rm: 'all', rmdir: 'all', mkdir: 'all', mv: 'all', sc: 'first', tee: 'first', cp: 'last' })[lower];
    if (!mode) return cwd;
    const positional = [];
    for (let i = 0; i < args.length; i++) {
      if (PS_PATH.test(args[i])) {
        // 写し元は読むだけなので調べない。
        const source = PS_SOURCE.test(lower) && /^-(path|literalpath|lp|pspath)$/i.test(args[i]);
        while (args[i + 1] !== undefined && !args[i + 1].startsWith('-')) if (!source) target(args[++i], cwd); else i++;
      } else if (PS_VALUE.test(args[i])) i++;
      else if (!args[i].startsWith('-')) positional.push(args[i]);
    }
    if (mode === 'all') write(positional);
    if (mode === 'first') write(positional.slice(0, 1));
    if (mode === 'last' && positional.length > 1) write(positional.slice(-1));
    return cwd;
  }

  switch (lower) {
    case 'rm': case 'rmdir': case 'mkdir': case 'touch': case 'tee': case 'mv': case 'truncate': case 'shred': case 'unlink':
    case 'chmod': case 'chown': case 'mkfifo':
      write(plain);
      write(after('-t', '--target-directory'));
      break;
    case 'cp': case 'ln': case 'install': case 'rsync': case 'scp':
      write(after('-t', '--target-directory'));
      if (!after('-t', '--target-directory').length) write(plain.slice(-1));
      break;
    case 'mktemp':
      if (!plain.length && !after('-p', '--tmpdir').length) deny('mktemp', '既定の行き先がリポジトリの外です');
      write([...plain, ...after('-p', '--tmpdir')]);
      break;
    case 'sed': case 'perl':
      if (args.some((a) => /^-\w*i|^--in-place/.test(a))) {
        const given = args.some((a) => /^-\w*e$|^--expression|^-f$/.test(a));
        const files = args.filter((a, i) => !a.startsWith('-') && !/^-\w*[ef]$/.test(args[i - 1] ?? ''));
        write(given ? files : files.slice(1));
      }
      break;
    case 'dd':
      write(args.filter((a) => a.startsWith('of=')).map((a) => a.slice(3)));
      break;
    case 'curl':
      write(after('-o', '--output', '--output-dir', '-D', '--dump-header', '-c', '--cookie-jar'));
      if (args.some((a) => /^-\w*O$|^--remote-name$/.test(a))) target('.', cwd);
      break;
    case 'wget':
      write(after('-O', '--output-document', '-P', '--directory-prefix', '-o'));
      if (!after('-O', '--output-document', '-P', '--directory-prefix').length) target('.', cwd);
      break;
    case 'unzip':
      if (!args.some((a) => /^-[lpt]/.test(a))) write(after('-d').length ? after('-d') : ['.']);
      break;
    case 'tar': {
      const how = args[0] ?? '';
      if (/x/.test(how) || args.includes('--extract')) write(after('-C', '--directory').length ? after('-C', '--directory') : ['.']);
      if (/c/.test(how) && plain.length) write([/^-/.test(how) ? plain[0] : plain[1]]);
      break;
    }
    case 'find':
      if (args.some((a) => /^-(delete|fprint|exec|execdir|ok)$/.test(a)) && /-delete|\b(rm|mv|touch|chmod|sed|rmdir|truncate)\b/.test(args.join(' ')))
        write(args.slice(0, args.findIndex((a) => a.startsWith('-'))));
      break;
    case 'git': {
      let i = 0;
      let at = cwd;
      while (args[i]?.startsWith('-')) {
        if (args[i] === '-C') at = args[i + 1]?.includes(UNKNOWN) ? null : resolve(cwd ?? ROOT, (args[i + 1] ?? '.').replace(/^\/([A-Za-z])(?=\/|$)/, WIN ? '$1:' : '/$1'));
        i += /^(-C|-c)$/.test(args[i]) ? 2 : 1;
      }
      const verb = args[i];
      const more = args.slice(i + 1);
      const free = more.filter((a, k) => !a.startsWith('-') && !/^(-b|-B|--branch|--depth|-o|--reason)$/.test(more[k - 1] ?? ''));
      if (verb === 'clone') target(free[1] ?? '.', at);
      else if (verb === 'init') target(free[0] ?? '.', at);
      else if (verb === 'worktree' && /^(add|remove|move)$/.test(free[0])) for (const p of free.slice(1, free[0] === 'move' ? 3 : 2)) target(p, at);
      else if (verb === 'config' && more.some((a) => /^--(global|system)$/.test(a)) && !more.some((a) => /^(--get|--list|-l|get|list)/.test(a)) && free.length > 1)
        deny('git config --global', 'リポジトリの外の設定を変えます');
      else if (/^(add|am|apply|checkout|cherry-pick|clean|commit|merge|mv|pull|rebase|reset|restore|revert|rm|stash|switch)$/.test(verb ?? '')) target('.', at);
      break;
    }
    case 'npm': case 'pnpm': case 'yarn':
      if (/^(i|install|add|uninstall|remove|rm|link|update)$/.test(plain[0] ?? '') && args.some((a) => /^(-g|--global)$/.test(a)))
        deny(`${lower} -g`, 'リポジトリの外へ入れる操作です');
      break;
  }
  return cwd;
}

/** 使い捨てのスクリプトを直接起動するときは、中身も調べる。 */
function script(plain, cwd, depth, ps) {
  const file = plain.find((a) => /\.(m?[jt]sx?|cjs|py|sh|ps1)$/i.test(a));
  if (!file || cwd === null || file.includes(UNKNOWN)) return;
  const path = resolve(cwd, WIN ? file.replace(/^\/([A-Za-z])(?=\/)/, '$1:') : file);
  if (!inside(path, join(ROOT, '.crdd-tmp')) || !existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  if (/\.(sh|ps1)$/i.test(path)) {
    const given = plain.slice(plain.indexOf(file) + 1);
    const vars = new Map([['0', [path]], ...given.map((v, i) => [String(i + 1), [v]])]);
    shell(text, cwd, ps && /\.ps1$/i.test(path), vars, depth + 1);
  } else code(text, cwd, dirname(path), /\.py$/i.test(path));
}

/** JavaScript・Python・.NET の書込みのうち、行き先が字面で分かるものを調べる。 */
function code(text, cwd, here, python = false) {
  const names = new Map();
  for (const m of text.matchAll(/(?:^|[\s;,(])(\w+)\s*=\s*r?(['"`])([^'"`\n]*)\2(?!\s*[+%])/g)) names.set(m[1], m[3]);
  const value = `(?:r?(['"\`])([^'"\`\\n]*)\\1|(\\w+)(?=\\s*[,)]))`;
  const read = (m, at) => (m[at] === undefined ? names.get(m[at + 1]) : m[at]);
  const see = (path) => {
    if (path === undefined) return;
    // 処理系の中の / は、シェルと違って今のドライブの根を指す。
    const rooted = WIN && /^\/(?!dev\/)/.test(path) ? ROOT.slice(0, 2) + path : path;
    target(rooted.replaceAll('\\\\', '\\').replace(/\$\{.*/, UNKNOWN), cwd);
  };
  const temp = /\btmpdir\s*\(\s*\)|\bgettempdir\s*\(|\bGetTemp(?:Path|FileName)\b|\btempfile\.\w+\((?![^)\n]*\bdir\s*=)/.exec(text);
  if (temp) deny(temp[0], '一時フォルダー（リポジトリの外）を使います');
  const first = 'writeFile|writeFileSync|appendFile|appendFileSync|mkdir|mkdirSync|mkdtemp|mkdtempSync|rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync|createWriteStream|truncateSync|makedirs|remove|removedirs|rmtree|WriteAllText|WriteAllLines|WriteAllBytes|AppendAllText|CreateDirectory|CreateText';
  for (const m of text.matchAll(new RegExp(`\\b(?:${first})\\(\\s*${value}`, 'g'))) see(read(m, 2));
  const second = 'cp|cpSync|copyFile|copyFileSync|rename|renameSync|copy|copy2|copytree|copyfile|move|replace|symlinkSync';
  for (const m of text.matchAll(new RegExp(`\\b(?:fs|os|shutil|promises)\\.(?:${second})\\([^,\\n]*,\\s*${value}`, 'g'))) see(read(m, 2));
  for (const m of text.matchAll(new RegExp(`\\bopen(?:Sync)?\\(\\s*${value}\\s*,\\s*(?:mode\\s*=\\s*)?['"][^'"]*[wax+]`, 'g'))) see(read(m, 2));
  for (const m of text.matchAll(/\bPath\(\s*r?(['"])([^'"\n]*)\1\s*\)\.(?:write_text|write_bytes|mkdir|unlink|touch|rmdir|rename)\b/g)) see(m[2]);
  if (python) return;
  // 上へたどる行き先は、実行する場所で変わる。実際の場所を当てて確かめる。
  for (const m of text.matchAll(/\b(?:resolve|join)\(\s*(?:(import\.meta\.dirname|__dirname|process\.cwd\(\))\s*,\s*)?(['"`])(\.\.[\\/][^'"`\n]*)\2/g)) {
    const base = m[1] && !m[1].startsWith('process') ? here : cwd;
    target(m[3].replace(/\$\{.*/, 'x'), base);
  }
}

// ---- 入口 ----

/** 止める理由を返す。止めないなら null。 */
export function check(input) {
  const tool = input.tool_name ?? '';
  const args = input.tool_input ?? {};
  const cwd = resolve(input.cwd || ROOT);
  try {
    if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(tool)) target(String(args.file_path ?? args.notebook_path ?? ''), cwd);
    else if (typeof args.command === 'string') shell(args.command, cwd, tool === 'PowerShell' || tool.startsWith('mcp__terminal__'));
    return null;
  } catch (error) {
    const why = error instanceof Denied ? error.message : `書込み先の検査に失敗しました（${error.message}）`;
    return `${why}\n書いてよいのは、リポジトリの中（一時物は .crdd-tmp/tmp/ か .crdd-tmp/tests/ の下）と、記憶用フォルダーだけです。別の方法ですり抜けず、必要なら利用者に確認してください。`;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  let reason;
  try {
    reason = check(JSON.parse(text));
  } catch (error) {
    reason = `書込み先の検査に渡された入力を読めませんでした（${error.message}）`;
  }
  if (reason)
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
}
