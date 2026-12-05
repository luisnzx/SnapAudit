let latestSnap = null;
let paused = false;
let selectedProcKey = null;
let selectedMapIp = null;
let hoveredMapIp = null;
let activeScopeFilter = 'all';
let activeTab = 'apps';
let mapHitRegions = [];
let startupItemsCache = [];
let startupLoaded = false;
let snapLang = 'en';

const SNAP_I18N = {
  en: {
    tab_apps: 'Apps',
    tab_map: 'Map',
    tab_traffic: 'Traffic',
    tab_startup: 'Startup',
    tab_disk: 'Disk',
    tab_clipboard: 'Clipboard',
    tab_guard: 'Honeypot',
    tab_sensors: 'Sensors',
    tab_blocks: 'Blocks',
    btn_export: 'Export',
    btn_settings: 'Settings',
    btn_pause: 'Pause',
    live_status: 'Live',
    set_lang_label: 'Language',
    set_tray: 'Minimize to system tray on close (24/7 protection)',
    set_startup: 'Start automatically with Windows',
    set_guard: 'Arm anti-ransomware trap (FolderGuard) on startup',
    m_procs: 'Network processes',
    m_ext: 'Outbound Internet',
    m_local: 'Local / LAN / Listening',
    m_telem: 'Possible telemetry',
    m_telem_sub: 'Metrics & tracking domains',
    apps_title: 'All traffic sources',
    apps_note: 'Separated by process, PID, and internal service (including hidden)',
    chk_hidden: 'Hidden only',
    col_origin: 'Source (App / Service)',
    col_state: 'State',
    col_internet: 'Internet',
    col_local: 'Local',
    col_listen: 'Listening',
    scanning: 'Scanning processes and sockets...',
    deep_title: 'Deep Analysis',
    deep_sub: 'Select any process or service on the left',
    deep_empty: 'Click a process to inspect what it does, hidden services, command line, traffic by origin, and stop options.',
    state_hidden: 'Hidden',
    state_sub: 'Subprocess',
    state_visible: 'Visible',
    sec_what: 'What this app does',
    publisher: 'Publisher',
    launched_by: 'Launched by',
    services: 'Services',
    io_act: 'I/O Activity',
    exe_path: 'Exe Path',
    view_cmd: 'View command line',
    sec_hidden: 'Hidden behavior & network surface',
    sec_traffic: 'All traffic by origin',
    sec_stop: 'Stop options',
    fw_allow: 'Allow outbound (Firewall)',
    fw_block: 'Block outbound (Firewall)',
    kill_pid: 'Kill Process',
    kill_app: 'Kill Entire App',
    grp_ext: 'Outbound Internet',
    grp_local: 'Localhost / Internal IPC',
    grp_lan: 'Local Network / Multicast',
    grp_listen: 'Listening Ports',
    health: 'Health',
    sub_hidden: 'hidden / background',
    sub_countries: 'destination countries',
    sub_listen: 'listening',
    proc_hidden_desc: 'Hidden / background process (no visible window)',
    proc_sub_desc: 'Subprocess of visible app',
    proc_vis_desc: 'Active window',
    no_hidden_ind: 'No significant hidden indicators.',
    none: 'None',
    listening_tag: 'listening',
    action_ok: 'Action applied successfully',
    action_err: 'Operation failed or UAC cancelled',
  },
  es: {
    tab_apps: 'Apps',
    tab_map: 'Mapa',
    tab_traffic: 'Tráfico',
    tab_startup: 'Inicio',
    tab_disk: 'Disco',
    tab_clipboard: 'Portapapeles',
    tab_guard: 'Trampa',
    tab_sensors: 'Sensores',
    tab_blocks: 'Bloqueos',
    btn_export: 'Exportar',
    btn_settings: 'Ajustes',
    btn_pause: 'Pausar',
    live_status: 'En vivo',
    set_lang_label: 'Idioma',
    set_tray: 'Minimizar a la bandeja del sistema al cerrar (protección 24/7)',
    set_startup: 'Arrancar automáticamente con Windows',
    set_guard: 'Armar trampa anti-ransomware (FolderGuard) al abrir SnapAudit',
    m_procs: 'Procesos con red',
    m_ext: 'Saliente a Internet',
    m_local: 'Local / LAN / Escucha',
    m_telem: 'Posible telemetría',
    m_telem_sub: 'Dominios de métricas/tracking',
    apps_title: 'Todos los orígenes de tráfico',
    apps_note: 'Separados por proceso, PID y servicio interno (incluidos ocultos)',
    chk_hidden: 'Solo ocultos',
    col_origin: 'Origen (App / Servicio)',
    col_state: 'Estado',
    col_internet: 'Internet',
    col_local: 'Local',
    col_listen: 'Escucha',
    scanning: 'Escaneando procesos y sockets...',
    deep_title: 'Análisis en extensión',
    deep_sub: 'Selecciona cualquier proceso o servicio de la izquierda',
    deep_empty: 'Haz clic en un proceso para ver qué hace, qué servicios ocultos aloja, línea de comandos y opciones para pararlo.',
    state_hidden: 'Oculta',
    state_sub: 'Subproceso',
    state_visible: 'Visible',
    sec_what: 'Qué hace esta aplicación',
    publisher: 'Fabricante',
    launched_by: 'Lanzado por',
    services: 'Servicios',
    io_act: 'Actividad I/O',
    exe_path: 'Ruta .exe',
    view_cmd: 'Ver línea de comandos',
    sec_hidden: 'Comportamiento oculto y superficie de red',
    sec_traffic: 'Todo su tráfico separado por origen',
    sec_stop: 'Opciones para pararlo',
    fw_allow: 'Permitir salida (Firewall)',
    fw_block: 'Bloquear salida (Firewall)',
    kill_pid: 'Terminar proceso',
    kill_app: 'Cerrar toda la app',
    grp_ext: 'Salida a Internet',
    grp_local: 'Localhost / IPC interno',
    grp_lan: 'Red local / Multicast',
    grp_listen: 'Puertos abiertos a la escucha',
    health: 'Salud',
    sub_hidden: 'ocultos / 2º plano',
    sub_countries: 'países destino',
    sub_listen: 'escucha',
    proc_hidden_desc: 'Proceso oculto / en segundo plano (sin ventana visible)',
    proc_sub_desc: 'Subproceso de app visible',
    proc_vis_desc: 'Ventana activa',
    no_hidden_ind: 'Sin indicadores ocultos relevantes.',
    none: 'Ninguno',
    listening_tag: 'escuchando',
    action_ok: 'Acción aplicada correctamente',
    action_err: 'Operación fallida o UAC cancelado',
  },
  ru: {
    tab_apps: 'Приложения',
    tab_map: 'Карта',
    tab_traffic: 'Трафик',
    tab_startup: 'Автозапуск',
    tab_disk: 'Диск',
    tab_clipboard: 'Буфер',
    tab_guard: 'Ловушка',
    tab_sensors: 'Сенсоры',
    tab_blocks: 'Блокировки',
    btn_export: 'Экспорт',
    btn_settings: 'Настройки',
    btn_pause: 'Пауза',
    live_status: 'В реальном времени',
    set_lang_label: 'Язык',
    set_tray: 'Сворачивать в трей при закрытии (защита 24/7)',
    set_startup: 'Запускать автоматически с Windows',
    set_guard: 'Включать анти-шифровальщик (FolderGuard) при запуске',
    m_procs: 'Сетевые процессы',
    m_ext: 'Исходящий интернет',
    m_local: 'Локально / LAN / Порты',
    m_telem: 'Возможная телеметрия',
    m_telem_sub: 'Домены метрик и трекинга',
    apps_title: 'Все источники трафика',
    apps_note: 'По процессу, PID и внутренней службе (включая скрытые)',
    chk_hidden: 'Только скрытые',
    col_origin: 'Источник (Приложение)',
    col_state: 'Статус',
    col_internet: 'Интернет',
    col_local: 'Локально',
    col_listen: 'Слушает',
    scanning: 'Сканирование процессов и сокетов...',
    deep_title: 'Глубокий анализ',
    deep_sub: 'Выберите процесс или службу слева',
    deep_empty: 'Нажмите на процесс для просмотра деталей, скрытых служб, трафика и блокировки.',
    state_hidden: 'Скрыт',
    state_sub: 'Подпроцесс',
    state_visible: 'Видим',
    sec_what: 'Что делает приложение',
    publisher: 'Издатель',
    launched_by: 'Запущен из',
    services: 'Службы',
    io_act: 'Активность I/O',
    exe_path: 'Путь .exe',
    view_cmd: 'Командная строка',
    sec_hidden: 'Скрытое поведение и сеть',
    sec_traffic: 'Весь трафик по источникам',
    sec_stop: 'Управление процессом',
    fw_allow: 'Разрешить сеть (Firewall)',
    fw_block: 'Заблокировать сеть (Firewall)',
    kill_pid: 'Завершить PID',
    kill_app: 'Закрыть всё приложение',
    grp_ext: 'Исходящий интернет',
    grp_local: 'Localhost / IPC',
    grp_lan: 'Локальная сеть / Multicast',
    grp_listen: 'Открытые порты',
    health: 'Защита',
    sub_hidden: 'скрытых / фон',
    sub_countries: 'стран назначения',
    sub_listen: 'слушает',
    proc_hidden_desc: 'Скрытый / фоновый процесс (без окна)',
    proc_sub_desc: 'Подпроцесс видимого приложения',
    proc_vis_desc: 'Активное окно',
    no_hidden_ind: 'Скрытых угроз не обнаружено.',
    none: 'Нет',
    listening_tag: 'слушает',
    action_ok: 'Действие выполнено',
    action_err: 'Ошибка или отмена UAC',
  },
  zh: {
    tab_apps: '应用',
    tab_map: '地图',
    tab_traffic: '流量',
    tab_startup: '启动项',
    tab_disk: '磁盘',
    tab_clipboard: '剪贴板',
    tab_guard: '诱饵陷阱',
    tab_sensors: '传感器',
    tab_blocks: '拦截',
    btn_export: '导出',
    btn_settings: '设置',
    btn_pause: '暂停',
    live_status: '实时',
    set_lang_label: '语言',
    set_tray: '关闭时最小化到系统托盘 (24/7 保护)',
    set_startup: '随 Windows 自动启动',
    set_guard: '启动时自动启用防勒索陷阱 (FolderGuard)',
    m_procs: '联网进程',
    m_ext: '外部互联网连接',
    m_local: '本地 / 局域网 / 监听',
    m_telem: '疑似遥测',
    m_telem_sub: '统计与追踪域名',
    apps_title: '所有流量来源',
    apps_note: '按进程、PID 和内部服务区分（含后台隐藏进程）',
    chk_hidden: '仅隐藏进程',
    col_origin: '来源 (应用 / 服务)',
    col_state: '状态',
    col_internet: '互联网',
    col_local: '本地',
    col_listen: '监听',
    scanning: '正在扫描进程和端口...',
    deep_title: '深度分析',
    deep_sub: '在左侧选择任意进程或服务',
    deep_empty: '点击进程可查看功能、隐藏服务、命令行、流量分布及拦截选项。',
    state_hidden: '隐藏',
    state_sub: '子进程',
    state_visible: '可见',
    sec_what: '应用功能',
    publisher: '发布者',
    launched_by: '父进程',
    services: '服务',
    io_act: 'I/O 活动',
    exe_path: '可执行路径',
    view_cmd: '查看命令行',
    sec_hidden: '隐藏行为与网络暴露面',
    sec_traffic: '按来源分类的流量',
    sec_stop: '停止与拦截选项',
    fw_allow: '允许联网 (防火墙)',
    fw_block: '阻止联网 (防火墙)',
    kill_pid: '结束进程',
    kill_app: '关闭整个应用',
    grp_ext: '外部互联网',
    grp_local: '本地回环 / IPC',
    grp_lan: '局域网 / 组播',
    grp_listen: '监听端口',
    health: '健康度',
    sub_hidden: '个隐藏 / 后台',
    sub_countries: '个目标国家',
    sub_listen: '个监听',
    proc_hidden_desc: '隐藏 / 后台进程（无可见窗口）',
    proc_sub_desc: '可见应用的子进程',
    proc_vis_desc: '活动窗口',
    no_hidden_ind: '未发现明显隐藏行为。',
    none: '无',
    listening_tag: '监听中',
    action_ok: '操作已成功应用',
    action_err: '操作失败或已取消 UAC',
  },
};

