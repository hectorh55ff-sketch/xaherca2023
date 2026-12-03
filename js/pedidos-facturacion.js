// js/pedidos-facturacion.js

(function () {
  const pfState = (window.__pfEstado = window.__pfEstado || {
    subpestanaActiva: 'pedidos',
    catalogoClientes: [],
    catalogoProductos: [],
    mapaCategorias: {},
    mapaCasilleros: {},
    pedidosCache: [],
    facturasCache: [],
    clienteActual: null,
    productoSeleccionado: null,
    categoriaFiltro: 'Todo',
    itemsPedido: [],
    pedidoEditandoFacturacion: null,
    itemsEdicionFacturacion: []
  });

  window.PF_EMAIL_ENDPOINT = window.PF_EMAIL_ENDPOINT || '';

  function _clienteDbPf() {
    try {
      if (typeof db !== 'undefined' && db && typeof db.from === 'function') {
        window.db = db;
        return db;
      }
    } catch (_) {}
    if (window.db && typeof window.db.from === 'function') return window.db;
    if (window.supabaseClient && typeof window.supabaseClient.from === 'function') return window.supabaseClient;
    if (window.supabase && typeof window.supabase.from === 'function') return window.supabase;
    return null;
  }

  function _escaparPf(valor) {
    if (typeof window._escapar === 'function') return window._escapar(valor);
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _escaparJsStrPf(valor) {
    return String(valor ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, '&#39;')
      .replace(/"/g, '&quot;')
      .replace(/\r?\n/g, ' ');
  }

  function _usdPf(num) {
    const v = Number(num || 0);
    if (typeof window._formatoUSD === 'function') return window._formatoUSD(v);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function _bsPf(num, decimales = 2) {
    const v = Number(num || 0);
    if (decimales === 4) {
      return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    }
    if (typeof window._formatoBs === 'function') return window._formatoBs(v);
    return 'Bs. ' + v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function _usuarioActualPf() {
    const candidatos = [
      window.usuarioActual,
      window.sesionActual?.usuario,
      window.sesionActual,
      window.usuarioLogueado,
      window.currentUser
    ];

    for (const c of candidatos) {
      if (!c) continue;
      if (typeof c === 'string' && c.trim()) return c.trim();
      if (typeof c === 'object') {
        const n = c.nombre || c.usuario || c.username || c.email || c.correo;
        if (n && String(n).trim()) return String(n).trim();
      }
    }

    try {
      const raw =
        localStorage.getItem('usuario_activo') ||
        localStorage.getItem('sesion_usuario') ||
        sessionStorage.getItem('usuario_activo') ||
        sessionStorage.getItem('sesion_usuario');
      if (raw) {
        if (raw.trim().startsWith('{')) {
          const p = JSON.parse(raw);
          const n = p?.nombre || p?.usuario || p?.username || p?.email || p?.correo;
          if (n && String(n).trim()) return String(n).trim();
        } else if (raw.trim()) {
          return raw.trim();
        }
      }
    } catch (_) {}

    const el = document.getElementById('usuario-logueado-info');
    if (el && el.textContent && el.textContent.trim()) return el.textContent.trim();
    return 'Usuario del sistema';
  }

  function _identificadoresUsuarioPf() {
    const set = new Set();
    const agregar = (val) => {
      if (val == null) return;
      const s = String(val).trim().toLowerCase();
      if (s) set.add(s);
    };

    const fuentes = [
      _usuarioActualPf(),
      window.usuarioActual,
      window.sesionActual,
      window.usuarioLogueado,
      window.currentUser
    ];

    for (const f of fuentes) {
      if (!f) continue;
      if (typeof f === 'string') {
        agregar(f);
      } else if (typeof f === 'object') {
        for (const k of ['id', 'usuario', 'username', 'user', 'nombre_usuario', 'email', 'correo', 'nombre']) {
          agregar(f[k]);
        }
      }
    }

    return Array.from(set);
  }

  function _facturaPerteneceAUsuarioPf(fac) {
    const ids = _identificadoresUsuarioPf();
    if (ids.length === 0) return true;

    const campos = [
      fac?.creado_por,
      fac?.usuario,
      fac?.usuario_nombre,
      fac?.vendedor,
      fac?.vendedor_nombre,
      fac?.aprobado_por,
      fac?.created_by,
      fac?.user_id,
      fac?.usuario_id
    ]
      .filter(v => v != null && String(v).trim() !== '')
      .map(v => String(v).trim().toLowerCase());

    if (campos.length === 0) return true;
    return campos.some(c => ids.some(id => c === id || c.includes(`(${id})`) || id.includes(c)));
  }

  function _fechaLocalIsoHoyPf() {
    const ahora = new Date();
    const y = ahora.getFullYear();
    const m = String(ahora.getMonth() + 1).padStart(2, '0');
    const d = String(ahora.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function _extraerFechaIsoPf(raw) {
    if (!raw) return '';
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      return raw.trim();
    }
    const dt = raw instanceof Date ? raw : new Date(raw);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return String(raw).slice(0, 10);
  }

  function _fechaHoraPf(isoOrDate) {
    if (!isoOrDate) return '—';
    const f = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    if (Number.isNaN(f.getTime())) return String(isoOrDate);
    return f.toLocaleString('es-VE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function _obtenerTasaActivaPf() {
    if (typeof window.tasaActiva === 'number' && window.tasaActiva > 0) return window.tasaActiva;
    if (typeof window.tasaDia === 'number' && window.tasaDia > 0) return window.tasaDia;

    const txtHeader = document.getElementById('tasa-activa-header')?.textContent || '';
    const match = txtHeader.match(/([\d.,]+)\s*$/);
    if (match && match[1]) {
      const limpio = match[1].replace(/\./g, '').replace(',', '.');
      const val = parseFloat(limpio);
      if (!Number.isNaN(val) && val > 0) return val;
    }
    return 1;
  }

  function _etiquetaEscalaPf(tipo) {
    const t = String(tipo || 'normal').trim().toLowerCase();
    if (t === 'mayorista') return 'Mayorista';
    if (t === 'distribuidor') return 'Distribuidor';
    return 'Normal';
  }

  function _precioProductoPorEscalaPf(prod, tipoCliente) {
    const tipo = String(tipoCliente || 'normal').trim().toLowerCase();
    const base = Number(
      prod?.precio_venta_normal ??
      prod?.precio_usd ??
      prod?.precio_normal_usd ??
      prod?.precio_venta_usd ??
      prod?.precio ??
      0
    );

    if (tipo === 'distribuidor') {
      const pDist = Number(prod?.precio_venta_distribuidora ?? prod?.precio_distribuidor_usd ?? prod?.precio_dist_usd ?? 0);
      return pDist > 0 ? pDist : base;
    }
    if (tipo === 'mayorista') {
      const pMay = Number(prod?.precio_venta_mayorista ?? prod?.precio_mayorista_usd ?? prod?.precio_may_usd ?? 0);
      return pMay > 0 ? pMay : base;
    }
    return base;
  }

  function _nombreProductoPf(prod) {
    return String(prod?.nombre || prod?.descripcion || prod?.titulo || prod?.codigo_sku || prod?.sku || 'Producto').trim();
  }

  function _skuProductoPf(prod) {
    return String(prod?.codigo_sku || prod?.sku || prod?.codigo || prod?.id || '').trim();
  }

  function _rifClientePf(cli) {
    return cli?.rif_cedula || cli?.rif || cli?.cedula || null;
  }

  function _normalizarTextoCatPf(str) {
    return String(str ?? '').trim().replace(/\s+/g, ' ');
  }

  function _categoriaProductoPf(prod) {
    if (!prod || typeof prod !== 'object') return 'Sin Categoría';

    const catId = prod.categoria_id ?? prod.id_categoria ?? prod.category_id;
    if (catId !== undefined && catId !== null && String(catId).trim() !== '') {
      const desdeMapa = pfState.mapaCategorias[String(catId)];
      if (_normalizarTextoCatPf(desdeMapa)) {
        return _normalizarTextoCatPf(desdeMapa);
      }
    }

    if (prod.categoria && typeof prod.categoria === 'object') {
      const subNom = prod.categoria.nombre || prod.categoria.titulo || prod.categoria.descripcion;
      if (_normalizarTextoCatPf(subNom)) return _normalizarTextoCatPf(subNom);
    }

    const candidatos = [
      prod.categoria_nombre,
      prod.nombre_categoria,
      prod.categoria,
      prod.linea,
      prod.familia,
      prod.grupo,
      prod.marca,
      prod.subcategoria,
      prod.tipo
    ];

    for (const val of candidatos) {
      if (typeof val === 'string') {
        const limpio = _normalizarTextoCatPf(val);
        if (limpio && limpio.toLowerCase() !== 'sin categoria' && limpio.toLowerCase() !== 'sin categoría') {
          return limpio;
        }
      }
    }

    return 'Sin Categoría';
  }

  function _campoStockProductoPf(prod) {
    if (!prod || typeof prod !== 'object') return 'stock';
    const campos = [
      'stock',
      'existencia',
      'cantidad',
      'stock_actual',
      'unidades_disponibles',
      'disponible',
      'almacen',
      'stock_almacen',
      'existencias',
      'stock_inicial'
    ];
    for (const c of campos) {
      if (prod[c] !== undefined && prod[c] !== null && prod[c] !== '' && !Number.isNaN(Number(prod[c]))) {
        return c;
      }
    }
    return 'stock';
  }

  function _stockProductoPf(prod) {
    const campo = _campoStockProductoPf(prod);
    return Number(prod?.[campo] ?? 0);
  }

  function _loteFefoProductoPf(prod) {
    return String(prod?.lote_fefo || prod?.fefo || prod?.lote || _stockProductoPf(prod) || '—').trim();
  }

  function _siglaProductoPf(prod) {
    const sku = _skuProductoPf(prod).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (sku.length >= 2) return sku.slice(0, 3);
    const nom = _nombreProductoPf(prod).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return nom.slice(0, 2) || 'PR';
  }

  function _esFlagVerdaderoPf(val) {
    if (val === true || val === 1) return true;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      return s === 'true' || s === '1' || s === 'si' || s === 'sí' || s === 'yes';
    }
    return false;
  }

  function _casilleroIdDeObjetoPf(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const raw = obj.casillero_id ?? obj.id_casillero ?? null;
    if (raw === undefined || raw === null || String(raw).trim() === '') return null;
    return raw;
  }

  function _casillerosPorUnidadDeObjetoPf(obj) {
    if (!obj || typeof obj !== 'object') return 0;

    const camposFactor = [
      'casilleros_por_unidad',
      'casillero_por_unidad',
      'envases_por_unidad',
      'vacios_por_unidad',
      'factor_casillero',
      'cant_casilleros',
      'cantidad_casilleros',
      'casilleros',
      'envases',
      'vacios'
    ];

    for (const campo of camposFactor) {
      const raw = obj[campo];
      if (raw !== undefined && raw !== null && raw !== '' && !Number.isNaN(Number(raw))) {
        const num = Number(raw);
        if (num > 0) return num;
      }
    }

    const casId = _casilleroIdDeObjetoPf(obj);
    if (casId !== null) {
      const infoCas = pfState.mapaCasilleros[String(casId)];
      const factorTabla = Number(infoCas?.casilleros_por_unidad ?? infoCas?.factor ?? 1);
      return factorTabla > 0 ? factorTabla : 1;
    }

    const camposFlag = [
      'lleva_casillero',
      'lleva_casilleros',
      'usa_casillero',
      'usa_casilleros',
      'tiene_casillero',
      'tiene_casilleros',
      'con_casillero',
      'con_casilleros',
      'retornable',
      'es_retornable'
    ];

    for (const flag of camposFlag) {
      if (_esFlagVerdaderoPf(obj[flag])) {
        return 1;
      }
    }

    return 0;
  }

  function _calcularCasillerosItemPf(it) {
    const cant = Math.max(0, Number(it?.cantidad || 0));
    if (cant <= 0) return 0;

    const prod = (pfState.catalogoProductos || []).find(p => String(p.id) === String(it?.producto_id));

    if (
      it?.casilleros_total !== undefined &&
      it?.casilleros_total !== null &&
      it?.casilleros_total !== '' &&
      !Number.isNaN(Number(it.casilleros_total))
    ) {
      return Math.max(0, Math.round(Number(it.casilleros_total)));
    }

    const factorItem = _casillerosPorUnidadDeObjetoPf(it);
    if (factorItem > 0) {
      return Math.max(0, Math.round(cant * factorItem));
    }

    const factorProd = _casillerosPorUnidadDeObjetoPf(prod);
    if (factorProd > 0) {
      return Math.max(0, Math.round(cant * factorProd));
    }

    return 0;
  }

  function _obtenerCasillerosPendientesClientePf(ped) {
    if (
      ped &&
      ped.casilleros_pendientes_previos !== undefined &&
      ped.casilleros_pendientes_previos !== null &&
      ped.casilleros_pendientes_previos !== ''
    ) {
      return Math.max(0, parseInt(ped.casilleros_pendientes_previos, 10) || 0);
    }

    const cli =
      (pfState.catalogoClientes || []).find(c => String(c.id) === String(ped?.cliente_id)) ||
      (pfState.clienteActual && String(pfState.clienteActual.id) === String(ped?.cliente_id) ? pfState.clienteActual : null);

    if (!cli) return 0;

    const camposCliente = [
      'casilleros_pendientes',
      'envases_en_calle',
      'casilleros_en_calle',
      'vacios_pendientes',
      'vacios_en_calle',
      'vacios',
      'casilleros',
      'casillero',
      'envases',
      'saldo_casilleros',
      'saldo_vacios'
    ];

    for (const campo of camposCliente) {
      const val = cli[campo];
      if (val !== undefined && val !== null && val !== '' && !Number.isNaN(Number(val))) {
        return Math.max(0, parseInt(val, 10) || 0);
      }
    }

    return 0;
  }

  function _calcularCasillerosEnDespachoPf(items) {
    const lista = Array.isArray(items) ? items : [];
    let total = 0;
    for (const it of lista) {
      total += _calcularCasillerosItemPf(it);
    }
    return Math.max(0, Math.round(total));
  }

  function _formatearNotaCasillerosPf(pendientePrevio, enDespacho) {
    const pend = Math.max(0, parseInt(pendientePrevio, 10) || 0);
    const desp = Math.max(0, parseInt(enDespacho, 10) || 0);
    const totalPend = pend + desp;
    return `Casillero pendiente: ${pend} · Casillero en este despacho: ${desp} = Total casillero pendiente: ${totalPend}`;
  }

  function _badgeEstadoPedidoPf(estado) {
    const e = String(estado || 'pendiente_facturacion').toLowerCase();
    if (e === 'aprobado_facturado' || e === 'facturado' || e === 'aprobado') {
      return '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Aprobado / Facturado</span>';
    }
    if (e === 'rechazado' || e === 'anulado') {
      return '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Rechazado</span>';
    }
    return '<span class="pf-badge-pendiente">Pendiente Facturación</span>';
  }

  function _badgeEstadoFacturaPf(estado) {
    const e = String(estado || 'emitida').toLowerCase();
    if (e === 'anulada') {
      return '<span class="badge-estado-inactivo" style="font-size:10.5px; padding:2px 7px;">Anulada</span>';
    }
    if (e === 'pagada') {
      return '<span class="badge-estado-activo" style="font-size:10.5px; padding:2px 7px;">Pagada</span>';
    }
    return '<span class="pf-badge-emitida">Emitida / Por Cobrar</span>';
  }

  function obtenerPlantillaPedidosFacturacion() {
    const hoyIso = _fechaLocalIsoHoyPf();
    return `
      <style>
        .pf-shell { border:1px solid #e5e7eb; box-shadow:none; padding:16px 18px; margin-bottom:0; background:#ffffff; border-radius:10px; }
        .pf-subbar-card {
          background:#f8fafc;
          border:1px solid #e2e8f0;
          border-radius:10px;
          padding:10px 14px;
          margin-bottom:14px;
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          flex-wrap:wrap;
        }
        .pf-subnav { display:inline-flex; gap:8px; flex-wrap:wrap; align-items:center; }
        .pf-subbtn {
          appearance:none;
          border:1px solid transparent;
          background:#475569;
          color:#ffffff;
          font-size:13px;
          font-weight:700;
          padding:8px 16px;
          border-radius:8px;
          cursor:pointer;
          transition:background 0.15s ease;
        }
        .pf-subbtn:hover { background:#334155; }
        .pf-subbtn.activo { background:#2563eb; color:#ffffff; }
        .pf-subbtn.activo:hover { background:#1d4ed8; }

        .pf-pos-header {
          display:flex;
          justify-content:space-between;
          align-items:flex-start;
          gap:12px;
          flex-wrap:wrap;
          margin-bottom:14px;
        }
        .pf-pos-grid {
          display:grid;
          grid-template-columns:minmax(310px, 1.05fr) minmax(340px, 1fr);
          gap:16px;
          align-items:start;
        }
        @media (max-width: 960px) {
          .pf-pos-grid { grid-template-columns:1fr; }
        }
        .pf-panel {
          background:#ffffff;
          border:1px solid #e2e8f0;
          border-radius:10px;
          padding:14px;
        }
        .pf-deuda-card {
          background:#fff1f2;
          border:1px solid #fecdd3;
          border-radius:10px;
          padding:12px 14px;
          margin-top:12px;
        }
        .pf-deuda-top {
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:8px;
          flex-wrap:wrap;
        }
        .pf-vigente-pill {
          display:inline-block;
          background:#dcfce7;
          color:#166534;
          border:1px solid #86efac;
          border-radius:8px;
          padding:4px 9px;
          font-size:11.5px;
          font-weight:700;
          margin-top:8px;
        }
        .pf-cat-pills {
          display:flex;
          gap:6px;
          flex-wrap:wrap;
          margin-top:14px;
          margin-bottom:10px;
        }
        .pf-cat-btn {
          appearance:none;
          border:1px solid #e2e8f0;
          background:#f1f5f9;
          color:#334155;
          font-size:12px;
          font-weight:700;
          padding:6px 12px;
          border-radius:999px;
          cursor:pointer;
        }
        .pf-cat-btn.activo {
          background:#d946ef;
          border-color:#d946ef;
          color:#ffffff;
        }
        .pf-sec-label {
          font-size:11px;
          font-weight:800;
          letter-spacing:0.04em;
          color:#64748b;
          text-transform:uppercase;
          margin:12px 0 8px;
        }
        .pf-prod-grid {
          display:grid;
          grid-template-columns:repeat(auto-fill, minmax(150px, 1fr));
          gap:10px;
        }
        .pf-prod-card {
          border:1px solid #e2e8f0;
          border-radius:10px;
          padding:8px;
          background:#ffffff;
          cursor:pointer;
          transition:border-color 0.14s ease, box-shadow 0.14s ease, transform 0.12s ease;
          display:flex;
          flex-direction:column;
          justify-content:space-between;
        }
        .pf-prod-card:hover {
          border-color:#93c5fd;
          box-shadow:0 4px 10px rgba(37,99,235,0.08);
        }
        .pf-prod-card.seleccionado {
          border:2px solid #2563eb;
          box-shadow:0 6px 14px rgba(37,99,235,0.14);
        }
        .pf-prod-meta {
          display:flex;
          justify-content:space-between;
          font-size:10.5px;
          color:#64748b;
          margin-bottom:5px;
        }
        .pf-prod-banner {
          height:44px;
          border-radius:7px;
          background:linear-gradient(135deg, #ede9fe 0%, #e0e7ff 100%);
          color:#4338ca;
          font-weight:800;
          font-size:14px;
          display:flex;
          align-items:center;
          justify-content:center;
          margin-bottom:7px;
        }
        .pf-prod-nombre {
          font-size:12px;
          font-weight:700;
          color:#0f172a;
          line-height:1.25;
          margin-bottom:6px;
        }
        .pf-prod-precio {
          font-size:13px;
          font-weight:800;
          color:#2563eb;
          text-align:center;
          padding-top:4px;
          border-top:1px solid #f1f5f9;
        }
        .pf-sel-box {
          background:#f8fafc;
          border:1px solid #e2e8f0;
          border-radius:10px;
          padding:12px;
          margin-bottom:10px;
        }
        .pf-total-panel {
          background:#f8fafc;
          border:1px solid #e2e8f0;
          border-radius:10px;
          padding:12px 14px;
          margin-top:12px;
        }
        .pf-btn-emitir {
          appearance:none;
          border:none;
          border-radius:8px;
          background:#15803d;
          color:#ffffff;
          font-size:14px;
          font-weight:700;
          padding:11px 16px;
          width:100%;
          cursor:pointer;
          margin-top:10px;
        }
        .pf-btn-emitir:hover { background:#166534; }

        .pf-kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px; margin-bottom:12px; }
        .pf-kpi { background:#f8fafc; border:1px solid #e2e8f0; border-radius:9px; padding:10px 12px; }
        .pf-kpi-lbl { font-size:11px; color:#64748b; display:block; }
        .pf-kpi-val { font-size:16px; font-weight:800; color:#0f172a; margin-top:2px; display:block; }
        .pf-filtros { display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px; }
        .pf-filtros label { font-size:11px; margin-bottom:2px; color:#475569; display:block; }
        .pf-filtros input, .pf-filtros select { padding:5px 8px; font-size:12px; height:31px; }
        .pf-table { font-size:12px; width:100%; border-collapse:collapse; }
        .pf-table th { font-size:11.5px; padding:7px 8px; white-space:nowrap; text-align:left; border-bottom:1px solid #e2e8f0; }
        .pf-table td { padding:6px 8px; line-height:1.28; vertical-align:middle; border-bottom:1px solid #f1f5f9; }
        .pf-mini { font-size:10.5px; color:#64748b; display:block; margin-top:2px; }
        .pf-btn-sm { padding:4px 8px !important; font-size:11px !important; line-height:1.2 !important; white-space:nowrap !important; }
        .pf-actions { display:inline-flex; gap:4px; flex-wrap:nowrap; white-space:nowrap; }
        .pf-actions .btn-accion-admin {
          display:inline-flex !important; align-items:center !important; justify-content:center !important;
          padding:4px 7px !important; font-size:10.5px !important; height:24px !important; width:auto !important; min-width:unset !important;
        }
        .pf-badge-pendiente { display:inline-block; background:#fef3c7; color:#92400e; border:1px solid #fcd34d; border-radius:999px; font-weight:700; padding:2px 7px; font-size:10.5px; }
        .pf-badge-emitida { display:inline-block; background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; border-radius:999px; font-weight:700; padding:2px 7px; font-size:10.5px; }
        .pf-totales-box { background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-top:10px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
      </style>

      <div class="card pf-shell">
        <div class="pf-subbar-card">
          <div class="pf-subnav" role="tablist" aria-label="Submódulos de Pedidos y Facturación">
            <button type="button" id="pf-tab-pedidos" class="pf-subbtn ${pfState.subpestanaActiva === 'pedidos' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('pedidos')">
              Pedidos
            </button>
            <button type="button" id="pf-tab-facturacion" class="pf-subbtn ${pfState.subpestanaActiva === 'facturacion' ? 'activo' : ''}" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
              Facturación
            </button>
          </div>

          <div style="font-size:12px; color:#475569;">
            <strong>Vendedor / Usuario:</strong> ${_escaparPf(_usuarioActualPf())} ·
            <strong>Tasa:</strong> ${_bsPf(_obtenerTasaActivaPf(), 4)}
          </div>
        </div>

        <div id="pf-msg" class="ok-msg"></div>

        <!-- SUBMENÚ 1: PEDIDOS -->
        <div id="pf-vista-pedidos" style="display:${pfState.subpestanaActiva === 'pedidos' ? 'block' : 'none'};">
          <div class="pf-pos-header">
            <div>
              <h4 style="margin:0; font-size:17px; color:#0f172a;">Carga Interactiva de Pedido · Vendedor a Facturación</h4>
              <small style="color:#64748b; font-size:12px;">
                Usuario tomando pedido: <strong>${_escaparPf(_usuarioActualPf())}</strong> · Toca un producto para seleccionarlo y sumarlo rápido al pedido.
              </small>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn-accion-admin btn-primary-admin" style="padding:7px 12px;" onclick="irACrearClienteDesdePedidoPf()">
                + Agregar Nuevo Cliente
              </button>
              <button type="button" class="btn-accion-admin" style="background:#c2410c; color:#ffffff; padding:7px 12px;" onclick="cambiarSubpestanaPedidosFacturacion('facturacion')">
                Ir a Facturación
              </button>
            </div>
          </div>

          <div class="pf-pos-grid">
            <div class="pf-panel">
              <div>
                <label for="pf-pos-cliente">Cliente</label>
                <select id="pf-pos-cliente" onchange="seleccionarClientePosPf()">
                  <option value="">Selecciona un cliente...</option>
                </select>
              </div>

              <div style="margin-top:8px;">
                <label for="pf-pos-condicion">Condición</label>
                <select id="pf-pos-condicion" onchange="renderizarResumenClientePosPf()">
                  <option value="Crédito">Crédito</option>
                  <option value="Contado">Contado</option>
                </select>
              </div>

              <div id="pf-pos-tarjeta-cliente" class="pf-deuda-card">
                Selecciona un cliente para consultar su deuda pendiente, crédito y envases en calle.
              </div>

              <div id="pf-pos-categorias" class="pf-cat-pills"></div>

              <div style="display:flex; gap:8px; align-items:center;">
                <input id="pf-pos-buscar" type="text" placeholder="Buscar productos por nombre o SKU..." oninput="renderizarCatalogoProductosPosPf()" />
                <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:34px;" onclick="limpiarBusquedaPosPf()">
                  Limpiar
                </button>
              </div>

              <div class="pf-sec-label">RECIENTES</div>
              <div id="pf-pos-recientes" class="pf-prod-grid"></div>

              <div id="pf-pos-titulo-todos" class="pf-sec-label">PRODUCTOS</div>
              <div id="pf-pos-todos" class="pf-prod-grid"></div>
            </div>

            <div class="pf-panel">
              <div id="pf-pos-sel-box" class="pf-sel-box">
                <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
                <div style="font-size:13px; color:#64748b; margin-top:6px;">Toca un cuadrito de producto para cargarlo aquí.</div>
              </div>

              <div id="pf-pos-envase-hint" style="font-size:11.5px; color:#64748b; margin-bottom:8px;"></div>

              <div style="overflow-x:auto;">
                <table class="pf-table">
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>FEFO</th>
                      <th>CANT.</th>
                      <th>PRECIO</th>
                      <th>SUBTOTAL</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody id="pf-pos-items-tbody">
                    <tr><td colspan="6">Aún no hay productos añadidos al pedido.</td></tr>
                  </tbody>
                </table>
              </div>

              <div id="pf-pos-resumen-casilleros" style="margin-top:8px; padding:8px 10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; font-size:12px; font-weight:700; color:#1e3a8a;">
                Casillero pendiente: 0 · Casillero en este despacho: 0 = Total casillero pendiente: 0
              </div>

              <div style="margin-top:10px;">
                <label for="pf-pos-obs">Observaciones del Vendedor</label>
                <input id="pf-pos-obs" type="text" placeholder="Ej: Revisar envases en calle, entregar temprano..." />
              </div>

              <div class="pf-total-panel">
                <div style="font-size:11.5px; font-weight:800; color:#64748b; text-transform:uppercase;">TOTAL PEDIDO</div>
                <div id="pf-pos-total-display" style="font-size:20px; font-weight:800; color:#0f172a; margin-top:4px;">
                  $ 0.00 · Bs. 0,0000
                </div>
              </div>

              <button type="button" class="pf-btn-emitir" onclick="enviarPedidoPosAFacturacion()">
                Enviar Pedido a Facturación
              </button>
            </div>
          </div>

          <div style="margin-top:22px; padding-top:16px; border-top:1px solid #e2e8f0;">
            <div class="pf-kpis">
              <div class="pf-kpi">
                <span class="pf-kpi-lbl">Pedidos Registrados</span>
                <span id="pf-kpi-ped-total" class="pf-kpi-val">0</span>
              </div>
              <div class="pf-kpi">
                <span class="pf-kpi-lbl">Pendientes por Facturar</span>
                <span id="pf-kpi-ped-pend" class="pf-kpi-val" style="color:#b45309;">0</span>
              </div>
              <div class="pf-kpi">
                <span class="pf-kpi-lbl">Monto Pendiente (USD)</span>
                <span id="pf-kpi-ped-monto" class="pf-kpi-val">$0.00</span>
              </div>
              <div class="pf-kpi">
                <span class="pf-kpi-lbl">Aprobados a Factura</span>
                <span id="pf-kpi-ped-aprob" class="pf-kpi-val" style="color:#15803d;">0</span>
              </div>
            </div>

            <div class="pf-filtros">
              <div style="flex:1 1 180px; min-width:140px;">
                <label for="pf-filtro-ped-texto">Buscar N° Pedido / Cliente / Vendedor</label>
                <input id="pf-filtro-ped-texto" type="text" placeholder="Ej: PED-0001, Bodegón, vendedor..." oninput="renderizarTablaPedidosPf()" />
              </div>
              <div style="flex:0 0 175px; min-width:140px;">
                <label for="pf-filtro-ped-estado">Estado del Pedido</label>
                <select id="pf-filtro-ped-estado" onchange="renderizarTablaPedidosPf()">
                  <option value="">Todos</option>
                  <option value="pendiente_facturacion">Pendiente Facturación</option>
                  <option value="aprobado_facturado">Aprobado / Facturado</option>
                  <option value="rechazado">Rechazado</option>
                </select>
              </div>
              <div>
                <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="limpiarFiltrosPedidosPf()">
                  Limpiar
                </button>
              </div>
            </div>

            <div style="overflow-x:auto;">
              <table class="pf-table">
                <thead>
                  <tr>
                    <th>N° Pedido / Fecha</th>
                    <th>Cliente / Lista</th>
                    <th>Vendedor</th>
                    <th>Ítems</th>
                    <th style="text-align:right;">Total USD</th>
                    <th style="text-align:right;">Total Bs.</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody id="pf-tabla-pedidos">
                  <tr><td colspan="8">Cargando pedidos desde SQL...</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- SUBMENÚ 2: FACTURACIÓN -->
        <div id="pf-vista-facturacion" style="display:${pfState.subpestanaActiva === 'facturacion' ? 'block' : 'none'};">
          <div class="pf-kpis">
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Por Evaluar / Aprobar</span>
              <span id="pf-kpi-fac-cola" class="pf-kpi-val" style="color:#b45309;">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Facturas Emitidas</span>
              <span id="pf-kpi-fac-emitidas" class="pf-kpi-val" style="color:#0369a1;">0</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Total Facturado (USD)</span>
              <span id="pf-kpi-fac-usd" class="pf-kpi-val" style="color:#15803d;">$0.00</span>
            </div>
            <div class="pf-kpi">
              <span class="pf-kpi-lbl">Total Facturado (Bs.)</span>
              <span id="pf-kpi-fac-bs" class="pf-kpi-val">Bs. 0,00</span>
            </div>
          </div>

          <div style="font-weight:700; margin-bottom:6px; color:#0f172a; font-size:13px;">
            Pedidos Enviados por Vendedores (Evaluar, Modificar o Aprobar en Administración)
          </div>
          <div style="overflow-x:auto; margin-bottom:16px;">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>N° Pedido / Fecha</th>
                  <th>Cliente / Lista</th>
                  <th>Vendedor</th>
                  <th>Ítems</th>
                  <th style="text-align:right;">Total USD</th>
                  <th style="text-align:right;">Total Bs.</th>
                  <th>Acciones de Evaluación</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-cola-facturacion">
                <tr><td colspan="7">Cargando cola de facturación...</td></tr>
              </tbody>
            </table>
          </div>

          <div style="font-weight:700; margin-bottom:6px; color:#0f172a; font-size:13px;">
            Facturas Generadas en SQL
          </div>

          <div class="pf-filtros">
            <div style="flex:1 1 170px; min-width:140px;">
              <label for="pf-filtro-fac-texto">Buscar N° Factura / Cliente</label>
              <input id="pf-filtro-fac-texto" type="text" placeholder="Ej: FAC-0020, hector2..." oninput="renderizarTablaFacturasPf()" />
            </div>
            <div style="flex:0 0 140px; min-width:125px;">
              <label for="pf-filtro-fac-desde">Desde</label>
              <input id="pf-filtro-fac-desde" type="date" value="${hoyIso}" onchange="renderizarTablaFacturasPf()" />
            </div>
            <div style="flex:0 0 140px; min-width:125px;">
              <label for="pf-filtro-fac-hasta">Hasta</label>
              <input id="pf-filtro-fac-hasta" type="date" value="${hoyIso}" onchange="renderizarTablaFacturasPf()" />
            </div>
            <div style="display:flex; align-items:center; gap:6px; height:31px; padding:0 4px;">
              <input id="pf-filtro-fac-solo-mio" type="checkbox" checked onchange="renderizarTablaFacturasPf()" />
              <label for="pf-filtro-fac-solo-mio" style="font-size:12px; color:#0f172a; margin:0; cursor:pointer;">Solo mi usuario</label>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="filtrarFacturasHoyPf()">
                Hoy
              </button>
              <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" style="height:31px;" onclick="verTodasFechasFacturasPf()">
                Todas las fechas
              </button>
            </div>
          </div>

          <div style="overflow-x:auto;">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>N° Factura / Fecha</th>
                  <th>Pedido Ref.</th>
                  <th>Cliente</th>
                  <th>Aprobado por</th>
                  <th style="text-align:right;">Total USD</th>
                  <th style="text-align:right;">Total Bs.</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody id="pf-tabla-facturas">
                <tr><td colspan="8">Cargando facturas emitidas...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- MODAL EVALUACIÓN / MODIFICACIÓN / APROBACIÓN EN FACTURACIÓN -->
      <div id="pf-modal-evaluar-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
        <div class="card" style="width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
            <div>
              <h4 id="pf-titulo-evaluar" style="margin:0; font-size:17px;">Evaluar Pedido en Facturación</h4>
              <p id="pf-subtitulo-evaluar" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
            </div>
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalEvaluarPedidoPf()">Cerrar</button>
          </div>

          <div id="pf-eval-info-cliente" style="margin-top:10px; font-size:12px; color:#334155;"></div>

          <div style="overflow-x:auto; margin-top:10px;">
            <table class="pf-table">
              <thead>
                <tr>
                  <th>SKU / Producto</th>
                  <th style="text-align:right;">Cant.</th>
                  <th style="text-align:right;">Precio USD</th>
                  <th style="text-align:right;">Subtotal USD</th>
                  <th style="text-align:right;">Casilleros</th>
                </tr>
              </thead>
              <tbody id="pf-eval-items-tbody"></tbody>
            </table>
          </div>

          <div class="pf-totales-box">
            <div id="pf-eval-casilleros-nota" style="font-size:12px; font-weight:700; color:#1e3a8a;"></div>
            <div id="pf-eval-totales-monto" style="font-size:15px; font-weight:800; color:#0f172a;"></div>
          </div>

          <div style="margin-top:12px; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="rechazarPedidoEvaluacionPf()">Rechazar Pedido</button>
            <button type="button" class="btn-accion-admin btn-activar-usr pf-btn-sm" onclick="aprobarYFacturarPedidoPf()">Aprobar y Emitir Factura</button>
          </div>
        </div>
      </div>

      <!-- MODAL DETALLE DE FACTURA -->
      <div id="pf-modal-factura-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
        <div class="card" style="width:100%; max-width:780px; max-height:90vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
            <div>
              <h4 id="pf-titulo-factura-det" style="margin:0; font-size:17px;">Detalle de Factura</h4>
              <p id="pf-subtitulo-factura-det" style="margin:3px 0 0; font-size:12px; color:#64748b;"></p>
            </div>
            <button type="button" class="btn-accion-admin btn-secundario-admin pf-btn-sm" onclick="cerrarModalDetalleFacturaPf()">Cerrar</button>
          </div>
          <div id="pf-cuerpo-factura-det" style="margin-top:12px; font-size:12.5px;"></div>
        </div>
      </div>
    `;
  }

  function cambiarSubpestanaPedidosFacturacion(sub) {
    pfState.subpestanaActiva = sub === 'facturacion' ? 'facturacion' : 'pedidos';
    const tabPed = document.getElementById('pf-tab-pedidos');
    const tabFac = document.getElementById('pf-tab-facturacion');
    const visPed = document.getElementById('pf-vista-pedidos');
    const visFac = document.getElementById('pf-vista-facturacion');

    if (tabPed) tabPed.classList.toggle('activo', pfState.subpestanaActiva === 'pedidos');
    if (tabFac) tabFac.classList.toggle('activo', pfState.subpestanaActiva === 'facturacion');
    if (visPed) visPed.style.display = pfState.subpestanaActiva === 'pedidos' ? 'block' : 'none';
    if (visFac) visFac.style.display = pfState.subpestanaActiva === 'facturacion' ? 'block' : 'none';

    if (pfState.subpestanaActiva === 'facturacion') {
      const elDesde = document.getElementById('pf-filtro-fac-desde');
      const elHasta = document.getElementById('pf-filtro-fac-hasta');
      const hoy = _fechaLocalIsoHoyPf();
      if (elDesde && elHasta && !elDesde.dataset.initHoy && !elHasta.dataset.initHoy) {
        elDesde.value = hoy;
        elHasta.value = hoy;
        elDesde.dataset.initHoy = '1';
        elHasta.dataset.initHoy = '1';
      }
      renderizarColaFacturacionPf();
      renderizarTablaFacturasPf();
    } else {
      renderizarTablaPedidosPf();
    }
  }

  function irACrearClienteDesdePedidoPf() {
    if (typeof window.cambiarPestana === 'function') {
      window.cambiarPestana('clientes');
    }
  }

  function seleccionarClientePosPf() {
    const sel = document.getElementById('pf-pos-cliente');
    const idVal = sel?.value || '';
    pfState.clienteActual = pfState.catalogoClientes.find(c => String(c.id) === String(idVal)) || null;
    renderizarResumenClientePosPf();
    renderizarCatalogoProductosPosPf();
    renderizarItemsPedidoPosPf();
  }

  function renderizarResumenClientePosPf() {
    const card = document.getElementById('pf-pos-tarjeta-cliente');
    if (!card) return;
    if (!pfState.clienteActual) {
      card.innerHTML = 'Selecciona un cliente para consultar su deuda pendiente, crédito y envases en calle.';
      return;
    }

    const escala = _etiquetaEscalaPf(pfState.clienteActual.tipo_cliente || pfState.clienteActual.lista_precio || 'normal');
    const deudaUsd = Number(pfState.clienteActual.saldo_pendiente_usd ?? pfState.clienteActual.deuda_usd ?? 0);
    const envasesCalle = _obtenerCasillerosPendientesClientePf({ cliente_id: pfState.clienteActual.id });
    const cond = document.getElementById('pf-pos-condicion')?.value || 'Crédito';

    card.innerHTML = `
      <div class="pf-deuda-top">
        <div>
          <strong>${_escaparPf(pfState.clienteActual.nombre || pfState.clienteActual.razon_social || 'Cliente')}</strong>
          <span class="pf-mini">RIF: ${_escaparPf(_rifClientePf(pfState.clienteActual) || '—')} · Lista: <strong>${_escaparPf(escala)}</strong></span>
        </div>
        <div style="text-align:right;">
          <div style="font-size:13px; font-weight:800; color:#be123c;">Deuda: ${_usdPf(deudaUsd)}</div>
          <div class="pf-mini">Casilleros en calle: <strong>${envasesCalle}</strong></div>
        </div>
      </div>
      <div class="pf-vigente-pill">Condición seleccionada: ${_escaparPf(cond)}</div>
    `;
  }

  function limpiarBusquedaPosPf() {
    const inp = document.getElementById('pf-pos-buscar');
    if (inp) inp.value = '';
    pfState.categoriaFiltro = 'Todo';
    renderizarCatalogoProductosPosPf();
  }

  function renderizarCatalogoProductosPosPf() {
    const catWrap = document.getElementById('pf-pos-categorias');
    const recWrap = document.getElementById('pf-pos-recientes');
    const todWrap = document.getElementById('pf-pos-todos');
    if (!recWrap || !todWrap) return;

    const categoriasSet = new Set(['Todo']);
    for (const p of pfState.catalogoProductos) {
      categoriasSet.add(_categoriaProductoPf(p));
    }
    const cats = Array.from(categoriasSet);

    if (catWrap) {
      catWrap.innerHTML = cats.map((c, idx) => `
        <button type="button" class="pf-cat-btn ${pfState.categoriaFiltro === c ? 'activo' : ''}" onclick="window.__pfSetCategoriaIdx(${idx})">
          ${_escaparPf(c)}
        </button>
      `).join('');
      window.__pfCategoriasLista = cats;
    }

    const q = (document.getElementById('pf-pos-buscar')?.value || '').trim().toLowerCase();
    const tipoCli = pfState.clienteActual?.tipo_cliente || pfState.clienteActual?.lista_precio || 'normal';

    const filtrados = pfState.catalogoProductos.filter(p => {
      if (p.activo === false) return false;
      const catOk = pfState.categoriaFiltro === 'Todo' || _categoriaProductoPf(p) === pfState.categoriaFiltro;
      if (!catOk) return false;
      if (!q) return true;
      return _nombreProductoPf(p).toLowerCase().includes(q) || _skuProductoPf(p).toLowerCase().includes(q);
    });

    const pintarTarjeta = (p) => {
      const sel = pfState.productoSeleccionado && String(pfState.productoSeleccionado.id) === String(p.id);
      const precio = _precioProductoPorEscalaPf(p, tipoCli);
      const stock = _stockProductoPf(p);
      const idJs = _escaparJsStrPf(p.id);
      return `
        <div class="pf-prod-card ${sel ? 'seleccionado' : ''}" onclick="seleccionarProductoPosPf('${idJs}')">
          <div class="pf-prod-meta">
            <span>${_escaparPf(_skuProductoPf(p))}</span>
            <span>Stock: ${stock}</span>
          </div>
          <div class="pf-prod-banner">${_escaparPf(_siglaProductoPf(p))}</div>
          <div class="pf-prod-nombre">${_escaparPf(_nombreProductoPf(p))}</div>
          <div class="pf-prod-precio">${_usdPf(precio)}</div>
        </div>
      `;
    };

    recWrap.innerHTML = filtrados.slice(0, 4).map(pintarTarjeta).join('') || '<span class="pf-mini">Sin productos recientes.</span>';
    todWrap.innerHTML = filtrados.map(pintarTarjeta).join('') || '<span class="pf-mini">No hay productos que coincidan.</span>';
  }

  window.__pfSetCategoriaIdx = function (idx) {
    const lista = Array.isArray(window.__pfCategoriasLista) ? window.__pfCategoriasLista : ['Todo'];
    pfState.categoriaFiltro = lista[idx] || 'Todo';
    renderizarCatalogoProductosPosPf();
  };

  function seleccionarProductoPosPf(productoId) {
    const prod = pfState.catalogoProductos.find(p => String(p.id) === String(productoId));
    if (!prod) return;
    pfState.productoSeleccionado = prod;
    renderizarCatalogoProductosPosPf();
    renderizarCajaSeleccionadoPosPf();
  }

  function renderizarCajaSeleccionadoPosPf() {
    const box = document.getElementById('pf-pos-sel-box');
    if (!box) return;
    if (!pfState.productoSeleccionado) {
      box.innerHTML = `
        <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
        <div style="font-size:13px; color:#64748b; margin-top:6px;">Toca un cuadrito de producto para cargarlo aquí.</div>
      `;
      return;
    }

    const tipoCli = pfState.clienteActual?.tipo_cliente || pfState.clienteActual?.lista_precio || 'normal';
    const precio = _precioProductoPorEscalaPf(pfState.productoSeleccionado, tipoCli);
    const stock = _stockProductoPf(pfState.productoSeleccionado);

    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <div style="font-size:11px; font-weight:800; color:#2563eb; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
          <div style="font-size:14px; font-weight:700; color:#0f172a; margin-top:2px;">${_escaparPf(_nombreProductoPf(pfState.productoSeleccionado))}</div>
          <div class="pf-mini">SKU: ${_escaparPf(_skuProductoPf(pfState.productoSeleccionado))} · Stock: ${stock} · Precio: ${_usdPf(precio)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <input id="pf-pos-cant-input" type="number" min="1" step="1" value="1" style="width:72px; padding:5px 8px; font-size:13px;" />
          <button type="button" class="btn-accion-admin btn-primary-admin pf-btn-sm" style="height:32px;" onclick="agregarProductoSeleccionadoAlPedidoPf()">
            + Agregar
          </button>
        </div>
      </div>
    `;
  }

  function agregarProductoSeleccionadoAlPedidoPf() {
    if (!pfState.productoSeleccionado) return;
    const cant = Math.max(1, parseInt(document.getElementById('pf-pos-cant-input')?.value, 10) || 1);
    const tipoCli = pfState.clienteActual?.tipo_cliente || pfState.clienteActual?.lista_precio || 'normal';
    const precioUnit = _precioProductoPorEscalaPf(pfState.productoSeleccionado, tipoCli);
    const pid = pfState.productoSeleccionado.id;

    const existente = pfState.itemsPedido.find(i => String(i.producto_id) === String(pid));
    if (existente) {
      existente.cantidad = Number(existente.cantidad || 0) + cant;
      existente.precio_unitario_usd = precioUnit;
      existente.subtotal_usd = Number((existente.cantidad * precioUnit).toFixed(4));
    } else {
      pfState.itemsPedido.push({
        producto_id: pid,
        sku: _skuProductoPf(pfState.productoSeleccionado),
        nombre: _nombreProductoPf(pfState.productoSeleccionado),
        fefo: _loteFefoProductoPf(pfState.productoSeleccionado),
        cantidad: cant,
        precio_unitario_usd: precioUnit,
        subtotal_usd: Number((cant * precioUnit).toFixed(4))
      });
    }

    renderizarItemsPedidoPosPf();
  }

  function quitarItemPedidoPosPf(index) {
    pfState.itemsPedido.splice(index, 1);
    renderizarItemsPedidoPosPf();
  }

  function renderizarItemsPedidoPosPf() {
    const tbody = document.getElementById('pf-pos-items-tbody');
    const totalEl = document.getElementById('pf-pos-total-display');
    const casEl = document.getElementById('pf-pos-resumen-casilleros');
    if (!tbody) return;

    if (pfState.itemsPedido.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6">Aún no hay productos añadidos al pedido.</td></tr>';
    } else {
      tbody.innerHTML = pfState.itemsPedido.map((it, idx) => {
        const sub = Number(it.cantidad || 0) * Number(it.precio_unitario_usd || 0);
        return `
          <tr>
            <td><strong>${_escaparPf(it.sku)}</strong></td>
            <td>${_escaparPf(it.fefo || '—')}</td>
            <td>${Number(it.cantidad || 0)}</td>
            <td>${_usdPf(it.precio_unitario_usd)}</td>
            <td><strong>${_usdPf(sub)}</strong></td>
            <td><button type="button" class="btn-accion-admin btn-eliminar-usr pf-btn-sm" onclick="quitarItemPedidoPosPf(${idx})">✕</button></td>
          </tr>
        `;
      }).join('');
    }

    const totalUsd = pfState.itemsPedido.reduce((acc, it) => acc + Number(it.cantidad || 0) * Number(it.precio_unitario_usd || 0), 0);
    const tasa = _obtenerTasaActivaPf();
    const totalBs = totalUsd * tasa;
    if (totalEl) totalEl.textContent = `${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`;

    const pendPrev = _obtenerCasillerosPendientesClientePf({ cliente_id: pfState.clienteActual?.id });
    const despAct = _calcularCasillerosEnDespachoPf(pfState.itemsPedido);
    if (casEl) casEl.textContent = _formatearNotaCasillerosPf(pendPrev, despAct);
  }

  async function enviarPedidoPosAFacturacion() {
    if (!pfState.clienteActual) {
      alert('Selecciona un cliente antes de enviar el pedido.');
      return;
    }
    if (!Array.isArray(pfState.itemsPedido) || pfState.itemsPedido.length === 0) {
      alert('Agrega al menos un producto al pedido.');
      return;
    }

    const clienteDb = _clienteDbPf();
    if (!clienteDb) {
      alert('No se encontró la conexión activa de base de datos.');
      return;
    }

    const totalUsd = Number(
      pfState.itemsPedido.reduce((acc, it) => acc + Number(it.cantidad || 0) * Number(it.precio_unitario_usd || 0), 0).toFixed(4)
    );
    const tasa = _obtenerTasaActivaPf();
    const totalBs = Number((totalUsd * tasa).toFixed(4));
    const usuario = _usuarioActualPf();
    const condicion = document.getElementById('pf-pos-condicion')?.value || 'Crédito';
    const obs = (document.getElementById('pf-pos-obs')?.value || '').trim() || null;
    const listaPrecio = pfState.clienteActual.tipo_cliente || pfState.clienteActual.lista_precio || 'normal';

    const numeroPedido = `PED-${String((pfState.pedidosCache.length || 0) + 1).padStart(4, '0')}`;

    const { error } = await clienteDb.from('pedidos').insert({
      numero_pedido: numeroPedido,
      cliente_id: pfState.clienteActual.id,
      cliente_nombre: pfState.clienteActual.nombre || pfState.clienteActual.razon_social || 'Cliente',
      lista_precio: listaPrecio,
      condicion_pago: condicion,
      vendedor: usuario,
      creado_por: usuario,
      items: pfState.itemsPedido,
      total_usd: totalUsd,
      total_bs: totalBs,
      observaciones: obs,
      estado: 'pendiente_facturacion'
    });

    if (error) {
      alert('Error guardando pedido en SQL: ' + error.message);
      return;
    }

    pfState.itemsPedido = [];
    const obsEl = document.getElementById('pf-pos-obs');
    if (obsEl) obsEl.value = '';
    renderizarItemsPedidoPosPf();

    const msg = document.getElementById('pf-msg');
    if (msg) msg.textContent = `Pedido ${numeroPedido} enviado a Facturación.`;

    await cargarPedidosFacturacion();
  }

  function limpiarFiltrosPedidosPf() {
    const txt = document.getElementById('pf-filtro-ped-texto');
    const est = document.getElementById('pf-filtro-ped-estado');
    if (txt) txt.value = '';
    if (est) est.value = '';
    renderizarTablaPedidosPf();
  }

  function _itemsDesdePedidoPf(ped) {
    if (Array.isArray(ped?.items)) return ped.items;
    if (typeof ped?.items === 'string') {
      try {
        const parsed = JSON.parse(ped.items);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }
    return [];
  }

  function renderizarTablaPedidosPf() {
    const tbody = document.getElementById('pf-tabla-pedidos');
    if (!tbody) return;

    const q = (document.getElementById('pf-filtro-ped-texto')?.value || '').trim().toLowerCase();
    const est = (document.getElementById('pf-filtro-ped-estado')?.value || '').trim().toLowerCase();

    let pendCnt = 0;
    let pendMonto = 0;
    let aprobCnt = 0;

    for (const p of pfState.pedidosCache) {
      const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
      const m = Number(p.total_usd || 0);
      if (e === 'pendiente_facturacion' || e === 'pendiente') {
        pendCnt++;
        pendMonto += m;
      } else if (e === 'aprobado_facturado' || e === 'facturado' || e === 'aprobado') {
        aprobCnt++;
      }
    }

    const elTot = document.getElementById('pf-kpi-ped-total');
    const elPend = document.getElementById('pf-kpi-ped-pend');
    const elMonto = document.getElementById('pf-kpi-ped-monto');
    const elAprob = document.getElementById('pf-kpi-ped-aprob');
    if (elTot) elTot.textContent = String(pfState.pedidosCache.length);
    if (elPend) elPend.textContent = String(pendCnt);
    if (elMonto) elMonto.textContent = _usdPf(pendMonto);
    if (elAprob) elAprob.textContent = String(aprobCnt);

    const filtrados = pfState.pedidosCache.filter(p => {
      const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
      if (est && e !== est) return false;
      if (!q) return true;
      const nro = String(p.numero_pedido || p.id || '').toLowerCase();
      const cli = String(p.cliente_nombre || '').toLowerCase();
      const ven = String(p.vendedor || p.creado_por || '').toLowerCase();
      return nro.includes(q) || cli.includes(q) || ven.includes(q);
    });

    if (filtrados.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8">No hay pedidos registrados.</td></tr>';
      return;
    }

    tbody.innerHTML = filtrados.map(p => {
      const idJs = _escaparJsStrPf(p.id);
      const items = _itemsDesdePedidoPf(p);
      const undTot = items.reduce((a, b) => a + Number(b.cantidad || 0), 0);
      const fechaTxt = _fechaHoraPf(p.fecha_creacion || p.created_at || p.fecha);
      const nro = p.numero_pedido || `PED-${p.id}`;
      const vend = p.vendedor || p.creado_por || '—';
      const lista = _etiquetaEscalaPf(p.lista_precio || 'normal');
      const totalUsd = Number(p.total_usd || 0);
      const totalBs = Number(p.total_bs || 0);

      return `
        <tr>
          <td><strong>${_escaparPf(nro)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
          <td><strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong><span class="pf-mini">Lista: ${_escaparPf(lista)}</span></td>
          <td>${_escaparPf(vend)}</td>
          <td><strong>${undTot}</strong><span class="pf-mini">${items.length} renglón(es)</span></td>
          <td style="text-align:right;"><strong>${_usdPf(totalUsd)}</strong></td>
          <td style="text-align:right;">${_bsPf(totalBs, 2)}</td>
          <td>${_badgeEstadoPedidoPf(p.estado)}</td>
          <td>
            <div class="pf-actions">
              <button type="button" class="btn-accion-admin btn-editar-usr" onclick="abrirModalEvaluarPedidoPf('${idJs}')">Revisar</button>
              <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarPedidoPf('${idJs}')">Borrar</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function eliminarPedidoPf(pedidoId) {
    if (!confirm('¿Eliminar este pedido de SQL?')) return;
    const clienteDb = _clienteDbPf();
    if (!clienteDb) return;
    const { error } = await clienteDb.from('pedidos').delete().eq('id', pedidoId);
    if (error) {
      alert('Error eliminando pedido: ' + error.message);
      return;
    }
    await cargarPedidosFacturacion();
  }

  function renderizarColaFacturacionPf() {
    const tbody = document.getElementById('pf-tabla-cola-facturacion');
    const elCola = document.getElementById('pf-kpi-fac-cola');
    if (!tbody) return;

    const cola = pfState.pedidosCache.filter(p => {
      const e = String(p.estado || 'pendiente_facturacion').toLowerCase();
      return e === 'pendiente_facturacion' || e === 'pendiente';
    });

    if (elCola) elCola.textContent = String(cola.length);

    if (cola.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No hay pedidos pendientes por evaluar en facturación.</td></tr>';
      return;
    }

    tbody.innerHTML = cola.map(p => {
      const idJs = _escaparJsStrPf(p.id);
      const items = _itemsDesdePedidoPf(p);
      const undTot = items.reduce((a, b) => a + Number(b.cantidad || 0), 0);
      const fechaTxt = _fechaHoraPf(p.fecha_creacion || p.created_at || p.fecha);
      const nro = p.numero_pedido || `PED-${p.id}`;
      const vend = p.vendedor || p.creado_por || '—';
      const lista = _etiquetaEscalaPf(p.lista_precio || 'normal');
      const totalUsd = Number(p.total_usd || 0);
      const totalBs = Number(p.total_bs || 0);

      return `
        <tr>
          <td><strong>${_escaparPf(nro)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
          <td><strong>${_escaparPf(p.cliente_nombre || 'Cliente')}</strong><span class="pf-mini">Lista: ${_escaparPf(lista)}</span></td>
          <td>${_escaparPf(vend)}</td>
          <td><strong>${undTot}</strong><span class="pf-mini">${items.length} renglón(es)</span></td>
          <td style="text-align:right;"><strong>${_usdPf(totalUsd)}</strong></td>
          <td style="text-align:right;">${_bsPf(totalBs, 2)}</td>
          <td>
            <div class="pf-actions">
              <button type="button" class="btn-accion-admin btn-activar-usr" onclick="abrirModalEvaluarPedidoPf('${idJs}')">Evaluar / Facturar</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function filtrarFacturasHoyPf() {
    const hoy = _fechaLocalIsoHoyPf();
    const elDesde = document.getElementById('pf-filtro-fac-desde');
    const elHasta = document.getElementById('pf-filtro-fac-hasta');
    const elSoloMio = document.getElementById('pf-filtro-fac-solo-mio');
    if (elDesde) elDesde.value = hoy;
    if (elHasta) elHasta.value = hoy;
    if (elSoloMio) elSoloMio.checked = true;
    renderizarTablaFacturasPf();
  }

  function verTodasFechasFacturasPf() {
    const elDesde = document.getElementById('pf-filtro-fac-desde');
    const elHasta = document.getElementById('pf-filtro-fac-hasta');
    if (elDesde) elDesde.value = '';
    if (elHasta) elHasta.value = '';
    renderizarTablaFacturasPf();
  }

  function renderizarTablaFacturasPf() {
    const tbody = document.getElementById('pf-tabla-facturas');
    if (!tbody) return;

    const q = (document.getElementById('pf-filtro-fac-texto')?.value || '').trim().toLowerCase();
    const desde = (document.getElementById('pf-filtro-fac-desde')?.value || '').trim();
    const hasta = (document.getElementById('pf-filtro-fac-hasta')?.value || '').trim();
    const soloMio = Boolean(document.getElementById('pf-filtro-fac-solo-mio')?.checked);

    const filtradas = pfState.facturasCache.filter(fac => {
      if (soloMio && !_facturaPerteneceAUsuarioPf(fac)) return false;

      const fechaIso = _extraerFechaIsoPf(fac.fecha_emision || fac.fecha_creacion || fac.fecha || fac.created_at);
      if (desde && (!fechaIso || fechaIso < desde)) return false;
      if (hasta && (!fechaIso || fechaIso > hasta)) return false;

      if (!q) return true;
      const nro = String(fac.numero_factura || fac.id || '').toLowerCase();
      const ped = String(fac.numero_pedido || fac.pedido_id || '').toLowerCase();
      const cli = String(fac.cliente_nombre || '').toLowerCase();
      const apr = String(fac.aprobado_por || fac.creado_por || '').toLowerCase();
      return nro.includes(q) || ped.includes(q) || cli.includes(q) || apr.includes(q);
    });

    let emitidasCnt = 0;
    let totalUsd = 0;
    let totalBs = 0;

    for (const f of filtradas) {
      const est = String(f.estado || 'emitida').toLowerCase();
      if (est !== 'anulada') {
        emitidasCnt++;
        totalUsd += Number(f.total_usd || 0);
        totalBs += Number(f.total_bs || 0);
      }
    }

    const elEmit = document.getElementById('pf-kpi-fac-emitidas');
    const elUsd = document.getElementById('pf-kpi-fac-usd');
    const elBs = document.getElementById('pf-kpi-fac-bs');
    if (elEmit) elEmit.textContent = String(emitidasCnt);
    if (elUsd) elUsd.textContent = _usdPf(totalUsd);
    if (elBs) elBs.textContent = _bsPf(totalBs, 2);

    if (filtradas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8">No hay facturas emitidas para los filtros seleccionados.</td></tr>';
      return;
    }

    tbody.innerHTML = filtradas.map(fac => {
      const idJs = _escaparJsStrPf(fac.id);
      const nroFac = fac.numero_factura || `FAC-${fac.id}`;
      const fechaTxt = _fechaHoraPf(fac.fecha_emision || fac.fecha_creacion || fac.created_at);
      const pedRef = fac.numero_pedido || (fac.pedido_id ? `PED-${fac.pedido_id}` : '—');
      const aprobadoPor = fac.aprobado_por || fac.creado_por || '—';

      return `
        <tr>
          <td><strong>${_escaparPf(nroFac)}</strong><span class="pf-mini">${_escaparPf(fechaTxt)}</span></td>
          <td>${_escaparPf(pedRef)}</td>
          <td><strong>${_escaparPf(fac.cliente_nombre || 'Cliente')}</strong></td>
          <td>${_escaparPf(aprobadoPor)}</td>
          <td style="text-align:right;"><strong>${_usdPf(fac.total_usd || 0)}</strong></td>
          <td style="text-align:right;">${_bsPf(fac.total_bs || 0, 2)}</td>
          <td>${_badgeEstadoFacturaPf(fac.estado)}</td>
          <td>
            <button type="button" class="btn-accion-admin btn-editar-usr pf-btn-sm" onclick="verDetalleFacturaPf('${idJs}')">Ver</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function abrirModalEvaluarPedidoPf(pedidoId) {
    const ped = pfState.pedidosCache.find(p => String(p.id) === String(pedidoId));
    if (!ped) return;

    pfState.pedidoEditandoFacturacion = ped;
    pfState.itemsEdicionFacturacion = _itemsDesdePedidoPf(ped).map(it => ({ ...it }));

    const overlay = document.getElementById('pf-modal-evaluar-overlay');
    if (!overlay) return;

    document.getElementById('pf-titulo-evaluar').textContent =
      `Evaluar Pedido: ${ped.numero_pedido || `PED-${ped.id}`}`;
    document.getElementById('pf-subtitulo-evaluar').textContent =
      `Vendedor: ${ped.vendedor || ped.creado_por || '—'} · Condición: ${ped.condicion_pago || 'Crédito'}`;

    document.getElementById('pf-eval-info-cliente').innerHTML = `
      <strong>Cliente:</strong> ${_escaparPf(ped.cliente_nombre || 'Cliente')} ·
      <strong>Lista:</strong> ${_escaparPf(_etiquetaEscalaPf(ped.lista_precio || 'normal'))}
      ${ped.observaciones ? `<br><strong>Observaciones:</strong> ${_escaparPf(ped.observaciones)}` : ''}
    `;

    const tbody = document.getElementById('pf-eval-items-tbody');
    tbody.innerHTML = pfState.itemsEdicionFacturacion.map(it => {
      const cant = Number(it.cantidad || 0);
      const pUnit = Number(it.precio_unitario_usd || 0);
      const sub = Number((cant * pUnit).toFixed(4));
      const cas = _calcularCasillerosItemPf(it);
      return `
        <tr>
          <td><strong>${_escaparPf(it.sku || '')}</strong> · ${_escaparPf(it.nombre || '')}</td>
          <td style="text-align:right;">${cant}</td>
          <td style="text-align:right;">${_usdPf(pUnit)}</td>
          <td style="text-align:right;"><strong>${_usdPf(sub)}</strong></td>
          <td style="text-align:right;">${cas}</td>
        </tr>
      `;
    }).join('');

    const totalUsd = pfState.itemsEdicionFacturacion.reduce((a, it) => a + Number(it.cantidad || 0) * Number(it.precio_unitario_usd || 0), 0);
    const tasa = _obtenerTasaActivaPf();
    const totalBs = totalUsd * tasa;

    const pendPrev = _obtenerCasillerosPendientesClientePf(ped);
    const despAct = _calcularCasillerosEnDespachoPf(pfState.itemsEdicionFacturacion);

    document.getElementById('pf-eval-casilleros-nota').textContent = _formatearNotaCasillerosPf(pendPrev, despAct);
    document.getElementById('pf-eval-totales-monto').textContent = `${_usdPf(totalUsd)} · ${_bsPf(totalBs, 4)}`;

    overlay.style.display = 'flex';
  }

  function cerrarModalEvaluarPedidoPf() {
    const overlay = document.getElementById('pf-modal-evaluar-overlay');
    if (overlay) overlay.style.display = 'none';
    pfState.pedidoEditandoFacturacion = null;
    pfState.itemsEdicionFacturacion = [];
  }

  async function rechazarPedidoEvaluacionPf() {
    if (!pfState.pedidoEditandoFacturacion) return;
    if (!confirm('¿Rechazar este pedido?')) return;
    const clienteDb = _clienteDbPf();
    if (!clienteDb) return;

    const { error } = await clienteDb
      .from('pedidos')
      .update({ estado: 'rechazado' })
      .eq('id', pfState.pedidoEditandoFacturacion.id);

    if (error) {
      alert('Error rechazando pedido: ' + error.message);
      return;
    }

    cerrarModalEvaluarPedidoPf();
    await cargarPedidosFacturacion();
  }

  async function _descontarStockProductosFacturaPf(items) {
    const clienteDb = _clienteDbPf();
    if (!clienteDb) return;

    for (const it of items) {
      if (!it?.producto_id) continue;
      const cant = Math.abs(Number(it.cantidad || 0));
      if (cant <= 0) continue;

      const prod = pfState.catalogoProductos.find(p => String(p.id) === String(it.producto_id));
      if (!prod) continue;

      const campoStock = _campoStockProductoPf(prod);
      const stockActual = _stockProductoPf(prod);
      const nuevoStock = Math.max(0, stockActual - cant);

      await clienteDb
        .from('productos')
        .update({ [campoStock]: nuevoStock })
        .eq('id', prod.id);
    }
  }

  async function aprobarYFacturarPedidoPf() {
    if (!pfState.pedidoEditandoFacturacion) return;
    const clienteDb = _clienteDbPf();
    if (!clienteDb) {
      alert('No se encontró la conexión activa de base de datos.');
      return;
    }

    const ped = pfState.pedidoEditandoFacturacion;
    const items = pfState.itemsEdicionFacturacion;
    const totalUsd = Number(
      items.reduce((a, it) => a + Number(it.cantidad || 0) * Number(it.precio_unitario_usd || 0), 0).toFixed(4)
    );
    const tasa = _obtenerTasaActivaPf();
    const totalBs = Number((totalUsd * tasa).toFixed(4));
    const usuario = _usuarioActualPf();
    const numeroFactura = `FAC-${String((pfState.facturasCache.length || 0) + 1).padStart(4, '0')}`;

    const pendPrev = _obtenerCasillerosPendientesClientePf(ped);
    const despAct = _calcularCasillerosEnDespachoPf(items);
    const totalCasPend = pendPrev + despAct;

    const { error: errFac } = await clienteDb.from('facturas').insert({
      numero_factura: numeroFactura,
      pedido_id: ped.id,
      numero_pedido: ped.numero_pedido || null,
      cliente_id: ped.cliente_id ?? null,
      cliente_nombre: ped.cliente_nombre || 'Cliente',
      condicion_pago: ped.condicion_pago || 'Crédito',
      items,
      total_usd: totalUsd,
      total_bs: totalBs,
      saldo_pendiente_usd: totalUsd,
      casilleros_pendientes_previos: pendPrev,
      casilleros_despacho: despAct,
      total_casilleros_pendientes: totalCasPend,
      nota_casilleros: _formatearNotaCasillerosPf(pendPrev, despAct),
      aprobado_por: usuario,
      creado_por: usuario,
      estado: 'emitida',
      fecha_emision: new Date().toISOString()
    });

    if (errFac) {
      alert('Error emitiendo factura en SQL: ' + errFac.message);
      return;
    }

    await _descontarStockProductosFacturaPf(items);

    await clienteDb
      .from('pedidos')
      .update({ estado: 'aprobado_facturado' })
      .eq('id', ped.id);

    cerrarModalEvaluarPedidoPf();
    const msg = document.getElementById('pf-msg');
    if (msg) msg.textContent = `Factura ${numeroFactura} emitida correctamente.`;

    await cargarPedidosFacturacion();
  }

  function verDetalleFacturaPf(facturaId) {
    const fac = pfState.facturasCache.find(f => String(f.id) === String(facturaId));
    if (!fac) return;

    const overlay = document.getElementById('pf-modal-factura-overlay');
    const cuerpo = document.getElementById('pf-cuerpo-factura-det');
    if (!overlay || !cuerpo) return;

    document.getElementById('pf-titulo-factura-det').textContent =
      `Factura: ${fac.numero_factura || `FAC-${fac.id}`}`;
    document.getElementById('pf-subtitulo-factura-det').textContent =
      `Cliente: ${fac.cliente_nombre || 'Cliente'} · Fecha: ${_fechaHoraPf(fac.fecha_emision || fac.created_at)}`;

    const items = Array.isArray(fac.items)
      ? fac.items
      : (typeof fac.items === 'string' ? (() => { try { return JSON.parse(fac.items); } catch (_) { return []; } })() : []);

    cuerpo.innerHTML = `
      <table class="pf-table">
        <thead>
          <tr>
            <th>SKU / Producto</th>
            <th style="text-align:right;">Cant.</th>
            <th style="text-align:right;">Unit. USD</th>
            <th style="text-align:right;">Subtotal USD</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(it => {
            const c = Number(it.cantidad || 0);
            const u = Number(it.precio_unitario_usd || 0);
            const s = Number(it.subtotal_usd ?? c * u);
            return `
              <tr>
                <td><strong>${_escaparPf(it.sku || '')}</strong> · ${_escaparPf(it.nombre || '')}</td>
                <td style="text-align:right;">${c}</td>
                <td style="text-align:right;">${_usdPf(u)}</td>
                <td style="text-align:right;"><strong>${_usdPf(s)}</strong></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
      <div class="pf-totales-box">
        <span><strong>Aprobado por:</strong> ${_escaparPf(fac.aprobado_por || fac.creado_por || '—')}</span>
        <span><strong>Total:</strong> ${_usdPf(fac.total_usd || 0)} · ${_bsPf(fac.total_bs || 0, 2)}</span>
      </div>
    `;

    overlay.style.display = 'flex';
  }

  function cerrarModalDetalleFacturaPf() {
    const overlay = document.getElementById('pf-modal-factura-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  async function _leerTablaSeguraPf(tabla) {
    try {
      const clienteDb = _clienteDbPf();
      if (!clienteDb) return [];
      const { data, error } = await clienteDb.from(tabla).select('*');
      if (error) return [];
      return Array.isArray(data) ? data : [];
    } catch (_) {
      return [];
    }
  }

  async function cargarPedidosFacturacion() {
    try {
      const host = document.getElementById('contenedor-pedidos-facturacion');
      if (host && (!document.getElementById('pf-tabla-pedidos') || !host.contains(document.getElementById('pf-tabla-pedidos')))) {
        host.innerHTML = obtenerPlantillaPedidosFacturacion();
      }

      const [clientes, productos, categorias, casilleros, pedidos, facturas] = await Promise.all([
        _leerTablaSeguraPf('clientes'),
        _leerTablaSeguraPf('productos'),
        _leerTablaSeguraPf('categorias_producto'),
        _leerTablaSeguraPf('casilleros_catalogo'),
        _leerTablaSeguraPf('pedidos'),
        _leerTablaSeguraPf('facturas')
      ]);

      pfState.catalogoClientes = clientes;
      pfState.catalogoProductos = productos;
      pfState.mapaCategorias = {};
      for (const c of categorias) {
        if (c?.id != null) pfState.mapaCategorias[String(c.id)] = c.nombre || c.categoria || '';
      }
      pfState.mapaCasilleros = {};
      for (const cas of casilleros) {
        if (cas?.id != null) pfState.mapaCasilleros[String(cas.id)] = cas;
      }

      pfState.pedidosCache = [...pedidos].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
      pfState.facturasCache = [...facturas].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

      const selCli = document.getElementById('pf-pos-cliente');
      if (selCli) {
        const prev = selCli.value;
        selCli.innerHTML = '<option value="">Selecciona un cliente...</option>' +
          pfState.catalogoClientes.map(c => `<option value="${_escaparPf(c.id)}">${_escaparPf(c.nombre || c.razon_social || `Cliente ${c.id}`)}</option>`).join('');
        if (prev) selCli.value = prev;
      }

      renderizarResumenClientePosPf();
      renderizarCatalogoProductosPosPf();
      renderizarCajaSeleccionadoPosPf();
      renderizarItemsPedidoPosPf();
      renderizarTablaPedidosPf();
      renderizarColaFacturacionPf();
      renderizarTablaFacturasPf();
    } catch (err) {
      console.error('Error en cargarPedidosFacturacion:', err);
    }
  }

  Object.assign(window, {
    obtenerPlantillaPedidosFacturacion,
    cambiarSubpestanaPedidosFacturacion,
    irACrearClienteDesdePedidoPf,
    seleccionarClientePosPf,
    renderizarResumenClientePosPf,
    limpiarBusquedaPosPf,
    renderizarCatalogoProductosPosPf,
    seleccionarProductoPosPf,
    agregarProductoSeleccionadoAlPedidoPf,
    quitarItemPedidoPosPf,
    enviarPedidoPosAFacturacion,
    limpiarFiltrosPedidosPf,
    eliminarPedidoPf,
    filtrarFacturasHoyPf,
    verTodasFechasFacturasPf,
    renderizarTablaFacturasPf,
    abrirModalEvaluarPedidoPf,
    cerrarModalEvaluarPedidoPf,
    rechazarPedidoEvaluacionPf,
    aprobarYFacturarPedidoPf,
    verDetalleFacturaPf,
    cerrarModalDetalleFacturaPf,
    cargarPedidosFacturacion
  });
})();
