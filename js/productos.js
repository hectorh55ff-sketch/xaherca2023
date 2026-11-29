// js/productos.js

if (typeof formatoVES !== 'function') {
  window.formatoVES = function (monto) {
    return 'Bs. ' + Number(monto || 0).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    });
  };
}

let _cacheCasilleros = [];
let _cacheProductos = [];
let _cacheCompras = [];
let _canalRealtimeProductos = null;

function _formatoUSD(valor) {
  const num = Number(valor || 0);
  return `$ ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

function _formatoBsLocal(valor) {
  const num = Number(valor || 0);
  return formatoVES(num);
}

function _escapar(txt) {
  return String(txt ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _obtenerSkuProducto(p) {
  if (!p) return '';
  return p.codigo_sku || p.sku || '';
}

function iniciarRealtimeProductos() {
  if (_canalRealtimeProductos || typeof db === 'undefined' || typeof db.channel !== 'function') {
    return;
  }

  _canalRealtimeProductos = db
    .channel('sync-productos-casilleros-compras')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'casilleros' }, async () => {
      if (document.getElementById('tabla-casilleros')) {
        await cargarCasilleros();
        _poblarOpcionesEnvaseRetornable();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, async () => {
      if (document.getElementById('tabla-productos')) {
        await cargarProductos();
        _poblarSelectProductosCompra();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'compras' }, async () => {
      if (document.getElementById('tabla-compras')) {
        await cargarCompras();
      }
    })
    .subscribe();
}

window.onTasaActualizadaRealtime = async function () {
  if (document.getElementById('tabla-productos')) {
    await cargarProductos();
  }
  if (document.getElementById('compra-tasa')) {
    const tasa = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;
    if (tasa) {
      document.getElementById('compra-tasa').value = Number(tasa);
    }
  }
};

async function cargarModuloProductos() {
  if (typeof inyectarEstilosBotonesAdmin === 'function') {
    inyectarEstilosBotonesAdmin();
  }
  iniciarRealtimeProductos();

  const contenedor = document.getElementById('contenedor-productos');
  if (!contenedor) return;

  if (typeof tienePermiso === 'function' && !tienePermiso('productos_casilleros')) {
    contenedor.innerHTML = '<p>No tienes permisos para ver Productos, Casilleros y Compras.</p>';
    return;
  }

  const tasaHoy = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(true) : null;

  contenedor.innerHTML = `
    <!-- CASILLEROS / ENVASES RETORNABLES -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0;">Casilleros y Envases Retornables</h4>
        <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalCasillero()">
          + Nuevo Tipo de Casillero
        </button>
      </div>
      <div id="msg-casillero" class="ok-msg"></div>

      <table>
        <thead>
          <tr>
            <th>Tipo de Casillero</th>
            <th>Código</th>
            <th>En Almacén</th>
            <th>En Clientes (Préstamos)</th>
            <th>Por Pagar Proveedor</th>
            <th>Total Neto</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-casilleros">
          <tr><td colspan="8">Cargando casilleros...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA CREAR / EDITAR TIPO DE CASILLERO -->
    <div id="modal-casillero-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:680px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-casillero" style="margin:0; font-size:18px;">Crear Nuevo Tipo de Casillero</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Defina el nombre del envase retornable y su existencia inicial en almacén.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cerrar</button>
        </div>

        <form onsubmit="guardarCasillero(event)" style="margin-top:12px;">
          <input id="cas-id" type="hidden" />
          <div class="grid">
            <div>
              <label for="cas-codigo">Identificador / Código</label>
              <input id="cas-codigo" type="text" placeholder="Ej: cesta_malta_24" required />
            </div>
            <div>
              <label for="cas-nombre">Nombre del Tipo de Casillero *</label>
              <input id="cas-nombre" type="text" placeholder="Ej: Cesta Malta 24x" required />
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="cas-stock">En Almacén (und.)</label>
              <input id="cas-stock" type="number" step="1" min="0" value="0" required />
            </div>
            <div>
              <label for="cas-clientes">En Clientes / Préstamos (und.)</label>
              <input id="cas-clientes" type="number" step="1" min="0" value="0" required />
            </div>
            <div>
              <label for="cas-proveedor">Por Pagar Proveedor (und.)</label>
              <input id="cas-proveedor" type="number" step="1" value="0" required />
            </div>
          </div>

          <div>
            <label for="cas-descripcion">Descripción / Observación</label>
            <input id="cas-descripcion" type="text" placeholder="Opcional" />
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cancelar</button>
            <button type="submit" id="btn-guardar-casillero" class="btn-accion-admin btn-activar-usr">Crear Tipo de Casillero</button>
          </div>
        </form>
      </div>
    </div>

    <!-- PRODUCTOS / SKU -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0;">Catálogo de Productos y Precios (SKU)</h4>
        <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalProducto()">
          + Agregar Nuevo SKU
        </button>
      </div>
      <div id="msg-producto" class="ok-msg"></div>

      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Producto / Marca</th>
            <th>Envase Retornable</th>
            <th>Precios USD (N / M / D)</th>
            <th>Costo USD</th>
            <th>Precio Bs. (Tasa Hoy)</th>
            <th>Stock / Empaque / Peso / Venc.</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-productos">
          <tr><td colspan="9">Cargando productos...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA CREAR / EDITAR SKU -->
    <div id="modal-sku-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:840px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-sku" style="margin:0; font-size:18px;">Agregar Nuevo SKU al Inventario</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Configura nombre, proveedor/marca, precios de venta (Normal, Mayorista, Distribuidor), costo, empaque/caja, envase retornable, existencia y vencimiento.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalProducto()">Cerrar</button>
        </div>

        <form onsubmit="guardarProducto(event)" style="margin-top:12px;">
          <input id="prod-id" type="hidden" />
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
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalProducto()">Cancelar</button>
            <button type="submit" id="btn-guardar-sku" class="btn-accion-admin btn-activar-usr">Guardar Nuevo SKU</button>
          </div>
        </form>
      </div>
    </div>

    <!-- COMPRAS -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <h4>Registro de Compras (Entrada de Inventario)</h4>
      <form onsubmit="registrarCompraProducto(event)">
        <div class="grid">
          <div>
            <label for="compra-doc">Nro. Factura / Documento</label>
            <input id="compra-doc" type="text" placeholder="Ej: FAC-1042" />
          </div>
          <div>
            <label for="compra-proveedor">Proveedor</label>
            <input id="compra-proveedor" type="text" required />
          </div>
          <div>
            <label for="compra-fecha">Fecha de Compra</label>
            <input id="compra-fecha" type="date" value="${obtenerFechaHoyLocal()}" required />
          </div>
          <div>
            <label for="compra-tasa">Tasa de Cambio (Bs./USD)</label>
            <input id="compra-tasa" type="number" step="0.0001" min="0.0001" value="${tasaHoy || ''}" required />
          </div>
          <div>
            <label for="compra-producto">Producto</label>
            <select id="compra-producto" required onchange="autocompletarCostoCompra()">
              <option value="">Selecciona un producto...</option>
            </select>
          </div>
          <div>
            <label for="compra-cantidad">Cantidad</label>
            <input id="compra-cantidad" type="number" step="1" min="1" required />
          </div>
          <div>
            <label for="compra-costo">Costo Unitario Compra (USD)</label>
            <input id="compra-costo" type="number" step="0.0001" min="0.0001" required />
          </div>
        </div>

        <label for="compra-notas">Notas</label>
        <input id="compra-notas" type="text" placeholder="Observaciones de la compra..." />

        <div style="margin-top:10px;">
          <button type="submit" class="btn-accion-admin btn-primary-admin">Registrar Compra y Sumar Stock</button>
        </div>
        <div id="msg-compra" class="ok-msg"></div>
      </form>

      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Documento</th>
            <th>Proveedor</th>
            <th>Tasa</th>
            <th>Total USD</th>
            <th>Total Bs.</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-compras">
          <tr><td colspan="7">Cargando compras...</td></tr>
        </tbody>
      </table>
    </div>
  `;

  await cargarCasilleros();
  _poblarOpcionesEnvaseRetornable();
  await cargarProductos();
  _poblarSelectProductosCompra();
  await cargarCompras();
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

function abrirModalCasillero(casilleroId = null) {
  const overlay = document.getElementById('modal-casillero-overlay');
  const titulo = document.getElementById('titulo-modal-casillero');
  const btnGuardar = document.getElementById('btn-guardar-casillero');

  if (casilleroId) {
    const c = _cacheCasilleros.find(x => String(x.id) === String(casilleroId));
    if (!c) return;
    if (titulo) titulo.textContent = `Editar Tipo de Casillero: ${c.codigo || ''}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios Casillero';

    document.getElementById('cas-id').value = c.id;
    document.getElementById('cas-codigo').value = c.codigo || '';
    document.getElementById('cas-nombre').value = c.nombre || '';
    document.getElementById('cas-stock').value = Number(c.stock_almacen || 0);
    document.getElementById('cas-clientes').value = Number(c.en_clientes || 0);
    document.getElementById('cas-proveedor').value = Number(c.por_pagar_proveedor || 0);
    document.getElementById('cas-descripcion').value = c.descripcion || '';
  } else {
    if (titulo) titulo.textContent = 'Crear Nuevo Tipo de Casillero';
    if (btnGuardar) btnGuardar.textContent = 'Crear Tipo de Casillero';

    document.getElementById('cas-id').value = '';
    document.getElementById('cas-codigo').value = '';
    document.getElementById('cas-nombre').value = '';
    document.getElementById('cas-stock').value = '0';
    document.getElementById('cas-clientes').value = '0';
    document.getElementById('cas-proveedor').value = '0';
    document.getElementById('cas-descripcion').value = '';
  }

  if (overlay) {
    overlay.style.display = 'flex';
    document.getElementById('cas-codigo').focus();
  }
}