function tSnap(key) {
  return (SNAP_I18N[snapLang] && SNAP_I18N[snapLang][key]) || SNAP_I18N.en[key] || key;
}

function applySnapLanguage(lang) {
  snapLang = SNAP_I18N[lang] ? lang : 'en';
  document.documentElement.lang = snapLang;
  const dict = SNAP_I18N[snapLang];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (k && dict[k]) el.textContent = dict[k];
  });
}

function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(1)} GB`;
}

function formatTimeAgo(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  setTimeout(() => {
    el.hidden = true;
  }, 3400);
}

function formatBytesPerSec(bps) {
  if (!bps || bps <= 0) return '0 B/s';
  if (bps < 1024) return `${bps} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function scopeBadge(scope) {
  if (scope === 'external') return '<span class="tag scope-external">Internet</span>';
  if (scope === 'loopback') return '<span class="tag scope-loopback">Localhost</span>';
  if (scope === 'lan') return '<span class="tag scope-lan">Red local</span>';
  return '<span class="tag scope-listening">Escucha</span>';
}

function setupTabs() {
  const buttons = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-panel');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      activeTab = target;
      buttons.forEach((b) => b.classList.toggle('active', b === btn));
      panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
      if (target === 'map' && latestSnap) {
        renderMapSection(latestSnap);
      } else if (target === 'startup' && !startupLoaded) {
        loadStartupItems();
      } else if (target === 'disk') {
        loadDiskPulse();
      } else if (target === 'sensors') {
        loadSensors();
      } else if (target === 'guard') {
        window.snapauditAPI.getGuardState().then(renderGuard);
      } else if (target === 'clipboard') {
        window.snapauditAPI.getClipboardState().then(renderClipboard);
      }
    });
  });
}

