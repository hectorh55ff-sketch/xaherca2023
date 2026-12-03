const ClientesModule = {
  viewingHistoryId: null,
  historyTab: "compras",

  getClientMetrics(clienteId) {
    const hoy = new Date().toISOString().slice(0, 10);
    const facCliente = AppState.facturas.filter(f => f.cliente_id === clienteId && f.estado !== "ANULADA");
    const saldoPendiente = facCliente.reduce((acc, f) => acc + Number(f.saldo_pendiente_usd || 0), 0);
    const saldoVencido = facCliente
      .filter(f => Number(f.saldo_pendiente_usd || 0) > 0 && f.fecha_vencimiento < hoy)
      .reduce((acc, f) => acc + Number(f.saldo_pendiente_usd || 0), 0);
    return { saldoPendiente, saldoVencido };
  },

  openClientHistory(clienteId) {
    this.viewingHistoryId = clienteId;
    this.historyTab = "compras";
    const container = document.getElementById("module-container");
    if (container) this.render(container);
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  backToDirectory() {
    this.viewingHistoryId = null;
    const container = document.getElementById("module-container");
    if (container) this.render(container);
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  viewFacturaDetalle(facturaId) {
    const fac = AppState.facturas.find(f => f.id === facturaId);
    if (!fac) return;
    const cli = AppState.clientes.find(c => c.id === fac.cliente_id);
    const prodMap = Object.fromEntries(AppState.productos.map(p => [p.id, p]));
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));
    const dets = AppState.facturasDetalle.filter(d => d.factura_id === facturaId);

    const rows = dets.map(d => {
      const p = prodMap[d.producto_id] || {};
      const casNombre = d.lleva_casillero ? (casMap[d.tipo_casillero_id] || "Casillero") : "-";
      return `
        <tr>
          <td><strong>${escapeHtml(p.sku || "")}</strong> — ${escapeHtml(p.nombre || "Producto")}</td>
          <td>${d.venta_por_unidad ? "Unidad" : escapeHtml(p.presentacion || "Empaque")}</td>
          <td>${d.cantidad}</td>
          <td>${d.unidades_totales} und</td>
          <td>${fmtUSD(d.precio_unitario_usd)}</td>
          <td><strong>${fmtUSD(d.subtotal_usd)}</strong></td>
          <td>${d.cantidad_casilleros > 0 ? `${d.cantidad_casilleros} (${escapeHtml(casNombre)})` : "-"}</td>
        </tr>
      `;
    }).join("");

    openModal(`Factura ${escapeHtml(fac.numero_factura)} — ${escapeHtml(cli ? cli.razon_social : "Cliente")}`, `
      <div class="grid-3" style="margin-bottom:14px; font-size:0.86rem;">
        <div><strong>Emisión:</strong> ${fmtFecha(fac.fecha_emision)}</div>
        <div><strong>Vencimiento:</strong> ${fmtFecha(fac.fecha_vencimiento)}</div>
        <div><strong>Condición:</strong> ${escapeHtml(fac.condicion_pago)}</div>
        <div><strong>Tasa:</strong> ${fmtTasa(fac.tasa_cambio)}</div>
        <div><strong>Total Factura:</strong> <strong>${fmtUSD(fac.total_usd)}</strong></div>
        <div><strong>Saldo Pendiente:</strong> <strong>${fmtUSD(fac.saldo_pendiente_usd)}</strong></div>
      </div>
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Producto (SKU)</th>
              <th>Modalidad</th>
              <th>Cant.</th>
              <th>Unidades</th>
              <th>Precio $</th>
              <th>Subtotal $</th>
              <th>Casilleros</th>
            </tr>
          </thead>
          <tbody>
            ${rows || `<tr><td colspan="7" class="text-center muted">Sin líneas de detalle.</td></tr>`}
          </tbody>
        </table>
      </div>
    `);
  },

  renderHistoryView(container) {
    const cli = AppState.clientes.find(c => c.id === this.viewingHistoryId);
    if (!cli) {
      this.viewingHistoryId = null;
      return this.render(container);
    }

    const metrics = this.getClientMetrics(cli.id);
    const facs = AppState.facturas.filter(f => f.cliente_id === cli.id);
    const pags = AppState.cobranzas.filter(p => p.cliente_id === cli.id);
    const movCas = AppState.movimientosCasilleros.filter(m => m.entidad === "CLIENTE" && m.cliente_id === cli.id);
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t]));

    const saldoCasPorTipo = {};
    movCas.forEach(m => {
      saldoCasPorTipo[m.tipo_casillero_id] = (saldoCasPorTipo[m.tipo_casillero_id] || 0) + Number(m.cantidad || 0);
    });

    const totalComprasUsd = facs.filter(f => f.estado !== "ANULADA").reduce((a, b) => a + Number(b.total_usd || 0), 0);
    const totalPagadoUsd = pags.reduce((a, b) => a + Number(b.monto_usd || 0), 0);
    const totalCasPendientes = Object.values(saldoCasPorTipo).reduce((a, b) => a + Number(b || 0), 0);

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>Historial del Cliente: ${escapeHtml(cli.razon_social)} (${escapeHtml(cli.rif_cedula)})</h3>
            <div class="muted" style="font-size:0.82rem;">
              Tipo: <strong>${escapeHtml(cli.tipo_cliente.toUpperCase())}</strong> • Ruta: ${escapeHtml(cli.zona_ruta || "-")} • Tel: ${escapeHtml(cli.telefonos || "-")}
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="ClientesModule.backToDirectory()">← Volver a Clientes</button>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Total Comprado ($)</div>
            <div class="kpi-value">${fmtUSD(totalComprasUsd)}</div>
            <div class="kpi-sub">${facs.length} facturas emitidas</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Pagado ($)</div>
            <div class="kpi-value" style="color:var(--success);">${fmtUSD(totalPagadoUsd)}</div>
            <div class="kpi-sub">${pags.length} pagos registrados</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Saldo Pendiente ($)</div>
            <div class="kpi-value" style="color:${metrics.saldoPendiente > 0 ? "var(--danger)" : "var(--text-main)"};">${fmtUSD(metrics.saldoPendiente)}</div>
            <div class="kpi-sub">Vencido: ${fmtUSD(metrics.saldoVencido)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Casilleros en Préstamo</div>
            <div class="kpi-value">${totalCasPendientes}</div>
            <div class="kpi-sub">${movCas.length} movimientos</div>
          </div>
        </div>

        <div class="subtabs">
          <button type="button" class="subtab-btn ${this.historyTab === "compras" ? "active" : ""}" data-htab="compras">🧾 Compras / Facturas (${facs.length})</button>
          <button type="button" class="subtab-btn ${this.historyTab === "pagos" ? "active" : ""}" data-htab="pagos">💵 Pagos (${pags.length})</button>
          <button type="button" class="subtab-btn ${this.historyTab === "casilleros" ? "active" : ""}" data-htab="casilleros">🥤 Casilleros (${movCas.length})</button>
        </div>

        <div id="client-history-tab-content"></div>
      </div>
    `;

    container.querySelectorAll("[data-htab]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.historyTab = btn.dataset.htab;
        this.renderHistoryView(container);
      });
    });

    const tabTarget = document.getElementById("client-history-tab-content");

    if (this.historyTab === "compras") {
      tabTarget.innerHTML = `
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Condición</th>
                <th>Total $</th>
                <th>Saldo $</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              ${facs.length ? facs.map(f => `
                <tr>
                  <td><strong>${escapeHtml(f.numero_factura)}</strong></td>
                  <td>${fmtFecha(f.fecha_emision)}</td>
                  <td>${fmtFecha(f.fecha_vencimiento)}</td>
                  <td>${escapeHtml(f.condicion_pago)}</td>
                  <td>${fmtUSD(f.total_usd)}</td>
                  <td><strong>${fmtUSD(f.saldo_pendiente_usd)}</strong></td>
                  <td><span class="badge ${f.estado === "PAGADA" ? "badge-success" : "badge-warning"}">${escapeHtml(f.estado)}</span></td>
                  <td><button type="button" class="btn btn-outline btn-sm" onclick="ClientesModule.viewFacturaDetalle(${f.id})">Ver Factura</button></td>
                </tr>
              `).join("") : `<tr><td colspan="8" class="text-center muted">Este cliente no tiene facturas registradas.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } else if (this.historyTab === "pagos") {
      tabTarget.innerHTML = `
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha Pago</th>
                <th>Moneda</th>
                <th>Monto Original</th>
                <th>Tasa</th>
                <th>Equivalente $</th>
                <th>Banco / Referencia</th>
                <th>Reportado Por</th>
              </tr>
            </thead>
            <tbody>
              ${pags.length ? pags.map(p => `
                <tr>
                  <td>${fmtFecha(p.fecha_pago)}</td>
                  <td><span class="badge badge-info">${escapeHtml(p.moneda)}</span></td>
                  <td>${p.moneda === "USD" ? fmtUSD(p.monto_original) : fmtBs(p.monto_original)}</td>
                  <td>${fmtTasa(p.tasa_dia)}</td>
                  <td><strong>${fmtUSD(p.monto_usd)}</strong></td>
                  <td>${escapeHtml([p.banco, p.referencia].filter(Boolean).join(" / ") || "-")}</td>
                  <td>${escapeHtml(p.reportado_por || "-")}</td>
                </tr>
              `).join("") : `<tr><td colspan="7" class="text-center muted">Este cliente no tiene pagos registrados.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    } else {
      const resumenEntries = Object.entries(saldoCasPorTipo);
      tabTarget.innerHTML = `
        <div class="alert-box alert-info" style="margin-bottom:14px;">
          <strong>Saldo actual de casilleros por tipo con este cliente:</strong>
          <div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:12px;">
            ${resumenEntries.length
              ? resumenEntries.map(([tid, cant]) => {
                  const tObj = casMap[tid];
                  return `<span>• <strong>${escapeHtml(tObj ? tObj.nombre : "Casillero")}:</strong> ${cant} cas. (${fmtBs(cant * Number((tObj && tObj.costo_actual_bs) || 0))})</span>`;
                }).join("")
              : `<span>Sin casilleros pendientes.</span>`}
          </div>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo Casillero</th>
                <th>Operación</th>
                <th>Cantidad</th>
                <th>Monto Bs.</th>
                <th>Banco / Referencia</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              ${movCas.length ? movCas.map(m => `
                <tr>
                  <td>${fmtFechaHora(m.fecha_movimiento)}</td>
                  <td><strong>${escapeHtml((casMap[m.tipo_casillero_id] && casMap[m.tipo_casillero_id].nombre) || "-")}</strong></td>
                  <td>${escapeHtml(m.tipo_movimiento)}</td>
                  <td><strong>${m.cantidad}</strong></td>
                  <td>${Number(m.monto_bs || 0) > 0 ? fmtBs(m.monto_bs) : "-"}</td>
                  <td>${escapeHtml([m.banco, m.referencia].filter(Boolean).join(" / ") || "-")}</td>
                  <td>${escapeHtml(m.usuario_nombre || "-")}</td>
                </tr>
              `).join("") : `<tr><td colspan="7" class="text-center muted">Sin movimientos de casilleros para este cliente.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }
  },

  render(container) {
    if (this.viewingHistoryId !== null) {
      return this.renderHistoryView(container);
    }

    const totalClientes = AppState.clientes.length;
    let totalPorCobrar = 0;
    let totalVencido = 0;
    let totalLimiteCredito = 0;

    const enriched = AppState.clientes.map(c => {
      const m = this.getClientMetrics(c.id);
      totalPorCobrar += m.saldoPendiente;
      totalVencido += m.saldoVencido;
      totalLimiteCredito += Number(c.limite_credito_usd || 0);
      return { ...c, ...m };
    });

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Clientes Registrados</div>
          <div class="kpi-value">${totalClientes}</div>
          <div class="kpi-sub">Activos: ${AppState.clientes.filter(c => c.activo).length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Saldo por Cobrar</div>
          <div class="kpi-value">${fmtUSD(totalPorCobrar)}</div>
          <div class="kpi-sub">${fmtBs(totalPorCobrar * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Saldos Vencidos</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalVencido)}</div>
          <div class="kpi-sub">Facturas fuera de plazo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Límite de Crédito Total</div>
          <div class="kpi-value">${fmtUSD(totalLimiteCredito)}</div>
          <div class="kpi-sub">Disponible global: ${fmtUSD(Math.max(0, totalLimiteCredito - totalPorCobrar))}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Crear / Editar Cliente</h3>
        </div>
        <form id="form-cliente">
          <input type="hidden" id="cli-id" />
          <div class="grid-3">
            <div class="form-group">
              <label>RIF o Cédula</label>
              <input type="text" id="cli-rif" placeholder="J-12345678-9 o V-12345678" required />
            </div>
            <div class="form-group">
              <label>Nombre o Razón Social</label>
              <input type="text" id="cli-nombre" required />
            </div>
            <div class="form-group">
              <label>Tipo de Cliente</label>
              <select id="cli-tipo">
                <option value="normal">Cliente Normal</option>
                <option value="mayorista">Cliente Mayorista</option>
                <option value="distribuidor">Cliente Distribuidor</option>
              </select>
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label>Teléfonos</label>
              <input type="text" id="cli-tel" />
            </div>
            <div class="form-group">
              <label>Correo</label>
              <input type="email" id="cli-correo" />
            </div>
            <div class="form-group">
              <label>Zona o Ruta</label>
              <input type="text" id="cli-zona" placeholder="Ej: Ruta Norte / Sabaneta" />
            </div>
            <div class="form-group">
              <label>Límite de Crédito ($)</label>
              <input type="number" step="0.01" min="0" id="cli-limite" value="0" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label>Días de Crédito Asignados</label>
              <input type="number" min="0" id="cli-dias-cred" value="0" />
            </div>
            <div class="form-group">
              <label>Dirección</label>
              <input type="text" id="cli-dir" />
            </div>
          </div>

          <div class="form-group">
            <label>Días de Visita Correspondientes (selección múltiple)</label>
            <div class="days-selector" id="cli-dias-visita">
              ${["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map(d => `
                <label class="day-pill">
                  <input type="checkbox" value="${d}" class="dia-visita-chk" /> ${d}
                </label>
              `).join("")}
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary">Guardar Cliente</button>
            <button type="button" class="btn btn-outline" id="btn-reset-cli">Limpiar</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Directorio de Clientes</h3>
        </div>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Buscar por Nombre o RIF</label>
            <input type="text" id="flt-cli-nombre" placeholder="Nombre o RIF..." />
          </div>
          <div class="form-group">
            <label>Tipo de Cliente</label>
            <select id="flt-cli-tipo">
              <option value="">Todos</option>
              <option value="normal">Normal</option>
              <option value="mayorista">Mayorista</option>
              <option value="distribuidor">Distribuidor</option>
            </select>
          </div>
          <div class="form-group">
            <label>Día de Visita</label>
            <select id="flt-cli-dia">
              <option value="">Todos los días</option>
              ${["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map(d => `<option value="${d}">${d}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Estado de Deuda</label>
            <select id="flt-cli-mora">
              <option value="">Todos</option>
              <option value="vencida">Con deuda vencida</option>
              <option value="pendiente">Con saldo pendiente</option>
            </select>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>RIF / Cédula</th>
                <th>Razón Social</th>
                <th>Tipo</th>
                <th>Ruta / Visitas</th>
                <th>Límite $</th>
                <th>Saldo $</th>
                <th>Vencido $</th>
                <th>Auditoría</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tbody-clientes">
              ${this.renderRows(enriched)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents(enriched);
  },

  renderRows(list) {
    if (!list.length) {
      return `<tr><td colspan="9" class="text-center muted">No hay clientes que coincidan con el filtro.</td></tr>`;
    }
    return list.map(c => `
      <tr>
        <td><strong>${escapeHtml(c.rif_cedula)}</strong></td>
        <td>
          <div><strong>${escapeHtml(c.razon_social)}</strong></div>
          <div class="muted" style="font-size:0.78rem;">${escapeHtml(c.telefonos || "")} • ${c.dias_credito} días créd.</div>
        </td>
        <td><span class="badge badge-info">${escapeHtml(c.tipo_cliente.toUpperCase())}</span></td>
        <td>
          <div>${escapeHtml(c.zona_ruta || "-")}</div>
          <div class="muted" style="font-size:0.76rem;">${(c.dias_visita || []).join(", ") || "Sin días"}</div>
        </td>
        <td>${fmtUSD(c.limite_credito_usd)}</td>
        <td><strong>${fmtUSD(c.saldoPendiente)}</strong></td>
        <td>
          <span class="badge ${c.saldoVencido > 0 ? "badge-danger" : "badge-success"}">
            ${fmtUSD(c.saldoVencido)}
          </span>
        </td>
        <td style="font-size:0.76rem;">
          <div>${escapeHtml(c.creado_por || "-")}</div>
          <div class="muted">${fmtFechaHora(c.creado_en)}</div>
        </td>
        <td class="actions-cell">
          <button type="button" class="btn btn-accent btn-sm" onclick="ClientesModule.openClientHistory(${c.id})">Historial</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="ClientesModule.editCliente(${c.id})">Editar</button>
        </td>
      </tr>
    `).join("");
  },

  bindEvents(enriched) {
    const applyFilter = () => {
      const q = document.getElementById("flt-cli-nombre").value.trim().toLowerCase();
      const tipo = document.getElementById("flt-cli-tipo").value;
      const dia = document.getElementById("flt-cli-dia").value;
      const mora = document.getElementById("flt-cli-mora").value;

      const filtered = enriched.filter(c => {
        const matchQ = !q || c.razon_social.toLowerCase().includes(q) || c.rif_cedula.toLowerCase().includes(q);
        const matchTipo = !tipo || c.tipo_cliente === tipo;
        const matchDia = !dia || (Array.isArray(c.dias_visita) && c.dias_visita.includes(dia));
        const matchMora =
          !mora ||
          (mora === "vencida" && c.saldoVencido > 0) ||
          (mora === "pendiente" && c.saldoPendiente > 0);
        return matchQ && matchTipo && matchDia && matchMora;
      });

      document.getElementById("tbody-clientes").innerHTML = this.renderRows(filtered);
    };

    ["flt-cli-nombre", "flt-cli-tipo", "flt-cli-dia", "flt-cli-mora"].forEach(id => {
      document.getElementById(id).addEventListener("input", applyFilter);
      document.getElementById(id).addEventListener("change", applyFilter);
    });

    document.getElementById("form-cliente").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("cli-id").value;
      if (!id && !hasPerm("clientes", "crear")) return showToast("Sin permiso para crear clientes", "error");
      if (id && !hasPerm("clientes", "editar")) return showToast("Sin permiso para editar clientes", "error");

      const diasVisita = Array.from(document.querySelectorAll(".dia-visita-chk:checked")).map(el => el.value);
      const payload = {
        rif_cedula: document.getElementById("cli-rif").value.trim(),
        razon_social: document.getElementById("cli-nombre").value.trim(),
        tipo_cliente: document.getElementById("cli-tipo").value,
        telefonos: document.getElementById("cli-tel").value.trim(),
        correo: document.getElementById("cli-correo").value.trim(),
        zona_ruta: document.getElementById("cli-zona").value.trim(),
        limite_credito_usd: parseFloat(document.getElementById("cli-limite").value) || 0,
        dias_credito: parseInt(document.getElementById("cli-dias-cred").value, 10) || 0,
        dias_visita: diasVisita,
        direccion: document.getElementById("cli-dir").value.trim()
      };

      let res;
      if (id) {
        res = await supabaseClient.from("clientes").update({
          ...payload,
          modificado_por: AppState.user.nombre,
          modificado_en: new Date().toISOString()
        }).eq("id", parseInt(id, 10));
      } else {
        res = await supabaseClient.from("clientes").insert([{
          ...payload,
          creado_por: AppState.user.nombre
        }]);
      }

      if (res.error) return showToast(res.error.message, "error");
      showToast("Cliente guardado en SQL", "success");
      await App.reloadAll();
    });

    document.getElementById("btn-reset-cli").addEventListener("click", () => {
      document.getElementById("cli-id").value = "";
      document.getElementById("form-cliente").reset();
    });
  },

  editCliente(id) {
    const c = AppState.clientes.find(x => x.id === id);
    if (!c) return;
    document.getElementById("cli-id").value = c.id;
    document.getElementById("cli-rif").value = c.rif_cedula;
    document.getElementById("cli-nombre").value = c.razon_social;
    document.getElementById("cli-tipo").value = c.tipo_cliente;
    document.getElementById("cli-tel").value = c.telefonos || "";
    document.getElementById("cli-correo").value = c.correo || "";
    document.getElementById("cli-zona").value = c.zona_ruta || "";
    document.getElementById("cli-limite").value = c.limite_credito_usd || 0;
    document.getElementById("cli-dias-cred").value = c.dias_credito || 0;
    document.getElementById("cli-dir").value = c.direccion || "";

    const dias = Array.isArray(c.dias_visita) ? c.dias_visita : [];
    document.querySelectorAll(".dia-visita-chk").forEach(chk => {
      chk.checked = dias.includes(chk.value);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};
