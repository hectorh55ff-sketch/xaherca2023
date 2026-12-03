// js/productos-sku.js

async function _obtenerListaCasillerosCatalogoSku() {
  try {
    const { data, error } = await db
      .from('casilleros')
      .select('id, codigo, nombre, activo, monto_bs')
      .order('codigo', { ascending: true });
    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }
  } catch (_) {}

  try {
    const { data: catData, error: catErr } = await db
      .from('casilleros_catalogo')
      .select('id, codigo, nombre, activo, valor_reposicion')
      .order('codigo', { ascending: true });
    if (!catErr && Array.isArray(catData)) {
      return catData.map(c => ({
        ...c,
        monto_bs: c.valor_reposicion
      }));
    }
  } catch (_) {}

  return [];
}

async function _poblarOpcionesEnvaseRetornable(casilleroIdSeleccionado = null) {
  const select = document.getElementById('prod-envase-retornable');
  if (!select) return;

  const actual = casilleroIdSeleccionado !== null && casilleroIdSeleccionado !== undefined
    ? String(casilleroIdSeleccionado)
    : String(select.value || '');

  const lista = await _obtenerListaCasillerosCatalogoSku();
  const activos = lista.filter(c => c.activo !== false);

  select.innerHTML = '<option value="">No retornable / Sin casillero</option>' + activos
    .map(c => `<option value="${c.id}">${_escapar(c.codigo || '')} — ${_escapar(c.nombre || '')}</option>`)
    .join('');

  if (actual && Array.from(select.options).some(opt => opt.value === actual)) {
    select.value = actual;
  } else {
    select.value = '';
  }
}

