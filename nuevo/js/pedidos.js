const PedidosModule = {
  cart: [],
  selectedClienteId: null,

  getPrecioCliente(prod, tipoCliente, porUnidad) {
    let base = Number(prod.precio_normal_usd || 0);
    if (tipoCliente === "mayorista") base = Number(prod.precio_mayorista_usd || base);
    if (tipoCliente === "distribuidor") base = Number(prod.precio_distribuidor_usd || base);

    if (porUnidad) {
      const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));
      return Number((base / upe).toFixed(4));
    }
    return base;
  },

  getCasillerosPendientesCliente(clienteId) {
    if (!clienteId) return {};
    const porTipo = {};
    AppState.movimientosCasilleros
      .filter(m => m.entidad === "CLIENTE" && m.cliente_id === clienteId)
      .forEach(m => {
        porTipo[m.tipo_casillero_id] = (porTipo[m.tipo_casillero_id] || 0) + Number(m.cantidad || 0);
      });
    return porTipo;
  },

  render(container) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Pre-Factura / Pedido de Cliente</h3>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label>Seleccionar Cliente</label>
            <select id="ped-cliente">
              <option value="">-- Elija un cliente --</option>
              ${AppState.clientes.filter(c => c.activo).map(c => `
                <option value="${c.id}" ${this.selectedClienteId === c.id ? "selected" : ""}>
                  ${escapeHtml(c.rif_cedula)} — ${escapeHtml(c.razon_social)} (${c.tipo_cliente.toUpperCase()})
                </option>
              `).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Condición de Pago</label>
            <select id="ped-condicion">
              <option value="CONTADO">Contado</option>
              <option value="CREDITO">Crédito</option>
            </select>
          </div>
          <div class="form-group">
            <label>Días de Crédito</label>
            <input type="number" min="0" id="ped-dias" value="0" />
          </div>
        </div>

        <div id="ped-cliente-info"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Catálogo para Pedido</h3>
        </div>

        <div class="grid-3" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Filtrar por Categoría</label>
            <select id="ped-flt-cat">
              <option value="">Todas las categorías</option>
              ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Buscar Producto o SKU</label>
            <input type="text" id="ped-flt-q" placeholder="Nombre o SKU..." />
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Img</th>
                <th>SKU / Producto</th>
                <th>Stock</th>
                <th>Precio Emp.</th>
                <th>Modo Venta</th>
                <th>Cant.</th>
                <th>Agregar</th>
              </tr>
            </thead>
            <tbody id="tbody-ped-catalogo">
              ${this.renderCatalogoRows(AppState.productos)}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Detalle de Pre-Factura y Cuenta de Casilleros</h3>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Modalidad</th>
                <th>Cant.</th>
                <th>Unid.</th>
                <th>Precio $</th>
                <th>Subtotal $</th>
                <th>Casilleros</th>
                <th>Quitar</th>
              </tr>
            </thead>
            <tbody id="tbody-ped-cart">
              ${this.renderCartRows()}
            </tbody>
          </table>
        </div>

        <div id="ped-resumen-casilleros" style="margin-top:14px;">
          ${this.renderCasillerosSummary()}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:16px; padding-top:12px; border-top:1px solid var(--border);">
          <div>
            <div><strong>Total Pedido:</strong> <span id="ped-total-usd" style="font-size:1.2rem; color:var(--primary);">${fmtUSD(this.getCartTotal())}</span></div>
            <div class="muted">Equivalente: <span id="ped-total-bs">${fmtBs(this.getCartTotal() * AppState.tasaActual)}</span></div>
          </div>
          <button type="button" class="btn btn-success" id="btn-guardar-pedido">Enviar Pedido a Facturación</button>
        </div>
      </div>
    `;

    this.bindEvents();
    this.updateClientePanel();
  },

  getClienteActual() {
    return AppState.clientes.find(c => c.id === this.selectedClienteId) || null;
  },

  updateClientePanel() {
    const box = document.getElementById("ped-cliente-info");
    const cli = this.getClienteActual();
    if (!cli) {
      box.innerHTML = `<div class="alert-box alert-info">Selecciona un cliente para ver su saldo, crédito disponible y casilleros pendientes.</div>`;
      return;
    }

    const m = ClientesModule.getClientMetrics(cli.id);
    const limite = Number(cli.limite_credito_usd || 0);
    const disponible = Math.max(0, limite - m.saldoPendiente);

    document.getElementById("ped-dias").value = cli.dias_credito || 0;
    if (cli.dias_credito > 0) {
      document.getElementById("ped-condicion").value = "CREDITO";
    }

    box.innerHTML = `
      <div class="alert-box ${m.saldoPendiente > 0 ? "alert-warn" : "alert-info"}" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <strong>${escapeHtml(cli.razon_social)}</strong> (${cli.tipo_cliente.toUpperCase()}) •
          Deuda actual: <strong>${fmtUSD(m.saldoPendiente)}</strong> (Vencido: <strong>${fmtUSD(m.saldoVencido)}</strong>) •
          Límite Crédito: <strong>${fmtUSD(limite)}</strong> | Disponible: <strong>${fmtUSD(disponible)}</strong>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="PedidosModule.openHistorialCliente(${cli.id})">
          Historial de facturas y pagos
        </button>
      </div>
    `;
    this.recalcCart();
  },

  openHistorialCliente(clienteId) {
    const cli = AppState.clientes.find(c => c.id === clienteId);
    const facs = AppState.facturas.filter(f => f.cliente_id === clienteId);
    const pags = AppState.cobranzas.filter(p => p.cliente_id === clienteId);

    openModal(`Historial de Facturas y Pagos — ${cli ? cli.razon_social : ""}`, `
      <h4>Facturas</h4>
      <div class="table-responsive" style="margin-bottom:16px;">
        <table>
          <thead><tr><th>Factura</th><th>Emisión</th><th>Vence</th><th>Total $</th><th>Saldo $</th><th>Estado</th></tr></thead>
          <tbody>
            ${facs.length ? facs.map(f => `
              <tr>
                <td><strong>${escapeHtml(f.numero_factura)}</strong></td>
                <td>${fmtFecha(f.fecha_emision)}</td>
                <td>${fmtFecha(f.fecha_vencimiento)}</td>
                <td>${fmtUSD(f.total_usd)}</td>
                <td><strong>${fmtUSD(f.saldo_pendiente_usd)}</strong></td>
                <td><span class="badge ${f.estado === "PAGADA" ? "badge-success" : "badge-warning"}">${escapeHtml(f.estado)}</span></td>
              </tr>
            `).join("") : `<tr><td colspan="6" class="text-center muted">Sin facturas</td></tr>`}
          </tbody>
        </table>
      </div>
      <h4>Pagos / Cobranzas</h4>
      <div class="table-responsive">
        <table>
          <thead><tr><th>Fecha</th><th>Monto</th><th>Equiv. $</th><th>Banco / Ref</th></tr></thead>
          <tbody>
            ${pags.length ? pags.map(p => `
              <tr>
                <td>${fmtFecha(p.fecha_pago)}</td>
                <td>${p.moneda === "USD" ? fmtUSD(p.monto_original) : fmtBs(p.monto_original)}</td>
                <td><strong>${fmtUSD(p.monto_usd)}</strong></td>
                <td>${escapeHtml([p.banco, p.referencia].filter(Boolean).join(" / ") || "-")}</td>
              </tr>
            `).join("") : `<tr><td colspan="4" class="text-center muted">Sin pagos registrados</td></tr>`}
          </tbody>
        </table>
      </div>
    `);
  },

  renderCatalogoRows(list) {
    const cli = this.getClienteActual();
    const tipoCli = cli ? cli.tipo_cliente : "normal";
    const activos = list.filter(p => p.activo);

    if (!activos.length) return `<tr><td colspan="7" class="text-center muted">No hay productos disponibles.</td></tr>`;

    return activos.map(p => {
      const precioEmp = this.getPrecioCliente(p, tipoCli, false);
      const precioUnd = this.getPrecioCliente(p, tipoCli, true);
      return `
        <tr>
          <td><img class="sku-thumb" src="${escapeHtml(p.imagen_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='55%25' font-size='10' text-anchor='middle' fill='%2364748b'%3ESKU%3C/text%3E%3C/svg%3E")}" alt="SKU" /></td>
          <td>
            <div><strong>${escapeHtml(p.sku)}</strong> — ${escapeHtml(p.nombre)}</div>
            <div class="muted" style="font-size:0.76rem;">${escapeHtml(p.presentacion)} (${p.unidades_por_empaque} und) ${p.lleva_casillero ? "• Casillero" : ""}</div>
          </td>
          <td><strong>${p.stock_unidades}</strong> und</td>
          <td>${fmtUSD(precioEmp)}</td>
          <td>
            <select id="ped-modo-${p.id}" style="min-width:125px;">
              <option value="empaque">${escapeHtml(p.presentacion)} (${fmtUSD(precioEmp)})</option>
              <option value="unidad">Unidad (${fmtUSD(precioUnd)})</option>
            </select>
          </td>
          <td><input type="number" min="1" value="1" id="ped-cant-${p.id}" style="width:74px;" /></td>
          <td><button type="button" class="btn btn-primary btn-sm" onclick="PedidosModule.addToCart(${p.id})">+ Agregar</button></td>
        </tr>
      `;
    }).join("");
  },

  addToCart(prodId) {
    const cli = this.getClienteActual();
    if (!cli) return showToast("Primero selecciona un cliente", "error");

    const prod = AppState.productos.find(p => p.id === prodId);
    if (!prod) return;

    const porUnidad = document.getElementById(`ped-modo-${prodId}`).value === "unidad";
    const cant = parseInt(document.getElementById(`ped-cant-${prodId}`).value, 10) || 1;
    const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));
    const unidadesTotales = porUnidad ? cant : cant * upe;

    if (unidadesTotales > Number(prod.stock_unidades || 0)) {
      return showToast(`Stock insuficiente (${prod.stock_unidades} und disponibles)`, "error");
    }

    const precioUnit = this.getPrecioCliente(prod, cli.tipo_cliente, porUnidad);
    const subtotal = Number((cant * precioUnit).toFixed(2));
    // Si lleva casillero y se despacha por empaque completo (o múltiplo de capacidad), se contabilizan casilleros
    const cantCasilleros = prod.lleva_casillero && !porUnidad ? cant : 0;

    this.cart.push({
      producto_id: prod.id,
      nombre: prod.nombre,
      venta_por_unidad: porUnidad,
      cantidad: cant,
      unidades_totales: unidadesTotales,
      precio_unitario_usd: precioUnit,
      subtotal_usd: subtotal,
      lleva_casillero: Boolean(prod.lleva_casillero),
      tipo_casillero_id: prod.tipo_casillero_id,
      cantidad_casilleros: cantCasilleros
    });

    this.refreshCartUI();
  },

  recalcCart() {
    const cli = this.getClienteActual();
    const tipoCli = cli ? cli.tipo_cliente : "normal";
    this.cart = this.cart.map(item => {
      const prod = AppState.productos.find(p => p.id === item.producto_id);
      if (!prod) return item;
      const precio = this.getPrecioCliente(prod, tipoCli, item.venta_por_unidad);
      return {
        ...item,
        precio_unitario_usd: precio,
        subtotal_usd: Number((item.cantidad * precio).toFixed(2))
      };
    });
    this.refreshCartUI();
  },

  refreshCartUI() {
    const tBody = document.getElementById("tbody-ped-cart");
    if (tBody) tBody.innerHTML = this.renderCartRows();
    const casBox = document.getElementById("ped-resumen-casilleros");
    if (casBox) casBox.innerHTML = this.renderCasillerosSummary();
    const totUsd = document.getElementById("ped-total-usd");
    const totBs = document.getElementById("ped-total-bs");
    if (totUsd) totUsd.textContent = fmtUSD(this.getCartTotal());
    if (totBs) totBs.textContent = fmtBs(this.getCartTotal() * AppState.tasaActual);
  },

  getCartTotal() {
    return this.cart.reduce((acc, i) => acc + Number(i.subtotal_usd || 0), 0);
  },

  renderCartRows() {
    if (!this.cart.length) {
      return `<tr><td colspan="8" class="text-center muted">Pre-factura vacía.</td></tr>`;
    }
    return this.cart.map((it, idx) => `
      <tr>
        <td><strong>${escapeHtml(it.nombre)}</strong></td>
        <td>${it.venta_por_unidad ? "Unidad" : "Empaque"}</td>
        <td>${it.cantidad}</td>
        <td>${it.unidades_totales}</td>
        <td>${fmtUSD(it.precio_unitario_usd)}</td>
        <td><strong>${fmtUSD(it.subtotal_usd)}</strong></td>
        <td>${it.cantidad_casilleros > 0 ? `${it.cantidad_casilleros} cas.` : "-"}</td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="PedidosModule.removeCart(${idx})">✕</button></td>
      </tr>
    `).join("");
  },

  removeCart(idx) {
    this.cart.splice(idx, 1);
    this.refreshCartUI();
  },

  renderCasillerosSummary() {
    const pendientesPrevios = this.getCasillerosPendientesCliente(this.selectedClienteId);
    const enDespacho = {};
    this.cart.forEach(it => {
      if (it.lleva_casillero && it.tipo_casillero_id && it.cantidad_casilleros > 0) {
        enDespacho[it.tipo_casillero_id] = (enDespacho[it.tipo_casillero_id] || 0) + Number(it.cantidad_casilleros);
      }
    });

    const allIds = new Set([...Object.keys(pendientesPrevios), ...Object.keys(enDespacho)].map(Number));
    if (!allIds.size) {
      return `<div class="muted" style="font-size:0.84rem;">Sin casilleros pendientes ni en este despacho.</div>`;
    }

    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));
    const rows = Array.from(allIds).map(tid => {
      const pend = Number(pendientesPrevios[tid] || 0);
      const desp = Number(enDespacho[tid] || 0);
      const totalPend = pend + desp;
      return `
        <tr>
          <td><strong>${escapeHtml(casMap[tid] || "Casillero")}</strong></td>
          <td>${pend}</td>
          <td>+${desp}</td>
          <td><strong>${totalPend}</strong></td>
        </tr>
      `;
    }).join("");

    return `
      <div class="alert-box alert-info">
        <strong>Cuenta de Casilleros por Tipo (Pendiente + Despacho = Total Pendiente):</strong>
        <div class="table-responsive" style="margin-top:8px;">
          <table>
            <thead>
              <tr><th>Tipo de Casillero</th><th>Pendiente Anterior</th><th>En Despacho</th><th>Total Casilleros Pendiente</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  bindEvents() {
    document.getElementById("ped-cliente").addEventListener("change", (e) => {
      this.selectedClienteId = e.target.value ? parseInt(e.target.value, 10) : null;
      this.updateClientePanel();
      document.getElementById("tbody-ped-catalogo").innerHTML = this.renderCatalogoRows(AppState.productos);
    });

    const filterCat = () => {
      const cat = document.getElementById("ped-flt-cat").value;
      const q = document.getElementById("ped-flt-q").value.trim().toLowerCase();
      const filtered = AppState.productos.filter(p =>
        (!cat || String(p.categoria_id) === cat) &&
        (!q || p.nombre.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      );
      document.getElementById("tbody-ped-catalogo").innerHTML = this.renderCatalogoRows(filtered);
    };

    document.getElementById("ped-flt-cat").addEventListener("change", filterCat);
    document.getElementById("ped-flt-q").addEventListener("input", filterCat);

    document.getElementById("btn-guardar-pedido").addEventListener("click", async () => {
      if (!hasPerm("pedidos", "crear")) return showToast("Sin permiso para crear pedidos", "error");
      const cli = this.getClienteActual();
      if (!cli) return showToast("Selecciona un cliente", "error");
      if (!this.cart.length) return showToast("Agrega al menos un producto al pedido", "error");

      const totalUsd = Number(this.getCartTotal().toFixed(2));
      const condicion = document.getElementById("ped-condicion").value;
      const dias = parseInt(document.getElementById("ped-dias").value, 10) || 0;

      if (condicion === "CREDITO") {
        const m = ClientesModule.getClientMetrics(cli.id);
        const disponible = Number(cli.limite_credito_usd || 0) - m.saldoPendiente;
        if (totalUsd > disponible) {
          return showToast(`Excede el crédito disponible del cliente (${fmtUSD(disponible)})`, "error");
        }
      }

      const numPedido = `PED-${Date.now().toString().slice(-6)}`;
      const { data: ped, error } = await supabaseClient.from("pedidos").insert([{
        numero_pedido: numPedido,
        cliente_id: cli.id,
        vendedor_nombre: AppState.user.nombre,
        condicion_pago: condicion,
        dias_credito: condicion === "CREDITO" ? dias : 0,
        total_usd: totalUsd,
        estado: "PENDIENTE"
      }]).select().single();

      if (error) return showToast(error.message, "error");

      for (const it of this.cart) {
        await supabaseClient.from("pedidos_detalle").insert([{
          pedido_id: ped.id,
          producto_id: it.producto_id,
          venta_por_unidad: it.venta_por_unidad,
          cantidad: it.cantidad,
          unidades_totales: it.unidades_totales,
          precio_unitario_usd: it.precio_unitario_usd,
          subtotal_usd: it.subtotal_usd,
          lleva_casillero: it.lleva_casillero,
          tipo_casillero_id: it.tipo_casillero_id,
          cantidad_casilleros: it.cantidad_casilleros
        }]);
      }

      this.cart = [];
      showToast(`Pedido ${numPedido} enviado a Facturación`, "success");
      await App.reloadAll();
    });
  }
};
