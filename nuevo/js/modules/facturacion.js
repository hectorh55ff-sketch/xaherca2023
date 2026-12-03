const FacturacionModule = {
  render(container) {
    const pendientes = AppState.pedidos.filter(p => p.estado === "PENDIENTE");
    const cliMap = Object.fromEntries(AppState.clientes.map(c => [c.id, c.razon_social]));

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Pedidos Pendientes por Facturar</div>
          <div class="kpi-value" style="color:var(--warning);">${pendientes.length}</div>
          <div class="kpi-sub">Monto: ${fmtUSD(pendientes.reduce((a, b) => a + Number(b.total_usd || 0), 0))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Facturas Emitidas</div>
          <div class="kpi-value">${AppState.facturas.length}</div>
          <div class="kpi-sub">Total facturado: ${fmtUSD(AppState.facturas.reduce((a, b) => a + Number(b.total_usd || 0), 0))}</div>
        </div>
      </div>

      <!-- PEDIDOS PENDIENTES -->
      <div class="card">
        <div class="card-header">
          <h3>Pedidos Pendientes de Verificación y Facturación</h3>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th>Vendedor</th>
                <th>Condición</th>
                <th>Total $</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${pendientes.length ? pendientes.map(p => `
                <tr>
                  <td><strong>${escapeHtml(p.numero_pedido)}</strong></td>
                  <td>${escapeHtml(cliMap[p.cliente_id] || "-")}</td>
                  <td>${escapeHtml(p.vendedor_nombre)}</td>
                  <td>${escapeHtml(p.condicion_pago)} (${p.dias_credito}d)</td>
                  <td><strong>${fmtUSD(p.total_usd)}</strong></td>
                  <td class="actions-cell">
                    <button class="btn btn-outline btn-sm" onclick="FacturacionModule.verPedido(${p.id})">Verificar / Editar</button>
                    <button class="btn btn-success btn-sm" onclick="FacturacionModule.facturarPedido(${p.id})">Procesar Factura</button>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="6" class="text-center muted">No hay pedidos pendientes.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <!-- FACTURAS PROCESADAS -->
      <div class="card">
        <div class="card-header">
          <h3>Facturas Emitidas y Reportes</h3>
        </div>
        <div class="grid-3" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Filtrar por Cliente</label>
            <select id="flt-fac-cli">
              <option value="">Todos</option>
              ${AppState.clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Estado de Cobro</label>
            <select id="flt-fac-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="PAGADA">Pagada</option>
            </select>
          </div>
          <div class="form-group">
            <label>N° Factura</label>
            <input type="text" id="flt-fac-num" placeholder="FAC-..." />
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Cliente</th>
                <th>Emisión / Vence</th>
                <th>Tasa</th>
                <th>Total $</th>
                <th>Saldo $</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody id="tbody-facturas">
              ${this.renderFacturasRows(AppState.facturas, cliMap)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const filterFac = () => {
      const cli = document.getElementById("flt-fac-cli").value;
      const est = document.getElementById("flt-fac-est").value;
      const num = document.getElementById("flt-fac-num").value.trim().toLowerCase();
      const rows = AppState.facturas.filter(f =>
        (!cli || String(f.cliente_id) === cli) &&
        (!est || f.estado === est) &&
        (!num || f.numero_factura.toLowerCase().includes(num))
      );
      document.getElementById("tbody-facturas").innerHTML = this.renderFacturasRows(rows, cliMap);
    };

    ["flt-fac-cli", "flt-fac-est", "flt-fac-num"].forEach(id => {
      document.getElementById(id).addEventListener("input", filterFac);
      document.getElementById(id).addEventListener("change", filterFac);
    });
  },

  renderFacturasRows(list, cliMap) {
    if (!list.length) return `<tr><td colspan="7" class="text-center muted">No hay facturas emitidas.</td></tr>`;
    return list.map(f => `
      <tr>
        <td><strong>${escapeHtml(f.numero_factura)}</strong></td>
        <td>${escapeHtml(cliMap[f.cliente_id] || "-")}</td>
        <td>${fmtFecha(f.fecha_emision)} → ${fmtFecha(f.fecha_vencimiento)}</td>
        <td>${fmtTasa(f.tasa_cambio)}</td>
        <td>${fmtUSD(f.total_usd)}</td>
        <td><strong>${fmtUSD(f.saldo_pendiente_usd)}</strong></td>
        <td><span class="badge ${f.estado === "PAGADA" ? "badge-success" : "badge-warning"}">${escapeHtml(f.estado)}</span></td>
      </tr>
    `).join("");
  },

  verPedido(pedidoId) {
    const dets = AppState.pedidosDetalle.filter(d => d.pedido_id === pedidoId);
    const prodMap = Object.fromEntries(AppState.productos.map(p => [p.id, p.nombre]));
    openModal("Detalle de Pedido para Verificación", `
      <div class="table-responsive">
        <table>
          <thead><tr><th>Producto</th><th>Cant.</th><th>Unid.</th><th>Precio $</th><th>Subtotal $</th><th>Casilleros</th></tr></thead>
          <tbody>
            ${dets.map(d => `
              <tr>
                <td>${escapeHtml(prodMap[d.producto_id] || "-")}</td>
                <td>${d.cantidad}</td>
                <td>${d.unidades_totales}</td>
                <td>${fmtUSD(d.precio_unitario_usd)}</td>
                <td><strong>${fmtUSD(d.subtotal_usd)}</strong></td>
                <td>${d.cantidad_casilleros || 0}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `);
  },

  async facturarPedido(pedidoId) {
    if (!hasPerm("facturacion", "procesar")) return showToast("Sin permiso para facturar", "error");
    const ped = AppState.pedidos.find(p => p.id === pedidoId);
    if (!ped || ped.estado !== "PENDIENTE") return;

    const dets = AppState.pedidosDetalle.filter(d => d.pedido_id === pedidoId);
    const hoyStr = new Date().toISOString().slice(0, 10);
    const venc = new Date(hoyStr + "T12:00:00");
    venc.setDate(venc.getDate() + Number(ped.dias_credito || 0));
    const fechaVenc = venc.toISOString().slice(0, 10);
    const numFac = `FAC-${Date.now().toString().slice(-6)}`;

    const { data: fac, error } = await supabaseClient.from("facturas").insert([{
      numero_factura: numFac,
      pedido_id: ped.id,
      cliente_id: ped.cliente_id,
      vendedor_nombre: ped.vendedor_nombre,
      condicion_pago: ped.condicion_pago,
      fecha_emision: hoyStr,
      fecha_vencimiento: fechaVenc,
      tasa_cambio: AppState.tasaActual,
      total_usd: ped.total_usd,
      saldo_pendiente_usd: ped.total_usd,
      estado: "PENDIENTE",
      facturado_por: AppState.user.nombre
    }]).select().single();

    if (error) return showToast(error.message, "error");

    for (const d of dets) {
      const prod = AppState.productos.find(p => p.id === d.producto_id);
      const costoUnit = prod ? Number(prod.costo_compra_usd || 0) / Math.max(1, Number(prod.unidades_por_empaque || 1)) : 0;

      await supabaseClient.from("facturas_detalle").insert([{
        factura_id: fac.id,
        producto_id: d.producto_id,
        venta_por_unidad: d.venta_por_unidad,
        cantidad: d.cantidad,
        unidades_totales: d.unidades_totales,
        precio_unitario_usd: d.precio_unitario_usd,
        costo_unitario_usd: costoUnit,
        subtotal_usd: d.subtotal_usd,
        lleva_casillero: d.lleva_casillero,
        tipo_casillero_id: d.tipo_casillero_id,
        cantidad_casilleros: d.cantidad_casilleros
      }]);

      if (prod) {
        const nuevoStock = Math.max(0, Number(prod.stock_unidades || 0) - Number(d.unidades_totales || 0));
        const nuevasVendidas = Number(prod.unidades_vendidas_total || 0) + Number(d.unidades_totales || 0);
        await supabaseClient.from("productos").update({
          stock_unidades: nuevoStock,
          unidades_vendidas_total: nuevasVendidas
        }).eq("id", prod.id);

        await supabaseClient.from("kardex_productos").insert([{
          producto_id: prod.id,
          tipo_movimiento: "DESCARGO_FACTURA",
          referencia: numFac,
          cantidad_unidades: -Math.abs(Number(d.unidades_totales || 0)),
          stock_resultante: nuevoStock,
          costo_unitario_usd: costoUnit,
          usuario_nombre: AppState.user.nombre
        }]);
      }

      if (d.lleva_casillero && d.tipo_casillero_id && Number(d.cantidad_casilleros || 0) > 0) {
        await supabaseClient.from("movimientos_casilleros").insert([{
          tipo_casillero_id: d.tipo_casillero_id,
          entidad: "CLIENTE",
          cliente_id: ped.cliente_id,
          factura_id: fac.id,
          tipo_movimiento: "PRESTAMO_FACTURA",
          cantidad: Number(d.cantidad_casilleros),
          usuario_nombre: AppState.user.nombre
        }]);
      }
    }

    await supabaseClient.from("pedidos").update({ estado: "FACTURADO" }).eq("id", ped.id);
    showToast(`Factura ${numFac} emitida, inventario descargado y casilleros asentados`, "success");
    await App.reloadAll();
  }
};
