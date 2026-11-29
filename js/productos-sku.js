// js/productos-sku.js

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

function obtenerPlantillaSubpestanaSku() {
  return `
    <style>
      .sku-compact-card { box-shadow:none; border:1px solid #e5e7eb; padding:14px 16px; }
      .sku-header-bar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px; }
      .sku-actions-row { display:flex; gap:7px; flex-wrap:wrap; align-items:center; }
      .sku-tops-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:12px; margin-bottom:14px; }
      .sku-top-box { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; }
      .sku-top-title { margin:0 0 8px; font-size:13px; font-weight:700; color:#0f172a; display:flex; justify-content:space-between; align-items:center; }
      .sku-top-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:5px; }
      .sku-top-item { display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px; padding:4px 7px; background:#ffffff; border:1px solid #e5e7eb; border-radius:6px; }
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
      .sku-btn-sm { padding:4px 8px !important; font-size:11px !important; }
    </style>

    <div class="card sku-compact-card">
      <div class="sku-header-bar">
        <div>
          <h4 style="margin:0; font-size:16px;">Catálogo de Productos y Precios (SKU)</h4>
          <small style="color:#64748b; font-size:11.5px;">Consulta directa a SQL · Categorías, imagen de referencia, tops y listas PDF</small>
        </div>
        <div class="sku-actions-row">
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="abrirModalCategoriaSku()">
            + Crear Categoría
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

      <!-- TOP 3 MÁS VENDIDOS Y TOP 10 EN 0 DE INVENTARIO (100% SQL) -->
      <div class="sku-tops-grid">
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
              <th>Costo</th>
              <th>Precio Bs.</th>
              <th>Stock / Empaque</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody id="tabla-productos">
            <tr><td colspan="9">Cargando productos desde SQL...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL CREAR CATEGORÍA EN SQL -->
    <div id="modal-categoria-sku-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:480px; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 style="margin:0; font-size:16px;">Crear Nueva Categoría de Productos</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Se guarda directamente en SQL (categorias_productos).</p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalCategoriaSku()">Cerrar</button>
        </div>

        <form onsubmit="guardarCategoriaSkuSql(event)" style="margin-top:12px;">
          <div style="margin-bottom:10px;">
            <label for="cat-sku-nombre">Nombre de la Categoría *</label>
            <input id="cat-sku-nombre" type="text" placeholder="Ej: Bebidas, Maltas, Licores, Alimentos" required />
          </div>
          <div>
            <label for="cat-sku-desc">Descripción (Opcional)</label>
            <input id="cat-sku-desc" type="text" placeholder="Ej: Línea de consumo masivo" />
          </div>
          <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:8px;">
            <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" onclick="cerrarModalCategoriaSku()">Cancelar</button>
            <button type="submit" class="btn-accion-admin btn-activar-usr sku-btn-sm">Guardar Categoría</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL GENERAR LISTA DE PRECIOS PDF POR TIPO DE CLIENTE -->
    <div id="modal-lista-precios-pdf-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:560px; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
          <div>
            <h4 style="margin:0; font-size:16px;">Generar Lista de Precios en PDF</h4>
            <p style="margin:3px 0 0; font-size:12px; color:#64748b;">Selecciona tipo de cliente, categoría y logo de empresa desde SQL.</p>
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
              <label for="pdf-categoria-id">Filtrar por Categoría</label>
              <select id="pdf-categoria-id">
                <option value="">Todas las categorías</option>
              </select>
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="pdf-empresa-nombre">Nombre de la Empresa</label>
              <input id="pdf-empresa-nombre" type="text" placeholder="Ej: Distribuidora / Empresa" />
            </div>
            <div>
              <label for="pdf-empresa-rif">RIF / Teléfono (Opcional)</label>
              <input id="pdf-empresa-rif" type="text" placeholder="Ej: J-00000000-0 · 0414-0000000" />
            </div>
          </div>

          <div style="margin-top:8px;">
            <label for="pdf-logo-archivo">Logo de la Empresa (Imagen opcional, guardado en SQL)</label>
            <input id="pdf-logo-archivo" type="file" accept="image/*" onchange="previsualizarLogoPdfSku(event)" style="font-size:12px;" />
            <input id="pdf-logo-actual-sql" type="hidden" value="" />
            <div id="pdf-logo-preview-wrap" style="margin-top:6px; display:none; align-items:center; gap:8px;">
              <img id="pdf-logo-preview-img" src="" alt="Logo empresa" style="height:38px; max-width:120px; object-fit:contain; border:1px solid #e2e8f0; border-radius:6px; padding:2px; background:#fff;" />
              <button type="button" class="btn-accion-admin btn-eliminar-usr sku-btn-sm" onclick="quitarLogoPdfSku()">Quitar Logo</button>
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
                <button type="button" class="btn-accion-admin btn-secundario-admin sku-btn-sm" style="white-space:nowrap;" onclick="abrirModalCategoriaSku()">+ Cat.</button>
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
    .from('categorias_productos')
    .select('id, nombre, activa')
    .order('nombre', { ascending: true });

  if (error) return [];
  return (data || []).filter(c => c.activa !== false);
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

function abrirModalCategoriaSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (!overlay) return;
  document.getElementById('cat-sku-nombre').value = '';
  document.getElementById('cat-sku-desc').value = '';
  overlay.style.display = 'flex';
  document.getElementById('cat-sku-nombre').focus();
}

function cerrarModalCategoriaSku() {
  const overlay = document.getElementById('modal-categoria-sku-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function guardarCategoriaSkuSql(event) {
  event.preventDefault();
  const nombre = document.getElementById('cat-sku-nombre').value.trim();
  const descripcion = document.getElementById('cat-sku-desc').value.trim() || null;
  const msg = document.getElementById('msg-producto');

  if (!nombre) return;

  const { data: creada, error } = await db
    .from('categorias_productos')
    .insert({ nombre, descripcion, activa: true })
    .select('id, nombre')
    .single();

  if (error) {
    alert('Error al crear categoría en SQL: ' + error.message);
    return;
  }

  await _poblarSelectsCategoriasSku();
  const selModal = document.getElementById('prod-categoria');
  if (selModal && creada?.id) selModal.value = String(creada.id);

  if (msg) msg.textContent = `Categoría "${nombre}" creada en SQL.`;
  cerrarModalCategoriaSku();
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
  const categoriaIdVal = selCat && selCat.value ? Number(selCat.value) : null;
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

  const query = id
    ? db.from('productos').update(payload).eq('id', id)
    : db.from('productos').insert({ ...payload, activo: true });

  const { error } = await query;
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

async function _cargarTopsSkuSql(productosLista) {
  const ulTop3 = document.getElementById('top-3-mas-vendidos');
  const ulTop10Cero = document.getElementById('top-10-cero-inventario');
  if (!ulTop3 || !ulTop10Cero) return;

  const mapaProd = new Map((productosLista || []).map(p => [String(p.id), p]));

  // Top 10 en 0 de inventario desde SQL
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

  // Top 3 más vendidos desde SQL (ventas / venta_items)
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
        <td>${_formatearUsdSku(p.costo_usd)}</td>
        <td>${_escaparHtmlSku(precioBsTexto)}</td>
        <td>
          <strong style="color:${stockNum <= 0 ? '#dc2626' : '#0f172a'};">${stockNum} und.</strong>
          <span class="sku-mini-line">${_escaparHtmlSku(empaqueTexto)}${p.peso_unitario_kg != null ? ` · ${Number(p.peso_unitario_kg)}kg` : ''}${p.fecha_vencimiento ? ` · V:${_escaparHtmlSku(p.fecha_vencimiento)}` : ''}</span>
        </td>
        <td>
          <span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}" style="font-size:11px; padding:2px 7px;">
            ${activo ? 'Activo' : 'Inactivo'}
          </span>
        </td>
        <td>
          <div class="acciones-usuario-grupo" style="gap:4px;">
            <button type="button" class="btn-accion-admin btn-editar-usr sku-btn-sm" onclick="editarProducto('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'} sku-btn-sm" onclick="alternarEstadoProducto('${idEsc}')">${activo ? 'Off' : 'On'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr sku-btn-sm" onclick="eliminarProducto('${idEsc}')">Borrar</button>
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

  const { data: cfg } = await db
    .from('config_empresa_sku')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  document.getElementById('pdf-empresa-nombre').value = cfg?.nombre_empresa || 'Empresa';
  document.getElementById('pdf-empresa-rif').value = cfg?.rif_empresa || '';
  const logoSql = cfg?.logo_url || '';
  document.getElementById('pdf-logo-actual-sql').value = logoSql;
  document.getElementById('pdf-logo-archivo').value = '';

  const wrapLogo = document.getElementById('pdf-logo-preview-wrap');
  const imgLogo = document.getElementById('pdf-logo-preview-img');
  if (logoSql && imgLogo && wrapLogo) {
    imgLogo.src = logoSql;
    wrapLogo.style.display = 'inline-flex';
  } else if (wrapLogo) {
    wrapLogo.style.display = 'none';
  }

  overlay.style.display = 'flex';
}

function cerrarModalListaPreciosPdf() {
  const overlay = document.getElementById('modal-lista-precios-pdf-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function previsualizarLogoPdfSku(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await _leerArchivoComoDataUrlSku(file);
    document.getElementById('pdf-logo-actual-sql').value = dataUrl || '';
    const wrap = document.getElementById('pdf-logo-preview-wrap');
    const img = document.getElementById('pdf-logo-preview-img');
    if (img && dataUrl) img.src = dataUrl;
    if (wrap && dataUrl) wrap.style.display = 'inline-flex';
  } catch (err) {
    alert(err.message);
  }
}

function quitarLogoPdfSku() {
  document.getElementById('pdf-logo-actual-sql').value = '';
  const inputFile = document.getElementById('pdf-logo-archivo');
  if (inputFile) inputFile.value = '';
  const wrap = document.getElementById('pdf-logo-preview-wrap');
  const img = document.getElementById('pdf-logo-preview-img');
  if (img) img.src = '';
  if (wrap) wrap.style.display = 'none';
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
  const nombreEmpresa = (document.getElementById('pdf-empresa-nombre')?.value || 'Empresa').trim() || 'Empresa';
  const rifEmpresa = (document.getElementById('pdf-empresa-rif')?.value || '').trim();
  const logoUrl = (document.getElementById('pdf-logo-actual-sql')?.value || '').trim();

  // Guardar configuración de empresa y logo en SQL sin usar navegador
  await db
    .from('config_empresa_sku')
    .upsert({
      id: 1,
      nombre_empresa: nombreEmpresa,
      rif_empresa: rifEmpresa || null,
      logo_url: logoUrl || null,
      actualizado_en: new Date().toISOString()
    });

  const [{ data: productosSql, error }, tasaActual] = await Promise.all([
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

  const ventana = window.open('', '_blank', 'width=900,height=720');
  if (!ventana) {
    alert('Permite las ventanas emergentes en tu navegador para generar el PDF.');
    return;
  }

  const filasHtml = lista.map(p => {
    const precioUsd = _obtenerPrecioSegunTipoClienteSku(p, tipoCliente);
    const precioBs = tasaActual ? _formatearBsSku(precioUsd * Number(tasaActual)) : '—';
    const { tipoEmpaque, unidadesPorCaja } = _obtenerEmpaqueLocal(p);
    const empaqueTxt = unidadesPorCaja > 1 ? `${tipoEmpaque} (${unidadesPorCaja} und)` : tipoEmpaque;

    return `
      <tr>
        <td>${_escaparHtmlSku(_obtenerSkuTextoLocal(p))}</td>
        <td><strong>${_escaparHtmlSku(p.nombre || '')}</strong></td>
        <td>${_escaparHtmlSku(p.categoria_nombre || 'General')}</td>
        <td>${_escaparHtmlSku(empaqueTxt)}</td>
        <td><strong>${_formatearUsdSku(precioUsd)}</strong></td>
        <td>${_escaparHtmlSku(precioBs)}</td>
      </tr>
    `;
  }).join('');

  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Lista de Precios - ${_escaparHtmlSku(etiquetasCliente[tipoCliente] || 'Cliente')}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 22px; color: #0f172a; }
        .hdr { display:flex; justify-content:space-between; align-items:center; gap:16px; border-bottom:2px solid #0f172a; padding-bottom:12px; margin-bottom:14px; }
        .hdr-left { display:flex; align-items:center; gap:12px; }
        .logo-pdf { max-height:58px; max-width:150px; object-fit:contain; }
        .empresa-nom { margin:0; font-size:18px; font-weight:700; }
        .empresa-sub { font-size:12px; color:#475569; margin-top:2px; }
        .hdr-right { text-align:right; font-size:12px; }
        table { width:100%; border-collapse:collapse; margin-top:8px; }
        th, td { border-bottom:1px solid #cbd5e1; padding:7px 8px; text-align:left; font-size:12px; }
        th { background:#f1f5f9; font-weight:700; }
        @media print { body { margin: 10px; } }
      </style>
    </head>
    <body>
      <div class="hdr">
        <div class="hdr-left">
          ${logoUrl ? `<img src="${_escaparHtmlSku(logoUrl)}" class="logo-pdf" alt="Logo" />` : ''}
          <div>
            <h2 class="empresa-nom">${_escaparHtmlSku(nombreEmpresa)}</h2>
            ${rifEmpresa ? `<div class="empresa-sub">${_escaparHtmlSku(rifEmpresa)}</div>` : ''}
          </div>
        </div>
        <div class="hdr-right">
          <div><strong>Lista de Precios: ${_escaparHtmlSku(etiquetasCliente[tipoCliente] || 'Cliente')}</strong></div>
          <div>Fecha: ${_escaparHtmlSku(new Date().toISOString().slice(0, 10))}</div>
          ${tasaActual ? `<div>Tasa Ref.: ${_escaparHtmlSku(_formatearBsSku(tasaActual))}</div>` : ''}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Producto</th>
            <th>Categoría</th>
            <th>Presentación</th>
            <th>Precio USD</th>
            <th>Precio Bs.</th>
          </tr>
        </thead>
        <tbody>
          ${filasHtml || '<tr><td colspan="6">No hay productos activos para esta lista.</td></tr>'}
        </tbody>
      </table>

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
