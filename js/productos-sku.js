// js/productos-sku.js

const _PALETAS_CATEGORIA_PDF = [
  { bg: '#f8fafc', border: '#3b82f6', badgeBg: '#dbeafe', badgeText: '#1e3a8a', accent: '#1d4ed8' },
  { bg: '#f8fafc', border: '#10b981', badgeBg: '#d1fae5', badgeText: '#064e3b', accent: '#047857' },
  { bg: '#f8fafc', border: '#f59e0b', badgeBg: '#fef3c7', badgeText: '#78350f', accent: '#b45309' },
  { bg: '#f8fafc', border: '#ec4899', badgeBg: '#fce7f3', badgeText: '#831843', accent: '#be185d' },
  { bg: '#f8fafc', border: '#8b5cf6', badgeBg: '#ede9fe', badgeText: '#4c1d95', accent: '#6d28d9' },
  { bg: '#f8fafc', border: '#06b6d4', badgeBg: '#cffafe', badgeText: '#164e63', accent: '#0e7490' },
  { bg: '#f8fafc', border: '#f97316', badgeBg: '#ffedd5', badgeText: '#7c2d12', accent: '#c2410c' },
  { bg: '#f8fafc', border: '#14b8a6', badgeBg: '#ccfbf1', badgeText: '#134e4a', accent: '#0f766e' }
];

const _MAX_IMAGEN_SKU_BYTES = 1.5 * 1024 * 1024; // 1.5 MB máx. para evitar filas pesadas en SQL

let _productosSkuCache = [];
let _categoriasSkuCache = [];
let _casillerosSkuCache = [];
let _historialSkuActual = [];
let _stockHistorialSkuActual = 0;