function renderApps(snap) {
  const query = document.getElementById('app-search').value.trim().toLowerCase();
  const onlyHidden = document.getElementById('chk-apps-hidden').checked;

  const list = snap.processes.filter((p) => {
    if (onlyHidden && !p.isHidden) return false;
    if (query) {
      const hay = `${p.displayLabel} ${p.company} ${p.description} ${p.domains.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const tbody = document.getElementById('apps-tbody');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">Sin procesos coincidentes.</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map((p) => {
      const isSelected = selectedProcKey === p.key;
      const localSum = p.counts.loopback + p.counts.lan;
      const stateBadge =
        p.visibility === 'hidden'
          ? `<span class="tag hidden-proc">${tSnap('state_hidden')}</span>`
          : p.visibility === 'subprocess'
          ? `<span class="tag cloud">${tSnap('state_sub')}</span>`
          : `<span class="tag visible-proc">${tSnap('state_visible')}</span>`;
      const svcSub =
        p.services.length > 0
          ? `<div class="muted">${escapeHtml(p.services.map((s) => s.name).join(', '))}</div>`
          : p.company
          ? `<div class="muted">${escapeHtml(p.company)}</div>`
          : '';

      return `
      <tr class="clickable ${isSelected ? 'selected' : ''}" data-proc-key="${escapeHtml(p.key)}">
        <td>
          <strong>${escapeHtml(p.processName)}</strong> <span class="muted">#${p.pid}</span>
          ${svcSub}
        </td>
        <td>${stateBadge}</td>
        <td class="num">${p.counts.external}</td>
        <td class="num">${localSum}</td>
        <td class="num">${p.counts.listening}</td>
        <td class="num">${formatBytesPerSec(p.ioBytesPerSec)}</td>
      </tr>`;
    })
    .join('');

  if (!selectedProcKey || !snap.processes.some((p) => p.key === selectedProcKey)) {
    selectedProcKey = list[0].key;
  }
  renderDeepAnalysis(snap);
}

function renderDeepAnalysis(snap) {
  const titleEl = document.getElementById('deep-title');
  const subEl = document.getElementById('deep-subtitle');
  const bodyEl = document.getElementById('deep-body');

  const proc = snap.processes.find((p) => p.key === selectedProcKey);
  if (!proc) {
    titleEl.textContent = 'Análisis en extensión';
    subEl.textContent = 'Selecciona cualquier proceso de la izquierda';
    bodyEl.innerHTML = '<span class="muted">Sin selección.</span>';
    return;
  }

  const blockedProcs = new Set(snap.blocks.processes || []);
  const blockedDomains = new Set(snap.blocks.domains || []);
  const isProcBlocked = blockedProcs.has(proc.processName);

  titleEl.textContent = `${proc.processName} (PID ${proc.pid})`;
  subEl.textContent =
    proc.visibility === 'hidden'
      ? tSnap('proc_hidden_desc')
      : proc.visibility === 'subprocess'
      ? `${tSnap('proc_sub_desc')} (${proc.windowTitle || proc.processName})`
      : `${tSnap('proc_vis_desc')}: ${proc.windowTitle || tSnap('state_visible')}`;

  const indicatorsHtml =
    proc.analysis.hiddenIndicators.length > 0
      ? `<ul class="indicator-list">${proc.analysis.hiddenIndicators
          .map((i) => `<li>${escapeHtml(i)}</li>`)
          .join('')}</ul>`
      : `<span class="muted">${tSnap('no_hidden_ind')}</span>`;

  const svcsText =
    proc.services.length > 0
      ? proc.services.map((s) => `${s.name} (${s.displayName})`).join(', ')
      : tSnap('none');

  const byScope = {
    external: proc.connections.filter((c) => c.scope === 'external'),
    loopback: proc.connections.filter((c) => c.scope === 'loopback'),
    lan: proc.connections.filter((c) => c.scope === 'lan'),
    listening: proc.connections.filter((c) => c.scope === 'listening'),
  };

  const renderGroup = (title, items, scope) => {
    if (items.length === 0) return '';
    const summaryObj = proc.analysis.trafficBreakdown.find((t) => t.scope === scope);
    const rows = items
      .slice(0, 12)
      .map((c) => {
        let label = '';
        if (scope === 'external') {
          const dest = c.hostname || c.remoteIp;
          label = `${dest}:${c.remotePort} · ${c.org || ''} (${c.country || '—'})`;
        } else if (scope === 'listening') {
          label = `${c.proto} ${c.localIp}:${c.localPort} (${tSnap('listening_tag')})`;
        } else {
          label = `${c.proto} ${c.localIp}:${c.localPort} → ${c.remoteIp}:${c.remotePort}`;
        }

        const canBlockDom = scope === 'external' && c.hostname;
        const domBlocked = c.hostname && blockedDomains.has(c.hostname);
        const btn = canBlockDom
          ? `<button class="btn-chip ${domBlocked ? '' : 'danger'}" data-action="${
              domBlocked ? 'unblock-domain' : 'block-domain'
            }" data-domain="${escapeHtml(c.hostname)}">${domBlocked ? 'Permitir' : 'Bloquear'}</button>`
          : `<span class="muted">${escapeHtml(c.state)}</span>`;

        return `
        <div class="socket-mini">
          <div class="socket-mini-left" title="${escapeHtml(c.purpose)}">
            <div>${escapeHtml(label)}</div>
            <div class="muted">${escapeHtml(c.purpose)}</div>
          </div>
          ${btn}
        </div>`;
      })
      .join('');

    return `
    <div class="traffic-group">
      <div class="traffic-group-head">
        <span>${escapeHtml(title)} (${items.length})</span>
        ${scopeBadge(scope)}
      </div>
      ${summaryObj ? `<div class="muted">${escapeHtml(summaryObj.summary)}</div>` : ''}
      ${rows}
    </div>`;
  };

  bodyEl.innerHTML = `
    <div class="deep-section">
      <span class="deep-heading">${tSnap('sec_what')}</span>
      <div>${escapeHtml(proc.analysis.roleSummary)}</div>
      <div class="deep-kv"><span>${tSnap('publisher')}</span><span>${escapeHtml(proc.company || '—')}</span></div>
      <div class="deep-kv"><span>${tSnap('launched_by')}</span><span>${escapeHtml(proc.parentName || 'System')}</span></div>
      <div class="deep-kv"><span>${tSnap('services')}</span><span>${escapeHtml(svcsText)}</span></div>
      <div class="deep-kv"><span>${tSnap('io_act')}</span><span>${formatBytesPerSec(proc.ioBytesPerSec)}</span></div>
      ${proc.path ? `<div class="deep-kv"><span>${tSnap('exe_path')}</span><span>${escapeHtml(proc.path)}</span></div>` : ''}
      ${
        proc.cmd
          ? `<details class="cmd-details"><summary>${tSnap('view_cmd')}</summary><div class="code-line">${escapeHtml(
              proc.cmd
            )}</div></details>`
          : ''
      }
    </div>

    <div class="deep-section">
      <span class="deep-heading">${tSnap('sec_hidden')}</span>
      ${indicatorsHtml}
    </div>

    <div class="deep-section">
      <span class="deep-heading">${tSnap('sec_traffic')}</span>
      ${renderGroup(tSnap('grp_ext'), byScope.external, 'external')}
      ${renderGroup(tSnap('grp_local'), byScope.loopback, 'loopback')}
      ${renderGroup(tSnap('grp_lan'), byScope.lan, 'lan')}
      ${renderGroup(tSnap('grp_listen'), byScope.listening, 'listening')}
    </div>

    <div class="deep-section">
      <span class="deep-heading">${tSnap('sec_stop')}</span>
      <div class="deep-actions">
        <button class="btn-chip ${isProcBlocked ? '' : 'danger'}" data-action="${
          isProcBlocked ? 'unblock-proc' : 'block-proc'
        }" data-name="${escapeHtml(proc.processName)}">
          ${isProcBlocked ? tSnap('fw_allow') : tSnap('fw_block')}
        </button>
        <button class="btn-chip danger" data-action="kill-proc" data-pid="${proc.pid}" data-name="${escapeHtml(proc.processName)}">
          ${tSnap('kill_pid')} (PID ${proc.pid})
        </button>
        <button class="btn-chip danger" data-action="kill-app" data-name="${escapeHtml(proc.processName)}">
          ${tSnap('kill_app')} (${escapeHtml(proc.processName)})
        </button>
      </div>
    </div>
  `;
}