async function abrirModalSku(skuId = null) {
  const overlay = document.getElementById('modal-sku-overlay');
  const titulo = document.getElementById('titulo-modal-sku');
  const btnGuardar = document.getElementById('btn-guardar-sku');

  await _poblarOpcionesEnvaseRetornable();

  if (skuId) {
    const { data: p, error } = await db
      .from('productos')
      .select('*')
      .eq('id', skuId)
      .maybeSingle();

    if (error || !p) {
      alert('No se pudo cargar el SKU desde SQL.');
      return;
    }

    if (titulo) titulo.textContent = `Editar SKU: ${p.codigo || p.sku || ''}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios SKU';

    document.getElementById('prod-id').value = p.id;
    document.getElementById('prod-codigo').value = p.codigo || p.sku || '';
    document.getElementById('prod-nombre').value = p.nombre || '';
    document.getElementById('prod-categoria').value = p.categoria || p.categoria_nombre || '';
    document.getElementById('prod-unidad').value = p.unidad_medida || p.unidad || 'Unidad';
    document.getElementById('prod-unidades-caja').value = Number(p.unidades_por_caja || 1) || 1;
    document.getElementById('prod-costo-usd').value = Number(p.costo_usd || p.costo_unitario_usd || 0);
    document.getElementById('prod-precio-normal').value = Number(p.precio_venta_normal ?? p.precio_usd ?? 0);
    document.getElementById('prod-precio-mayorista').value = Number(p.precio_venta_mayorista ?? p.precio_mayorista_usd ?? 0);
    document.getElementById('prod-precio-distribuidor').value = Number(p.precio_venta_distribuidora ?? p.precio_distribuidor_usd ?? 0);
    document.getElementById('prod-stock').value = Number(p.stock_actual || p.stock || 0);
    await _poblarOpcionesEnvaseRetornable(p.casillero_id || '');
  } else {
    if (titulo) titulo.textContent = 'Crear Nuevo SKU / Producto';
    if (btnGuardar) btnGuardar.textContent = 'Crear SKU';

    document.getElementById('prod-id').value = '';
    document.getElementById('prod-codigo').value = '';
    document.getElementById('prod-nombre').value = '';
    document.getElementById('prod-categoria').value = '';
    document.getElementById('prod-unidad').value = 'Unidad';
    document.getElementById('prod-unidades-caja').value = '1';
    document.getElementById('prod-costo-usd').value = '0';
    document.getElementById('prod-precio-normal').value = '0';
    document.getElementById('prod-precio-mayorista').value = '0';
    document.getElementById('prod-precio-distribuidor').value = '0';
    document.getElementById('prod-stock').value = '0';
    await _poblarOpcionesEnvaseRetornable('');
  }

  if (overlay) {
    overlay.style.display = 'flex';
    const inputCod = document.getElementById('prod-codigo');
    if (inputCod) inputCod.focus();
  }
}

function cerrarModalSku() {
  const overlay = document.getElementById('modal-sku-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function editarSku(id) {
  await abrirModalSku(id);
}

async function guardarSku(event) {
  event.preventDefault();
  const id = document.getElementById('prod-id')?.value || '';
  const msg = document.getElementById('msg-sku') || document.getElementById('msg-producto');
  if (msg) msg.textContent = '';

  const casilleroRaw = document.getElementById('prod-envase-retornable')?.value || '';
  const casilleroId = casilleroRaw
    ? (Number.isNaN(Number(casilleroRaw)) ? casilleroRaw : Number(casilleroRaw))
    : null;

  let nombreTipoEnvase = null;
  if (casilleroId) {
    const listaCas = await _obtenerListaCasillerosCatalogoSku();
    const encontrado = listaCas.find(c => String(c.id) === String(casilleroId));
    if (encontrado) nombreTipoEnvase = encontrado.nombre || null;
  }

  const precioNormal = Number(parseFloat(document.getElementById('prod-precio-normal')?.value) || 0);
  const precioMayorista = Number(parseFloat(document.getElementById('prod-precio-mayorista')?.value) || 0);
  const precioDistribuidor = Number(parseFloat(document.getElementById('prod-precio-distribuidor')?.value) || 0);
  const costoUsd = Number(parseFloat(document.getElementById('prod-costo-usd')?.value) || 0);

  const payload = {
    codigo: (document.getElementById('prod-codigo')?.value || '').trim(),
    nombre: (document.getElementById('prod-nombre')?.value || '').trim(),
    categoria: (document.getElementById('prod-categoria')?.value || '').trim() || null,
    unidad_medida: (document.getElementById('prod-unidad')?.value || 'Unidad').trim(),
    unidades_por_caja: parseInt(document.getElementById('prod-unidades-caja')?.value, 10) || 1,
    costo_usd: costoUsd,
    precio_venta_normal: precioNormal,
    precio_venta_mayorista: precioMayorista,
    precio_venta_distribuidora: precioDistribuidor,
    precio_usd: precioNormal,
    precio_mayorista_usd: precioMayorista,
    precio_distribuidor_usd: precioDistribuidor,
    stock_actual: parseInt(document.getElementById('prod-stock')?.value, 10) || 0,
    casillero_id: casilleroId,
    envase_retornable: Boolean(casilleroId),
    tipo_envase_retornable: casilleroId ? nombreTipoEnvase : null
  };

  if (!payload.codigo || !payload.nombre) {
    alert('Complete el código y el nombre del SKU.');
    return;
  }

  if (id) {
    const { error } = await db.from('productos').update(payload).eq('id', id);
    if (error) {
      alert('Error al actualizar SKU: ' + error.message);
      return;
    }
  } else {
    const { error } = await db.from('productos').insert({ ...payload, activo: true });
    if (error) {
      alert('Error al crear SKU: ' + error.message);
      return;
    }
  }

  if (msg) {
    msg.textContent = id ? 'SKU actualizado correctamente.' : 'SKU creado correctamente.';
  }
  cerrarModalSku();
  if (typeof cargarProductos === 'function') {
    await cargarProductos();
  }
}

async function alternarEstadoSku(id) {
  const { data: p, error: errRead } = await db
    .from('productos')
    .select('id, activo')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !p) return;

  const { error } = await db
    .from('productos')
    .update({ activo: !p.activo })
    .eq('id', p.id);

  if (error) {
    alert('Error al cambiar estado del SKU: ' + error.message);
    return;
  }
  if (typeof cargarProductos === 'function') {
    await cargarProductos();
  }
}

async function eliminarSku(id) {
  const { data: p, error: errRead } = await db
    .from('productos')
    .select('id, codigo, nombre')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !p) return;
  if (!confirm(`¿Eliminar el SKU "${p.codigo || ''} - ${p.nombre || ''}"?`)) return;

  const { error } = await db.from('productos').delete().eq('id', p.id);
  if (error) {
    alert('Error al eliminar SKU: ' + error.message);
    return;
  }
  if (typeof cargarProductos === 'function') {
    await cargarProductos();
  }
}

window._poblarOpcionesEnvaseRetornable = _poblarOpcionesEnvaseRetornable;
window.abrirModalSku = abrirModalSku;
window.cerrarModalSku = cerrarModalSku;
window.editarSku = editarSku;
window.guardarSku = guardarSku;
window.alternarEstadoSku = alternarEstadoSku;
window.eliminarSku = eliminarSku;
