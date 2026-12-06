const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const USERS_FILE = path.join(__dirname, 'users.json');
const NAV_FILE = path.join(__dirname, 'navigation.json');
const RECORDS_FILE = path.join(__dirname, 'records.json');
const DEVICES_FILE = path.join(__dirname, 'devices.json');
const HISTORY_FILE = path.join(__dirname, 'history.json');
const CONTRACTS_FILE = path.join(__dirname, 'contracts.json');

const DOCUMENTS_DIR = path.join(__dirname, 'documents');
if (!fs.existsSync(DOCUMENTS_DIR)) fs.mkdirSync(DOCUMENTS_DIR);
const DOCUMENTS_FILE = path.join(__dirname, 'documents.json');

const SECTIONS_DIR = path.join(__dirname, 'sections');
if (!fs.existsSync(SECTIONS_DIR)) fs.mkdirSync(SECTIONS_DIR);

const BACKUP_DIR = path.join(__dirname, 'backups');
if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR);

if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(
    USERS_FILE,
    JSON.stringify(
      {
        admin: {
          password: 'admin123',
          role: 'admin',
          createdAt: new Date().toISOString(),
        },
        user: {
          password: 'user123',
          role: 'user',
          createdAt: new Date().toISOString(),
        },
      },
      null,
      2
    )
  );
}

if (!fs.existsSync(NAV_FILE)) {
  fs.writeFileSync(
    NAV_FILE,
    JSON.stringify(
      [
        {
          id: 'home',
          label: 'Главная',
          icon: 'home',
          isDefault: true,
          createdBy: 'system',
        },
        {
          id: 'all_devices',
          label: 'Вся техника',
          icon: 'settings',
          isDefault: true,
          createdBy: 'system',
        },
        {
          id: 'statistics',
          label: 'Статистика',
          icon: 'star',
          isDefault: true,
          createdBy: 'system',
        },
      ],
      null,
      2
    )
  );
}

if (!fs.existsSync(RECORDS_FILE))
  fs.writeFileSync(RECORDS_FILE, JSON.stringify([], null, 2));
if (!fs.existsSync(DEVICES_FILE))
  fs.writeFileSync(DEVICES_FILE, JSON.stringify([], null, 2));
if (!fs.existsSync(HISTORY_FILE))
  fs.writeFileSync(HISTORY_FILE, JSON.stringify([], null, 2));
if (!fs.existsSync(CONTRACTS_FILE))
  fs.writeFileSync(CONTRACTS_FILE, JSON.stringify([], null, 2));
if (!fs.existsSync(DOCUMENTS_FILE))
  fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify([], null, 2));

function addHistoryEntry(entry) {
  try {
    const history = readJSON(HISTORY_FILE);
    entry.id =
      entry.id ||
      'hist_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    entry.timestamp = entry.timestamp || new Date().toISOString();
    history.push(entry);
    writeJSON(HISTORY_FILE, history);
  } catch (e) {}
}

function getHistoryForSerial(serialNumber) {
  if (!serialNumber) return [];
  try {
    const history = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8'));
    // Серийный номер заявки могли изменить при редактировании: события заявки
    // относятся к её ТЕКУЩЕМУ серийному номеру, а не к тому, с которым
    // заявка создавалась (сам файл истории не меняем)
    const currentSerial = {};
    try {
      JSON.parse(fs.readFileSync(RECORDS_FILE, 'utf-8')).forEach(r => {
        if (r && r.id) currentSerial[r.id] = r.serialNumber;
      });
    } catch (e) {}
    const result = [];
    history.forEach(h => {
      if (!h) return;
      const own =
        h.recordId && currentSerial[h.recordId] !== undefined
          ? currentSerial[h.recordId]
          : h.serialNumber;
      if (
        own === serialNumber ||
        h.newSerialNumber === serialNumber ||
        h.replaceSerial === serialNumber ||
        h.newDeviceSerial === serialNumber
      ) {
        result.push(own !== h.serialNumber ? { ...h, serialNumber: own } : h);
      }
    });
    return result;
  } catch (e) {
    return [];
  }
}