function renderMapInspector(snap) {
  const titleEl = document.getElementById('insp-title');
  const subEl = document.getElementById('insp-subtitle');
  const bodyEl = document.getElementById('insp-body');
  const nodes = snap.mapNodes || [];
  const node = nodes.find((n) => n.ip === selectedMapIp) || nodes[0];

  if (!node) {
    titleEl.textContent = 'Detalle del destino';
    subEl.textContent = 'Sin conexiones externas activas';
    bodyEl.innerHTML = '<span class="muted">Esperando conexiones geolocalizadas...</span>';
    return;
  }

  selectedMapIp = node.ip;
  titleEl.textContent = node.org;
  subEl.textContent = node.hostname ? `${node.hostname} (${node.ip})` : node.ip;

  const blockedDomains = new Set(snap.blocks.domains || []);
  const blockedProcs = new Set(snap.blocks.processes || []);
  const loc = [node.city, node.country].filter(Boolean).join(', ') || 'Desconocida';

  const domainAction = node.hostname
    ? `<div class="insp-action-row">
         <span class="muted">Dominio: ${escapeHtml(node.hostname)}</span>
         <button class="btn-chip ${blockedDomains.has(node.hostname) ? '' : 'danger'}" data-action="${
           blockedDomains.has(node.hostname) ? 'unblock-domain' : 'block-domain'
         }" data-domain="${escapeHtml(node.hostname)}">${
           blockedDomains.has(node.hostname) ? 'Permitir dominio' : 'Bloquear dominio'
         }</button>
       </div>`
    : '<span class="muted">Sin nombre de dominio (solo IP)</span>';

  const procActions = node.processes
    .map((proc) => {
      const isBlocked = blockedProcs.has(proc);
      return `<div class="insp-action-row">
        <span>${escapeHtml(proc)}</span>
        <button class="btn-chip ${isBlocked ? '' : 'danger'}" data-action="${
          isBlocked ? 'unblock-proc' : 'block-proc'
        }" data-name="${escapeHtml(proc)}">${isBlocked ? 'Desbloquear app' : 'Parar app (Firewall)'}</button>
      </div>`;
    })
    .join('');

  bodyEl.innerHTML = `
    <div class="insp-field">
      <span class="insp-label">Empresa / Proveedor</span>
      <span class="insp-val"><strong>${escapeHtml(node.org)}</strong></span>
    </div>
    <div class="insp-field">
      <span class="insp-label">Ubicación</span>
      <span class="insp-val">${escapeHtml(loc)}</span>
    </div>
    <div class="insp-field">
      <span class="insp-label">Qué trafica</span>
      <span class="insp-val">${escapeHtml(node.purpose)}</span>
    </div>
    <div class="insp-field">
      <span class="insp-label">Puertos activos</span>
      <span class="insp-val">${escapeHtml(node.ports.join(', '))}</span>
    </div>
    <div class="insp-actions">
      <span class="insp-label">Opciones para pararlo</span>
      ${domainAction}
      ${procActions}
    </div>
  `;
}

function renderMapSection(snap) {
  const nodes = snap.mapNodes || [];
  if (!selectedMapIp && nodes.length > 0) {
    selectedMapIp = nodes[0].ip;
  }

  const canvas = document.getElementById('world-map');
  if (document.getElementById('tab-map').classList.contains('active')) {
    mapHitRegions = window.SnapAuditMap.renderWorldMap(canvas, {
      origin: snap.origin,
      nodes,
      selectedIp: selectedMapIp,
      hoveredIp: hoveredMapIp,
    });
  }

  renderMapInspector(snap);

  const tbody = document.getElementById('map-nodes-tbody');
  if (nodes.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">Geolocalizando destinos...</td></tr>';
    return;
  }

  const blockedDomains = new Set(snap.blocks.domains || []);
  const blockedProcs = new Set(snap.blocks.processes || []);

  tbody.innerHTML = nodes
    .slice(0, 60)
    .map((n) => {
      const dest = n.hostname || n.ip;
      const loc = [n.city, n.country].filter(Boolean).join(', ') || '—';
      const firstProc = n.processes[0];
      const isSelected = selectedMapIp === n.ip;

      const stopBtn = n.hostname
        ? `<button class="btn-chip ${blockedDomains.has(n.hostname) ? '' : 'danger'}" data-action="${
            blockedDomains.has(n.hostname) ? 'unblock-domain' : 'block-domain'
          }" data-domain="${escapeHtml(n.hostname)}">${
            blockedDomains.has(n.hostname) ? 'Permitir' : 'Bloquear'
          }</button>`
        : firstProc
        ? `<button class="btn-chip ${blockedProcs.has(firstProc) ? '' : 'danger'}" data-action="${
            blockedProcs.has(firstProc) ? 'unblock-proc' : 'block-proc'
          }" data-name="${escapeHtml(firstProc)}">${
            blockedProcs.has(firstProc) ? 'Permitir app' : 'Parar app'
          }</button>`
        : '—';

      return `
      <tr class="clickable ${isSelected ? 'selected' : ''}" data-map-ip="${escapeHtml(n.ip)}">
        <td><strong>${escapeHtml(n.org)}</strong></td>
        <td title="${escapeHtml(n.ip)}">${escapeHtml(dest)}</td>
        <td>${escapeHtml(loc)}</td>
        <td>${escapeHtml(n.purpose)}</td>
        <td>${escapeHtml(n.processes.join(', '))}</td>
        <td class="num">${stopBtn}</td>
      </tr>`;
    })
    .join('');
}

