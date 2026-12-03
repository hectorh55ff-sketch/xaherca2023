const PedidosModule = {
  itemsDraft: [],
  editingPedidoId: null,

  getClienteNivelPrecio(cli) {
    if (!cli) return "normal";
    const raw = String(
      cli.tipo_precio ||
      cli.nivel_precio ||
      cli.lista_precio ||
      cli.categoria_precio ||
      cli.tipo_cliente ||
      "normal"
    ).toLowerCase();

    if (raw.includes("dist")) return "distribuidor";
    if (raw.includes("may")) return "mayorista";
    return "normal";
  },

  getPrecioPorCliente(prod, cli) {
    if (!prod) return 0;
    const nivel = this.getClienteNivelPrecio(cli);
    if (nivel === "distribuidor") {
      return Number(prod.precio_distribuidor_usd ?? prod.precio_mayorista_usd ?? prod.precio_normal_usd ?? 0);
    }
    if (nivel === "mayorista") {
      return Number(prod.precio_mayorista_usd ?? prod.precio_normal_usd ?? 0);
    }
    return Number(prod.precio_normal_usd ?? prod.precio_mayorista_usd ?? prod.precio_distribuidor_usd ?? 0);
  },

  getClienteCasillerosPendientes(cliId) {
    if (!cliId) return 0;
    const movs = (AppState.movimientosCasilleros || []).filter(
      m => String(m.entidad || "").toUpperCase() === "CLIENTE" && Number(m.cliente_id) === Number(cliId)
    );
    return movs.reduce((acc, m) => {
      const op = String(m.tipo_movimiento || "").toUpperCase();
      const cant = Number(m.cantidad || 0);
      if (op.includes("PRESTAMO") || op.includes("CARGO") || op.includes("ENTREGA")) {
        return acc + cant;
      }
      if (op.includes("DEVOLUCION") || op.includes("PAGO") || op.includes("RETORNO")) {
        return acc - cant;
      }
      return acc;
    }, 0);
  },

  renderClienteContextBar(cliId) {
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    if (!cli) {
      return `
        <div id="ped-cli-context" style="background:#f8fafc; border:1px dashed #cbd5e1; border-radius:8px; padding:10px 14px; margin-bottom:14px; color:#64748b; font-size:0.84rem;">
          Selecciona un <strong>Cliente</strong> para ver automáticamente su lista de precios (Normal / Mayorista / Distribuidor) y estado de casilleros.
        </div>
      `;
    }

    const nivel = this.getClienteNivelPrecio(cli);
    const nivelLabel =
      nivel === "distribuidor" ? "Distribuidor" :
      nivel === "mayorista" ? "Mayorista" : "Normal";

    const badgeBg =
      nivel === "distribuidor" ? "#e0e7ff" :
      nivel === "mayorista" ? "#dcfce7" : "#e0f2fe";
    const badgeColor =
      nivel === "distribuidor" ? "#3730a3" :
      nivel === "mayorista" ? "#15803d" : "#0369a1";

    const casPend = this.getClienteCasillerosPendientes(cli.id);

    return `
      <div id="ped-cli-context" style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:10px 14px; margin-bottom:14px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; font-size:0.84rem;">
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
          <strong>${escapeHtml(cli.razon_social || cli.nombre || "Cliente")}</strong>
          ${cli.rif ? `<span class="muted">• RIF: ${escapeHtml(cli.rif)}</span>` : ""}
          ${cli.telefono ? `<span class="muted">• Tel: ${escapeHtml(cli.telefono)}</span>` : ""}
          <span style="background:${badgeBg}; color:${badgeColor}; padding:2px 8px; border-radius:999px; font-weight:700; font-size:0.75rem;">
            Lista: ${nivelLabel}
          </span>
        </div>
        <div>
          Casilleros en cliente: <strong>${Math.max(0, casPend)}</strong>
        </div>
      </div>
    `;
  },

  renderProductoOptionsHtml(selectedId = "", cliId = "") {
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const catId = document.getElementById("ped-flt-cat")?.value || "";
    const q = (document.getElementById("ped-flt-q")?.value || "").trim().toLowerCase();

    const productos = (AppState.productos || []).filter(p => {
      if (p.activo === false) return false;
      if (catId && String(p.categoria_id) !== String(catId)) return false;
      if (q) {
        const sku = String(p.sku || "").toLowerCase();
        const nom = String(p.nombre || "").toLowerCase();
        if (!sku.includes(q) && !nom.includes(q)) return false;
      }
      return true;
    });

    return `
      <option value="">-- Seleccionar SKU (${productos.length} disponibles) --</option>
      ${productos.map(p => {
        const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
        const precio = this.getPrecioPorCliente(p, cli);
        const stockUnd = Number(p.stock_unidades || 0);
        const isSel = String(p.id) === String(selectedId) ? "selected" : "";
        return `
          <option
            value="${p.id}"
            data-precio="${precio}"
            data-upe="${upe}"
            ${isSel}
          >${escapeHtml(p.sku)} — ${escapeHtml(p.nombre)} (${escapeHtml(p.presentacion || "emp")} x${upe}) • ${fmtUSD(precio)} • Stock: ${stockUnd} und</option>
        `;
      }).join("")}
    `;
  },

  render(container) {
    const clientes = AppState.clientes || [];
    const categorias = AppState.categorias || [];
    const tasa = Number(AppState.tasaActual || 1);

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="align-items:flex-start;">
          <div>
            <h3 id="ped-form-title">Tomar Pedido de Preventa</h3>
            <span class="muted" style="font-size:0.8rem;">Selecciona cliente, filtra por categoría/SKU y arma el pedido rápido</span>
          </div>
          <div style="text-align:right; font-size:0.82rem;">
            <div>Tasa del día: <strong>${fmtTasa(tasa)}</strong></div>
            <div class="muted" style="font-size:0.75rem;">Precios calculados en $ y Bs.</div>
          </div>
        </div>

        <form id="form-pedido">
          <div class="grid-4">
            <div class="form-group">
              <label>Cliente</label>
              <select id="ped-cli" required>
                <option value="">-- Seleccionar cliente --</option>
                ${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social || c.nombre || "Cliente")}</option>`).join("")}
              </select>
            </div>

            <div class="form-group">
              <label>N° Pedido / Control</label>
              <input type="text" id="ped-num" placeholder="Auto o manual (Ej: PED-001)" />
            </div>

            <div class="form-group">
              <label>Fecha del Pedido</label>
              <input type="date" id="ped-fecha" value="${new Date().toISOString().slice(0, 10)}" required />
            </div>

            <div class="form-group">
              <label>Observación / Ruta</label>
              <input type="text" id="ped-obs" placeholder="Ej: Entrega en la mañana..." />
            </div>
          </div>

          ${this.renderClienteContextBar("")}

          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-bottom:14px;">
            <div class="grid-2" style="margin-bottom:10px;">
              <div class="form-group" style="margin-bottom:0;">
                <label>Filtrar Categoría</label>
                <select id="ped-flt-cat">
                  <option value="">Todas las categorías</option>
                  ${categorias.map(cat => `<option value="${cat.id}">${escapeHtml(cat.nombre)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label>Buscar por SKU o Nombre</label>
                <input type="text" id="ped-flt-q" placeholder="Escribe SKU o nombre para filtrar..." />
              </div>
            </div>

            <div class="grid-4" style="align-items:end;">
              <div class="form-group" style="margin-bottom:0;">
                <label>Producto (SKU)</label>
                <select id="ped-item-prod">
                  ${this.renderProductoOptionsHtml()}
                </select>
              </div>

              <div class="form-group" style="margin-bottom:0;">
                <label>Cantidad (Empaques / Und)</label>
                <input type="number" min="0.01" step="0.01" id="ped-item-cant" value="1" />
              </div>

              <div class="form-group" style="margin-bottom:0;">
                <label>Precio Unit. ($)</label>
                <input type="number" min="0" step="0.0001" id="ped-item-precio" value="0" />
              </div>

              <div class="form-group" style="margin-bottom:0;">
                <button
                  type="button"
                  id="btn-add-ped-item"
                  style="
                    width:100%;
                    background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
                    color:#ffffff;
                    border:1px solid #0284c7;
                    padding:8px 12px;
                    border-radius:6px;
                    font-weight:600;
                    font-size:0.84rem;
                    cursor:pointer;
                    box-shadow:0 2px 6px rgba(2,132,199,0.22);
                  "
                >+ Agregar al Pedido</button>
              </div>
            </div>
          </div>

          <div class="table-responsive" style="margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>SKU / PRODUCTO</th>
                  <th>PRESENTACIÓN</th>
                  <th>CANTIDAD</th>
                  <th>UNIDADES TOT.</th>
                  <th>PRECIO UNIT. ($)</th>
                  <th>SUBTOTAL ($ / BS.)</th>
                  <th>CASILLERO</th>
                  <th>ACCIÓN</th>
                </tr>
              </thead>
              <tbody id="tbody-ped-items">
                ${this.renderDraftItemsRows()}
              </tbody>
            </table>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div id="ped-totales-box" style="font-size:0.92rem;">
              ${this.renderTotalesHtml()}
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="submit" class="btn btn-primary" id="btn-save-pedido">Guardar Pedido</button>
              <button type="button" class="btn btn-outline" id="btn-reset-pedido">Limpiar</button>
            </div>
          </div>
        </form>
      </div>

      ${this.renderHistorialPedidosCard()}
    `;

    this.bindFormularioEvents();
    this.bindHistorialPedidosEvents();
  },

  renderDraftItemsRows() {
    if (!this.itemsDraft.length) {
      return `<tr><td colspan="8" class="text-center muted">Aún no has agregado productos a este pedido.</td></tr>`;
    }

    const tasa = Number(AppState.tasaActual || 1);
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [Number(t.id), t.nombre]));

    return this.itemsDraft.map((item, idx) => {
      const p = prodMap[Number(item.producto_id)] || {};
      const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
      const cant = Number(item.cantidad || 0);
      const precio = Number(item.precio_unitario_usd || 0);
      const undTot = Math.round(cant * upe);
      const subUsd = cant * precio;
      const subBs = subUsd * tasa;

      const llevaCas = Boolean(p.lleva_casillero ?? item.lleva_casillero);
      const casNombre = casMap[Number(p.tipo_casillero_id || item.tipo_casillero_id)] || "Retornable";
      const casCant = llevaCas ? Math.floor(cant) : 0;

      return `
        <tr>
          <td><strong>${escapeHtml(p.sku || "")}</strong> — ${escapeHtml(p.nombre || item.nombre || "Producto")}</td>
          <td>${escapeHtml(p.presentacion || item.presentacion || "unidad")} (${upe} und)</td>
          <td>
            <div style="display:inline-flex; align-items:center; gap:5px;">
              <button type="button" class="btn btn-outline btn-sm" style="padding:1px 7px;" onclick="PedidosModule.stepDraftQty(${idx}, -1)">-</button>
              <strong>${cant}</strong>
              <button type="button" class="btn btn-outline btn-sm" style="padding:1px 7px;" onclick="PedidosModule.stepDraftQty(${idx}, 1)">+</button>
            </div>
          </td>
          <td><strong>${undTot}</strong> und</td>
          <td>${fmtUSD(precio)}</td>
          <td>
            <div><strong>${fmtUSD(subUsd)}</strong></div>
            <div class="muted" style="font-size:0.75rem;">${fmtBs(subBs)}</div>
          </td>
          <td>
            ${llevaCas
              ? `<span class="badge badge-warning">${casCant} ${escapeHtml(casNombre)}</span>`
              : `<span class="muted">-</span>`}
          </td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" onclick="PedidosModule.removeDraftItem(${idx})">Quitar</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  renderTotalesHtml() {
    const tasa = Number(AppState.tasaActual || 1);
    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.precio_unitario_usd || 0),
      0
    );
    const totalUnd = this.itemsDraft.reduce((acc, item) => {
      const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
      return acc + Math.round(Number(item.cantidad || 0) * upe);
    }, 0);

    return `
      <span>Ítems: <strong>${this.itemsDraft.length}</strong> (${totalUnd} und)</span>
      <span style="margin-left:14px;">Total Pedido: <strong>${fmtUSD(totalUsd)}</strong> <span class="muted">(${fmtBs(totalUsd * tasa)})</span></span>
    `;
  },

  refreshDraftUI() {
    const tbody = document.getElementById("tbody-ped-items");
    if (tbody) tbody.innerHTML = this.renderDraftItemsRows();
    const totBox = document.getElementById("ped-totales-box");
    if (totBox) totBox.innerHTML = this.renderTotalesHtml();
  },

  stepDraftQty(index, delta) {
    const item = this.itemsDraft[index];
    if (!item) return;
    const nextVal = Number(item.cantidad || 0) + Number(delta || 0);
    if (nextVal <= 0) {
      this.removeDraftItem(index);
      return;
    }
    item.cantidad = Number(nextVal.toFixed(2));
    this.refreshDraftUI();
  },

  removeDraftItem(index) {
    this.itemsDraft.splice(index, 1);
    this.refreshDraftUI();
  },

  syncProductSelectAndPrice(keepSelectedId = "") {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const prodSel = document.getElementById("ped-item-prod");
    const precioInp = document.getElementById("ped-item-precio");
    if (!prodSel) return;

    const currentId = keepSelectedId || prodSel.value;
    prodSel.innerHTML = this.renderProductoOptionsHtml(currentId, cliId);

    const opt = prodSel.options[prodSel.selectedIndex];
    if (opt && opt.value && precioInp) {
      precioInp.value = Number(opt.dataset.precio || 0);
    }
  },

  recalculateDraftPricesForCliente() {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    if (!cli) return;

    this.itemsDraft = this.itemsDraft.map(item => {
      const prod = (AppState.productos || []).find(p => Number(p.id) === Number(item.producto_id));
      if (!prod) return item;
      return {
        ...item,
        precio_unitario_usd: this.getPrecioPorCliente(prod, cli)
      };
    });

    this.refreshDraftUI();
  },

  bindFormularioEvents() {
    const cliSel = document.getElementById("ped-cli");
    const catFlt = document.getElementById("ped-flt-cat");
    const qFlt = document.getElementById("ped-flt-q");
    const prodSel = document.getElementById("ped-item-prod");
    const precioInp = document.getElementById("ped-item-precio");

    cliSel?.addEventListener("change", () => {
      const ctxEl = document.getElementById("ped-cli-context");
      if (ctxEl) {
        ctxEl.outerHTML = this.renderClienteContextBar(cliSel.value);
      }
      this.syncProductSelectAndPrice();
      this.recalculateDraftPricesForCliente();
    });

    catFlt?.addEventListener("change", () => this.syncProductSelectAndPrice());
    qFlt?.addEventListener("input", () => this.syncProductSelectAndPrice());

    prodSel?.addEventListener("change", () => {
      const opt = prodSel.options[prodSel.selectedIndex];
      if (precioInp) {
        precioInp.value = opt && opt.value ? Number(opt.dataset.precio || 0) : 0;
      }
    });

    document.getElementById("btn-add-ped-item")?.addEventListener("click", () => {
      const prodId = parseInt(prodSel?.value || "0", 10);
      const cant = parseFloat(document.getElementById("ped-item-cant")?.value || "0");
      const precio = parseFloat(precioInp?.value || "0");

      if (!prodId || cant <= 0) {
        return showToast("Selecciona un producto y una cantidad mayor a cero", "error");
      }

      const p = (AppState.productos || []).find(x => Number(x.id) === prodId);
      const upe = Math.max(1, Number(p?.unidades_por_empaque || 1));

      const existingIdx = this.itemsDraft.findIndex(x => Number(x.producto_id) === prodId);
      if (existingIdx >= 0) {
        this.itemsDraft[existingIdx].cantidad = Number((Number(this.itemsDraft[existingIdx].cantidad || 0) + cant).toFixed(2));
        this.itemsDraft[existingIdx].precio_unitario_usd = precio >= 0 ? precio : this.itemsDraft[existingIdx].precio_unitario_usd;
      } else {
        this.itemsDraft.push({
          producto_id: prodId,
          nombre: p?.nombre || "",
          presentacion: p?.presentacion || "unidad",
          unidades_por_empaque: upe,
          cantidad: cant,
          precio_unitario_usd: precio >= 0 ? precio : 0,
          lleva_casillero: Boolean(p?.lleva_casillero),
          tipo_casillero_id: p?.tipo_casillero_id || null
        });
      }

      const cantInp = document.getElementById("ped-item-cant");
      if (cantInp) cantInp.value = 1;

      this.refreshDraftUI();
    });

    document.getElementById("btn-reset-pedido")?.addEventListener("click", () => {
      this.resetFormulario();
    });

    document.getElementById("form-pedido")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await this.guardarPedido();
    });
  },

  resetFormulario() {
    this.editingPedidoId = null;
    this.itemsDraft = [];

    const form = document.getElementById("form-pedido");
    if (form) form.reset();

    const titleEl = document.getElementById("ped-form-title");
    if (titleEl) titleEl.textContent = "Tomar Pedido de Preventa";

    const saveBtn = document.getElementById("btn-save-pedido");
    if (saveBtn) saveBtn.textContent = "Guardar Pedido";

    const fechaInp = document.getElementById("ped-fecha");
    if (fechaInp) fechaInp.value = new Date().toISOString().slice(0, 10);

    const ctxEl = document.getElementById("ped-cli-context");
    if (ctxEl) ctxEl.outerHTML = this.renderClienteContextBar("");

    this.syncProductSelectAndPrice("");
    this.refreshDraftUI();
  },

  cargarPedidoEnFormulario(pedido) {
    this.editingPedidoId = pedido.id;

    const titleEl = document.getElementById("ped-form-title");
    if (titleEl) {
      titleEl.textContent = `Editando Pedido #${pedido.numero_pedido || pedido.numero_documento || pedido.id}`;
    }

    const saveBtn = document.getElementById("btn-save-pedido");
    if (saveBtn) saveBtn.textContent = "Actualizar Pedido";

    const cliSel = document.getElementById("ped-cli");
    if (cliSel) cliSel.value = pedido.cliente_id || "";

    const ctxEl = document.getElementById("ped-cli-context");
    if (ctxEl) ctxEl.outerHTML = this.renderClienteContextBar(pedido.cliente_id || "");

    const numInp = document.getElementById("ped-num");
    if (numInp) numInp.value = pedido.numero_pedido || pedido.numero_documento || "";

    const fechaInp = document.getElementById("ped-fecha");
    if (fechaInp) {
      fechaInp.value = String(pedido.fecha_pedido || pedido.fecha_emision || pedido.creado_en || "").slice(0, 10);
    }

    const obsInp = document.getElementById("ped-obs");
    if (obsInp) obsInp.value = pedido.observacion || pedido.notas || "";

    const detalles = (AppState.pedidosDetalle || AppState.pedidoDetalle || []).filter(
      d => Number(d.pedido_id) === Number(pedido.id)
    );

    if (detalles.length) {
      this.itemsDraft = detalles.map(d => {
        const p = (AppState.productos || []).find(x => Number(x.id) === Number(d.producto_id));
        const upe = Math.max(1, Number(d.unidades_por_empaque || p?.unidades_por_empaque || 1));
        const undTot = Number(d.unidades_totales || 0);
        const cant = d.cantidad !== undefined && d.cantidad !== null
          ? Number(d.cantidad)
          : (undTot / upe);
        return {
          producto_id: d.producto_id,
          nombre: p?.nombre || "",
          presentacion: p?.presentacion || "unidad",
          unidades_por_empaque: upe,
          cantidad: cant,
          precio_unitario_usd: Number(d.precio_unitario_usd || 0),
          lleva_casillero: Boolean(p?.lleva_casillero),
          tipo_casillero_id: p?.tipo_casillero_id || null
        };
      });
    } else {
      this.itemsDraft = [];
    }

    this.syncProductSelectAndPrice("");
    this.refreshDraftUI();
  },

  async guardarPedido() {
    const isEdit = Boolean(this.editingPedidoId);
    if (typeof hasPerm === "function") {
      if (!isEdit && !hasPerm("pedidos", "crear")) {
        return showToast("Sin permiso para crear pedidos", "error");
      }
      if (isEdit && !hasPerm("pedidos", "editar")) {
        return showToast("Sin permiso para editar pedidos", "error");
      }
    }

    const cliId = parseInt(document.getElementById("ped-cli")?.value || "0", 10);
    const fechaPedido = document.getElementById("ped-fecha")?.value || new Date().toISOString().slice(0, 10);
    const obs = (document.getElementById("ped-obs")?.value || "").trim();
    const numManual = (document.getElementById("ped-num")?.value || "").trim();
    const tasa = Number(AppState.tasaActual || 1);

    if (!cliId) {
      return showToast("Selecciona un cliente para el pedido", "error");
    }
    if (!this.itemsDraft.length) {
      return showToast("Agrega al menos un producto al pedido", "error");
    }

    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.precio_unitario_usd || 0),
      0
    );

    const numeroPedido = numManual || `PED-${Date.now().toString().slice(-6)}`;

    if (isEdit) {
      const { error } = await supabaseClient
        .from("pedidos")
        .update({
          cliente_id: cliId,
          numero_pedido: numeroPedido,
          fecha_pedido: fechaPedido,
          total_usd: totalUsd,
          tasa_cambio: tasa,
          observacion: obs || null
        })
        .eq("id", this.editingPedidoId);

      if (error) return showToast(error.message, "error");

      try {
        await supabaseClient.from("pedidos_detalle").delete().eq("pedido_id", this.editingPedidoId);
        for (const item of this.itemsDraft) {
          const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
          const undTot = Math.round(Number(item.cantidad || 0) * upe);
          await supabaseClient.from("pedidos_detalle").insert([{
            pedido_id: this.editingPedidoId,
            producto_id: item.producto_id,
            cantidad: Number(item.cantidad || 0),
            unidades_por_empaque: upe,
            unidades_totales: undTot,
            precio_unitario_usd: Number(item.precio_unitario_usd || 0)
          }]);
        }
      } catch (_) {}

      showToast("Pedido actualizado correctamente", "success");
      this.resetFormulario();
      if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
      return;
    }

    const { data: pedidoCreado, error: pedErr } = await supabaseClient
      .from("pedidos")
      .insert([{
        cliente_id: cliId,
        numero_pedido: numeroPedido,
        fecha_pedido: fechaPedido,
        total_usd: totalUsd,
        estado: "PENDIENTE",
        tasa_cambio: tasa,
        observacion: obs || null,
        creado_por: AppState.user?.nombre || ""
      }])
      .select()
      .single();

    if (pedErr) return showToast(pedErr.message, "error");

    try {
      for (const item of this.itemsDraft) {
        const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
        const undTot = Math.round(Number(item.cantidad || 0) * upe);
        await supabaseClient.from("pedidos_detalle").insert([{
          pedido_id: pedidoCreado.id,
          producto_id: item.producto_id,
          cantidad: Number(item.cantidad || 0),
          unidades_por_empaque: upe,
          unidades_totales: undTot,
          precio_unitario_usd: Number(item.precio_unitario_usd || 0)
        }]);
      }
    } catch (_) {}

    showToast("Pedido guardado correctamente", "success");
    this.resetFormulario();
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  },

  renderHistorialPedidosCard() {
    const clientes = AppState.clientes || [];
    const pedidos = AppState.pedidos || [];

    return `
      <div class="card">
        <div class="card-header">
          <h3>Historial de Pedidos</h3>
          <span class="muted" style="font-size:0.82rem;">Mostrando últimos 15 pedidos</span>
        </div>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Cliente</label>
            <select id="flt-ped-cli">
              <option value="">Todos</option>
              ${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social || c.nombre || "Cliente")}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label>Estado</label>
            <select id="flt-ped-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="FACTURADO">Facturado</option>
              <option value="ANULADO">Anulado</option>
            </select>
          </div>

          <div class="form-group">
            <label>N° Pedido</label>
            <input type="text" id="flt-ped-num" placeholder="Buscar pedido..." />
          </div>

          <div class="form-group">
            <label>Fecha Desde / Hasta</label>
            <div style="display:flex; gap:6px;">
              <input type="date" id="flt-ped-desde" />
              <input type="date" id="flt-ped-hasta" />
            </div>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>PEDIDO</th>
                <th>CLIENTE</th>
                <th>FECHA</th>
                <th>TOTAL ($ / BS.)</th>
                <th>ESTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody id="tbody-historial-pedidos">
              ${this.renderHistorialPedidosRows(pedidos)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  getFilteredPedidos() {
    const cliId = document.getElementById("flt-ped-cli")?.value || "";
    const estado = document.getElementById("flt-ped-est")?.value || "";
    const numQ = (document.getElementById("flt-ped-num")?.value || "").trim().toLowerCase();
    const desde = document.getElementById("flt-ped-desde")?.value || "";
    const hasta = document.getElementById("flt-ped-hasta")?.value || "";

    return (AppState.pedidos || []).filter(p => {
      const fDate = String(p.fecha_pedido || p.fecha_emision || p.creado_en || "").slice(0, 10);
      const estActual = String(p.estado || "PENDIENTE").toUpperCase();
      const numPed = String(p.numero_pedido || p.numero_documento || p.id || "").toLowerCase();

      if (cliId && String(p.cliente_id) !== String(cliId)) return false;
      if (estado && estActual !== estado) return false;
      if (numQ && !numPed.includes(numQ)) return false;
      if (desde && (!fDate || fDate < desde)) return false;
      if (hasta && (!fDate || fDate > hasta)) return false;
      return true;
    });
  },

  renderHistorialPedidosRows(pedidosList) {
    const tasa = Number(AppState.tasaActual || 1);
    const cliMap = Object.fromEntries(
      (AppState.clientes || []).map(c => [Number(c.id), c.razon_social || c.nombre || "Cliente"])
    );

    const ultimos = [...pedidosList]
      .sort((a, b) => {
        const da = new Date(a.fecha_pedido || a.fecha_emision || a.creado_en || 0).getTime();
        const db = new Date(b.fecha_pedido || b.fecha_emision || b.creado_en || 0).getTime();
        return db - da || Number(b.id || 0) - Number(a.id || 0);
      })
      .slice(0, 15);

    if (!ultimos.length) {
      return `<tr><td colspan="6" class="text-center muted">No hay pedidos para este filtro.</td></tr>`;
    }

    return ultimos.map(p => {
      const estado = String(p.estado || "PENDIENTE").toUpperCase();
      const badgeClass =
        estado === "ANULADO" ? "badge-danger" :
        estado === "FACTURADO" ? "badge-success" : "badge-warning";

      const bloqueado = estado === "ANULADO" || estado === "FACTURADO";
      const totalUsd = Number(p.total_usd || 0);

      return `
        <tr>
          <td><strong>${escapeHtml(p.numero_pedido || p.numero_documento || p.id)}</strong></td>
          <td>${escapeHtml(cliMap[Number(p.cliente_id)] || p.cliente_nombre || "-")}</td>
          <td>${fmtFecha(p.fecha_pedido || p.fecha_emision || p.creado_en)}</td>
          <td>
            <div><strong>${fmtUSD(totalUsd)}</strong></div>
            <div class="muted" style="font-size:0.75rem;">${fmtBs(totalUsd * tasa)}</div>
          </td>
          <td><span class="badge ${badgeClass}">${escapeHtml(estado)}</span></td>
          <td class="actions-cell">
            <button type="button" class="btn btn-outline btn-sm" ${bloqueado ? "disabled" : ""} onclick="PedidosModule.editarPedido(${p.id})">Editar</button>
            <button type="button" class="btn btn-danger btn-sm" ${estado === "ANULADO" ? "disabled" : ""} onclick="PedidosModule.anularPedido(${p.id})">Anular</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  bindHistorialPedidosEvents() {
    const refreshRows = () => {
      const tbody = document.getElementById("tbody-historial-pedidos");
      if (!tbody) return;
      tbody.innerHTML = this.renderHistorialPedidosRows(this.getFilteredPedidos());
    };

    ["flt-ped-cli", "flt-ped-est", "flt-ped-num", "flt-ped-desde", "flt-ped-hasta"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", refreshRows);
      el.addEventListener("change", refreshRows);
    });
  },

  editarPedido(id) {
    if (typeof hasPerm === "function" && !hasPerm("pedidos", "editar")) {
      return showToast("Sin permiso para editar pedidos", "error");
    }
    const p = (AppState.pedidos || []).find(x => Number(x.id) === Number(id));
    if (!p) return;
    this.cargarPedidoEnFormulario(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  async anularPedido(id) {
    if (typeof hasPerm === "function" && !hasPerm("pedidos", "eliminar") && !hasPerm("pedidos", "editar")) {
      return showToast("Sin permiso para anular pedidos", "error");
    }
    const p = (AppState.pedidos || []).find(x => Number(x.id) === Number(id));
    if (!p) return;

    const pedLabel = p.numero_pedido || p.numero_documento || p.id;
    if (!confirm(`¿Anular el pedido #${pedLabel}?`)) return;

    const { error } = await supabaseClient
      .from("pedidos")
      .update({ estado: "ANULADO" })
      .eq("id", p.id);

    if (error) return showToast(error.message, "error");

    if (this.editingPedidoId && Number(this.editingPedidoId) === Number(p.id)) {
      this.resetFormulario();
    }

    showToast("Pedido anulado", "success");
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  }
};
