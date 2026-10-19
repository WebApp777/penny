const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const gitDir = 'e:\\git\\penny\\.git';
const workDir = 'e:\\git\\penny';

function readObject(hash) {
  const p = path.join(gitDir, 'objects', hash.slice(0, 2), hash.slice(2));
  if (!fs.existsSync(p)) return null;
  try {
    return zlib.inflateSync(fs.readFileSync(p));
  } catch (e) {
    return null;
  }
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
    if (!headers[key]) headers[key] = [];
    headers[key].push(line.slice(i + 1));
  }
  const date = headers.committer && headers.committer[0];
  return { headers, msg, date };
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

function blobHash(buf) {
  const h = crypto.createHash('sha1');
  h.update('blob ' + buf.length + '\0');
  h.update(buf);
  return h.digest('hex');
}

// walk commits
const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf-8').trim();
const refPath = path.join(gitDir, head.split(' ').pop());
let current = fs.existsSync(refPath) ? fs.readFileSync(refPath, 'utf-8').trim() : head;
const seen = new Set();
const commits = [];
while (current && !seen.has(current) && commits.length < 60) {
  seen.add(current);
  const obj = readObject(current);
  if (!obj) break;
  const { msg, date } = parseCommit(obj);
  const treeHash = parseCommit(obj).headers.tree[0];
  const parents = parseCommit(obj).headers.parent || [];
  commits.push({ hash: current, subject: msg.split('\n')[0], tree: treeHash, parents, date });
  current = parents[0];
}
console.log('commits:', commits.length, '| head =', commits[0].hash.slice(0, 9), commits[0].subject);

// извлечь blob заданного hash и найти его размер
function blobSize(hash) {
  const b = readObject(hash);
  if (!b) return null;
  const m = /^blob (\d+)\0/.exec(b.toString('binary', 0, 64));
  return m ? Number(m[1]) : b.length;
}

// по имени файла собрать blob хэши во всех коммитах
function hashesOf(name) {
  const map = new Map();
  for (const c of commits) {
    const t = readObject(c.tree);
    if (!t) continue;
    const e = parseTree(t).find(x => x.name === name);
    if (e && !map.has(e.sha)) map.set(e.sha, []);
    if (e) map.get(e.sha).push(c.subject);
  }
  return map;
}

const targets = ['style.css', 'index.html', '.gitignore', 'devices.json', 'records.json', 'history.json', 'contracts.json', 'navigation.json', 'users.json', 'server.js', 'script.js'];

for (const name of targets) {
  const map = hashesOf(name);
  const cur = fs.readFileSync(path.join(workDir, name));
  const curHash = blobHash(cur);
  const headEntry = (readObject(commits[0].tree) && parseTree(readObject(commits[0].tree))).find(x => x.name === name);
  console.log('\n' + name + '  (HEAD-blob=' + (headEntry ? headEntry.sha.slice(0, 9) : 'нет') + ', size=' + (headEntry ? blobSize(headEntry.sha) : '?') + ')');
  console.log('  current blob=' + curHash.slice(0, 9) + ', size=' + cur.length);
  for (const [h, subs] of map) {
    console.log('  blob ' + h.slice(0, 9) + ' (size ' + blobSize(h) + ') встречается в коммитах: ' + subs.join(', '));
  }
}