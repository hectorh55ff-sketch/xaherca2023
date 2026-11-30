function _campoStockProductoPf(prod) {
  if (!prod || typeof prod !== 'object') return 'stock';
  const campos = ['stock', 'existencia', 'cantidad', 'stock_actual', 'unidades_disponibles', 'disponible'];
  for (const c of campos) {
    if (prod[c] !== undefined && prod[c] !== null && !Number.isNaN(Number(prod[c]))) {
      return c;
    }
  }
  return 'stock';
}

function _stockProductoPf(prod) {
  const campo = _campoStockProductoPf(prod);
  return Number(prod?.[campo] ?? 0);
}

async function _ajustarStockProductoEnSqlPf(productoId, deltaUnidades) {
  const delta = Number(deltaUnidades || 0);
  if (!productoId || delta === 0) return { ok: true };

  let prod = _pfCatalogoProductos.find(p => String(p.id) === String(productoId));

  try {
    const { data: fresco } = await db
      .from('productos')
      .select('*')
      .eq('id', productoId)
      .maybeSingle();
    if (fresco) prod = fresco;
  } catch (_) {}

  if (!prod) return { ok: false, error: 'Producto no encontrado' };

  const campo = _campoStockProductoPf(prod);
  const actual = Number(prod[campo] ?? 0);
  const nuevoStock = Math.max(0, Number((actual + delta).toFixed(4)));

  const { error } = await db
    .from('productos')
    .update({ [campo]: nuevoStock })
    .eq('id', prod.id);

  if (error) {
    console.error('Error actualizando stock del SKU:', error);
    return { ok: false, error: error.message };
  }

  // Actualiza caché local al instante para reflejarlo en "200 Und." de inmediato
  const idxCache = _pfCatalogoProductos.findIndex(p => String(p.id) === String(prod.id));
  if (idxCache >= 0) {
    _pfCatalogoProductos[idxCache] = { ..._pfCatalogoProductos[idxCache], [campo]: nuevoStock };
  }
  if (_pfProductoSeleccionado && String(_pfProductoSeleccionado.id) === String(prod.id)) {
    _pfProductoSeleccionado = { ..._pfProductoSeleccionado, [campo]: nuevoStock };
  }

  return { ok: true, nuevoStock };
}

async function _aplicarMovimientoStockItemsPf(items, signo = -1) {
  const lista = Array.isArray(items) ? items : [];
  for (const it of lista) {
    if (!it?.producto_id) continue;
    const cant = Number(it.cantidad || 0);
    if (cant > 0) {
      await _ajustarStockProductoEnSqlPf(it.producto_id, signo * cant);
    }
  }
}