function createBackup() {
  const date = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFolder = path.join(BACKUP_DIR, date);
  if (!fs.existsSync(backupFolder))
    fs.mkdirSync(backupFolder, { recursive: true });
  const files = [
    'users.json',
    'records.json',
    'devices.json',
    'navigation.json',
    'history.json',
    'contracts.json',
  ];
  files.forEach(file => {
    const src = path.join(__dirname, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(backupFolder, file));
  });
  if (fs.existsSync(SECTIONS_DIR)) {
    const backupSectionsDir = path.join(backupFolder, 'sections');
    if (!fs.existsSync(backupSectionsDir)) fs.mkdirSync(backupSectionsDir);
    fs.readdirSync(SECTIONS_DIR).forEach(file => {
      fs.copyFileSync(
        path.join(SECTIONS_DIR, file),
        path.join(backupSectionsDir, file)
      );
    });
  }
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  if (fs.existsSync(BACKUP_DIR)) {
    fs.readdirSync(BACKUP_DIR).forEach(item => {
      const itemPath = path.join(BACKUP_DIR, item);
      try {
        const stats = fs.statSync(itemPath);
        if (stats.mtimeMs < thirtyDaysAgo)
          fs.rmSync(itemPath, { recursive: true, force: true });
      } catch (e) {}
    });
  }
}

setInterval(createBackup, 24 * 60 * 60 * 1000);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// Вспомогательные функции для пагинации и фильтрации
// JSON-файлы кэшируются в памяти: при чтении отдаём кэш, при записи —
// обновляем и кэш, и файл. Для пользователя поведение не меняется
// (данные те же), но сервер перестаёт читать/парсить весь файл
// на каждый запрос — это основная причина тормозов при росте данных.
const jsonCache = new Map(); // filePath -> parsed data
let statsCache = null; // результат computeStatistics (сбрасывается при записи)

function readJSON(filePath) {
  if (jsonCache.has(filePath)) return jsonCache.get(filePath);
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    jsonCache.set(filePath, data);
    return data;
  } catch (e) {
    return [];
  }
}

// Атомарная запись: данные пишутся во временный файл рядом с основным,
// сбрасываются на диск и только потом переименовываются в основной файл.
// Если сервер упадёт посреди записи, останется целая предыдущая версия.
function writeJSON(filePath, data) {
  const tmpPath = filePath + '.tmp';
  const content = JSON.stringify(data, null, 2);
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeFileSync(fd, content);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
  jsonCache.set(filePath, data);
  // Изменились данные, от которых зависит статистика — сбрасываем её кэш
  if (filePath === DEVICES_FILE || filePath === RECORDS_FILE) {
    statsCache = null;
  }
}

// Дата окончания гарантии по контракту: акт (п.8) + срок гарантии (п.7).
// Возвращает ISO-дату (YYYY-MM-DD) или '' если данных недостаточно.
// Копия клиентской функции contractWarrantyEnd из script.js.
function contractWarrantyEnd(c) {
  if (!c || !c.actDate || !c.warrantyMonths) return '';
  const months = parseInt(c.warrantyMonths, 10);
  if (isNaN(months) || months <= 0) return '';
  const parts = c.actDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '';
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  // Чистая арифметика месяцев: дата акта + N месяцев
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const daysInMonth = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, daysInMonth);
  const pad = n => String(n).padStart(2, '0');
  return `${ny}-${pad(nm)}-${pad(nd)}`;
}

// При изменении контракта пересчитывает гарантию у связанных с ним устройств:
//  - устройства, привязанные через contractId (контракт поставки);
//  - устройства, отремонтированные по этому контракту (запись repairContract
//    в заявках — независимо от текущего статуса заявки, т.к. заявку могли
//    перевести в архив или закрыть, но факт ремонта по контракту остался).
// Обновляются те warranty, которые совпадают со старым расчётным значением
// контракта, пусты — либо когда у контракта РАНЬШЕ НЕ БЫЛО данных о гарантии
// (!oldEnd): в этом случае связанные устройства не могли получить гарантию
// от этого контракта, и после дополнения данных её нужно пересчитать.
function syncDevicesWarrantyForContract(oldContract, newContract) {
  try {
    const oldEnd = contractWarrantyEnd(oldContract);
    const newEnd = contractWarrantyEnd(newContract);
    if (oldEnd === newEnd) return;
    let devices = readJSON(DEVICES_FILE);
    let changed = false;
    // Для контракта поставки (contractId): обновляем, если текущая гарантия
    // пуста, совпадает со старым расчётным сроком контракта или у контракта
    // раньше не было данных о гарантии (!oldEnd) — «ручные» даты не затираем.
    const shouldUpdate = cur => !cur || cur === oldEnd || !oldEnd;
    devices.forEach(dev => {
      if (!dev) return;
      if (dev.contractId && dev.contractId === newContract.id && shouldUpdate(dev.warranty || '')) {
        dev.warranty = newEnd;
        changed = true;
      }
    });
    // Контракт на СО: гарантия ставилась на отремонтированное устройство.
    // Для таких устройств гарантия ВСЕГДА следует за контрактом на СО,
    // поэтому обновляем безусловно (независимо от «ручной» даты).
    const records = readJSON(RECORDS_FILE);
    const repairedSerials = new Set();
    records.forEach(r => {
      if (r && r.repairContract === newContract.id && r.serialNumber) {
        repairedSerials.add(r.serialNumber);
      }
    });
    if (repairedSerials.size) {
      devices.forEach(dev => {
        if (!dev) return;
        if (repairedSerials.has(dev.serialNumber)) {
          dev.warranty = newEnd;
          changed = true;
        }
      });
    }
    if (changed) writeJSON(DEVICES_FILE, devices);
  } catch (e) {
    console.error('[syncDevicesWarrantyForContract]', e);
  }
}