function cerrarModalCasillero() {
  const overlay = document.getElementById('modal-casillero-overlay');
  if (overlay) overlay.style.display = 'none';
}

function editarCasillero(id) {
  abrirModalCasillero(id);
}

async function guardarCasillero(event) {
  event.preventDefault();
  const id = document.getElementById('cas-id').value;
  const msg = document.getElementById('msg-casillero');
  if (msg) msg.textContent = '';

  const payload = {
    codigo: document.getElementById('cas-codigo').value.trim(),
    nombre: document.getElementById('cas-nombre').value.trim(),
    stock_almacen: parseInt(document.getElementById('cas-stock').value, 10) || 0,
    en_clientes: parseInt(document.getElementById('cas-clientes').value, 10) || 0,
    por_pagar_proveedor: parseInt(document.getElementById('cas-proveedor').value, 10) || 0,
    descripcion: document.getElementById('cas-descripcion').value.trim() || null
  };

  const query = id
    ? db.from('casilleros').update(payload).eq('id', id)
    : db.from('casilleros').insert({ ...payload, activo: true });

  const { error } = await query;
  if (error) {
    alert('Error al guardar casillero: ' + error.message);
    return;
  }

  if (msg) msg.textContent = id ? 'Tipo de casillero actualizado correctamente.' : 'Tipo de casillero creado correctamente.';
  cerrarModalCasillero();
  await cargarCasilleros();
  _poblarOpcionesEnvaseRetornable();
}

