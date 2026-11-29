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
  if (typeof _obtenerSkuProducto === 'function') return _obtenerSkuProducto(p);
  return p.sku || p.codigo_sku || `SKU-${p.id}`;
}

function _obtenerEmpaqueLocal(p) {
  if (typeof _obtenerDatosEmpaqueProducto === 'function') return _obtenerDatosEmpaqueProducto(p);
  const und = Number(p.unidades_por_caja || 1) || 1;
  const tipo = p.tipo_empaque || (und > 1 ? 'Caja' : 'Unidad');
  return { tipoEmpaque: tipo, unidadesPorCaja: und };
}

function _leerArchivoComoDataUrlSku(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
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
              <label for="prod-imagen-archivo">Imagen de Referencia del SKU (Opcional · Guardado en SQL)</label>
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

let _historialSkuActual = [];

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

  // 1. COMPRAS (CARGOS)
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

    const cant = Number(det.cantidad || det.unidades || det.cantidad_unidades || 0);
    const unitUsd = Number(det.costo_unitario_usd ?? det.precio_unitario_usd ?? det.costo_usd ?? det.precio_usd ?? producto.costo_usd ?? 0);
    const totalUsd = det.total_usd != null ? Number(det.total_usd) : (cant * unitUsd);
    const factura = cab.numero_factura || cab.nro_factura || cab.factura || cab.documento || det.numero_factura || (cabId ? `CMP-${cabId}` : '—');
    const proveedor = cab.proveedor_nombre || cab.proveedor || cab.razon_social || cab.nombre_proveedor || det.proveedor_nombre || producto.proveedor_marca || '—';
    const fechaRaw = cab.fecha_compra || cab.fecha || cab.created_at || det.created_at || '';

    movimientos.push({
      fechaRaw,
      tipo: 'cargo',
      operacion: 'Compra',
      contraparte: proveedor,
      factura,
      cantidad: cant,
      unitUsd,
      totalUsd
    });
  }

  // 2. VENTAS (DESCARGOS)
  const tablasVentasCab = ['ventas', 'facturas_venta', 'pedidos_venta'];
  const tablasVentasDet = ['venta_items', 'ventas_items', 'detalle_ventas', 'detalle_venta', 'items_venta'];

  let ventasCab = [];
  for (const t of tablasVentasCab) {
    const rows = await _leerTablaSeguraSku(t);
    if (rows && rows.length > 0) {
      ventasCab = rows;
      break;
    }
  }
  const mapaVentas = new Map(ventasCab.map(v => [String(v.id), v]));

  let ventasDet = [];
  for (const t of tablasVentasDet) {
    const rows = await _leerTablaSeguraSku(t);
    if (rows && rows.length > 0) {
      ventasDet = rows.filter(coincideProducto);
      break;
    }
  }

  for (const det of ventasDet) {
    const cabId = String(det.venta_id || det.factura_id || det.pedido_id || '');
    const cab = mapaVentas.get(cabId) || {};
    const anulada = cab.anulada === true || cab.eliminada === true ||
      ['anulada', 'anulado', 'eliminada', 'eliminado', 'cancelada', 'cancelado'].includes(
        String(cab.estado || cab.estatus || '').trim().toLowerCase()
      );
    if (anulada) continue;

    const cant = Number(det.cantidad || det.unidades || det.cantidad_unidades || 0);
    const unitUsd = Number(det.precio_unitario_usd ?? det.precio_usd ?? det.costo_unitario_usd ?? producto.precio_usd ?? 0);
    const totalUsd = det.total_usd != null ? Number(det.total_usd) : (cant * unitUsd);
    const factura = cab.numero_factura || cab.nro_factura || cab.factura || cab.documento || det.numero_factura || (cabId ? `VTA-${cabId}` : '—');
    const cliente = cab.cliente_nombre || cab.cliente || cab.razon_social || cab.nombre_cliente || det.cliente_nombre || '—';
    const fechaRaw = cab.fecha_venta || cab.fecha || cab.created_at || det.created_at || '';

    movimientos.push({
      fechaRaw,
      tipo: 'descargo',
      operacion: 'Venta',
      contraparte: cliente,
      factura,
      cantidad: cant,
      unitUsd,
      totalUsd
    });
  }

  // 3. MOVIMIENTOS DE INVENTARIO ADICIONALES SI EXISTEN (CARGOS / DESCARGOS MANUALES O DEVOLUCIONES)
  const tablasMovs = ['movimientos_inventario', 'kardex_inventario', 'movimientos_sku'];
  for (const t of tablasMovs) {
    const rows = await _leerTablaSeguraSku(t);
    if (rows && rows.length > 0) {
      const filtrados = rows.filter(coincideProducto);
      for (const m of filtrados) {
        const tipoTxt = String(m.tipo || m.movimiento || m.tipo_movimiento || '').trim().toLowerCase();
        const esCargo = ['cargo', 'entrada', 'compra', 'devolucion', 'devolución', 'ingreso', '+'].some(k => tipoTxt.includes(k));
        const cant = Number(m.cantidad || m.unidades || 0);
        const unitUsd = Number(m.costo_unitario_usd ?? m.precio_unitario_usd ?? m.costo_usd ?? m.precio_usd ?? producto.costo_usd ?? 0);
        const totalUsd = m.total_usd != null ? Number(m.total_usd) : (cant * unitUsd);

        movimientos.push({
          fechaRaw: m.fecha || m.created_at || '',
          tipo: esCargo ? 'cargo' : 'descargo',
          operacion: m.operacion || m.motivo || (esCargo ? 'Cargo / Entrada' : 'Descargo / Salida'),
          contraparte: m.proveedor_nombre || m.cliente_nombre || m.tercero || m.referencia_tercero || '—',
          factura: m.numero_factura || m.nro_factura || m.factura || m.documento || m.referencia || '—',
          cantidad: cant,
          unitUsd,
          totalUsd
        });
      }
      break;
    }
  }

  movimientos.sort((a, b) => {
    const ta = a.fechaRaw ? new Date(a.fechaRaw).getTime() : 0;
    const tb = b.fechaRaw ? new Date(b.fechaRaw).getTime() : 0;
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });

  return movimientos;
}