function renderConnections(snap) {
  const query = document.getElementById('conn-search').value.trim().toLowerCase();
  const onlyHidden = document.getElementById('chk-conn-hidden').checked;
  const onlyTel = document.getElementById('chk-only-telemetry').checked;
  const blockedDomains = new Set(snap.blocks.domains || []);
  const blockedProcs = new Set(snap.blocks.processes || []);

  const filtered = snap.connections.filter((c) => {
    if (activeScopeFilter !== 'all' && c.scope !== activeScopeFilter) return false;
    if (onlyHidden && !c.isHidden) return false;
    if (onlyTel && c.category !== 'telemetry') return false;
    if (query) {
      const hay = `${c.processName} ${c.services.join(' ')} ${c.localIp}:${c.localPort} ${c.remoteIp}:${c.remotePort} ${c.hostname || ''} ${c.org || ''} ${c.purpose}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const tbody = document.getElementById('conns-tbody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">Sin conexiones con estos filtros.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .slice(0, 250)
    .map((c) => {
      const svc = c.services.length > 0 ? ` [${c.services.join(', ')}]` : '';
      const hiddenMark = c.isHidden ? '<span class="tag hidden-proc">Oculta</span>' : '';
      const flow =
        c.scope === 'listening'
          ? `${c.proto} ${c.localIp}:${c.localPort}`
          : `${c.localIp}:${c.localPort} → ${c.hostname || c.remoteIp}:${c.remotePort}`;
      const infoSub = c.org ? `${c.org}${c.country && c.country !== 'Local' ? ` · ${c.country}` : ''}` : '';

      const canBlockDom = c.scope === 'external' && Boolean(c.hostname);
      const domBlocked = c.hostname && blockedDomains.has(c.hostname);
      const procBlocked = blockedProcs.has(c.processName);

      const actionBtn = canBlockDom
        ? `<button class="btn-chip ${domBlocked ? '' : 'danger'}" data-action="${
            domBlocked ? 'unblock-domain' : 'block-domain'
          }" data-domain="${escapeHtml(c.hostname)}">${domBlocked ? 'Permitir dom.' : 'Bloq. dom.'}</button>`
        : `<button class="btn-chip ${procBlocked ? '' : 'danger'}" data-action="${
            procBlocked ? 'unblock-proc' : 'block-proc'
          }" data-name="${escapeHtml(c.processName)}">${procBlocked ? 'Permitir app' : 'Bloq. app'}</button>`;

      return `
      <tr>
        <td>
          <strong>${escapeHtml(c.processName)}${escapeHtml(svc)}</strong>
          <div class="muted">PID ${c.pid} ${hiddenMark}</div>
        </td>
        <td>${scopeBadge(c.scope)}</td>
        <td title="${escapeHtml(c.remoteIp)}">${escapeHtml(flow)}</td>
        <td>
          <div>${escapeHtml(c.purpose)}</div>
          ${infoSub ? `<div class="muted">${escapeHtml(infoSub)}</div>` : ''}
        </td>
        <td><span class="tag">${escapeHtml(c.state)}</span></td>
        <td class="num">${actionBtn}</td>
      </tr>`;
    })
    .join('');
}

function renderBlocks(snap) {
  const domEl = document.getElementById('blocked-domains-list');
  const procEl = document.getElementById('blocked-procs-list');

  const domains = snap.blocks.domains || [];
  domEl.innerHTML =
    domains.length > 0
      ? domains
          .map(
            (d) => `
      <div class="block-row">
        <span>${escapeHtml(d)}</span>
        <button class="btn-chip" data-action="unblock-domain" data-domain="${escapeHtml(d)}">Desbloquear</button>
      </div>`
          )
          .join('')
      : '<span class="muted">No hay dominios bloqueados.</span>';

  const procs = snap.blocks.processes || [];
  procEl.innerHTML =
    procs.length > 0
      ? procs
          .map(
            (p) => `
      <div class="block-row">
        <span>${escapeHtml(p)}</span>
        <button class="btn-chip" data-action="unblock-proc" data-name="${escapeHtml(p)}">Desbloquear</button>
      </div>`
          )
          .join('')
      : '<span class="muted">No hay aplicaciones bloqueadas.</span>';
}

function renderStartup(items) {
  startupItemsCache = items || [];
  const q = document.getElementById('startup-search').value.trim().toLowerCase();
  const filtered = startupItemsCache.filter(
    (it) =>
      !q ||
      `${it.name} ${it.location} ${it.explanation} ${it.command}`.toLowerCase().includes(q)
  );
  const tbody = document.getElementById('startup-tbody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">No se encontraron elementos de inicio.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((it) => {
      const canToggle = it.source === 'ScheduledTask' || (it.source === 'Registry' && it.enabled);
      const btn = canToggle
        ? `<button class="btn-chip ${it.enabled ? 'danger' : ''}" data-startup-id="${escapeHtml(it.id)}">${
            it.enabled ? 'Desactivar' : 'Activar'
          }</button>`
        : `<span class="tag">${it.enabled ? 'Activo' : 'Inactivo'}</span>`;

      return `
      <tr>
        <td><strong>${escapeHtml(it.name)}</strong></td>
        <td><span class="tag">${escapeHtml(it.source)}</span><div class="muted">${escapeHtml(it.location)}</div></td>
        <td>${escapeHtml(it.explanation)}</td>
        <td><div class="code-line">${escapeHtml(it.command || '—')}</div></td>
        <td class="num">${btn}</td>
      </tr>`;
    })
    .join('');
}

async function loadStartupItems() {
  startupLoaded = true;
  document.getElementById('startup-tbody').innerHTML =
    '<tr><td colspan="5" class="empty">Auditando Registro, Tareas y Servicios...</td></tr>';
  const items = await window.snapauditAPI.scanStartup();
  renderStartup(items);
}

function renderDiskPulse(data) {
  if (!data) return;
  const drivesEl = document.getElementById('drives-grid');
  const volumes = data.drives?.volumes || [];
  const disks = data.drives?.disks || [];

  drivesEl.innerHTML =
    volumes
      .map((v) => {
        const used = Math.max(0, v.sizeBytes - v.freeBytes);
        const pct = v.sizeBytes > 0 ? Math.round((used / v.sizeBytes) * 100) : 0;
        const disk = disks[0];
        const meta = disk
          ? `${disk.mediaType || 'Disco'}${disk.tempC ? ` · ${disk.tempC} °C` : ''}${
              disk.wear !== null ? ` · Desgaste ${disk.wear}%` : ''
            }`
          : v.health;
        return `
        <div class="drive-card">
          <div class="drive-head">
            <span>Unidad ${escapeHtml(v.letter)}: ${escapeHtml(v.label || '')}</span>
            <span>${pct}%</span>
          </div>
          <div class="meter"><div class="meter-fill" style="width:${pct}%"></div></div>
          <div class="muted">${formatBytes(v.freeBytes)} libres de ${formatBytes(v.sizeBytes)} · ${escapeHtml(meta)}</div>
        </div>`;
      })
      .join('') || '<span class="muted">Sin unidades detectadas.</span>';

  const tbody = document.getElementById('disk-tbody');
  const procs = data.processes || [];
  if (procs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">Sin actividad de disco notable en este ciclo.</td></tr>';
    return;
  }

  tbody.innerHTML = procs
    .map(
      (p) => `
    <tr>
      <td><strong>${escapeHtml(p.name)}</strong> <span class="muted">#${p.pid}</span></td>
      <td class="num">${formatBytesPerSec(p.readPerSec)}</td>
      <td class="num">${formatBytesPerSec(p.writePerSec)}</td>
      <td class="num">${formatBytes(p.sessionReadBytes)}</td>
      <td class="num">${formatBytes(p.sessionWriteBytes)}</td>
      <td class="num">
        <button class="btn-chip danger" data-action="kill-proc" data-pid="${p.pid}" data-name="${escapeHtml(p.name)}">Terminar</button>
      </td>
    </tr>`
    )
    .join('');
}

async function loadDiskPulse() {
  const data = await window.snapauditAPI.getDiskPulse();
  renderDiskPulse(data);
}