// Перевод заявки в «Ремонт» с выбранным «Контрактом на СО»: срок гарантии
// устройства пересчитывается от даты акта этого контракта. Вызов на сервере
// гарантирует обновление даже если клиент по какой-то причине не передал
// новое значение warranty.
function syncDeviceWarrantyFromRepair(record) {
  try {
    if (!record || !record.serialNumber) return;
    if (record.status !== 'repair' && record.status !== 'repair_done') return;
    if (!record.repairContract) return;
    const contracts = readJSON(CONTRACTS_FILE);
    const contract = contracts.find(c => c.id === record.repairContract);
    if (!contract) return;
    const newWarranty = contractWarrantyEnd(contract);
    if (!newWarranty) return;
    const devices = readJSON(DEVICES_FILE);
    const idx = devices.findIndex(
      d => d && d.serialNumber === record.serialNumber
    );
    if (idx < 0) return;
    if (devices[idx].warranty !== newWarranty) {
      devices[idx].warranty = newWarranty;
      writeJSON(DEVICES_FILE, devices);
      addHistoryEntry({
        action: 'update_device',
        serialNumber: devices[idx].serialNumber,
        changes: {
          serialNumber: devices[idx].serialNumber,
          warranty: newWarranty,
        },
      });
    }
  } catch (e) {
    console.error('[syncDeviceWarrantyFromRepair]', e);
  }
}

