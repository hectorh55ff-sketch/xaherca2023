// js/clientes.js

const _DIAS_SEMANA_CLI = [
  { key: 'Lunes', corto: 'Lun' },
  { key: 'Martes', corto: 'Mar' },
  { key: 'Miércoles', corto: 'Mié' },
  { key: 'Jueves', corto: 'Jue' },
  { key: 'Viernes', corto: 'Vie' },
  { key: 'Sábado', corto: 'Sáb' },
  { key: 'Domingo', corto: 'Dom' }
];

function _escaparHtmlCli(valor) {
  if (typeof _escapar === 'function') return _escapar(valor);
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _formatearUsdCli(valor) {
  const num = Number(valor || 0);
  if (typeof _formatoUSD === 'function') return _formatoUSD(num);
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _formatearBsCli(valor) {
  const num = Number(valor || 0);
  if (typeof _formatoBs === 'function') return _formatoBs(num);
  return 'Bs. ' + num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _etiquetaTipoClienteCli(tipo) {
  const t = String(tipo || 'normal').trim().toLowerCase();
  if (t === 'mayorista') return 'Mayorista';
  if (t === 'distribuidor') return 'Distribuidor';
  return 'Normal';
}

function _obtenerCorreoCliente(c) {
  return String(c?.correo ?? c?.email ?? '').trim();
}

function _obtenerUsuarioActualCli() {
  const candidatos = [
    window.usuarioActual,
    window.sesionActual?.usuario,
    window.sesionActual,
    window.usuarioLogueado,
    window.currentUser
  ];

  for (const cand of candidatos) {
    if (!cand) continue;
    if (typeof cand === 'string' && cand.trim()) {
      return cand.trim();
    }
    if (typeof cand === 'object') {
      const nombreObj =
        cand.nombre ||
        cand.usuario ||
        cand.username ||
        cand.email ||
        cand.correo;
      if (nombreObj && String(nombreObj).trim()) {
        return String(nombreObj).trim();
      }
    }
  }

  try {
    const rawStorage =
      localStorage.getItem('usuario_activo') ||
      localStorage.getItem('sesion_usuario') ||
      sessionStorage.getItem('usuario_activo') ||
      sessionStorage.getItem('sesion_usuario');
    if (rawStorage) {
      if (rawStorage.trim().startsWith('{')) {
        const parsed = JSON.parse(rawStorage);
        const nom = parsed?.nombre || parsed?.usuario || parsed?.username || parsed?.email;
        if (nom && String(nom).trim()) return String(nom).trim();
      } else if (rawStorage.trim()) {
        return rawStorage.trim();
      }
    }
  } catch (_) {}

  const elInfo = document.getElementById('usuario-logueado-info');
  if (elInfo && elInfo.textContent && elInfo.textContent.trim()) {
    return elInfo.textContent.trim();
  }

  return 'Usuario del sistema';
}

function _formatearFechaHoraCli(valorFecha) {
  if (!valorFecha) return '';
  const fecha = valorFecha instanceof Date ? valorFecha : new Date(valorFecha);
  if (Number.isNaN(fecha.getTime())) {
    return String(valorFecha);
  }
  return fecha.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function _obtenerCreadorCliente(c) {
  return String(
    c?.creado_por ??
    c?.usuario_creador ??
    c?.registrado_por ??
    c?.created_by ??
    ''
  ).trim();
}

function _obtenerFechaCreacionCliente(c) {
  return (
    c?.fecha_creacion ??
    c?.creado_en ??
    c?.fecha_registro ??
    c?.created_at ??
    null
  );
}

function _normalizarDiasVisitaCli(raw) {
  if (!raw) return [];
  let lista = [];
  if (Array.isArray(raw)) {
    lista = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) lista = parsed;
      } catch (_) {
        lista = trimmed.split(',');
      }
    } else {
      lista = trimmed.split(',');
    }
  }

  const mapaCanonico = new Map();
  for (const d of _DIAS_SEMANA_CLI) {
    mapaCanonico.set(d.key.toLowerCase(), d.key);
    mapaCanonico.set(d.corto.toLowerCase(), d.key);
  }
  mapaCanonico.set('miercoles', 'Miércoles');
  mapaCanonico.set('mie', 'Miércoles');
  mapaCanonico.set('sabado', 'Sábado');
  mapaCanonico.set('sab', 'Sábado');

  const resultado = [];
  for (const item of lista) {
    const k = String(item || '').trim().toLowerCase();
    const canon = mapaCanonico.get(k);
    if (canon && !resultado.includes(canon)) {
      resultado.push(canon);
    }
  }

  return _DIAS_SEMANA_CLI
    .map(d => d.key)
    .filter(dia => resultado.includes(dia));
}

function _obtenerDiasVisitaCliente(c) {
  return _normalizarDiasVisitaCli(c?.dias_visita ?? c?.dias_de_visita ?? []);
}

function _obtenerDiasSeleccionadosModalCli() {
  const checks = document.querySelectorAll('#cli-dias-visita-grupo input[type="checkbox"]:checked');
  const seleccionados = Array.from(checks).map(el => el.value);
  return _normalizarDiasVisitaCli(seleccionados);
}

function _establecerDiasSeleccionadosModalCli(diasArr) {
  const setDias = new Set(_normalizarDiasVisitaCli(diasArr));
  const checks = document.querySelectorAll('#cli-dias-visita-grupo input[type="checkbox"]');
  checks.forEach(chk => {
    chk.checked = setDias.has(chk.value);
    const chip = chk.closest('label.cli-dia-chip');
    if (chip) {
      chip.classList.toggle('is-selected', chk.checked);
    }
  });
}

function _sincronizarEstiloChipsDiasCli() {
  const checks = document.querySelectorAll('#cli-dias-visita-grupo input[type="checkbox"]');
  checks.forEach(chk => {
    const chip = chk.closest('label.cli-dia-chip');
    if (chip) {
      chip.classList.toggle('is-selected', chk.checked);
    }
  });
}

function _asegurarMontajeClientesEnDom() {
  const host = document.getElementById('contenedor-clientes');
  if (!host) return false;

  const tablaActual = document.getElementById('tabla-clientes');
  if (!tablaActual || !host.contains(tablaActual)) {
    host.innerHTML = obtenerPlantillaSubpestanaClientes();
  }
  return true;
}

function obtenerPlantillaSubpestanaClientes() {
  const chipsHtml = _DIAS_SEMANA_CLI.map(d => `
    <label class="cli-dia-chip" title="${_escaparHtmlCli(d.key)}">
      <input type="checkbox" value="${_escaparHtmlCli(d.key)}" onchange="_sincronizarEstiloChipsDiasCli()" />
      <span>${_escaparHtmlCli(d.corto)}</span>
    </label>
  `).join('');

  const opcionesFiltroDia = _DIAS_SEMANA_CLI.map(d =>
    `<option value="${_escaparHtmlCli(d.key)}">${_escaparHtmlCli(d.key)}</option>`
  ).join('');

  return `
    <style>
      .cli-compact-card { box-shadow:none; border:1px solid #e5e7eb; padding:14px 16px; margin-bottom:0; }
      .cli-header-bar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
      .cli-kpis-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:10px; margin-bottom:12px; }
      .cli-kpi-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:10px 12px; }
      .cli-kpi-lbl { font-size:11px; color:#64748b; display:block; }
      .cli-kpi-val { font-size:17px; font-weight:800; color:#0f172a; margin-top:2px; display:block; }
      .cli-filtros-bar { display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px; }
      .cli-filtros-bar label { font-size:11px; margin-bottom:2px; display:block; color:#475569; }
      .cli-filtros-bar input, .cli-filtros-bar select { padding:5px 8px; font-size:12px; height:31px; }
      .cli-table { font-size:12px; }
      .cli-table th { font-size:11.5px; padding:7px 8px; white-space:nowrap; }
      .cli-table td { padding:6px 8px; line-height:1.28; vertical-align:middle; }
      .cli-badge-tipo { display:inline-block; font-size:10.5px; padding:2px 7px; border-radius:999px; font-weight:700; border:1px solid #cbd5e1; background:#f1f5f9; color:#1e293b; }
      .cli-badge-mayorista { background:#fef3c7; color:#92400e; border-color:#fcd34d; }
      .cli-badge-distribuidor { background:#e0e7ff; color:#3730a3; border-color:#a5b4fc; }
      .cli-dias-wrap { display:flex; gap:3px; flex-wrap:wrap; margin-top:3px; }
      .cli-dia-pill { display:inline-block; font-size:10px; padding:1px 5px; border-radius:5px; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-weight:700; }
      .cli-mini-line { font-size:11px; color:#64748b; display:block; margin-top:1px; }
      .cli-meta-line { font-size:10.5px; color:#475569; display:block; margin-top:2px; }
      .cli-btn-sm { padding:4px 8px !important; font-size:11px !important; line-height:1.2 !important; white-space:nowrap !important; }
      .cli-row-actions { display:inline-flex; align-items:center; gap:4px; flex-wrap:nowrap; white-space:nowrap; }
      .cli-row-actions .btn-accion-admin {
        display:inline-flex !important;
        align-items:center !important;
        justify-content:center !important;
        padding:4px 7px !important;
        font-size:10.5px !important;
        line-height:1.15 !important;
        white-space:nowrap !important;
        width:auto !important;
        min-width:unset !important;
        height:24px !important;
      }
      .cli-dias-selector-box {
        background:#f8fafc;
        border:1px solid #cbd5e1;
        border-radius:8px;
        padding:8px 10px;
      }
      .cli-dias-grupo {
        display:flex;
        gap:6px;
        flex-wrap:wrap;
        align-items:center;
      }
      .cli-dia-chip {
        display:inline-flex !important;
        align-items:center;
        gap:4px;
        padding:5px 10px;
        border-radius:999px;
        border:1px solid #cbd5e1;
        background:#ffffff;
        color:#334155;
        font-size:11.5px;
        font-weight:600;
        cursor:pointer;
        user-select:none;
        margin:0 !important;
        transition:all 0.12s ease;
      }
      .cli-dia-chip input[type="checkbox"] {
        display:none;
      }
      .cli-dia-chip.is-selected {
        background:#0f172a;
        color:#ffffff;
        border-color:#0f172a;
      }
      .cli-auditoria-bar {
        margin-top:10px;
        padding:8px 10px;
        background:#f8fafc;
        border:1px dashed #cbd5e1;
        border-radius:8px;
        font-size:11.5px;
        color:#475569;
        display:flex;
        justify-content:space-between;
        gap:8px;
        flex-wrap:wrap;
      }
    </style>

    <div class="card cli-compact-card">
      <div class="cli-header-bar">
        <div>
          <h4 style="margin:0; font-size:16px;">Cartera de Clientes</h4>
          <small style="color:#64748b; font-size:11.5px;">Consulta directa a SQL · Días de visita múltiples, listas de precios, crédito y casilleros</small>
        </div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          <button type="button" class="btn-accion-admin btn-primary-admin cli-btn-sm" onclick="abrirModalCliente()">
            + Nuevo Cliente
          </button>
        </div>
      </div>

      <div id="msg-cliente" class="ok-msg"></div>

      <div class="cli-kpis-grid">
        <div class="cli-kpi-box">
          <span class="cli-kpi-lbl">Clientes Registrados</span>
          <span id="cli-kpi-total" class="cli-kpi-val">0</span>
        </div>
        <div class="cli-kpi-box">
          <span class="cli-kpi-lbl">Saldo Pendiente por Cobrar</span>
          <span id="cli-kpi-saldo" class="cli-kpi-val" style="color:#b45309;">$0.00</span>
        </div>
        <div class="cli-kpi-box">
          <span class="cli-kpi-lbl">Límite Crédito Total</span>
          <span id="cli-kpi-credito" class="cli-kpi-val">$0.00</span>
        </div>
        <div class="cli-kpi-box">
          <span class="cli-kpi-lbl">Casilleros / Envases en Calle</span>
          <span id="cli-kpi-envases" class="cli-kpi-val" style="color:#0369a1;">0</span>
        </div>
      </div>

      <div class="cli-filtros-bar">
        <div style="flex:1 1 180px; min-width:145px;">
          <label for="filtro-cli-texto">Buscar Nombre / RIF / Correo / Tel.</label>
          <input id="filtro-cli-texto" type="text" placeholder="Ej: Bodegón, J-12345678-9, correo..." oninput="aplicarFiltrosClientesLocal()" />
        </div>
        <div style="flex:0 0 140px; min-width:125px;">
          <label for="filtro-cli-tipo">Lista / Tipo Cliente</label>
          <select id="filtro-cli-tipo" onchange="aplicarFiltrosClientesLocal()">
            <option value="">Todos</option>
            <option value="normal">Normal</option>
            <option value="mayorista">Mayorista</option>
            <option value="distribuidor">Distribuidor</option>
          </select>
        </div>
        <div style="flex:0 0 135px; min-width:120px;">
          <label for="filtro-cli-dia">Día de Visita</label>
          <select id="filtro-cli-dia" onchange="aplicarFiltrosClientesLocal()">
            <option value="">Todos los días</option>
            ${opcionesFiltroDia}
          </select>
        </div>
        <div style="flex:0 0 145px; min-width:125px;">
          <label for="filtro-cli-cartera">Saldo / Envases</label>
          <select id="filtro-cli-cartera" onchange="aplicarFiltrosClientesLocal()">
            <option value="">Todos</option>
            <option value="con_saldo">Con saldo pendiente</option>
            <option value="con_envases">Con envases en calle</option>
          </select>
        </div>
        <div style="flex:0 0 120px; min-width:105px;">
          <label for="filtro-cli-estado">Estado</label>
          <select id="filtro-cli-estado" onchange="aplicarFiltrosClientesLocal()">
            <option value="">Todos</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
        </div>
        <div>
          <button type="button" class="btn-accion-admin btn-secundario-admin cli-btn-sm" style="height:31px;" onclick="limpiarFiltrosClientes()">
            Limpiar
          </button>
        </div>
      </div>

      <div style="overflow-x:auto;">
        <table class="cli-table">
          <thead>
            <tr>
              <th>RIF / CI</th>
              <th>Cliente / Contacto / Días Visita</th>
              <th>Tipo Precio</th>
              <th>Crédito / Plazo</th>
              <th>Saldo USD</th>
              <th>Envases Calle</th>
              <th>Estado</th>
              <th style="white-space:nowrap;">Acciones</th>
            </tr>
          </thead>
          <tbody id="tabla-clientes">
            <tr><td colspan="8">Cargando clientes desde SQL...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL CREAR / EDITAR CLIENTE -->
    <div id="modal-cliente-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:780px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="titulo-modal-cliente" style="margin:0; font-size:17px;">Registrar Nuevo Cliente</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Selecciona uno o varios días de visita, lista de precios, crédito, zona y casilleros en SQL.</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin cli-btn-sm" onclick="cerrarModalCliente()">Cerrar</button>
        </div>

        <form onsubmit="guardarClienteSql(event)" style="margin-top:12px;">
          <input id="cli-id" type="hidden" />

          <div class="grid">
            <div>
              <label for="cli-rif">RIF / Cédula *</label>
              <input id="cli-rif" type="text" placeholder="Ej: J-40123456-7" required />
            </div>
            <div>
              <label for="cli-nombre">Nombre o Razón Social *</label>
              <input id="cli-nombre" type="text" placeholder="Ej: Bodegón Altamira Sur C.A." required />
            </div>
            <div>
              <label for="cli-tipo">Tipo de Cliente (Lista de Precios) *</label>
              <select id="cli-tipo" required>
                <option value="normal">Normal</option>
                <option value="mayorista">Mayorista</option>
                <option value="distribuidor">Distribuidor</option>
              </select>
            </div>
            <div>
              <label for="cli-telefono">Teléfono / WhatsApp</label>
              <input id="cli-telefono" type="text" placeholder="Ej: 0414-0000000" />
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="cli-correo">Correo</label>
              <input id="cli-correo" type="email" placeholder="Ej: cliente@correo.com" />
            </div>
            <div>
              <label for="cli-zona">Zona / Ruta de Despacho</label>
              <input id="cli-zona" type="text" placeholder="Ej: Zona Norte / Maracaibo" />
            </div>
            <div>
              <label for="cli-limite-credito">Límite de Crédito ($)</label>
              <input id="cli-limite-credito" type="number" step="0.01" min="0" value="0" />
            </div>
            <div>
              <label for="cli-dias-credito">Días de Crédito</label>
              <input id="cli-dias-credito" type="number" step="1" min="0" value="0" />
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <label style="display:block; margin-bottom:4px;">Días de Visita (Puedes seleccionar uno o varios)</label>
            <div class="cli-dias-selector-box">
              <div id="cli-dias-visita-grupo" class="cli-dias-grupo">
                ${chipsHtml}
              </div>
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="cli-envases-calle">Envases / Casilleros en Calle</label>
              <input id="cli-envases-calle" type="number" step="1" min="0" value="0" />
            </div>
            <div style="grid-column: span 2;">
              <label for="cli-direccion">Dirección Fiscal / Entrega</label>
              <input id="cli-direccion" type="text" placeholder="Av. / Calle / Sector / Punto de referencia" />
            </div>
          </div>

          <div id="cli-info-auditoria-modal" class="cli-auditoria-bar"></div>

          <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin cli-btn-sm" onclick="cerrarModalCliente()">Cancelar</button>
            <button type="submit" id="btn-guardar-cliente" class="btn-accion-admin btn-activar-usr cli-btn-sm">Guardar Cliente</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL DETALLE / ESTADO DE CUENTA DEL CLIENTE -->
    <div id="modal-detalle-cliente-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:820px; max-height:90vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="titulo-detalle-cliente" style="margin:0; font-size:17px;">Estado de Cuenta del Cliente</h4>
            <p id="subtitulo-detalle-cliente" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin cli-btn-sm" onclick="cerrarModalDetalleCliente()">Cerrar</button>
        </div>

        <div id="contenido-detalle-cliente" style="margin-top:12px; font-size:12.5px;">
          Cargando información desde SQL...
        </div>
      </div>
    </div>
  `;
}

function _actualizarVistaAuditoriaModalCli(clienteObj = null) {
  const box = document.getElementById('cli-info-auditoria-modal');
  if (!box) return;

  const usuarioAct = _obtenerUsuarioActualCli();
  const ahoraStr = _formatearFechaHoraCli(new Date());

  if (clienteObj) {
    const creador = _obtenerCreadorCliente(clienteObj) || 'No registrado';
    const fechaCrea = _obtenerFechaCreacionCliente(clienteObj);
    const fechaCreaStr = fechaCrea ? _formatearFechaHoraCli(fechaCrea) : 'No registrada';
    box.innerHTML = `
      <span><strong>Creado por:</strong> ${_escaparHtmlCli(creador)} · <strong>Fecha/Hora creación:</strong> ${_escaparHtmlCli(fechaCreaStr)}</span>
      <span><strong>Editará:</strong> ${_escaparHtmlCli(usuarioAct)} · ${_escaparHtmlCli(ahoraStr)}</span>
    `;
  } else {
    box.innerHTML = `
      <span><strong>Creará el registro:</strong> ${_escaparHtmlCli(usuarioAct)}</span>
      <span><strong>Fecha y hora:</strong> ${_escaparHtmlCli(ahoraStr)}</span>
    `;
  }
}

function _filtrarListaClientesLocal(lista) {
  const texto = (document.getElementById('filtro-cli-texto')?.value || '').trim().toLowerCase();
  const tipo = (document.getElementById('filtro-cli-tipo')?.value || '').trim().toLowerCase();
  const diaFiltro = (document.getElementById('filtro-cli-dia')?.value || '').trim();
  const cartera = document.getElementById('filtro-cli-cartera')?.value || '';
  const estado = document.getElementById('filtro-cli-estado')?.value || '';

  return (lista || []).filter(c => {
    const rif = String(c.rif || c.cedula || '').toLowerCase();
    const nom = String(c.nombre || c.razon_social || '').toLowerCase();
    const tel = String(c.telefono || '').toLowerCase();
    const correo = _obtenerCorreoCliente(c).toLowerCase();
    const zona = String(c.zona || '').toLowerCase();
    const creador = _obtenerCreadorCliente(c).toLowerCase();
    const tipoCli = String(c.tipo_cliente || 'normal').toLowerCase();
    const diasCli = _obtenerDiasVisitaCliente(c);
    const saldo = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? 0);
    const envases = Number(c.envases_en_calle ?? c.casilleros_en_calle ?? 0);
    const activo = c.activo !== false;

    if (
      texto &&
      !rif.includes(texto) &&
      !nom.includes(texto) &&
      !tel.includes(texto) &&
      !correo.includes(texto) &&
      !zona.includes(texto) &&
      !creador.includes(texto)
    ) {
      return false;
    }
    if (tipo && tipoCli !== tipo) return false;
    if (diaFiltro && !diasCli.includes(diaFiltro)) return false;
    if (cartera === 'con_saldo' && saldo <= 0) return false;
    if (cartera === 'con_envases' && envases <= 0) return false;
    if (estado === 'activo' && !activo) return false;
    if (estado === 'inactivo' && activo) return false;

    return true;
  });
}