function renderClipboard(state) {
  if (!state) return;
  document.getElementById('chk-clip-autowipe').checked = Boolean(state.autoWipeEnabled);

  const badge = document.getElementById('clip-badge');
  const banner = document.getElementById('clip-wipe-banner');
  if (state.remainingSeconds !== null && state.remainingSeconds > 0) {
    badge.hidden = false;
    badge.textContent = `${state.remainingSeconds}s`;
    banner.hidden = false;
    banner.textContent = `Secreto detectado en el portapapeles: se borrará automáticamente en ${state.remainingSeconds} segundos.`;
  } else {
    badge.hidden = true;
    banner.hidden = true;
  }

  const tbody = document.getElementById('clip-tbody');
  const list = state.history || [];
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty">Copia cualquier texto para analizarlo en tiempo real.</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map((h) => {
      const tag = h.isSensitive
        ? `<span class="tag telemetry">${escapeHtml(h.category)}</span>`
        : `<span class="tag">${escapeHtml(h.category)}</span>`;
      const actions = h.isSensitive
        ? '<span class="muted">Enmascarado (no guardado)</span>'
        : `<button class="btn-chip" data-clip-action="raw" data-clip-id="${escapeHtml(h.id)}">Copiar</button>
           <button class="btn-chip" data-clip-action="plain" data-clip-id="${escapeHtml(h.id)}">Sin formato</button>
           ${
             h.category === 'Tabla'
               ? `<button class="btn-chip" data-clip-action="json" data-clip-id="${escapeHtml(h.id)}">A JSON</button>`
               : ''
           }`;
      return `
      <tr>
        <td>${tag}<div class="muted">${formatTimeAgo(h.timestamp)}</div></td>
        <td><div class="code-line">${escapeHtml(h.preview)}</div></td>
        <td>${h.length} car.</td>
        <td class="num">${actions}</td>
      </tr>`;
    })
    .join('');
}

function renderGuard(state) {
  if (!state) return;
  const statusEl = document.getElementById('guard-status-text');
  const toggleBtn = document.getElementById('btn-guard-toggle');
  statusEl.textContent = state.armed
    ? `Armado — vigilando ${state.watchedFolders.length} carpetas con archivos cebo ocultos`
    : 'Desarmado — sin archivos cebo activos';
  statusEl.className = `guard-status ${state.armed ? 'armed' : 'disarmed'}`;
  toggleBtn.textContent = state.armed ? 'Desarmar trampa' : 'Armar trampa';

  const foldersEl = document.getElementById('guard-folders-list');
  const watchedKeys = new Set((state.watchedFolders || []).map((f) => f.key));
  foldersEl.innerHTML = (state.availableFolders || [])
    .map((f) => {
      const checked = state.armed ? watchedKeys.has(f.key) : true;
      return `<label class="check"><input type="checkbox" class="guard-folder-chk" value="${escapeHtml(f.key)}" ${
        checked ? 'checked' : ''
      } ${state.armed ? 'disabled' : ''} /><span>${escapeHtml(f.label)}</span></label>`;
    })
    .join('');

  const badge = document.getElementById('guard-badge');
  const alerts = state.alerts || [];
  if (alerts.length > 0) {
    badge.hidden = false;
    badge.textContent = String(alerts.length);
  } else {
    badge.hidden = true;
  }

  const alertsEl = document.getElementById('guard-alerts-list');
  alertsEl.innerHTML =
    alerts.length > 0
      ? alerts
          .map((a) => {
            const suspects =
              a.suspects && a.suspects.length > 0
                ? a.suspects
                    .map(
                      (s) =>
                        `<div class="insp-action-row"><span>${escapeHtml(s.name)} (#${s.pid}) · ${formatBytesPerSec(
                          s.writePerSec
                        )}</span><button class="btn-chip danger" data-action="kill-proc" data-pid="${
                          s.pid
                        }" data-name="${escapeHtml(s.name)}">Terminar</button></div>`
                    )
                    .join('')
                : '<span class="muted">Sin escritores activos capturados en ese instante.</span>';
            return `
            <div class="alert-card">
              <div><strong>${a.simulated ? '[Simulacro] ' : '¡ALERTA! '}Cebo modificado en ${escapeHtml(
              a.folder
            )}</strong></div>
              <div class="muted">${formatTimeAgo(a.timestamp)} · Evento: ${escapeHtml(a.eventType)}</div>
              <div class="deep-heading">Procesos escribiendo en disco:</div>
              ${suspects}
            </div>`;
          })
          .join('')
      : '<span class="muted">Sin alertas registradas.</span>';
}

function renderSensors(data) {
  if (!data) return;
  const tbody = document.getElementById('sensors-tbody');
  const events = data.accessEvents || [];
  tbody.innerHTML =
    events.length > 0
      ? events
          .map((e) => {
            const sensorName =
              e.sensor === 'microphone'
                ? 'Micrófono'
                : e.sensor === 'webcam'
                ? 'Cámara'
                : 'Ubicación';
            const badge = e.isActiveNow
              ? '<span class="tag hidden-proc">EN USO AHORA</span>'
              : '<span class="tag">Histórico</span>';
            return `
            <tr>
              <td><strong>${sensorName}</strong></td>
              <td title="${escapeHtml(e.fullPath)}">${escapeHtml(e.appName)}</td>
              <td>${badge}</td>
              <td>${formatTimeAgo(e.startMs)}</td>
            </tr>`;
          })
          .join('')
      : '<tr><td colspan="4" class="empty">Sin accesos registrados a cámara o micrófono.</td></tr>';

  const usbEventsEl = document.getElementById('usb-events-list');
  const usbEvents = data.usbEvents || [];
  usbEventsEl.innerHTML =
    usbEvents.length > 0
      ? usbEvents
          .map(
            (ev) => `
        <div class="block-row">
          <div>
            <strong>${ev.type === 'connected' ? 'Conectado:' : 'Desconectado:'} ${escapeHtml(ev.name)}</strong>
            <div class="muted">${formatTimeAgo(ev.timestamp)} · ${escapeHtml(ev.riskHint)}</div>
          </div>
          <span class="tag">${escapeHtml(ev.className)}</span>
        </div>`
          )
          .join('')
      : '<span class="muted">Sin cambios de USB desde que abriste SnapAudit.</span>';

  const devsEl = document.getElementById('usb-devices-list');
  const devs = data.devices || [];
  devsEl.innerHTML =
    devs.length > 0
      ? devs
          .slice(0, 25)
          .map(
            (d) => `
        <div class="block-row">
          <div>
            <span>${escapeHtml(d.name)}</span>
            <div class="muted">${escapeHtml(d.manufacturer)}</div>
          </div>
          <span class="tag">${escapeHtml(d.className)}</span>
        </div>`
          )
          .join('')
      : '<span class="muted">Sin dispositivos listados.</span>';
}

async function loadSensors() {
  const data = await window.snapauditAPI.scanSensors();
  renderSensors(data);
}

function render(snap) {
  latestSnap = snap;
  document.getElementById('m-apps').textContent = snap.summary.activeApps;
  document.getElementById('m-hidden-sub').textContent = `${snap.summary.hiddenApps} ${tSnap('sub_hidden')}`;
  document.getElementById('m-ext').textContent = snap.summary.totalExternal;
  document.getElementById('m-countries-sub').textContent = `${snap.summary.countriesCount} ${tSnap('sub_countries')}`;
  document.getElementById('m-local').textContent = snap.summary.totalLocal;
  document.getElementById('m-local-breakdown').textContent =
    `${snap.summary.totalLoopback} IPC · ${snap.summary.totalLan} LAN · ${snap.summary.totalListening} ${tSnap('sub_listen')}`;
  document.getElementById('m-telemetry').textContent = snap.summary.telemetryCount;

  renderApps(snap);
  renderMapSection(snap);
  renderConnections(snap);
  renderBlocks(snap);

  if (activeTab === 'disk') loadDiskPulse();
  if (activeTab === 'sensors') loadSensors();

  if (snap.privacyScore) {
    const sc = snap.privacyScore.score;
    const pill = document.getElementById('privacy-score-pill');
    pill.textContent = `${tSnap('health')}: ${sc}/100`;
    pill.title = snap.privacyScore.findings.join('\n') || 'Sin incidencias detectadas';
    pill.className = `score-pill ${sc >= 85 ? 'good' : sc >= 65 ? 'warn' : 'bad'}`;
  }
}