function _escaparHtmlSku(valor) {
  if (typeof _escapar === 'function') return _escapar(valor);
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _formatearUsdSku(valor) {
  const num = Number(valor || 0);
  if (typeof _formatoUSD === 'function') return _formatoUSD(num);
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

function _formatearBsSku(valor) {
  const num = Number(valor || 0);
  if (typeof _formatoBsLocal === 'function') return _formatoBsLocal(num);
  return 'Bs. ' + num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _obtenerSkuTextoLocal(p) {
  if (!p) return '';
  if (typeof _obtenerSkuProducto === 'function') return _obtenerSkuProducto(p);
  return p.sku || p.codigo_sku || `SKU-${p.id}`;
}

function _obtenerEmpaqueLocal(p) {
  if (!p) return { tipoEmpaque: 'Unidad', unidadesPorCaja: 1 };
  if (typeof _obtenerDatosEmpaqueProducto === 'function') return _obtenerDatosEmpaqueProducto(p);
  const und = Math.max(1, Number(p.unidades_por_caja || 1) || 1);
  const tipo = p.tipo_empaque || (und > 1 ? 'Caja' : 'Unidad');
  return { tipoEmpaque: tipo, unidadesPorCaja: und };
}

function _obtenerStockNumericoSku(p) {
  if (!p) return 0;
  const campos = [
    'stock',
    'existencia',
    'cantidad',
    'stock_actual',
    'unidades_disponibles',
    'disponible',
    'almacen',
    'stock_almacen'
  ];
  for (const c of campos) {
    if (p[c] !== undefined && p[c] !== null && p[c] !== '' && !Number.isNaN(Number(p[c]))) {
      return Number(p[c]);
    }
  }
  return 0;
}

function _obtenerPrecioNormalSku(p) {
  if (!p) return 0;
  const val = p.precio_venta_normal ?? p.precio_usd ?? 0;
  return Number.isFinite(Number(val)) ? Number(val) : 0;
}

function _obtenerPrecioMayoristaSku(p) {
  const base = _obtenerPrecioNormalSku(p);
  if (!p) return base;
  const val = p.precio_venta_mayorista ?? p.precio_mayorista_usd;
  if (val === undefined || val === null || val === '') return base;
  return Number.isFinite(Number(val)) ? Number(val) : base;
}

function _obtenerPrecioDistribuidorSku(p) {
  const base = _obtenerPrecioNormalSku(p);
  if (!p) return base;
  const val = p.precio_venta_distribuidora ?? p.precio_distribuidor_usd;
  if (val === undefined || val === null || val === '') return base;
  return Number.isFinite(Number(val)) ? Number(val) : base;
}

function _resolverCasilleroIdProducto(p) {
  if (!p) return null;
  if (p.casillero_id !== undefined && p.casillero_id !== null && String(p.casillero_id).trim() !== '') {
    return String(p.casillero_id).trim();
  }
  const nombreRef = String(p.tipo_envase_retornable || '').trim().toLowerCase();
  if (nombreRef && Array.isArray(_casillerosSkuCache)) {
    const match = _casillerosSkuCache.find(c =>
      String(c.nombre || '').trim().toLowerCase() === nombreRef ||
      String(c.codigo || '').trim().toLowerCase() === nombreRef
    );
    if (match) return String(match.id);
  }
  return null;
}

function _leerArchivoComoDataUrlSku(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    if (!file.type || !file.type.startsWith('image/')) {
      reject(new Error('Selecciona un archivo de imagen válido (JPG, PNG, WEBP).'));
      return;
    }
    if (file.size > _MAX_IMAGEN_SKU_BYTES) {
      reject(new Error('La imagen supera el límite recomendado de 1.5 MB. Redúcela o comprímela antes de subirla.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });
}

function _obtenerPaletaCategoria(nombreCategoria, indice = 0) {
  const texto = String(nombreCategoria || 'General').trim().toLowerCase();
  let hash = indice;
  for (let i = 0; i < texto.length; i++) {
    hash = ((hash << 5) - hash) + texto.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % _PALETAS_CATEGORIA_PDF.length;
  return _PALETAS_CATEGORIA_PDF[idx];
}

async function _obtenerDatosEmpresaDesdeAdminSql() {
  const candidatosTabla = [
    'configuracion_empresa',
    'empresa_config',
    'datos_empresa',
    'config_empresa',
    'config_empresa_sku'
  ];

  for (const tabla of candidatosTabla) {
    try {
      const { data, error } = await db.from(tabla).select('*').limit(1);
      if (!error && Array.isArray(data) && data.length > 0) {
        const fila = data[0];
        const nombre = fila.nombre_empresa || fila.razon_social || fila.nombre || fila.empresa || '';
        const rif = fila.rif_empresa || fila.rif || fila.documento || '';
        const telefono = fila.telefono_empresa || fila.telefono || fila.contacto || '';
        const direccion = fila.direccion_empresa || fila.direccion || '';
        const logo = fila.logo_url || fila.logo_base64 || fila.logo || fila.imagen_logo || '';

        if (nombre || rif || logo) {
          return {
            nombre: String(nombre || 'Empresa').trim(),
            rif: String(rif || '').trim(),
            telefono: String(telefono || '').trim(),
            direccion: String(direccion || '').trim(),
            logo: String(logo || '').trim()
          };
        }
      }
    } catch (_) {}
  }

  if (typeof configEmpresa !== 'undefined' && configEmpresa && typeof configEmpresa === 'object') {
    return {
      nombre: String(configEmpresa.nombre_empresa || configEmpresa.nombre || 'Empresa').trim(),
      rif: String(configEmpresa.rif_empresa || configEmpresa.rif || '').trim(),
      telefono: String(configEmpresa.telefono_empresa || configEmpresa.telefono || '').trim(),
      direccion: String(configEmpresa.direccion_empresa || configEmpresa.direccion || '').trim(),
      logo: String(configEmpresa.logo_url || configEmpresa.logo || '').trim()
    };
  }

  return { nombre: 'Empresa', rif: '', telefono: '', direccion: '', logo: '' };
}

function obtenerPlantillaSubpestanaSku() {
  return `
    <style>
      .sku-compact-card { box-shadow:none; border:1px solid #e5e7eb; padding:14px 16px; }
      .sku-header-bar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px; }
      .sku-actions-row { display:flex; gap:7px; flex-wrap:wrap; align-items:center; }
      .sku-tops-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:12px; margin-bottom:14px; }
      .sku-top-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; }
      .sku-valor-box { background:linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color:#ffffff; border:1px solid #0f172a; border-radius:10px; padding:10px 12px; display:flex; flex-direction:column; justify-content:space-between; }
      .sku-valor-monto { font-size:21px; font-weight:800; color:#38bdf8; line-height:1.2; margin:4px 0; }
      .sku-valor-sub { font-size:11px; color:#cbd5e1; line-height:1.35; }
      .sku-top-title { margin:0 0 8px; font-size:12.5px; font-weight:700; color:#0f172a; display:flex; justify-content:space-between; align-items:center; }
      .sku-top-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:5px; }
      .sku-top-item { display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11.5px; padding:4px 7px; background:#ffffff; border:1px solid #e5e7eb; border-radius:6px; }
      .sku-filtros-bar { display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px; }
      .sku-filtros-bar label { font-size:11px; margin-bottom:2px; display:block; color:#475569; }
      .sku-filtros-bar input, .sku-filtros-bar select { padding:5px 8px; font-size:12px; height:31px; }
      .sku-table { font-size:12px; }
      .sku-table th { font-size:11.5px; padding:7px 8px; white-space:nowrap; }
      .sku-table td { padding:6px 8px; line-height:1.28; vertical-align:middle; }
      .sku-thumb { width:34px; height:34px; object-fit:cover; border-radius:6px; border:1px solid #cbd5e1; background:#f8fafc; flex-shrink:0; }
      .sku-thumb-empty { width:34px; height:34px; border-radius:6px; border:1px dashed #cbd5e1; background:#f8fafc; display:inline-flex; align-items:center; justify-content:center; font-size:10px; color:#94a3b8; flex-shrink:0; }
      .sku-badge-cat { display:inline-block; font-size:10.5px; padding:1px 6px; border-radius:999px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-weight:600; }
      .sku-mini-line { font-size:11px; color:#64748b; display:block; margin-top:1px; }
      .sku-costo-total-line { font-size:10.5px; color:#0f766e; font-weight:700; display:block; margin-top:1px; }
      .sku-btn-sm { padding:4px 8px !important; font-size:11px !important; line-height:1.2 !important; white-space:nowrap !important; }
      .sku-row-actions { display:inline-flex; align-items:center; gap:4px; flex-wrap:nowrap; white-space:nowrap; }
      .sku-row-actions .btn-accion-admin {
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
      .sku-btn-hist {
        background:#e0f2fe !important;
        color:#0369a1 !important;
        border:1px solid #7dd3fc !important;
      }
      .sku-hist-cargo {
        display:inline-block;
        padding:2px 6px;
        border-radius:999px;
        font-size:10px;
        font-weight:700;
        background:#dcfce7;
        color:#166534;
        border:1px solid #86efac;
      }
      .sku-hist-descargo {
        display:inline-block;
        padding:2px 6px;
        border-radius:999px;
        font-size:10px;
        font-weight:700;
        background:#fee2e2;
        color:#991b1b;
        border:1px solid #fca5a5;
      }
      .sku-hist-resumen {
        display:grid;
        grid-template-columns:repeat(auto-fit, minmax(145px, 1fr));
        gap:8px;
        margin:10px 0 12px;
      }
      .sku-hist-kpi {
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:8px;
        padding:8px 10px;
      }
      .sku-hist-kpi-lbl { font-size:10.5px; color:#64748b; display:block; }
      .sku-hist-kpi-val { font-size:14px; font-weight:700; color:#0f172a; margin-top:2px; display:block; }
    </style>

    <div class="card sku-compact-card">
      <div class="sku-header-bar">
        <div>
          <h4 style="margin:0; font-size:16px;">Catálogo de Productos y Precios (SKU)</h4>
          <small style="color:#64748b; font-size:11.5px;">Consulta directa a SQL · Categorías, imagen de referencia, tops, valoración, historial y listas PDF</small>
        </div>
        <div class="sku-actions-row">
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="abrirModalGestionCategoriasSku()">
            Categorías
          </button>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="abrirModalListaPreciosPdf()">
            Lista Precios PDF
          </button>
          <button type="button" class="btn-accion-admin btn-primary-admin sku-btn-sm" onclick="abrirModalProducto()">
            + Agregar Nuevo SKU
          </button>
        </div>
      </div>

      <div id="msg-producto" class="ok-msg"></div>

      <!-- RESUMEN VALORACIÓN INVENTARIO + TOP 3 MÁS VENDIDOS + TOP 10 EN 0 (100% SQL) -->
      <div class="sku-tops-grid">
        <div class="sku-valor-box">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:700;">
            <span>Total $ en Inventario Disponible</span>
            <span style="font-size:10px; background:rgba(56,189,248,0.2); color:#7dd3fc; padding:1px 6px; border-radius:999px;">Costo × Stock</span>
          </div>
          <div id="sku-total-inventario-usd" class="sku-valor-monto">$0.00</div>
          <div id="sku-resumen-inventario-meta" class="sku-valor-sub">Calculando desde SQL...</div>
        </div>

        <div class="sku-top-box">
          <div class="sku-top-title">
            <span>Top 3 Productos Más Vendidos</span>
            <span style="font-size:10.5px; color:#16a34a; font-weight:600;">SQL</span>
          </div>
          <ul id="top-3-mas-vendidos" class="sku-top-list">
            <li class="sku-top-item"><span>Cargando desde SQL...</span></li>
          </ul>
        </div>

        <div class="sku-top-box">
          <div class="sku-top-title">
            <span>Top 10 Productos en 0 de Inventario</span>
            <span style="font-size:10.5px; color:#dc2626; font-weight:600;">Stock = 0</span>
          </div>
          <ul id="top-10-cero-inventario" class="sku-top-list">
            <li class="sku-top-item"><span>Cargando desde SQL...</span></li>
          </ul>
        </div>
      </div>

      <!-- FILTRADO AVANZADO -->
      <div class="sku-filtros-bar">
        <div style="flex:1 1 180px; min-width:150px;">
          <label for="filtro-sku-texto">Buscar SKU / Nombre / Marca</label>
          <input id="filtro-sku-texto" type="text" placeholder="Ej: MAL-2L, Malta, Polar..." oninput="aplicarFiltrosSkuLocal()" />
        </div>
        <div style="flex:0 0 155px; min-width:135px;">
          <label for="filtro-sku-categoria">Categoría</label>
          <select id="filtro-sku-categoria" onchange="aplicarFiltrosSkuLocal()">
            <option value="">Todas las categorías</option>
          </select>
        </div>
        <div style="flex:0 0 145px; min-width:130px;">
          <label for="filtro-sku-retornable">Envase Retornable</label>
          <select id="filtro-sku-retornable" onchange="aplicarFiltrosSkuLocal()">
            <option value="">Todos</option>
            <option value="retornable">Solo Retornables</option>
            <option value="no_retornable">No Retornables</option>
          </select>
        </div>
        <div style="flex:0 0 130px; min-width:115px;">
          <label for="filtro-sku-stock">Inventario</label>
          <select id="filtro-sku-stock" onchange="aplicarFiltrosSkuLocal()">
            <option value="">Todo stock</option>
            <option value="con_stock">Con stock (&gt; 0)</option>
            <option value="cero">En 0 (Stock = 0)</option>
            <option value="bajo">Bajo (&le; 10 und.)</option>
          </select>
        </div>
        <div style="flex:0 0 120px; min-width:105px;">
          <label for="filtro-sku-estado">Estado</label>
          <select id="filtro-sku-estado" onchange="aplicarFiltrosSkuLocal()">
            <option value="">Todos</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
        </div>
        <div>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" style="height:31px;" onclick="limpiarFiltrosSku()">
            Limpiar
          </button>
        </div>
      </div>

      <div style="overflow-x:auto;">
        <table class="sku-table">
          <thead>
            <tr>
              <th>Img / SKU</th>
              <th>Producto / Categoría</th>
              <th>Retornable</th>
              <th>Precios USD (N/M/D)</th>
              <th>Costo / Total $</th>
              <th>Precio Bs.</th>
              <th>Stock / Empaque</th>
              <th>Estado</th>
              <th style="white-space:nowrap;">Acciones</th>
            </tr>
          </thead>
          <tbody id="tabla-productos">
            <tr><td colspan="9">Cargando productos desde SQL...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL HISTORIAL DE CARGOS Y DESCARGOS POR SKU (100% SQL) -->
    <div id="modal-historial-sku-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:920px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="titulo-modal-historial-sku" style="margin:0; font-size:17px;">Historial de Movimientos del SKU</h4>
            <p id="subtitulo-modal-historial-sku" style="margin:3px 0 0; font-size:12px; color:#64748b;">Cargos (compras/entradas) y descargos (ventas/salidas) desde SQL.</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalHistorialSku()">Cerrar</button>
        </div>

        <div class="sku-hist-resumen">
          <div class="sku-hist-kpi">
            <span class="sku-hist-kpi-lbl">Total Cargos (Entradas)</span>
            <span id="hist-total-cargos" class="sku-hist-kpi-val" style="color:#15803d;">0 und.</span>
          </div>
          <div class="sku-hist-kpi">
            <span class="sku-hist-kpi-lbl">Total Descargos (Salidas)</span>
            <span id="hist-total-descargos" class="sku-hist-kpi-val" style="color:#b91c1c;">0 und.</span>
          </div>
          <div class="sku-hist-kpi">
            <span class="sku-hist-kpi-lbl">Stock Actual en SKU</span>
            <span id="hist-stock-actual" class="sku-hist-kpi-val">0 und.</span>
          </div>
          <div class="sku-hist-kpi">
            <span class="sku-hist-kpi-lbl">Movimientos Registrados</span>
            <span id="hist-cant-movs" class="sku-hist-kpi-val">0</span>
          </div>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
          <label for="filtro-hist-tipo" style="font-size:11.5px; color:#475569; margin:0;">Filtrar:</label>
          <select id="filtro-hist-tipo" onchange="renderizarHistorialSkuFiltrado()" style="padding:4px 8px; font-size:12px; height:30px; width:auto;">
            <option value="todos">Todos (Cargos y Descargos)</option>
            <option value="cargo">Solo Cargos (Compras / Entradas)</option>
            <option value="descargo">Solo Descargos (Ventas / Salidas)</option>
          </select>
        </div>

        <div style="overflow-x:auto;">
          <table class="sku-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Operación</th>
                <th>Proveedor / Cliente</th>
                <th>N° Factura / Doc.</th>
                <th style="text-align:right;">Cantidad</th>
                <th style="text-align:right;">Unit. USD</th>
                <th style="text-align:right;">Total USD</th>
              </tr>
            </thead>
            <tbody id="tabla-historial-sku-body">
              <tr><td colspan="8">Cargando historial desde SQL...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- MODAL GESTIONAR CATEGORÍAS (VER, CREAR, EDITAR, ELIMINAR EN SQL) -->
    <div id="modal-categoria-sku-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:640px; max-height:90vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 id="titulo-modal-categoria-sku" style="margin:0; font-size:16px;">Categorías de Productos</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Crea, edita o elimina categorías directamente en SQL (categorias_producto).</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalCategoriaSku()">Cerrar</button>
        </div>

        <form onsubmit="guardarCategoriaSkuSql(event)" style="margin-top:12px; padding-bottom:12px; border-bottom:1px solid #e5e7eb;">
          <input id="cat-sku-id" type="hidden" value="" />
          <div class="grid" style="margin-bottom:0;">
            <div>
              <label for="cat-sku-nombre">Nombre de la Categoría *</label>
              <input id="cat-sku-nombre" type="text" placeholder="Ej: Bebidas, Maltas, Licores..." required />
            </div>
            <div>
              <label for="cat-sku-desc">Descripción (Opcional)</label>
              <input id="cat-sku-desc" type="text" placeholder="Ej: Línea de consumo masivo" />
            </div>
          </div>
          <div style="margin-top:10px; display:flex; justify-content:flex-end; gap:8px;">
            <button type="button" id="btn-cancelar-edicion-cat" class="btn-accion-admin btn-secundario-admin sku-btn-sm" style="display:none;" onclick="cancelarEdicionCategoriaSku()">Cancelar Edición</button>
            <button type="submit" id="btn-guardar-categoria-sku" class="btn-accion-admin btn-activar-usr sku-btn-sm">+ Crear Categoría</button>
          </div>
        </form>

        <div style="margin-top:12px;">
          <div style="font-size:12px; font-weight:700; color:#0f172a; margin-bottom:8px;">Categorías Creadas en SQL</div>
          <div style="overflow-x:auto;">
            <table class="sku-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Descripción</th>
                  <th style="white-space:nowrap;">Acciones</th>
                </tr>
              </thead>
              <tbody id="tabla-categorias-sku-lista">
                <tr><td colspan="3">Cargando categorías...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL GENERAR LISTA DE PRECIOS PDF POR TIPO DE CLIENTE -->
    <div id="modal-lista-precios-pdf-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:500px; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 style="margin:0; font-size:16px;">Generar Lista de Precios en PDF (Vertical)</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Usa datos y logo de empresa desde Administración · Colores por categoría.</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalListaPreciosPdf()">Cerrar</button>
        </div>

        <form onsubmit="generarListaPreciosPdfSql(event)" style="margin-top:12px;">
          <div class="grid">
            <div>
              <label for="pdf-tipo-cliente">Tipo de Cliente *</label>
              <select id="pdf-tipo-cliente" required>
                <option value="normal">Cliente Normal</option>
                <option value="mayorista">Cliente Mayorista</option>
                <option value="distribuidor">Cliente Distribuidor</option>
              </select>
            </div>
            <div>
              <label for="pdf-categoria-id">Categoría</label>
              <select id="pdf-categoria-id">
                <option value="">Todas las categorías</option>
              </select>
            </div>
          </div>

          <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalListaPreciosPdf()">Cancelar</button>
            <button type="submit" class="btn-accion-admin btn-primary-admin sku-btn-sm">Generar PDF</button>
          </div>
        </form>
      </div>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA CREAR / EDITAR SKU -->
    <div id="modal-sku-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-sku" style="margin:0; font-size:18px;">Agregar Nuevo SKU al Inventario</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Configura categoría, imagen de referencia, precios (Normal, Mayorista, Distribuidor), costo, empaque, retornable y stock.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalProducto()">Cerrar</button>
        </div>

        <form onsubmit="guardarProducto(event)" style="margin-top:12px;">
          <input id="prod-id" type="hidden" />
          <input id="prod-imagen-actual" type="hidden" value="" />

          <div class="grid">
            <div>
              <label for="prod-sku">Código SKU *</label>
              <input id="prod-sku" type="text" placeholder="Ej: MAL-2L" required />
            </div>
            <div>
              <label for="prod-nombre">Nombre del Producto *</label>
              <input id="prod-nombre" type="text" placeholder="Ej: Malta Polar 2L (6-Pack)" required />
            </div>
            <div>
              <label for="prod-categoria">Categoría *</label>
              <div style="display:flex; gap:6px; align-items:center;">
                <select id="prod-categoria" style="flex:1;">
                  <option value="">Sin categoría</option>
                </select>
                <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" style="white-space:nowrap;" onclick="abrirModalGestionCategoriasSku()">Cat.</button>
              </div>
            </div>
            <div>
              <label for="prod-proveedor">Proveedor / Marca *</label>
              <input id="prod-proveedor" type="text" placeholder="Ej: Alimentos Polar / Pepsi" required />
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="prod-precio">Precio Venta Normal ($)</label>
              <input id="prod-precio" type="number" step="0.0001" min="0" required />
            </div>
            <div>
              <label for="prod-precio-mayor">Precio Venta Mayorista ($)</label>
              <input id="prod-precio-mayor" type="number" step="0.0001" min="0" />
            </div>
            <div>
              <label for="prod-precio-dist">Precio Venta Distribuidor ($)</label>
              <input id="prod-precio-dist" type="number" step="0.0001" min="0" />
            </div>
            <div>
              <label for="prod-costo">Precio Compra / Costo ($)</label>
              <input id="prod-costo" type="number" step="0.0001" min="0" required />
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="prod-tipo-empaque">Presentación / Empaque</label>
              <select id="prod-tipo-empaque" onchange="toggleUnidadesCaja()">
                <option value="Caja">Caja</option>
                <option value="Bulto / Fardo">Bulto / Fardo</option>
                <option value="Unidad">Unidad</option>
              </select>
            </div>
            <div id="campo-unidades-caja">
              <label for="prod-unidades-caja">Unidades por Caja / Empaque</label>
              <input id="prod-unidades-caja" type="number" step="1" min="1" value="1" required />
            </div>
            <div>
              <label for="prod-peso">Peso Unitario (kg)</label>
              <input id="prod-peso" type="number" step="0.001" min="0" placeholder="Ej: 10" />
            </div>
            <div>
              <label for="prod-envase-retornable">Envase Retornable (Casillero)</label>
              <select id="prod-envase-retornable">
                <option value="">No retornable</option>
              </select>
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="prod-stock">Existencia Lote (Nuevo Lote)</label>
              <input id="prod-stock" type="number" step="1" min="0" value="0" required />
            </div>
            <div>
              <label for="prod-vencimiento">Fecha de Vencimiento</label>
              <input id="prod-vencimiento" type="date" />
            </div>
            <div style="grid-column: span 2;">
              <label for="prod-imagen-archivo">Imagen de Referencia del SKU (Opcional · Máx. 1.5 MB)</label>
              <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                <input id="prod-imagen-archivo" type="file" accept="image/*" onchange="previsualizarImagenSku(event)" style="flex:1; min-width:190px; font-size:12px;" />
                <div id="prod-imagen-preview-wrap" style="display:none; align-items:center; gap:6px;">
                  <img id="prod-imagen-preview-img" src="" alt="Vista previa SKU" style="width:40px; height:40px; object-fit:cover; border-radius:6px; border:1px solid #cbd5e1;" />
                  <button type="button" class="btn-accion-admin btn-eliminar-usr sku-btn-sm" onclick="quitarImagenSku()">Quitar</button>
                </div>
              </div>
            </div>
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalProducto()">Cancelar</button>
            <button type="submit" id="btn-guardar-sku" class="btn-accion-admin btn-activar-usr">Guardar Nuevo SKU</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function _leerTablaSeguraSku(nombreTabla) {
  try {
    const { data, error } = await db.from(nombreTabla).select('*');
    if (error) return null;
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return null;
  }
}

async function _cargarMovimientosSqlPorProducto(producto) {
  const pidStr = String(producto.id);
  const skuStr = _obtenerSkuTextoLocal(producto).trim().toLowerCase();
  const movimientos = [];

  const coincideProducto = (item) => {
    if (!item) return false;
    if (item.producto_id != null && String(item.producto_id) === pidStr) return true;
    const itemSku = String(item.sku || item.codigo_sku || '').trim().toLowerCase();
    return Boolean(skuStr && itemSku && itemSku === skuStr);
  };

  const tablasComprasCab = ['compras', 'facturas_compra', 'ordenes_compra'];
  const tablasComprasDet = ['compra_items', 'compras_items', 'detalle_compras', 'detalle_compra', 'items_compra'];

  let comprasCab = [];
  for (const t of tablasComprasCab) {
    const rows = await _leerTablaSeguraSku(t);
    if (rows && rows.length > 0) {
      comprasCab = rows;
      break;
    }
  }
  const mapaCompras = new Map(comprasCab.map(c => [String(c.id), c]));

  let comprasDet = [];
  for (const t of tablasComprasDet) {
    const rows = await _leerTablaSeguraSku(t);
    if (rows && rows.length > 0) {
      comprasDet = rows.filter(coincideProducto);
      break;
    }
  }

  for (const det of comprasDet) {
    const cabId = String(det.compra_id || det.factura_id || det.orden_id || '');
    const cab = mapaCompras.get(cabId) || {};
    const anulada = cab.anulada === true || cab.eliminada === true ||
      ['anulada', 'anulado', 'eliminada', 'eliminado', 'cancelada', 'cancelado'].includes(
        String(cab.estado || cab.estatus || '').trim().toLowerCase()
      );
    if (anulada) continue;

    const cant = Math.abs(Number(det.cantidad || det.unidades || det.cantidad_unidades || 0));
    if (cant <= 0) continue;

    const unitUsd = Number(det.costo_unitario_usd ?? det.precio_unitario_usd ?? det.costo_usd ?? det.precio_usd ?? producto.costo_usd ?? 0);
    const totalUsd = det.total_usd != null ? Math.abs(Number(det.total_usd)) : Number((cant * unitUsd).toFixed(2));
    const factura = cab.numero_documento || cab.numero_factura || cab.nro_factura || cab.factura || cab.documento || det.numero_factura || (cabId ? `CMP-${cabId}` : '—');
    const proveedor = cab.proveedor_nombre || cab.proveedor || cab.razon_social || cab.nombre_proveedor || det.proveedor_nombre || producto.proveedor_marca || '—';
    const fechaRaw = cab.fecha_compra || cab.fecha || cab.created_at || det.created_at || '';

    movimientos.push({
      id: `cmp-${det.id ?? Math.random().toString(36).slice(2)}`,
      clase: 'cargo',
      tipoEtiqueta: 'Cargo (+)',
      operacion: 'Compra',
      tercero: proveedor,
      documento: factura,
      cantidad: cant,
      cantidadConSigno: `+${cant} und.`,
      unitUsd,
      totalUsd,
      fechaSort: fechaRaw ? new Date(fechaRaw).getTime() || 0 : 0,
      fechaTexto: fechaRaw ? String(fechaRaw).slice(0, 10) : '—'
    });
  }

  const facturasCab = (await _leerTablaSeguraSku('facturas')) || [];
  const docsYaRegistrados = new Set();

  for (const fac of facturasCab) {
    const estadoFac = String(fac.estado || fac.estatus || '').trim().toLowerCase();
    if (fac.anulada === true || fac.eliminada === true || ['anulada', 'anulado', 'eliminada', 'eliminado'].includes(estadoFac)) {
      continue;
    }

    const itemsFac = Array.isArray(fac.items)
      ? fac.items
      : (typeof fac.items === 'string' ? (() => { try { return JSON.parse(fac.items); } catch (_) { return []; } })() : []);

    const fechaRaw = fac.fecha_emision || fac.fecha_creacion || fac.fecha || '';
    const nroDoc = fac.numero_factura || (fac.id ? `FAC-${fac.id}` : '—');
    const cliente = fac.cliente_nombre || fac.cliente || 'Cliente';

    for (const it of itemsFac) {
      if (!coincideProducto(it)) continue;
      const cant = Math.abs(Number(it.cantidad || it.unidades || 0));
      if (cant <= 0) continue;

      const unitUsd = Number(it.precio_unitario_usd ?? it.precio_usd ?? it.precio ?? _obtenerPrecioNormalSku(producto));
      const totalUsd = it.subtotal_usd != null
        ? Math.abs(Number(it.subtotal_usd))
        : Number((cant * unitUsd).toFixed(2));

      const claveDedup = `${String(nroDoc).toLowerCase()}__${pidStr}__${cant}`;
      docsYaRegistrados.add(claveDedup);

      movimientos.push({
        id: `fac-${fac.id}-${it.producto_id ?? skuStr}-${cant}`,
        clase: 'descargo',
        tipoEtiqueta: 'Descargo (-)',
        operacion: 'Venta',
        tercero: cliente,
        documento: nroDoc,
        cantidad: cant,
        cantidadConSigno: `-${cant} und.`,
        unitUsd,
        totalUsd,
        fechaSort: fechaRaw ? new Date(fechaRaw).getTime() || 0 : 0,
        fechaTexto: fechaRaw ? String(fechaRaw).slice(0, 10) : '—'
      });
    }
  }

  const detPedidos = (await _leerTablaSeguraSku('detalle_factura_pedido')) || [];
  if (detPedidos.length > 0) {
    const cabPedidos = (await _leerTablaSeguraSku('facturas_pedidos')) || [];
    const mapaFp = new Map(cabPedidos.map(fp => [String(fp.id), fp]));

    for (const dp of detPedidos) {
      if (!coincideProducto(dp)) continue;
      const fp = mapaFp.get(String(dp.factura_pedido_id)) || {};
      const estadoFp = String(fp.estado || '').trim().toLowerCase();
      if (['anulada', 'anulado', 'eliminada', 'eliminado'].includes(estadoFp)) continue;

      const cant = Math.abs(Number(dp.unidades_totales ?? dp.cantidad_presentacion ?? 0));
      if (cant <= 0) continue;

      const nroDoc = fp.numero_documento || (dp.factura_pedido_id ? `FP-${dp.factura_pedido_id}` : '—');
      const claveDedup = `${String(nroDoc).toLowerCase()}__${pidStr}__${cant}`;
      if (docsYaRegistrados.has(claveDedup)) continue;
      docsYaRegistrados.add(claveDedup);

      const unitUsd = Number(dp.precio_unitario_usd ?? 0);
      const totalUsd = dp.subtotal_usd != null ? Math.abs(Number(dp.subtotal_usd)) : Number((cant * unitUsd).toFixed(2));
      const fechaRaw = fp.fecha_emision || fp.created_at || dp.created_at || '';

      movimientos.push({
        id: `dp-${dp.id}`,
        clase: 'descargo',
        tipoEtiqueta: 'Descargo (-)',
        operacion: 'Venta',
        tercero: fp.cliente_nombre || 'Cliente',
        documento: nroDoc,
        cantidad: cant,
        cantidadConSigno: `-${cant} und.`,
        unitUsd,
        totalUsd,
        fechaSort: fechaRaw ? new Date(fechaRaw).getTime() || 0 : 0,
        fechaTexto: fechaRaw ? String(fechaRaw).slice(0, 10) : '—'
      });
    }
  }

  movimientos.sort((a, b) => b.fechaSort - a.fechaSort);
  return movimientos;
}

function renderizarHistorialSkuFiltrado(stockActualSku = null) {
  if (stockActualSku !== null && stockActualSku !== undefined) {
    _stockHistorialSkuActual = Number(stockActualSku);
  }

  const tbody = document.getElementById('tabla-historial-sku-body');
  const filtro = document.getElementById('filtro-hist-tipo')?.value || 'todos';
  if (!tbody) return;

  const todos = Array.isArray(_historialSkuActual) ? _historialSkuActual : [];

  const totalCargos = todos
    .filter(m => m.clase === 'cargo')
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  const totalDescargos = todos
    .filter(m => m.clase === 'descargo')
    .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

  const elCargos = document.getElementById('hist-total-cargos');
  const elDescargos = document.getElementById('hist-total-descargos');
  const elStock = document.getElementById('hist-stock-actual');
  const elCant = document.getElementById('hist-cant-movs');

  if (elCargos) elCargos.textContent = `+${totalCargos} und.`;
  if (elDescargos) elDescargos.textContent = `-${totalDescargos} und.`;
  if (elStock) elStock.textContent = `${_stockHistorialSkuActual} und.`;

  const filtrados = todos.filter(m => {
    if (filtro === 'cargo') return m.clase === 'cargo';
    if (filtro === 'descargo') return m.clase === 'descargo';
    return true;
  });

  if (elCant) elCant.textContent = String(filtrados.length);

  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay movimientos registrados para este SKU en SQL.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(m => {
    const badge = m.clase === 'cargo'
      ? `<span class="sku-hist-cargo">${_escaparHtmlSku(m.tipoEtiqueta)}</span>`
      : `<span class="sku-hist-descargo">${_escaparHtmlSku(m.tipoEtiqueta)}</span>`;

    const colorCant = m.clase === 'cargo' ? '#15803d' : '#b91c1c';

    return `
      <tr>
        <td>${_escaparHtmlSku(m.fechaTexto)}</td>
        <td>${badge}</td>
        <td><strong>${_escaparHtmlSku(m.operacion)}</strong></td>
        <td>${_escaparHtmlSku(m.tercero)}</td>
        <td><strong>${_escaparHtmlSku(m.documento)}</strong></td>
        <td style="text-align:right; font-weight:700; color:${colorCant};">${_escaparHtmlSku(m.cantidadConSigno)}</td>
        <td style="text-align:right;">${_formatearUsdSku(m.unitUsd)}</td>
        <td style="text-align:right; font-weight:700;">${_formatearUsdSku(m.totalUsd)}</td>
      </tr>
    `;
  }).join('');
}

async function abrirHistorialSku(productoId) {
  const overlay = document.getElementById('modal-historial-sku-overlay');
  const tbody = document.getElementById('tabla-historial-sku-body');
  if (!overlay || !tbody) return;

  const { data: prod, error } = await db
    .from('productos')
    .select('*')
    .eq('id', productoId)
    .maybeSingle();

  if (error || !prod) {
    alert('No se pudo cargar el producto desde SQL.');
    return;
  }

  const skuTxt = _obtenerSkuTextoLocal(prod);
  const stockAct = _obtenerStockNumericoSku(prod);
  _stockHistorialSkuActual = stockAct;

  document.getElementById('titulo-modal-historial-sku').textContent =
    `Historial del SKU: ${skuTxt} · ${prod.nombre || ''}`;
  document.getElementById('subtitulo-modal-historial-sku').textContent =
    `Categoría: ${prod.categoria || 'Sin categoría'} · Marca/Prov: ${prod.proveedor_marca || '—'}`;
  document.getElementById('filtro-hist-tipo').value = 'todos';
  document.getElementById('hist-stock-actual').textContent = `${stockAct} und.`;

  tbody.innerHTML = '<tr><td colspan="8">Cargando historial desde SQL...</td></tr>';
  overlay.style.display = 'flex';

  _historialSkuActual = await _cargarMovimientosSqlPorProducto(prod);
  renderizarHistorialSkuFiltrado(stockAct);
}

function cerrarModalHistorialSku() {
  const overlay = document.getElementById('modal-historial-sku-overlay');
  if (overlay) overlay.style.display = 'none';
  _historialSkuActual = [];
  _stockHistorialSkuActual = 0;
}

function _actualizarValoracionYTopsSku(productos) {
  const lista = Array.isArray(productos) ? productos : [];
  let totalInventarioUsd = 0;
  let totalUnidades = 0;
  let skusConStock = 0;

  for (const p of lista) {
    const stock = _obtenerStockNumericoSku(p);
    const costo = Number(p.costo_usd ?? p.costo ?? 0);
    if (stock > 0) {
      skusConStock++;
      totalUnidades += stock;
      totalInventarioUsd += stock * costo;
    }
  }

  const elMonto = document.getElementById('sku-total-inventario-usd');
  const elMeta = document.getElementById('sku-resumen-inventario-meta');
  if (elMonto) elMonto.textContent = _formatearUsdSku(totalInventarioUsd);
  if (elMeta) {
    elMeta.textContent = `${skusConStock} SKU con existencia · ${totalUnidades.toLocaleString('es-VE')} und. totales`;
  }

  const ceroStock = lista
    .filter(p => _obtenerStockNumericoSku(p) <= 0)
    .slice(0, 10);

  const ulCero = document.getElementById('top-10-cero-inventario');
  if (ulCero) {
    ulCero.innerHTML = ceroStock.length === 0
      ? '<li class="sku-top-item"><span>No hay productos en 0 de inventario.</span></li>'
      : ceroStock.map(p => `
          <li class="sku-top-item">
            <span><strong>${_escaparHtmlSku(_obtenerSkuTextoLocal(p))}</strong> · ${_escaparHtmlSku(p.nombre || '')}</span>
            <span style="color:#dc2626; font-weight:700;">0 und.</span>
          </li>
        `).join('');
  }

  _actualizarTopVendidosSku(lista);
}

async function _actualizarTopVendidosSku(productos) {
  const ulTop = document.getElementById('top-3-mas-vendidos');
  if (!ulTop) return;

  const vendidosPorProd = new Map();
  const facturas = (await _leerTablaSeguraSku('facturas')) || [];

  for (const fac of facturas) {
    const estado = String(fac.estado || fac.estatus || '').trim().toLowerCase();
    if (fac.anulada === true || fac.eliminada === true || ['anulada', 'anulado', 'eliminada', 'eliminado'].includes(estado)) {
      continue;
    }
    const items = Array.isArray(fac.items)
      ? fac.items
      : (typeof fac.items === 'string' ? (() => { try { return JSON.parse(fac.items); } catch (_) { return []; } })() : []);

    for (const it of items) {
      const clave = it.producto_id != null ? String(it.producto_id) : String(it.sku || it.codigo_sku || '').trim().toLowerCase();
      if (!clave) continue;
      const cant = Math.abs(Number(it.cantidad || it.unidades || 0));
      if (cant > 0) {
        vendidosPorProd.set(clave, (vendidosPorProd.get(clave) || 0) + cant);
      }
    }
  }

  const ranking = productos
    .map(p => {
      const cantVendida =
        (vendidosPorProd.get(String(p.id)) || 0) +
        (vendidosPorProd.get(_obtenerSkuTextoLocal(p).trim().toLowerCase()) || 0);
      return { prod: p, cantVendida };
    })
    .filter(x => x.cantVendida > 0)
    .sort((a, b) => b.cantVendida - a.cantVendida)
    .slice(0, 3);

  ulTop.innerHTML = ranking.length === 0
    ? '<li class="sku-top-item"><span>Sin ventas registradas en SQL todavía.</span></li>'
    : ranking.map((r, i) => `
        <li class="sku-top-item">
          <span><strong>#${i + 1}</strong> ${_escaparHtmlSku(_obtenerSkuTextoLocal(r.prod))} · ${_escaparHtmlSku(r.prod.nombre || '')}</span>
          <span style="color:#15803d; font-weight:700;">${r.cantVendida} und.</span>
        </li>
      `).join('');
}

function _poblarSelectCategoriasSku() {
  const nombres = new Set();
  for (const c of _categoriasSkuCache) {
    const n = String(c.nombre || c.categoria || '').trim();
    if (n) nombres.add(n);
  }
  for (const p of _productosSkuCache) {
    const n = String(p.categoria || '').trim();
    if (n) nombres.add(n);
  }
  const lista = Array.from(nombres).sort((a, b) => a.localeCompare(b, 'es'));

  const selFiltro = document.getElementById('filtro-sku-categoria');
  if (selFiltro) {
    const prev = selFiltro.value;
    selFiltro.innerHTML = '<option value="">Todas las categorías</option>' +
      lista.map(n => `<option value="${_escaparHtmlSku(n)}">${_escaparHtmlSku(n)}</option>`).join('');
    if (prev) selFiltro.value = prev;
  }

  const selProd = document.getElementById('prod-categoria');
  if (selProd) {
    const prev = selProd.value;
    selProd.innerHTML = '<option value="">Sin categoría</option>' +
      lista.map(n => `<option value="${_escaparHtmlSku(n)}">${_escaparHtmlSku(n)}</option>`).join('');
    if (prev) selProd.value = prev;
  }

  const selPdf = document.getElementById('pdf-categoria-id');
  if (selPdf) {
    const prev = selPdf.value;
    selPdf.innerHTML = '<option value="">Todas las categorías</option>' +
      lista.map(n => `<option value="${_escaparHtmlSku(n)}">${_escaparHtmlSku(n)}</option>`).join('');
    if (prev) selPdf.value = prev;
  }
}

function _poblarSelectCasillerosSku() {
  const sel = document.getElementById('prod-envase-retornable');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">No retornable</option>' +
    _casillerosSkuCache.map(c => {
      const label = c.codigo ? `${c.codigo} - ${c.nombre || ''}` : (c.nombre || `Casillero ${c.id}`);
      return `<option value="${_escaparHtmlSku(c.id)}">${_escaparHtmlSku(label)}</option>`;
    }).join('');
  if (prev) sel.value = prev;
}

async function _poblarOpcionesEnvaseRetornable(casilleroIdSeleccionado = null) {
  const rows = (await _leerTablaSeguraSku('casilleros')) || (await _leerTablaSeguraSku('casilleros_catalogo')) || [];
  _casillerosSkuCache = rows.filter(c => c.activo !== false);
  _poblarSelectCasillerosSku();
  const sel = document.getElementById('prod-envase-retornable');
  if (sel && casilleroIdSeleccionado !== null && casilleroIdSeleccionado !== undefined) {
    sel.value = String(casilleroIdSeleccionado);
  }
}

function aplicarFiltrosSkuLocal() {
  const tbody = document.getElementById('tabla-productos');
  if (!tbody) return;

  const q = (document.getElementById('filtro-sku-texto')?.value || '').trim().toLowerCase();
  const cat = (document.getElementById('filtro-sku-categoria')?.value || '').trim().toLowerCase();
  const ret = (document.getElementById('filtro-sku-retornable')?.value || '').trim();
  const stk = (document.getElementById('filtro-sku-stock')?.value || '').trim();
  const est = (document.getElementById('filtro-sku-estado')?.value || '').trim();

  const tasa = Number(window.tasaActiva || window.tasaDia || 0);

  const filtrados = _productosSkuCache.filter(p => {
    const sku = _obtenerSkuTextoLocal(p).toLowerCase();
    const nom = String(p.nombre || '').toLowerCase();
    const prov = String(p.proveedor_marca || '').toLowerCase();
    const pCat = String(p.categoria || '').trim().toLowerCase();
    const stock = _obtenerStockNumericoSku(p);
    const casId = _resolverCasilleroIdProducto(p);
    const esRet = Boolean(casId);
    const activo = p.activo !== false;

    if (q && !sku.includes(q) && !nom.includes(q) && !prov.includes(q)) return false;
    if (cat && pCat !== cat) return false;
    if (ret === 'retornable' && !esRet) return false;
    if (ret === 'no_retornable' && esRet) return false;
    if (stk === 'con_stock' && stock <= 0) return false;
    if (stk === 'cero' && stock > 0) return false;
    if (stk === 'bajo' && stock > 10) return false;
    if (est === 'activo' && !activo) return false;
    if (est === 'inactivo' && activo) return false;
    return true;
  });

  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay productos que coincidan con los filtros.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const skuTxt = _obtenerSkuTextoLocal(p);
    const { tipoEmpaque, unidadesPorCaja } = _obtenerEmpaqueLocal(p);
    const stock = _obtenerStockNumericoSku(p);
    const precioN = _obtenerPrecioNormalSku(p);
    const precioM = _obtenerPrecioMayoristaSku(p);
    const precioD = _obtenerPrecioDistribuidorSku(p);
    const costo = Number(p.costo_usd ?? p.costo ?? 0);
    const totalCostoSku = stock * costo;
    const precioBs = tasa > 0 ? precioN * tasa : 0;
    const activo = p.activo !== false;

    const imgHtml = p.imagen_url
      ? `<img src="${_escaparHtmlSku(p.imagen_url)}" alt="${_escaparHtmlSku(skuTxt)}" class="sku-thumb" />`
      : `<span class="sku-thumb-empty">SKU</span>`;

    const casId = _resolverCasilleroIdProducto(p);
    const casObj = casId ? _casillerosSkuCache.find(c => String(c.id) === String(casId)) : null;
    const retHtml = (casId || p.tipo_envase_retornable)
      ? `<strong>${_escaparHtmlSku(casObj?.codigo || casObj?.nombre || p.tipo_envase_retornable || 'Retornable')}</strong>`
      : '<span style="color:#64748b;">No retornable</span>';

    return `
      <tr>
        <td>
          <div style="display:flex; align-items:center; gap:7px;">
            ${imgHtml}
            <strong>${_escaparHtmlSku(skuTxt)}</strong>
          </div>
        </td>
        <td>
          <strong>${_escaparHtmlSku(p.nombre || '')}</strong>
          <span class="sku-mini-line">
            <span class="sku-badge-cat">${_escaparHtmlSku(p.categoria || 'Sin categoría')}</span>
            ${p.proveedor_marca ? ` · ${_escaparHtmlSku(p.proveedor_marca)}` : ''}
          </span>
        </td>
        <td>${retHtml}</td>
        <td>
          <div>N: <strong>${_formatearUsdSku(precioN)}</strong> · M: ${_formatearUsdSku(precioM)}</div>
          <span class="sku-mini-line">D: ${_formatearUsdSku(precioD)}</span>
        </td>
        <td>
          <div>${_formatearUsdSku(costo)}</div>
          <span class="sku-costo-total-line">Total: ${_formatearUsdSku(totalCostoSku)}</span>
        </td>
        <td>
          <div>${tasa > 0 ? _formatearBsSku(precioBs) : 'Sin tasa hoy'}</div>
        </td>
        <td>
          <strong style="color:${stock > 0 ? '#0f172a' : '#dc2626'};">${stock} und.</strong>
          <span class="sku-mini-line">${_escaparHtmlSku(tipoEmpaque)} (${unidadesPorCaja} und)${p.fecha_vencimiento ? ` · V:${_escaparHtmlSku(String(p.fecha_vencimiento).slice(0, 10))}` : ''}</span>
        </td>
        <td>
          <span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}">${activo ? 'Activo' : 'Inactivo'}</span>
        </td>
        <td>
          <div class="sku-row-actions">
            <button type="button" class="btn-accion-admin sku-btn-hist" onclick="abrirHistorialSku('${idEsc}')">Historial</button>
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="abrirModalProducto('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="toggleEstadoProducto('${idEsc}', ${!activo})">${activo ? 'Off' : 'On'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarProducto('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function limpiarFiltrosSku() {
  for (const id of ['filtro-sku-texto', 'filtro-sku-categoria', 'filtro-sku-retornable', 'filtro-sku-stock', 'filtro-sku-estado']) {
    const el = document.getElementById(id);
    if (el) el.value = '';
  }
  aplicarFiltrosSkuLocal();
}

function toggleUnidadesCaja() {
  const tipo = document.getElementById('prod-tipo-empaque')?.value || 'Unidad';
  const wrap = document.getElementById('campo-unidades-caja');
  const inp = document.getElementById('prod-unidades-caja');
  if (tipo === 'Unidad') {
    if (inp) inp.value = '1';
    if (wrap) wrap.style.display = 'none';
  } else if (wrap) {
    wrap.style.display = '';
  }
}

async function previsualizarImagenSku(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await _leerArchivoComoDataUrlSku(file);
    if (!dataUrl) return;
    document.getElementById('prod-imagen-actual').value = dataUrl;
    const img = document.getElementById('prod-imagen-preview-img');
    const wrap = document.getElementById('prod-imagen-preview-wrap');
    if (img) img.src = dataUrl;
    if (wrap) wrap.style.display = 'inline-flex';
  } catch (err) {
    if (event?.target) event.target.value = '';
    alert(err.message || 'No se pudo cargar la imagen.');
  }
}

function quitarImagenSku() {
  document.getElementById('prod-imagen-actual').value = '';
  const inp = document.getElementById('prod-imagen-archivo');
  if (inp) inp.value = '';
  const wrap = document.getElementById('prod-imagen-preview-wrap');
  if (wrap) wrap.style.display = 'none';
}

function abrirModalProducto(productoId = null) {
  const overlay = document.getElementById('modal-sku-overlay');
  if (!overlay) return;

  _poblarSelectCategoriasSku();
  _poblarSelectCasillerosSku();

  const prod = productoId ? _productosSkuCache.find(p => String(p.id) === String(productoId)) : null;
  const casId = prod ? _resolverCasilleroIdProducto(prod) : null;

  document.getElementById('titulo-modal-sku').textContent = prod
    ? `Editar SKU: ${_obtenerSkuTextoLocal(prod)}`
    : 'Agregar Nuevo SKU al Inventario';
  document.getElementById('btn-guardar-sku').textContent = prod
    ? 'Guardar Cambios SKU'
    : 'Guardar Nuevo SKU';

  document.getElementById('prod-id').value = prod ? prod.id : '';
  document.getElementById('prod-sku').value = prod ? _obtenerSkuTextoLocal(prod) : '';
  document.getElementById('prod-nombre').value = prod ? (prod.nombre || '') : '';
  document.getElementById('prod-categoria').value = prod ? (prod.categoria || '') : '';
  document.getElementById('prod-proveedor').value = prod ? (prod.proveedor_marca || '') : '';
  document.getElementById('prod-precio').value = prod ? _obtenerPrecioNormalSku(prod) : '';
  document.getElementById('prod-precio-mayor').value = prod ? _obtenerPrecioMayoristaSku(prod) : '';
  document.getElementById('prod-precio-dist').value = prod ? _obtenerPrecioDistribuidorSku(prod) : '';
  document.getElementById('prod-costo').value = prod ? Number(prod.costo_usd ?? prod.costo ?? 0) : '';
  document.getElementById('prod-tipo-empaque').value = prod ? (prod.tipo_empaque || 'Unidad') : 'Caja';
  document.getElementById('prod-unidades-caja').value = prod ? Math.max(1, Number(prod.unidades_por_caja || 1)) : 1;
  document.getElementById('prod-peso').value = prod && prod.peso_unitario_kg != null ? prod.peso_unitario_kg : '';
  document.getElementById('prod-envase-retornable').value = casId ? String(casId) : '';
  document.getElementById('prod-stock').value = prod ? _obtenerStockNumericoSku(prod) : 0;
  document.getElementById('prod-vencimiento').value = prod && prod.fecha_vencimiento ? String(prod.fecha_vencimiento).slice(0, 10) : '';

  const imgActual = prod?.imagen_url || '';
  document.getElementById('prod-imagen-actual').value = imgActual;
  const wrap = document.getElementById('prod-imagen-preview-wrap');
  const img = document.getElementById('prod-imagen-preview-img');
  if (imgActual && wrap && img) {
    img.src = imgActual;
    wrap.style.display = 'inline-flex';
  } else if (wrap) {
    wrap.style.display = 'none';
  }

  toggleUnidadesCaja();
  overlay.style.display = 'flex';
}

function cerrarModalProducto() {
  const overlay = document.getElementById('modal-sku-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function guardarProducto(event) {
  event.preventDefault();

  const idVal = document.getElementById('prod-id')?.value || '';
  const sku = (document.getElementById('prod-sku')?.value || '').trim();
  const nombre = (document.getElementById('prod-nombre')?.value || '').trim();
  const categoria = (document.getElementById('prod-categoria')?.value || '').trim() || null;
  const proveedor = (document.getElementById('prod-proveedor')?.value || '').trim();
  const precioNormal = Math.max(0, Number(document.getElementById('prod-precio')?.value || 0));
  const precioMayorRaw = document.getElementById('prod-precio-mayor')?.value;
  const precioDistRaw = document.getElementById('prod-precio-dist')?.value;
  const precioMayor = precioMayorRaw !== '' && precioMayorRaw != null ? Math.max(0, Number(precioMayorRaw)) : precioNormal;
  const precioDist = precioDistRaw !== '' && precioDistRaw != null ? Math.max(0, Number(precioDistRaw)) : precioNormal;
  const costo = Math.max(0, Number(document.getElementById('prod-costo')?.value || 0));
  const tipoEmpaque = document.getElementById('prod-tipo-empaque')?.value || 'Unidad';
  const unidadesPorCaja = tipoEmpaque === 'Unidad' ? 1 : Math.max(1, parseInt(document.getElementById('prod-unidades-caja')?.value, 10) || 1);
  const pesoRaw = document.getElementById('prod-peso')?.value;
  const peso = pesoRaw !== '' && pesoRaw != null ? Math.max(0, Number(pesoRaw)) : null;
  const casilleroIdRaw = document.getElementById('prod-envase-retornable')?.value || '';
  const casilleroId = casilleroIdRaw ? Number(casilleroIdRaw) : null;
  const casObj = casilleroId ? _casillerosSkuCache.find(c => String(c.id) === String(casilleroId)) : null;
  const stock = Math.max(0, parseInt(document.getElementById('prod-stock')?.value, 10) || 0);
  const fechaVenc = document.getElementById('prod-vencimiento')?.value || null;
  const imagenUrl = (document.getElementById('prod-imagen-actual')?.value || '').trim() || null;

  const payloadPrincipal = {
    codigo_sku: sku,
    sku,
    nombre,
    categoria,
    proveedor_marca: proveedor,
    precio_venta_normal: precioNormal,
    precio_usd: precioNormal,
    precio_venta_mayorista: precioMayor,
    precio_mayorista_usd: precioMayor,
    precio_venta_distribuidora: precioDist,
    precio_distribuidor_usd: precioDist,
    costo_usd: costo,
    tipo_empaque: tipoEmpaque,
    unidades_por_caja: unidadesPorCaja,
    peso_unitario_kg: peso,
    casillero_id: casilleroId,
    envase_retornable: Boolean(casilleroId),
    tipo_envase_retornable: casObj?.nombre || null,
    stock,
    fecha_vencimiento: fechaVenc,
    imagen_url: imagenUrl
  };

  const payloadCompatible = {
    codigo_sku: sku,
    sku,
    nombre,
    categoria,
    proveedor_marca: proveedor,
    precio_usd: precioNormal,
    precio_mayorista_usd: precioMayor,
    precio_distribuidor_usd: precioDist,
    costo_usd: costo,
    tipo_empaque: tipoEmpaque,
    unidades_por_caja: unidadesPorCaja,
    peso_unitario_kg: peso,
    casillero_id: casilleroId,
    stock,
    fecha_vencimiento: fechaVenc,
    imagen_url: imagenUrl
  };

  let res = idVal
    ? await db.from('productos').update(payloadPrincipal).eq('id', idVal)
    : await db.from('productos').insert({ ...payloadPrincipal, activo: true });

  if (res.error) {
    res = idVal
      ? await db.from('productos').update(payloadCompatible).eq('id', idVal)
      : await db.from('productos').insert({ ...payloadCompatible, activo: true });
  }

  if (res.error) {
    alert('Error guardando SKU: ' + res.error.message);
    return;
  }

  const msg = document.getElementById('msg-producto');
  if (msg) msg.textContent = idVal ? 'SKU actualizado correctamente en SQL.' : 'Nuevo SKU guardado en SQL.';

  cerrarModalProducto();
  await cargarProductos();
}

async function toggleEstadoProducto(productoId, nuevoEstado) {
  const { error } = await db.from('productos').update({ activo: Boolean(nuevoEstado) }).eq('id', productoId);
  if (error) {
    alert('Error cambiando estado del SKU: ' + error.message);
    return;
  }
  await cargarProductos();
}

async function eliminarProducto(productoId) {
  if (!confirm('¿Eliminar este SKU de SQL?')) return;
  const { error } = await db.from('productos').delete().eq('id', productoId);
  if (error) {
    alert('Error eliminando SKU: ' + error.message);
    return;
  }
  await cargarProductos();
}

function abrirModalGestionCategoriasSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (!overlay) return;
  cancelarEdicionCategoriaSku();
  renderizarTablaCategoriasSku();
  overlay.style.display = 'flex';
}

function cerrarModalCategoriaSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (overlay) overlay.style.display = 'none';
}

function cancelarEdicionCategoriaSku() {
  document.getElementById('cat-sku-id').value = '';
  document.getElementById('cat-sku-nombre').value = '';
  document.getElementById('cat-sku-desc').value = '';
  document.getElementById('btn-guardar-categoria-sku').textContent = '+ Crear Categoría';
  const btnCanc = document.getElementById('btn-cancelar-edicion-cat');
  if (btnCanc) btnCanc.style.display = 'none';
}

function editarCategoriaSku(catId) {
  const cat = _categoriasSkuCache.find(c => String(c.id) === String(catId));
  if (!cat) return;
  document.getElementById('cat-sku-id').value = cat.id;
  document.getElementById('cat-sku-nombre').value = cat.nombre || cat.categoria || '';
  document.getElementById('cat-sku-desc').value = cat.descripcion || '';
  document.getElementById('btn-guardar-categoria-sku').textContent = 'Guardar Categoría';
  const btnCanc = document.getElementById('btn-cancelar-edicion-cat');
  if (btnCanc) btnCanc.style.display = 'inline-flex';
}

function renderizarTablaCategoriasSku() {
  const tbody = document.getElementById('tabla-categorias-sku-lista');
  if (!tbody) return;
  if (_categoriasSkuCache.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3">No hay categorías creadas en SQL.</td></tr>';
    return;
  }
  tbody.innerHTML = _categoriasSkuCache.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    return `
      <tr>
        <td><strong>${_escaparHtmlSku(c.nombre || c.categoria || '')}</strong></td>
        <td>${_escaparHtmlSku(c.descripcion || '—')}</td>
        <td>
          <div class="sku-row-actions">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarCategoriaSku('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCategoriaSku('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function guardarCategoriaSkuSql(event) {
  event.preventDefault();
  const idVal = document.getElementById('cat-sku-id')?.value || '';
  const nombre = (document.getElementById('cat-sku-nombre')?.value || '').trim();
  const descripcion = (document.getElementById('cat-sku-desc')?.value || '').trim() || null;
  if (!nombre) return;

  const res = idVal
    ? await db.from('categorias_producto').update({ nombre, descripcion }).eq('id', idVal)
    : await db.from('categorias_producto').insert({ nombre, descripcion });

  if (res.error) {
    alert('Error guardando categoría: ' + res.error.message);
    return;
  }

  cancelarEdicionCategoriaSku();
  await cargarProductos();
  renderizarTablaCategoriasSku();
}

async function eliminarCategoriaSku(catId) {
  if (!confirm('¿Eliminar esta categoría?')) return;
  const { error } = await db.from('categorias_producto').delete().eq('id', catId);
  if (error) {
    alert('Error eliminando categoría: ' + error.message);
    return;
  }
  await cargarProductos();
  renderizarTablaCategoriasSku();
}

function abrirModalListaPreciosPdf() {
  _poblarSelectCategoriasSku();
  const overlay = document.getElementById('modal-lista-precios-pdf-overlay');
  if (overlay) overlay.style.display = 'flex';
}

function cerrarModalListaPreciosPdf() {
  const overlay = document.getElementById('modal-lista-precios-pdf-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function generarListaPreciosPdfSql(event) {
  event.preventDefault();
  const tipoCli = document.getElementById('pdf-tipo-cliente')?.value || 'normal';
  const catFiltro = (document.getElementById('pdf-categoria-id')?.value || '').trim();
  const empresa = await _obtenerDatosEmpresaDesdeAdminSql();

  const items = _productosSkuCache.filter(p => {
    if (p.activo === false) return false;
    if (catFiltro && String(p.categoria || '').trim().toLowerCase() !== catFiltro.toLowerCase()) return false;
    return true;
  });

  const obtenerPrecioTipo = (p) => {
    if (tipoCli === 'mayorista') return _obtenerPrecioMayoristaSku(p);
    if (tipoCli === 'distribuidor') return _obtenerPrecioDistribuidorSku(p);
    return _obtenerPrecioNormalSku(p);
  };

  const tituloTipo = tipoCli === 'mayorista'
    ? 'Cliente Mayorista'
    : (tipoCli === 'distribuidor' ? 'Cliente Distribuidor' : 'Cliente Normal');

  const filasHtml = items.map((p, idx) => {
    const paleta = _obtenerPaletaCategoria(p.categoria, idx);
    return `
      <tr style="background:${paleta.bg};">
        <td style="border:1px solid #cbd5e1; padding:6px 8px;">${_escaparHtmlSku(_obtenerSkuTextoLocal(p))}</td>
        <td style="border:1px solid #cbd5e1; padding:6px 8px;"><strong>${_escaparHtmlSku(p.nombre || '')}</strong></td>
        <td style="border:1px solid #cbd5e1; padding:6px 8px;"><span style="background:${paleta.badgeBg}; color:${paleta.badgeText}; padding:2px 6px; border-radius:999px; font-size:11px;">${_escaparHtmlSku(p.categoria || 'General')}</span></td>
        <td style="border:1px solid #cbd5e1; padding:6px 8px; text-align:right; font-weight:700; color:${paleta.accent};">${_formatearUsdSku(obtenerPrecioTipo(p))}</td>
      </tr>
    `;
  }).join('');

  const win = window.open('', '_blank');
  if (!win) {
    alert('Permite las ventanas emergentes para generar el PDF.');
    return;
  }

  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Lista de Precios - ${_escaparHtmlSku(tituloTipo)}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
        table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
        th { background: #0f172a; color: #fff; text-align: left; padding: 7px 8px; border: 1px solid #0f172a; }
      </style>
    </head>
    <body>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; border-bottom:2px solid #0f172a; padding-bottom:10px;">
        <div>
          <h2 style="margin:0;">${_escaparHtmlSku(empresa.nombre)}</h2>
          <div style="font-size:12px; color:#475569;">${empresa.rif ? `RIF: ${_escaparHtmlSku(empresa.rif)} · ` : ''}Lista de Precios: <strong>${_escaparHtmlSku(tituloTipo)}</strong></div>
        </div>
        ${empresa.logo ? `<img src="${_escaparHtmlSku(empresa.logo)}" alt="Logo" style="max-height:54px; object-fit:contain;" />` : ''}
      </div>
      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Producto</th>
            <th>Categoría</th>
            <th style="text-align:right;">Precio (${_escaparHtmlSku(tituloTipo)})</th>
          </tr>
        </thead>
        <tbody>${filasHtml || '<tr><td colspan="4">Sin productos para mostrar.</td></tr>'}</tbody>
      </table>
      <script>window.onload = function() { window.print(); };<\/script>
    </body>
    </html>
  `);
  win.document.close();
  cerrarModalListaPreciosPdf();
}

async function cargarProductos() {
  const host = document.getElementById('contenedor-productos');
  if (host && (!document.getElementById('tabla-productos') || !host.contains(document.getElementById('tabla-productos')))) {
    host.innerHTML = obtenerPlantillaSubpestanaSku();
  }

  const tbody = document.getElementById('tabla-productos');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="9">Cargando productos desde SQL...</td></tr>';
  }

  const { data: prods, error } = await db
    .from('productos')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="9">Error cargando productos desde SQL: ${_escaparHtmlSku(error.message)}</td></tr>`;
    }
    return;
  }

  _productosSkuCache = Array.isArray(prods) ? prods : [];
  _categoriasSkuCache = (await _leerTablaSeguraSku('categorias_producto')) || [];
  _casillerosSkuCache = (await _leerTablaSeguraSku('casilleros')) || (await _leerTablaSeguraSku('casilleros_catalogo')) || [];

  _poblarSelectCategoriasSku();
  _poblarSelectCasillerosSku();
  _actualizarValoracionYTopsSku(_productosSkuCache);
  aplicarFiltrosSkuLocal();
}

window.obtenerPlantillaSubpestanaSku = obtenerPlantillaSubpestanaSku;
window.cargarProductos = cargarProductos;
window._poblarOpcionesEnvaseRetornable = _poblarOpcionesEnvaseRetornable;
window.aplicarFiltrosSkuLocal = aplicarFiltrosSkuLocal;
window.limpiarFiltrosSku = limpiarFiltrosSku;
window.toggleUnidadesCaja = toggleUnidadesCaja;
window.previsualizarImagenSku = previsualizarImagenSku;
window.quitarImagenSku = quitarImagenSku;
window.abrirModalProducto = abrirModalProducto;
window.cerrarModalProducto = cerrarModalProducto;
window.guardarProducto = guardarProducto;
window.toggleEstadoProducto = toggleEstadoProducto;
window.eliminarProducto = eliminarProducto;
window.abrirHistorialSku = abrirHistorialSku;
window.cerrarModalHistorialSku = cerrarModalHistorialSku;
window.renderizarHistorialSkuFiltrado = renderizarHistorialSkuFiltrado;
window.abrirModalGestionCategoriasSku = abrirModalGestionCategoriasSku;
window.cerrarModalCategoriaSku = cerrarModalCategoriaSku;
window.cancelarEdicionCategoriaSku = cancelarEdicionCategoriaSku;
window.editarCategoriaSku = editarCategoriaSku;
window.guardarCategoriaSkuSql = guardarCategoriaSkuSql;
window.eliminarCategoriaSku = eliminarCategoriaSku;
window.abrirModalListaPreciosPdf = abrirModalListaPreciosPdf;
window.cerrarModalListaPreciosPdf = cerrarModalListaPreciosPdf;
window.generarListaPreciosPdfSql = generarListaPreciosPdfSql;