function _actualizarKpisClientesSql(lista) {
  const elTotal = document.getElementById('cli-kpi-total');
  const elSaldo = document.getElementById('cli-kpi-saldo');
  const elCredito = document.getElementById('cli-kpi-credito');
  const elEnvases = document.getElementById('cli-kpi-envases');
  if (!elTotal || !elSaldo || !elCredito || !elEnvases) return;

  const clientes = lista || [];
  let saldoSum = 0;
  let creditoSum = 0;
  let envasesSum = 0;

  for (const c of clientes) {
    saldoSum += Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? 0);
    creditoSum += Number(c.limite_credito_usd ?? 0);
    envasesSum += Number(c.envases_en_calle ?? c.casilleros_en_calle ?? 0);
  }

  elTotal.textContent = String(clientes.length);
  elSaldo.textContent = _formatearUsdCli(saldoSum);
  elCredito.textContent = _formatearUsdCli(creditoSum);
  elEnvases.textContent = envasesSum.toLocaleString('es-VE');
}

async function aplicarFiltrosClientesLocal() {
  _asegurarMontajeClientesEnDom();
  const tbody = document.getElementById('tabla-clientes');
  if (!tbody) return;

  const { data, error } = await db
    .from('clientes')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="8">Error al cargar clientes: ${_escaparHtmlCli(error.message)}</td></tr>`;
    return;
  }

  const filtrados = _filtrarListaClientesLocal(data || []);
  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay clientes que coincidan con los filtros.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const activo = c.activo !== false;
    const tipoRaw = String(c.tipo_cliente || 'normal').toLowerCase();
    const claseTipo = tipoRaw === 'mayorista'
      ? 'cli-badge-tipo cli-badge-mayorista'
      : (tipoRaw === 'distribuidor' ? 'cli-badge-tipo cli-badge-distribuidor' : 'cli-badge-tipo');

    const rifTxt = c.rif || c.cedula || '—';
    const nombreTxt = c.nombre || c.razon_social || 'Sin nombre';
    const correoTxt = _obtenerCorreoCliente(c);
    const diasCli = _obtenerDiasVisitaCliente(c);
    const limiteCred = Number(c.limite_credito_usd ?? 0);
    const diasCred = Number(c.dias_credito ?? 0);
    const saldoUsd = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? 0);
    const envasesCalle = Number(c.envases_en_calle ?? c.casilleros_en_calle ?? 0);

    const creadorTxt = _obtenerCreadorCliente(c);
    const fechaCreaTxt = _formatearFechaHoraCli(_obtenerFechaCreacionCliente(c));
    const auditoriaPartes = [
      creadorTxt ? `Por: ${creadorTxt}` : '',
      fechaCreaTxt ? fechaCreaTxt : ''
    ].filter(Boolean);

    const diasHtml = diasCli.length > 0
      ? `<div class="cli-dias-wrap">${diasCli.map(d => `<span class="cli-dia-pill">${_escaparHtmlCli(d)}</span>`).join('')}</div>`
      : '<span class="cli-mini-line">Sin días de visita</span>';

    const auditoriaHtml = auditoriaPartes.length > 0
      ? `<span class="cli-meta-line">${_escaparHtmlCli(auditoriaPartes.join(' · '))}</span>`
      : '';

    return `
      <tr>
        <td><strong style="white-space:nowrap;">${_escaparHtmlCli(rifTxt)}</strong></td>
        <td>
          <strong>${_escaparHtmlCli(nombreTxt)}</strong>
          ${diasHtml}
          <span class="cli-mini-line">${_escaparHtmlCli([c.telefono, correoTxt, c.zona].filter(Boolean).join(' · ') || 'Sin contacto/zona')}</span>
          ${auditoriaHtml}
        </td>
        <td><span class="${claseTipo}">${_escaparHtmlCli(_etiquetaTipoClienteCli(tipoRaw))}</span></td>
        <td>
          <span>${_formatearUsdCli(limiteCred)}</span>
          <span class="cli-mini-line">${diasCred > 0 ? `${diasCred} días` : 'Contado / 0d'}</span>
        </td>
        <td>
          <strong style="color:${saldoUsd > 0 ? '#b45309' : '#15803d'};">${_formatearUsdCli(saldoUsd)}</strong>
        </td>
        <td>
          <strong style="color:${envasesCalle > 0 ? '#0369a1' : '#64748b'};">${envasesCalle}</strong>
        </td>
        <td>
          <span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}" style="font-size:11px; padding:2px 7px; white-space:nowrap;">
            ${activo ? 'Activo' : 'Inactivo'}
          </span>
        </td>
        <td style="white-space:nowrap;">
          <div class="cli-row-actions">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="verDetalleCliente('${idEsc}')">Cuenta</button>
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarCliente('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="alternarEstadoCliente('${idEsc}')">${activo ? 'Off' : 'On'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCliente('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function limpiarFiltrosClientes() {
  const fTxt = document.getElementById('filtro-cli-texto');
  const fTip = document.getElementById('filtro-cli-tipo');
  const fDia = document.getElementById('filtro-cli-dia');
  const fCar = document.getElementById('filtro-cli-cartera');
  const fEst = document.getElementById('filtro-cli-estado');

  if (fTxt) fTxt.value = '';
  if (fTip) fTip.value = '';
  if (fDia) fDia.value = '';
  if (fCar) fCar.value = '';
  if (fEst) fEst.value = '';

  aplicarFiltrosClientesLocal();
}

async function abrirModalCliente(clienteId = null) {
  _asegurarMontajeClientesEnDom();
  const overlay = document.getElementById('modal-cliente-overlay');
  const titulo = document.getElementById('titulo-modal-cliente');
  const btnGuardar = document.getElementById('btn-guardar-cliente');

  if (clienteId) {
    const { data: c, error } = await db
      .from('clientes')
      .select('*')
      .eq('id', clienteId)
      .maybeSingle();

    if (error || !c) {
      alert('No se pudo cargar el cliente desde SQL.');
      return;
    }

    if (titulo) titulo.textContent = `Editar Cliente: ${c.nombre || c.razon_social || ''}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios';

    document.getElementById('cli-id').value = c.id;
    document.getElementById('cli-rif').value = c.rif || c.cedula || '';
    document.getElementById('cli-nombre').value = c.nombre || c.razon_social || '';
    document.getElementById('cli-tipo').value = String(c.tipo_cliente || 'normal').toLowerCase();
    document.getElementById('cli-telefono').value = c.telefono || '';
    document.getElementById('cli-correo').value = _obtenerCorreoCliente(c);
    document.getElementById('cli-zona').value = c.zona || '';
    document.getElementById('cli-limite-credito').value = Number(c.limite_credito_usd ?? 0);
    document.getElementById('cli-dias-credito').value = Number(c.dias_credito ?? 0);
    document.getElementById('cli-envases-calle').value = Number(c.envases_en_calle ?? c.casilleros_en_calle ?? 0);
    document.getElementById('cli-direccion').value = c.direccion || '';
    _establecerDiasSeleccionadosModalCli(_obtenerDiasVisitaCliente(c));
    _actualizarVistaAuditoriaModalCli(c);
  } else {
    if (titulo) titulo.textContent = 'Registrar Nuevo Cliente';
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cliente';

    document.getElementById('cli-id').value = '';
    document.getElementById('cli-rif').value = '';
    document.getElementById('cli-nombre').value = '';
    document.getElementById('cli-tipo').value = 'normal';
    document.getElementById('cli-telefono').value = '';
    document.getElementById('cli-correo').value = '';
    document.getElementById('cli-zona').value = '';
    document.getElementById('cli-limite-credito').value = '0';
    document.getElementById('cli-dias-credito').value = '0';
    document.getElementById('cli-envases-calle').value = '0';
    document.getElementById('cli-direccion').value = '';
    _establecerDiasSeleccionadosModalCli([]);
    _actualizarVistaAuditoriaModalCli(null);
  }

  if (overlay) {
    overlay.style.display = 'flex';
    document.getElementById('cli-rif').focus();
  }
}

function cerrarModalCliente() {
  const overlay = document.getElementById('modal-cliente-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function editarCliente(id) {
  await abrirModalCliente(id);
}

async function guardarClienteSql(event) {
  event.preventDefault();
  const id = document.getElementById('cli-id').value;
  const msg = document.getElementById('msg-cliente');
  if (msg) msg.textContent = '';

  const usuarioAct = _obtenerUsuarioActualCli();
  const fechaHoraIso = new Date().toISOString();
  const fechaHoraLegible = _formatearFechaHoraCli(fechaHoraIso);

  const payload = {
    rif: document.getElementById('cli-rif').value.trim(),
    nombre: document.getElementById('cli-nombre').value.trim(),
    tipo_cliente: document.getElementById('cli-tipo').value || 'normal',
    telefono: document.getElementById('cli-telefono').value.trim() || null,
    correo: document.getElementById('cli-correo').value.trim() || null,
    zona: document.getElementById('cli-zona').value.trim() || null,
    limite_credito_usd: parseFloat(document.getElementById('cli-limite-credito').value) || 0,
    dias_credito: parseInt(document.getElementById('cli-dias-credito').value, 10) || 0,
    dias_visita: _obtenerDiasSeleccionadosModalCli(),
    envases_en_calle: parseInt(document.getElementById('cli-envases-calle').value, 10) || 0,
    direccion: document.getElementById('cli-direccion').value.trim() || null
  };

  const datosInsertar = {
    ...payload,
    activo: true,
    saldo_pendiente_usd: 0,
    creado_por: usuarioAct,
    fecha_creacion: fechaHoraIso
  };

  const datosActualizar = {
    ...payload,
    actualizado_por: usuarioAct,
    fecha_actualizacion: fechaHoraIso
  };

  let res = id
    ? await db.from('clientes').update(datosActualizar).eq('id', id)
    : await db.from('clientes').insert(datosInsertar);

  if (res.error && /column|schema cache/i.test(res.error.message || '')) {
    res = id
      ? await db.from('clientes').update(payload).eq('id', id)
      : await db.from('clientes').insert({ ...payload, activo: true, saldo_pendiente_usd: 0 });
  }

  if (res.error) {
    console.error('Error guardarClienteSql:', res.error);
    alert(
      'Error al guardar cliente en SQL: ' +
      res.error.message +
      (res.error.details ? ' (' + res.error.details + ')' : '')
    );
    return;
  }

  if (msg) {
    msg.textContent = id
      ? `Cliente actualizado por ${usuarioAct} (${fechaHoraLegible}).`
      : `Cliente registrado por ${usuarioAct} el ${fechaHoraLegible}.`;
  }

  cerrarModalCliente();
  await cargarClientes();
}

async function alternarEstadoCliente(id) {
  const { data: c, error: errRead } = await db
    .from('clientes')
    .select('id, activo')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !c) return;
  const estadoActual = c.activo !== false;

  const { error } = await db.from('clientes').update({ activo: !estadoActual }).eq('id', c.id);
  if (error) {
    alert('Error al cambiar estado del cliente: ' + error.message);
    return;
  }
  await cargarClientes();
}

async function eliminarCliente(id) {
  if (id === undefined || id === null || String(id).trim() === '') return;

  const { data: c, error: errRead } = await db
    .from('clientes')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (errRead) {
    console.error('Error buscando cliente para borrar:', errRead);
    alert('Error al consultar el cliente: ' + errRead.message);
    return;
  }

  const nombre = c?.nombre || c?.razon_social || c?.rif || id;
  if (!confirm(`¿Eliminar al cliente "${nombre}"? Esta acción no se puede deshacer.`)) {
    return;
  }

  const { error: errDel } = await db
    .from('clientes')
    .delete()
    .eq('id', id);

  if (errDel) {
    console.error('Error al eliminar cliente en SQL:', errDel);
    alert(
      'No se pudo borrar el cliente en SQL: ' +
      errDel.message +
      (errDel.details ? ' (' + errDel.details + ')' : '')
    );
    return;
  }

  const msg = document.getElementById('msg-cliente');
  if (msg) msg.textContent = 'Cliente eliminado de SQL.';

  await cargarClientes();
}

async function verDetalleCliente(clienteId) {
  _asegurarMontajeClientesEnDom();
  const overlay = document.getElementById('modal-detalle-cliente-overlay');
  const cont = document.getElementById('contenido-detalle-cliente');
  if (!overlay || !cont) return;

  const { data: c, error } = await db
    .from('clientes')
    .select('*')
    .eq('id', clienteId)
    .maybeSingle();

  if (error || !c) {
    alert('No se pudo cargar el cliente desde SQL.');
    return;
  }

  const nombre = c.nombre || c.razon_social || 'Cliente';
  const correoTxt = _obtenerCorreoCliente(c);
  const diasVisita = _obtenerDiasVisitaCliente(c);
  const creadorTxt = _obtenerCreadorCliente(c) || 'No registrado';
  const fechaCreaTxt = _formatearFechaHoraCli(_obtenerFechaCreacionCliente(c)) || 'No registrada';

  document.getElementById('titulo-detalle-cliente').textContent = `Estado de Cuenta: ${nombre}`;
  document.getElementById('subtitulo-detalle-cliente').textContent =
    `RIF/CI: ${c.rif || c.cedula || '—'} · Lista: ${_etiquetaTipoClienteCli(c.tipo_cliente)} · Correo: ${correoTxt || '—'} · Visitas: ${diasVisita.length ? diasVisita.join(', ') : 'No asignados'}`;

  cont.innerHTML = 'Consultando ventas, pagos y saldo en SQL...';
  overlay.style.display = 'flex';

  const nomLower = String(nombre).trim().toLowerCase();
  const rifLower = String(c.rif || c.cedula || '').trim().toLowerCase();

  const _perteneceAlCliente = (reg) => {
    if (!reg) return false;
    if (reg.cliente_id != null && String(reg.cliente_id) === String(c.id)) return true;
    const nomReg = String(reg.cliente_nombre || reg.cliente || reg.razon_social || '').trim().toLowerCase();
    if (nomLower && nomReg && nomReg === nomLower) return true;
    const rifReg = String(reg.cliente_rif || reg.rif || '').trim().toLowerCase();
    if (rifLower && rifReg && rifReg === rifLower) return true;
    return false;
  };

  let ventasCli = [];
  try {
    const { data: vData } = await db.from('ventas').select('*');
    ventasCli = (vData || []).filter(_perteneceAlCliente);
  } catch (_) {}

  let pagosCli = [];
  const tablasPagosCandidatas = ['pagos', 'cobranzas', 'abonos'];
  for (const tablaPago of tablasPagosCandidatas) {
    try {
      const { data: pData, error: pErr } = await db.from(tablaPago).select('*');
      if (!pErr && Array.isArray(pData)) {
        const encontrados = pData.filter(_perteneceAlCliente);
        if (encontrados.length > 0 || tablaPago === 'pagos') {
          pagosCli = encontrados;
          if (encontrados.length > 0) break;
        }
      }
    } catch (_) {}
  }

  const saldoUsd = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? 0);
  const limiteUsd = Number(c.limite_credito_usd ?? 0);
  const envases = Number(c.envases_en_calle ?? c.casilleros_en_calle ?? 0);

  let totalPagadoUsd = 0;
  for (const p of pagosCli) {
    totalPagadoUsd += Number(p.monto_usd ?? p.abono_usd ?? p.total_usd ?? p.monto ?? 0);
  }

  const filasVentas = ventasCli.length === 0
    ? '<tr><td colspan="4">No hay ventas registradas para este cliente en SQL.</td></tr>'
    : ventasCli.map(v => {
      const fec = String(v.fecha_venta || v.fecha || v.created_at || '—').slice(0, 10);
      const doc = v.numero_factura || v.nro_factura || v.factura || `VTA-${v.id}`;
      const tot = Number(v.total_usd ?? v.total ?? 0);
      const est = v.estado || v.estatus || 'Registrada';
      return `
        <tr>
          <td>${_escaparHtmlCli(fec)}</td>
          <td><strong>${_escaparHtmlCli(doc)}</strong></td>
          <td>${_escaparHtmlCli(est)}</td>
          <td style="text-align:right; font-weight:700;">${_formatearUsdCli(tot)}</td>
        </tr>
      `;
    }).join('');

  const filasPagos = pagosCli.length === 0
    ? '<tr><td colspan="5">No hay pagos registrados para este cliente en SQL.</td></tr>'
    : pagosCli.map(p => {
      const fecRaw = p.fecha_pago || p.fecha || p.created_at || '—';
      const fecTxt = String(fecRaw).length > 10 ? _formatearFechaHoraCli(fecRaw) : String(fecRaw);
      const metodo = p.metodo_pago || p.metodo || p.forma_pago || p.tipo_pago || '—';
      const ref = p.referencia || p.nro_referencia || p.comprobante || p.documento || '—';
      const obs = p.observacion || p.nota || p.registrado_por || p.usuario || '';
      const montoUsd = Number(p.monto_usd ?? p.abono_usd ?? p.total_usd ?? p.monto ?? 0);
      const montoBs = Number(p.monto_bs ?? p.total_bs ?? 0);

      return `
        <tr>
          <td>${_escaparHtmlCli(fecTxt)}</td>
          <td>
            <strong>${_escaparHtmlCli(metodo)}</strong>
            ${obs ? `<span class="cli-mini-line">${_escaparHtmlCli(obs)}</span>` : ''}
          </td>
          <td>${_escaparHtmlCli(ref)}</td>
          <td style="text-align:right; color:#64748b;">
            ${montoBs > 0 ? _escaparHtmlCli(_formatearBsCli(montoBs)) : '—'}
          </td>
          <td style="text-align:right; font-weight:700; color:#15803d;">${_formatearUsdCli(montoUsd)}</td>
        </tr>
      `;
    }).join('');

  cont.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-bottom:12px;">
      <div class="cli-kpi-box">
        <span class="cli-kpi-lbl">Saldo Pendiente</span>
        <span class="cli-kpi-val" style="color:${saldoUsd > 0 ? '#b45309' : '#15803d'};">${_formatearUsdCli(saldoUsd)}</span>
      </div>
      <div class="cli-kpi-box">
        <span class="cli-kpi-lbl">Total Pagado</span>
        <span class="cli-kpi-val" style="color:#15803d;">${_formatearUsdCli(totalPagadoUsd)}</span>
      </div>
      <div class="cli-kpi-box">
        <span class="cli-kpi-lbl">Límite Crédito</span>
        <span class="cli-kpi-val">${_formatearUsdCli(limiteUsd)}</span>
      </div>
      <div class="cli-kpi-box">
        <span class="cli-kpi-lbl">Envases en Calle</span>
        <span class="cli-kpi-val">${envases}</span>
      </div>
      <div class="cli-kpi-box">
        <span class="cli-kpi-lbl">Registro / Visitas / Dirección</span>
        <span style="font-size:11.5px; color:#334155; display:block; margin-top:4px;">
          <strong>Creado por:</strong> ${_escaparHtmlCli(creadorTxt)}<br/>
          <strong>Fecha/Hora:</strong> ${_escaparHtmlCli(fechaCreaTxt)}<br/>
          <strong>Visitas:</strong> ${_escaparHtmlCli(diasVisita.length ? diasVisita.join(', ') : 'Sin días')}<br/>
          ${_escaparHtmlCli(c.direccion || '—')}
        </span>
      </div>
    </div>

    <div style="font-weight:700; margin-bottom:6px; color:#0f172a;">Historial de Pagos Registrados</div>
    <div style="overflow-x:auto; margin-bottom:14px;">
      <table class="cli-table">
        <thead>
          <tr>
            <th>Fecha / Hora</th>
            <th>Método / Detalle</th>
            <th>Referencia</th>
            <th style="text-align:right;">Monto Bs.</th>
            <th style="text-align:right;">Monto USD</th>
          </tr>
        </thead>
        <tbody>${filasPagos}</tbody>
      </table>
    </div>

    <div style="font-weight:700; margin-bottom:6px; color:#0f172a;">Facturas / Ventas Asociadas</div>
    <div style="overflow-x:auto;">
      <table class="cli-table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>N° Factura / Doc.</th>
            <th>Estado</th>
            <th style="text-align:right;">Total USD</th>
          </tr>
        </thead>
        <tbody>${filasVentas}</tbody>
      </table>
    </div>
  `;
}

function cerrarModalDetalleCliente() {
  const overlay = document.getElementById('modal-detalle-cliente-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function cargarClientes() {
  _asegurarMontajeClientesEnDom();
  const tbody = document.getElementById('tabla-clientes');
  if (!tbody) return;

  const { data, error } = await db
    .from('clientes')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="8">Error al cargar clientes: ${_escaparHtmlCli(error.message)}</td></tr>`;
    return;
  }

  const lista = data || [];
  _actualizarKpisClientesSql(lista);

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay clientes registrados. Haz clic en "+ Nuevo Cliente".</td></tr>';
    return;
  }

  await aplicarFiltrosClientesLocal();
}

async function cargarModuloClientes() {
  await cargarClientes();
}
