// js/productos.js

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
  if (typeof formatoVES === 'function') {
    return formatoVES(num);
  }
  return `Bs. ${num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

function _escapar(txt) {
  return String(txt ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
        _poblarSelectCasilleros();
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
    <!-- CASILLEROS -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <h4>Casilleros / Ubicaciones de Almacén</h4>
      <form onsubmit="guardarCasillero(event)">
        <input id="cas-id" type="hidden" />
        <div class="grid">
          <div>
            <label for="cas-codigo">Código</label>
            <input id="cas-codigo" type="text" placeholder="Ej: A-01" required />
          </div>
          <div>
            <label for="cas-nombre">Nombre / Pasillo</label>
            <input id="cas-nombre" type="text" placeholder="Ej: Pasillo 1 - Secos" required />
          </div>
          <div>
            <label for="cas-descripcion">Descripción</label>
            <input id="cas-descripcion" type="text" placeholder="Observación opcional" />
          </div>
        </div>
        <div style="margin-top:10px; display:flex; gap:10px; flex-wrap:wrap;">
          <button type="submit" id="btn-guardar-casillero" class="btn-accion-admin btn-primary-admin">Guardar Casillero</button>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="limpiarFormCasillero()">Limpiar</button>
        </div>
        <div id="msg-casillero" class="ok-msg"></div>
      </form>

      <table>
        <thead>
          <tr>
            <th>Código</th>
            <th>Nombre</th>
            <th>Descripción</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-casilleros">
          <tr><td colspan="5">Cargando casilleros...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- PRODUCTOS -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <h4>Catálogo de Productos y Precios</h4>
      <form onsubmit="guardarProducto(event)">
        <input id="prod-id" type="hidden" />
        <div class="grid">
          <div>
            <label for="prod-sku">SKU / Código</label>
            <input id="prod-sku" type="text" placeholder="Ej: PRD-001" required />
          </div>
          <div>
            <label for="prod-nombre">Nombre del producto</label>
            <input id="prod-nombre" type="text" required />
          </div>
          <div>
            <label for="prod-casillero">Casillero</label>
            <select id="prod-casillero">
              <option value="">Sin casillero</option>
            </select>
          </div>
          <div>
            <label for="prod-costo">Costo Unitario (USD)</label>
            <input id="prod-costo" type="number" step="0.0001" min="0" required />
          </div>
          <div>
            <label for="prod-precio">Precio Base (USD)</label>
            <input id="prod-precio" type="number" step="0.0001" min="0" required />
          </div>
          <div>
            <label for="prod-precio-mayor">Precio Mayorista (USD)</label>
            <input id="prod-precio-mayor" type="number" step="0.0001" min="0" />
          </div>
          <div>
            <label for="prod-precio-dist">Precio Distribuidor (USD)</label>
            <input id="prod-precio-dist" type="number" step="0.0001" min="0" />
          </div>
          <div>
            <label for="prod-stock">Stock Inicial / Actual</label>
            <input id="prod-stock" type="number" step="1" min="0" value="0" required />
          </div>
        </div>
        <div style="margin-top:10px; display:flex; gap:10px; flex-wrap:wrap;">
          <button type="submit" class="btn-accion-admin btn-primary-admin">Guardar Producto</button>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="limpiarFormProducto()">Limpiar</button>
        </div>
        <div id="msg-producto" class="ok-msg"></div>
      </form>

      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Producto</th>
            <th>Casillero</th>
            <th>Costo USD</th>
            <th>Precio USD</th>
            <th>Precio Bs. (Tasa Hoy)</th>
            <th>Stock</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-productos">
          <tr><td colspan="9">Cargando productos...</td></tr>
        </tbody>
      </table>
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
  _poblarSelectCasilleros();
  await cargarProductos();
  _poblarSelectProductosCompra();
  await cargarCompras();
}

function limpiarFormCasillero() {
  document.getElementById('cas-id').value = '';
  document.getElementById('cas-codigo').value = '';
  document.getElementById('cas-nombre').value = '';
  document.getElementById('cas-descripcion').value = '';
}

function editarCasillero(id) {
  const c = _cacheCasilleros.find(x => String(x.id) === String(id));
  if (!c) return;
  document.getElementById('cas-id').value = c.id;
  document.getElementById('cas-codigo').value = c.codigo || '';
  document.getElementById('cas-nombre').value = c.nombre || '';
  document.getElementById('cas-descripcion').value = c.descripcion || '';
  document.getElementById('cas-codigo').focus();
}

async function guardarCasillero(event) {
  event.preventDefault();
  const id = document.getElementById('cas-id').value;
  const msg = document.getElementById('msg-casillero');
  if (msg) msg.textContent = '';

  const payload = {
    codigo: document.getElementById('cas-codigo').value.trim(),
    nombre: document.getElementById('cas-nombre').value.trim(),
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

  if (msg) msg.textContent = 'Casillero guardado correctamente.';
  limpiarFormCasillero();
  await cargarCasilleros();
  _poblarSelectCasilleros();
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
  _poblarSelectCasilleros();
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
  _poblarSelectCasilleros();
}

async function cargarCasilleros() {
  const tbody = document.getElementById('tabla-casilleros');
  if (!tbody) return;

  const { data, error } = await db.from('casilleros').select('*').order('codigo', { ascending: true });
  if (error) {
    tbody.innerHTML = `<tr><td colspan="5">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  _cacheCasilleros = data || [];
  if (_cacheCasilleros.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No hay casilleros registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = _cacheCasilleros.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const activo = Boolean(c.activo);
    return `
      <tr>
        <td>${_escapar(c.codigo)}</td>
        <td>${_escapar(c.nombre)}</td>
        <td>${_escapar(c.descripcion || '—')}</td>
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

function _poblarSelectCasilleros() {
  const select = document.getElementById('prod-casillero');
  if (!select) return;
  const valorActual = select.value;
  select.innerHTML = '<option value="">Sin casillero</option>' + _cacheCasilleros
    .filter(c => c.activo !== false)
    .map(c => `<option value="${c.id}">${_escapar(c.codigo)} - ${_escapar(c.nombre)}</option>`)
    .join('');
  if (valorActual) select.value = valorActual;
}

function limpiarFormProducto() {
  document.getElementById('prod-id').value = '';
  document.getElementById('prod-sku').value = '';
  document.getElementById('prod-nombre').value = '';
  document.getElementById('prod-casillero').value = '';
  document.getElementById('prod-costo').value = '';
  document.getElementById('prod-precio').value = '';
  document.getElementById('prod-precio-mayor').value = '';
  document.getElementById('prod-precio-dist').value = '';
  document.getElementById('prod-stock').value = '0';
}

function editarProducto(id) {
  const p = _cacheProductos.find(x => String(x.id) === String(id));
  if (!p) return;
  document.getElementById('prod-id').value = p.id;
  document.getElementById('prod-sku').value = p.sku || '';
  document.getElementById('prod-nombre').value = p.nombre || '';
  document.getElementById('prod-casillero').value = p.casillero_id || '';
  document.getElementById('prod-costo').value = Number(p.costo_usd || 0);
  document.getElementById('prod-precio').value = Number(p.precio_usd || 0);
  document.getElementById('prod-precio-mayor').value = p.precio_mayorista_usd != null ? Number(p.precio_mayorista_usd) : '';
  document.getElementById('prod-precio-dist').value = p.precio_distribuidor_usd != null ? Number(p.precio_distribuidor_usd) : '';
  document.getElementById('prod-stock').value = Number(p.stock || 0);
  document.getElementById('prod-sku').focus();
}

async function guardarProducto(event) {
  event.preventDefault();
  const id = document.getElementById('prod-id').value;
  const msg = document.getElementById('msg-producto');
  if (msg) msg.textContent = '';

  const casVal = document.getElementById('prod-casillero').value;
  const mayorVal = document.getElementById('prod-precio-mayor').value;
  const distVal = document.getElementById('prod-precio-dist').value;

  const payload = {
    sku: document.getElementById('prod-sku').value.trim(),
    nombre: document.getElementById('prod-nombre').value.trim(),
    casillero_id: casVal ? Number(casVal) : null,
    costo_usd: parseFloat(document.getElementById('prod-costo').value) || 0,
    precio_usd: parseFloat(document.getElementById('prod-precio').value) || 0,
    precio_mayorista_usd: mayorVal !== '' ? parseFloat(mayorVal) : null,
    precio_distribuidor_usd: distVal !== '' ? parseFloat(distVal) : null,
    stock: parseInt(document.getElementById('prod-stock').value, 10) || 0
  };

  const query = id
    ? db.from('productos').update(payload).eq('id', id)
    : db.from('productos').insert({ ...payload, activo: true });

  const { error } = await query;
  if (error) {
    alert('Error al guardar producto: ' + error.message);
    return;
  }

  if (msg) msg.textContent = 'Producto guardado correctamente.';
  limpiarFormProducto();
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
  if (!confirm(`¿Eliminar el producto "${p.sku} - ${p.nombre}"?`)) return;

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
    tbody.innerHTML = '<tr><td colspan="9">No hay productos registrados.</td></tr>';
    return;
  }

  const mapaCas = new Map(_cacheCasilleros.map(c => [String(c.id), `${c.codigo} - ${c.nombre}`]));
  const tasaActual = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;

  tbody.innerHTML = _cacheProductos.map(p => {
    const idEsc = String(p.id).replace(/'/g, "\\'");
    const activo = Boolean(p.activo);
    const casLabel = p.casillero_id ? (mapaCas.get(String(p.casillero_id)) || `#${p.casillero_id}`) : '—';
    const precioBsTexto = tasaActual
      ? _formatoBsLocal(Number(p.precio_usd || 0) * Number(tasaActual))
      : 'Sin tasa hoy';

    return `
      <tr>
        <td>${_escapar(p.sku)}</td>
        <td>${_escapar(p.nombre)}</td>
        <td>${_escapar(casLabel)}</td>
        <td>${_formatoUSD(p.costo_usd)}</td>
        <td>${_formatoUSD(p.precio_usd)}</td>
        <td>${_escapar(precioBsTexto)}</td>
        <td>${Number(p.stock || 0)}</td>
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
    .map(p => `<option value="${p.id}">${_escapar(p.sku)} - ${_escapar(p.nombre)} (Stock: ${Number(p.stock || 0)})</option>`)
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
