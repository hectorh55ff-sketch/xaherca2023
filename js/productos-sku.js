// js/productos-sku.js

function obtenerPlantillaSubpestanaSku() {
  return `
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

async function abrirModalProducto(productoId = null) {
  const overlay = document.getElementById('modal-sku-overlay');
  const titulo = document.getElementById('titulo-modal-sku');
  const btnGuardar = document.getElementById('btn-guardar-sku');
  await _poblarOpcionesEnvaseRetornable();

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
  const skuTexto = _obtenerSkuProducto(p);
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

async function cargarProductos() {
  const tbody = document.getElementById('tabla-productos');
  if (!tbody) return;

  const { data, error } = await db.from('productos').select('*').order('id', { ascending: true });
  if (error) {
    tbody.innerHTML = `<tr><td colspan="9">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  const lista = data || [];
  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay productos registrados. Haz clic en "+ Agregar Nuevo SKU".</td></tr>';
    return;
  }

  const tasaActual = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(false) : null;

  tbody.innerHTML = lista.map(p => {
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

    const { tipoEmpaque, unidadesPorCaja } = _obtenerDatosEmpaqueProducto(p);
    const empaqueTexto = unidadesPorCaja > 1 ? `${tipoEmpaque} (${unidadesPorCaja} und/cja)` : `${tipoEmpaque} (1 und)`;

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