function _formatearFechaMovSku(fechaRaw) {
  if (!fechaRaw) return '—';
  const str = String(fechaRaw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 16);
  return d.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderizarHistorialSkuFiltrado() {
  const tbody = document.getElementById('tabla-historial-sku-body');
  if (!tbody) return;

  const filtro = document.getElementById('filtro-hist-tipo')?.value || 'todos';
  const lista = (_historialSkuActual || []).filter(m => {
    if (filtro === 'cargo') return m.tipo === 'cargo';
    if (filtro === 'descargo') return m.tipo === 'descargo';
    return true;
  });

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay movimientos registrados para este SKU en SQL.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(m => {
    const esCargo = m.tipo === 'cargo';
    const badgeHtml = esCargo
      ? '<span class="sku-hist-cargo">Cargo (+)</span>'
      : '<span class="sku-hist-descargo">Descargo (-)</span>';
    const cantTxt = `${esCargo ? '+' : '-'}${Number(m.cantidad || 0).toLocaleString('es-VE')} und.`;

    return `
      <tr>
        <td style="white-space:nowrap;">${_escaparHtmlSku(_formatearFechaMovSku(m.fechaRaw))}</td>
        <td>${badgeHtml}</td>
        <td><strong>${_escaparHtmlSku(m.operacion || '—')}</strong></td>
        <td>${_escaparHtmlSku(m.contraparte || '—')}</td>
        <td style="white-space:nowrap;"><strong>${_escaparHtmlSku(m.factura || '—')}</strong></td>
        <td style="text-align:right; font-weight:700; color:${esCargo ? '#15803d' : '#b91c1c'}; white-space:nowrap;">${_escaparHtmlSku(cantTxt)}</td>
        <td style="text-align:right; white-space:nowrap;">${_formatearUsdSku(m.unitUsd)}</td>
        <td style="text-align:right; font-weight:700; white-space:nowrap;">${_formatearUsdSku(m.totalUsd)}</td>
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
    alert('No se pudo cargar el SKU desde SQL.');
    return;
  }

  const skuTxt = _obtenerSkuTextoLocal(prod);
  document.getElementById('titulo-modal-historial-sku').textContent = `Historial del SKU: ${skuTxt} · ${prod.nombre || ''}`;
  document.getElementById('subtitulo-modal-historial-sku').textContent = `Categoría: ${prod.categoria_nombre || 'General'} · Marca/Prov: ${prod.proveedor_marca || '—'}`;
  document.getElementById('filtro-hist-tipo').value = 'todos';
  document.getElementById('hist-stock-actual').textContent = `${Number(prod.stock || 0).toLocaleString('es-VE')} und.`;

  tbody.innerHTML = '<tr><td colspan="8">Consultando compras y ventas en SQL...</td></tr>';
  overlay.style.display = 'flex';

  const movs = await _cargarMovimientosSqlPorProducto(prod);
  _historialSkuActual = movs;

  let totalCargos = 0;
  let totalDescargos = 0;
  for (const m of movs) {
    if (m.tipo === 'cargo') totalCargos += Number(m.cantidad || 0);
    else totalDescargos += Number(m.cantidad || 0);
  }

  document.getElementById('hist-total-cargos').textContent = `+${totalCargos.toLocaleString('es-VE')} und.`;
  document.getElementById('hist-total-descargos').textContent = `-${totalDescargos.toLocaleString('es-VE')} und.`;
  document.getElementById('hist-cant-movs').textContent = String(movs.length);

  renderizarHistorialSkuFiltrado();
}

function cerrarModalHistorialSku() {
  const overlay = document.getElementById('modal-historial-sku-overlay');
  if (overlay) overlay.style.display = 'none';
  _historialSkuActual = [];
}

function toggleUnidadesCaja() {
  const tipo = document.getElementById('prod-tipo-empaque')?.value || 'Caja';
  const inputUnd = document.getElementById('prod-unidades-caja');
  if (!inputUnd) return;

  if (tipo === 'Unidad') {
    inputUnd.value = '1';
    inputUnd.min = '1';
  } else if (!inputUnd.value || Number(inputUnd.value) < 1) {
    inputUnd.value = '12';
  }
}

async function _cargarCategoriasSkuSql() {
  const { data, error } = await db
    .from('categorias_producto')
    .select('*')
    .order('nombre', { ascending: true });

  if (error) return [];
  return (data || []).filter(c => c.activa !== false && c.activo !== false);
}

async function _poblarSelectsCategoriasSku(categoriasSql = null) {
  const lista = Array.isArray(categoriasSql) ? categoriasSql : await _cargarCategoriasSkuSql();

  const selFiltro = document.getElementById('filtro-sku-categoria');
  if (selFiltro) {
    const valActual = selFiltro.value;
    selFiltro.innerHTML = '<option value="">Todas las categorías</option>' +
      lista.map(c => `<option value="${_escaparHtmlSku(c.nombre)}">${_escaparHtmlSku(c.nombre)}</option>`).join('');
    if (valActual) selFiltro.value = valActual;
  }

  const selModal = document.getElementById('prod-categoria');
  if (selModal) {
    const valActual = selModal.value;
    selModal.innerHTML = '<option value="">Sin categoría</option>' +
      lista.map(c => `<option value="${c.id}" data-nombre="${_escaparHtmlSku(c.nombre)}">${_escaparHtmlSku(c.nombre)}</option>`).join('');
    if (valActual) selModal.value = valActual;
  }

  const selPdf = document.getElementById('pdf-categoria-id');
  if (selPdf) {
    const valActual = selPdf.value;
    selPdf.innerHTML = '<option value="">Todas las categorías</option>' +
      lista.map(c => `<option value="${c.id}">${_escaparHtmlSku(c.nombre)}</option>`).join('');
    if (valActual) selPdf.value = valActual;
  }
}

function cancelarEdicionCategoriaSku() {
  document.getElementById('cat-sku-id').value = '';
  document.getElementById('cat-sku-nombre').value = '';
  document.getElementById('cat-sku-desc').value = '';
  document.getElementById('titulo-modal-categoria-sku').textContent = 'Categorías de Productos';
  document.getElementById('btn-guardar-categoria-sku').textContent = '+ Crear Categoría';
  document.getElementById('btn-cancelar-edicion-cat').style.display = 'none';
}

async function _renderizarTablaCategoriasSkuSql() {
  const tbody = document.getElementById('tabla-categorias-sku-lista');
  if (!tbody) return;

  const lista = await _cargarCategoriasSkuSql();
  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3">No hay categorías creadas en SQL todavía.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    return `
      <tr>
        <td><strong>${_escaparHtmlSku(c.nombre || '')}</strong></td>
        <td><span style="color:#64748b; font-size:11.5px;">${_escaparHtmlSku(c.descripcion || '—')}</span></td>
        <td style="white-space:nowrap;">
          <div class="sku-row-actions">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarCategoriaSkuSql('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCategoriaSkuSql('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function abrirModalGestionCategoriasSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (!overlay) return;
  cancelarEdicionCategoriaSku();
  overlay.style.display = 'flex';
  await _renderizarTablaCategoriasSkuSql();
  document.getElementById('cat-sku-nombre').focus();
}

function abrirModalCategoriaSku() {
  return abrirModalGestionCategoriasSku();
}

function cerrarModalCategoriaSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (overlay) overlay.style.display = 'none';
  cancelarEdicionCategoriaSku();
}

async function editarCategoriaSkuSql(id) {
  const { data: cat, error } = await db
    .from('categorias_producto')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error || !cat) {
    alert('No se pudo cargar la categoría desde SQL.');
    return;
  }

  document.getElementById('cat-sku-id').value = cat.id;
  document.getElementById('cat-sku-nombre').value = cat.nombre || '';
  document.getElementById('cat-sku-desc').value = cat.descripcion || '';
  document.getElementById('titulo-modal-categoria-sku').textContent = `Editar Categoría: ${cat.nombre || ''}`;
  document.getElementById('btn-guardar-categoria-sku').textContent = 'Guardar Cambios';
  document.getElementById('btn-cancelar-edicion-cat').style.display = 'inline-flex';
  document.getElementById('cat-sku-nombre').focus();
}

async function eliminarCategoriaSkuSql(id) {
  const { data: cat, error: errRead } = await db
    .from('categorias_producto')
    .select('id, nombre')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !cat) return;
  if (!confirm(`¿Eliminar la categoría "${cat.nombre}"? Los productos asociados quedarán sin categoría asignada.`)) return;

  await db.from('productos').update({ categoria_id: null, categoria_nombre: null }).eq('categoria_id', cat.id);

  const { error } = await db.from('categorias_producto').delete().eq('id', cat.id);
  if (error) {
    alert('Error al eliminar categoría en SQL: ' + error.message);
    return;
  }

  await Promise.all([
    _renderizarTablaCategoriasSkuSql(),
    _poblarSelectsCategoriasSku(),
    cargarProductos()
  ]);
}

async function guardarCategoriaSkuSql(event) {
  event.preventDefault();
  const id = document.getElementById('cat-sku-id').value;
  const nombre = document.getElementById('cat-sku-nombre').value.trim();
  const descripcion = document.getElementById('cat-sku-desc').value.trim() || null;
  const msg = document.getElementById('msg-producto');

  if (!nombre) return;

  if (id) {
    const intentosUpdate = [
      { nombre, descripcion },
      { nombre }
    ];

    let okUpdate = false;
    let ultimoError = null;
    for (const payload of intentosUpdate) {
      const res = await db.from('categorias_producto').update(payload).eq('id', id);
      if (!res.error) {
        okUpdate = true;
        ultimoError = null;
        break;
      }
      ultimoError = res.error;
    }

    if (!okUpdate) {
      alert('Error al actualizar categoría en SQL: ' + (ultimoError?.message || 'Error desconocido'));
      return;
    }

    await db.from('productos').update({ categoria_nombre: nombre }).eq('categoria_id', id);
    if (msg) msg.textContent = `Categoría "${nombre}" actualizada en SQL.`;
    cancelarEdicionCategoriaSku();
    await Promise.all([
      _renderizarTablaCategoriasSkuSql(),
      _poblarSelectsCategoriasSku(),
      cargarProductos()
    ]);
    return;
  }

  const intentosInsert = [
    { nombre, descripcion, activa: true },
    { nombre, descripcion, activo: true },
    { nombre, descripcion },
    { nombre }
  ];

  let creada = null;
  let ultimoError = null;

  for (const payload of intentosInsert) {
    const res = await db
      .from('categorias_producto')
      .insert(payload)
      .select('id, nombre')
      .single();

    if (!res.error) {
      creada = res.data;
      ultimoError = null;
      break;
    }
    ultimoError = res.error;
  }

  if (ultimoError) {
    alert('Error al crear categoría en SQL: ' + ultimoError.message);
    return;
  }

  await _poblarSelectsCategoriasSku();
  const selModal = document.getElementById('prod-categoria');
  if (selModal && creada?.id) selModal.value = String(creada.id);

  if (msg) msg.textContent = `Categoría "${nombre}" creada en SQL.`;
  cancelarEdicionCategoriaSku();
  await _renderizarTablaCategoriasSkuSql();
}

async function previsualizarImagenSku(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await _leerArchivoComoDataUrlSku(file);
    document.getElementById('prod-imagen-actual').value = dataUrl || '';
    const wrap = document.getElementById('prod-imagen-preview-wrap');
    const img = document.getElementById('prod-imagen-preview-img');
    if (img && dataUrl) img.src = dataUrl;
    if (wrap && dataUrl) wrap.style.display = 'inline-flex';
  } catch (err) {
    alert(err.message);
  }
}