function bindEvents() {
  document.getElementById('btn-pause').addEventListener('click', () => {
    paused = !paused;
    document.getElementById('btn-pause').textContent = paused ? 'Reanudar' : 'Pausar';
    const status = document.getElementById('live-status');
    status.classList.toggle('paused', paused);
    status.innerHTML = `<span class="dot"></span> ${paused ? 'Pausado' : 'En vivo'}`;
  });

  [
    'app-search',
    'chk-apps-hidden',
    'conn-search',
    'chk-conn-hidden',
    'chk-only-telemetry',
  ].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      if (latestSnap) render(latestSnap);
    });
  });

  document.getElementById('scope-pills').addEventListener('click', (e) => {
    const pill = e.target.closest('[data-scope]');
    if (!pill) return;
    activeScopeFilter = pill.dataset.scope;
    document.querySelectorAll('.scope-pill').forEach((el) => {
      el.classList.toggle('active', el === pill);
    });
    if (latestSnap) renderConnections(latestSnap);
  });

  document.getElementById('block-domain-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('input-block-domain');
    const domain = input.value.trim();
    if (!domain) return;
    const res = await window.snapauditAPI.blockDomain(domain);
    if (res.ok) {
      input.value = '';
      showToast(`Dominio bloqueado: ${domain}`);
      render(await window.snapauditAPI.getSnapshot());
    } else {
      showToast(res.error || 'No se pudo bloquear');
    }
  });

  document.getElementById('startup-search').addEventListener('input', () => {
    renderStartup(startupItemsCache);
  });

  document.getElementById('btn-rescan-startup').addEventListener('click', loadStartupItems);

  document.getElementById('btn-scan-folders').addEventListener('click', async () => {
    const box = document.getElementById('heavy-folders-box');
    box.hidden = false;
    box.innerHTML = '<span class="muted">Calculando tamaños de carpetas...</span>';
    const folders = await window.snapauditAPI.scanHeavyFolders();
    box.innerHTML =
      '<div class="deep-heading">Carpetas y cachés analizadas</div>' +
      folders
        .map(
          (f) =>
            `<div class="block-row"><span>${escapeHtml(f.label)} <span class="muted">${escapeHtml(
              f.path
            )}</span></span><strong>${formatBytes(f.sizeBytes)}</strong></div>`
        )
        .join('');
  });

  document.getElementById('chk-clip-autowipe').addEventListener('change', async (e) => {
    renderClipboard(await window.snapauditAPI.setClipboardAutoWipe(e.target.checked));
  });

  document.getElementById('btn-clip-wipe').addEventListener('click', async () => {
    renderClipboard(await window.snapauditAPI.wipeClipboard());
    showToast('Portapapeles vaciado');
  });

  document.getElementById('btn-clip-clear-hist').addEventListener('click', async () => {
    renderClipboard(await window.snapauditAPI.clearClipboardHistory());
  });

  document.getElementById('btn-guard-toggle').addEventListener('click', async () => {
    const state = await window.snapauditAPI.getGuardState();
    if (state.armed) {
      renderGuard(await window.snapauditAPI.disarmGuard());
      showToast('Trampa desarmada y archivos cebo eliminados');
    } else {
      const selected = [...document.querySelectorAll('.guard-folder-chk:checked')].map((el) => el.value);
      renderGuard(await window.snapauditAPI.armGuard(selected));
      showToast('Trampa armada: archivos cebo ocultos activos');
    }
  });

  document.getElementById('btn-guard-simulate').addEventListener('click', async () => {
    renderGuard(await window.snapauditAPI.simulateGuardAlert());
    showToast('Simulacro de alerta disparado');
  });

  document.getElementById('btn-guard-clear').addEventListener('click', async () => {
    renderGuard(await window.snapauditAPI.clearGuardAlerts());
  });

  document.getElementById('btn-rescan-sensors').addEventListener('click', loadSensors);

  async function openSettingsModal() {
    const s = await window.snapauditAPI.getSettings();
    document.getElementById('set-language').value = s.language || 'en';
    document.getElementById('set-minimize-tray').checked = Boolean(s.minimizeToTray);
    document.getElementById('set-start-windows').checked = Boolean(s.startWithWindows);
    document.getElementById('set-autoarm-guard').checked = Boolean(s.autoArmFolderGuard);
    document.getElementById('set-clip-wipe').checked = Boolean(s.clipboardAutoWipe);
    document.getElementById('set-clip-seconds').value = s.clipboardWipeSeconds || 30;
    document.getElementById('set-license-key').value = s.licenseKey || '';
    document.getElementById('license-status-badge').textContent = s.license?.valid
      ? `Edición: ${s.license.tier} (Licencia activa)`
      : 'Edición: Evaluación';
    document.getElementById('settings-modal').hidden = false;
  }

  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-close-settings').addEventListener('click', () => {
    document.getElementById('settings-modal').hidden = true;
  });
  document.getElementById('settings-modal').addEventListener('click', (e) => {
    if (e.target.id === 'settings-modal') {
      document.getElementById('settings-modal').hidden = true;
    }
  });

  document.getElementById('set-language').addEventListener('change', async (e) => {
    const lang = e.target.value;
    applySnapLanguage(lang);
    await window.snapauditAPI.updateSettings({ language: lang });
  });

  document.getElementById('btn-save-settings').addEventListener('click', async () => {
    const updated = await window.snapauditAPI.updateSettings({
      language: document.getElementById('set-language').value,
      minimizeToTray: document.getElementById('set-minimize-tray').checked,
      startWithWindows: document.getElementById('set-start-windows').checked,
      autoArmFolderGuard: document.getElementById('set-autoarm-guard').checked,
      clipboardAutoWipe: document.getElementById('set-clip-wipe').checked,
      clipboardWipeSeconds: Number(document.getElementById('set-clip-seconds').value) || 30,
      licenseKey: document.getElementById('set-license-key').value.trim(),
    });
    document.getElementById('license-status-badge').textContent = updated.license?.valid
      ? `Edición: ${updated.license.tier} (Licencia activa)`
      : 'Edición: Evaluación';
    document.getElementById('license-msg').textContent = updated.license?.valid
      ? 'Licencia Pro activada correctamente.'
      : updated.licenseKey
      ? 'Clave no válida (formato esperado: SNAP-XXXX-XXXX-XXXX).'
      : 'Ajustes guardados (modo Evaluación).';
    showToast('Ajustes guardados');
  });

  async function doExport(format) {
    const res = await window.snapauditAPI.exportReport(format);
    if (res.ok) showToast(`Informe guardado en ${res.filePath}`);
  }

  document.getElementById('btn-export-html').addEventListener('click', () => doExport('html'));
  document.getElementById('btn-modal-export-html').addEventListener('click', () => doExport('html'));
  document.getElementById('btn-modal-export-json').addEventListener('click', () => doExport('json'));

  document.body.addEventListener('click', async (e) => {
    const startupBtn = e.target.closest('[data-startup-id]');
    if (startupBtn) {
      const item = startupItemsCache.find((x) => x.id === startupBtn.dataset.startupId);
      if (item) {
        const res = await window.snapauditAPI.toggleStartupItem(item, !item.enabled);
        showToast(res.ok ? 'Elemento actualizado' : res.error || 'No se pudo modificar');
        await loadStartupItems();
      }
      return;
    }

    const clipBtn = e.target.closest('[data-clip-action]');
    if (clipBtn) {
      const act = clipBtn.dataset.clipAction;
      const id = clipBtn.dataset.clipId;
      let res = null;
      if (act === 'raw') res = await window.snapauditAPI.copyClipboardRaw(id);
      else if (act === 'plain') res = await window.snapauditAPI.copyClipboardPlain(id);
      else if (act === 'json') res = await window.snapauditAPI.copyClipboardJson(id);
      if (res) showToast(res.ok ? 'Copiado al portapapeles' : res.error || 'No disponible');
      return;
    }

    const btn = e.target.closest('[data-action]');
    if (btn) {
      e.stopPropagation();
      const action = btn.dataset.action;
      let res = null;
      if (action === 'block-domain') res = await window.snapauditAPI.blockDomain(btn.dataset.domain);
      else if (action === 'unblock-domain') res = await window.snapauditAPI.unblockDomain(btn.dataset.domain);
      else if (action === 'block-proc') res = await window.snapauditAPI.blockProcess(btn.dataset.name);
      else if (action === 'unblock-proc') res = await window.snapauditAPI.unblockProcess(btn.dataset.name);
      else if (action === 'kill-proc') {
        res = await window.snapauditAPI.killProcess(btn.dataset.pid);
      } else if (action === 'kill-app') {
        res = await window.snapauditAPI.killApp(btn.dataset.name);
      }

      if (res) {
        showToast(res.ok ? tSnap('action_ok') : res.error || tSnap('action_err'));
        render(await window.snapauditAPI.getSnapshot());
      }
      return;
    }

    const row = e.target.closest('tr[data-proc-key]');
    if (row && latestSnap) {
      selectedProcKey = row.dataset.procKey;
      renderApps(latestSnap);
      return;
    }

    const mapRow = e.target.closest('tr[data-map-ip]');
    if (mapRow && latestSnap) {
      selectedMapIp = mapRow.dataset.mapIp;
      renderMapSection(latestSnap);
    }
  });

  const mapCanvas = document.getElementById('world-map');
  const tooltipEl = document.getElementById('map-tooltip');
  let isDragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;

  function findClosestHit(cx, cy) {
    let closest = null;
    let bestDist = 16;
    for (const r of mapHitRegions) {
      const d = Math.hypot(r.screenX - cx, r.screenY - cy);
      if (d < bestDist) {
        bestDist = d;
        closest = r;
      }
    }
    return closest;
  }

  mapCanvas.addEventListener('mousedown', (e) => {
    isDragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    mapCanvas.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.hypot(dx, dy) > 3) dragMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;
    window.SnapAuditMap.panBy(dx, dy);
    if (latestSnap) renderMapSection(latestSnap);
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
    mapCanvas.classList.remove('dragging');
  });

  mapCanvas.addEventListener('mousemove', (e) => {
    if (isDragging || !latestSnap) return;
    const rect = mapCanvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const hit = findClosestHit(cx, cy);

    if (hit) {
      if (hoveredMapIp !== hit.node.ip) {
        hoveredMapIp = hit.node.ip;
        renderMapSection(latestSnap);
      }
      const loc = [hit.node.city, hit.node.country].filter(Boolean).join(', ');
      tooltipEl.innerHTML = `
        <div class="tt-org">${escapeHtml(hit.node.org)}</div>
        <div class="tt-sub">${escapeHtml(hit.node.hostname || hit.node.ip)} · ${escapeHtml(loc)}</div>
        <div class="tt-sub">${escapeHtml(hit.node.purpose)}</div>
        <div class="tt-sub">Apps: ${escapeHtml(hit.node.processes.join(', '))}</div>
      `;
      tooltipEl.hidden = false;
      tooltipEl.style.left = `${Math.min(rect.width - 260, Math.max(8, cx + 14))}px`;
      tooltipEl.style.top = `${Math.max(8, cy - 12)}px`;
    } else {
      if (hoveredMapIp !== null) {
        hoveredMapIp = null;
        renderMapSection(latestSnap);
      }
      tooltipEl.hidden = true;
    }
  });

  mapCanvas.addEventListener('mouseleave', () => {
    tooltipEl.hidden = true;
    if (hoveredMapIp !== null) {
      hoveredMapIp = null;
      if (latestSnap) renderMapSection(latestSnap);
    }
  });

  mapCanvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = mapCanvas.getBoundingClientRect();
      window.SnapAuditMap.zoomBy(
        e.deltaY < 0 ? 1.25 : 0.8,
        e.clientX - rect.left,
        e.clientY - rect.top
      );
      if (latestSnap) renderMapSection(latestSnap);
    },
    { passive: false }
  );

  mapCanvas.addEventListener('click', (e) => {
    if (dragMoved || !latestSnap || mapHitRegions.length === 0) return;
    const rect = mapCanvas.getBoundingClientRect();
    const hit = findClosestHit(e.clientX - rect.left, e.clientY - rect.top);
    if (hit) {
      selectedMapIp = hit.node.ip;
      renderMapSection(latestSnap);
    }
  });

  document.getElementById('map-zoom-in').addEventListener('click', () => {
    const rect = mapCanvas.getBoundingClientRect();
    window.SnapAuditMap.zoomBy(1.4, rect.width / 2, rect.height / 2);
    if (latestSnap) renderMapSection(latestSnap);
  });

  document.getElementById('map-zoom-out').addEventListener('click', () => {
    const rect = mapCanvas.getBoundingClientRect();
    window.SnapAuditMap.zoomBy(0.7, rect.width / 2, rect.height / 2);
    if (latestSnap) renderMapSection(latestSnap);
  });

  document.getElementById('map-zoom-reset').addEventListener('click', () => {
    window.SnapAuditMap.resetView();
    if (latestSnap) renderMapSection(latestSnap);
  });

  window.addEventListener('resize', () => {
    if (latestSnap && document.getElementById('tab-map').classList.contains('active')) {
      renderMapSection(latestSnap);
    }
  });
}

async function init() {
  setupTabs();
  bindEvents();
  const [settings, atlas, snap, clip, guard] = await Promise.all([
    window.snapauditAPI.getSettings(),
    window.snapauditAPI.getWorldAtlas(),
    window.snapauditAPI.getSnapshot(),
    window.snapauditAPI.getClipboardState(),
    window.snapauditAPI.getGuardState(),
  ]);
  applySnapLanguage(settings?.language || 'en');
  window.SnapAuditMap.setAtlas(atlas);
  render(snap);
  renderClipboard(clip);
  renderGuard(guard);
  window.snapauditAPI.onTick((next) => {
    if (!paused) render(next);
  });
  window.snapauditAPI.onClipboardUpdate(renderClipboard);
  window.snapauditAPI.onGuardAlert((payload) => {
    if (payload?.state) renderGuard(payload.state);
    showToast(`¡Alerta FolderGuard! Cebo tocado en ${payload.folder}`);
  });
}

init();