async function enviarPedidoPosAFacturacion() {
  if (!_pfClienteActual) {
    alert('Selecciona un cliente para cargar el pedido.');
    return;
  }
  if (_pfItemsPedido.length === 0) {
    alert('Añade al menos un producto al pedido.');
    return;
  }

  const vendedor = _usuarioActualPf();
  const tasa = _obtenerTasaActivaPf();
  const condicion = document.getElementById('pf-pos-condicion')?.value || 'Crédito';
  const obsRaw = (document.getElementById('pf-pos-obs')?.value || '').trim();
  const obsFinal = [`Condición: ${condicion}`, obsRaw].filter(Boolean).join(' · ') || null;

  const subtotal = Number(_pfItemsPedido.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totalBs = Number((subtotal * tasa).toFixed(2));
  const correlativo = String((_pfPedidosCache?.length || 0) + 1).padStart(4, '0');
  const numeroPedido = `PED-${correlativo}`;
  const ahoraIso = new Date().toISOString();

  const itemsSnapshot = _pfItemsPedido.map(it => ({ ...it }));

  const payload = {
    numero_pedido: numeroPedido,
    cliente_id: String(_pfClienteActual.id),
    cliente_rif: _pfClienteActual.rif || _pfClienteActual.cedula || null,
    cliente_nombre: _pfClienteActual.nombre || _pfClienteActual.razon_social || 'Cliente',
    tipo_cliente: String(_pfClienteActual.tipo_cliente || 'normal').toLowerCase(),
    vendedor,
    fecha_pedido: ahoraIso,
    tasa_cambio: tasa,
    subtotal_usd: subtotal,
    descuento_usd: 0,
    total_usd: subtotal,
    total_bs: totalBs,
    observaciones: obsFinal,
    items: itemsSnapshot,
    estado: 'pendiente_facturacion',
    creado_por: vendedor,
    fecha_creacion: ahoraIso
  };

  const { error } = await db.from('pedidos').insert(payload);
  if (error) {
    console.error('Error guardando pedido:', error);
    alert('Error al enviar pedido a facturación: ' + error.message);
    return;
  }

  // Descuenta automáticamente la salida del SKU al tomar el pedido
  await _aplicarMovimientoStockItemsPf(itemsSnapshot, -1);

  _pfItemsPedido = [];
  if (document.getElementById('pf-pos-obs')) document.getElementById('pf-pos-obs').value = '';
  renderizarItemsPedidoPosPf();

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${numeroPedido} registrado, stock del SKU descontado y enviado a Facturación.`;
  }

  await cargarModuloPedidosFacturacion();
}

async function eliminarPedidoPf(pedidoId) {
  if (!pedidoId) return;
  if (!confirm('¿Eliminar este pedido de SQL?')) return;

  const ped = (_pfPedidosCache || []).find(p => String(p.id) === String(pedidoId));
  const estadoPed = String(ped?.estado || '').toLowerCase();

  // Si el pedido no fue rechazado, repone al SKU las unidades que había reservado
  if (ped && estadoPed !== 'rechazado') {
    await _aplicarMovimientoStockItemsPf(ped.items, +1);
  }

  const { error } = await db.from('pedidos').delete().eq('id', pedidoId);
  if (error) {
    alert('No se pudo eliminar el pedido: ' + error.message);
    return;
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = 'Pedido eliminado y unidades repuestas al SKU.';
  await cargarModuloPedidosFacturacion();
}

async function _conciliarStockModificacionPedidoPf(itemsAnteriores, itemsNuevos) {
  const mapaAnt = new Map();
  for (const it of (itemsAnteriores || [])) {
    if (!it?.producto_id) continue;
    const k = String(it.producto_id);
    mapaAnt.set(k, (mapaAnt.get(k) || 0) + Number(it.cantidad || 0));
  }

  const mapaNue = new Map();
  for (const it of (itemsNuevos || [])) {
    if (!it?.producto_id) continue;
    const k = String(it.producto_id);
    mapaNue.set(k, (mapaNue.get(k) || 0) + Number(it.cantidad || 0));
  }

  const todosIds = new Set([...mapaAnt.keys(), ...mapaNue.keys()]);
  for (const prodId of todosIds) {
    const cantAnt = mapaAnt.get(prodId) || 0;
    const cantNue = mapaNue.get(prodId) || 0;
    const diff = cantNue - cantAnt;
    // Si subió la cantidad en facturación, descuenta la diferencia; si bajó, devuelve la diferencia
    if (diff !== 0) {
      await _ajustarStockProductoEnSqlPf(prodId, -diff);
    }
  }
}

async function guardarModificacionPedidoPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  if (_pfItemsEdicionFacturacion.length === 0) {
    alert('El pedido debe tener al menos un ítem.');
    return;
  }

  const ped = _pfPedidoEditandoFacturacion;
  const tasa = Number(ped.tasa_cambio || _obtenerTasaActivaPf());
  const desc = Math.max(0, parseFloat(document.getElementById('pf-eval-descuento')?.value) || 0);
  const obs = (document.getElementById('pf-eval-obs')?.value || '').trim() || null;
  const sub = Number(_pfItemsEdicionFacturacion.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - desc).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));

  const { error } = await db
    .from('pedidos')
    .update({
      items: _pfItemsEdicionFacturacion,
      descuento_usd: desc,
      subtotal_usd: sub,
      total_usd: totUsd,
      total_bs: totBs,
      observaciones: obs
    })
    .eq('id', ped.id);

  if (error) {
    alert('No se pudieron guardar los cambios del pedido: ' + error.message);
    return;
  }

  if (String(ped.estado || '').toLowerCase() !== 'rechazado') {
    await _conciliarStockModificacionPedidoPf(ped.items, _pfItemsEdicionFacturacion);
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} modificado y stock del SKU actualizado.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function rechazarPedidoEvaluacionPf() {
  if (!_pfPedidoEditandoFacturacion) return;
  const ped = _pfPedidoEditandoFacturacion;
  if (!confirm(`¿Marcar el pedido ${ped.numero_pedido || ped.id} como RECHAZADO?`)) return;

  const estadoPrevio = String(ped.estado || '').toLowerCase();
  const obs = (document.getElementById('pf-eval-obs')?.value || '').trim() || 'Rechazado en facturación';

  const { error } = await db
    .from('pedidos')
    .update({
      estado: 'rechazado',
      observaciones: obs,
      aprobado_por: _usuarioActualPf()
    })
    .eq('id', ped.id);

  if (error) {
    alert('Error al rechazar el pedido: ' + error.message);
    return;
  }

  // Devuelve las unidades al SKU si el pedido no venía ya rechazado
  if (estadoPrevio !== 'rechazado') {
    await _aplicarMovimientoStockItemsPf(ped.items, +1);
  }

  const msg = document.getElementById('pf-msg');
  if (msg) msg.textContent = `Pedido ${ped.numero_pedido || ped.id} rechazado y unidades devueltas al SKU.`;

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}

async function _emitirFacturaDesdePedidoPf(ped, itemsFinales, descFinal, obsFinal) {
  const aprobador = _usuarioActualPf();
  const tasa = Number(ped.tasa_cambio || _obtenerTasaActivaPf());
  const sub = Number((itemsFinales || []).reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0).toFixed(2));
  const totUsd = Math.max(0, Number((sub - Number(descFinal || 0)).toFixed(2)));
  const totBs = Number((totUsd * tasa).toFixed(2));
  const ahoraIso = new Date().toISOString();

  // Concilia si en la ventana de evaluación se modificaron cantidades respecto al pedido original
  await _conciliarStockModificacionPedidoPf(ped.items, itemsFinales);

  const correlativoFac = String((_pfFacturasCache?.length || 0) + 1).padStart(4, '0');
  const numeroFactura = `FAC-${correlativoFac}`;

  const payloadFac = {
    pedido_id: String(ped.id),
    numero_factura: numeroFactura,
    cliente_id: ped.cliente_id ? String(ped.cliente_id) : null,
    cliente_rif: ped.cliente_rif || null,
    cliente_nombre: ped.cliente_nombre || 'Cliente',
    tipo_cliente: ped.tipo_cliente || 'normal',
    vendedor: ped.vendedor || ped.creado_por || null,
    aprobado_por: aprobador,
    fecha_emision: ahoraIso,
    tasa_cambio: tasa,
    subtotal_usd: sub,
    descuento_usd: Number(descFinal || 0),
    total_usd: totUsd,
    total_bs: totBs,
    saldo_pendiente_usd: totUsd,
    observaciones: obsFinal || ped.observaciones || null,
    items: itemsFinales,
    estado: 'emitida',
    creado_por: aprobador,
    fecha_creacion: ahoraIso
  };

  const { data: facCreada, error: errFac } = await db
    .from('facturas')
    .insert(payloadFac)
    .select()
    .maybeSingle();

  if (errFac) {
    alert('Error al emitir factura en SQL: ' + errFac.message);
    return;
  }

  const { error: errPed } = await db
    .from('pedidos')
    .update({
      estado: 'aprobado_facturado',
      items: itemsFinales,
      descuento_usd: Number(descFinal || 0),
      subtotal_usd: sub,
      total_usd: totUsd,
      total_bs: totBs,
      observaciones: obsFinal || ped.observaciones || null,
      factura_id: facCreada?.id ? String(facCreada.id) : numeroFactura,
      aprobado_por: aprobador,
      fecha_aprobacion: ahoraIso
    })
    .eq('id', ped.id);

  if (errPed) {
    alert('Factura emitida, pero hubo un error actualizando el pedido: ' + errPed.message);
    return;
  }

  if (ped.cliente_id && totUsd > 0) {
    try {
      const { data: cliActual } = await db
        .from('clientes')
        .select('id, saldo_pendiente_usd')
        .eq('id', ped.cliente_id)
        .maybeSingle();

      if (cliActual && cliActual.saldo_pendiente_usd !== undefined) {
        const nuevoSaldo = Number((Number(cliActual.saldo_pendiente_usd || 0) + totUsd).toFixed(2));
        await db.from('clientes').update({ saldo_pendiente_usd: nuevoSaldo }).eq('id', cliActual.id);
      }
    } catch (_) {}
  }

  const msg = document.getElementById('pf-msg');
  if (msg) {
    msg.textContent = `Pedido ${ped.numero_pedido || ped.id} aprobado por ${aprobador} · Factura ${numeroFactura} emitida.`;
  }

  cerrarModalEvaluarPedidoPf();
  await cargarModuloPedidosFacturacion();
}
