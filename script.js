(function () {
  'use strict';

  // script.js — КЛИЕНТСКИЙ скрипт для браузера (SPA), его нельзя запускать
  // через Node напрямую. Если такое случилось — подскажем правильную команду.
  if (typeof module !== 'undefined' && module.exports) {
    console.error(
      'script.js — это клиентский скрипт браузера, он не запускается напрямую.\n' +
        'Для запуска сервера выполните:  node server.js   (или npm start)\n' +
        'После этого откройте в браузере: http://localhost:3000'
    );
    if (typeof process !== 'undefined' && process.exit) process.exit(1);
    return;
  }

  const API = {
    users: '/penny/users',
    navigation: '/penny/navigation',
    records: '/penny/records',
    devices: '/penny/devices',
    history: '/penny/history',
    backup: '/penny/backup',
    contracts: '/penny/contracts',
    documents: '/penny/documents',
  };

  const STATUS_LABELS = {
    malfunction: 'Неисправность',
    info: 'Информация',
    move: 'Перемещение',
    repair: 'Ремонт',
    replace: 'Замена',
    archive: 'Архив',
  };
  // Встроенные SVG-иконки (спрайт лежит в index.html)
  const ICON = name =>
    `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const IMPORTANCE_LABELS = {
    1: '1 - Низкая',
    2: '2 - Средняя',
    3: '3 - Высокая',
  };

  const icons = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',
    settings:
      '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>',
    bookmark:
      '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>',
  };

  let navItems = [],
    records = [],
    devices = [],
    contracts = [],
    currentUser = null,
    currentUserRole = null,
    users = {};
  let editingDeviceId = null;
  let currentTheme = 'dark',
    activeNavId = 'home',
    isPanelExpanded = false,
    editingRecordId = null,
    dateTimeInterval = null;
  let recordsTotal = 0,
    devicesTotal = 0;
  let recordsPage = 1,
    devicesPage = 1;
  let recordsLoading = false,
    devicesLoading = false;
  let recordsAllLoaded = false,
    devicesAllLoaded = false;
  const PAGE_SIZE = 100;
  let deviceSearchCache = {};
  let deviceSearchTimeout = null;

  async function apiGet(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('Ошибка');
    return await r.json();
  }
  async function apiPost(url, data) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await r.json();
    if (!r.ok) throw new Error(result.error || 'Ошибка');
    return result;
  }
  async function apiPut(url, data) {
    const r = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await r.json();
    if (!r.ok) throw new Error(result.error || 'Ошибка');
    return result;
  }
  async function apiDelete(url, data) {
    await fetch(url, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  function showToast(message, type = 'success', opts = {}) {
    let root = document.getElementById('toastRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toastRoot';
      root.className = 'toast-root';
      document.body.appendChild(root);
    }
    const duration = opts.duration || 3400;
    const toast = document.createElement('div');
    toast.className = 'toast toast--' + (type === 'error' ? 'error' : 'success');
    const toastIcon =
      type === 'error' ? ICON('alert-triangle') : ICON('check-circle');
    let inner =
      '<div class="toast__body">' +
      toastIcon +
      `<span>${message}</span>` +
      '</div>';
    if (opts.actionLabel) {
      inner +=
        `<button class="toast__action" type="button">${opts.actionLabel}</button>`;
    }
    inner += '<div class="toast__life" aria-hidden="true"></div>';
    toast.innerHTML = inner;
    // CSS-длительность жизни и задержка исчезновения
    toast.style.setProperty('--toast-duration', duration + 'ms');
    toast.style.setProperty(
      '--toast-out-delay',
      Math.max(0, duration - 350) + 'ms'
    );
    if (opts.onAction) {
      toast.querySelector('.toast__action').addEventListener('click', () => {
        clearTimeout(toast._t);
        toast.remove();
        opts.onAction();
      });
    }
    root.appendChild(toast);
    toast._t = setTimeout(() => toast.remove(), duration);
  }

  // Эффект «волны» на главных кнопках при нажатии (делегирование)
  document.addEventListener('pointerdown', e => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const btn = e.target.closest(
      '.submit-btn, .modal-save-btn, .add-nav-btn, .export-btn, .nav-link'
    );
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const d = Math.max(rect.width, rect.height) * 2;
    const span = document.createElement('span');
    span.className = 'ripple';
    span.style.width = span.style.height = d + 'px';
    span.style.left = e.clientX - rect.left - d / 2 + 'px';
    span.style.top = e.clientY - rect.top - d / 2 + 'px';
    btn.appendChild(span);
    span.addEventListener('animationend', () => span.remove());
  });

  async function loadData() {
    try {
      users = await apiGet(API.users);
    } catch (e) {
      users = {};
    }
    try {
      navItems = await apiGet(API.navigation);
    } catch (e) {
      navItems = [];
    }
    await loadRecordsPage(1, true);
    await loadDevicesPage(1, true);
    try {
      contracts = await apiGet(API.contracts);
    } catch (e) {
      contracts = [];
    }
  }

  async function loadRecordsPage(page, reset = false) {
    if (recordsLoading) return;
    if (!reset && recordsAllLoaded) return;
    recordsLoading = true;
    try {
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('limit', PAGE_SIZE);
      params.set('sort', 'createdAt');
      params.set('order', 'desc');
      const fs = document.getElementById('filterStatus')?.value;
      const fi = document.getElementById('filterImportance')?.value;
      const fp = document.getElementById('filterProduct')?.value;
      const fu = document.getElementById('filterUser')?.value;
      const fsn = document.getElementById('filterSerial')?.value?.trim();
      const ftt = document.getElementById('filterTechType')?.value?.trim();
      const fl = document.getElementById('filterLocation')?.value?.trim();
      const fc = document.getElementById('filterContract')?.value;
      const fdf = document.getElementById('filterDateFrom')?.value;
      const fdt = document.getElementById('filterDateTo')?.value;

      // Виртуальные статусы: repair_done → repair + completed,
      // replace_done → replace + completed
      const isVirtualDone = fs === 'repair_done' || fs === 'replace_done';
      const serverStatus =
        fs === 'repair_done'
          ? 'repair'
          : fs === 'replace_done'
            ? 'replace'
            : fs;

      if (serverStatus) params.set('status', serverStatus);
      if (fi) params.set('importance', fi);
      if (fp) params.set('product', fp);
      if (fu) params.set('username', fu);
      if (fsn) params.set('serialNumber', fsn);
      if (fc) params.set('contract', fc);
      if (fdf) params.set('dateFrom', fdf);
      if (fdt) params.set('dateTo', fdt);
      if (ftt) params.set('search', ftt);
      if (fl) {
        const s = params.get('search') || '';
        params.set('search', s + ' ' + fl);
      }
      const result = await apiGet(API.records + '?' + params.toString());

      // Клиентский фильтр для виртуальных статусов
      let data = result.data;
      if (isVirtualDone) {
        data = data.filter(r => r.completed === true);
      }

      if (reset) {
        records = data;
        recordsPage = 1;
      } else {
        records = [...records, ...data];
        recordsPage = page;
      }
      recordsTotal = isVirtualDone ? data.length : result.total;
      recordsAllLoaded = records.length >= recordsTotal;
      recordsLoading = false;
      updateFilterSummary('records');
      if (reset) {
        renderRecordsTable();
        updateUserFilter();
      } else appendRecordsTable(data);
    } catch (e) {
      recordsLoading = false;
    }
  }

  async function loadDevicesPage(page, reset = false) {
    if (devicesLoading) return;
    if (!reset && devicesAllLoaded) return;
    devicesLoading = true;
    try {
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('limit', PAGE_SIZE);
      params.set('sort', 'createdAt');
      params.set('order', 'desc');
      const fp = document.getElementById('filterDevProduct')?.value;
      const fd = document.getElementById('filterDevDevice')?.value?.trim();
      const fs = document.getElementById('filterDevSerial')?.value?.trim();
      const fl = document.getElementById('filterDevLocation')?.value?.trim();
      if (fp) params.set('product', fp);
      if (fd) params.set('search', fd);
      if (fs) params.set('search', fs);
      if (fl) params.set('search', fl);
      const result = await apiGet(API.devices + '?' + params.toString());
      if (reset) {
        devices = result.data;
        devicesPage = 1;
      } else {
        devices = [...devices, ...result.data];
        devicesPage = page;
      }
      devicesTotal = result.total;
      devicesAllLoaded = devices.length >= devicesTotal;
      devicesLoading = false;
      updateFilterSummary('devices');
      if (reset) {
        renderDevicesTable();
        updateProductSelect();
        updateDeviceFilterSelects();
      } else appendDevicesTable(result.data);
    } catch (e) {
      devicesLoading = false;
    }
  }

  async function searchDevices(query) {
    if (deviceSearchCache[query]) return deviceSearchCache[query];
    try {
      const result = await apiGet(
        API.devices + '/search?q=' + encodeURIComponent(query)
      );
      deviceSearchCache[query] = result;
      setTimeout(() => {
        delete deviceSearchCache[query];
      }, 30000);
      return result;
    } catch (e) {
      return [];
    }
  }

  async function findDeviceBySerial(serialNumber) {
    if (!serialNumber) return null;
    // Из нескольких устройств с одним серийником берём то, у которого есть изделие
    const pickBest = list => list.find(d => d.product) || list[0] || null;
    // Сначала ищем в уже загруженных
    let dev = pickBest(devices.filter(d => d.serialNumber === serialNumber));
    if (dev && dev.product) return dev;
    // Если нет (или в загруженных нет изделия) — идём на сервер
    try {
      const r = await fetch(
        API.devices + '/search?q=' + encodeURIComponent(serialNumber)
      );
      if (r.ok) {
        const results = await r.json();
        const found = pickBest(
          results.filter(d => d.serialNumber === serialNumber)
        );
        if (found) {
          if (!devices.find(d => d.serialNumber === serialNumber)) {
            devices.push(found);
          }
          return found;
        }
      }
    } catch (e) {}
    return dev;
  }

  // Поиск устройства по id (находит и устройства без изделия — те, что
  // создаются из заявок «Перемещение»; используется при откате по журналу)
  async function getDeviceById(deviceId) {
    if (!deviceId) return null;
    try {
      const r = await fetch(
        API.devices + '/search?q=' + encodeURIComponent(deviceId)
      );
      if (!r.ok) return null;
      const list = await r.json();
      return list.find(d => d.id === deviceId) || null;
    } catch (e) {
      return null;
    }
  }

  function setupSuggestions(inpId, sugId, cb) {
    const inp = document.getElementById(inpId),
      sug = document.getElementById(sugId);
    if (!inp || !sug) return;
    let activeIndex = -1;

    const highlightActive = () => {
      const items = [...sug.querySelectorAll('.suggestion-item')];
      items.forEach((it, i) => it.classList.toggle('active', i === activeIndex));
      if (items[activeIndex]) items[activeIndex].scrollIntoView({ block: 'nearest' });
    };

    const applyActive = () => {
      const items = [...sug.querySelectorAll('.suggestion-item')];
      const item = items[activeIndex];
      if (!item) return;
      const d = item._data;
      if (d) {
        cb(d);
        sug.classList.remove('visible');
        activeIndex = -1;
      }
    };

    inp.addEventListener('keydown', function (e) {
      if (!sug.classList.contains('visible')) return;
      const items = [...sug.querySelectorAll('.suggestion-item')];
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIndex = activeIndex < items.length - 1 ? activeIndex + 1 : 0;
        highlightActive();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIndex = activeIndex > 0 ? activeIndex - 1 : items.length - 1;
        highlightActive();
      } else if (e.key === 'Tab') {
        // Одна подсказка — выбираем сразу; несколько — ту, что подсвечена
        if (items.length === 1) activeIndex = 0;
        if (activeIndex >= 0) {
          e.preventDefault();
          applyActive();
        }
      } else if (e.key === 'Enter') {
        if (activeIndex >= 0) {
          e.preventDefault();
          applyActive();
        }
      }
    });

    inp.addEventListener('input', function () {
      const v = this.value.trim();
      sug.innerHTML = '';
      activeIndex = -1;
      if (!v) {
        sug.classList.remove('visible');
        return;
      }
      clearTimeout(deviceSearchTimeout);
      deviceSearchTimeout = setTimeout(async () => {
        const results = await searchDevices(v);
        if (!results.length) {
          sug.classList.remove('visible');
          return;
        }
        sug.innerHTML = '';
        results.forEach(d => {
          const div = document.createElement('div');
          div.className = 'suggestion-item';
          div._data = d;
          div.innerHTML = `<strong>${escapeHtml(d.serialNumber)}</strong> — ${escapeHtml(d.product)} / ${escapeHtml(d.device)}`;
          div.addEventListener('mousedown', function (e) {
            e.preventDefault();
            cb(d);
            sug.classList.remove('visible');
            activeIndex = -1;
          });
          sug.appendChild(div);
        });
        // Если подсказка одна — сразу подсвечиваем (Tab автозаполнит),
        // если несколько — пользователь выбирает стрелками
        activeIndex = results.length === 1 ? 0 : -1;
        highlightActive();
        sug.classList.add('visible');
      }, 300);
    });
    inp.addEventListener('blur', () =>
      setTimeout(() => {
        sug.classList.remove('visible');
        activeIndex = -1;
      }, 200)
    );
    inp.addEventListener('focus', function () {
      if (this.value.trim()) this.dispatchEvent(new Event('input'));
    });
  }

  function setupAllSuggestions() {
    setupSuggestions('recordSerial', 'serialSuggestions', d => {
      document.getElementById('recordSerial').value = d.serialNumber;
      document.getElementById('recordType').value = d.device;
      document.getElementById('recordLocation').value = d.location || '';
      // «Где произошла поломка» — прежнее расположение устройства
      const breakEl = document.getElementById('recordBrokenLocation');
      if (breakEl) breakEl.value = d.location || '';
      const productSelect = document.getElementById('recordProduct');
      if (
        d.product &&
        ![...productSelect.options].some(o => o.value === d.product)
      ) {
        const o = document.createElement('option');
        o.value = d.product;
        o.textContent = d.product;
        productSelect.appendChild(o);
      }
      productSelect.value = d.product;
      refreshCustomSelect(productSelect);
    });
    // Серийный номер изменили вручную — «Где произошла поломка» от прежнего
    // устройства сбрасываем (заполнится при выборе из подсказок или при сохранении)
    document.getElementById('recordSerial')?.addEventListener('input', () => {
      const breakEl = document.getElementById('recordBrokenLocation');
      if (breakEl) breakEl.value = '';
    });
    setupSuggestions('recordReplaceSerial', 'replaceSerialSuggestions', d => {
      document.getElementById('recordReplaceSerial').value = d.serialNumber;
      document.getElementById('recordReplaceType').value = d.device;
      const replaceProductSelect = document.getElementById(
        'recordReplaceProduct'
      );
      if (
        d.product &&
        ![...replaceProductSelect.options].some(o => o.value === d.product)
      ) {
        const o = document.createElement('option');
        o.value = d.product;
        o.textContent = d.product;
        replaceProductSelect.appendChild(o);
      }
      replaceProductSelect.value = d.product;
      refreshCustomSelect(replaceProductSelect);
    });
    setupSuggestions(
      'editNewDeviceSerial',
      'editNewDeviceSerialSuggestions',
      d => {
        document.getElementById('editNewDeviceSerial').value = d.serialNumber;
        document.getElementById('editNewDeviceType').value = d.device || '';
        document.getElementById('editNewDeviceSP').value = d.spRequisites || '';
        document.getElementById('editNewDeviceLSI').value =
          d.lsiRequisites || '';
      }
    );
  }

  async function saveNavigation() {
    try {
      await apiPost(API.navigation, navItems);
    } catch (e) {
      alert('Ошибка сохранения навигации');
    }
  }

  const loadingScreen = document.getElementById('loadingScreen');
  const authContainer = document.getElementById('authContainer');
  const mainInterface = document.getElementById('mainInterface');
  const sidePanel = document.getElementById('sidePanel');
  const togglePanelBtn = document.getElementById('togglePanelBtn');
  const togglePanelIcon = document.getElementById('togglePanelIcon');
  const navMenu = document.getElementById('navMenu');
  const addNavSection = document.getElementById('addNavSection');
  const userAvatar = document.getElementById('userAvatar');
  const userNameDisplay = document.getElementById('userNameDisplay');
  const userRoleDisplay = document.getElementById('userRoleDisplay');
  const logoutBtn = document.getElementById('logoutBtn');
  const themeToggle = document.getElementById('themeToggle');
  const themeMenu = document.getElementById('themeMenu');
  const themeMenuItems = themeMenu
    ? [...themeMenu.querySelectorAll('.theme-menu-item')]
    : [];

  function updateToggleButton() {
    if (isPanelExpanded)
      togglePanelIcon.innerHTML =
        '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>';
    else
      togglePanelIcon.innerHTML =
        '<polyline points="9 18 15 12 9 6"></polyline>';
  }
  function togglePanel() {
    isPanelExpanded = !isPanelExpanded;
    sidePanel.classList.toggle('expanded', isPanelExpanded);
    document.body.classList.toggle('panel-expanded', isPanelExpanded);
    updateToggleButton();
    addNavSection.style.display = isPanelExpanded ? 'block' : 'none';
    positionNavIndicator();
    // панель меняет ширину с CSS-переходом (0.3s) — пересчитываем каплю
    // после окончания анимации, иначе она застрянет на старой ширине
    clearTimeout(togglePanel._recalcT);
    togglePanel._recalcT = setTimeout(() => positionNavIndicator(), 350);
  }
  togglePanelBtn.addEventListener('click', togglePanel);

  function applyTheme(theme) {
    currentTheme = theme;
    localStorage.setItem('navipro_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    const icon = themeToggle.querySelector('svg');
    if (theme === 'dark')
      icon.innerHTML =
        '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
    else
      icon.innerHTML =
        '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    themeMenuItems.forEach(item =>
      item.classList.toggle('active', item.dataset.themeValue === theme)
    );
  }

  function updateUserUI() {
    if (currentUser) {
      userAvatar.textContent = currentUser.charAt(0).toUpperCase();
      userNameDisplay.textContent = currentUser;
      logoutBtn.classList.add('visible');
      userRoleDisplay.textContent =
        currentUserRole === 'admin' ? 'Админ' : 'Пользователь';
      userRoleDisplay.className =
        'user-role' + (currentUserRole === 'admin' ? ' admin' : '');
      document.getElementById('recordUser').value = currentUser;
      document.getElementById('recordRequest').value = getNextRequestNumber();
      updateDateTime();
    } else {
      userAvatar.textContent = 'G';
      userNameDisplay.textContent = 'Гость';
      logoutBtn.classList.remove('visible');
      userRoleDisplay.textContent = '';
      userRoleDisplay.className = 'user-role';
    }
  }

  function updateDateTime() {
    const now = new Date();
    const el = document.getElementById('recordDateTime');
    if (el)
      el.value = now.toLocaleString('ru-RU', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
  }

  function updateProductSelect() {
    const select = document.getElementById('recordProduct');
    if (select) {
      const cv = select.value;
      select.innerHTML = '<option value="">Выберите изделие...</option>';
      [...new Set(devices.map(d => d.product))].sort().forEach(p => {
        const o = document.createElement('option');
        o.value = p;
        o.textContent = p;
        select.appendChild(o);
      });
      select.value = cv;
      refreshCustomSelect(select);
    }
    const rp = document.getElementById('recordReplaceProduct');
    if (rp) {
      const cv = rp.value;
      rp.innerHTML = '<option value="">Выберите изделие...</option>';
      [...new Set(devices.map(d => d.product))].sort().forEach(p => {
        const o = document.createElement('option');
        o.value = p;
        o.textContent = p;
        rp.appendChild(o);
      });
      rp.value = cv;
      refreshCustomSelect(rp);
    }
    const fp = document.getElementById('filterProduct');
    if (fp) {
      const cv = fp.value;
      fp.innerHTML = '<option value="">Все изделия</option>';
      [...new Set(devices.map(d => d.product))].sort().forEach(p => {
        const o = document.createElement('option');
        o.value = p;
        o.textContent = p;
        fp.appendChild(o);
      });
      fp.value = cv;
      refreshCustomSelect(fp);
    }
  }

  function updateUserFilter() {
    const fu = document.getElementById('filterUser');
    if (!fu) return;
    const cv = fu.value;
    fu.innerHTML = '<option value="">Все пользователи</option>';
    [...new Set(records.map(r => r.username).filter(Boolean))]
      .sort()
      .forEach(u => {
        const o = document.createElement('option');
        o.value = u;
        o.textContent = u;
        fu.appendChild(o);
      });
    fu.value = cv;
    refreshCustomSelect(fu);
  }

  // Сессия: после входа обновление страницы не выкидывает из аккаунта
  // в течение 30 минут (отсчёт от момента входа; вкладка закрыта — сессия сброшена)
  const SESSION_KEY = 'penny_session';
  const SESSION_TTL_MS = 30 * 60 * 1000;
  function saveSession(username) {
    try {
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ user: username, loginAt: Date.now() })
      );
    } catch (e) {}
  }
  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }
  function restoreSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (!s || !s.user || !s.loginAt) return false;
      if (Date.now() - s.loginAt > SESSION_TTL_MS || !users[s.user]) {
        clearSession();
        return false;
      }
      login(s.user);
      return true;
    } catch (e) {
      return false;
    }
  }

  function login(username) {
    const user = users[username];
    currentUser = username;
    currentUserRole = user ? user.role : 'user';
    // При каждом входе показываем только «Главную»: сбрасываем раздел,
    // оставшийся от предыдущей сессии, ДО отрисовки меню (иначе меню
    // подсветит старый раздел, а на главном поле останутся две
    // активные страницы)
    activeNavId = 'home';
    document
      .querySelectorAll('.page-content')
      .forEach(p => p.classList.remove('active'));
    updateUserUI();
    authContainer.classList.add('hidden');
    mainInterface.classList.add('visible');
    sidePanel.classList.add('expanded');
    document.body.classList.add('panel-expanded');
    isPanelExpanded = true;
    updateToggleButton();
    addNavSection.style.display = 'block';
    document
      .querySelectorAll('.admin-only-btn')
      .forEach(btn =>
        btn.classList.toggle('hidden', currentUserRole !== 'admin')
      );
    updateInstructionsTabs();
    renderNavMenu();
    updateProductSelect();
    initFilters();
    initEditModal();
    initInstructionTabs();
    initDevicesFilters();
    initCreateSectionModal();
    initExportButtons();
    initImportButtons();
    initDocUpload();
    initAddRecordModal();
    initAddDeviceModal();
    initContractModals();
    initDeviceInfoModal();
    initFilterSummary();
    initDevicesSelection();
    initCustomSelects();
    document.getElementById('recordRequest').value = getNextRequestNumber();
    document.getElementById('homePage').classList.add('active');
    if (dateTimeInterval) clearInterval(dateTimeInterval);
    dateTimeInterval = setInterval(updateDateTime, 1000);
  }

  function logout() {
    clearSession();
    selectedDevices.clear();
    filtersRestored = { records: false, devices: false };
    currentUser = null;
    currentUserRole = null;
    updateUserUI();
    sidePanel.classList.remove('expanded');
    document.body.classList.remove('panel-expanded');
    isPanelExpanded = false;
    updateToggleButton();
    mainInterface.classList.remove('visible');
    authContainer.classList.remove('hidden');
    document
      .querySelectorAll('.admin-only-btn')
      .forEach(btn => btn.classList.add('hidden'));
    if (dateTimeInterval) {
      clearInterval(dateTimeInterval);
      dateTimeInterval = null;
    }
  }

  document.getElementById('loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value;
    const el = document.getElementById('loginError');
    el.classList.remove('visible');
    if (!u || !p) {
      el.textContent = 'Заполните все поля';
      el.classList.add('visible');
      return;
    }
    const user = users[u];
    if (!user) {
      el.textContent = 'Пользователь не найден';
      el.classList.add('visible');
      return;
    }
    if (user.password !== p) {
      el.textContent = 'Неверный пароль';
      el.classList.add('visible');
      return;
    }
    saveSession(u);
    login(u);
  });

  document
    .getElementById('registerForm')
    .addEventListener('submit', async e => {
      e.preventDefault();
      const u = document.getElementById('regUser').value.trim();
      const p = document.getElementById('regPass').value;
      const pc = document.getElementById('regPassConfirm').value;
      const el = document.getElementById('registerError');
      const sl = document.getElementById('registerSuccess');
      el.classList.remove('visible');
      sl.classList.remove('visible');
      if (!u || !p || !pc) {
        el.textContent = 'Заполните все поля';
        el.classList.add('visible');
        return;
      }
      if (u.length < 3) {
        el.textContent = 'Логин не менее 3 символов';
        el.classList.add('visible');
        return;
      }
      if (p.length < 4) {
        el.textContent = 'Пароль не менее 4 символов';
        el.classList.add('visible');
        return;
      }
      if (p !== pc) {
        el.textContent = 'Пароли не совпадают';
        el.classList.add('visible');
        return;
      }
      try {
        await apiPost(API.users, {
          username: u,
          password: p,
          role: 'user',
        });
        users[u] = {
          password: p,
          role: 'user',
          createdAt: new Date().toISOString(),
        };
        sl.textContent = 'Регистрация успешна!';
        sl.classList.add('visible');
        document.getElementById('regUser').value = '';
        document.getElementById('regPass').value = '';
        document.getElementById('regPassConfirm').value = '';
        setTimeout(() => {
          document
            .querySelectorAll('.auth-tab')
            .forEach(t => t.classList.remove('active'));
          document
            .querySelector('.auth-tab[data-tab="login"]')
            .classList.add('active');
          document.getElementById('loginForm').style.display = 'flex';
          document.getElementById('registerForm').style.display = 'none';
          document.getElementById('loginUser').value = u;
        }, 1500);
      } catch (err) {
        el.textContent = err.message;
        el.classList.add('visible');
      }
    });

  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document
        .querySelectorAll('.auth-tab')
        .forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('loginForm').style.display =
        tab.dataset.tab === 'login' ? 'flex' : 'none';
      document.getElementById('registerForm').style.display =
        tab.dataset.tab === 'register' ? 'flex' : 'none';
    });
  });

  themeToggle.addEventListener('click', e => {
    e.stopPropagation();
    if (themeMenu.classList.contains('open')) closeThemeMenu();
    else openThemeMenu();
  });
  themeMenuItems.forEach(item => {
    item.addEventListener('click', () => {
      // На время смены темы вешаем на <html> класс для плавных переходов.
      // Принудительный reflow между добавлением класса и сменой темы нужен,
      // чтобы браузер зафиксировал начальные значения и переход сработал.
      document.documentElement.classList.add('theme-switching');
      void document.documentElement.offsetWidth;
      applyTheme(item.dataset.themeValue);
      closeThemeMenu();
      clearTimeout(themeMenu._themeT);
      themeMenu._themeT = setTimeout(() => {
        document.documentElement.classList.remove('theme-switching');
      }, 450);
    });
  });
  // Меню отрисовано вне .side-panel (у панели overflow:hidden и backdrop-filter,
  // из-за которого fixed-потомок позиционировался бы относительно панели), поэтому
  // позиционируем его по координатам кнопки в момент открытия и при движениях.
  function positionThemeMenu() {
    const r = themeToggle.getBoundingClientRect();
    const mw = themeMenu.offsetWidth;
    const mh = themeMenu.offsetHeight;
    let left = r.right - mw;
    if (left < 8) left = r.left;
    const spaceBelow = window.innerHeight - r.bottom;
    let top = spaceBelow >= mh ? r.bottom + 4 : r.top - mh - 4;
    if (top < 8) top = r.bottom + 4;
    themeMenu.style.left = Math.max(8, left) + 'px';
    themeMenu.style.top = top + 'px';
  }
  function openThemeMenu() {
    themeMenu.classList.add('open');
    themeToggle.setAttribute('aria-expanded', 'true');
    positionThemeMenu();
  }
  function closeThemeMenu() {
    themeMenu.classList.remove('open');
    themeToggle.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('click', e => {
    if (
      themeMenu.classList.contains('open') &&
      !e.target.closest('#themeMenu') &&
      !e.target.closest('#themeToggle')
    )
      closeThemeMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && themeMenu.classList.contains('open'))
      closeThemeMenu();
  });
  window.addEventListener('resize', () => {
    if (themeMenu.classList.contains('open')) positionThemeMenu();
  });
  logoutBtn.addEventListener('click', e => {
    e.stopPropagation();
    logout();
  });

  function generateId() {
    return 'nav_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }
  function escapeHtml(text) {
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

  // Плавная смена страниц: кроссфейд всего экрана убран (воспринимался как
  // «затухание»). «Живость» дают CSS-анимации cardPop/rowIn. opacity в
  // анимациях не используется намеренно: иначе во время перехода у плиток
  // с backdrop-filter блюр «включается» скачком в конце анимации.
  function switchPage(fn) {
    fn();
  }

  // Прокрутка к верхней позиции раздела. Цель — САМЫЙ ВЕРХ документа (0):
  // scrollIntoView(block:'start') прижимал верх раздела к краю окна и «съедал»
  // верхний padding у .main-content (оставался scrollTop ≈ 1rem, приходилось
  // доскролливать вверх, чтобы отступ стал виден). Трансформ-анимаций (translateY)
  // на .page-content нет, поэтому цель не смещается и скролл получается точным.
  function scrollMainToTop() {
    if (!document.querySelector('.page-content.active')) return;
    const mainContent = document.querySelector('.main-content');
    if (mainContent && mainContent.scrollTop) {
      mainContent.scrollTop = 0; // на случай, если контейнер стал скроллером
    }
    const smooth =
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  }

  function ensureNavIndicator() {
    let ind = navMenu.querySelector('.nav-indicator');
    if (!ind) {
      ind = document.createElement('div');
      ind.className = 'nav-indicator';
      ind.setAttribute('aria-hidden', 'true');
    }
    return ind;
  }

  // fromPos: { top, height, left } — стартовая позиция для плавного перелёта капли.
  // Без fromPos индикатор мгновенно встаёт на активный пункт.
  function positionNavIndicator(fromPos) {
    const active = navMenu.querySelector('.nav-link.active');
    const li = active && active.closest('.nav-item');
    if (!li) return;
    const ind = ensureNavIndicator();
    const toTop = li.offsetTop;
    const toHeight = li.offsetHeight;
    // Развёрнутая панель: широкая капля 220px с отступом 10px слева.
    // Свёрнутая: капля 35px, прижатая к левому краю (left: 7px).
    const indWidth = isPanelExpanded ? 220 : 35;
    const toLeft = isPanelExpanded ? 10 : 7;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (fromPos && !reduceMotion) {
      ind.classList.add('moving');
      ind.style.transition = 'none';
      ind.style.top = fromPos.top + 'px';
      ind.style.height = fromPos.height + 'px';
      if (fromPos.left != null) ind.style.left = fromPos.left + 'px';
      ind.offsetHeight; // принудительный reflow: фиксируем стартовую позицию
      ind.style.transition = '';
      requestAnimationFrame(() => {
        ind.style.top = toTop + 'px';
        ind.style.height = toHeight + 'px';
        ind.style.left = toLeft + 'px';
        ind.style.width = indWidth + 'px';
      });
      clearTimeout(ind._settleT);
      ind._settleT = setTimeout(() => {
        ind.classList.remove('moving');
        ind.classList.add('settled');
        setTimeout(() => ind.classList.remove('settled'), 450);
      }, 540);
    } else {
      ind.classList.remove('moving', 'settled');
      ind.style.transition = 'none';
      ind.style.top = toTop + 'px';
      ind.style.height = toHeight + 'px';
      ind.style.left = toLeft + 'px';
      ind.style.width = indWidth + 'px';
      ind.offsetHeight;
      ind.style.transition = '';
    }
  }

  function renderNavMenu(fromPos) {
    const indicator = ensureNavIndicator();
    navMenu.innerHTML = '';
    navMenu.appendChild(indicator);
    const visibleItems = navItems.filter(item => {
      if (item.id === 'instructions' || item.id === 'all_devices') return true;
      if (item.adminOnly && currentUserRole !== 'admin') return false;
      if (item.isDefault) return true;
      if (
        item.isCustom &&
        item.createdBy !== currentUser &&
        currentUserRole !== 'admin'
      )
        return false;
      return true;
    });
    const instructionsItem = {
      id: 'instructions',
      label: 'Инструкции',
      icon: 'bookmark',
      isDefault: true,
    };
    const allItems = [...visibleItems, instructionsItem];
    allItems.forEach(item => {
      const li = document.createElement('li');
      li.className = 'nav-item';
      if (!item.isDefault) li.classList.add('user-added');
      const button = document.createElement('button');
      button.className =
        'nav-link' + (item.id === activeNavId ? ' active' : '');
      button.innerHTML =
        (icons[item.icon] || icons.star) +
        `<span>${escapeHtml(item.label)}</span>`;
      if (!isPanelExpanded) button.title = item.label;
      button.addEventListener('click', () => {
        const indicator = navMenu.querySelector('.nav-indicator');
        const fromPos =
          indicator && indicator.style.top
            ? {
                top: parseFloat(indicator.style.top),
                height: indicator.offsetHeight,
                left: indicator.style.left
                  ? parseFloat(indicator.style.left)
                  : null,
              }
            : null;
        activeNavId = item.id;
        renderNavMenu(fromPos);
        switchPage(() => {
          document
            .querySelectorAll('.page-content')
            .forEach(p => p.classList.remove('active'));
          if (item.id === 'home')
            document.getElementById('homePage').classList.add('active');
          else if (item.id === 'all_devices') {
            document.getElementById('allDevicesPage').classList.add('active');
            renderDevicesTable();
          } else if (item.id === 'contracts') {
            document.getElementById('contractsPage').classList.add('active');
            renderContractsTable();
          } else if (item.id === 'statistics') {
            document.getElementById('statisticsPage').classList.add('active');
            loadStatistics();
          } else if (item.id === 'instructions') {
            document.getElementById('instructionsPage').classList.add('active');
            switchInstructionTab(
              currentUserRole === 'admin' ? 'admin_guide' : 'user_guide'
            );
          } else if (item.isCustom) renderCustomSection(item);
        });
        scrollMainToTop();
      });
      if (
        !item.isDefault &&
        item.id !== 'instructions' &&
        currentUserRole === 'admin'
      ) {
        const delBtn = document.createElement('button');
        delBtn.className = 'delete-nav-btn';
        delBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
        delBtn.addEventListener('click', e => {
          e.stopPropagation();
          deleteNavItem(item.id);
        });
        li.appendChild(delBtn);
      }
      li.appendChild(button);
      navMenu.appendChild(li);
    });
    positionNavIndicator(fromPos);
  }

  async function deleteNavItem(navId) {
    const item = navItems.find(i => i.id === navId);
    if (!item || item.isDefault) return;
    if (currentUserRole !== 'admin' && item.createdBy !== currentUser) {
      alert('Вы можете удалять только свои таблицы');
      return;
    }
    if (confirm(`Удалить "${item.label}"?`)) {
      navItems = navItems.filter(i => i.id !== navId);
      await saveNavigation();
      if (item.isCustom) {
        try {
          await fetch('/penny/sections/' + item.id + '?deleteFile=true', {
            method: 'DELETE',
          });
        } catch (e) {}
      }
      const pageEl = document.getElementById('page_' + navId);
      if (pageEl) pageEl.remove();
      if (activeNavId === navId) activeNavId = 'home';
      renderNavMenu();
      switchPage(() => {
        document
          .querySelectorAll('.page-content')
          .forEach(p => p.classList.remove('active'));
        document.getElementById('homePage').classList.add('active');
      });
      scrollMainToTop();
    }
  }

  let tempSectionConfig = { tableColumns: [], fields: [], filters: [] };
  function openCreateSectionModal() {
    document.getElementById('createSectionModal').classList.add('active');
    document.getElementById('sectionName').value = '';
    tempSectionConfig = {
      tableColumns: [
        { id: 'col_1', label: 'Дата', inForm: false, inFilter: false },
        { id: 'col_2', label: 'Статус', inForm: true, inFilter: true },
        {
          id: 'col_3',
          label: 'Серийный номер',
          inForm: true,
          inFilter: true,
        },
      ],
      fields: [],
      filters: [],
    };
    syncFieldsFromColumns();
    syncFiltersFromColumns();
    renderTableColumnsList();
    renderFieldsList();
    renderFiltersList();
    switchConstructorTab('tab-general');
  }
  function closeCreateSectionModal() {
    document.getElementById('createSectionModal').classList.remove('active');
  }
  function switchConstructorTab(tabId) {
    document
      .querySelectorAll('.constructor-tab')
      .forEach(t => t.classList.remove('active'));
    const tab = document.querySelector(`.constructor-tab[data-tab="${tabId}"]`);
    if (tab) tab.classList.add('active');
    document.querySelectorAll('.constructor-content').forEach(c => {
      c.classList.remove('active');
      c.style.display = 'none';
    });
    const content = document.getElementById(tabId);
    if (content) {
      content.classList.add('active');
      content.style.display = 'block';
    }
    if (tabId === 'tab-fields') {
      syncFieldsFromColumns();
      renderFieldsList();
    }
    if (tabId === 'tab-filters') {
      syncFiltersFromColumns();
      renderFiltersList();
    }
    if (tabId === 'tab-table') renderTableColumnsList();
  }
  function syncFieldsFromColumns() {
    const cif = tempSectionConfig.tableColumns.filter(c => c.inForm);
    tempSectionConfig.fields = tempSectionConfig.fields.filter(f =>
      cif.some(c => c.id === f.columnId)
    );
    cif.forEach(c => {
      if (!tempSectionConfig.fields.find(f => f.columnId === c.id))
        tempSectionConfig.fields.push({
          columnId: c.id,
          label: c.label,
          type: 'text',
          required: false,
          hasHint: false,
          options: [],
        });
      else {
        const f = tempSectionConfig.fields.find(f => f.columnId === c.id);
        if (f) f.label = c.label;
      }
    });
  }
  function syncFiltersFromColumns() {
    const cif = tempSectionConfig.tableColumns.filter(c => c.inFilter);
    tempSectionConfig.filters = tempSectionConfig.filters.filter(f =>
      cif.some(c => c.id === f.columnId)
    );
    cif.forEach(c => {
      if (!tempSectionConfig.filters.find(f => f.columnId === c.id))
        tempSectionConfig.filters.push({
          columnId: c.id,
          label: c.label,
          type: 'text',
        });
      else {
        const f = tempSectionConfig.filters.find(f => f.columnId === c.id);
        if (f) f.label = c.label;
      }
    });
  }
  function renderTableColumnsList() {
    const container = document.getElementById('tableColumnsList');
    if (!container) return;
    container.innerHTML = '';
    tempSectionConfig.tableColumns.forEach((c, i) => {
      const card = document.createElement('div');
      card.className = 'field-config-card';
      card.innerHTML = `<div class="field-header"><input type="text" class="field-name-input" value="${c.label}" data-index="${i}"><button type="button" class="remove-field-btn" data-index="${i}">Удалить</button></div><div class="field-options"><label><input type="checkbox" class="column-in-form" data-index="${i}" ${c.inForm ? 'checked' : ''}> В форме</label><label><input type="checkbox" class="column-in-filter" data-index="${i}" ${c.inFilter ? 'checked' : ''}> В фильтре</label></div>`;
      container.appendChild(card);
    });
    container.querySelectorAll('.field-name-input').forEach(inp =>
      inp.addEventListener('input', function () {
        tempSectionConfig.tableColumns[parseInt(this.dataset.index)].label =
          this.value;
      })
    );
    container.querySelectorAll('.remove-field-btn').forEach(btn =>
      btn.addEventListener('click', function () {
        tempSectionConfig.tableColumns.splice(parseInt(this.dataset.index), 1);
        renderTableColumnsList();
      })
    );
    container.querySelectorAll('.column-in-form').forEach(cb =>
      cb.addEventListener('change', function () {
        tempSectionConfig.tableColumns[parseInt(this.dataset.index)].inForm =
          this.checked;
      })
    );
    container.querySelectorAll('.column-in-filter').forEach(cb =>
      cb.addEventListener('change', function () {
        tempSectionConfig.tableColumns[parseInt(this.dataset.index)].inFilter =
          this.checked;
      })
    );
  }
  function renderFieldsList() {
    const container = document.getElementById('fieldsList');
    if (!container) return;
    container.innerHTML = '';
    if (!tempSectionConfig.fields.length) {
      container.innerHTML =
        '<p style="color:var(--text-secondary);text-align:center;padding:1rem;">Нет полей.</p>';
      return;
    }
    tempSectionConfig.fields.forEach((f, i) => {
      const card = document.createElement('div');
      card.className = 'field-config-card';
      card.innerHTML = `<div class="field-header"><span style="font-weight:600;color:var(--text-primary);">${f.label}</span><select class="field-type-select" data-index="${i}"><option value="text" ${f.type === 'text' ? 'selected' : ''}>Текст</option><option value="select" ${f.type === 'select' ? 'selected' : ''}>Список</option><option value="textarea" ${f.type === 'textarea' ? 'selected' : ''}>Много текста</option></select></div><div class="field-options"><label><input type="checkbox" class="field-required" data-index="${i}" ${f.required ? 'checked' : ''}> Обязательное</label><label><input type="checkbox" class="field-hint" data-index="${i}" ${f.hasHint ? 'checked' : ''}> Подсказки</label>${f.type === 'select' ? `<input type="text" class="field-options-input" data-index="${i}" placeholder="Опции через запятую" value="${(f.options || []).join(',')}" style="flex:1;min-width:150px;">` : ''}</div>`;
      container.appendChild(card);
    });
    container.querySelectorAll('.field-type-select').forEach(s =>
      s.addEventListener('change', function () {
        tempSectionConfig.fields[parseInt(this.dataset.index)].type =
          this.value;
        renderFieldsList();
      })
    );
    container.querySelectorAll('.field-required').forEach(cb =>
      cb.addEventListener('change', function () {
        tempSectionConfig.fields[parseInt(this.dataset.index)].required =
          this.checked;
      })
    );
    container.querySelectorAll('.field-hint').forEach(cb =>
      cb.addEventListener('change', function () {
        tempSectionConfig.fields[parseInt(this.dataset.index)].hasHint =
          this.checked;
      })
    );
    container.querySelectorAll('.field-options-input').forEach(inp =>
      inp.addEventListener('input', function () {
        tempSectionConfig.fields[parseInt(this.dataset.index)].options =
          this.value
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
      })
    );
  }
  function renderFiltersList() {
    const container = document.getElementById('filtersList');
    if (!container) return;
    container.innerHTML = '';
    if (!tempSectionConfig.filters.length) {
      container.innerHTML =
        '<p style="color:var(--text-secondary);text-align:center;padding:1rem;">Нет фильтров.</p>';
      return;
    }
    tempSectionConfig.filters.forEach((f, i) => {
      const card = document.createElement('div');
      card.className = 'field-config-card';
      card.innerHTML = `<div class="field-header"><span style="font-weight:600;color:var(--text-primary);">${f.label}</span><select class="filter-type-select" data-index="${i}"><option value="text" ${f.type === 'text' ? 'selected' : ''}>Поиск</option><option value="select" ${f.type === 'select' ? 'selected' : ''}>Список</option></select></div>`;
      container.appendChild(card);
    });
    container.querySelectorAll('.filter-type-select').forEach(s =>
      s.addEventListener('change', function () {
        tempSectionConfig.filters[parseInt(this.dataset.index)].type =
          this.value;
      })
    );
  }
  async function createCustomSection(e) {
    e.preventDefault();
    const name = document.getElementById('sectionName').value.trim();
    if (!name) {
      alert('Введите название');
      return;
    }
    if (!tempSectionConfig.tableColumns.length) {
      alert('Добавьте колонки');
      return;
    }
    const section = {
      id: generateId(),
      label: name,
      icon: document.getElementById('sectionIcon')?.value || 'star',
      isDefault: false,
      createdBy: currentUser,
      isCustom: true,
      config: {
        tableColumns: tempSectionConfig.tableColumns,
        fields: tempSectionConfig.fields,
        filters: tempSectionConfig.filters,
      },
    };
    navItems.push(section);
    await saveNavigation();
    closeCreateSectionModal();
    activeNavId = section.id;
    renderNavMenu();
    renderCustomSection(section);
    scrollMainToTop();
  }
  function initCreateSectionModal() {
    document
      .getElementById('closeCreateSectionModal')
      ?.addEventListener('click', closeCreateSectionModal);
    document
      .getElementById('cancelCreateSectionBtn')
      ?.addEventListener('click', closeCreateSectionModal);
    document
      .getElementById('createSectionModal')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeCreateSectionModal();
      });
    document
      .getElementById('createSectionForm')
      ?.addEventListener('submit', createCustomSection);
    document.querySelectorAll('.constructor-tab').forEach(t =>
      t.addEventListener('click', function () {
        switchConstructorTab(this.dataset.tab);
      })
    );
    const addColumnBtn = document.getElementById('addColumnBtn');
    if (addColumnBtn) {
      const newBtn = addColumnBtn.cloneNode(true);
      addColumnBtn.parentNode.replaceChild(newBtn, addColumnBtn);
      newBtn.addEventListener('click', () => {
        tempSectionConfig.tableColumns.push({
          id: 'col_' + Date.now(),
          label: 'Новая колонка',
          inForm: true,
          inFilter: false,
        });
        renderTableColumnsList();
      });
    }
  }

  function renderCustomSection(section) {
    const existing = document.getElementById('page_' + section.id);
    if (existing) {
      switchPage(() => {
        document
          .querySelectorAll('.page-content')
          .forEach(p => p.classList.remove('active'));
        existing.classList.add('active');
      });
      return;
    }
    const config = section.config || {},
      tc = config.tableColumns || [],
      flds = config.fields || [],
      flts = config.filters || [];
    const div = document.createElement('div');
    div.className = 'page-content active' + (tc.length ? ' fill-page' : '');
    div.id = 'page_' + section.id;
    let fh = '';
    flds.forEach(f => {
      const req = f.required ? ' *' : '',
        ra = f.required ? 'required' : '';
      if (f.type === 'select')
        fh += `<div class="form-group"><label>${f.label}${req}</label><select class="custom-field" data-field="${f.columnId}" ${ra}><option value="">Выберите...</option>${(f.options || []).map(o => `<option value="${o}">${o}</option>`).join('')}</select></div>`;
      else if (f.type === 'textarea')
        fh += `<div class="form-group" style="grid-column:1/-1;"><label>${f.label}${req}</label><textarea class="custom-field" data-field="${f.columnId}" rows="2" ${ra}></textarea></div>`;
      else
        fh += `<div class="form-group"><label>${f.label}${req}</label><input type="text" class="custom-field" data-field="${f.columnId}" ${ra}></div>`;
    });
    let flh = '';
    flts.forEach(f => {
      if (f.type === 'select')
        flh += `<select class="custom-filter" data-field="${f.columnId}"><option value="">${f.label}</option></select>`;
      else
        flh += `<input type="text" class="custom-filter" data-field="${f.columnId}" placeholder="${f.label}...">`;
    });
    if (flts.length)
      flh +=
        '<button class="reset-filters-btn custom-reset-filters">' +
        ICON('refresh') +
        ' Сбросить</button>';
    flh +=
      '<button class="export-btn custom-export-btn">' +
      ICON('download') +
      ' Экспорт CSV</button>';
    let th = '';
    tc.forEach(c => (th += `<th>${c.label}</th>`));
    th += '<th>Действ.</th>';
    div.innerHTML = `<div class="content-card content-card--top"><span class="badge">${ICON('clipboard')} ${escapeHtml(section.createdBy)}</span><h1>${escapeHtml(section.label)}</h1>${flds.length ? `<form class="record-form custom-record-form">${fh}<button type="submit" class="submit-btn">Добавить</button></form>` : ''}${tc.length ? `<h2>Таблица</h2>${flts.length ? `<div class="filter-bar custom-filter-bar">${flh}</div>` : ''}` : ''}</div>${tc.length ? `<div class="content-card content-card--table"><div class="table-container"><table><thead><tr>${th}</tr></thead><tbody class="custom-table-body" id="tbody_${section.id}"><tr><td colspan="${tc.length + 1}" class="no-records">Нет записей</td></tr></tbody></table></div></div>` : ''}`;
    document.querySelector('.main-content').appendChild(div);
    const form = div.querySelector('.custom-record-form');
    if (form)
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const rd = {
          username: currentUser,
          sectionId: section.id,
          customFields: {},
          createdAt: new Date().toISOString(),
        };
        let err = false;
        flds.forEach(f => {
          const inp = form.querySelector(`[data-field="${f.columnId}"]`);
          if (f.required && inp && !inp.value.trim()) {
            alert(`Поле "${f.label}" обязательно`);
            err = true;
          }
          if (inp) rd.customFields[f.columnId] = inp.value.trim();
        });
        if (err) return;
        try {
          const r = await fetch('/penny/sections/' + section.id, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rd),
          });
          if (!r.ok) throw new Error('');
          const result = await r.json();
          form.reset();
          renderCustomTableBody(section, result.record);
          showToast('Запись успешно добавлена');
        } catch (ex) {
          alert('Ошибка');
        }
      });
    const expBtn = div.querySelector('.custom-export-btn');
    if (expBtn)
      expBtn.addEventListener('click', async () => {
        try {
          const r = await fetch('/penny/sections/' + section.id);
          if (!r.ok) return;
          const data = await r.json();
          const cols = tc.map(c => ({ id: c.id, label: c.label }));
          exportToCSV(
            data.map(r => {
              const row = {};
              cols.forEach(c => {
                row[c.id] =
                  r.customFields && r.customFields[c.id]
                    ? r.customFields[c.id]
                    : '';
              });
              return row;
            }),
            cols,
            section.label + '_' + new Date().toISOString().slice(0, 10)
          );
        } catch (e) {}
      });
    loadCustomSectionRecords(section);
  }
  async function loadCustomSectionRecords(section) {
    try {
      const r = await fetch('/penny/sections/' + section.id);
      if (!r.ok) return;
      const data = await r.json();
      const tb = document.getElementById('tbody_' + section.id);
      if (tb && data.length) {
        const nr = tb.querySelector('.no-records');
        if (nr) tb.innerHTML = '';
      }
      data.forEach(rec => renderCustomTableBody(section, rec));
    } catch (e) {}
  }
  function renderCustomTableBody(section, record) {
    const tb = document.getElementById('tbody_' + section.id);
    if (!tb) return;
    const nr = tb.querySelector('.no-records');
    if (nr) tb.innerHTML = '';
    const tc = section.config?.tableColumns || [];
    const tr = document.createElement('tr');
    tr.style.setProperty('--i', String(tb.children.length));
    let rh = '';
    tc.forEach(c => {
      let v = '-';
      if (record.customFields?.[c.id])
        v = escapeHtml(record.customFields[c.id]);
      if (c.id === 'col_1' && record.createdAt)
        v = new Date(record.createdAt).toLocaleString('ru-RU');
      rh += `<td>${v}</td>`;
    });
    rh += '<td><button class="delete-btn">' + ICON('trash') + '</button></td>';
    tr.innerHTML = rh;
    tr.querySelector('.delete-btn')?.addEventListener('click', async () => {
      if (confirm('Удалить?')) {
        try {
          await fetch('/penny/sections/' + section.id, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: record.id }),
          });
          tr.remove();
          if (!tb.children.length)
            tb.innerHTML = `<tr><td colspan="${tc.length + 1}" class="no-records">Нет записей</td></tr>`;
        } catch (e) {}
      }
    });
    tb.appendChild(tr);
    attachCellTitles(tr);
  }

  function setupStatusChange() {
    const statusSelect = document.getElementById('recordStatus');
    if (!statusSelect) return;
    const allConditionalFields = [
      'newLocationField',
      'malfunctionDateField',
      'brokenLocationField',
      'recoveryDateField',
      'replaceTitleField',
      'replaceSerialField',
      'replaceProductField',
      'replaceTypeField',
      'replaceLocationField',
    ];
    statusSelect.addEventListener('change', function () {
      const st = this.value;
      allConditionalFields.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('visible');
      });
      const replaceTitle = document.getElementById('replaceTitleField');
      if (replaceTitle) replaceTitle.style.display = 'none';
      const locationInput = document.getElementById('recordLocation');
      if (locationInput) {
        locationInput.removeAttribute('readonly');
        locationInput.style.opacity = '';
        locationInput.style.cursor = '';
      }
      if (st === 'move') {
        document.getElementById('newLocationField')?.classList.add('visible');
      }
      if (st === 'malfunction') {
        [
          'malfunctionDateField',
          'brokenLocationField',
          'recoveryDateField',
          'replaceSerialField',
          'replaceProductField',
          'replaceTypeField',
          'replaceLocationField',
        ].forEach(id => {
          document.getElementById(id)?.classList.add('visible');
        });
        if (replaceTitle) replaceTitle.style.display = 'block';
        // Расположение — расположение самого устройства (редактируемое),
        // «Где произошла поломка» — его прежнее расположение (заполняется само)
        const breakEl = document.getElementById('recordBrokenLocation');
        if (breakEl && !breakEl.value.trim() && locationInput)
          breakEl.value = locationInput.value.trim();
      }
    });
  }

  setupAllSuggestions();
  setupStatusChange();

  function getSerialDisplay(r) {
    return escapeHtml(r.serialNumber);
  }
  function getTypeDisplay(r) {
    return escapeHtml(r.techType || '-');
  }
  function getLocationDisplay(r) {
    let d = escapeHtml(r.location || '-');
    if (r.status === 'move' && r.newLocation)
      d += ` → <span style="color:var(--accent);">${escapeHtml(r.newLocation)}</span>`;
    return d;
  }

  // Текстовая ячейка таблицы: ужимаем в одну строку с многоточием (.td-ellipsis)
  // и добавляем title с полным текстом — подсказка при наведении, как в «Характеристиках».
  function attachCellTitles(tb) {
    if (!tb) return;
    tb.querySelectorAll('td').forEach(td => {
      if (
        td.classList.contains('no-records') ||
        td.querySelector('.action-buttons, button, span, select, input, br')
      )
        return;
      td.classList.add('td-ellipsis');
      const t = (td.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && t !== '-') td.setAttribute('title', t);
    });
  }

  function renderRecordsTable() {
    const tb = document.getElementById('recordsTableBody');
    if (!tb) return;
    tb.innerHTML = '';
    if (!records.length) {
      tb.innerHTML =
        '<tr><td colspan="11" class="no-records">Нет записей</td></tr>';
      return;
    }
    records.forEach(r => renderRecordRow(r, tb));
    attachCellTitles(tb);
    if (!recordsAllLoaded) {
      const tr = document.createElement('tr');
      tr.id = 'recordsLoader';
      tr.innerHTML =
        '<td colspan="11" style="text-align:center;padding:1rem;color:var(--text-secondary);">Загрузка...</td>';
      tb.appendChild(tr);
    }
  }

  function renderRecordRow(r, tb) {
    const tr = document.createElement('tr');
    tr.style.setProperty('--i', String(tb.children.length));
    if (r.status === 'repair' && !r.completed) tr.classList.add('repair-row');
    else if (r.status === 'replace') tr.classList.add('repair-row');
    else if (r.status === 'archive') tr.classList.add('archive-row');
    else if (r.completed || r.status === 'info' || r.status === 'move')
      tr.classList.add('completed');
    else if (r.status === 'malfunction')
      tr.style.background = 'rgba(255,71,87,0.2)';
    const isMalfunctionActive = r.status === 'malfunction' && !r.completed;
    const isRepairActive = r.status === 'repair' && !r.completed;
    const isReplaceActive = r.status === 'replace' && !r.completed;
    const hasSolution = isMalfunctionActive || isRepairActive;
    const showComplete =
      isReplaceActive ||
      (!hasSolution && !r.completed && r.status !== 'archive');
    const statusLabel =
      r.completed && r.status === 'repair'
        ? 'Ремонт (выполнено)'
        : r.completed && r.status === 'replace'
          ? 'Замена (выполнено)'
          : STATUS_LABELS[r.status] || r.status || '-';
    const statusKey =
      r.completed && (r.status === 'repair' || r.status === 'replace')
        ? r.status + '_done'
        : r.status || 'info';
    const impKey = [1, 2, 3].includes(Number(r.importance))
      ? Number(r.importance)
      : 2;
    const completedDateSrc = r.fullRecoveryDate || r.completedAt || r.createdAt;
    tr.innerHTML = `<td>${new Date(r.createdAt).toLocaleDateString('ru-RU')}<br>${new Date(r.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td>${escapeHtml(r.username)}</td><td>${escapeHtml(r.requestNumber || '-')}</td><td><span class="imp-badge imp-${impKey}">${IMPORTANCE_LABELS[r.importance] || '2-Средняя'}</span></td><td><span class="status-badge status-${statusKey}">${statusLabel}</span></td><td><a href="javascript:void(0)" onclick="openDeviceInfoModal('${escapeHtml(r.serialNumber)}')" class="serial-link">${getSerialDisplay(r)}</a></td><td>${escapeHtml(r.product || '-')}</td><td>${getTypeDisplay(r)}</td><td>${getLocationDisplay(r)}</td><td title="${escapeHtml(r.description || '')}"><div class="cell-clamp">${escapeHtml(r.description || '-')}</div></td><td><div class="action-buttons">${hasSolution ? `<button class="solution-btn" title="Решение">Решение ▼</button>` : ''}${r.completed && r.status !== 'repair' && r.status !== 'replace' ? `<span class="completed-time">${ICON('check')} ${new Date(completedDateSrc).toLocaleDateString('ru-RU')}<br>${new Date(completedDateSrc).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>` : r.completed && (r.status === 'repair' || r.status === 'replace') ? `<span class="completed-time">${ICON('check')} ${new Date(completedDateSrc).toLocaleDateString('ru-RU')}<br>${new Date(completedDateSrc).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>` : showComplete ? `<button class="complete-btn" title="Выполнено">${ICON('check')}</button>` : ''}<button class="edit-btn" title="Редактировать">${ICON('pencil')}</button><button class="delete-btn" title="Удалить">${ICON('trash')}</button></div></td>`;
    if (showComplete)
      tr.querySelector('.complete-btn')?.addEventListener('click', () => {
        if (r.status === 'replace') {
          openEditModalWithStatus(r.id, 'replace_done');
        } else {
          completeRecord(r.id);
        }
      });
    tr.querySelector('.edit-btn')?.addEventListener('click', () =>
      openEditModal(r.id)
    );
    tr.querySelector('.delete-btn')?.addEventListener('click', () =>
      deleteRecord(r.id)
    );
    const solBtn = tr.querySelector('.solution-btn');
    if (solBtn)
      solBtn.addEventListener('click', e => {
        e.stopPropagation();
        showSolutionMenu(solBtn, r.id, r.status);
      });
    tb.appendChild(tr);
  }

  function appendRecordsTable(newRecords) {
    const tb = document.getElementById('recordsTableBody');
    if (!tb) return;
    const loader = document.getElementById('recordsLoader');
    if (loader) loader.remove();
    newRecords.forEach(r => renderRecordRow(r, tb));
    attachCellTitles(tb);
    if (!recordsAllLoaded) {
      const tr = document.createElement('tr');
      tr.id = 'recordsLoader';
      tr.innerHTML =
        '<td colspan="11" style="text-align:center;padding:1rem;color:var(--text-secondary);">Загрузка...</td>';
      tb.appendChild(tr);
    }
  }

  function showSolutionMenu(btn, recordId, currentStatus) {
    closeSolutionMenu();
    const menu = document.createElement('div');
    menu.className = 'solution-menu visible';
    menu.id = 'activeSolutionMenu';
    let options = [];
    if (currentStatus === 'malfunction') {
      options = [
        ['Ремонт', 'repair'],
        ['Замена', 'replace'],
        ['Архив', 'archive'],
      ];
    } else if (currentStatus === 'repair') {
      options = [
        ['Выполнено', 'repair_done'],
        ['Замена', 'replace'],
        ['Архив', 'archive'],
      ];
    }
    options.forEach(([label, status]) => {
      const item = document.createElement('button');
      item.className = 'solution-menu-item';
      item.textContent = label;
      item.addEventListener('click', e => {
        e.stopPropagation();
        closeSolutionMenu();
        openEditModalWithStatus(recordId, status);
      });
      menu.appendChild(item);
    });
    btn.parentElement.appendChild(menu);
    setTimeout(() => {
      document.addEventListener('click', closeSolutionMenu, {
        once: true,
      });
    }, 0);
  }
  window.showSolutionMenu = showSolutionMenu;

  function closeSolutionMenu() {
    const menu = document.getElementById('activeSolutionMenu');
    if (menu) menu.remove();
  }
  window.closeSolutionMenu = closeSolutionMenu;

  function openEditModalWithStatus(id, status) {
    openEditModal(id);
    document.getElementById('editStatus').value = status;
    if (status === 'repair_done' || status === 'replace_done') {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      document.getElementById('editFullRecoveryDate').value = now
        .toISOString()
        .slice(0, 16);
    }
    updateEditModalConditionalFields();
  }

  async function addRecord(data) {
    try {
      await apiPost(API.records, data);
      await loadRecordsPage(1, true);
      await loadStatistics();
      return true;
    } catch (e) {
      alert('Ошибка');
      return false;
    }
  }

  // Актуальное устройство с сервера (не из кэша браузера)
  async function getDeviceFresh(serial) {
    const r = await fetch(
      API.devices + '/search?q=' + encodeURIComponent(serial)
    );
    if (!r.ok) throw new Error('Ошибка поиска устройства');
    const list = (await r.json()).filter(d => d.serialNumber === serial);
    return list.find(d => d.product) || list[0] || null;
  }

  // Изменения устройств и сохранение заявки — одна операция.
  // changes: { serialNumber, fields } — изменить поля устройства
  //          { create } — создать устройство
  // Сначала применяются изменения устройств, потом сохраняется заявка.
  // Если что-то не удалось, уже сделанные изменения устройств откатываются,
  // и пользователь видит сообщение — расхождений между заявкой и устройством нет.
  // Параллельно собирается журнал deviceUndo и сохраняется в самой заявке,
  // чтобы при её удалении можно было полностью откатить устройство:
  //  - { op:'restore', id, serialNumber, values } — вернуть полям устройства
  //    значения, которые были до применения заявки;
  //  - { op:'delete', id, serialNumber } — удалить устройство, созданное заявкой.
  // recordData — объект заявки, в который будет дописан deviceUndo;
  // prevUndoLog — журнал той же заявки от предыдущих правок.
  async function saveWithDeviceChanges(
    changes,
    saveRecord,
    recordData,
    prevUndoLog
  ) {
    const undo = [];
    const undoLog = [];
    const rollback = async () => {
      let failed = false;
      for (const fn of undo.reverse()) {
        try {
          await fn();
        } catch (e) {
          failed = true;
        }
      }
      return !failed;
    };
    const jsonHeaders = { 'Content-Type': 'application/json' };
    try {
      for (const ch of changes) {
        if (ch.create) {
          const r = await fetch(API.devices, {
            method: 'POST',
            headers: jsonHeaders,
            body: JSON.stringify(ch.create),
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error('Не удалось создать устройство');
          const newId = j.device && j.device.id;
          if (newId) {
            undo.push(() =>
              apiDelete(API.devices, { id: newId, _undo: true })
            );
            undoLog.push({
              op: 'delete',
              id: newId,
              serialNumber: ch.create.serialNumber || '',
            });
          }
        } else {
          const cur = await getDeviceFresh(ch.serialNumber);
          if (!cur) continue; // устройства нет — менять нечего
          const prev = { id: cur.id, serialNumber: ch.serialNumber };
          Object.keys(ch.fields).forEach(k => (prev[k] = cur[k] || ''));
          const r = await fetch(API.devices, {
            method: 'PUT',
            headers: jsonHeaders,
            body: JSON.stringify({
              serialNumber: ch.serialNumber,
              ...ch.fields,
            }),
          });
          if (!r.ok) throw new Error('Не удалось обновить устройство');
          undo.push(async () => {
            const rr = await fetch(API.devices, {
              method: 'PUT',
              headers: jsonHeaders,
              body: JSON.stringify({ ...prev, _undo: true }),
            });
            if (!rr.ok) throw new Error('rollback');
          });
          undoLog.push({
            op: 'restore',
            id: cur.id,
            serialNumber: ch.serialNumber,
            values: Object.keys(ch.fields).reduce((acc, k) => {
              acc[k] = cur[k] || '';
              return acc;
            }, {}),
          });
        }
      }
    } catch (e) {
      const ok = await rollback();
      alert(
        'Не удалось обновить данные устройства. Заявка не сохранена.' +
          (ok ? '' : ' Проверьте данные устройства в «Вся техника».')
      );
      return false;
    }
    if (recordData && undoLog.length) {
      // Дописываем журнал в заявку ДО её сохранения, чтобы он попал на сервер
      recordData.deviceUndo = mergeDeviceUndo(prevUndoLog, undoLog);
    }
    let saved = false;
    try {
      saved = await saveRecord();
    } catch (e) {
      saved = false;
    }
    if (!saved) {
      const ok = await rollback();
      if (!ok)
        alert(
          'Заявка не сохранена, но данные устройства могли измениться. Проверьте «Вся техника».'
        );
      return false;
    }
    return true;
  }

  // Объединяет журналы отката разных правок одной заявки. Для каждого поля
  // устройства остаётся самое раннее значение («до того, как заявка впервые
  // изменила это поле») — тогда удаление заявки полностью откатывает её.
  function mergeDeviceUndo(prevLog, newLog) {
    const res = [];
    const byId = new Map();
    for (const e of prevLog || []) {
      if (!e || !e.id) continue;
      if (e.op === 'delete') {
        res.push({ ...e });
        continue;
      }
      if (e.op === 'restore') {
        const copy = { ...e, values: { ...(e.values || {}) } };
        byId.set(e.id, copy);
        res.push(copy);
      }
    }
    for (const e of newLog || []) {
      if (!e || !e.id) continue;
      if (e.op === 'delete') {
        if (!res.some(x => x.op === 'delete' && x.id === e.id))
          res.push({ ...e });
        continue;
      }
      if (e.op !== 'restore') continue;
      let existing = byId.get(e.id);
      if (!existing) {
        existing = { ...e, values: { ...(e.values || {}) } };
        byId.set(e.id, existing);
        res.push(existing);
      } else {
        for (const [f, v] of Object.entries(e.values || {})) {
          // Первое изменение поля остаётся «состоянием до заявки»
          if (!Object.prototype.hasOwnProperty.call(existing.values, f))
            existing.values[f] = v;
        }
      }
    }
    return res;
  }

  // Все заявки по серийному номеру — с сервера, а не из списка в браузере
  // (там только загруженная страница и с учётом выбранных фильтров)
  async function fetchAllRecordsBySerial(serial) {
    const all = [];
    for (let page = 1; ; page++) {
      const r = await apiGet(
        `${API.records}?serialNumber=${encodeURIComponent(serial)}&limit=500&page=${page}&sort=createdAt&order=asc`
      );
      all.push(...r.data);
      if (page >= r.totalPages) break;
    }
    return all.filter(x => x.serialNumber === serial);
  }

  // Все заявки без фильтров (нужны при удалении заявки, чтобы проверить:
  // не ссылается ли другая заявка на устройство и не изменила ли более поздняя
  // заявка поля этого устройства)
  async function fetchAllRecords() {
    const all = [];
    for (let page = 1; ; page++) {
      const r = await apiGet(
        `${API.records}?limit=500&page=${page}&sort=createdAt&order=asc`
      );
      all.push(...r.data);
      if (page >= r.totalPages) break;
    }
    return all;
  }

  // Заявки по неисправности (и её продолжения) хранят:
  //   breakLocation — «Где произошла поломка» (прежнее расположение устройства),
  //   location      — «Расположение» (расположение самого устройства после заявки),
  //   brokenLocation — то же, что location (для совместимости с прежней логикой).
  // Старые заявки: location — прежнее расположение, brokenLocation — «куда отнесли».
  const FAULT_STATUSES = ['malfunction', 'repair', 'replace', 'archive'];
  const isFaultRecord = r => FAULT_STATUSES.includes(r.status);
  const hasBreakLocation = r => r.breakLocation !== undefined;
  // «Где произошла поломка»
  const getBreakLocation = r =>
    hasBreakLocation(r) ? r.breakLocation || '' : r.location || '';
  // Расположение самого устройства по этой заявке
  const getDeviceLocation = r =>
    hasBreakLocation(r)
      ? r.location || ''
      : r.brokenLocation || r.location || '';
  // Расположение до заявки (откуда устройство пришло)
  const getOriginLocation = r =>
    isFaultRecord(r) ? getBreakLocation(r) : r.location || '';

  // Расположение, которое устройству задаёт заявка:
  // Перемещение — новое расположение, Неисправность и её продолжения — brokenLocation
  function recordSetsLocation(r) {
    if (r.status === 'move') return r.newLocation || '';
    return r.brokenLocation || '';
  }

  const recTime = r => new Date(r.createdAt).getTime();

  // Какое расположение вернуть устройству, когда заявка rec перестаёт на него
  // действовать (заявку удалили или у неё сменили серийный номер).
  // Считается по полному списку заявок устройства. null — менять не нужно.
  // useOwnOrigin: если других заявок нет, вернуть расположение, записанное в
  // самой заявке (для смены серийного номера; при удалении не используется)
  async function computeRestoreLocation(rec, useOwnOrigin) {
    if (!rec || !rec.serialNumber || !recordSetsLocation(rec)) return null;
    const others = (await fetchAllRecordsBySerial(rec.serialNumber)).filter(
      r => r.id !== rec.id
    );
    const events = others
      .filter(r => recordSetsLocation(r))
      .sort((a, b) => recTime(a) - recTime(b));
    // Если есть более поздняя заявка, задающая расположение, — устройство
    // уже находится там, откатывать нечего
    if (events.some(r => recTime(r) > recTime(rec))) return null;
    const before = events.filter(r => recTime(r) < recTime(rec));
    if (before.length) return recordSetsLocation(before[before.length - 1]);
    // Неисправность: прежнее расположение записано в самой заявке
    if (isFaultRecord(rec) && hasBreakLocation(rec))
      return rec.breakLocation || null;
    if (others.length) {
      // Заявок с расположением раньше нет — берём расположение
      // из самой ранней заявки устройства
      const first = [...others].sort((a, b) => recTime(a) - recTime(b))[0];
      return getOriginLocation(first) || null;
    }
    if (useOwnOrigin) return getOriginLocation(rec) || null;
    return null;
  }

  // Заявка rec переходит на другой серийный номер newSerial и задаёт ему
  // расположение setsLoc. Возвращает:
  //   apply — расположение, которое нужно записать новому устройству
  //           (null — у него есть более поздняя заявка с расположением, не трогаем)
  //   pre   — расположение нового устройства до этой заявки
  async function computeLocationForNewSerial(
    rec,
    newSerial,
    setsLoc,
    freshDevice
  ) {
    const others = (await fetchAllRecordsBySerial(newSerial)).filter(
      r => r.id !== rec.id
    );
    const events = others
      .filter(r => recordSetsLocation(r))
      .sort((a, b) => recTime(a) - recTime(b));
    const hasLater = events.some(r => recTime(r) > recTime(rec));
    let pre = freshDevice ? freshDevice.location || '' : '';
    if (hasLater) {
      const before = events.filter(r => recTime(r) < recTime(rec));
      if (before.length) pre = recordSetsLocation(before[before.length - 1]);
      else if (others.length)
        pre =
          getOriginLocation(
            [...others].sort((a, b) => recTime(a) - recTime(b))[0]
          ) || pre;
    }
    return { apply: hasLater ? null : setsLoc, pre };
  }

  // Удаление заявки с полным откатом данных устройства:
  //  - расположение основного устройства пересчитывается по полному списку
  //    заявок, запасной вариант — журнал deviceUndo из самой заявки;
  //  - остальные изменённые поля (реквизиты СП/ЛСИ, гарантия, тип) и
  //    расположение дополнительных устройств (замена) восстанавливаются
  //    по журналу deviceUndo;
  //  - устройство, созданное заявкой, удаляется, если на него больше никто
  //    не ссылается и его не «узаконили» через «Вся техника» (указав изделие).
  // Откат ищет устройства по id, поэтому переименованные в «Вся техника»
  // серийные номера не теряются и дубликаты при откате не создаются.
  async function deleteRecord(id) {
    if (!confirm('Удалить?')) return;
    const rec = records.find(r => r.id === id);
    if (!rec) return;
    // Снимок для кнопки «Восстановить» (случайное удаление)
    const snapshot = JSON.parse(JSON.stringify(rec));

    const undoLog = Array.isArray(rec.deviceUndo)
      ? rec.deviceUndo.filter(e => e && e.op)
      : [];
    const createEntries = undoLog.filter(e => e.op === 'delete');
    const restoreEntries = undoLog.filter(e => e.op === 'restore');
    const createdSerials = new Set(
      createEntries.map(e => e.serialNumber || '').filter(Boolean)
    );

    // У заявок, которые сами создали устройство, расположение не откатываем:
    // устройство удалим (либо оставим, если на него уже ссылаются другие заявки).
    let restoreTo = null;
    if (rec.serialNumber && !createdSerials.has(rec.serialNumber)) {
      // Расположение пересчитываем по полному списку заявок устройства
      // (до удаления, пока сервер доступен для чтения)
      try {
        restoreTo = await computeRestoreLocation(rec);
      } catch (e) {
        showToast('Расположение устройства не пересчитано', 'error');
      }
    }

    // Свежий список остальных заявок — проверки:
    //  - «более поздняя заявка уже изменила поле» — её значение не трогаем;
    //  - «на устройство всё ещё ссылается другая заявка» — не удаляем его.
    let others = null;
    try {
      others = (await fetchAllRecords()).filter(r => r && r.id !== id);
    } catch (e) {}
    const othersLoaded = Array.isArray(others);
    const othersList = others || [];
    const t = recTime(rec);
    const supersededBy = {};
    for (const o of othersList) {
      if (!Array.isArray(o.deviceUndo) || recTime(o) <= t) continue;
      for (const e of o.deviceUndo) {
        if (!e || e.op !== 'restore' || !e.id) continue;
        for (const f of Object.keys(e.values || {}))
          supersededBy[e.id + ':' + f] = true;
      }
    }

    // Устройство, созданное заявкой, можно удалить, только если его серийный
    // номер больше нигде не упоминается (иначе заявки повиснут без устройства).
    const toDeleteIds = new Set();
    for (const e of createEntries) {
      if (!e.id) continue;
      const serial = (e.serialNumber || '').toLowerCase();
      const referenced =
        othersLoaded &&
        serial &&
        othersList.some(o =>
          [
            o.serialNumber,
            o.newSerialNumber,
            o.replaceSerial,
            o.newDeviceSerial,
          ].some(v => v && String(v).toLowerCase() === serial)
        );
      if (!referenced) toDeleteIds.add(e.id);
    }

    try {
      await apiDelete(API.records, { id });
    } catch (e) {
      alert('Не удалось удалить заявку');
      return;
    }
    const jsonHeaders = { 'Content-Type': 'application/json' };

    // 1) Возвращаем полям устройств значения «до заявки» по журналу
    for (const e of restoreEntries) {
      if (!e.id || !e.values || toDeleteIds.has(e.id)) continue;
      const isPrimary = e.serialNumber === rec.serialNumber;
      const fields = {};
      for (const [f, v] of Object.entries(e.values)) {
        if (supersededBy[e.id + ':' + f]) continue;
        if (f === 'location') {
          // Расположение основного устройства: приоритет у пересчитанного
          // значения (оно точнее при произвольном порядке удаления). Журнал —
          // запасной вариант, когда пересчёт вернул null (например, это первая
          // и единственная заявка-перемещение). Но только если нет более поздней
          // заявки, задающей расположение: у старой заявки может не быть журнала,
          // и мы не должны перекрывать её значение.
          if (isPrimary) {
            if (restoreTo !== null) continue;
            const laterMoved = othersList.some(
              o =>
                recTime(o) > t &&
                o.serialNumber === rec.serialNumber &&
                recordSetsLocation(o)
            );
            if (laterMoved) continue;
          }
        }
        fields[f] = v;
      }
      if (!Object.keys(fields).length) continue;
      const dev = await getDeviceById(e.id);
      if (!dev) continue;
      try {
        const rr = await fetch(API.devices, {
          method: 'PUT',
          headers: jsonHeaders,
          body: JSON.stringify({ id: e.id, ...fields, _undo: true }),
        });
        if (!rr.ok)
          showToast('Данные устройства восстановлены не полностью', 'error');
      } catch (err) {}
    }

    // 2) Расположение основного устройства (если не вернули в шаге 1)
    if (restoreTo) {
      const dev = await findDeviceBySerial(rec.serialNumber);
      if (dev && !toDeleteIds.has(dev.id)) {
        try {
          const rr = await fetch(API.devices, {
            method: 'PUT',
            headers: jsonHeaders,
            body: JSON.stringify({
              id: dev.id,
              serialNumber: rec.serialNumber,
              location: restoreTo,
              _undo: true,
            }),
          });
          if (!rr.ok)
            showToast('Расположение устройства не восстановлено', 'error');
        } catch (err) {}
      }
    }

    // 3) Удаляем устройства, созданные заявкой (на них никто не ссылается
    //    и они не стали полноценными записями с изделием)
    for (const dId of toDeleteIds) {
      const dev = await getDeviceById(dId);
      if (!dev || (dev.product && String(dev.product).trim())) continue;
      try {
        await fetch(API.devices, {
          method: 'DELETE',
          headers: jsonHeaders,
          body: JSON.stringify({ id: dId, _undo: true }),
        });
      } catch (err) {}
    }

    await loadRecordsPage(1, true);
    await loadDevicesPage(1, true);
    await loadStatistics();

    // Восстановление после случайного удаления
    const restored = JSON.parse(JSON.stringify(snapshot));
    delete restored.id;
    delete restored.createdAt;
    showToast('Заявка удалена', 'success', {
      duration: 30000,
      actionLabel: 'Восстановить',
      onAction: async () => {
        try {
          await apiPost(API.records, restored);
          await loadRecordsPage(1, true);
          await loadDevicesPage(1, true);
          await loadStatistics();
          showToast('Заявка восстановлена');
        } catch (e) {
          alert('Не удалось восстановить заявку');
        }
      },
    });
  }

  async function completeRecord(id) {
    const rec = records.find(r => r.id === id);
    if (!rec) return;
    rec.completed = true;
    rec.completedAt = new Date().toISOString();
    try {
      await fetch(API.records, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          completed: true,
          completedAt: rec.completedAt,
        }),
      });
      showToast('Заявка отмечена как выполненная');
      await loadRecordsPage(1, true);
      await loadStatistics();
    } catch (e) {}
  }

  function initAddRecordModal() {
    const openBtn = document.getElementById('openAddRecordModal');
    if (openBtn) {
      const newBtn = openBtn.cloneNode(true);
      openBtn.parentNode.replaceChild(newBtn, openBtn);
      newBtn.addEventListener('click', openAddRecordModal);
    }
    document
      .getElementById('closeAddRecordModal')
      ?.addEventListener('click', closeAddRecordModal);
    document
      .getElementById('addRecordModalOverlay')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeAddRecordModal();
      });
    const form = document.getElementById('addRecordForm');
    if (form) {
      const newForm = form.cloneNode(true);
      form.parentNode.replaceChild(newForm, form);
      reinitCustomSelects(newForm);
      document
        .getElementById('cancelAddRecordBtn')
        ?.addEventListener('click', closeAddRecordModal);
      newForm.addEventListener('submit', async e => {
        e.preventDefault();
        newForm
          .querySelectorAll('.error')
          .forEach(el => el.classList.remove('error'));
        const st = document.getElementById('recordStatus').value;
        const sn = document.getElementById('recordSerial').value.trim();
        const pr = document.getElementById('recordProduct').value;
        const tt = document.getElementById('recordType').value.trim();
        const loc = document.getElementById('recordLocation').value.trim();
        const nl =
          st === 'move'
            ? document.getElementById('recordNewLocation').value.trim()
            : '';
        const desc = document.getElementById('recordDescription').value.trim();
        const mDate =
          st === 'malfunction'
            ? document.getElementById('recordMalfunctionDate')?.value || ''
            : '';
        const brokenLoc =
          st === 'malfunction'
            ? document.getElementById('recordBrokenLocation')?.value.trim() ||
              ''
            : '';
        const recDate =
          st === 'malfunction'
            ? document.getElementById('recordRecoveryDate')?.value || ''
            : '';
        const repSN =
          st === 'malfunction'
            ? document.getElementById('recordReplaceSerial')?.value.trim() || ''
            : '';
        const repPr =
          st === 'malfunction'
            ? document.getElementById('recordReplaceProduct')?.value || ''
            : '';
        const repTT =
          st === 'malfunction'
            ? document.getElementById('recordReplaceType')?.value.trim() || ''
            : '';
        const repLoc =
          st === 'malfunction'
            ? document.getElementById('recordReplaceLocation')?.value.trim() ||
              ''
            : '';
        if (!st) {
          alert('Выберите статус');
          return;
        }

        // Для Перемещения с новым серийником изделие не участвует.
        // Определяем, найден ли серийник в базе заранее.
        let existingDevice = null;
        if (sn) {
          existingDevice = await findDeviceBySerial(sn);
        }
        const isNewSerialForMove = st === 'move' && sn && !existingDevice;
        const isNewSerialForInfo = st === 'info' && sn && !existingDevice;

        // Проверка серийника/изделия:
        // - Серийник есть в базе → изделие обязано совпадать (для всех статусов).
        // - Серийника нет в базе (устройство не наше):
        //   * Неисправность → ошибка «не найден в базе».
        //   * Перемещение / Информация → допускается только БЕЗ изделия.
        if (sn && existingDevice) {
          if (pr && existingDevice.product && existingDevice.product !== pr) {
            alert(
              `Серийный номер "${sn}" принадлежит изделию "${existingDevice.product}", а не "${pr}".`
            );
            document.getElementById('recordSerial').classList.add('error');
            document.getElementById('recordProduct').classList.add('error');
            return;
          }
        } else if (sn && !existingDevice) {
          if (st === 'malfunction') {
            alert(`Серийный номер "${sn}" не найден в базе.`);
            document.getElementById('recordSerial').classList.add('error');
            return;
          }
          // Для move/info с новым серийником изделие не допускается
          // (проверка ниже).
        }

        // Устройство считается «в базе», только если оно есть в «Вся техника»
        // (у него указано изделие). Устройства не из базы («левые») можно
        // вести в заявках только без изделия.
        const existingInBase = Boolean(
          existingDevice &&
          existingDevice.product &&
          String(existingDevice.product).trim()
        );
        if (sn && !existingInBase && pr && (st === 'info' || st === 'move')) {
          alert(
            `Серийного номера "${sn}" нет в базе (Вся техника). Для устройств не из базы изделие не выбирается.`
          );
          document.getElementById('recordSerial').classList.add('error');
          document.getElementById('recordProduct').classList.add('error');
          return;
        }
        if (st === 'malfunction' && sn && existingDevice && !existingInBase) {
          alert(`Серийный номер "${sn}" не найден в базе.`);
          document.getElementById('recordSerial').classList.add('error');
          return;
        }

        // Серийник, который есть в базе «Вся техника» (у устройства указано
        // изделие), нельзя использовать в заявке Информация/Перемещение
        // без выбора изделия.
        if ((st === 'info' || st === 'move') && sn && existingInBase && !pr) {
          alert(
            `Серийный номер "${sn}" есть в базе (изделие "${existingDevice.product}"). Выберите изделие.`
          );
          document.getElementById('recordSerial').classList.add('error');
          document.getElementById('recordProduct').classList.add('error');
          return;
        }

        const deviceChanges = [];
        let breakLoc = '';
        let hasError = false;
        if (st === 'move') {
          if (!sn) {
            document.getElementById('recordSerial').classList.add('error');
            hasError = true;
          }
          // pr обязателен ТОЛЬКО если серийник есть в базе «Вся техника»
          if (existingInBase && !pr) {
            document.getElementById('recordProduct').classList.add('error');
            hasError = true;
          }
          if (!tt) {
            document.getElementById('recordType').classList.add('error');
            hasError = true;
          }
          if (!nl) {
            document.getElementById('recordNewLocation').classList.add('error');
            hasError = true;
          }
          if (hasError) {
            alert('Заполните обязательные поля (выделены красным)');
            return;
          }

          if (existingDevice) {
            // Устройство есть — обновляем расположение
            deviceChanges.push({
              serialNumber: sn,
              fields: { location: nl },
            });
          } else {
            // Серийник новый — создаём устройство с пустым product
            deviceChanges.push({
              create: {
                product: '',
                device: tt,
                serialNumber: sn,
                supplyBasis: '',
                spRequisites: '',
                lsiRequisites: '',
                location: nl,
                specs: '',
                notes: '',
                warranty: '',
              },
            });
          }
        }
        if (st === 'malfunction') {
          if (!mDate) {
            document
              .getElementById('recordMalfunctionDate')
              .classList.add('error');
            hasError = true;
          }
          if (!sn) {
            document.getElementById('recordSerial').classList.add('error');
            hasError = true;
          }
          if (!pr) {
            document.getElementById('recordProduct').classList.add('error');
            hasError = true;
          }
          if (!tt) {
            document.getElementById('recordType').classList.add('error');
            hasError = true;
          }
          if (!desc) {
            document.getElementById('recordDescription').classList.add('error');
            hasError = true;
          }
          if (!loc) {
            document.getElementById('recordLocation').classList.add('error');
            hasError = true;
          }
          if (hasError) {
            alert('Заполните обязательные поля (выделены красным)');
            return;
          }

          // Серийник гарантированно в базе (проверено выше).
          // «Где произошла поломка» — прежнее расположение устройства
          // (берём актуальное с сервера, поле формы — запасной вариант)
          breakLoc =
            brokenLoc || (existingDevice && existingDevice.location) || '';
          try {
            const fresh = await getDeviceFresh(sn);
            if (fresh && fresh.location !== undefined)
              breakLoc = fresh.location || '';
          } catch (e) {}
          // Расположение — расположение самого устройства: применяем к нему
          if (loc && loc !== breakLoc) {
            deviceChanges.push({
              serialNumber: sn,
              fields: { location: loc },
            });
          }
          if (repSN && repLoc) {
            const repDev = await findDeviceBySerial(repSN);
            if (repDev) {
              deviceChanges.push({
                serialNumber: repSN,
                fields: { location: repLoc },
              });
            }
          }
        }
        const data = {
          username: currentUser,
          requestNumber: document.getElementById('recordRequest').value.trim(),
          importance: document.getElementById('recordImportance').value,
          status: st,
          serialNumber: sn,
          newSerialNumber: '',
          product: pr,
          techType: tt,
          newTechType: '',
          location: loc,
          newLocation: nl,
          description: desc,
          newSPRequisites: '',
          newLSIRequisites: '',
          malfunctionDate: mDate,
          breakLocation: st === 'malfunction' ? breakLoc : undefined,
          brokenLocation: st === 'malfunction' ? loc : '',
          recoveryDate: recDate,
          replaceSerial: repSN,
          replaceProduct: repPr,
          replaceType: repTT,
          replaceLocation: repLoc,
          completed: st === 'info' || st === 'move',
        };
        if (await saveWithDeviceChanges(deviceChanges, () => addRecord(data), data)) {
          showToast('Запись успешно добавлена');
          document.getElementById('recordSerial').value = '';
          document.getElementById('recordProduct').value = '';
          document.getElementById('recordType').value = '';
          document.getElementById('recordLocation').value = '';
          document.getElementById('recordNewLocation').value = '';
          document.getElementById('recordDescription').value = '';
          document.getElementById('recordRequest').value =
            getNextRequestNumber();
          document.getElementById('recordStatus').value = '';
          document.getElementById('recordImportance').value = '2';
          [
            'recordMalfunctionDate',
            'recordBrokenLocation',
            'recordRecoveryDate',
            'recordReplaceSerial',
            'recordReplaceProduct',
            'recordReplaceType',
            'recordReplaceLocation',
          ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
          });
          [
            'newLocationField',
            'malfunctionDateField',
            'brokenLocationField',
            'recoveryDateField',
            'replaceSerialField',
            'replaceProductField',
            'replaceTypeField',
            'replaceLocationField',
          ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('visible');
          });
          const replaceTitle = document.getElementById('replaceTitleField');
          if (replaceTitle) replaceTitle.style.display = 'none';
          document.getElementById('recordLocation').removeAttribute('readonly');
          updateDateTime();
          if (st === 'move' || st === 'malfunction')
            await loadDevicesPage(1, true);
          closeAddRecordModal();
        }
      });
      setupAllSuggestions();
      setupStatusChange();
    }
  }

  function openAddRecordModal() {
    document.getElementById('recordRequest').value = getNextRequestNumber();
    document.getElementById('recordUser').value = currentUser;
    updateDateTime();
    updateProductSelect();
    document.getElementById('addRecordModalOverlay').classList.add('active');
  }
  function closeAddRecordModal() {
    document.getElementById('addRecordModalOverlay').classList.remove('active');
  }

  function initAddDeviceModal() {
    const openBtn = document.getElementById('openAddDeviceModal');
    if (openBtn) {
      const newBtn = openBtn.cloneNode(true);
      openBtn.parentNode.replaceChild(newBtn, openBtn);
      newBtn.addEventListener('click', openAddDeviceModal);
    }
    document
      .getElementById('closeAddDeviceModal')
      ?.addEventListener('click', closeAddDeviceModal);
    document
      .getElementById('addDeviceModalOverlay')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeAddDeviceModal();
      });

    // Серийные номера: кнопка «+» добавляет ещё одно поле, чтобы одной
    // загрузкой добавить несколько одинаковых устройств (поставка партии).
    function createSerialField() {
      const row = document.createElement('div');
      row.className = 'serial-input-row';
      row.innerHTML =
        '<input type="text" class="extra-serial-input" placeholder="Серийный номер" />' +
        '<button type="button" class="serial-del-btn" title="Удалить поле" aria-label="Удалить поле">&times;</button>';
      row.querySelector('.serial-del-btn').addEventListener('click', () =>
        row.remove()
      );
      document.getElementById('deviceSerialExtra').appendChild(row);
      row.querySelector('input').focus();
    }
    function resetAddDeviceSerials() {
      const extra = document.getElementById('deviceSerialExtra');
      if (extra) extra.innerHTML = '';
    }
    function docSerialInputs() {
      return [
        document.getElementById('deviceSerial'),
        ...document.querySelectorAll('.extra-serial-input'),
      ]
        .map(el => (el ? el.value.trim() : ''))
        .filter(Boolean);
    }
    const form = document.getElementById('addDeviceForm');
    if (form) {
      const newForm = form.cloneNode(true);
      form.parentNode.replaceChild(newForm, form);
      // Форма клонируется — перепривязываем обработчики к новым элементам
      // и пересоздаём кастомные дропдауны (клоны теряют обработчики)
      reinitCustomSelects(newForm);
      document
        .getElementById('cancelAddDeviceBtn')
        ?.addEventListener('click', closeAddDeviceModal);
      document
        .getElementById('addDeviceSerialBtn')
        ?.addEventListener('click', createSerialField);
      newForm.addEventListener('submit', async e => {
        e.preventDefault();
        const p = document.getElementById('deviceProduct').value.trim(),
          d = document.getElementById('deviceName').value.trim(),
          serials = docSerialInputs(),
          sb = document.getElementById('deviceSupplyBasis').value.trim(),
          sp = document.getElementById('deviceSPRequisites').value.trim(),
          lsi = document.getElementById('deviceLSIRequisites').value.trim(),
          w = document.getElementById('deviceWarranty')?.value || '',
          contractId =
            document.getElementById('deviceSupplyContract')?.value || '';
        if (!p || !d || !serials.length || !sb || !sp || !lsi) {
          alert('Заполните обязательные поля (включая хотя бы один серийный номер)');
          return;
        }
        // Создаём по одному устройству на каждый серийный номер: данные
        // у всех одинаковые, кроме серийника. Таблицу обновляем один раз —
        // после успешного добавления всей партии.
        let added = 0;
        for (const s of serials) {
          const ok = await addDevice(
            {
              product: p,
              device: d,
              serialNumber: s,
              supplyBasis: sb,
              contractId: contractId,
              spRequisites: sp,
              lsiRequisites: lsi,
              location: document.getElementById('deviceLocation').value.trim(),
              specs: document.getElementById('deviceSpecs').value.trim(),
              notes: document.getElementById('deviceNotes').value.trim(),
              warranty: w,
            },
            { silent: true }
          );
          if (!ok) break;
          added++;
        }
        if (added > 0) {
          await loadDevicesPage(1, true);
          updateProductSelect();
        }
        if (added === serials.length) {
          showToast(
            added > 1
              ? `Устройства успешно добавлены (${added} шт.)`
              : 'Устройство успешно добавлено'
          );
          [
            'deviceProduct',
            'deviceName',
            'deviceSerial',
            'deviceSupplyBasis',
            'deviceSPRequisites',
            'deviceLSIRequisites',
            'deviceLocation',
            'deviceSpecs',
            'deviceNotes',
            'deviceWarranty',
            'deviceSupplyContract',
          ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
          });
          resetAddDeviceSerials();
          closeAddDeviceModal();
        }
      });
    }
  }
  function openAddDeviceModal() {
    document.getElementById('addDeviceModalOverlay').classList.add('active');
  }
  function closeAddDeviceModal() {
    document.getElementById('addDeviceModalOverlay').classList.remove('active');
  }

  // ===== КОНТРАКТЫ =====
  let editingContractId = null;
  function fmtDate(v) {
    if (!v) return '';
    // ISO-дата без времени (YYYY-MM-DD) парсится как UTC и может «уехать» на день
    const m = /^(\d{4})-(\d{2})-(\d{2}).*/.exec(String(v));
    if (m) {
      const pad = n => String(n).padStart(2, '0');
      return `${pad(+m[3])}.${pad(+m[2])}.${m[1]}`;
    }
    try {
      return new Date(v).toLocaleDateString('ru-RU');
    } catch (e) {
      return String(v);
    }
  }
  function getContractById(id) {
    return contracts.find(c => c.id === id) || null;
  }
  // Краткое название контракта для отображения (по id)
  function contractDisplayName(id) {
    const c = getContractById(id);
    if (!c) return id ? id : '';
    return `${c.contractNumber ? c.contractNumber + ' · ' : ''}${c.shortName || ''}`.replace(/^· /, '');
  }
  // Дата окончания гарантии по контракту: акт (п.8) + срок гарантии (п.7).
  // Возвращает ISO-дату (YYYY-MM-DD) или '' если данных недостаточно.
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

  // Наполняет селекты контрактов: форма устройства (добавление/редактирование)
  // и «Контракт на СО» в форме заявки
  function populateContractSelects() {
    ['deviceSupplyContract', 'editDeviceSupplyContract'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const prev = el.value;
      el.innerHTML = '<option value="">— Без контракта —</option>';
      contracts.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.contractNumber ? c.contractNumber + ' · ' : ''}${c.shortName || ''}`.replace(/^· /, '');
        el.appendChild(opt);
      });
      el.value = prev;
      refreshCustomSelect(el);
    });
    const repairSel = document.getElementById('editRepairContract');
    if (repairSel) {
      const prev = repairSel.value;
      repairSel.innerHTML = '<option value="">— Не выбран —</option>';
      contracts.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.contractNumber ? c.contractNumber + ' · ' : ''}${c.shortName || ''}`.replace(/^· /, '');
        repairSel.appendChild(opt);
      });
      repairSel.value = prev;
      refreshCustomSelect(repairSel);
    }
    const filterSel = document.getElementById('filterContract');
    if (filterSel) {
      const prev = filterSel.value;
      filterSel.innerHTML = '<option value="">Все контракты</option>';
      contracts.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.contractNumber ? c.contractNumber + ' · ' : ''}${c.shortName || ''}`.replace(/^· /, '');
        filterSel.appendChild(opt);
      });
      filterSel.value = prev;
      refreshCustomSelect(filterSel);
    }
  }
  // При выборе контракта поставки заполняем «Основание поставки» и «Гарантия до»
  function bindContractPick(selectId, basisId, warrantyId) {
    const sel = document.getElementById(selectId);
    if (!sel || sel.dataset.contractPickBound) return;
    sel.dataset.contractPickBound = '1';
    sel.addEventListener('change', () => {
      const c = getContractById(sel.value);
      const basis = document.getElementById(basisId);
      if (basis) {
        basis.value = c
          ? `${c.contractNumber ? '№' + c.contractNumber + ' — ' : ''}${c.shortName || ''}`.trim()
          : '';
      }
      if (warrantyId) {
        const w = document.getElementById(warrantyId);
        if (w) w.value = c ? contractWarrantyEnd(c) : '';
      }
    });
  }

  function renderContractsTable() {
    const tb = document.getElementById('contractsTableBody');
    if (!tb) return;
    tb.innerHTML = '';
    if (!contracts.length) {
      tb.innerHTML =
        '<tr><td colspan="11" class="no-records">Нет контрактов</td></tr>';
      return;
    }
    const isAdmin = currentUserRole === 'admin';
    contracts.forEach((c, i) => {
      const tr = document.createElement('tr');
      tr.style.setProperty('--i', String(i));
      const warrantyEnd = contractWarrantyEnd(c);
      tr.innerHTML = `<td>${i + 1}</td><td>${fmtDate(c.signDate)}</td><td>${escapeHtml(c.contractNumber || '-')}</td><td>${escapeHtml(c.incomingRequisites || '-')}</td><td>${escapeHtml(c.workType || '-')}</td><td class="cell-ellipsis-150" title="${escapeHtml(c.products || '')}">${escapeHtml(c.products || '-')}</td><td>${escapeHtml(c.shortName || '-')}</td><td>${c.warrantyMonths ? c.warrantyMonths + ' мес.' : '-'}</td><td>${fmtDate(c.actDate) || '-'}</td><td>${warrantyEnd ? fmtDate(warrantyEnd) : '-'}</td>${isAdmin ? `<td><div class="action-buttons"><button class="edit-btn" title="Редактировать">${ICON('pencil')}</button><button class="delete-btn" title="Удалить">${ICON('trash')}</button></div></td>` : ''}`;
      if (isAdmin) {
        tr.querySelector('.edit-btn')?.addEventListener('click', () =>
          openEditContractModal(c.id)
        );
        tr.querySelector('.delete-btn')?.addEventListener('click', () =>
          deleteContract(c.id)
        );
      }
      tb.appendChild(tr);
    });
    attachCellTitles(tb);
  }

  function openAddContractModal() {
    document.getElementById('addContractForm').reset();
    updateContractHint();
    document
      .getElementById('addContractModalOverlay')
      .classList.add('active');
  }
  function closeAddContractModal() {
    document
      .getElementById('addContractModalOverlay')
      .classList.remove('active');
  }
  function readContractForm(prefix) {
    const val = id => (document.getElementById(prefix + id)?.value || '').trim();
    return {
      shortName: val('ShortName'),
      signDate: document.getElementById(prefix + 'SignDate')?.value || '',
      contractNumber: val('Number'),
      incomingRequisites: val('IncomingRequisites'),
      workType: document.getElementById(prefix + 'WorkType')?.value || '',
      products: val('Products'),
      warrantyMonths: Number(
        document.getElementById(prefix + 'WarrantyMonths')?.value || 0
      ),
      actDate: document.getElementById(prefix + 'ActDate')?.value || '',
    };
  }
  function updateContractHint(prefix = 'contract') {
    const hint = document.getElementById(prefix + 'WarrantyHint');
    if (!hint) return;
    const months = Number(
      document.getElementById(prefix + 'WarrantyMonths')?.value || 0
    );
    const actDate = document.getElementById(prefix + 'ActDate')?.value || '';
    hint.textContent = '';
    if (months > 0 && actDate) {
      const end = contractWarrantyEnd({ actDate, warrantyMonths: months });
      hint.innerHTML = `Гарантия по контракту начнётся с даты акта и будет действовать до <strong>${fmtDate(end)}</strong> (+${months} мес.).`;
    }
  }
  async function saveAddContract(e) {
    e.preventDefault();
    const d = readContractForm('contract');
    if (!d.shortName || !d.contractNumber || !d.signDate) {
      alert('Заполните обязательные поля');
      return;
    }
    d.createdBy = currentUser;
    try {
      await apiPost(API.contracts, d);
      contracts = await apiGet(API.contracts);
      renderContractsTable();
      populateContractSelects();
      showToast('Контракт добавлен');
      closeAddContractModal();
    } catch (err) {
      alert('Ошибка сохранения контракта');
    }
  }
  function openEditContractModal(id) {
    const c = contracts.find(x => x.id === id);
    if (!c) return;
    editingContractId = id;
    const sv = (elId, v) => {
      const el = document.getElementById(elId);
      if (el) el.value = v || '';
    };
    sv('editContractShortName', c.shortName);
    sv('editContractSignDate', c.signDate);
    sv('editContractNumber', c.contractNumber);
    sv('editContractIncomingRequisites', c.incomingRequisites);
    sv('editContractWorkType', c.workType || 'Сервис');
    sv('editContractProducts', c.products);
    sv('editContractWarrantyMonths', c.warrantyMonths || '');
    sv('editContractActDate', c.actDate);
    updateContractHint('editContract');
    document
      .getElementById('editContractModalOverlay')
      .classList.add('active');
  }
  function closeEditContractModal() {
    document
      .getElementById('editContractModalOverlay')
      .classList.remove('active');
    editingContractId = null;
  }
  async function saveEditContract(e) {
    e.preventDefault();
    if (!editingContractId) return;
    const d = readContractForm('editContract');
    if (!d.shortName || !d.contractNumber || !d.signDate) {
      alert('Заполните обязательные поля');
      return;
    }
    d.id = editingContractId;
    d.updatedBy = currentUser;
    try {
      await apiPut(API.contracts, d);
      contracts = await apiGet(API.contracts);
      renderContractsTable();
      populateContractSelects();
      // Контракт мог изменить гарантию связанных устройств — обновляем
      // «Вся технику» и статистику, чтобы не показывать устаревшие даты
      await loadDevicesPage(1, true);
      await loadStatistics();
      showToast('Изменения сохранены');
      closeEditContractModal();
    } catch (err) {
      alert('Ошибка сохранения контракта');
    }
  }
  async function deleteContract(id) {
    const c = contracts.find(x => x.id === id);
    if (!c) return;
    if (!confirm(`Удалить контракт "${c.shortName || c.contractNumber}"?`))
      return;
    // Снимок для кнопки «Восстановить» (случайное удаление)
    const snapshot = JSON.parse(JSON.stringify(c));
    try {
      await apiDelete(API.contracts, { id });
      contracts = await apiGet(API.contracts);
      renderContractsTable();
      populateContractSelects();
      const restored = JSON.parse(JSON.stringify(snapshot));
      delete restored.id;
      delete restored.createdAt;
      showToast('Контракт удалён', 'success', {
        duration: 30000,
        actionLabel: 'Восстановить',
        onAction: async () => {
          try {
            await apiPost(API.contracts, restored);
            contracts = await apiGet(API.contracts);
            renderContractsTable();
            populateContractSelects();
            showToast('Контракт восстановлен');
          } catch (e) {
            alert('Не удалось восстановить контракт');
          }
        },
      });
    } catch (e) {
      alert('Ошибка удаления контракта');
    }
  }
  function initContractModals() {
    if (!window.__contractModalsBound) {
      window.__contractModalsBound = true;
      document
        .getElementById('openAddContractModal')
        ?.addEventListener('click', openAddContractModal);
      document
        .getElementById('closeAddContractModal')
        ?.addEventListener('click', closeAddContractModal);
      document
        .getElementById('cancelAddContractBtn')
        ?.addEventListener('click', closeAddContractModal);
      document
        .getElementById('addContractModalOverlay')
        ?.addEventListener('click', function (e) {
          if (e.target === this) closeAddContractModal();
        });
      document
        .getElementById('addContractForm')
        ?.addEventListener('submit', saveAddContract);
      document
        .getElementById('closeEditContractModal')
        ?.addEventListener('click', closeEditContractModal);
      document
        .getElementById('cancelEditContractBtn')
        ?.addEventListener('click', closeEditContractModal);
      document
        .getElementById('editContractModalOverlay')
        ?.addEventListener('click', function (e) {
          if (e.target === this) closeEditContractModal();
        });
      document
        .getElementById('editContractForm')
        ?.addEventListener('submit', saveEditContract);
      ['contract', 'editContract'].forEach(prefix => {
        const monthsEl = document.getElementById(prefix + 'WarrantyMonths');
        const actEl = document.getElementById(prefix + 'ActDate');
        if (monthsEl)
          monthsEl.addEventListener('input', () => updateContractHint(prefix));
        if (actEl)
          actEl.addEventListener('change', () => updateContractHint(prefix));
      });
    }
    bindContractPick(
      'deviceSupplyContract',
      'deviceSupplyBasis',
      'deviceWarranty'
    );
    bindContractPick(
      'editDeviceSupplyContract',
      'editDeviceSupplyBasis',
      'editDeviceWarranty'
    );
    populateContractSelects();
  }

  // ===== Сводка фильтров: счётчик «Найдено», метки активных фильтров,
  // запоминание выбранных фильтров в браузере (для каждого пользователя) =====
  const FILTER_DEFS = {
    records: [
      { id: 'filterImportance', label: 'Важность' },
      { id: 'filterProduct', label: 'Изделие' },
      { id: 'filterStatus', label: 'Статус' },
      { id: 'filterUser', label: 'Пользователь' },
      { id: 'filterContract', label: 'Контракт' },
      { id: 'filterDateFrom', label: 'Период с' },
      { id: 'filterDateTo', label: 'Период по' },
      { id: 'filterTechType', label: 'Тип техники' },
      { id: 'filterLocation', label: 'Расположение' },
      { id: 'filterSerial', label: 'Серийный номер' },
    ],
    // Только поля, которые реально отправляются на сервер
    devices: [
      { id: 'filterDevProduct', label: 'Изделие' },
      { id: 'filterDevDevice', label: 'Устройство' },
      { id: 'filterDevSerial', label: 'Серийный номер' },
      { id: 'filterDevLocation', label: 'Расположение' },
    ],
  };
  let filtersRestored = { records: false, devices: false };
  const filterStorageKey = () => 'penny_filters_' + (currentUser || '');

  function getActiveFilters(kind) {
    return FILTER_DEFS[kind]
      .map(def => {
        const el = document.getElementById(def.id);
        const value = el ? String(el.value || '').trim() : '';
        if (!el || !value) return null;
        const text =
          el.tagName === 'SELECT'
            ? (el.options[el.selectedIndex] || {}).text || value
            : value;
        return { id: def.id, label: def.label, value, text };
      })
      .filter(Boolean);
  }

  function saveFilters(kind) {
    if (!filtersRestored[kind] || !currentUser) return;
    try {
      const all = JSON.parse(localStorage.getItem(filterStorageKey()) || '{}');
      const vals = {};
      getActiveFilters(kind).forEach(f => (vals[f.id] = f.value));
      all[kind] = vals;
      localStorage.setItem(filterStorageKey(), JSON.stringify(all));
    } catch (e) {}
  }

  function updateFilterSummary(kind) {
    const active = getActiveFilters(kind);
    const total = kind === 'records' ? recordsTotal : devicesTotal;
    const countEl = document.getElementById(kind + 'FoundCount');
    if (countEl)
      countEl.innerHTML =
        (active.length ? 'Найдено: ' : 'Всего: ') + '<b>' + total + '</b>';
    const summaryEl = document.getElementById(kind + 'FilterSummary');
    if (summaryEl) summaryEl.classList.toggle('has-chips', active.length > 0);
    const chipsEl = document.getElementById(kind + 'FilterChips');
    if (chipsEl)
      chipsEl.innerHTML = active
        .map(
          f =>
            `<span class="filter-chip"><span class="chip-label">${escapeHtml(f.label)}:</span> ${escapeHtml(f.text)}<button type="button" title="Убрать фильтр" data-filter-id="${f.id}">${ICON('x')}</button></span>`
        )
        .join('');
    saveFilters(kind);
  }

  function restoreFilters() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(filterStorageKey()) || '{}');
    } catch (e) {}
    ['records', 'devices'].forEach(kind => {
      if (filtersRestored[kind]) return;
      filtersRestored[kind] = true;
      const vals = saved[kind] || {};
      let changed = false;
      FILTER_DEFS[kind].forEach(def => {
        const el = document.getElementById(def.id);
        if (!el) return;
        const nv = vals[def.id] || '';
        if (
          nv &&
          el.tagName === 'SELECT' &&
          !Array.from(el.options).some(o => o.value === nv)
        ) {
          const o = document.createElement('option');
          o.value = nv;
          o.textContent = nv;
          el.appendChild(o);
        }
        if (el.value !== nv) {
          el.value = nv;
          changed = true;
        }
      });
      if (changed) {
        if (kind === 'records') loadRecordsPage(1, true);
        else loadDevicesPage(1, true);
      } else updateFilterSummary(kind);
    });
  }

  function initFilterSummary() {
    ['records', 'devices'].forEach(kind => {
      const chipsEl = document.getElementById(kind + 'FilterChips');
      if (!chipsEl || chipsEl._bound) return;
      chipsEl._bound = true;
      chipsEl.addEventListener('click', e => {
        const btn = e.target.closest('button[data-filter-id]');
        if (!btn) return;
        const el = document.getElementById(btn.dataset.filterId);
        if (el) el.value = '';
        if (kind === 'records') loadRecordsPage(1, true);
        else loadDevicesPage(1, true);
      });
    });
    restoreFilters();
  }

  function initFilters() {
    [
      'filterImportance',
      'filterProduct',
      'filterStatus',
      'filterUser',
      'filterContract',
      'filterDateFrom',
      'filterDateTo',
    ].forEach(
      id =>
        document
          .getElementById(id)
          ?.addEventListener('change', () => loadRecordsPage(1, true))
    );
    ['filterTechType', 'filterLocation', 'filterSerial'].forEach(id =>
      document.getElementById(id)?.addEventListener('input', function () {
        clearTimeout(this._debounce);
        this._debounce = setTimeout(() => loadRecordsPage(1, true), 500);
      })
    );
    document
      .getElementById('resetFiltersBtn')
      ?.addEventListener('click', () => {
        [
          'filterImportance',
          'filterProduct',
          'filterStatus',
          'filterUser',
          'filterContract',
          'filterDateFrom',
          'filterDateTo',
          'filterTechType',
          'filterLocation',
          'filterSerial',
        ].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        loadRecordsPage(1, true);
      });
  }

  // ===== Кастомные выпадающие списки (в стиле меню темы) =====
  // Нативные <select> остаются в DOM невидимыми (хранят значение/опции,
  // работают с существующим кодом: .value, события change, required-валидация).
  // Поверх каждого рисуется стеклянный дропдаун, как у выбора темы.
  // Список пунктов перестраивается при каждом открытии из актуальных
  // option'ов нативного select — это автоматически учитывает динамическое
  // наполнение (контракты, изделия, пользователи и т.д.).
  const customSelectState = { current: null };

  function buildCustomSelectMenu(cs) {
    const sel = cs.querySelector('select');
    const menu = cs.querySelector('.select-cs__menu');
    if (!sel || !menu) return;
    menu.innerHTML = '';
    const opts = [...sel.options];
    opts.forEach((opt, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'select-cs__item';
      if (opt.selected) item.classList.add('selected');
      item.textContent = opt.textContent;
      item.addEventListener('click', () => {
        sel.selectedIndex = idx;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        cs.querySelector('.select-cs__trigger span').textContent =
          opt.textContent;
        cs.classList.remove('open', 'open-up');
        if (customSelectState.current === cs) customSelectState.current = null;
      });
      menu.appendChild(item);
    });
  }

  function closeCustomSelect() {
    if (customSelectState.current) {
      customSelectState.current.classList.remove('open', 'open-up');
      customSelectState.current = null;
    }
  }

  function upgradeSelectToCustom(select) {
    if (!select || select.dataset.csBound) return;
    if (select.closest('.select-cs')) return; // уже обёрнут
    select.dataset.csBound = '1';

    const cs = document.createElement('div');
    cs.className = 'select-cs';
    select.parentNode.insertBefore(cs, select);
    cs.appendChild(select);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'select-cs__trigger';
    trigger.innerHTML =
      '<span></span><span class="select-cs__arrow" aria-hidden="true"></span>';
    cs.appendChild(trigger);

    const menu = document.createElement('div');
    menu.className = 'select-cs__menu';
    menu.setAttribute('role', 'listbox');
    cs.appendChild(menu);

    const syncDisabled = () => {
      cs.classList.toggle('disabled', Boolean(select.disabled));
      trigger.disabled = Boolean(select.disabled);
    };
    syncDisabled();
    new MutationObserver(syncDisabled).observe(select, {
      attributes: true,
      attributeFilter: ['disabled'],
    });

    const syncText = () => {
      const opt = select.options[select.selectedIndex];
      const span = trigger.querySelector('span');
      if (span) span.textContent = opt ? opt.textContent : '';
    };
    syncText();
    // Программные изменения значения (автозаполнение из подсказок,
    // восстановление фильтров, populateContractSelects) событие change
    // не генерируют. Отслеживаем и перестройку опций (childList), и смену
    // выбранной опции (атрибут selected) — обновляем текст на триггере
    select.addEventListener('change', syncText);
    new MutationObserver(syncText).observe(select, {
      childList: true,
      attributes: true,
      attributeFilter: ['selected'],
      subtree: true,
    });

    trigger.addEventListener('click', e => {
      e.stopPropagation();
      if (select.disabled) return;
      const willOpen = !cs.classList.contains('open');
      closeCustomSelect();
      if (willOpen) {
        buildCustomSelectMenu(cs);
        cs.classList.add('open');
        // Если снизу мало места — раскрываем вверх
        const rect = cs.getBoundingClientRect();
        const menuH = menu.offsetHeight || 180;
        if (rect.bottom + menuH > window.innerHeight - 8) {
          cs.classList.add('open-up');
        }
        customSelectState.current = cs;
      }
    });
    menu.addEventListener('click', e => e.stopPropagation());
  }

  function initCustomSelects(scope = document) {
    scope
      .querySelectorAll('select:not([data-cs-bound])')
      .forEach(upgradeSelectToCustom);
  }

  // Программная установка select.value (автозаполнение, открытие модалок,
  // наполнение опций) не генерирует событие change и не меняет атрибут
  // selected — обновляем текст стеклянного триггера вручную.
  function refreshCustomSelect(select) {
    if (!select || !select.dataset.csBound) return;
    const cs = select.closest('.select-cs');
    if (!cs) return;
    const span = cs.querySelector('.select-cs__trigger span');
    const opt = select.options[select.selectedIndex];
    if (span) span.textContent = opt ? opt.textContent : '';
  }

  // Клонированные формы (addRecordForm, addDeviceForm) содержат уже
  // обёрнутые .select-cs без обработчиков. Разворачиваем их обратно
  // в нативные select и строим дропдауны заново.
  function reinitCustomSelects(scope) {
    scope.querySelectorAll('.select-cs').forEach(cs => {
      const sel = cs.querySelector('select');
      if (sel) {
        delete sel.dataset.csBound;
        cs.parentNode.insertBefore(sel, cs);
        cs.remove();
      }
    });
    initCustomSelects(scope);
  }

  // Новые <select> появляются динамически: клонированные формы
  // (addRecordForm, addDeviceForm), конструктор таблиц, кастомные секции.
  // Обрабатываем ТОЛЬКО добавленные узлы, без полного сканирования документа:
  // это важно для производительности (childList-мутации случаются часто —
  // тосты, ripple, бесконечный скролл, перерисовка таблиц).
  const customSelectObserver = new MutationObserver(mutations => {
    const pending = [];
    const collect = node => {
      if (node.nodeType !== 1) return;
      // Игнорируем всё, что добавляется внутри уже готовых обёрток
      // (триггеры, меню, option'ы): это наши собственные мутации,
      // им не нужна повторная инициализация.
      if (node.closest && node.closest('.select-cs')) return;
      if (node.matches && node.matches('select:not([data-cs-bound])')) {
        pending.push(node);
        return;
      }
      if (node.querySelectorAll) {
        node.querySelectorAll('select:not([data-cs-bound])').forEach(s => {
          pending.push(s);
        });
      }
    };
    mutations.forEach(m => {
      m.addedNodes.forEach(collect);
    });
    pending.forEach(upgradeSelectToCustom);
  });
  customSelectObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });
  document.addEventListener('click', closeCustomSelect);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeCustomSelect();
  });

  function openEditModal(id) {
    const rec = records.find(r => r.id === id);
    if (!rec) return;
    editingRecordId = id;
    const sv = (elId, v) => {
      const el = document.getElementById(elId);
      if (el) el.value = v || '';
    };

    // Сбрасываем подсветку ошибок от прошлых попыток сохранения
    document
      .querySelectorAll('#editRecordForm .error')
      .forEach(el => el.classList.remove('error'));

    const statusSelect = document.getElementById('editStatus');
    let options = [];
    if (rec.status === 'malfunction') {
      options = [
        { value: 'malfunction', label: 'Неисправность' },
        { value: 'repair', label: 'Ремонт' },
        { value: 'replace', label: 'Замена' },
        { value: 'archive', label: 'Архив' },
      ];
    } else if (rec.status === 'repair') {
      options = [
        { value: 'repair', label: 'Ремонт' },
        { value: 'repair_done', label: 'Ремонт (выполнено)' },
        { value: 'replace', label: 'Замена' },
        { value: 'archive', label: 'Архив' },
      ];
    } else if (rec.status === 'replace') {
      options = [
        { value: 'replace', label: 'Замена' },
        { value: 'replace_done', label: 'Замена (выполнено)' },
      ];
    } else if (rec.status === 'archive') {
      options = [{ value: 'archive', label: 'Архив' }];
    } else if (rec.status === 'info') {
      options = [{ value: 'info', label: 'Информация' }];
    } else if (rec.status === 'move') {
      options = [{ value: 'move', label: 'Перемещение' }];
    } else {
      options = [
        { value: 'malfunction', label: 'Неисправность' },
        { value: 'repair', label: 'Ремонт' },
        { value: 'replace', label: 'Замена' },
        { value: 'archive', label: 'Архив' },
      ];
    }
    statusSelect.innerHTML = '';
    options.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      statusSelect.appendChild(opt);
    });

    let displayStatus = rec.status;
    if (rec.status === 'repair' && rec.completed) displayStatus = 'repair_done';
    if (rec.status === 'replace' && rec.completed)
      displayStatus = 'replace_done';
    statusSelect.value = displayStatus;
    refreshCustomSelect(statusSelect);

    sv('editRequestNumber', rec.requestNumber || '');
    sv('editImportance', rec.importance || '2');
    refreshCustomSelect(document.getElementById('editImportance'));
    sv('editSerialNumber', rec.serialNumber || '');
    sv('editProduct', rec.product || '');
    sv('editTechType', rec.techType || '');
    sv(
      'editLocation',
      isFaultRecord(rec) ? getDeviceLocation(rec) : rec.location || ''
    );
    sv('editNewLocation', rec.newLocation || '');
    sv('editDescription', rec.description || '');
    sv(
      'editBrokenLocation',
      isFaultRecord(rec) ? getBreakLocation(rec) : rec.brokenLocation || ''
    );
    sv('editReplaceSerial', rec.replaceSerial || '');
    sv('editReplaceProduct', rec.replaceProduct || '');
    sv('editReplaceType', rec.replaceType || '');
    sv('editReplaceLocation', rec.replaceLocation || '');
    sv('editReplaceSP', rec.newSPRequisites || '');
    sv('editReplaceLSI', rec.newLSIRequisites || '');
    sv('editDefectAct', rec.defectAct || '');
    sv('editMalfunctionDate', rec.malfunctionDate || '');
    sv('editRecoveryDate', rec.recoveryDate || '');
    sv('editFullRecoveryDate', rec.fullRecoveryDate || '');
    sv('editNewDeviceSerial', rec.newDeviceSerial || '');
    sv('editNewDeviceType', rec.newDeviceType || '');
    sv('editNewDeviceSP', rec.newSPRequisites || '');
    sv('editNewDeviceLSI', rec.newLSIRequisites || '');
    const repairContractSelect = document.getElementById('editRepairContract');
    if (repairContractSelect) {
      repairContractSelect.value = rec.repairContract || '';
      refreshCustomSelect(repairContractSelect);
    }

    updateEditModalConditionalFields();
    document.getElementById('editModalOverlay').classList.add('active');
  }

  function closeEditModal() {
    document.getElementById('editModalOverlay').classList.remove('active');
    editingRecordId = null;
  }

  function updateEditModalConditionalFields() {
    const s = document.getElementById('editStatus').value;

    [
      'editNewLocationGroup',
      'editBrokenLocationGroup',
      'editReplaceTitleGroup',
      'editReplaceSerialGroup',
      'editReplaceProductGroup',
      'editReplaceTypeGroup',
      'editReplaceLocationGroup',
      'editReplaceSPGroup',
      'editReplaceLSIGroup',
      'editRepairContractGroup',
      'editDefectActGroup',
      'editMalfunctionDateGroup',
      'editRecoveryDateGroup',
      'editFullRecoveryDateGroup',
      'editNewDeviceTitleGroup',
      'editNewDeviceSerialGroup',
      'editNewDeviceTypeGroup',
      'editNewDeviceSPGroup',
      'editNewDeviceLSIGroup',
    ].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });

    ['editSerialNumber', 'editProduct', 'editTechType'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.closest('.form-group').style.display = '';
    });

    const baseFields = ['editSerialNumber', 'editProduct', 'editTechType'];
    const brokenEl = document.getElementById('editBrokenLocation');
    const repSerEl = document.getElementById('editReplaceSerial');
    const repProdEl = document.getElementById('editReplaceProduct');
    const repTypeEl = document.getElementById('editReplaceType');
    const repLocEl = document.getElementById('editReplaceLocation');
    const defActEl = document.getElementById('editDefectAct');

    baseFields.forEach(id =>
      document.getElementById(id)?.removeAttribute('readonly')
    );
    [brokenEl, repSerEl, repProdEl, repTypeEl, repLocEl, defActEl].forEach(
      el => {
        if (el) el.removeAttribute('readonly');
      }
    );

    const roBlock = document.getElementById('editReadonlyBlock');
    let roDeviceRows = [];
    let roReplaceRows = [];
    const addDeviceRow = (label, value) => {
      if (value) roDeviceRows.push([label, value]);
    };
    const addReplaceRow = (label, value) => {
      if (value) roReplaceRows.push([label, value]);
    };

    if (s === 'move') {
      document.getElementById('editNewLocationGroup').style.display = 'flex';
    }

    if (s === 'malfunction') {
      document.getElementById('editMalfunctionDateGroup').style.display =
        'flex';
      document.getElementById('editRecoveryDateGroup').style.display = 'flex';
      document.getElementById('editBrokenLocationGroup').style.display = 'flex';
      document.getElementById('editReplaceTitleGroup').style.display = 'block';
      document.getElementById('editReplaceSerialGroup').style.display = 'flex';
      document.getElementById('editReplaceProductGroup').style.display = 'flex';
      document.getElementById('editReplaceTypeGroup').style.display = 'flex';
      document.getElementById('editReplaceLocationGroup').style.display =
        'flex';
      brokenEl.setAttribute('readonly', 'readonly');
      repSerEl.setAttribute('readonly', 'readonly');
      repProdEl.setAttribute('readonly', 'readonly');
      repTypeEl.setAttribute('readonly', 'readonly');
      repLocEl.setAttribute('readonly', 'readonly');
    }

    if (
      s === 'repair' ||
      s === 'repair_done' ||
      s === 'replace' ||
      s === 'replace_done' ||
      s === 'archive'
    ) {
      ['editSerialNumber', 'editProduct', 'editTechType'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.closest('.form-group').style.display = 'none';
      });
      addDeviceRow(
        'Серийный номер',
        document.getElementById('editSerialNumber').value
      );
      addDeviceRow('Изделие', document.getElementById('editProduct').value);
      addDeviceRow(
        'Тип техники',
        document.getElementById('editTechType').value
      );

      if (
        s === 'repair' ||
        s === 'repair_done' ||
        s === 'replace' ||
        s === 'replace_done'
      ) {
        addDeviceRow(
          'Где произошла поломка',
          document.getElementById('editBrokenLocation').value
        );
        addDeviceRow(
          'Дефектовочная ведомость',
          document.getElementById('editDefectAct').value
        );
        addReplaceRow(
          'Серийный номер',
          document.getElementById('editReplaceSerial').value
        );
        addReplaceRow(
          'Изделие',
          document.getElementById('editReplaceProduct').value
        );
        addReplaceRow(
          'Тип техники',
          document.getElementById('editReplaceType').value
        );
      }
    }

    if (s === 'repair') {
      document.getElementById('editDefectActGroup').style.display = 'flex';
      const rcGroup = document.getElementById('editRepairContractGroup');
      if (rcGroup) {
        rcGroup.style.display = 'flex';
        const rcSel = document.getElementById('editRepairContract');
        if (rcSel) rcSel.removeAttribute('disabled');
      }
    }

    if (s === 'repair_done') {
      document.getElementById('editDefectActGroup').style.display = 'flex';
      const rcGroup = document.getElementById('editRepairContractGroup');
      if (rcGroup) {
        rcGroup.style.display = 'flex';
        const rcSel = document.getElementById('editRepairContract');
        if (rcSel) rcSel.setAttribute('disabled', 'disabled');
      }
      document.getElementById('editReplaceSPGroup').style.display = 'flex';
      document.getElementById('editReplaceLSIGroup').style.display = 'flex';
      document.getElementById('editReplaceLocationGroup').style.display =
        'flex';
      document.getElementById('editFullRecoveryDateGroup').style.display =
        'flex';
      defActEl.setAttribute('readonly', 'readonly');
      repLocEl.removeAttribute('readonly');
      document.getElementById('editReplaceSP').removeAttribute('readonly');
      document.getElementById('editReplaceLSI').removeAttribute('readonly');
    }

    if (s === 'replace') {
      document.getElementById('editDefectActGroup').style.display = 'flex';
    }

    if (s === 'replace_done') {
      document.getElementById('editNewDeviceTitleGroup').style.display =
        'block';
      document.getElementById('editNewDeviceSerialGroup').style.display =
        'flex';
      document.getElementById('editNewDeviceTypeGroup').style.display = 'flex';
      document.getElementById('editNewDeviceSPGroup').style.display = 'flex';
      document.getElementById('editNewDeviceLSIGroup').style.display = 'flex';
      document.getElementById('editReplaceLocationGroup').style.display =
        'flex';
      repLocEl.removeAttribute('readonly');
    }

    let roHtml = '';
    if (roDeviceRows.length) {
      roHtml +=
        '<h4>Информация о неисправном устройстве</h4><table>' +
        roDeviceRows
          .map(
            ([l, v]) => `<tr><th>${l}</th><td>${escapeHtml(v || '-')}</td></tr>`
          )
          .join('') +
        '</table>';
    }
    if (roReplaceRows.length) {
      roHtml +=
        '<h4 style="margin-top:1rem;">' +
        ICON('refresh') +
        ' Выдано на подмену</h4><table>' +
        roReplaceRows
          .map(
            ([l, v]) => `<tr><th>${l}</th><td>${escapeHtml(v || '-')}</td></tr>`
          )
          .join('') +
        '</table>';
    }
    if (roHtml) {
      roBlock.innerHTML = roHtml;
      roBlock.classList.add('visible');
    } else {
      roBlock.innerHTML = '';
      roBlock.classList.remove('visible');
    }
    // Снимаем подсветку поля «Контракт на СО» при не-ремонтных статусах
    if (s !== 'repair' && s !== 'repair_done') {
      const rcGroup = document.getElementById('editRepairContractGroup');
      if (rcGroup) rcGroup.classList.remove('error');
      const wb = document.getElementById('editWarrantyInfoBlock');
      if (wb) wb.remove();
    }
    // Для «Ремонта» показываем статус гарантии устройства: зелёным, если она
    // ещё действует, красным — если истекла (нужен новый контракт на СО)
    if (s === 'repair' || s === 'repair_done') {
      const sn = document.getElementById('editSerialNumber').value.trim();
      appendWarrantyInfo(sn);
    }
  }

  // Выводит в блоке «Информация о неисправном устройстве» статус гарантии:
  //  - действует  → зелёная подсветка;
  //  - истекла    → красная подсветка, предупреждение о необходимости указать
  //    новый контракт на СО и подсветка поля «Контракт на СО».
  async function appendWarrantyInfo(sn) {
    const roBlock = document.getElementById('editReadonlyBlock');
    const rcGroup = document.getElementById('editRepairContractGroup');
    if (!roBlock || !sn) return;
    let dev = null;
    try {
      dev = await findDeviceBySerial(sn);
    } catch (e) {}
    const warranty = dev && dev.warranty ? String(dev.warranty) : '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = warranty ? new Date(warranty + 'T00:00:00') : null;
    const active = Boolean(end && end >= today);
    const old = document.getElementById('editWarrantyInfoBlock');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'editWarrantyInfoBlock';
    box.className = 'warranty-info ' + (active ? 'warranty-ok' : 'warranty-expired');
    box.innerHTML =
      '<strong>Гарантия:</strong> ' +
      (warranty
        ? new Date(warranty).toLocaleDateString('ru-RU')
        : 'не указана') +
      ' — ' +
      (active ? 'действует' : 'истекла');
    if (!active) {
      box.innerHTML +=
        ' <em>Необходимо указать новый контракт на СО</em>';
      if (rcGroup) rcGroup.classList.add('error');
    } else if (rcGroup) {
      rcGroup.classList.remove('error');
    }
    roBlock.appendChild(box);
  }

  async function saveEditRecord(e) {
    e.preventDefault();
    if (!editingRecordId) return;
    const s = document.getElementById('editStatus').value;
    const sn = document.getElementById('editSerialNumber').value.trim();
    const defectAct = document.getElementById('editDefectAct').value.trim();
    const originalRec = records.find(r => r.id === editingRecordId);

    // Информация и Перемещение можно редактировать только в тот же статус
    if (
      originalRec &&
      (originalRec.status === 'info' || originalRec.status === 'move') &&
      s !== originalRec.status
    ) {
      alert(
        `Статус «${STATUS_LABELS[originalRec.status]}» можно изменить только на «${STATUS_LABELS[originalRec.status]}».`
      );
      return;
    }

    // Те же проверки, что и при добавлении заявки
    if (s === 'info' || s === 'move') {
      document
        .getElementById('editRecordForm')
        ?.querySelectorAll('.error')
        .forEach(el => el.classList.remove('error'));
      const markError = id =>
        document.getElementById(id)?.classList.add('error');
      const pr = document.getElementById('editProduct').value.trim();
      const tt = document.getElementById('editTechType').value.trim();
      const nl =
        s === 'move'
          ? document.getElementById('editNewLocation').value.trim()
          : '';
      const existingDevice = sn ? await findDeviceBySerial(sn) : null;
      const existingInBase = Boolean(
        existingDevice &&
        existingDevice.product &&
        String(existingDevice.product).trim()
      );

      if (sn && existingInBase && pr && existingDevice.product !== pr) {
        alert(
          `Серийный номер "${sn}" принадлежит изделию "${existingDevice.product}", а не "${pr}".`
        );
        markError('editSerialNumber');
        markError('editProduct');
        return;
      }
      if (sn && !existingInBase && pr) {
        alert(
          `Серийного номера "${sn}" нет в базе (Вся техника). Для устройств не из базы изделие не указывается.`
        );
        markError('editSerialNumber');
        markError('editProduct');
        return;
      }
      if (sn && existingInBase && !pr) {
        alert(
          `Серийный номер "${sn}" есть в базе (изделие "${existingDevice.product}"). Укажите изделие.`
        );
        markError('editSerialNumber');
        markError('editProduct');
        return;
      }
      if (s === 'move') {
        let hasError = false;
        if (!sn) {
          markError('editSerialNumber');
          hasError = true;
        }
        if (!tt) {
          markError('editTechType');
          hasError = true;
        }
        if (!nl) {
          markError('editNewLocation');
          hasError = true;
        }
        if (hasError) {
          alert('Заполните обязательные поля (выделены красным)');
          return;
        }
      }
    } else if (s) {
      // Неисправность, Ремонт, Замена, их «выполнено», Архив:
      // серийный номер должен быть в базе «Вся техника»
      // (как при добавлении Неисправности)
      document
        .getElementById('editRecordForm')
        ?.querySelectorAll('.error')
        .forEach(el => el.classList.remove('error'));
      const markError = id =>
        document.getElementById(id)?.classList.add('error');
      if (!sn) {
        markError('editSerialNumber');
        alert('Укажите серийный номер');
        return;
      }
      const pr = document.getElementById('editProduct').value.trim();
      const dev = await findDeviceBySerial(sn);
      const inBase = Boolean(dev && dev.product && String(dev.product).trim());
      if (!inBase) {
        alert(`Серийный номер "${sn}" не найден в базе.`);
        markError('editSerialNumber');
        return;
      }
      if (pr && dev.product !== pr) {
        alert(
          `Серийный номер "${sn}" принадлежит изделию "${dev.product}", а не "${pr}".`
        );
        markError('editSerialNumber');
        markError('editProduct');
        return;
      }
    }

    // Неисправность и её продолжения (ремонт, замена, архив): серийный номер
    // и изделие проверяются так же, как при добавлении неисправности.
    // Проверка выполняется, если серийный номер или изделие были изменены.
    if (s !== 'info' && s !== 'move') {
      const pr = document.getElementById('editProduct').value.trim();
      const changed =
        !originalRec ||
        sn !== (originalRec.serialNumber || '') ||
        pr !== (originalRec.product || '');
      if (changed) {
        document
          .getElementById('editRecordForm')
          ?.querySelectorAll('.error')
          .forEach(el => el.classList.remove('error'));
        const markError = id =>
          document.getElementById(id)?.classList.add('error');
        if (!sn) {
          markError('editSerialNumber');
          alert('Укажите серийный номер');
          return;
        }
        const existingDevice = await findDeviceBySerial(sn);
        const existingInBase = Boolean(
          existingDevice &&
          existingDevice.product &&
          String(existingDevice.product).trim()
        );
        if (!existingInBase) {
          markError('editSerialNumber');
          alert(`Серийный номер "${sn}" не найден в базе.`);
          return;
        }
        if (!pr) {
          markError('editProduct');
          alert(
            `Укажите изделие (серийный номер "${sn}" принадлежит изделию "${existingDevice.product}").`
          );
          return;
        }
        if (existingDevice.product !== pr) {
          markError('editSerialNumber');
          markError('editProduct');
          alert(
            `Серийный номер "${sn}" принадлежит изделию "${existingDevice.product}", а не "${pr}".`
          );
          return;
        }
      }
    }

    const finalStatus =
      s === 'repair_done' ? 'repair' : s === 'replace_done' ? 'replace' : s;
    const isCompleted =
      s === 'archive' || s === 'repair_done' || s === 'replace_done'
        ? true
        : originalRec?.completed || false;

    document.getElementById('editDefectAct')?.classList.remove('error');
    if (
      (s === 'repair' || s === 'replace' || s === 'repair_done') &&
      !defectAct
    ) {
      document.getElementById('editDefectAct').classList.add('error');
      alert('Заполните дефектовочную ведомость');
      return;
    }

    let newDeviceSerial = '';
    let newDeviceType = '';
    let newDeviceSP = '';
    let newDeviceLSI = '';

    if (s === 'replace_done') {
      newDeviceSerial = document
        .getElementById('editNewDeviceSerial')
        .value.trim();
      newDeviceType = document.getElementById('editNewDeviceType').value.trim();
      newDeviceSP = document.getElementById('editNewDeviceSP').value.trim();
      newDeviceLSI = document.getElementById('editNewDeviceLSI').value.trim();

      let hasError = false;
      if (!newDeviceSerial) {
        document.getElementById('editNewDeviceSerial').classList.add('error');
        hasError = true;
      }
      if (!newDeviceType) {
        document.getElementById('editNewDeviceType').classList.add('error');
        hasError = true;
      }
      if (!newDeviceSP) {
        document.getElementById('editNewDeviceSP').classList.add('error');
        hasError = true;
      }
      if (!newDeviceLSI) {
        document.getElementById('editNewDeviceLSI').classList.add('error');
        hasError = true;
      }
      if (hasError) {
        alert('Заполните обязательные поля "Новое устройство"');
        return;
      }

      // Ищем и среди загруженных, и на сервере: в браузере загружена только
      // часть устройств (страница с учётом фильтров)
      const newDev = await findDeviceBySerial(newDeviceSerial);
      if (!newDev) {
        document.getElementById('editNewDeviceSerial').classList.add('error');
        alert(
          `Серийный номер "${newDeviceSerial}" не найден в базе устройств!`
        );
        return;
      }
    }

    const data = {
      id: editingRecordId,
      requestNumber: document.getElementById('editRequestNumber').value.trim(),
      importance: document.getElementById('editImportance').value,
      status: finalStatus,
      serialNumber: sn,
      newSerialNumber: '',
      product: document.getElementById('editProduct').value.trim(),
      techType: document.getElementById('editTechType').value.trim(),
      newTechType: '',
      location: document.getElementById('editLocation').value.trim(),
      newLocation:
        s === 'move'
          ? document.getElementById('editNewLocation').value.trim()
          : originalRec?.newLocation || '',
      description: document.getElementById('editDescription').value.trim(),
      newSPRequisites:
        s === 'repair_done' || s === 'replace_done'
          ? newDeviceSP || originalRec?.newSPRequisites || ''
          : originalRec?.newSPRequisites || '',
      newLSIRequisites:
        s === 'repair_done' || s === 'replace_done'
          ? newDeviceLSI || originalRec?.newLSIRequisites || ''
          : originalRec?.newLSIRequisites || '',
      malfunctionDate: originalRec?.malfunctionDate || '',
      // Для заявок по неисправности: «Где произошла поломка» не меняется
      // (старые заявки при сохранении приводятся к новому виду),
      // brokenLocation — то же, что расположение устройства
      breakLocation: FAULT_STATUSES.includes(finalStatus)
        ? originalRec && hasBreakLocation(originalRec)
          ? originalRec.breakLocation
          : (originalRec && originalRec.location) || ''
        : undefined,
      brokenLocation: FAULT_STATUSES.includes(finalStatus)
        ? document.getElementById('editLocation').value.trim()
        : originalRec?.brokenLocation || '',
      recoveryDate: originalRec?.recoveryDate || '',
      fullRecoveryDate:
        s === 'repair_done' || s === 'replace_done'
          ? document.getElementById('editFullRecoveryDate').value || ''
          : originalRec?.fullRecoveryDate || '',
      replaceSerial:
        originalRec?.replaceSerial ||
        document.getElementById('editReplaceSerial').value.trim(),
      replaceProduct:
        originalRec?.replaceProduct ||
        document.getElementById('editReplaceProduct').value.trim(),
      replaceType:
        originalRec?.replaceType ||
        document.getElementById('editReplaceType').value.trim(),
      replaceLocation:
        s === 'replace_done'
          ? document.getElementById('editReplaceLocation').value.trim() ||
            originalRec?.replaceLocation ||
            ''
          : originalRec?.replaceLocation ||
            document.getElementById('editReplaceLocation').value.trim(),
      defectAct: defectAct || originalRec?.defectAct || '',
      repairContract:
        document.getElementById('editRepairContract')?.value || '',
      completed: isCompleted,
      completedAt:
        s === 'archive' || s === 'repair_done' || s === 'replace_done'
          ? new Date().toISOString()
          : originalRec?.completedAt || null,
      newDeviceSerial: newDeviceSerial || originalRec?.newDeviceSerial || '',
      newDeviceType: newDeviceType || originalRec?.newDeviceType || '',
    };

    const deviceChanges = [];

    // Сменили серийный номер заявки — пересчитываем расположение обоих устройств:
    // старому возвращаем прежнее расположение, новому задаём расположение заявки
    // (если у него нет более поздней заявки с расположением)
    const newSetsLoc =
      data.status === 'move'
        ? data.newLocation
        : FAULT_STATUSES.includes(data.status)
          ? data.brokenLocation
          : '';
    if (
      originalRec &&
      originalRec.serialNumber &&
      sn &&
      sn !== originalRec.serialNumber &&
      (recordSetsLocation(originalRec) || newSetsLoc)
    ) {
      try {
        const restoreOld = await computeRestoreLocation(originalRec, true);
        if (restoreOld) {
          deviceChanges.push({
            serialNumber: originalRec.serialNumber,
            fields: { location: restoreOld },
          });
        }
        if (newSetsLoc) {
          const freshNew = await getDeviceFresh(sn);
          const calc = await computeLocationForNewSerial(
            originalRec,
            sn,
            newSetsLoc,
            freshNew
          );
          if (!freshNew) {
            // Чужое устройство, которого ещё нет в базе — как при добавлении
            // заявки «Перемещение»: создаём устройство без изделия
            if (data.status === 'move') {
              deviceChanges.push({
                create: {
                  product: '',
                  device: data.techType,
                  serialNumber: sn,
                  supplyBasis: '',
                  spRequisites: '',
                  lsiRequisites: '',
                  location: newSetsLoc,
                  specs: '',
                  notes: '',
                  warranty: '',
                },
              });
            }
          } else if (calc.apply && calc.apply !== (freshNew.location || '')) {
            deviceChanges.push({
              serialNumber: sn,
              fields: { location: calc.apply },
            });
          }
          // «Где произошла поломка» — расположение нового устройства до заявки
          if (FAULT_STATUSES.includes(data.status))
            data.breakLocation = calc.pre;
        }
      } catch (e) {
        alert(
          'Не удалось пересчитать расположение устройств. Заявка не сохранена.'
        );
        return;
      }
    }

    // Изменили «Новое расположение» у перемещения (серийный номер тот же) —
    // переносим устройство, если у него нет более поздней заявки с расположением
    if (
      originalRec &&
      originalRec.status === 'move' &&
      s === 'move' &&
      sn &&
      sn === originalRec.serialNumber &&
      data.newLocation &&
      data.newLocation !== (originalRec.newLocation || '')
    ) {
      try {
        const others = (await fetchAllRecordsBySerial(sn)).filter(
          r => r.id !== originalRec.id
        );
        const hasLater = others.some(
          r => recordSetsLocation(r) && recTime(r) > recTime(originalRec)
        );
        if (!hasLater) {
          deviceChanges.push({
            serialNumber: sn,
            fields: { location: data.newLocation },
          });
        }
      } catch (e) {
        alert(
          'Не удалось обновить расположение устройства. Заявка не сохранена.'
        );
        return;
      }
    }

    // Изменили расположение у неисправности — переносим устройство
    if (
      s === 'malfunction' &&
      sn &&
      data.location &&
      originalRec &&
      data.location !== getDeviceLocation(originalRec)
    ) {
      deviceChanges.push({
        serialNumber: sn,
        fields: { location: data.location },
      });
    }

    if (s === 'repair' || s === 'replace') {
      const brokenLoc = data.brokenLocation || '';
      const repLoc = originalRec?.replaceLocation || '';
      const repSN = originalRec?.replaceSerial || '';
      if (brokenLoc && sn) {
        deviceChanges.push({
          serialNumber: sn,
          fields: { location: brokenLoc },
        });
      }
      if (repSN && repLoc) {
        deviceChanges.push({
          serialNumber: repSN,
          fields: { location: repLoc },
        });
      }
    }

    if (s === 'repair_done') {
      const newSP =
        document.getElementById('editReplaceSP')?.value.trim() || '';
      const newLSI =
        document.getElementById('editReplaceLSI')?.value.trim() || '';
      const newRepLoc =
        document.getElementById('editReplaceLocation')?.value.trim() || '';
      const repSN = originalRec?.replaceSerial || '';
      if (sn && (newSP || newLSI)) {
        const fields = {};
        if (newSP) fields.spRequisites = newSP;
        if (newLSI) fields.lsiRequisites = newLSI;
        deviceChanges.push({ serialNumber: sn, fields });
      }
      if (repSN && newRepLoc) {
        deviceChanges.push({
          serialNumber: repSN,
          fields: { location: newRepLoc },
        });
      }
    }

    // «Контракт на СО»: выбранный контракт меняет срок гарантии
    // отремонтированного устройства (отсчёт — от даты акта контракта)
    const repairContractId = data.repairContract;
    if ((s === 'repair' || s === 'repair_done') && repairContractId && sn) {
      const rc = getContractById(repairContractId);
      const newWarranty = contractWarrantyEnd(rc);
      if (newWarranty) {
        deviceChanges.push({
          serialNumber: sn,
          fields: { warranty: newWarranty },
        });
      }
    }

    if (s === 'replace_done') {
      const repSN = originalRec?.replaceSerial || '';
      const newRepLoc =
        document.getElementById('editReplaceLocation')?.value.trim() || '';
      const fields = {};
      if (newDeviceSP) fields.spRequisites = newDeviceSP;
      if (newDeviceLSI) fields.lsiRequisites = newDeviceLSI;
      if (newDeviceType) fields.device = newDeviceType;
      if (Object.keys(fields).length) {
        deviceChanges.push({ serialNumber: newDeviceSerial, fields });
      }
      if (repSN && newRepLoc) {
        deviceChanges.push({
          serialNumber: repSN,
          fields: { location: newRepLoc },
        });
      }
    }

    const saved = await saveWithDeviceChanges(
      deviceChanges,
      async () => {
        try {
          await apiPut(API.records, data);
          return true;
        } catch (ex) {
          alert('Не удалось сохранить');
          return false;
        }
      },
      data,
      originalRec && originalRec.deviceUndo
    );
    if (!saved) return;
    showToast('Изменения сохранены');
    closeEditModal();
    await loadRecordsPage(1, true);
    // Если менялись устройства (расположение, реквизиты, новое устройство) —
    // обновляем таблицу «Вся техника» сразу, без перезагрузки страницы
    if (
      deviceChanges.length > 0 ||
      s === 'repair' ||
      s === 'replace' ||
      s === 'repair_done' ||
      s === 'replace_done'
    )
      await loadDevicesPage(1, true);
  }

  function getNextRequestNumber() {
    let m = 0;
    records.forEach(r => {
      const n = parseInt(r.requestNumber);
      if (!isNaN(n) && n > m) m = n;
    });
    return String(m + 1);
  }
  function initEditModal() {
    document
      .getElementById('closeEditModal')
      ?.addEventListener('click', closeEditModal);
    document
      .getElementById('cancelEditBtn')
      ?.addEventListener('click', closeEditModal);
    document
      .getElementById('editModalOverlay')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeEditModal();
      });
    document.addEventListener('keydown', function (e) {
      if (
        e.key === 'Escape' &&
        document.getElementById('editModalOverlay').classList.contains('active')
      )
        closeEditModal();
    });
    document
      .getElementById('editStatus')
      ?.addEventListener('change', updateEditModalConditionalFields);
    // Выбрали «Контракт на СО» — снимаем красную подсветку поля
    document
      .getElementById('editRepairContract')
      ?.addEventListener('change', function () {
        const rcGroup = document.getElementById('editRepairContractGroup');
        if (rcGroup && this.value) rcGroup.classList.remove('error');
      });
    document
      .getElementById('editRecordForm')
      ?.addEventListener('submit', saveEditRecord);
  }

  function openDeviceEditModal(id) {
    const dev = devices.find(d => d.id === id);
    if (!dev) return;
    editingDeviceId = id;
    const sv = (elId, v) => {
      const el = document.getElementById(elId);
      if (el) el.value = v || '';
    };
    sv('editDeviceProduct', dev.product);
    sv('editDeviceName', dev.device);
    sv('editDeviceSerial', dev.serialNumber);
    sv('editDeviceSupplyBasis', dev.supplyBasis);
    const contSel = document.getElementById('editDeviceSupplyContract');
    if (contSel) {
      contSel.value = dev.contractId || '';
      refreshCustomSelect(contSel);
    }
    sv('editDeviceSPRequisites', dev.spRequisites);
    sv('editDeviceLSIRequisites', dev.lsiRequisites);
    sv('editDeviceLocation', dev.location);
    sv('editDeviceSpecs', dev.specs);
    sv('editDeviceWarranty', dev.warranty);
    sv('editDeviceNotes', dev.notes);
    document.getElementById('editDeviceModalOverlay').classList.add('active');
  }
  function closeDeviceEditModal() {
    document
      .getElementById('editDeviceModalOverlay')
      .classList.remove('active');
    editingDeviceId = null;
  }
  async function saveDeviceEdit(e) {
    e.preventDefault();
    if (!editingDeviceId) return;
    const newSerial = document.getElementById('editDeviceSerial').value.trim();
    const data = {
      id: editingDeviceId, // id редактируемого устройства — иначе при смене
      // серийника сервер не найдёт запись (ищет по новому серийнику) и создаст
      // ДУБЛИКАТ, оставив старое устройство
      serialNumber: newSerial,
      product: document.getElementById('editDeviceProduct').value.trim(),
      device: document.getElementById('editDeviceName').value.trim(),
      supplyBasis: document
        .getElementById('editDeviceSupplyBasis')
        .value.trim(),
      contractId:
        document.getElementById('editDeviceSupplyContract')?.value || '',
      spRequisites: document
        .getElementById('editDeviceSPRequisites')
        .value.trim(),
      lsiRequisites: document
        .getElementById('editDeviceLSIRequisites')
        .value.trim(),
      location: document.getElementById('editDeviceLocation').value.trim(),
      specs: document.getElementById('editDeviceSpecs').value.trim(),
      warranty: document.getElementById('editDeviceWarranty').value,
      notes: document.getElementById('editDeviceNotes').value.trim(),
    };
    if (
      !data.product ||
      !data.device ||
      !data.serialNumber ||
      !data.supplyBasis ||
      !data.spRequisites ||
      !data.lsiRequisites
    ) {
      alert('Заполните обязательные поля');
      return;
    }
    try {
      await fetch(API.devices, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      showToast('Изменения сохранены');
      closeDeviceEditModal();
      await loadDevicesPage(1, true);
      updateProductSelect();
    } catch (e) {
      alert('Ошибка сохранения');
    }
  }
  function initDeviceEditModal() {
    document
      .getElementById('closeEditDeviceModal')
      ?.addEventListener('click', closeDeviceEditModal);
    document
      .getElementById('cancelEditDeviceBtn')
      ?.addEventListener('click', closeDeviceEditModal);
    document
      .getElementById('editDeviceModalOverlay')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeDeviceEditModal();
      });
    document.addEventListener('keydown', function (e) {
      if (
        e.key === 'Escape' &&
        document
          .getElementById('editDeviceModalOverlay')
          .classList.contains('active')
      )
        closeDeviceEditModal();
    });
    document
      .getElementById('editDeviceForm')
      ?.addEventListener('submit', saveDeviceEdit);
  }

  async function openDeviceInfoModal(serialNumber) {
    // Ищем устройство на сервере — не полагаемся на локальный массив,
    // т.к. он может быть загружен не полностью
    let dev = null;
    try {
      const r = await fetch(
        API.devices + '/search?q=' + encodeURIComponent(serialNumber)
      );
      if (r.ok) {
        const results = await r.json();
        dev = results.find(d => d.serialNumber === serialNumber);
      }
    } catch (e) {
      dev = null;
    }

    if (!dev) {
      dev = devices.find(d => d.serialNumber === serialNumber);
    }

    if (!dev) {
      alert('Устройство не найдено');
      return;
    }

    let historyEvents = [];
    try {
      const r = await fetch(
        API.history + '?serialNumber=' + encodeURIComponent(serialNumber)
      );
      if (r.ok) {
        historyEvents = await r.json();
      }
    } catch (e) {
      historyEvents = [];
    }

    const dataCol = document.getElementById('deviceDataColumn');
    // Актуальный контракт устройства: последний ремонтный контракт (СО),
    // если устройство ремонтировалось; иначе — контракт поставки.
    // Именно его срок гарантии действует на устройство сейчас.
    const lastRepairEvt = [...historyEvents]
      .filter(h => h && h.repairContract)
      .sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      )
      .pop();
    const repairContractName = lastRepairEvt
      ? contractDisplayName(lastRepairEvt.repairContract)
      : '';
    const supplyContractName = contractDisplayName(dev.contractId) || '';
    const activeContractName =
      repairContractName || supplyContractName || '-';
    dataCol.innerHTML = `<h3 style="margin-bottom:0.8rem;">${ICON('package')} ${escapeHtml(dev.device)}</h3><table><tr><th>Изделие</th><td>${escapeHtml(dev.product)}</td></tr><tr><th>Серийный номер</th><td>${escapeHtml(dev.serialNumber)}</td></tr><tr><th>Основание поставки</th><td>${escapeHtml(dev.supplyBasis || '-')}</td></tr><tr><th>Контракт</th><td>${escapeHtml(activeContractName)}</td></tr><tr><th>Гарантия по контракту</th><td>${dev.warranty ? new Date(dev.warranty).toLocaleDateString('ru-RU') : '-'}</td></tr><tr><th>Реквизиты СП</th><td>${escapeHtml(dev.spRequisites || '-')}</td></tr><tr><th>Реквизиты ЛСИ</th><td>${escapeHtml(dev.lsiRequisites || '-')}</td></tr><tr><th>Расположение</th><td>${escapeHtml(dev.location || '-')}</td></tr><tr><th>Характеристики</th><td>${escapeHtml(dev.specs || '-')}</td></tr><tr><th>Примечание</th><td>${escapeHtml(dev.notes || '-')}</td></tr><tr><th>Дата добавления</th><td>${new Date(dev.createdAt).toLocaleString('ru-RU')}</td></tr></table>`;

    const timelineCol = document.getElementById('deviceTimelineColumn');

    // Правки заявки без смены статуса (расположение, описание и т.д.) не
    // создают отдельного события, а отражаются в событии, к которому относятся
    // (последнее событие этой заявки на момент правки). Так значения в истории
    // всегда актуальны, а прежние этапы (например, «Неисправность» до перевода
    // в «Ремонт») сохраняют свои данные.
    const RECORD_EVENT_FIELDS = [
      'requestNumber',
      'importance',
      'serialNumber',
      'newSerialNumber',
      'replaceSerial',
      'newDeviceSerial',
      'newDeviceType',
      'product',
      'techType',
      'location',
      'newLocation',
      'description',
      'malfunctionDate',
      'brokenLocation',
      'breakLocation',
      'recoveryDate',
      'fullRecoveryDate',
      'replaceProduct',
      'replaceType',
      'replaceLocation',
      'defectAct',
      'repairContract',
      'newSPRequisites',
      'newLSIRequisites',
    ];
    const lastStageEvent = {};
    [...historyEvents]
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
      .forEach(h => {
        if (!h.recordId) return;
        if (
          h.action === 'update_record' &&
          !h.statusChanged &&
          !h.completedChanged
        ) {
          const target = lastStageEvent[h.recordId];
          if (target)
            RECORD_EVENT_FIELDS.forEach(f => {
              if (h[f] !== undefined) target[f] = h[f];
            });
        } else if (
          h.action === 'create_record' ||
          h.action === 'update_record'
        ) {
          lastStageEvent[h.recordId] = h;
        }
      });

    // Не показываем update_record, если статус и completed не менялись
    historyEvents = historyEvents.filter(h => {
      if (h.action === 'update_record') {
        const statusChanged = Boolean(h.statusChanged);
        const completedChanged = Boolean(h.completedChanged);
        return statusChanged || completedChanged;
      }
      return true;
    });

    historyEvents.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const fmtDate = v => {
      if (!v) return '';
      try {
        return new Date(v).toLocaleString('ru-RU');
      } catch (e) {
        return String(v);
      }
    };

    // Статус в виде цветной метки — как в таблице заявок
    const completedOf = h =>
      h.newCompleted !== undefined
        ? h.newCompleted
        : h.changes && h.changes.completed;
    const statusBadgeHtml = (status, completed, suffix) => {
      const key =
        completed && (status === 'repair' || status === 'replace')
          ? status + '_done'
          : status || 'info';
      const label =
        key === 'repair_done'
          ? 'Ремонт (выполнено)'
          : key === 'replace_done'
            ? 'Замена (выполнено)'
            : STATUS_LABELS[key] || key || '—';
      return `<span class="status-badge status-${escapeHtml(key)}">${escapeHtml(label)}${suffix ? ' ' + escapeHtml(suffix) : ''}</span>`;
    };

    // Формирует строки деталей заявки — общие поля
    const buildRecordRows = h => {
      let rows = '';
      const addRow = (label, value) => {
        if (
          value !== undefined &&
          value !== null &&
          String(value).trim() !== ''
        ) {
          rows += `<tr><th>${label}</th><td>${escapeHtml(String(value))}</td></tr>`;
        }
      };

      addRow('Пользователь', h.username);
      addRow('№ Заявки', h.requestNumber);
      addRow('Важность', IMPORTANCE_LABELS[h.importance] || h.importance);
      if (h.newStatus || h.status)
        rows += `<tr><th>Статус</th><td>${statusBadgeHtml(h.newStatus || h.status, completedOf(h))}</td></tr>`;
      const isCompleted =
        h.newCompleted !== undefined
          ? h.newCompleted
          : h.changes && h.changes.completed;
      addRow('Выполнено', isCompleted ? 'Да' : 'Нет');
      addRow('Серийный номер', h.serialNumber);
      addRow('Изделие', h.product);
      addRow('Тип техники', h.techType);
      // Заявки по неисправности: «Расположение» (устройства) и «Где произошла поломка».
      // События, записанные в прежнем виде, показываем по новой схеме:
      // прежнее расположение — это «где произошла поломка», а то, куда
      // отнесли сломанное, — «расположение».
      let evLocation = h.location;
      let evBreak;
      if (FAULT_STATUSES.includes(h.newStatus || h.status)) {
        const snapBreak =
          h.breakLocation !== undefined
            ? h.breakLocation
            : h.changes && h.changes.breakLocation;
        if (snapBreak !== undefined) {
          evBreak = snapBreak;
        } else {
          evBreak = h.location;
          evLocation = h.brokenLocation || h.location;
        }
      }
      addRow('Расположение', evLocation);
      addRow('Новое расположение', h.newLocation);

      addRow(
        'Дата обнаружения',
        h.malfunctionDate ? fmtDate(h.malfunctionDate) : ''
      );
      addRow('Где произошла поломка', evBreak);
      addRow(
        'Дата оперативного восстановления',
        h.recoveryDate ? fmtDate(h.recoveryDate) : ''
      );
      addRow(
        'Дата полного восстановления',
        h.fullRecoveryDate ? fmtDate(h.fullRecoveryDate) : ''
      );
      addRow('Дефектовочная ведомость', h.defectAct);
      if (h.repairContract)
        addRow('Контракт на СО', contractDisplayName(h.repairContract));

      addRow('Подменный Сер№', h.replaceSerial);
      addRow('Подменное изделие', h.replaceProduct);
      addRow('Подменный тип техники', h.replaceType);
      addRow('Расположение подменного', h.replaceLocation);

      addRow('Новое устройство Сер№', h.newDeviceSerial);
      addRow('Новое устройство тип', h.newDeviceType);
      addRow('Новые реквизиты СП', h.newSPRequisites);
      addRow('Новые реквизиты ЛСИ', h.newLSIRequisites);

      addRow('Описание', h.description);

      return rows;
    };

    if (!historyEvents.length) {
      timelineCol.innerHTML =
        '<p style="color:var(--text-secondary);text-align:center;padding:2rem;">Нет записей</p>';
    } else {
      let html =
        '<h3 style="margin-bottom:1rem;">' +
        ICON('clipboard') +
        ' История операций (' +
        historyEvents.length +
        ')</h3><div class="timeline">';
      historyEvents.forEach((h, i) => {
        const ts = new Date(h.timestamp);
        const dt =
          ts.toLocaleDateString('ru-RU') +
          '<br>' +
          ts.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          });

        let title = '';
        let titleHtml = null; // если задан — выводится вместо текста (метка статуса)
        let details = '';
        let kind = 'record';
        let iconName = 'clipboard';

        if (h.action === 'create_device') {
          title = 'Добавлено устройство';
          kind = 'create';
          iconName = 'plus';
          details = `
            <tr><th>Действие</th><td>Создание устройства</td></tr>
            <tr><th>Серийный номер</th><td>${escapeHtml(h.serialNumber || '-')}</td></tr>
            <tr><th>Изделие</th><td>${escapeHtml(h.product || '-')}</td></tr>
            <tr><th>Устройство</th><td>${escapeHtml(h.device || '-')}</td></tr>
          `;
        } else if (h.action === 'update_device') {
          title = 'Изменено устройство';
          kind = 'edit';
          iconName = 'pencil';
          const changes = h.changes || {};
          let changeRows = '';
          if (changes.serialNumber)
            changeRows += `<tr><th>Серийный номер</th><td>${escapeHtml(changes.serialNumber)}</td></tr>`;
          if (changes.product)
            changeRows += `<tr><th>Изделие</th><td>${escapeHtml(changes.product)}</td></tr>`;
          if (changes.device)
            changeRows += `<tr><th>Устройство</th><td>${escapeHtml(changes.device)}</td></tr>`;
          if (changes.location)
            changeRows += `<tr><th>Расположение</th><td>${escapeHtml(changes.location)}</td></tr>`;
          if (changes.supplyBasis)
            changeRows += `<tr><th>Основание поставки</th><td>${escapeHtml(changes.supplyBasis)}</td></tr>`;
          if (changes.spRequisites)
            changeRows += `<tr><th>Реквизиты СП</th><td>${escapeHtml(changes.spRequisites)}</td></tr>`;
          if (changes.lsiRequisites)
            changeRows += `<tr><th>Реквизиты ЛСИ</th><td>${escapeHtml(changes.lsiRequisites)}</td></tr>`;
          if (changes.specs)
            changeRows += `<tr><th>Характеристики</th><td>${escapeHtml(changes.specs)}</td></tr>`;
          if (changes.notes)
            changeRows += `<tr><th>Примечание</th><td>${escapeHtml(changes.notes)}</td></tr>`;
          if (changes.warranty)
            changeRows += `<tr><th>Гарантия до</th><td>${escapeHtml(changes.warranty)}</td></tr>`;
          details = `
            <tr><th>Действие</th><td>Обновление устройства</td></tr>
            <tr><th>Серийный номер</th><td>${escapeHtml(h.serialNumber || '-')}</td></tr>
            ${changeRows}
          `;
        } else if (h.action === 'delete_device') {
          title = 'Удалено устройство';
          kind = 'delete';
          iconName = 'trash';
          details = `
            <tr><th>Действие</th><td>Удаление устройства</td></tr>
            <tr><th>Серийный номер</th><td>${escapeHtml(h.serialNumber || '-')}</td></tr>
          `;
        } else if (h.action === 'create_record') {
          const statusLabel = STATUS_LABELS[h.status] || h.status || '—';
          title = statusLabel;
          titleHtml = statusBadgeHtml(h.status, completedOf(h));
          kind = 'record';
          iconName = 'clipboard';
          details =
            `<tr><th>Действие</th><td>Создание заявки</td></tr>` +
            buildRecordRows(h);
        } else if (h.action === 'update_record') {
          const oldLabel = STATUS_LABELS[h.oldStatus] || h.oldStatus || '—';
          const newLabel = STATUS_LABELS[h.newStatus] || h.newStatus || '—';
          if (h.statusChanged) {
            // Новое событие с новым статусом (прежний статус остаётся
            // в предыдущем событии истории)
            title = newLabel;
            titleHtml = statusBadgeHtml(h.newStatus, completedOf(h));
            kind = 'status';
            iconName = 'refresh';
          } else if (h.completedChanged && h.newCompleted) {
            title = `${newLabel} (выполнено)`;
            titleHtml = statusBadgeHtml(
              h.newStatus,
              true,
              h.newStatus === 'repair' || h.newStatus === 'replace'
                ? ''
                : '(выполнено)'
            );
            kind = 'done';
            iconName = 'check-circle';
          } else {
            title = `Изменение: ${newLabel}`;
            titleHtml =
              'Изменение: ' + statusBadgeHtml(h.newStatus, completedOf(h));
            kind = 'edit';
            iconName = 'pencil';
          }
          details =
            `<tr><th>Действие</th><td>Изменение заявки</td></tr>` +
            `<tr><th>Старый статус</th><td>${statusBadgeHtml(h.oldStatus, h.oldCompleted)}</td></tr>` +
            buildRecordRows(h);
        } else {
          title = h.action || 'Событие';
          iconName = 'info';
          details = `
            <tr><th>Действие</th><td>${escapeHtml(h.action || '-')}</td></tr>
            <tr><th>Серийный номер</th><td>${escapeHtml(h.serialNumber || '-')}</td></tr>
          `;
        }

        html += `<div class="timeline-item tl-${kind}" style="margin-bottom:${i < historyEvents.length - 1 ? '1.5rem' : '0'};"><span class="tl-marker">${ICON(iconName)}</span><button class="timeline-btn" onclick="toggleTimelineDetails(this, '${h.id}')"><span class="tl-status">${titleHtml !== null ? titleHtml : escapeHtml(title)}</span><span class="tl-date">${dt}</span></button><div class="timeline-details" id="details_${h.id}"><table>${details}</table></div></div>`;
      });
      html += '</div>';
      timelineCol.innerHTML = html;
    }

    // Документы устройства — справа от истории
    const docsCol = document.getElementById('deviceDocsColumn');
    if (docsCol) {
      const isAdmin = currentUserRole === 'admin';
      const renderDocs = docsList => {
        if (!docsList.length) {
          docsCol.innerHTML = `<h3 style="margin-bottom:1rem;">${ICON('file')} Документы</h3><p class="device-docs-empty">Нет документов</p>`;
          return;
        }
        docsCol.innerHTML =
          `<h3 style="margin-bottom:1rem;">${ICON('file')} Документы</h3>` +
          docsList
            .map(
              d =>
                `<div class="device-doc-item"><a class="device-doc-link" href="${API.documents}/download?id=${encodeURIComponent(d.id)}" target="_blank" rel="noopener">${ICON('download')} <span>${escapeHtml(d.fileName)}</span></a><span class="device-doc-meta">${new Date(d.createdAt).toLocaleDateString('ru-RU')}</span>${isAdmin ? `<button type="button" class="device-doc-del" title="Удалить документ" data-doc-id="${escapeHtml(d.id)}">${ICON('trash')}</button>` : ''}</div>`
            )
            .join('');
        if (isAdmin) {
          docsCol.querySelectorAll('.device-doc-del').forEach(btn => {
            btn.addEventListener('click', async () => {
              const docId = btn.dataset.docId;
              if (!confirm('Удалить документ?')) return;
              const docMeta = docsList.find(x => x.id === docId);
              // Снимок для кнопки «Восстановить» (случайное удаление):
              // сохраняем метаданные и содержимое файла до удаления
              const snapshot =
                docMeta && docMeta.id
                  ? {
                      deviceIds: docMeta.deviceIds || [dev.id],
                      fileName: docMeta.fileName || 'document',
                      mime: docMeta.mime || 'application/octet-stream',
                      dataBase64: await readDocumentBase64(docId),
                    }
                  : null;
              try {
                await apiDelete(API.documents, { id: docId });
                const next = (await getDeviceDocuments(dev.id)).filter(
                  x => x.id !== docId
                );
                renderDocs(next);
                if (snapshot && snapshot.dataBase64) {
                  showToast('Документ удалён', 'success', {
                    duration: 30000,
                    actionLabel: 'Восстановить',
                    onAction: async () => {
                      try {
                        await apiPost(API.documents, {
                          ...snapshot,
                          uploadedBy: currentUser,
                        });
                        renderDocs(await getDeviceDocuments(dev.id));
                        showToast('Документ восстановлен');
                      } catch (ex) {
                        alert('Не удалось восстановить документ');
                      }
                    },
                  });
                } else {
                  showToast('Документ удалён');
                }
              } catch (e) {
                alert('Не удалось удалить документ');
              }
            });
          });
        }
      };
      docsCol.innerHTML = `<h3 style="margin-bottom:1rem;">${ICON('file')} Документы</h3><p class="device-docs-empty">Загрузка...</p>`;
      const docs = await getDeviceDocuments(dev.id);
      renderDocs(docs);
    }

    document.getElementById('deviceInfoModalOverlay').classList.add('active');
  }
  window.openDeviceInfoModal = openDeviceInfoModal;

  function toggleTimelineDetails(btn, recordId) {
    const details = document.getElementById('details_' + recordId);
    if (!details) return;
    const isOpen = details.classList.contains('open');
    document
      .querySelectorAll('.timeline-details.open')
      .forEach(d => d.classList.remove('open'));
    document
      .querySelectorAll('.timeline-btn.active')
      .forEach(b => b.classList.remove('active'));
    if (!isOpen) {
      details.classList.add('open');
      btn.classList.add('active');
    }
  }
  window.toggleTimelineDetails = toggleTimelineDetails;

  function closeDeviceInfoModal() {
    document
      .getElementById('deviceInfoModalOverlay')
      .classList.remove('active');
  }
  function initDeviceInfoModal() {
    document
      .getElementById('closeDeviceInfoModal')
      ?.addEventListener('click', closeDeviceInfoModal);
    document
      .getElementById('deviceInfoModalOverlay')
      ?.addEventListener('click', function (e) {
        if (e.target === this) closeDeviceInfoModal();
      });
    document.addEventListener('keydown', function (e) {
      if (
        e.key === 'Escape' &&
        document
          .getElementById('deviceInfoModalOverlay')
          .classList.contains('active')
      )
        closeDeviceInfoModal();
    });
  }

  async function addDevice(data, opts = {}) {
    // opts.silent — не перезагружать таблицу и фильтры (используется при
    // пакетном добавлении партии устройств; вызывающий код обновит сам).
    try {
      await apiPost(API.devices, data);
      if (!opts.silent) {
        await loadDevicesPage(1, true);
        updateProductSelect();
      }
      return true;
    } catch (e) {
      alert('Ошибка');
      return false;
    }
  }
  async function deleteDevice(id) {
    if (!confirm('Удалить?')) return;
    const dev = devices.find(d => d.id === id);
    const snapshot = dev ? { ...dev } : null;
    try {
      await apiDelete(API.devices, { id });
      selectedDevices.delete(id);
      await loadDevicesPage(1, true);
      updateProductSelect();
      if (snapshot) {
        const restored = { ...snapshot };
        showToast('Устройство удалено', 'success', {
          duration: 30000,
          actionLabel: 'Восстановить',
          onAction: async () => {
            try {
              await apiPost(API.devices, restored);
              await loadDevicesPage(1, true);
              updateProductSelect();
              showToast('Устройство восстановлено');
            } catch (e) {
              alert('Не удалось восстановить устройство');
            }
          },
        });
      }
    } catch (e) {}
  }

  // ===== Выбор устройств для экспорта и акта =====
  // Если ничего не выбрано — берутся устройства из таблицы (с учётом фильтров),
  // если выбрано — только выбранные (выбор сохраняется при смене фильтров).
  const selectedDevices = new Map(); // id -> устройство

  const isDeviceVisible = d => d.product && String(d.product).trim();

  function getDevicesForOutput() {
    const visible = devices.filter(isDeviceVisible);
    if (!selectedDevices.size) return visible;
    const inTable = visible.filter(d => selectedDevices.has(d.id));
    const ids = new Set(inTable.map(d => d.id));
    const others = [...selectedDevices.values()].filter(d => !ids.has(d.id));
    return [...inTable, ...others];
  }

  function updateSelectionUI() {
    const n = selectedDevices.size;
    const info = document.getElementById('devicesSelectionInfo');
    if (info) info.classList.toggle('visible', n > 0);
    const cnt = document.getElementById('devicesSelectedCount');
    if (cnt) cnt.textContent = n;
    const all = document.getElementById('devicesSelectAll');
    if (all) {
      const visible = devices.filter(isDeviceVisible);
      const sel = visible.filter(d => selectedDevices.has(d.id)).length;
      all.checked = visible.length > 0 && sel === visible.length;
      all.indeterminate = sel > 0 && sel < visible.length;
    }
    document.querySelectorAll('#devicesTableBody tr').forEach(tr => {
      const cb = tr.querySelector('.dev-select');
      if (cb) tr.classList.toggle('row-selected', cb.checked);
    });
  }

  // Добавляет в строку устройства ячейку с флажком выбора
  function decorateDeviceRow(tr, d) {
    const selected = selectedDevices.has(d.id);
    if (selected) selectedDevices.set(d.id, d); // обновляем данные устройства
    tr.insertAdjacentHTML(
      'afterbegin',
      `<td class="col-select"><input type="checkbox" class="dev-select" data-id="${escapeHtml(d.id)}"${selected ? ' checked' : ''} title="Выбрать"></td>`
    );
    if (selected) tr.classList.add('row-selected');
  }

  function initDevicesSelection() {
    const table = document.getElementById('devicesTable');
    if (!table || table._selectionBound) return;
    table._selectionBound = true;
    table.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'devicesSelectAll') {
        devices.filter(isDeviceVisible).forEach(d => {
          if (t.checked) selectedDevices.set(d.id, d);
          else selectedDevices.delete(d.id);
        });
        document
          .querySelectorAll('#devicesTableBody .dev-select')
          .forEach(cb => (cb.checked = t.checked));
      } else if (t.classList.contains('dev-select')) {
        const d = devices.find(x => x.id === t.dataset.id);
        if (t.checked && d) selectedDevices.set(d.id, d);
        else selectedDevices.delete(t.dataset.id);
      } else return;
      updateSelectionUI();
    });
    document
      .getElementById('devicesClearSelection')
      ?.addEventListener('click', () => {
        selectedDevices.clear();
        document
          .querySelectorAll('#devicesTableBody .dev-select')
          .forEach(cb => (cb.checked = false));
        updateSelectionUI();
      });
  }

  function renderDevicesTable() {
    const tb = document.getElementById('devicesTableBody');
    if (!tb) return;
    tb.innerHTML = '';
    const isAdmin = currentUserRole === 'admin';
    const colSpan = isAdmin ? 12 : 11;
    const visibleDevices = devices.filter(isDeviceVisible);
    if (!visibleDevices.length) {
      tb.innerHTML = `<tr><td colspan="${colSpan}" class="no-records">Нет устройств</td></tr>`;
      updateSelectionUI();
      return;
    }
    const thead = document.querySelector('#devicesTable thead tr');
    if (thead) {
      thead.innerHTML =
        '<th class="col-select"><input type="checkbox" id="devicesSelectAll" title="Выбрать все устройства в таблице"></th><th>Изделие</th><th>Устройство</th><th>Серийный номер</th><th>Основание поставки</th><th>Реквизиты СП</th><th>Реквизиты ЛСИ</th><th>Расположение</th><th>Характеристики</th><th>Примечание</th><th>Дата добавления</th>' +
        (isAdmin ? '<th>Действия</th>' : '');
    }
    visibleDevices.forEach((d, i) => {
      const tr = document.createElement('tr');
      tr.style.setProperty('--i', String(i));
      tr.innerHTML = `<td>${escapeHtml(d.product)}</td><td>${escapeHtml(d.device)}</td><td><a href="javascript:void(0)" onclick="openDeviceInfoModal('${escapeHtml(d.serialNumber)}')" class="serial-link">${escapeHtml(d.serialNumber)}</a></td><td>${escapeHtml(d.supplyBasis || '-')}</td><td>${escapeHtml(d.spRequisites || '-')}</td><td>${escapeHtml(d.lsiRequisites || '-')}</td><td>${escapeHtml(d.location || '-')}</td><td class="cell-ellipsis-120" title="${escapeHtml(d.specs || '')}">${escapeHtml(d.specs || '-')}</td><td class="cell-ellipsis-150" title="${escapeHtml(d.notes || '')}">${escapeHtml(d.notes || '-')}</td><td>${new Date(d.createdAt).toLocaleDateString('ru-RU')}</td>${isAdmin ? `<td><div class="action-buttons"><button class="edit-btn" title="Редактировать">${ICON('pencil')}</button><button class="delete-btn" title="Удалить">${ICON('trash')}</button></div></td>` : ''}`;
      if (isAdmin) {
        tr.querySelector('.delete-btn')?.addEventListener('click', () =>
          deleteDevice(d.id)
        );
        tr.querySelector('.edit-btn')?.addEventListener('click', () =>
          openDeviceEditModal(d.id)
        );
      }
      decorateDeviceRow(tr, d);
      tb.appendChild(tr);
    });
    attachCellTitles(tb);
    if (!devicesAllLoaded) {
      const tr = document.createElement('tr');
      tr.id = 'devicesLoader';
      tr.innerHTML = `<td colspan="${colSpan}" style="text-align:center;padding:1rem;color:var(--text-secondary);">Загрузка...</td>`;
      tb.appendChild(tr);
    }
    updateSelectionUI();
  }
  function appendDevicesTable(newDevices) {
    const tb = document.getElementById('devicesTableBody');
    if (!tb) return;
    const loader = document.getElementById('devicesLoader');
    if (loader) loader.remove();
    const isAdmin = currentUserRole === 'admin';
    newDevices.forEach(d => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${escapeHtml(d.product)}</td><td>${escapeHtml(d.device)}</td><td><a href="javascript:void(0)" onclick="openDeviceInfoModal('${escapeHtml(d.serialNumber)}')" class="serial-link">${escapeHtml(d.serialNumber)}</a></td><td>${escapeHtml(d.supplyBasis || '-')}</td><td>${escapeHtml(d.spRequisites || '-')}</td><td>${escapeHtml(d.lsiRequisites || '-')}</td><td>${escapeHtml(d.location || '-')}</td><td class="cell-ellipsis-120" title="${escapeHtml(d.specs || '')}">${escapeHtml(d.specs || '-')}</td><td class="cell-ellipsis-150" title="${escapeHtml(d.notes || '')}">${escapeHtml(d.notes || '-')}</td><td>${new Date(d.createdAt).toLocaleDateString('ru-RU')}</td>${isAdmin ? `<td><div class="action-buttons"><button class="edit-btn" title="Редактировать">${ICON('pencil')}</button><button class="delete-btn" title="Удалить">${ICON('trash')}</button></div></td>` : ''}`;
      if (isAdmin) {
        tr.querySelector('.delete-btn')?.addEventListener('click', () =>
          deleteDevice(d.id)
        );
        tr.querySelector('.edit-btn')?.addEventListener('click', () =>
          openDeviceEditModal(d.id)
        );
      }
      decorateDeviceRow(tr, d);
      tb.appendChild(tr);
    });
    attachCellTitles(tb);
    if (!devicesAllLoaded) {
      const colSpan = isAdmin ? 12 : 11;
      const tr = document.createElement('tr');
      tr.id = 'devicesLoader';
      tr.innerHTML = `<td colspan="${colSpan}" style="text-align:center;padding:1rem;color:var(--text-secondary);">Загрузка...</td>`;
      tb.appendChild(tr);
    }
    updateSelectionUI();
  }

  function updateDeviceFilterSelects() {
    const el = document.getElementById('filterDevProduct');
    if (!el) return;
    const cv = el.value;
    el.innerHTML = '<option value="">Все изделия</option>';
    [...new Set(devices.map(d => d.product).filter(Boolean))]
      .sort()
      .forEach(p => {
        const o = document.createElement('option');
        o.value = p;
        o.textContent = p;
        el.appendChild(o);
      });
    el.value = cv;
  }

  function initDevicesFilters() {
    ['filterDevProduct'].forEach(id =>
      document
        .getElementById(id)
        ?.addEventListener('change', () => loadDevicesPage(1, true))
    );
    [
      'filterDevDevice',
      'filterDevSerial',
      'filterDevLocation',
      'filterDevSupplyBasis',
      'filterDevSPRequisites',
      'filterDevLSIRequisites',
    ].forEach(id =>
      document.getElementById(id)?.addEventListener('input', function () {
        clearTimeout(this._debounce);
        this._debounce = setTimeout(() => loadDevicesPage(1, true), 500);
      })
    );
    document
      .getElementById('resetDevFiltersBtn')
      ?.addEventListener('click', () => {
        [
          'filterDevProduct',
          'filterDevDevice',
          'filterDevSerial',
          'filterDevLocation',
          'filterDevSupplyBasis',
          'filterDevSPRequisites',
          'filterDevLSIRequisites',
        ].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        loadDevicesPage(1, true);
      });
  }

  function exportToCSV(data, columns, filename) {
    if (!data?.length) {
      alert('Нет данных');
      return;
    }
    let csv =
      '\uFEFF' +
      columns
        .map(c => '"' + (c.label || c).replace(/"/g, '""') + '"')
        .join(';') +
      '\n';
    data.forEach(row => {
      csv +=
        columns
          .map(c => {
            let v = row[c.id] || '';
            if (row.customFields?.[c.id]) v = row.customFields[c.id];
            return '"' + String(v).replace(/"/g, '""') + '"';
          })
          .join(';') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = filename + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function initExportButtons() {
    const exportRecordsBtn = document.getElementById('exportRecordsBtn');
    if (exportRecordsBtn) {
      const newBtn = exportRecordsBtn.cloneNode(true);
      exportRecordsBtn.parentNode.replaceChild(newBtn, exportRecordsBtn);
      newBtn.addEventListener('click', () => {
        const f = records;
        exportToCSV(
          f.map(r => ({
            ...r,
            createdAt: new Date(r.createdAt).toLocaleString('ru-RU'),
            importance: IMPORTANCE_LABELS[r.importance] || r.importance,
            status: STATUS_LABELS[r.status] || r.status,
          })),
          [
            { id: 'createdAt', label: 'Дата и время' },
            { id: 'username', label: 'Пользователь' },
            { id: 'requestNumber', label: '№ Заявки' },
            { id: 'importance', label: 'Важность' },
            { id: 'status', label: 'Статус' },
            { id: 'serialNumber', label: 'Серийный номер' },
            { id: 'product', label: 'Изделие' },
            { id: 'techType', label: 'Тип техники' },
            { id: 'location', label: 'Расположение' },
            { id: 'description', label: 'Описание' },
          ],
          'records_' + new Date().toISOString().slice(0, 10)
        );
      });
    }
    const exportDevicesBtn = document.getElementById('exportDevicesBtn');
    if (exportDevicesBtn) {
      const newBtn = exportDevicesBtn.cloneNode(true);
      exportDevicesBtn.parentNode.replaceChild(newBtn, exportDevicesBtn);
      newBtn.addEventListener('click', () => {
        const f = getDevicesForOutput();
        exportToCSV(
          f.map(d => ({
            ...d,
            createdAt: new Date(d.createdAt).toLocaleDateString('ru-RU'),
          })),
          [
            { id: 'product', label: 'Изделие' },
            { id: 'device', label: 'Устройство' },
            { id: 'serialNumber', label: 'Серийный номер' },
            { id: 'supplyBasis', label: 'Основание поставки' },
            { id: 'spRequisites', label: 'Реквизиты СП' },
            { id: 'lsiRequisites', label: 'Реквизиты ЛСИ' },
            { id: 'location', label: 'Расположение' },
            { id: 'specs', label: 'Характеристики' },
            { id: 'notes', label: 'Примечание' },
            { id: 'createdAt', label: 'Дата добавления' },
          ],
          'devices_' + new Date().toISOString().slice(0, 10)
        );
      });
    }
    const printActBtn = document.getElementById('printActBtn');
    if (printActBtn) {
      const newBtn = printActBtn.cloneNode(true);
      printActBtn.parentNode.replaceChild(newBtn, printActBtn);
      newBtn.addEventListener('click', () => {
        const devs = getDevicesForOutput();
        if (!devs.length) {
          alert('Нет устройств');
          return;
        }
        const now = new Date().toLocaleString('ru-RU');
        let h = `<html><head><meta charset="utf-8"><title>Акт</title><style>body{font-family:Arial;padding:40px}h1{text-align:center;font-size:18px}h2{text-align:center;font-size:14px}table{width:100%;border-collapse:collapse;margin-top:20px;font-size:12px}th,td{border:1px solid #000;padding:6px 8px}th{background:#f0f0f0}.footer{margin-top:40px;display:flex;justify-content:space-between}.sign{width:200px;border-top:1px solid #000;text-align:center;padding-top:5px}</style></head><body><h1>АКТ ПРИЁМА-ПЕРЕДАЧИ</h1><h2>от ${now}</h2><table><tr><th>№</th><th>Изделие</th><th>Устройство</th><th>Серийный №</th><th>Основание</th><th>Расположение</th></tr>`;
        devs.forEach((d, i) => {
          h += `<tr><td>${i + 1}</td><td>${d.product}</td><td>${d.device}</td><td>${d.serialNumber}</td><td>${d.supplyBasis || '-'}</td><td>${d.location || '-'}</td></tr>`;
        });
        h += `</table><div class="footer"><div class="sign">Сдал</div><div class="sign">Принял</div></div></body></html>`;
        const pw = window.open('', '_blank');
        pw.document.write(h);
        pw.document.close();
        pw.print();
      });
    }
  }

  // Корректный CSV-парсер: автоопределение разделителя (; или ,),
  // поддержка кавычек, экранированных "" и переводов строк внутри полей.
  // Позволяет импортировать файлы, изменённые вручную или сохранённые
  // Excel'ем (он может использовать запятую как разделитель).
  function parseCSV(text) {
    // Убираем BOM (Excel иногда пишет его в начало)
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    // Нормализуем CRLF
    text = text.replace(/\r\n/g, '\n');

    // Определяем разделитель по первой строке: считаем ; и , вне кавычек,
    // выбираем тот, которого больше
    const countDelim = (s, d) => {
      let n = 0,
        q = false;
      for (let k = 0; k < s.length; k++) {
        const ch = s[k];
        if (ch === '"') q = !q;
        else if (!q && ch === d) n++;
      }
      return n;
    };
    const firstLine = text.split('\n')[0] || '';
    const delim =
      countDelim(firstLine, ';') >= countDelim(firstLine, ',') ? ';' : ',';

    const rows = [];
    let row = [],
      field = '',
      inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    // Убираем пустые строки
    return rows.filter(r => r.some(v => String(v).trim() !== ''));
  }

  function initImportButtons() {
    const btn = document.getElementById('importDevicesBtn'),
      inp = document.getElementById('importFileInput');
    if (!btn || !inp) return;
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    const newInp = inp.cloneNode(true);
    inp.parentNode.replaceChild(newInp, inp);
    newBtn.addEventListener('click', () => newInp.click());
    newInp.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async function (ev) {
        const rows = parseCSV(ev.target.result || '');
        if (rows.length < 2) {
          alert('Файл пуст');
          return;
        }
        const headers = rows[0].map(h => h.trim());
        const headerIndex = name => headers.findIndex(h => h === name);
        const idx = {
          product: headerIndex('Изделие'),
          device: headerIndex('Устройство'),
          serial: headerIndex('Серийный номер'),
          supplyBasis: headerIndex('Основание поставки'),
          spRequisites: headerIndex('Реквизиты СП'),
          lsiRequisites: headerIndex('Реквизиты ЛСИ'),
          location: headerIndex('Расположение'),
          specs: headerIndex('Характеристики'),
          notes: headerIndex('Примечание'),
          warranty: headerIndex('Гарантия до'),
        };
        let imported = 0;
        for (let i = 1; i < rows.length; i++) {
          const vals = rows[i];
          const get = j => (j >= 0 && vals[j] !== undefined ? vals[j].trim() : '');
          const dev = {
            product: get(idx.product),
            device: get(idx.device),
            serialNumber: get(idx.serial),
            supplyBasis: get(idx.supplyBasis),
            spRequisites: get(idx.spRequisites),
            lsiRequisites: get(idx.lsiRequisites),
            location: get(idx.location),
            specs: get(idx.specs),
            notes: get(idx.notes),
            warranty: get(idx.warranty),
          };
          if (dev.serialNumber) {
            try {
              await apiPost(API.devices, dev);
              imported++;
            } catch (ex) {}
          }
        }
        if (imported) {
          alert(`Импортировано: ${imported}`);
          await loadDevicesPage(1, true);
          updateProductSelect();
          await loadStatistics();
        } else alert('Не удалось импортировать');
      };
      reader.readAsText(file, 'UTF-8');
    });
  }

  // Загрузка документа и привязка его к выбранным устройствам
  function initDocUpload() {
    const btn = document.getElementById('uploadDocBtn'),
      inp = document.getElementById('uploadDocFileInput');
    if (!btn || !inp) return;
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    const newInp = inp.cloneNode(true);
    inp.parentNode.replaceChild(newInp, inp);
    newBtn.addEventListener('click', () => {
      const targets = getDevicesForOutput();
      if (!targets.length) {
        alert('Нет устройств для прикрепления документа');
        return;
      }
      newInp.click();
    });
    newInp.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      const targets = getDevicesForOutput();
      if (!targets.length) {
        alert('Нет устройств для прикрепления документа');
        return;
      }
      const deviceIds = [...new Set(targets.map(d => d.id))];
      const reader = new FileReader();
      reader.onload = async function (ev) {
        try {
          const dataBase64 = String(ev.target.result || '').split(',')[1] || '';
          await apiPost(API.documents, {
            deviceIds,
            fileName: file.name,
            mime: file.type || 'application/octet-stream',
            dataBase64,
            uploadedBy: currentUser,
          });
          showToast(
            `Документ «${file.name}» прикреплён к ${deviceIds.length} устройств(ам)`
          );
        } catch (ex) {
          alert('Не удалось загрузить документ');
        }
      };
      reader.readAsDataURL(file);
    });
  }

  // Список документов устройства (метаданные) с сервера
  async function getDeviceDocuments(deviceId) {
    try {
      const r = await fetch(
        API.documents + '?deviceId=' + encodeURIComponent(deviceId)
      );
      if (!r.ok) return [];
      return await r.json();
    } catch (e) {
      return [];
    }
  }

  // Читает содержимое документа как base64 (нужно для восстановления)
  async function readDocumentBase64(docId) {
    try {
      const r = await fetch(
        API.documents + '/download?id=' + encodeURIComponent(docId)
      );
      if (!r.ok) return '';
      const blob = await r.blob();
      return await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () =>
          resolve(String(fr.result || '').split(',')[1] || '');
        fr.onerror = () => reject(new Error('read error'));
        fr.readAsDataURL(blob);
      });
    } catch (e) {
      return '';
    }
  }

  // Счётчик цифр статистики (лёгкий count-up)
  function animateCount(el, value) {
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = value;
      return;
    }
    const from = Number(String(el.textContent).replace(/[^\d-]/g, '')) || 0;
    if (from === value) return;
    const start = performance.now();
    const duration = 500;
    const step = now => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (value - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function loadStatistics() {
    try {
      const stats = await apiGet('/penny/statistics');
      renderStatisticsFromData(stats);
    } catch (e) {}
  }

  function renderStatisticsFromData(stats) {
    if (!document.getElementById('statisticsPage')) return;
    animateCount(document.getElementById('statTotalDevices'), stats.totalDevices);
    animateCount(document.getElementById('statTotalRecords'), stats.totalRecords);
    animateCount(document.getElementById('statCompleted'), stats.completed);
    animateCount(document.getElementById('statInProgress'), stats.inProgress);
    animateCount(document.getElementById('statMalfunctions'), stats.malfunctions);
    animateCount(document.getElementById('statMoves'), stats.moves);
    const stb = document.getElementById('statsTableBody');
    stb.innerHTML = '';
    const sp = Object.entries(stats.byProduct).sort(
      (a, b) => b[1].count - a[1].count
    );
    if (!sp.length)
      stb.innerHTML =
        '<tr><td colspan="6" class="no-records">Нет данных</td></tr>';
    else
      sp.forEach(([p, s], i) => {
        const tr = document.createElement('tr');
        tr.style.setProperty('--i', String(i));
        tr.innerHTML = `<td>${escapeHtml(p)}</td><td>${s.count}</td><td>${s.records}</td><td>${s.malfunctions}</td><td>${s.moves}</td><td>${s.infos}</td>`;
        stb.appendChild(tr);
      });
    const sstb = document.getElementById('statusStatsTableBody');
    sstb.innerHTML = '';
    Object.entries(stats.byStatus).forEach(([key, s], i) => {
      const labels = {
        malfunction: 'Неисправность',
        move: 'Перемещение',
        info: 'Информация',
        repair: 'Ремонт',
        replace: 'Замена',
        archive: 'Архив',
      };
      if (!labels[key]) return;
      const tr = document.createElement('tr');
      tr.style.setProperty('--i', String(i));
      tr.innerHTML = `<td>${labels[key]}</td><td>${s.total}</td><td>${s.completed}</td><td>${s.total - s.completed}</td>`;
      sstb.appendChild(tr);
    });
    const ustb = document.getElementById('userStatsTableBody');
    if (ustb) {
      ustb.innerHTML = '';
      const su = Object.entries(stats.byUser).sort(
        (a, b) => b[1].total - a[1].total
      );
      if (!su.length)
        ustb.innerHTML =
          '<tr><td colspan="8" class="no-records">Нет данных</td></tr>';
      else
        su.forEach(([un, s]) => {
          const pt =
            stats.totalRecords > 0
              ? ((s.total / stats.totalRecords) * 100).toFixed(1) + '%'
              : '0%';
          const tr = document.createElement('tr');
          tr.innerHTML = `<td><strong>${escapeHtml(un)}</strong></td><td>${s.total} (${pt})</td><td>${s.completed}</td><td>${s.inProgress}</td><td>${pt}</td><td>${s.malfunctions}</td><td>${s.moves}</td><td>${s.infos}</td>`;
          ustb.appendChild(tr);
        });
    }
    const wtb = document.getElementById('warrantyTableBody');
    if (wtb) {
      wtb.innerHTML = '';
      if (!stats.warrantyAlerts.length)
        wtb.innerHTML =
          '<tr><td colspan="4" class="no-records">Нет данных</td></tr>';
      else
        stats.warrantyAlerts.forEach(d => {
          const tr = document.createElement('tr');
          let st = ICON('check-circle') + ' Действует';
          if (d.status === 'expired') {
            st = ICON('x-circle') + ' Истекла';
            tr.style.background = 'rgba(255,71,87,0.1)';
          } else if (d.status === 'expiring') {
            st = ICON('alert-triangle') + ' Истекает';
            tr.style.background = 'rgba(255,165,2,0.1)';
          }
          tr.innerHTML = `<td>${escapeHtml(d.device)}</td><td>${escapeHtml(d.serialNumber)}</td><td>${new Date(d.warranty).toLocaleDateString('ru-RU')}</td><td>${st}</td>`;
          wtb.appendChild(tr);
        });
    }
    [stb, sstb, ustb, wtb].forEach(t => t && attachCellTitles(t));
  }

  const instructionsContent = {
    user_guide: `<div class="instructions-content">
<h1>Руководство пользователя</h1>
<p>Программа предназначена для ведения электронного журнала заявок на технику: неисправности, перемещения, информация, а также справочника устройств, договоров и статистики.</p>

<h2>1. Вход в систему</h2>
<p>При запуске программы открывается окно входа с двумя вкладками.</p>
<h3>Вкладка «Вход»</h3>
<ol>
<li>В поле <strong>Логин</strong> введите имя пользователя.</li>
<li>В поле <strong>Пароль</strong> введите пароль.</li>
<li>Нажмите кнопку <strong>«Войти»</strong>.</li>
</ol>
<h3>Вкладка «Регистрация»</h3>
<ol>
<li>Придумайте <strong>Логин</strong> — не короче 3 символов.</li>
<li>Придумайте <strong>Пароль</strong> — не короче 4 символов.</li>
<li>Повторите пароль в поле <strong>Подтвердите пароль</strong>.</li>
<li>Нажмите кнопку <strong>«Зарегистрироваться»</strong>.</li>
<li>После сообщения «Регистрация успешна!» программа сама переведёт вас ко входу — войдите с новым логином и паролем.</li>
</ol>
<p><strong>Выход из системы.</strong> Нажмите кнопку <strong>«Выйти»</strong> внизу боковой панели. При следующем запуске вход восстанавливается автоматически.</p>

<h2>2. Главное окно программы</h2>
<p>Рабочее окно состоит из боковой панели слева и рабочей области по центру.</p>
<h3>Боковая панель</h3>
<ul>
<li><strong>Логотип</strong> и <strong>кнопка сворачивания</strong> — вверху панели.</li>
<li><strong>Меню разделов</strong> — список страниц программы.</li>
<li>Кнопка <strong>«+ Создать таблицу»</strong> — для создания собственного раздела (см. раздел 7).</li>
<li>Внизу панели: <strong>ваше имя и роль</strong> (Админ / Пользователь), кнопка <strong>резервной копии</strong>, кнопка <strong>темы</strong> (тёмная / светлая) и кнопка <strong>«Выйти»</strong>.</li>
</ul>
<h3>Разделы меню</h3>
<ul>
<li><strong>Главная</strong> — электронный журнал заявок: создание, редактирование, выполнение, удаление.</li>
<li><strong>Вся техника</strong> — справочник всех устройств.</li>
<li><strong>Контракты</strong> — «Договорная база»: договоры и сроки гарантии.</li>
<li><strong>Статистика</strong> — сводные цифры по заявкам и контроль гарантийных сроков.</li>
<li><strong>Инструкции</strong> — встроенная справка: вкладки «Для пользователя», «Для администратора», «Для разработчика». Вкладки для администратора и разработчика видны только администратору.</li>
<li><strong>Свои таблицы</strong> — дополнительные разделы, созданные через кнопку «+ Создать таблицу».</li>
</ul>
<h2>3. Раздел «Заявки» (Главная)</h2>
<p>В таблице хранятся все заявки. Колонки таблицы: <strong>Дата и время · Пользователь · № Заявки · Важность · Статус · Серийный номер · Изделие · Тип техники · Расположение · Описание · Действия</strong>.</p>
<p>Над таблицей расположены кнопки <strong>«Добавить запись»</strong> и <strong>«Экспорт CSV»</strong>, а также строка фильтров.</p>
<h3>3.1. Создание заявки</h3>
<p>Нажмите кнопку <strong>«Добавить запись»</strong>. В открывшемся окне:</p>
<ul>
<li><strong>№ Заявки</strong>, <strong>Пользователь</strong> и <strong>Дата и время</strong> заполняются автоматически — менять их не нужно.</li>
<li><strong>Статус</strong> — обязательно выбрать: «Информация», «Перемещение» или «Неисправность».</li>
<li><strong>Важность</strong> — по умолчанию «2 - Средняя»; можно выбрать «1 - Низкая» или «3 - Высокая».</li>
<li><strong>Серийный номер</strong> — номер устройства; при вводе программа подсказывает варианты.</li>
<li><strong>Изделие</strong> — выбирается из списка.</li>
<li><strong>Тип техники</strong>, <strong>Расположение</strong>, <strong>Описание</strong> — текстовые поля.</li>
</ul>
<p>Поля со звёздочкой — обязательные. Часть полей появляется только после выбора статуса. Если обязательное поле не заполнено, программа выделит его красной рамкой и покажет сообщение «Заполните обязательные поля (выделены красным)».</p>
<h4>Что обязательно заполнять в зависимости от статуса</h4>
<ul>
<li><strong>Информация</strong> — заявка-сообщение, специальных обязательных полей нет. Если серийный номер указан и он есть в базе «Вся техника», надо выбрать <strong>Изделие</strong>; если номера в базе нет — изделие выбирать нельзя.</li>
<li><strong>Перемещение</strong> — обязательны <strong>Серийный номер</strong>, <strong>Тип техники</strong> и <strong>Новое расположение</strong> (поле появляется при выборе статуса). Изделие обязательно, только если серийный номер есть в базе.</li>
<li><strong>Неисправность</strong> — обязательны: <strong>Дата и время обнаружения</strong>, <strong>Серийный номер</strong> (должен быть в базе), <strong>Изделие</strong>, <strong>Тип техники</strong>, <strong>Расположение</strong> и <strong>Описание</strong>.</li>
</ul>
<p>Дополнительные поля неисправности:</p>
<ul>
<li><strong>Где произошла поломка</strong> — заполняется автоматически.</li>
<li><strong>Дата и время оперативного восстановления</strong> — необязательное поле.</li>
<li>Блок <strong>«Выдано на подмену»</strong> — если на время ремонта выдано подменное устройство: его серийный номер, изделие, тип техники и расположение (все необязательные).</li>
</ul>
<p>В конце нажмите <strong>«Добавить запись»</strong> — появится уведомление «Запись успешно добавлена».</p>
<p><strong>Важно про базу.</strong> «База» — это раздел «Вся техника». Заявку со статусом «Неисправность» можно создать только по устройству, которое уже внесено в базу.</p>
<h3>3.2. Выполнение заявки и смена статуса</h3>
<p>В колонке «Действия» у заявки могут быть кнопки:</p>
<ul>
<li><strong>«Решение ▼»</strong> — список дальнейших действий по заявке;</li>
<li><strong>✓</strong> (галочка «Выполнено») — отметить заявку выполненной;</li>
<li><strong>✏️</strong> (карандаш) — редактирование заявки;</li>
<li><strong>🗑</strong> (корзина) — удаление заявки.</li>
</ul>
<p>Статусы заявок: <strong>Информация</strong>, <strong>Перемещение</strong>, <strong>Неисправность</strong>, <strong>Ремонт</strong>, <strong>Замена</strong>, <strong>Архив</strong>, а также «Ремонт (выполнено)» и «Замена (выполнено)».</p>
<h4>Как движется заявка</h4>
<ul>
<li>Заявки <strong>«Информация»</strong> и <strong>«Перемещение»</strong> считаются выполненными сразу после создания — их статус изменить нельзя, в строке видна зелёная галочка и дата выполнения.</li>
<li><strong>Неисправность</strong> — нажмите «Решение ▼» и выберите: <strong>Ремонт</strong>, <strong>Замена</strong> или <strong>Архив</strong>.</li>
<li><strong>Ремонт</strong> — нажмите «Решение ▼» и выберите: <strong>Выполнено</strong>, <strong>Замена</strong> или <strong>Архив</strong>.</li>
<li><strong>Замена</strong> — завершается кнопкой-галочкой <strong>✓ «Выполнено»</strong>.</li>
</ul>
<p>При выборе действия в «Решение ▼» откроется окно редактирования:</p>
<ul>
<li><strong>Ремонт:</strong> обязательно заполните <strong>Дефектовочную ведомость</strong> (поле помечено звёздочкой). По желанию выберите <strong>Контракт на СО</strong> и нажмите «Сохранить изменения».</li>
<li><strong>Ремонт → Выполнено:</strong> дефектовочная ведомость обязательна; <strong>Дата и время полного восстановления</strong> подставляются автоматически (их можно изменить).</li>
<li><strong>Замена:</strong> заполните дефектовочную ведомость, при необходимости укажите <strong>«Куда поставили подменное»</strong> и сохраните.</li>
<li><strong>Замена → Выполнено (галочка):</strong> заполните блок <strong>«Новое устройство»</strong> — все поля обязательные: <strong>Серийный номер</strong> (должен быть в базе «Вся техника»), <strong>Тип техники</strong>, <strong>Реквизиты СП</strong>, <strong>Реквизиты ЛСИ</strong>.</li>
<li><strong>Архив:</strong> сохраните открывшееся окно — заявка перейдёт в архив.</li>
</ul>

<h3>3.3. Редактирование заявки</h3>
<p>Нажмите кнопку <strong>✏️</strong> — откроется окно редактирования.</p>
<ul>
<li>Можно изменить <strong>Важность</strong>, <strong>Серийный номер</strong>, <strong>Изделие</strong>, <strong>Тип техники</strong>, <strong>Расположение</strong>, <strong>Описание</strong> и другие поля заявки.</li>
<li>У заявок «Информация» и «Перемещение» статус изменить нельзя — программа сообщит об этом.</li>
<li>При смене серийного номера программа сама обновит расположение старого и нового устройств.</li>
<li>По завершении нажмите <strong>«Сохранить изменения»</strong> — появится уведомление «Изменения сохранены».</li>
</ul>

<h3>3.4. Удаление заявки</h3>
<ol>
<li>Нажмите кнопку <strong>🗑</strong> в строке заявки.</li>
<li>Подтвердите вопрос «Удалить?».</li>
<li>Заявка удаляется без возможности восстановления; связанные изменения данных устройств откатываются автоматически.</li>
</ol>

<h3>3.5. Поиск и фильтры</h3>
<ul>
<li>Фильтры: <strong>Важность</strong>, <strong>Изделие</strong>, <strong>Статус</strong>, <strong>Пользователь</strong>, а также текстовые поля <strong>Тип техники</strong>, <strong>Расположение</strong> и <strong>Серийный номер</strong>.</li>
<li>Справа виден счётчик найденных записей, кнопка <strong>«Сбросить»</strong> очищает все фильтры.</li>
<li>Кнопка <strong>«Экспорт CSV»</strong> выгружает таблицу заявок в файл для Excel — с учётом активных фильтров.</li>
</ul>
<h2>4. Раздел «Вся техника»</h2>
<p>Справочник устройств, внесённых в базу. Колонки: <strong>Изделие, Устройство, Серийный номер, Основание поставки, Реквизиты СП, Реквизиты ЛСИ, Расположение, Характеристики, Примечание, Дата добавления</strong>.</p>
<ul>
<li><strong>Карточка устройства.</strong> Нажмите на <strong>серийный номер</strong> (синяя ссылка) — откроется окно с полными данными устройства и лентой событий по нему (все заявки и изменения статусов).</li>
<li><strong>Экспорт, импорт, акт.</strong> Кнопки <strong>«Экспорт CSV»</strong> (выгрузка списка в файл), <strong>«Импорт CSV»</strong> (загрузка устройств из файла) и <strong>«Акт»</strong> (документ для печати).</li>
<li><strong>Выбор устройств.</strong> Отметьте галочками нужные строки в первом столбце — счётчик покажет «Выбрано: N», и экспорт/акт будут только по выбранным. Кнопка <strong>«Снять выбор»</strong> убирает все отметки.</li>
<li><strong>Фильтры</strong> над таблицей: по <strong>изделию</strong>, <strong>устройству</strong>, <strong>серийному номеру</strong>, <strong>расположению</strong>, <strong>основанию поставки</strong>, <strong>реквизитам СП</strong> и <strong>ЛСИ</strong>.</li>
</ul>
<p><strong>Администратору:</strong> кнопка <strong>«Добавить устройство»</strong>, а также карандаш <strong>✏️</strong> и корзина <strong>🗑</strong> в строке — для добавления, изменения и удаления устройств. Обязательные поля: <strong>Изделие</strong>, <strong>Устройство</strong>, <strong>Серийный номер</strong>, <strong>Основание поставки</strong>, <strong>Реквизиты СП</strong>, <strong>Реквизиты ЛСИ</strong>. Необязательные: <strong>Контракт поставки</strong>, <strong>Расположение</strong>, <strong>Характеристики</strong>, <strong>Гарантия до</strong>, <strong>Примечание</strong>.</p>

<h2>5. Раздел «Контракты»</h2>
<p>Здесь показан список договоров («Договорная база»). Колонки: <strong>№, Дата заключения, Номер контракта, Реквизиты нашего входящего, Вид работ, Изделия, Краткое наименование, Срок гарантии, Дата акта сдачи-приёмки, Гарантия до</strong>.</p>
<ul>
<li>Если указаны срок гарантии и дата подписания акта, дата окончания гарантии вычисляется автоматически.</li>
<li><strong>Администратору:</strong> кнопка <strong>«Добавить контракт»</strong> и кнопки <strong>✏️</strong>/<strong>🗑</strong> в строке. Обязательные поля договора: <strong>Краткое наименование</strong>, <strong>Дата заключения</strong>, <strong>Номер контракта</strong>. Необязательные: <strong>Реквизиты нашего входящего</strong>, <strong>Вид работ</strong> (Сервис / Доработка / Поставка), <strong>Изделия</strong>, <strong>Срок гарантии</strong>, <strong>Дата акта сдачи-приёмки</strong>.</li>
</ul>

<h2>6. Раздел «Статистика»</h2>
<ul>
<li><strong>Статистика по статусам</strong> — сколько заявок в каждом статусе, сколько выполнено и сколько в работе.</li>
<li><strong>Статистика по пользователям</strong> — сколько заявок создал каждый пользователь и процент выполнения.</li>
<li><strong>Контроль сроков</strong> — устройства и даты окончания гарантии.</li>
</ul>
<h2>7. Свои таблицы («+ Создать таблицу»)</h2>
<p>Программа позволяет создавать собственные разделы с таблицами — например, для учёта своих задач.</p>
<ol>
<li>Нажмите кнопку <strong>«+ Создать таблицу»</strong> в боковой панели.</li>
<li>Введите <strong>Название</strong> и выберите <strong>иконку</strong> раздела.</li>
<li>На вкладке <strong>«Настройка колонок таблицы»</strong> добавьте нужные колонки (обязательно хотя бы одну).</li>
<li>На вкладке <strong>«Настройка полей формы»</strong> настройте поля для ввода данных: тип (<strong>Текст</strong> / <strong>Список</strong> / <strong>Много текста</strong>), признак <strong>«Обязательное»</strong> и подсказки.</li>
<li>На вкладке <strong>«Настройка фильтров»</strong> отметьте колонки, по которым нужен поиск.</li>
<li>Нажмите <strong>«Создать таблицу»</strong> — новый раздел появится в меню.</li>
</ol>
<p>Записи добавляют кнопкой <strong>«Добавить запись»</strong>, строки редактируют карандашом <strong>✏️</strong> и удаляют корзиной <strong>🗑</strong>. Кнопка <strong>«Экспорт CSV»</strong> выгружает таблицу в файл.</p>
<p>Удалить таблицу может сам создатель или администратор. Чужие таблицы удалить нельзя — программа сообщит «Вы можете удалять только свои таблицы».</p>

<h2>8. Полезные кнопки</h2>
<ul>
<li><strong>Резервная копия</strong> — создаёт копию всех данных вручную (появится уведомление «Резервная копия создана»). Программа также делает резервные копии автоматически каждый день и хранит их 30 дней.</li>
<li><strong>Тема</strong> — переключение тёмной и светлой темы оформления.</li>
<li><strong>Инструкции</strong> — вкладка «Для пользователя» доступна всем, вкладки «Для администратора» и «Для разработчика» доступны администратору.</li>
</ul>

<h2>9. Сообщения программы: что делать</h2>
<p>Программа сообщает о проблеме всплывающим окном и выделяет проблемные поля красной рамкой.</p>
<ul>
<li><strong>«Заполните все поля»</strong> — пропущено поле при входе или регистрации.</li>
<li><strong>«Пользователь не найден»</strong> — такого логина нет: проверьте логин или зарегистрируйтесь.</li>
<li><strong>«Неверный пароль»</strong> — пароль введён неправильно.</li>
<li><strong>«Логин не менее 3 символов»</strong> — логин слишком короткий.</li>
<li><strong>«Пароль не менее 4 символов»</strong> — пароль слишком короткий.</li>
<li><strong>«Пароли не совпадают»</strong> — повтор пароля отличается от основного пароля.</li>
<li><strong>«Выберите статус»</strong> — не выбран статус при создании заявки.</li>
<li><strong>«Заполните обязательные поля (выделены красным)»</strong> — заполните поля с красной рамкой.</li>
<li><strong>«Поле “…” обязательно»</strong> — пропущено обязательное поле при работе со своей таблицей.</li>
<li><strong>«Серийный номер “…” не найден в базе.»</strong> — для неисправности устройство должно быть внесено в «Вся техника».</li>
<li><strong>«Серийный номер “…” есть в базе (изделие “…”). Выберите изделие.»</strong> — выберите изделие из списка.</li>
<li><strong>«Серийный номер “…” принадлежит изделию “…”, а не “…”»</strong> — выбранное изделие не совпадает с базой.</li>
<li><strong>«…Для устройств не из базы изделие не выбирается»</strong> — серийного номера нет в базе, изделие для него заполнять нельзя.</li>
<li><strong>«Заполните дефектовочную ведомость»</strong> — при переводе в ремонт или замену ведомость не заполнена.</li>
<li><strong>«Серийный номер “…” не найден в базе устройств!»</strong> — новое устройство для замены должно уже быть в базе.</li>
<li><strong>«Статус “…” можно изменить только на “…”»</strong> — статус «Информации» и «Перемещения» менять нельзя.</li>
<li><strong>«Нет данных» / «Нет устройств»</strong> — в разделе пока нет записей.</li>
</ul>
<p>Успешные действия подтверждаются зелёными уведомлениями: «Запись успешно добавлена», «Изменения сохранены», «Заявка отмечена как выполненная», «Контракт добавлен», «Устройство успешно добавлено», «Резервная копия создана».</p>

<h2>Советы</h2>
<ul>
<li>Внимательно проверяйте <strong>серийный номер</strong> — к нему привязаны устройства и статусы заявок.</li>
<li>Если закрыть окно кнопкой «Отмена» или крестиком, введённые данные не сохранятся.</li>
<li>Длинный текст в ячейках таблицы ужимается в одну строку — полный текст виден при наведении указателя.</li>
</ul></div>`,
    admin_guide: `<div class="instructions-content"><h1><svg class="icon" aria-hidden="true"><use href="#i-tool"/></svg> Руководство администратора</h1><h2><svg class="icon" aria-hidden="true"><use href="#i-settings"/></svg> Вся техника</h2><p>Добавление, редактирование, удаление устройств. Импорт/экспорт CSV, печать акта.</p><h2><svg class="icon" aria-hidden="true"><use href="#i-bar-chart"/></svg> Статистика</h2><p>По изделиям, статусам, пользователям. Контроль гарантийных сроков.</p></div>`,
    dev_guide: `<div class="instructions-content"><h1><svg class="icon" aria-hidden="true"><use href="#i-monitor"/></svg> Руководство разработчика</h1><p>Стек: ванильный JS (SPA) + Node.js. Данные в JSON-файлах.</p><h2><svg class="icon" aria-hidden="true"><use href="#i-layout"/></svg> Добавить Копейку на рабочий стол</h2><ol><li>Убедитесь, что сервер запущен (<code>node server.js</code>).</li><li>На рабочем столе нажмите правой кнопкой мыши → <strong>Создать ярлык</strong>.</li><li>В поле «Укажите расположение объекта» вставьте:</li></ol><pre>${escapeHtml('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --app=http://localhost:3000')}</pre><p>Ярлык откроет Копейку в отдельном окне без адресной строки и вкладок браузера — как отдельное приложение.</p></div>`,
  };
  // Превращает HTML-инструкцию в набор стеклянных плиток-аккордеонов:
  // заголовок раздела (h2) виден всегда, содержимое раскрывается по клику.
  function renderInstructionCards(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const content = tmp.querySelector('.instructions-content') || tmp;
    const children = Array.from(content.children);

    const wrap = document.createElement('div');
    wrap.className = 'instruction-cards';

    // Шапка инструкции: h1 + вступительный текст до первого h2
    let headerEl = null;
    const headerKids = [];
    let i = 0;
    for (; i < children.length; i++) {
      const el = children[i];
      if (el.tagName === 'H1') {
        headerKids.push(el);
      } else if (el.tagName === 'H2') {
        break;
      } else {
        headerKids.push(el);
      }
    }
    if (headerKids.length) {
      headerEl = document.createElement('div');
      headerEl.className = 'instruction-hero';
      headerKids.forEach(k => headerEl.appendChild(k));
      wrap.appendChild(headerEl);
    }

    // Плитки по разделам h2
    for (; i < children.length; i++) {
      const el = children[i];
      if (el.tagName !== 'H2') continue;
      const card = document.createElement('section');
      card.className = 'instruction-card';
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'instruction-card__header';
      head.innerHTML = el.innerHTML;
      head.setAttribute('aria-expanded', 'false');
      const body = document.createElement('div');
      body.className = 'instruction-card__body';
      const inner = document.createElement('div');
      inner.className = 'instruction-card__inner';
      const content = document.createElement('div');
      content.className = 'instruction-card__content';
      // всё, что идёт после h2 до следующего h2
      while (i + 1 < children.length && children[i + 1].tagName !== 'H2') {
        i++;
        content.appendChild(children[i]);
      }
      inner.appendChild(content);
      body.appendChild(inner);
      head.addEventListener('click', () => {
        const open = card.classList.toggle('open');
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      card.appendChild(head);
      card.appendChild(body);
      wrap.appendChild(card);
    }
    return wrap;
  }

  function switchInstructionTab(id) {
    if (
      (id === 'admin_guide' || id === 'dev_guide') &&
      currentUserRole !== 'admin'
    )
      return;
    document
      .querySelectorAll('.instruction-tab')
      .forEach(t => t.classList.toggle('active', t.dataset.tab === id));
    const c = document.getElementById('instructionsContent');
    if (c && instructionsContent[id]) {
      c.innerHTML = '';
      c.appendChild(renderInstructionCards(instructionsContent[id]));
    }
  }
  function updateInstructionsTabs() {
    document
      .querySelectorAll('.admin-only')
      .forEach(
        t => (t.style.display = currentUserRole === 'admin' ? '' : 'none')
      );
  }
  function initInstructionTabs() {
    updateInstructionsTabs();
    document.querySelectorAll('.instruction-tab').forEach(t =>
      t.addEventListener('click', () => {
        if (
          (t.dataset.tab === 'admin_guide' || t.dataset.tab === 'dev_guide') &&
          currentUserRole !== 'admin'
        )
          return;
        switchInstructionTab(t.dataset.tab);
      })
    );
  }

  document
    .getElementById('addNavItemBtn')
    .addEventListener('click', openCreateSectionModal);
  document.getElementById('backupBtn')?.addEventListener('click', async () => {
    try {
      const r = await fetch(API.backup, { method: 'POST' });
      if (r.ok) showToast('Резервная копия создана');
      else alert('Ошибка');
    } catch (e) {
      alert('Ошибка');
    }
  });

  function setupInfiniteScroll(containerId, loadMoreFn) {
    // Скроллится только tbody (шапка таблицы вынесена за скролл-область)
    const table = document.getElementById(containerId);
    const scrollEl = table?.querySelector('tbody');
    if (!scrollEl) return;
    scrollEl.addEventListener('scroll', function () {
      if (this.scrollTop + this.clientHeight >= this.scrollHeight - 200) {
        loadMoreFn();
      }
    });
  }

  async function init() {
    await loadData();
    await loadStatistics();
    applyTheme(localStorage.getItem('navipro_theme') || 'dark');
    updateUserUI();
    updateToggleButton();
    renderNavMenu();
    updateProductSelect();
    initInstructionTabs();
    initDevicesFilters();
    initCreateSectionModal();
    initExportButtons();
    initImportButtons();
    initDocUpload();
    initDeviceEditModal();
    initAddRecordModal();
    initAddDeviceModal();
    initDeviceInfoModal();
    setupInfiniteScroll('recordsTable', () => {
      if (!recordsAllLoaded && !recordsLoading)
        loadRecordsPage(recordsPage + 1);
    });
    setupInfiniteScroll('devicesTable', () => {
      if (!devicesAllLoaded && !devicesLoading)
        loadDevicesPage(devicesPage + 1);
    });
    initCustomSelects();
    loadingScreen.classList.add('fade-out');
    setTimeout(() => loadingScreen.classList.add('hidden'), 450);
    if (!restoreSession()) authContainer.classList.remove('hidden');
  }
  init();
})();
