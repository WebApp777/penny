const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const gitDir = 'e:\\git\\penny\\.git';
const workDir = 'e:\\git\\penny';

function readObject(hash) {
  const p = path.join(gitDir, 'objects', hash.slice(0, 2), hash.slice(2));
  if (!fs.existsSync(p)) return null;
  return zlib.inflateSync(fs.readFileSync(p));
}

function parseCommit(buf) {
  const nul = buf.indexOf(0);
  const rest = buf.slice(nul + 1);
  const marker = rest.toString('utf-8').indexOf('\n\n');
  const head = rest.slice(0, marker).toString('utf-8');
  const msg = rest.slice(marker + 2).toString('utf-8').trim();
  const headers = {};
  for (const line of head.split('\n')) {
    const i = line.indexOf(' ');
    const key = line.slice(0, i);
    const val = line.slice(i + 1);
    if (!headers[key]) headers[key] = [];
    headers[key].push(val);
  }
  return { headers, msg };
}

function parseTree(buf) {
  const nul = buf.indexOf(0);
  let rest = buf.slice(nul + 1);
  const entries = [];
  while (rest.length > 0) {
    const space = rest.indexOf(0x20);
    const nul2 = rest.indexOf(0, space);
    const mode = rest.slice(0, space).toString();
    const name = rest.slice(space + 1, nul2).toString();
    const sha = rest.slice(nul2 + 1, nul2 + 21).toString('hex');
    entries.push({ mode, name, sha });
    rest = rest.slice(nul2 + 21);
  }
  return entries;
}

function blobHash(content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');
  const h = crypto.createHash('sha1');
  h.update('blob ' + buf.length + '\0');
  h.update(buf);
  return h.digest('hex');
}

// --- Resolve HEAD ---
const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf-8').trim();
const ref = head.split(' ').pop();
const refPath = path.join(gitDir, ref);
let current = fs.existsSync(refPath)
  ? fs.readFileSync(refPath, 'utf-8').trim()
  : head;

// --- Walk history ---
const seen = new Set();
const commits = [];
while (current && !seen.has(current) && commits.length < 30) {
  seen.add(current);
  const obj = readObject(current);
  if (!obj) {
    console.log('MISSING OBJECT', current);
    break;
  }
  const { headers, msg } = parseCommit(obj);
  const parents = headers.parent || [];
  commits.push({
    hash: current,
    subject: msg.split('\n')[0],
    full: msg,
    tree: headers.tree[0],
    parents,
    date: headers.committer ? headers.committer[0] : '?',
  });
  current = parents[0];
}

console.log('=== COMMIT LIST (последние ' + commits.length + ') ===');
for (const c of commits) console.log(c.hash.slice(0, 9), '|', c.subject, '|<', c.parents[0] ? c.parents[0].slice(0, 9) : 'root');

console.log('\n=== ПОСЛЕДНИЙ КОММИТ (полный текст сообщения) ===');
console.log(commits[0].full || '(пустое сообщение)');

// --- Сравнение дерева последнего коммита с рабочей директорией ---
const treeObj = readObject(commits[0].tree);
const treeEntries = parseTree(treeObj);
const workEntries = new Map();
for (const f of fs.readdirSync(workDir)) {
  if (f === '.git') continue;
  const st = fs.statSync(path.join(workDir, f));
  if (st.isFile()) {
    workEntries.set(f, { size: st.size, mtime: st.mtime });
  }
}

console.log('\n=== ИЗМЕНЕНИЯ С ПОСЛЕДНЕГО КОММИТА (по объектам) ===');
let changed = 0;
for (const e of treeEntries) {
  const cur = workEntries.get(e.name);
  if (!cur) {
    console.log('[УДАЛЁН]   ' + e.name + '  (в коммите был blob ' + e.sha.slice(0, 9) + ')');
    changed++;
    continue;
  }
  if (e.mode.startsWith('100')) {
    // blob: сравнить содержимое
    const curHash = blobHash(fs.readFileSync(path.join(workDir, e.name)));
    const storePath = path.join(gitDir, 'objects', e.sha.slice(0, 2), e.sha.slice(2));
    let same = false;
    if (fs.existsSync(storePath)) {
      const store = readObject(e.sha);
      same = store && store.equals(Buffer.from(fs.readFileSync(path.join(workDir, e.name))));
    } else {
      same = curHash === e.sha;
    }
    if (!same) {
      console.log('[ИЗМЕНЁН]  ' + e.name + '  commit-blob=' + e.sha.slice(0, 9) + ' now-blob=' + curHash.slice(0, 9));
      changed++;
    }
  }
}
for (const [name, st] of workEntries) {
  if (!treeEntries.find(t => t.name === name)) {
    console.log('[НОВЫЙ]    ' + name + '  (' + st.size + ' b)');
    changed++;
  }
}
console.log(changed + ' файлов(а) отличается от последнего коммита');