function quitarImagenSku() {
  document.getElementById('prod-imagen-actual').value = '';
  const inputFile = document.getElementById('prod-imagen-archivo');
  if (inputFile) inputFile.value = '';
  const wrap = document.getElementById('prod-imagen-preview-wrap');
  const img = document.getElementById('prod-imagen-preview-img');
  if (img) img.src = '';
  if (wrap) wrap.style.display = 'none';
}

async function _poblarOpcionesEnvaseRetornable() {
  const select = document.getElementById('prod-envase-retornable');
  if (!select) return;
  const actual = select.value;

  const { data } = await db
    .from('casilleros')
    .select('nombre, codigo, activo')
    .order('codigo', { ascending: true });

  const opcionesCasilleros = (data || [])
    .filter(c => c.activo !== false)
    .map(c => `<option value="${_escaparHtmlSku(c.nombre)}">${_escaparHtmlSku(c.nombre)} (${_escaparHtmlSku(c.codigo)})</option>`);

  select.innerHTML = '<option value="">No retornable</option>' + opcionesCasilleros.join('');
  if (actual) {
    const existe = Array.from(select.options).some(opt => opt.value === actual);
    if (!existe) {
      const extra = document.createElement('option');
      extra.value = actual;
      extra.textContent = actual;
      select.appendChild(extra);
    }
    select.value = actual;
  }
}