function paginateAndFilter(data, query) {
  const page = parseInt(query.page) || 1;
  const limit = Math.min(parseInt(query.limit) || 50, 500);
  const sort = query.sort || 'createdAt';
  const order = query.order || 'desc';
  const search = query.search || '';

  let filtered = [...data];

  // Текстовый поиск по всем полям
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(item => {
      return Object.values(item).some(val =>
        String(val).toLowerCase().includes(q)
      );
    });
  }

  // Фильтрация по конкретным полям (для records)
  if (query.status) filtered = filtered.filter(r => r.status === query.status);
  if (query.importance)
    filtered = filtered.filter(r => r.importance === query.importance);
  if (query.product)
    filtered = filtered.filter(r => r.product === query.product);
  if (query.username)
    filtered = filtered.filter(r => r.username === query.username);
  if (query.serialNumber) {
    const sn = query.serialNumber.toLowerCase();
    filtered = filtered.filter(r => r.serialNumber?.toLowerCase().includes(sn));
  }

  // Фильтр по контракту: заявка показывается, если она сама ремонтировалась
  // по этому контракту (repairContract), либо серийник устройства относится
  // к этому контракту. Актуальный контракт устройства: последний (по времени)
  // контракт на СО из заявок, иначе — контракт поставки (dev.contractId).
  // Это нужно, чтобы устройство, отремонтированное по контракту на СО,
  // «переходило» из контракта поставки в контракт на СО и не мелькало
  // в обоих фильтрах сразу.
  if (query.contract) {
    const cid = query.contract;
    // serial -> { contract, time } — актуальный контракт серийника
    const actual = new Map();
    try {
      const devs = readJSON(DEVICES_FILE);
      devs.forEach(d => {
        if (d && d.serialNumber)
          actual.set(d.serialNumber, { contract: d.contractId || '', time: 0 });
      });
    } catch (e) {}
    try {
      const allRecs = readJSON(RECORDS_FILE);
      allRecs.forEach(r => {
        if (r && r.serialNumber && r.repairContract) {
          const cur = actual.get(r.serialNumber);
          const t = new Date(r.createdAt || 0).getTime();
          if (!cur || t >= cur.time) {
            actual.set(r.serialNumber, {
              contract: r.repairContract,
              time: t,
            });
          }
        }
      });
    } catch (e) {}
    filtered = filtered.filter(r => {
      if (r.repairContract === cid) return true;
      const act = actual.get(r.serialNumber);
      return Boolean(act && act.contract === cid);
    });
  }

  // Фильтр по периоду создания заявки (от/до)
  if (query.dateFrom) {
    const from = new Date(query.dateFrom + 'T00:00:00');
    filtered = filtered.filter(r => new Date(r.createdAt) >= from);
  }
  if (query.dateTo) {
    const to = new Date(query.dateTo + 'T23:59:59.999');
    filtered = filtered.filter(r => new Date(r.createdAt) <= to);
  }

  // Сортировка
  filtered.sort((a, b) => {
    let valA = a[sort],
      valB = b[sort];
    if (sort === 'createdAt') {
      valA = new Date(valA);
      valB = new Date(valB);
    }
    if (valA < valB) return order === 'asc' ? -1 : 1;
    if (valA > valB) return order === 'asc' ? 1 : -1;
    return 0;
  });

  const total = filtered.length;
  const start = (page - 1) * limit;
  const paged = filtered.slice(start, start + limit);

  return {
    data: paged,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

function searchDevices(query) {
  const devices = readJSON(DEVICES_FILE);
  const q = (query || '').toLowerCase();
  if (!q) return devices.slice(0, 20);
  // Точные совпадения серийного номера (или id — для поиска устройства при
  // откате) — всегда первыми, чтобы не потерялись из-за лимита
  const results = devices
    .filter(
      d =>
        (d.id && String(d.id).toLowerCase() === q) ||
        (d.serialNumber && d.serialNumber.toLowerCase() === q)
    )
    .sort((a, b) => (b.product ? 1 : 0) - (a.product ? 1 : 0));
  for (const d of devices) {
    if (results.length >= 20) break;
    if (results.includes(d)) continue;
    if (
      d.serialNumber?.toLowerCase().includes(q) ||
      d.device?.toLowerCase().includes(q) ||
      d.product?.toLowerCase().includes(q)
    ) {
      results.push(d);
    }
  }
  return results;
}

function computeStatistics() {
  // Кэшируем результат: статистика пересчитывается только когда данные
  // (устройства/заявки) меняются. Для пользователя значения те же,
  // но повторные запросы не гоняют сервер по всем записям.
  if (statsCache) return statsCache;
  const devices = readJSON(DEVICES_FILE);
  const records = readJSON(RECORDS_FILE);

  const stats = {
    totalDevices: devices.length,
    totalRecords: records.length,
    completed: records.filter(r => r.completed).length,
    inProgress: records.filter(r => !r.completed).length,
    malfunctions: records.filter(r => r.status === 'malfunction').length,
    moves: records.filter(r => r.status === 'move').length,
    infos: records.filter(r => r.status === 'info').length,

    byProduct: {},
    byStatus: {
      malfunction: { total: 0, completed: 0 },
      move: { total: 0, completed: 0 },
      info: { total: 0, completed: 0 },
      repair: { total: 0, completed: 0 },
      replace: { total: 0, completed: 0 },
      archive: { total: 0, completed: 0 },
    },
    byUser: {},
    warrantyAlerts: [],
  };

  // По изделиям
  devices.forEach(d => {
    if (!stats.byProduct[d.product]) {
      stats.byProduct[d.product] = {
        count: 0,
        records: 0,
        malfunctions: 0,
        moves: 0,
        infos: 0,
      };
    }
    stats.byProduct[d.product].count++;
  });
  records.forEach(r => {
    if (r.product && stats.byProduct[r.product]) {
      stats.byProduct[r.product].records++;
      if (r.status === 'malfunction') stats.byProduct[r.product].malfunctions++;
      if (r.status === 'move') stats.byProduct[r.product].moves++;
      if (r.status === 'info') stats.byProduct[r.product].infos++;
    }
    if (r.status && stats.byStatus[r.status]) {
      stats.byStatus[r.status].total++;
      if (r.completed) stats.byStatus[r.status].completed++;
    }
    if (r.username) {
      if (!stats.byUser[r.username]) {
        stats.byUser[r.username] = {
          total: 0,
          completed: 0,
          inProgress: 0,
          malfunctions: 0,
          moves: 0,
          infos: 0,
        };
      }
      stats.byUser[r.username].total++;
      if (r.completed) stats.byUser[r.username].completed++;
      else stats.byUser[r.username].inProgress++;
      if (r.status === 'malfunction') stats.byUser[r.username].malfunctions++;
      if (r.status === 'move') stats.byUser[r.username].moves++;
      if (r.status === 'info') stats.byUser[r.username].infos++;
    }
  });

  // Гарантии
  const now = new Date();
  const wd = new Date();
  wd.setDate(wd.getDate() + 30);
  devices
    .filter(d => d.warranty)
    .forEach(d => {
      const we = new Date(d.warranty);
      let status = 'active';
      if (we < now) status = 'expired';
      else if (we < wd) status = 'expiring';
      stats.warrantyAlerts.push({
        device: d.device,
        serialNumber: d.serialNumber,
        warranty: d.warranty,
        status,
      });
    });
  stats.warrantyAlerts.sort(
    (a, b) => new Date(a.warranty) - new Date(b.warranty)
  );

  statsCache = stats;
  return stats;
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, DELETE, OPTIONS'
  );
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  const pathname = parsedUrl.pathname;
  const query = Object.fromEntries(parsedUrl.searchParams);

  // === USERS ===
  if (pathname === '/penny/users') {
    if (req.method === 'GET') {
      const users = readJSON(USERS_FILE);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(users));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const d = JSON.parse(body);
          const users = readJSON(USERS_FILE);
          if (!d.username || !d.password) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Логин и пароль обязательны' }));
            return;
          }
          if (users[d.username]) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Пользователь существует' }));
            return;
          }
          users[d.username] = {
            password: d.password,
            role: d.role || 'user',
            createdAt: new Date().toISOString(),
          };
          writeJSON(USERS_FILE, users);
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
  }

  // === NAVIGATION ===
  if (pathname === '/penny/navigation') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(fs.readFileSync(NAV_FILE, 'utf-8'));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const nav = JSON.parse(body);
          writeJSON(NAV_FILE, nav);
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
  }

  // === RECORDS (с пагинацией) ===
  if (pathname === '/penny/records') {
    if (req.method === 'GET') {
      const records = readJSON(RECORDS_FILE);
      const result = paginateAndFilter(records, query);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const records = readJSON(RECORDS_FILE);
          const d = JSON.parse(body);
          d.id = 'rec_' + Date.now();
          d.createdAt = new Date().toISOString();
          records.push(d);
          writeJSON(RECORDS_FILE, records);
          // Создана заявка сразу со статусом «Ремонт» и контрактом на СО —
          // пересчитываем гарантию устройства от даты акта контракта
          syncDeviceWarrantyFromRepair(d);
          addHistoryEntry({
            action: 'create_record',
            recordId: d.id,
            username: d.username,
            requestNumber: d.requestNumber,
            importance: d.importance,
            serialNumber: d.serialNumber,
            newSerialNumber: d.newSerialNumber,
            replaceSerial: d.replaceSerial,
            newDeviceSerial: d.newDeviceSerial,
            newDeviceType: d.newDeviceType,
            product: d.product,
            techType: d.techType,
            location: d.location,
            newLocation: d.newLocation,
            description: d.description,
            malfunctionDate: d.malfunctionDate,
            brokenLocation: d.brokenLocation,
            breakLocation: d.breakLocation,
            recoveryDate: d.recoveryDate,
            fullRecoveryDate: d.fullRecoveryDate,
            replaceProduct: d.replaceProduct,
            replaceType: d.replaceType,
            replaceLocation: d.replaceLocation,
            defectAct: d.defectAct,
            repairContract: d.repairContract,
            newSPRequisites: d.newSPRequisites,
            newLSIRequisites: d.newLSIRequisites,
            status: d.status,
            newStatus: d.status,
            oldCompleted: false,
            newCompleted: Boolean(d.completed),
            changes: d,
          });
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, record: d }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const records = readJSON(RECORDS_FILE);
          const d = JSON.parse(body);
          const idx = records.findIndex(r => r.id === d.id);
          if (idx >= 0) {
            const oldRecord = { ...records[idx] };
            records[idx] = { ...records[idx], ...d };
            writeJSON(RECORDS_FILE, records);
            const oldStatus = oldRecord.status || '';
            const newStatus = records[idx].status || '';
            const statusChanged = oldStatus !== newStatus;
            const completedChanged =
              Boolean(oldRecord.completed) !== Boolean(records[idx].completed);
            addHistoryEntry({
              action: 'update_record',
              recordId: records[idx].id,
              username: records[idx].username,
              requestNumber: records[idx].requestNumber,
              importance: records[idx].importance,
              serialNumber: records[idx].serialNumber,
              newSerialNumber: records[idx].newSerialNumber,
              replaceSerial: records[idx].replaceSerial,
              newDeviceSerial: records[idx].newDeviceSerial,
              newDeviceType: records[idx].newDeviceType,
              product: records[idx].product,
              techType: records[idx].techType,
              location: records[idx].location,
              newLocation: records[idx].newLocation,
              description: records[idx].description,
              malfunctionDate: records[idx].malfunctionDate,
              brokenLocation: records[idx].brokenLocation,
              breakLocation: records[idx].breakLocation,
              recoveryDate: records[idx].recoveryDate,
              fullRecoveryDate: records[idx].fullRecoveryDate,
              replaceProduct: records[idx].replaceProduct,
              replaceType: records[idx].replaceType,
              replaceLocation: records[idx].replaceLocation,
              defectAct: records[idx].defectAct,
              repairContract: records[idx].repairContract,
              newSPRequisites: records[idx].newSPRequisites,
              newLSIRequisites: records[idx].newLSIRequisites,
              oldStatus: oldStatus,
              newStatus: newStatus,
              status: newStatus,
              oldCompleted: Boolean(oldRecord.completed),
              newCompleted: Boolean(records[idx].completed),
              statusChanged: statusChanged,
              completedChanged: completedChanged,
              changes: d,
            });
            // Перевели заявку в «Ремонт» с контрактом на СО — гарантия
            // устройства пересчитывается на сервере от даты акта контракта
            syncDeviceWarrantyFromRepair(records[idx]);
            res.writeHead(200);
            res.end(JSON.stringify({ success: true, record: records[idx] }));
          } else {
            res.writeHead(404);
            res.end(JSON.stringify({ error: 'Не найдено' }));
          }
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'DELETE') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const { id } = JSON.parse(body);
          let records = readJSON(RECORDS_FILE);
          const deletedRecord = records.find(r => r.id === id);
          records = records.filter(r => r.id !== id);
          writeJSON(RECORDS_FILE, records);

          // Удаляем из истории все события, относящиеся к этой записи
          if (deletedRecord) {
            try {
              let history = readJSON(HISTORY_FILE);
              history = history.filter(h => {
                if (!h) return false;
                // Основная связь — по recordId
                if (h.recordId && h.recordId === id) return false;
                // Fallback для старых записей без recordId:
                // совпадение по serialNumber + requestNumber
                if (
                  !h.recordId &&
                  deletedRecord.serialNumber &&
                  deletedRecord.requestNumber &&
                  h.serialNumber === deletedRecord.serialNumber &&
                  h.requestNumber === deletedRecord.requestNumber
                ) {
                  return false;
                }
                return true;
              });
              writeJSON(HISTORY_FILE, history);
            } catch (e) {}
          }

          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Ошибка' }));
        }
      });
      return;
    }
  }

  // === DEVICES (с пагинацией) ===
  if (pathname === '/penny/devices') {
    if (req.method === 'GET') {
      // Устройства без изделия (созданные из заявок «Перемещение»)
      // в таблицу «Вся техника» не попадают
      const devices = readJSON(DEVICES_FILE).filter(
        d => d.product && String(d.product).trim()
      );
      const result = paginateAndFilter(devices, query);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const devices = readJSON(DEVICES_FILE);
          const d = JSON.parse(body);
          d.id = 'dev_' + Date.now();
          d.createdAt = new Date().toISOString();
          devices.push(d);
          writeJSON(DEVICES_FILE, devices);
          addHistoryEntry({
            action: 'create_device',
            serialNumber: d.serialNumber,
            product: d.product,
            device: d.device,
          });
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, device: d }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const devices = readJSON(DEVICES_FILE);
          const d = JSON.parse(body);
          // Откат (автоматическое восстановление данных устройства при удалении
          // заявки): не пишем такие изменения в историю и не создаём дубликат,
          // если устройства уже нет в базе.
          const isUndo = d._undo === true;
          delete d._undo;
          // Полноценное редактирование устройства из интерфейса шлёт id — находим
          // и обновляем ИМЕННО это устройство. Иначе при смене серийного номера
          // поиск по новому серийнику «не найдёт» запись, и PUT создаст дубликат,
          // а старое устройство останется в базе. Технические обновления из заявок
          // (только serialNumber + location, без id) ищутся по серийному номеру.
          const idx = devices.findIndex(
            dev => (d.id ? dev.id === d.id : dev.serialNumber === d.serialNumber)
          );

          // Проверяем: это «техническое» обновление только расположения
          // (приходит из процесса заявки — move/malfunction) или полноценное
          // редактирование устройства из интерфейса?
          const keys = Object.keys(d);
          const isLocationOnly =
            keys.includes('serialNumber') &&
            keys.includes('location') &&
            (keys.length === 2 ||
              (keys.length === 3 && keys.includes('id')));

          if (idx >= 0) {
            devices[idx] = { ...devices[idx], ...d };
            writeJSON(DEVICES_FILE, devices);

            // В историю пишем только полноценные изменения устройства,
            // не технические PUT-ы на расположение и не автоматические откаты
            if (!isLocationOnly && !isUndo) {
              addHistoryEntry({
                action: 'update_device',
                serialNumber: d.serialNumber,
                changes: d,
              });
            }

            res.writeHead(200);
            res.end(JSON.stringify({ success: true, device: devices[idx] }));
          } else if (isUndo) {
            // Откат, но устройства уже нет (удалено вручную или сменён серийный
            // номер) — молча пропускаем, чтобы не создавать дубликат со старыми
            // данными.
            res.writeHead(200);
            res.end(JSON.stringify({ success: true, skippedDevice: true }));
          } else {
            d.id = 'dev_' + Date.now();
            d.createdAt = new Date().toISOString();
            devices.push(d);
            writeJSON(DEVICES_FILE, devices);
            addHistoryEntry({
              action: 'create_device',
              serialNumber: d.serialNumber,
              created: true,
            });
            res.writeHead(200);
            res.end(
              JSON.stringify({ success: true, device: d, created: true })
            );
          }
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'DELETE') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          const { id } = data;
          const isUndo = data._undo === true;
          let devices = readJSON(DEVICES_FILE);
          const deleted = devices.find(d => d.id === id);
          devices = devices.filter(d => d.id !== id);
          writeJSON(DEVICES_FILE, devices);
          // Автоматический откат при удалении заявки в историю не пишем
          if (deleted && !isUndo)
            addHistoryEntry({
              action: 'delete_device',
              serialNumber: deleted.serialNumber,
            });
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Ошибка' }));
        }
      });
      return;
    }
  }

  // === DEVICE SEARCH (для подсказок) ===
  if (pathname === '/penny/devices/search') {
    if (req.method === 'GET') {
      const results = searchDevices(query.q);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(results));
      return;
    }
  }

  // === CONTRACTS ===
  if (pathname === '/penny/contracts') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(fs.readFileSync(CONTRACTS_FILE, 'utf-8'));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const contracts = readJSON(CONTRACTS_FILE);
          const d = JSON.parse(body);
          d.id = 'ctr_' + Date.now();
          d.createdAt = new Date().toISOString();
          contracts.push(d);
          writeJSON(CONTRACTS_FILE, contracts);
          addHistoryEntry({
            action: 'create_contract',
            username: d.createdBy || '',
            contractNumber: d.contractNumber,
            contractId: d.id,
          });
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, contract: d }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const contracts = readJSON(CONTRACTS_FILE);
          const d = JSON.parse(body);
          const idx = contracts.findIndex(c => c.id === d.id);
          if (idx >= 0) {
            const oldContract = { ...contracts[idx] };
            contracts[idx] = { ...oldContract, ...d };
            writeJSON(CONTRACTS_FILE, contracts);
            // Изменили дату акта СП или срок гарантии — пересчитываем гарантию
            // у устройств, связанных с этим контрактом
            syncDevicesWarrantyForContract(oldContract, contracts[idx]);
            addHistoryEntry({
              action: 'update_contract',
              username: d.updatedBy || '',
              contractNumber: contracts[idx].contractNumber,
              contractId: contracts[idx].id,
            });
            res.writeHead(200);
            res.end(
              JSON.stringify({ success: true, contract: contracts[idx] })
            );
          } else {
            res.writeHead(404);
            res.end(JSON.stringify({ error: 'Контракт не найден' }));
          }
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'DELETE') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const { id } = JSON.parse(body);
          let contracts = readJSON(CONTRACTS_FILE);
          const deleted = contracts.find(c => c.id === id);
          contracts = contracts.filter(c => c.id !== id);
          writeJSON(CONTRACTS_FILE, contracts);
          if (deleted)
            addHistoryEntry({
              action: 'delete_contract',
              contractNumber: deleted.contractNumber,
              contractId: id,
            });
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Ошибка' }));
        }
      });
      return;
    }
  }

  // === DOCUMENTS (прикреплённые файлы устройств) ===
  if (pathname === '/penny/documents') {
    if (req.method === 'GET') {
      const docs = readJSON(DOCUMENTS_FILE);
      const deviceId = query.deviceId;
      const result = deviceId
        ? docs.filter(d => d.deviceIds && d.deviceIds.includes(deviceId))
        : docs;
      // Не отдаём содержимое — только метаданные для списка
      const meta = result.map(d => ({
        id: d.id,
        fileName: d.fileName,
        mime: d.mime,
        size: d.size,
        uploadedBy: d.uploadedBy,
        createdAt: d.createdAt,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(meta));
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const d = JSON.parse(body);
          const deviceIds = Array.isArray(d.deviceIds)
            ? d.deviceIds.filter(Boolean)
            : [];
          const fileName = String(d.fileName || 'document');
          const mime = String(d.mime || 'application/octet-stream');
          const base64 = String(d.dataBase64 || '');
          if (!deviceIds.length || !base64) {
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Нет устройств или данных файла' }));
            return;
          }
          const id = 'doc_' + Date.now();
          const safeName = fileName.replace(/[^\w.\- ]/g, '_').slice(0, 120);
          const storedPath = path.join(DOCUMENTS_DIR, id + '_' + safeName);
          const buffer = Buffer.from(base64, 'base64');
          fs.writeFileSync(storedPath, buffer);
          const docs = readJSON(DOCUMENTS_FILE);
          docs.push({
            id,
            deviceIds,
            fileName,
            mime,
            size: buffer.length,
            storedPath,
            uploadedBy: d.uploadedBy || '',
            createdAt: new Date().toISOString(),
          });
          writeJSON(DOCUMENTS_FILE, docs);
          res.writeHead(200);
          res.end(
            JSON.stringify({
              success: true,
              document: { id, fileName, mime, size: buffer.length },
            })
          );
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'DELETE') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const { id } = JSON.parse(body);
          let docs = readJSON(DOCUMENTS_FILE);
          const doc = docs.find(x => x.id === id);
          docs = docs.filter(x => x.id !== id);
          writeJSON(DOCUMENTS_FILE, docs);
          if (doc && doc.storedPath) {
            try {
              fs.unlinkSync(doc.storedPath);
            } catch (e) {}
          }
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Ошибка' }));
        }
      });
      return;
    }
  }

  // Скачивание/просмотр документа по id
  if (pathname === '/penny/documents/download') {
    if (req.method === 'GET') {
      try {
        const docs = readJSON(DOCUMENTS_FILE);
        const doc = docs.find(x => x.id === query.id);
        if (!doc || !doc.storedPath || !fs.existsSync(doc.storedPath)) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const contentType = doc.mime || 'application/octet-stream';
        const filename = doc.fileName || 'document';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Disposition':
            'inline; filename="' + filename.replace(/"/g, '') + '"',
        });
        fs.createReadStream(doc.storedPath).pipe(res);
      } catch (e) {
        res.writeHead(500);
        res.end();
      }
      return;
    }
  }

  // === STATISTICS ===
  if (pathname === '/penny/statistics') {
    if (req.method === 'GET') {
      const stats = computeStatistics();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(stats));
      return;
    }
  }

  // === HISTORY ===
  if (pathname === '/penny/history') {
    if (req.method === 'GET') {
      if (query.serialNumber) {
        const result = getHistoryForSerial(query.serialNumber);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(fs.readFileSync(HISTORY_FILE, 'utf-8'));
      return;
    }
  }

  // === BACKUP ===
  if (pathname === '/penny/backup') {
    if (req.method === 'POST') {
      createBackup();
      res.writeHead(200);
      res.end(JSON.stringify({ success: true }));
      return;
    }
    if (req.method === 'GET') {
      try {
        const files = fs.readdirSync(BACKUP_DIR);
        res.writeHead(200);
        res.end(JSON.stringify(files));
      } catch (e) {
        res.writeHead(200);
        res.end(JSON.stringify([]));
      }
      return;
    }
  }

  // === SECTIONS ===
  if (pathname.startsWith('/penny/sections/')) {
    const sectionId = pathname.split('/penny/sections/')[1].split('?')[0];
    const sectionFile = path.join(SECTIONS_DIR, sectionId + '.json');

    if (req.method === 'DELETE' && query.deleteFile === 'true') {
      try {
        if (fs.existsSync(sectionFile)) fs.unlinkSync(sectionFile);
      } catch (e) {}
      res.writeHead(200);
      res.end(JSON.stringify({ success: true }));
      return;
    }
    if (req.method === 'GET') {
      try {
        if (!fs.existsSync(sectionFile)) writeJSON(sectionFile, []);
        res.writeHead(200);
        res.end(fs.readFileSync(sectionFile, 'utf-8'));
      } catch (e) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Ошибка' }));
      }
      return;
    }
    if (req.method === 'POST') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          if (!fs.existsSync(sectionFile)) writeJSON(sectionFile, []);
          const records = readJSON(sectionFile);
          const d = JSON.parse(body);
          d.id = 'sec_rec_' + Date.now();
          d.createdAt = new Date().toISOString();
          records.push(d);
          writeJSON(sectionFile, records);
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, record: d }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Неверные данные' }));
        }
      });
      return;
    }
    if (req.method === 'DELETE') {
      let body = '';
      req.on('data', chunk => (body += chunk));
      req.on('end', () => {
        try {
          const { id } = JSON.parse(body);
          if (fs.existsSync(sectionFile)) {
            let records = readJSON(sectionFile);
            records = records.filter(r => r.id !== id);
            writeJSON(sectionFile, records);
          }
          res.writeHead(200);
          res.end(JSON.stringify({ success: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Ошибка' }));
        }
      });
      return;
    }
  }

  // Статические файлы
  let filePath = req.url === '/' ? '/index.html' : pathname;
  filePath = path.join(__dirname, filePath);
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end();
    return;
  }
  const ext = path.extname(filePath);
  const contentType = mimeTypes[ext] || 'text/plain';
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Сервер Копейка запущен!`);
  console.log(`📍 http://localhost:${PORT}`);
});

process.on('SIGINT', () => process.exit());
