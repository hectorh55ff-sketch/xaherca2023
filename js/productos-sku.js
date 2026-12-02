let _historialSkuActual = [];
let _stockHistorialSkuActual = 0;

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

  // 1. COMPRAS (CARGOS / ENTRADAS)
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
    const factura = cab.numero_factura || cab.nro_factura || cab.factura || cab.documento || det.numero_factura || (cabId ? `CMP-${cabId}` : '—');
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

  // 2. VENTAS / FACTURAS (DESCARGOS / SALIDAS) desde `facturas`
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

      const unitUsd = Number(it.precio_unitario_usd ?? it.precio_usd ?? it.precio ?? producto.precio_venta_normal ?? 0);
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

  // 3. Respaldo en `detalle_factura_pedido` + `facturas_pedidos` si aplica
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
  const stockAct = Number(prod.stock ?? prod.existencia ?? prod.cantidad ?? 0);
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