async function abrirModalProducto(productoId = null) {
  const overlay = document.getElementById('modal-sku-overlay');
  const titulo = document.getElementById('titulo-modal-sku');
  const btnGuardar = document.getElementById('btn-guardar-sku');

  await Promise.all([
    _poblarOpcionesEnvaseRetornable(),
    _poblarSelectsCategoriasSku()
  ]);

  quitarImagenSku();

  if (productoId) {
    const { data: p, error } = await db
      .from('productos')
      .select('*')
      .eq('id', productoId)
      .maybeSingle();

    if (error || !p) {
      alert('No se pudo cargar el producto desde SQL.');
      return;
    }

    const skuValor = _obtenerSkuTextoLocal(p);
    if (titulo) titulo.textContent = `Editar SKU: ${skuValor}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios SKU';

    document.getElementById('prod-id').value = p.id;
    document.getElementById('prod-sku').value = skuValor;
    document.getElementById('prod-nombre').value = p.nombre || '';
    document.getElementById('prod-proveedor').value = p.proveedor_marca || '';
    document.getElementById('prod-precio').value = Number(p.precio_usd || 0);
    document.getElementById('prod-precio-mayor').value = p.precio_mayorista_usd != null ? Number(p.precio_mayorista_usd) : '';
    document.getElementById('prod-precio-dist').value = p.precio_distribuidor_usd != null ? Number(p.precio_distribuidor_usd) : '';
    document.getElementById('prod-costo').value = Number(p.costo_usd || 0);
    document.getElementById('prod-tipo-empaque').value = p.tipo_empaque || (p.es_caja === false ? 'Unidad' : 'Caja');
    document.getElementById('prod-unidades-caja').value = Number(p.unidades_por_caja || 1);
    document.getElementById('prod-peso').value = p.peso_unitario_kg != null ? Number(p.peso_unitario_kg) : '';
    document.getElementById('prod-stock').value = Number(p.stock || 0);
    document.getElementById('prod-vencimiento').value = p.fecha_vencimiento || '';
    toggleUnidadesCaja();

    const selCat = document.getElementById('prod-categoria');
    if (selCat) {
      if (p.categoria_id) {
        selCat.value = String(p.categoria_id);
      } else if (p.categoria_nombre) {
        const match = Array.from(selCat.options).find(o => (o.dataset.nombre || o.textContent) === p.categoria_nombre);
        if (match) selCat.value = match.value;
      } else {
        selCat.value = '';
      }
    }

    if (p.imagen_url) {
      document.getElementById('prod-imagen-actual').value = p.imagen_url;
      const wrap = document.getElementById('prod-imagen-preview-wrap');
      const img = document.getElementById('prod-imagen-preview-img');
      if (img) img.src = p.imagen_url;
      if (wrap) wrap.style.display = 'inline-flex';
    }

    const envaseSel = document.getElementById('prod-envase-retornable');
    const tipoEnvase = p.envase_retornable ? (p.tipo_envase_retornable || 'Envase Retornable') : '';
    if (envaseSel) {
      if (tipoEnvase && !Array.from(envaseSel.options).some(o => o.value === tipoEnvase)) {
        const opt = document.createElement('option');
        opt.value = tipoEnvase;
        opt.textContent = tipoEnvase;
        envaseSel.appendChild(opt);
      }
      envaseSel.value = tipoEnvase;
    }
  } else {
    if (titulo) titulo.textContent = 'Agregar Nuevo SKU al Inventario';
    if (btnGuardar) btnGuardar.textContent = 'Guardar Nuevo SKU';
    document.getElementById('prod-id').value = '';
    document.getElementById('prod-sku').value = '';
    document.getElementById('prod-nombre').value = '';
    document.getElementById('prod-categoria').value = '';
    document.getElementById('prod-proveedor').value = '';
    document.getElementById('prod-precio').value = '';
    document.getElementById('prod-precio-mayor').value = '';
    document.getElementById('prod-precio-dist').value = '';
    document.getElementById('prod-costo').value = '';
    document.getElementById('prod-tipo-empaque').value = 'Caja';
    document.getElementById('prod-unidades-caja').value = '1';
    document.getElementById('prod-peso').value = '';
    document.getElementById('prod-stock').value = '0';
    document.getElementById('prod-vencimiento').value = '';
    document.getElementById('prod-envase-retornable').value = '';
    toggleUnidadesCaja();
  }

  if (overlay) {
    overlay.style.display = 'flex';
    document.getElementById('prod-sku').focus();
  }
}

function cerrarModalProducto() {
  const overlay = document.getElementById('modal-sku-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function editarProducto(id) {
  await abrirModalProducto(id);
}

async function guardarProducto(event) {
  event.preventDefault();
  const id = document.getElementById('prod-id').value;
  const msg = document.getElementById('msg-producto');
  if (msg) msg.textContent = '';

  const codigoSkuTexto = document.getElementById('prod-sku').value.trim();
  const mayorVal = document.getElementById('prod-precio-mayor').value;
  const distVal = document.getElementById('prod-precio-dist').value;
  const tipoEmpaqueVal = document.getElementById('prod-tipo-empaque')?.value || 'Caja';
  const unidadesCajaVal = parseInt(document.getElementById('prod-unidades-caja')?.value, 10) || 1;
  const esCajaVal = tipoEmpaqueVal !== 'Unidad' && unidadesCajaVal > 1;
  const pesoVal = document.getElementById('prod-peso').value;
  const vencVal = document.getElementById('prod-vencimiento').value;
  const tipoEnvaseVal = document.getElementById('prod-envase-retornable').value.trim();
  const esRetornable = Boolean(tipoEnvaseVal);

  const selCat = document.getElementById('prod-categoria');
  const rawCatVal = selCat && selCat.value ? String(selCat.value).trim() : '';
  const categoriaIdVal = /^\d+$/.test(rawCatVal) ? Number(rawCatVal) : (rawCatVal || null);
  const categoriaNombreVal = selCat && selCat.value
    ? (selCat.selectedOptions[0]?.dataset?.nombre || selCat.selectedOptions[0]?.textContent || null)
    : null;

  const archivoImg = document.getElementById('prod-imagen-archivo')?.files?.[0];
  let imagenUrlFinal = document.getElementById('prod-imagen-actual')?.value || null;
  if (archivoImg) {
    try {
      imagenUrlFinal = await _leerArchivoComoDataUrlSku(archivoImg);
    } catch (err) {
      alert(err.message);
      return;
    }
  }
  if (!imagenUrlFinal) imagenUrlFinal = null;

  const payload = {
    sku: codigoSkuTexto,
    codigo_sku: codigoSkuTexto,
    nombre: document.getElementById('prod-nombre').value.trim(),
    categoria_id: categoriaIdVal,
    categoria_nombre: categoriaNombreVal,
    imagen_url: imagenUrlFinal,
    proveedor_marca: document.getElementById('prod-proveedor').value.trim() || null,
    precio_usd: parseFloat(document.getElementById('prod-precio').value) || 0,
    precio_mayorista_usd: mayorVal !== '' ? parseFloat(mayorVal) : null,
    precio_distribuidor_usd: distVal !== '' ? parseFloat(distVal) : null,
    costo_usd: parseFloat(document.getElementById('prod-costo').value) || 0,
    es_caja: esCajaVal,
    tipo_empaque: tipoEmpaqueVal,
    unidades_por_caja: unidadesCajaVal > 0 ? unidadesCajaVal : 1,
    peso_unitario_kg: pesoVal !== '' ? parseFloat(pesoVal) : null,
    envase_retornable: esRetornable,
    tipo_envase_retornable: esRetornable ? tipoEnvaseVal : null,
    stock: parseInt(document.getElementById('prod-stock').value, 10) || 0,
    fecha_vencimiento: vencVal || null
  };

  let query = id
    ? db.from('productos').update(payload).eq('id', id)
    : db.from('productos').insert({ ...payload, activo: true });

  let { error } = await query;

  if (error && /productos_categoria_id_fkey/i.test(error.message)) {
    const payloadSinFk = { ...payload, categoria_id: null };
    const retryQuery = id
      ? db.from('productos').update(payloadSinFk).eq('id', id)
      : db.from('productos').insert({ ...payloadSinFk, activo: true });
    const retryRes = await retryQuery;
    error = retryRes.error;
  }

  if (error) {
    alert('Error al guardar SKU: ' + error.message);
    return;
  }

  if (msg) msg.textContent = id ? 'SKU actualizado correctamente en SQL.' : 'Nuevo SKU guardado en SQL.';
  cerrarModalProducto();
  await cargarProductos();
  if (typeof _poblarSelectProductosCompra === 'function') {
    await _poblarSelectProductosCompra();
  }
}

async function alternarEstadoProducto(id) {
  const { data: p, error: errRead } = await db
    .from('productos')
    .select('id, activo')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !p) return;

  const { error } = await db.from('productos').update({ activo: !p.activo }).eq('id', p.id);
  if (error) {
    alert('Error al cambiar estado del producto: ' + error.message);
    return;
  }
  await cargarProductos();
  if (typeof _poblarSelectProductosCompra === 'function') {
    await _poblarSelectProductosCompra();
  }
}

async function eliminarProducto(id) {
  const { data: p, error: errRead } = await db
    .from('productos')
    .select('id, sku, codigo_sku, nombre')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !p) return;
  const skuTexto = _obtenerSkuTextoLocal(p);
  if (!confirm(`¿Eliminar el SKU "${skuTexto} - ${p.nombre}"?`)) return;

  const { error } = await db.from('productos').delete().eq('id', p.id);
  if (error) {
    alert('Error al eliminar producto: ' + error.message);
    return;
  }
  await cargarProductos();
  if (typeof _poblarSelectProductosCompra === 'function') {
    await _poblarSelectProductosCompra();
  }
}

function _actualizarValoracionInventarioSql(productosLista) {
  const elMonto = document.getElementById('sku-total-inventario-usd');
  const elMeta = document.getElementById('sku-resumen-inventario-meta');
  if (!elMonto || !elMeta) return;

  const lista = productosLista || [];
  let totalCostoUsd = 0;
  let totalUnidades = 0;
  let skusConStock = 0;

  for (const p of lista) {
    const stockNum = Number(p.stock || 0);
    const costoNum = Number(p.costo_usd || 0);
    if (stockNum > 0) {
      totalUnidades += stockNum;
      totalCostoUsd += stockNum * costoNum;
      skusConStock += 1;
    }
  }

  elMonto.textContent = _formatearUsdSku(totalCostoUsd);
  elMeta.textContent = `${skusConStock} SKU con existencia · ${totalUnidades.toLocaleString('es-VE')} und. en total`;
}

async function _cargarTopsSkuSql(productosLista) {
  _actualizarValoracionInventarioSql(productosLista);

  const ulTop3 = document.getElementById('top-3-mas-vendidos');
  const ulTop10Cero = document.getElementById('top-10-cero-inventario');
  if (!ulTop3 || !ulTop10Cero) return;

  const mapaProd = new Map((productosLista || []).map(p => [String(p.id), p]));

  const enCero = (productosLista || [])
    .filter(p => Number(p.stock || 0) <= 0 && p.activo !== false)
    .slice(0, 10);

  if (enCero.length === 0) {
    ulTop10Cero.innerHTML = '<li class="sku-top-item"><span style="color:#64748b;">No hay productos en 0 de inventario.</span></li>';
  } else {
    ulTop10Cero.innerHTML = enCero.map((p, idx) => `
      <li class="sku-top-item">
        <span><strong>#${idx + 1}</strong> ${_escaparHtmlSku(_obtenerSkuTextoLocal(p))} · ${_escaparHtmlSku(p.nombre || '')}</span>
        <span style="color:#dc2626; font-weight:700; white-space:nowrap;">0 und.</span>
      </li>
    `).join('');
  }

  const ventasCantPorProd = new Map();
  try {
    const [{ data: ventasSql }, { data: itemsVentaSql }] = await Promise.all([
      db.from('ventas').select('*'),
      db.from('venta_items').select('*')
    ]);

    const ventasValidasIds = new Set(
      (ventasSql || [])
        .filter(v => {
          if (!v) return false;
          if (v.anulada === true || v.eliminada === true) return false;
          const est = String(v.estado || v.estatus || '').trim().toLowerCase();
          return !['anulada', 'anulado', 'eliminada', 'eliminado', 'cancelada', 'cancelado'].includes(est);
        })
        .map(v => String(v.id))
    );

    for (const it of (itemsVentaSql || [])) {
      if (!it || !it.producto_id) continue;
      if (it.venta_id && ventasValidasIds.size > 0 && !ventasValidasIds.has(String(it.venta_id))) continue;
      const pid = String(it.producto_id);
      const cant = Number(it.cantidad || it.unidades || 0);
      if (cant > 0) {
        ventasCantPorProd.set(pid, (ventasCantPorProd.get(pid) || 0) + cant);
      }
    }
  } catch (_) {}

  const top3 = Array.from(ventasCantPorProd.entries())
    .map(([pid, totalVend]) => ({
      producto: mapaProd.get(pid),
      totalVend
    }))
    .filter(x => x.producto)
    .sort((a, b) => b.totalVend - a.totalVend)
    .slice(0, 3);

  if (top3.length === 0) {
    ulTop3.innerHTML = '<li class="sku-top-item"><span style="color:#64748b;">Sin ventas registradas en SQL todavía.</span></li>';
  } else {
    ulTop3.innerHTML = top3.map((x, idx) => `
      <li class="sku-top-item">
        <span><strong>#${idx + 1}</strong> ${_escaparHtmlSku(_obtenerSkuTextoLocal(x.producto))} · ${_escaparHtmlSku(x.producto.nombre || '')}</span>
        <span style="color:#15803d; font-weight:700; white-space:nowrap;">${x.totalVend} und.</span>
      </li>
    `).join('');
  }
}

function _filtrarListaSkuLocal(lista) {
  const texto = (document.getElementById('filtro-sku-texto')?.value || '').trim().toLowerCase();
  const cat = (document.getElementById('filtro-sku-categoria')?.value || '').trim().toLowerCase();
  const ret = document.getElementById('filtro-sku-retornable')?.value || '';
  const stockFiltro = document.getElementById('filtro-sku-stock')?.value || '';
  const estadoFiltro = document.getElementById('filtro-sku-estado')?.value || '';

  return (lista || []).filter(p => {
    const skuTxt = _obtenerSkuTextoLocal(p).toLowerCase();
    const nomTxt = String(p.nombre || '').toLowerCase();
    const provTxt = String(p.proveedor_marca || '').toLowerCase();
    const catTxt = String(p.categoria_nombre || '').toLowerCase();
    const stockNum = Number(p.stock || 0);
    const activo = Boolean(p.activo);

    if (texto && !skuTxt.includes(texto) && !nomTxt.includes(texto) && !provTxt.includes(texto) && !catTxt.includes(texto)) {
      return false;
    }
    if (cat && catTxt !== cat) return false;
    if (ret === 'retornable' && !p.envase_retornable) return false;
    if (ret === 'no_retornable' && p.envase_retornable) return false;
    if (stockFiltro === 'con_stock' && stockNum <= 0) return false;
    if (stockFiltro === 'cero' && stockNum > 0) return false;
    if (stockFiltro === 'bajo' && stockNum > 10) return false;
    if (estadoFiltro === 'activo' && !activo) return false;
    if (estadoFiltro === 'inactivo' && activo) return false;

    return true;
  });
}

async function aplicarFiltrosSkuLocal() {
  const tbody = document.getElementById('tabla-productos');
  if (!tbody) return;

  const [{ data, error }, tasaActual] = await Promise.all([
    db.from('productos').select('*').order('id', { ascending: true }),
    typeof obtenerTasaActiva === 'function' ? obtenerTasaActiva(false) : Promise.resolve(null)
  ]);

  if (error) {
    tbody.innerHTML = `<tr><td colspan="9">Error: ${_escaparHtmlSku(error.message)}</td></tr>`;
    return;
  }

  const filtrados = _filtrarListaSkuLocal(data || []);
  if (filtrados.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay productos que coincidan con los filtros seleccionados.</td></tr>';
    return;
  }

  tbody.innerHTML = filtrados.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const activo = Boolean(p.activo);
    const skuTexto = _obtenerSkuTextoLocal(p);
    const catTexto = p.categoria_nombre || 'General';

    const thumbHtml = p.imagen_url
      ? `<img src="${_escaparHtmlSku(p.imagen_url)}" alt="${_escaparHtmlSku(skuTexto)}" class="sku-thumb" />`
      : `<span class="sku-thumb-empty">SKU</span>`;

    const envaseTexto = p.envase_retornable
      ? `Retornable (${p.tipo_envase_retornable || 'Casillero'})`
      : 'No retornable';

    const preciosLineas = [
      `N: ${_formatearUsdSku(p.precio_usd)}`,
      p.precio_mayorista_usd != null ? `M: ${_formatearUsdSku(p.precio_mayorista_usd)}` : null,
      p.precio_distribuidor_usd != null ? `D: ${_formatearUsdSku(p.precio_distribuidor_usd)}` : null
    ].filter(Boolean).join(' · ');

    const precioBsTexto = tasaActual
      ? _formatearBsSku(Number(p.precio_usd || 0) * Number(tasaActual))
      : 'Sin tasa hoy';

    const { tipoEmpaque, unidadesPorCaja } = _obtenerEmpaqueLocal(p);
    const empaqueTexto = unidadesPorCaja > 1 ? `${tipoEmpaque} (${unidadesPorCaja} und)` : `${tipoEmpaque}`;
    const stockNum = Number(p.stock || 0);
    const costoUnitNum = Number(p.costo_usd || 0);
    const totalCostoSkuUsd = stockNum * costoUnitNum;

    return `
      <tr>
        <td>
          <div style="display:flex; align-items:center; gap:7px;">
            ${thumbHtml}
            <strong style="white-space:nowrap;">${_escaparHtmlSku(skuTexto)}</strong>
          </div>
        </td>
        <td>
          <strong>${_escaparHtmlSku(p.nombre)}</strong>
          <div class="sku-mini-line">
            <span class="sku-badge-cat">${_escaparHtmlSku(catTexto)}</span>
            ${p.proveedor_marca ? ` · ${_escaparHtmlSku(p.proveedor_marca)}` : ''}
          </div>
        </td>
        <td><span style="font-size:11.5px;">${_escaparHtmlSku(envaseTexto)}</span></td>
        <td><span style="font-size:11.5px;">${_escaparHtmlSku(preciosLineas)}</span></td>
        <td>
          <span>${_formatearUsdSku(costoUnitNum)}</span>
          <span class="sku-costo-total-line">Total: ${_formatearUsdSku(totalCostoSkuUsd)}</span>
        </td>
        <td>${_escaparHtmlSku(precioBsTexto)}</td>
        <td>
          <strong style="color:${stockNum <= 0 ? '#dc2626' : '#0f172a'};">${stockNum} und.</strong>
          <span class="sku-mini-line">${_escaparHtmlSku(empaqueTexto)}${p.peso_unitario_kg != null ? ` · ${Number(p.peso_unitario_kg)}kg` : ''}${p.fecha_vencimiento ? ` · V:${_escaparHtmlSku(p.fecha_vencimiento)}` : ''}</span>
        </td>
        <td>
          <span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}" style="font-size:11px; padding:2px 7px; white-space:nowrap;">
            ${activo ? 'Activo' : 'Inactivo'}
          </span>
        </td>
        <td style="white-space:nowrap;">
          <div class="sku-row-actions">
            <button type="button" class="btn-accion-admin sku-btn-hist" onclick="abrirHistorialSku('${idEsc}')">Historial</button>
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarProducto('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="alternarEstadoProducto('${idEsc}')">${activo ? 'Off' : 'On'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarProducto('${idEsc}')">Borrar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function limpiarFiltrosSku() {
  const fTxt = document.getElementById('filtro-sku-texto');
  const fCat = document.getElementById('filtro-sku-categoria');
  const fRet = document.getElementById('filtro-sku-retornable');
  const fStk = document.getElementById('filtro-sku-stock');
  const fEst = document.getElementById('filtro-sku-estado');

  if (fTxt) fTxt.value = '';
  if (fCat) fCat.value = '';
  if (fRet) fRet.value = '';
  if (fStk) fStk.value = '';
  if (fEst) fEst.value = '';

  aplicarFiltrosSkuLocal();
}

async function abrirModalListaPreciosPdf() {
  const overlay = document.getElementById('modal-lista-precios-pdf-overlay');
  if (!overlay) return;
  await _poblarSelectsCategoriasSku();
  overlay.style.display = 'flex';
}

function cerrarModalListaPreciosPdf() {
  const overlay = document.getElementById('modal-lista-precios-pdf-overlay');
  if (overlay) overlay.style.display = 'none';
}

function _obtenerPrecioSegunTipoClienteSku(prod, tipoCliente) {
  const normal = Number(prod.precio_usd || 0);
  if (tipoCliente === 'mayorista') {
    return prod.precio_mayorista_usd != null ? Number(prod.precio_mayorista_usd) : normal;
  }
  if (tipoCliente === 'distribuidor') {
    return prod.precio_distribuidor_usd != null ? Number(prod.precio_distribuidor_usd) : normal;
  }
  return normal;
}

async function generarListaPreciosPdfSql(event) {
  event.preventDefault();

  const tipoCliente = document.getElementById('pdf-tipo-cliente')?.value || 'normal';
  const categoriaIdFiltro = document.getElementById('pdf-categoria-id')?.value || '';

  const [empresaInfo, { data: productosSql, error }, tasaActual] = await Promise.all([
    _obtenerDatosEmpresaDesdeAdminSql(),
    db.from('productos').select('*').order('nombre', { ascending: true }),
    typeof obtenerTasaActiva === 'function' ? obtenerTasaActiva(false) : Promise.resolve(null)
  ]);

  if (error) {
    alert('Error al cargar productos desde SQL: ' + error.message);
    return;
  }

  let lista = (productosSql || []).filter(p => p.activo !== false);
  if (categoriaIdFiltro) {
    lista = lista.filter(p => String(p.categoria_id || '') === String(categoriaIdFiltro));
  }

  const etiquetasCliente = {
    normal: 'Cliente Normal',
    mayorista: 'Cliente Mayorista',
    distribuidor: 'Cliente Distribuidor'
  };

  const gruposMap = new Map();
  for (const p of lista) {
    const catNombre = (p.categoria_nombre || 'General').trim() || 'General';
    if (!gruposMap.has(catNombre)) {
      gruposMap.set(catNombre, []);
    }
    gruposMap.get(catNombre).push(p);
  }

  const ventana = window.open('', '_blank', 'width=800,height=980');
  if (!ventana) {
    alert('Permite las ventanas emergentes en tu navegador para generar el PDF.');
    return;
  }

  let catIndex = 0;
  const seccionesHtml = Array.from(gruposMap.entries()).map(([catNombre, itemsCat]) => {
    const pal = _obtenerPaletaCategoria(catNombre, catIndex++);

    const filas = itemsCat.map((p, idx) => {
      const precioUsd = _obtenerPrecioSegunTipoClienteSku(p, tipoCliente);
      const precioBs = tasaActual ? _formatearBsSku(precioUsd * Number(tasaActual)) : '—';
      const { tipoEmpaque, unidadesPorCaja } = _obtenerEmpaqueLocal(p);
      const empaqueTxt = unidadesPorCaja > 1 ? `${tipoEmpaque} x${unidadesPorCaja}` : tipoEmpaque;

      return `
        <tr style="background:${idx % 2 === 1 ? pal.bg : '#ffffff'};">
          <td class="col-sku">${_escaparHtmlSku(_obtenerSkuTextoLocal(p))}</td>
          <td class="col-prod">
            <span class="prod-nom">${_escaparHtmlSku(p.nombre || '')}</span>
            ${p.proveedor_marca ? `<span class="prod-marca"> · ${_escaparHtmlSku(p.proveedor_marca)}</span>` : ''}
          </td>
          <td class="col-emp">${_escaparHtmlSku(empaqueTxt)}</td>
          <td class="col-usd" style="color:${pal.accent};">${_formatearUsdSku(precioUsd)}</td>
          <td class="col-bs">${_escaparHtmlSku(precioBs)}</td>
        </tr>
      `;
    }).join('');

    return `
      <section class="cat-card" style="border-left:3.5px solid ${pal.border};">
        <div class="cat-head" style="background:${pal.bg}; border-bottom:1px solid ${pal.border};">
          <span class="cat-tag" style="background:${pal.badgeBg}; color:${pal.badgeText};">
            ${_escaparHtmlSku(catNombre)}
          </span>
          <span class="cat-qty" style="color:${pal.badgeText};">${itemsCat.length} ítems</span>
        </div>
        <table class="price-table">
          <thead>
            <tr>
              <th style="width:13%;">SKU</th>
              <th style="width:45%;">Producto</th>
              <th style="width:16%;">Empaque</th>
              <th style="width:13%; text-align:right;">USD</th>
              <th style="width:13%; text-align:right;">Bs.</th>
            </tr>
          </thead>
          <tbody>
            ${filas}
          </tbody>
        </table>
      </section>
    `;
  }).join('');

  const subEmpresa = [empresaInfo.rif, empresaInfo.telefono].filter(Boolean).join(' · ');

  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Lista de Precios - ${_escaparHtmlSku(etiquetasCliente[tipoCliente] || 'Cliente')}</title>
      <style>
        @page { size: portrait; margin: 10mm; }
        * { box-sizing: border-box; }
        body {
          font-family: 'Segoe UI', Arial, sans-serif;
          margin: 0;
          padding: 10px;
          color: #1e293b;
          background: #ffffff;
        }
        .doc-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: 9px;
          background: #0f172a;
          color: #f8fafc;
          margin-bottom: 12px;
          border-bottom: 3px solid #38bdf8;
        }
        .doc-brand { display: flex; align-items: center; gap: 11px; }
        .doc-logo {
          max-height: 46px;
          max-width: 115px;
          object-fit: contain;
          background: #ffffff;
          padding: 3px 5px;
          border-radius: 6px;
        }
        .doc-title { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: 0.2px; }
        .doc-sub { font-size: 10.5px; color: #cbd5e1; margin-top: 2px; }
        .doc-meta { text-align: right; font-size: 10.5px; line-height: 1.4; }
        .doc-pill {
          display: inline-block;
          background: #e0f2fe;
          color: #0369a1;
          font-weight: 700;
          padding: 1.5px 8px;
          border-radius: 999px;
          font-size: 10px;
          margin-bottom: 2px;
        }
        .cat-card {
          margin-bottom: 10px;
          border: 1px solid #e2e8f0;
          border-radius: 7px;
          overflow: hidden;
          break-inside: avoid;
        }
        .cat-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 4.5px 9px;
        }
        .cat-tag {
          font-size: 10.5px;
          font-weight: 700;
          padding: 1.5px 8px;
          border-radius: 999px;
          letter-spacing: 0.2px;
        }
        .cat-qty { font-size: 10px; font-weight: 600; }
        .price-table { width: 100%; border-collapse: collapse; }
        .price-table th {
          padding: 4.5px 7px;
          font-size: 9.5px;
          text-transform: uppercase;
          letter-spacing: 0.3px;
          color: #64748b;
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
          text-align: left;
          font-weight: 700;
        }
        .price-table td {
          padding: 4.5px 7px;
          font-size: 10px;
          line-height: 1.25;
          border-bottom: 1px solid #f1f5f9;
          vertical-align: middle;
        }
        .col-sku { font-weight: 700; color: #334155; white-space: nowrap; font-size: 9.5px !important; }
        .col-prod { line-height: 1.25; }
        .prod-nom { font-weight: 600; color: #0f172a; font-size: 10px; }
        .prod-marca { font-size: 9px; color: #64748b; font-weight: 400; }
        .col-emp { color: #475569; white-space: nowrap; font-size: 9.5px !important; }
        .col-usd { text-align: right !important; font-weight: 700; white-space: nowrap; font-size: 10px !important; }
        .col-bs { text-align: right !important; color: #334155; white-space: nowrap; font-size: 9.5px !important; }
        .doc-empty { padding: 20px; text-align: center; font-size: 11px; color: #64748b; border: 1px dashed #cbd5e1; border-radius: 8px; }
        .doc-foot {
          margin-top: 8px;
          padding-top: 6px;
          border-top: 1px solid #e2e8f0;
          display: flex;
          justify-content: space-between;
          font-size: 9.5px;
          color: #64748b;
        }
        @media print {
          body { padding: 0; }
          .doc-banner, .cat-head, .cat-tag, .price-table th, .price-table tr, .doc-pill {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      </style>
    </head>
    <body>
      <header class="doc-banner">
        <div class="doc-brand">
          ${empresaInfo.logo ? `<img src="${_escaparHtmlSku(empresaInfo.logo)}" class="doc-logo" alt="Logo" />` : ''}
          <div>
            <h1 class="doc-title">${_escaparHtmlSku(empresaInfo.nombre)}</h1>
            ${subEmpresa ? `<div class="doc-sub">${_escaparHtmlSku(subEmpresa)}</div>` : ''}
          </div>
        </div>
        <div class="doc-meta">
          <div class="doc-pill">${_escaparHtmlSku(etiquetasCliente[tipoCliente] || 'Cliente')}</div>
          <div><strong>Lista de Precios</strong> · ${_escaparHtmlSku(new Date().toISOString().slice(0, 10))}</div>
          ${tasaActual ? `<div>Tasa Ref.: ${_escaparHtmlSku(_formatearBsSku(tasaActual))}</div>` : ''}
        </div>
      </header>

      ${seccionesHtml || '<div class="doc-empty">No hay productos activos para esta selección.</div>'}

      <footer class="doc-foot">
        <span>${_escaparHtmlSku(empresaInfo.nombre)} · ${_escaparHtmlSku(etiquetasCliente[tipoCliente] || 'Cliente')}</span>
        <span>Total SKUs: ${lista.length}</span>
      </footer>

      <script>
        window.onload = function () {
          window.print();
          window.onafterprint = function () { window.close(); };
        };
      <\/script>
    </body>
    </html>
  `);
  ventana.document.close();
  cerrarModalListaPreciosPdf();
}

async function cargarProductos() {
  const tbody = document.getElementById('tabla-productos');
  if (!tbody) return;

  const [{ data, error }, categoriasSql] = await Promise.all([
    db.from('productos').select('*').order('id', { ascending: true }),
    _cargarCategoriasSkuSql()
  ]);

  if (error) {
    tbody.innerHTML = `<tr><td colspan="9">Error: ${_escaparHtmlSku(error.message)}</td></tr>`;
    return;
  }

  const lista = data || [];
  await _poblarSelectsCategoriasSku(categoriasSql);
  await _cargarTopsSkuSql(lista);

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay productos registrados. Haz clic en "+ Agregar Nuevo SKU".</td></tr>';
    return;
  }

  await aplicarFiltrosSkuLocal();
}