async function alternarEstadoCasillero(id) {
  const c = _cacheCasilleros.find(x => String(x.id) === String(id));
  if (!c) return;

  const { error } = await db
    .from('casilleros')
    .update({ activo: !c.activo })
    .eq('id', c.id);

  if (error) {
    alert('Error al cambiar estado del casillero: ' + error.message);
    return;
  }
  await cargarCasilleros();
  _poblarOpcionesEnvaseRetornable();
}

async function eliminarCasillero(id) {
  const c = _cacheCasilleros.find(x => String(x.id) === String(id));
  if (!c) return;
  if (!confirm(`¿Eliminar el casillero "${c.codigo} - ${c.nombre}"?`)) return;

  const { error } = await db.from('casilleros').delete().eq('id', c.id);
  if (error) {
    alert('Error al eliminar casillero: ' + error.message);
    return;
  }
  await cargarCasilleros();
  _poblarOpcionesEnvaseRetornable();
}

async function cargarCasilleros() {
  const tbody = document.getElementById('tabla-casilleros');
  if (!tbody) return;

  const { data, error } = await db.from('casilleros').select('*').order('codigo', { ascending: true });
  if (error) {
    tbody.innerHTML = `<tr><td colspan="8">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  _cacheCasilleros = data || [];
  if (_cacheCasilleros.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay casilleros registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = _cacheCasilleros.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const activo = Boolean(c.activo);
    const enAlmacen = Number(c.stock_almacen || 0);
    const enClientes = Number(c.en_clientes || 0);
    const porPagar = Number(c.por_pagar_proveedor || 0);
    const totalNeto = enAlmacen + enClientes - porPagar;

    return `
      <tr>
        <td>
          <strong>${_escapar(c.nombre)}</strong>
          ${c.descripcion ? `<br /><small style="color:#6b7280;">${_escapar(c.descripcion)}</small>` : ''}
        </td>
        <td style="color:#6b7280;">${_escapar(c.codigo)}</td>
        <td><strong>${enAlmacen} und.</strong></td>
        <td><strong>${enClientes} und.</strong></td>
        <td><strong>${porPagar} und.</strong></td>
        <td><strong>${totalNeto} und.</strong></td>
        <td><span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}">${activo ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <div class="acciones-usuario-grupo">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarCasillero('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="alternarEstadoCasillero('${idEsc}')">${activo ? 'Desactivar' : 'Activar'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCasillero('${idEsc}')">Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function _poblarOpcionesEnvaseRetornable() {
  const select = document.getElementById('prod-envase-retornable');
  if (!select) return;
  const actual = select.value;

  const opcionesCasilleros = _cacheCasilleros
    .filter(c => c.activo !== false)
    .map(c => `<option value="${_escapar(c.nombre)}">${_escapar(c.nombre)} (${_escapar(c.codigo)})</option>`);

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

function abrirModalProducto(productoId = null) {
  const overlay = document.getElementById('modal-sku-overlay');
  const titulo = document.getElementById('titulo-modal-sku');
  const btnGuardar = document.getElementById('btn-guardar-sku');
  _poblarOpcionesEnvaseRetornable();

  if (productoId) {
    const p = _cacheProductos.find(x => String(x.id) === String(productoId));
    if (!p) return;
    const skuValor = _obtenerSkuProducto(p);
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

function editarProducto(id) {
  abrirModalProducto(id);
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

  const payload = {
    sku: codigoSkuTexto,
    codigo_sku: codigoSkuTexto,
    nombre: document.getElementById('prod-nombre').value.trim(),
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

  if (msg) msg.textContent = id ? 'SKU actualizado correctamente.' : 'Nuevo SKU guardado en inventario.';
  cerrarModalProducto();
  await cargarProductos();
  _poblarSelectProductosCompra();
}

async function alternarEstadoProducto(id) {
  const p = _cacheProductos.find(x => String(x.id) === String(id));
  if (!p) return;

  const { error } = await db.from('productos').update({ activo: !p.activo }).eq('id', p.id);
  if (error) {
    alert('Error al cambiar estado del producto: ' + error.message);
    return;
  }
  await cargarProductos();
  _poblarSelectProductosCompra();
}

async function eliminarProducto(id) {
  const p = _cacheProductos.find(x => String(x.id) === String(id));
  if (!p) return;
  const skuTexto = _obtenerSkuProducto(p);
  if (!confirm(`¿Eliminar el SKU "${skuTexto} - ${p.nombre}"?`)) return;

  const { error } = await db.from('productos').delete().eq('id', p.id);
  if (error) {
    alert('Error al eliminar producto: ' + error.message);
    return;
  }
  await cargarProductos();
  _poblarSelectProductosCompra();
}

async function cargarProductos() {
  const tbody = document.getElementById('tabla-productos');
  if (!tbody) return;

  const { data, error } = await db.from('productos').select('*').order('id', { ascending: true });
  if (error) {
    tbody.innerHTML = `<tr><td colspan="9">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  _cacheProductos = data || [];
  if (_cacheProductos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay productos registrados. Haz clic en "+ Agregar Nuevo SKU".</td></tr>';
    return;
  }

  const tasaActual = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;

  tbody.innerHTML = _cacheProductos.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const activo = Boolean(p.activo);
    const skuTexto = _obtenerSkuProducto(p);

    const envaseTexto = p.envase_retornable
      ? `Retornable (${p.tipo_envase_retornable || 'Casillero'})`
      : 'No retornable';

    const preciosLineas = [
      `N: ${_formatoUSD(p.precio_usd)}`,
      p.precio_mayorista_usd != null ? `M: ${_formatoUSD(p.precio_mayorista_usd)}` : null,
      p.precio_distribuidor_usd != null ? `D: ${_formatoUSD(p.precio_distribuidor_usd)}` : null
    ].filter(Boolean).join(' · ');

    const precioBsTexto = tasaActual
      ? _formatoBsLocal(Number(p.precio_usd || 0) * Number(tasaActual))
      : 'Sin tasa hoy';

    const tipoEmp = p.tipo_empaque || (p.es_caja === false ? 'Unidad' : 'Caja');
    const undCaja = Number(p.unidades_por_caja || 1);
    const empaqueTexto = undCaja > 1 ? `${tipoEmp} (${undCaja} und/cja)` : `${tipoEmp} (1 und)`;

    const detalleLote = [
      `${Number(p.stock || 0)} und.`,
      empaqueTexto,
      p.peso_unitario_kg != null ? `${Number(p.peso_unitario_kg)} kg` : null,
      p.fecha_vencimiento ? `Vence: ${p.fecha_vencimiento}` : null
    ].filter(Boolean).join(' · ');

    return `
      <tr>
        <td>${_escapar(skuTexto)}</td>
        <td>
          <strong>${_escapar(p.nombre)}</strong><br />
          <small style="color:#6b7280;">${_escapar(p.proveedor_marca || 'Sin proveedor')}</small>
        </td>
        <td>${_escapar(envaseTexto)}</td>
        <td>${_escapar(preciosLineas)}</td>
        <td>${_formatoUSD(p.costo_usd)}</td>
        <td>${_escapar(precioBsTexto)}</td>
        <td>${_escapar(detalleLote)}</td>
        <td><span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}">${activo ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <div class="acciones-usuario-grupo">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarProducto('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="alternarEstadoProducto('${idEsc}')">${activo ? 'Desactivar' : 'Activar'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarProducto('${idEsc}')">Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function _poblarSelectProductosCompra() {
  const select = document.getElementById('compra-producto');
  if (!select) return;
  const actual = select.value;
  select.innerHTML = '<option value="">Selecciona un producto...</option>' + _cacheProductos
    .filter(p => p.activo !== false)
    .map(p => `<option value="${p.id}">${_escapar(_obtenerSkuProducto(p))} - ${_escapar(p.nombre)} (Stock: ${Number(p.stock || 0)})</option>`)
    .join('');
  if (actual) select.value = actual;
}

function autocompletarCostoCompra() {
  const prodId = document.getElementById('compra-producto').value;
  const prod = _cacheProductos.find(p => String(p.id) === String(prodId));
  const inputCosto = document.getElementById('compra-costo');
  if (prod && inputCosto && !inputCosto.value) {
    inputCosto.value = Number(prod.costo_usd || 0);
  }
}

async function registrarCompraProducto(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-compra');
  if (msg) msg.textContent = '';

  const prodId = document.getElementById('compra-producto').value;
  const prod = _cacheProductos.find(p => String(p.id) === String(prodId));
  if (!prod) {
    alert('Selecciona un producto válido.');
    return;
  }

  const cantidad = parseInt(document.getElementById('compra-cantidad').value, 10) || 0;
  const costoUnit = parseFloat(document.getElementById('compra-costo').value) || 0;
  const tasa = parseFloat(document.getElementById('compra-tasa').value) || 1;
  const fecha = document.getElementById('compra-fecha').value || obtenerFechaHoyLocal();
  const proveedor = document.getElementById('compra-proveedor').value.trim();
  const docNum = document.getElementById('compra-doc').value.trim() || null;
  const notas = document.getElementById('compra-notas').value.trim() || null;

  const subtotalUsd = cantidad * costoUnit;
  const totalBs = subtotalUsd * tasa;

  const { data: compraCreada, error: errCompra } = await db
    .from('compras')
    .insert({
      numero_documento: docNum,
      proveedor,
      fecha_compra: fecha,
      tasa_cambio: tasa,
      total_usd: subtotalUsd,
      total_ves: totalBs,
      notas,
      creado_por: typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null
    })
    .select('id')
    .single();

  if (errCompra) {
    alert('Error al registrar compra: ' + errCompra.message);
    return;
  }

  await db.from('compra_items').insert({
    compra_id: compraCreada.id,
    producto_id: prod.id,
    cantidad,
    costo_unitario_usd: costoUnit,
    subtotal_usd: subtotalUsd
  });

  const stockAnterior = Number(prod.stock || 0);
  const costoAnterior = Number(prod.costo_usd || 0);
  const nuevoStock = stockAnterior + cantidad;
  const nuevoCosto = nuevoStock > 0
    ? ((stockAnterior * costoAnterior) + (cantidad * costoUnit)) / nuevoStock
    : costoUnit;

  await db
    .from('productos')
    .update({
      stock: nuevoStock,
      costo_usd: Number(nuevoCosto.toFixed(4))
    })
    .eq('id', prod.id);

  if (msg) {
    msg.textContent = `Compra registrada. Stock de "${prod.nombre}" actualizado a ${nuevoStock} unidades.`;
  }

  event.target.reset();
  document.getElementById('compra-fecha').value = obtenerFechaHoyLocal();
  const tasaActual = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;
  if (tasaActual) document.getElementById('compra-tasa').value = Number(tasaActual);

  await cargarProductos();
  _poblarSelectProductosCompra();
  await cargarCompras();
}

async function eliminarCompra(id) {
  const c = _cacheCompras.find(x => String(x.id) === String(id));
  if (!c) return;
  if (!confirm(`¿Eliminar el registro de compra #${c.id} (${c.proveedor})?`)) return;

  const { error } = await db.from('compras').delete().eq('id', c.id);
  if (error) {
    alert('Error al eliminar compra: ' + error.message);
    return;
  }
  await cargarCompras();
}

async function cargarCompras() {
  const tbody = document.getElementById('tabla-compras');
  if (!tbody) return;

  const { data, error } = await db.from('compras').select('*').order('id', { ascending: false }).limit(30);
  if (error) {
    tbody.innerHTML = `<tr><td colspan="7">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  _cacheCompras = data || [];
  if (_cacheCompras.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No hay compras registradas.</td></tr>';
    return;
  }

  tbody.innerHTML = _cacheCompras.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    return `
      <tr>
        <td>${_escapar(c.fecha_compra)}</td>
        <td>${_escapar(c.numero_documento || '—')}</td>
        <td>${_escapar(c.proveedor)}</td>
        <td>${_formatoBsLocal(c.tasa_cambio)}</td>
        <td>${_formatoUSD(c.total_usd)}</td>
        <td>${_formatoBsLocal(c.total_ves)}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCompra('${idEsc}')">Eliminar</button>
        </td>
      </tr>
    `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  iniciarRealtimeProductos();
  if (document.getElementById('contenedor-productos')) {
    cargarModuloProductos();
  }
});
