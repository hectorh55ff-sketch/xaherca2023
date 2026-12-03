const ConsolidacionModule = {
  selectedFacturaIds: new Set(),
  filterTexto: "",
  filterEstado: "",
  lastConsolidacionDraft: null,

  getClienteById(cliId) {
    return (AppState.clientes || []).find(c => Number(c.id) === Number(cliId)) || null;
  },

  getProductoById(prodId) {
    return (AppState.productos || []).find(p => Number(p.id) === Number(prodId)) || null;
  },

  getDetallesFactura(facturaId) {
    const detList =
      AppState.facturasDetalle ||
      AppState.facturaDetalle ||
      AppState.detalleFacturas ||
      AppState.facturas_detalle ||
      [];
    return detList.filter(d => Number(d.factura_id) === Number(facturaId));
  },

  readLocalBackup() {
    try {
      const parsed = JSON.parse(localStorage.getItem("cons_local_backup") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  },

  saveLocalBackup(consItem) {
    try {
      const prev = this.readLocalBackup();
      const filtered = prev.filter(
        x => String(x.id) !== String(consItem.id) &&
             String(x.numero_consolidacion || "") !== String(consItem.numero_consolidacion || "")
      );
      filtered.unshift(consItem);
      localStorage.setItem("cons_local_backup", JSON.stringify(filtered.slice(0, 100)));
    } catch (_) {}
  },

  getConsolidacionesList() {
    const baseList = Array.isArray(AppState.consolidaciones)
      ? AppState.consolidaciones
      : Array.isArray(AppState.cargasConsolidadas)
      ? AppState.cargasConsolidadas
      : [];

    const localList = this.readLocalBackup();
    const merged = [...baseList];

    const existingIds = new Set(baseList.map(c => String(c.id)));
    const existingNums = new Set(
      baseList.map(c => String(c.numero_consolidacion || c.codigo || c.numero || "").trim()).filter(Boolean)
    );

    localList.forEach(item => {
      const idMatch = existingIds.has(String(item.id));
      const numVal = String(item.numero_consolidacion || item.codigo || item.numero || "").trim();
      const numMatch = numVal && existingNums.has(numVal);
      if (!idMatch && !numMatch) {
        merged.unshift(item);
      }
    });

    return merged;
  },

  getFacturasDisponibles() {
    const facturas = AppState.facturas || [];
    const consolidaciones = this.getConsolidacionesList();

    const idsYaConsolidados = new Set();
    consolidaciones.forEach(cons => {
      const est = String(cons.estado || "").toUpperCase();
      if (est === "ANULADA" || est === "CANCELADA") return;
      if (Array.isArray(cons.facturas_ids)) {
        cons.facturas_ids.forEach(id => idsYaConsolidados.add(Number(id)));
      }
      if (Array.isArray(cons.facturas)) {
        cons.facturas.forEach(f => {
          if (f && f.id != null) idsYaConsolidados.add(Number(f.id));
        });
      }
    });

    return facturas.filter(f => {
      const est = String(f.estado || "EMITIDA").toUpperCase();
      if (est === "ANULADA" || est === "CONSOLIDADA" || est === "DESPACHADA") return false;
      if (f.consolidacion_id || f.carga_id) return false;
      if (idsYaConsolidados.has(Number(f.id))) return false;
      return true;
    });
  },

  formatHoraConsolidacion(cons = {}) {
    const raw =
      cons.hora_consolidacion ||
      cons.creado_en ||
      cons.created_at ||
      cons.fecha_consolidacion ||
      cons.fecha ||
      new Date().toISOString();

    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) {
      return new Date().toLocaleString("es-VE", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    }

    return dt.toLocaleString("es-VE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  },

  buildConsolidacionSummary(cons = {}) {
    const facturasAll = AppState.facturas || [];
    const consId = cons.id;
    const consNum =
      cons.numero_consolidacion ||
      cons.codigo ||
      cons.numero ||
      `CONS-${consId || Date.now().toString().slice(-6)}`;

    let facturasCons = [];
    if (Array.isArray(cons.facturas_ids) && cons.facturas_ids.length) {
      const idSet = new Set(cons.facturas_ids.map(Number));
      facturasCons = facturasAll.filter(f => idSet.has(Number(f.id)));
    }
    if (!facturasCons.length && Array.isArray(cons.facturas) && cons.facturas.length) {
      facturasCons = cons.facturas;
    }
    if (!facturasCons.length && consId != null) {
      facturasCons = facturasAll.filter(
        f => Number(f.consolidacion_id) === Number(consId) || Number(f.carga_id) === Number(consId)
      );
    }
    if (!facturasCons.length && Array.isArray(cons._facturasSnapshot)) {
      facturasCons = cons._facturasSnapshot;
    }

    const clienteIds = new Set();
    const clienteNombres = new Set();
    const skuMap = new Map();
    let totalUsd = 0;

    facturasCons.forEach(fac => {
      const cli = this.getClienteById(fac.cliente_id) || {};
      const cliNombre = cli.razon_social || cli.nombre || fac.cliente_nombre || "Cliente";

      if (fac.cliente_id != null) clienteIds.add(String(fac.cliente_id));
      else clienteNombres.add(cliNombre);

      totalUsd += Number(fac.total_usd ?? fac.total ?? 0);

      const items =
        (Array.isArray(fac.detalles) && fac.detalles.length ? fac.detalles : null) ||
        this.getDetallesFactura(fac.id);

      items.forEach(item => {
        const prod = this.getProductoById(item.producto_id) || {};
        const upe = Math.max(
          1,
          Number(item.unidades_por_empaque || prod.unidades_por_empaque || 1)
        );
        const undTotales =
          item.unidades_totales !== undefined && item.unidades_totales !== null
            ? Number(item.unidades_totales)
            : Number(item.cantidad || 0) * (String(item.modo_venta || "").toUpperCase() === "UNIDAD" ? 1 : upe);

        const llevaCas = Boolean(prod.lleva_casillero ?? item.lleva_casillero);
        const casItem = llevaCas ? Math.ceil(Math.max(0, undTotales) / upe) : 0;

        const key = String(item.producto_id ?? item.sku ?? prod.sku ?? prod.nombre ?? Math.random());
        const prev = skuMap.get(key) || {
          sku: prod.sku || item.sku || "SKU",
          nombre: prod.nombre || item.nombre || "Producto",
          presentacion: prod.presentacion || item.presentacion || "empaque",
          upe,
          unidadesTotal: 0,
          casillerosTotal: 0,
          llevaCasillero: llevaCas
        };

        prev.unidadesTotal += Math.max(0, undTotales);
        prev.casillerosTotal += casItem;
        skuMap.set(key, prev);
      });
    });

    if (!skuMap.size && Array.isArray(cons.items_consolidados)) {
      cons.items_consolidados.forEach((it, idx) => {
        const prod = this.getProductoById(it.producto_id) || {};
        const upe = Math.max(1, Number(it.unidades_por_empaque || prod.unidades_por_empaque || 1));
        const undTot = Number(it.unidades_totales ?? it.cantidad_unidades ?? 0);
        const llevaCas = Boolean(prod.lleva_casillero ?? it.lleva_casillero);
        skuMap.set(String(it.producto_id || idx), {
          sku: it.sku || prod.sku || "SKU",
          nombre: it.nombre || prod.nombre || "Producto",
          presentacion: it.presentacion || prod.presentacion || "empaque",
          upe,
          unidadesTotal: undTot,
          casillerosTotal: Number(it.casilleros ?? (llevaCas ? Math.ceil(undTot / upe) : 0)),
          llevaCasillero: llevaCas
        });
      });
    }

    const skusList = Array.from(skuMap.values());
    const totalClientes = Math.max(
      Number(cons.total_clientes || 0),
      clienteIds.size + clienteNombres.size
    );
    const totalSkus = skusList.length;
    const totalUnidades = skusList.reduce((acc, s) => acc + Number(s.unidadesTotal || 0), 0);
    const totalCasilleros = skusList.reduce((acc, s) => acc + Number(s.casillerosTotal || 0), 0);

    return {
      numero: consNum,
      vehiculo: cons.vehiculo || cons.camion || cons.vehiculo_camion || "No especificado",
      chofer: cons.chofer || cons.conductor || "No especificado",
      ruta: cons.zona || cons.ruta || cons.zona_ruta || "General",
      estado: String(cons.estado || "CONSOLIDADA").toUpperCase(),
      fechaHora: this.formatHoraConsolidacion(cons),
      tasa: Number(cons.tasa_cambio ?? AppState.tasaActual ?? 1),
      facturasCons,
      totalFacturas: facturasCons.length,
      totalClientes,
      totalSkus,
      totalUnidades,
      totalCasilleros,
      totalUsd,
      skusList
    };
  },

  renderRecomendacionesHtml() {
    const productos = AppState.productos || [];
    const alertas = [];

    productos.forEach(p => {
      if (p.activo === false) return;
      if (!p.lleva_casillero) return;
      const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
      const stockUnd = Number(p.stock_unidades || 0);
      const casDisp = Math.floor(stockUnd / upe);
      if (casDisp <= 10) {
        alertas.push(`${escapeHtml(p.nombre)} tienen baja disponibilidad.`);
      }
    });

    if (!alertas.length) return "";

    return `
      <div class="card" style="background:#f0f9ff; border:1px solid #bae6fd; margin-bottom:16px;">
        <div style="font-size:0.86rem; font-weight:700; color:#0c4a6e; margin-bottom:6px;">Recomendaciones de Despacho:</div>
        <ul style="margin:0; padding-left:18px; color:#0369a1; font-size:0.82rem;">
          ${alertas.map(a => `<li style="margin-bottom:3px;">Revisa disponibilidad de envases antes de despachar: ${a}</li>`).join("")}
        </ul>
      </div>
    `;
  },

  renderFacturasSeleccionTableHtml() {
    const disponibles = this.getFacturasDisponibles();

    if (!disponibles.length) {
      return `
        <div id="cons-facturas-wrap" style="border:1px solid #e2e8f0; border-radius:8px; padding:16px; text-align:center; color:#64748b; font-size:0.84rem; margin-bottom:14px;">
          No hay facturas pendientes por consolidar en este momento.
        </div>
      `;
    }

    return `
      <div id="cons-facturas-wrap" class="table-responsive" style="margin-bottom:14px;">
        <table style="margin:0;">
          <thead>
            <tr>
              <th style="width:46px; text-align:center;">SEL.</th>
              <th>FACTURA</th>
              <th>CLIENTE</th>
              <th>ZONA</th>
              <th style="text-align:right;">TOTAL $</th>
            </tr>
          </thead>
          <tbody>
            ${disponibles.map(fac => {
              const cli = this.getClienteById(fac.cliente_id) || {};
              const cliNombre = cli.razon_social || cli.nombre || fac.cliente_nombre || "Cliente";
              const zona = fac.zona || cli.zona || "-";
              const totalUsd = Number(fac.total_usd ?? fac.total ?? 0);
              const checked = this.selectedFacturaIds.has(Number(fac.id)) ? "checked" : "";

              return `
                <tr>
                  <td style="text-align:center;">
                    <input
                      type="checkbox"
                      ${checked}
                      onchange="ConsolidacionModule.toggleFacturaSelection(${fac.id}, this.checked)"
                      style="width:15px; height:15px; cursor:pointer;"
                    />
                  </td>
                  <td><strong>${escapeHtml(fac.numero_factura || fac.numero_documento || fac.numero || fac.id)}</strong></td>
                  <td>${escapeHtml(cliNombre)}</td>
                  <td>${escapeHtml(zona)}</td>
                  <td style="text-align:right; font-weight:700;">${fmtUSD(totalUsd)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  },

  renderCargasConsolidadasListHtml() {
    const listAll = this.getConsolidacionesList();
    const q = (this.filterTexto || "").trim().toLowerCase();
    const estFilter = (this.filterEstado || "").trim().toUpperCase();

    const filtradas = listAll.filter(cons => {
      const est = String(cons.estado || "CONSOLIDADA").toUpperCase();
      if (estFilter && est !== estFilter) return false;
      if (q) {
        const veh = String(cons.vehiculo || cons.camion || cons.vehiculo_camion || "").toLowerCase();
        const cho = String(cons.chofer || cons.conductor || "").toLowerCase();
        const num = String(cons.numero_consolidacion || cons.codigo || cons.id || "").toLowerCase();
        const rut = String(cons.zona || cons.ruta || "").toLowerCase();
        if (!veh.includes(q) && !cho.includes(q) && !num.includes(q) && !rut.includes(q)) return false;
      }
      return true;
    });

    if (!filtradas.length) {
      return `
        <div id="cons-lista-cards" style="text-align:center; padding:20px; color:#64748b; background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1; font-size:0.84rem;">
          No hay cargas consolidadas que coincidan con el filtro.
        </div>
      `;
    }

    return `
      <div id="cons-lista-cards" style="display:flex; flex-direction:column; gap:14px;">
        ${filtradas.map(cons => {
          const summary = this.buildConsolidacionSummary(cons);
          const estado = summary.estado;
          const badgeStyle =
            estado === "DESPACHADA"
              ? "background:#dcfce7; color:#15803d; border:1px solid #86efac;"
              : estado === "ANULADA"
              ? "background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5;"
              : "background:#fef3c7; color:#92400e; border:1px solid #fcd34d;";

          const facturasLabels = summary.facturasCons.length
            ? summary.facturasCons.map(f => {
                const c = this.getClienteById(f.cliente_id) || {};
                const nomC = c.razon_social || c.nombre || f.cliente_nombre || "Cliente";
                return `${escapeHtml(f.numero_factura || f.numero_documento || f.id)} (${escapeHtml(nomC)})`;
              }).join(", ")
            : `${summary.totalFacturas} factura(s)`;

          const skuRows = summary.skusList.length
            ? summary.skusList.map(s => {
                const empaques = (s.unidadesTotal / s.upe).toFixed(2);
                return `
                  <tr>
                    <td><strong>${escapeHtml(s.sku)}</strong> — ${escapeHtml(s.nombre)}</td>
                    <td style="font-weight:700;">${s.unidadesTotal} und <span class="muted" style="font-weight:400;">(${empaques} ${escapeHtml(s.presentacion)})</span></td>
                    <td>${s.llevaCasillero ? `${s.casillerosTotal} casilleros` : "-"}</td>
                  </tr>
                `;
              }).join("")
            : `<tr><td colspan="3" class="muted" style="text-align:center;">Sin SKUs registrados</td></tr>`;

          return `
            <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px 16px; box-shadow:0 1px 2px rgba(15,23,42,0.04);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; margin-bottom:8px;">
                <div>
                  <div style="font-size:0.95rem; font-weight:800; color:#0f172a;">
                    ${escapeHtml(summary.numero)} — ${escapeHtml(summary.vehiculo)} <span style="font-weight:500; color:#64748b;">|</span> Chofer: <strong>${escapeHtml(summary.chofer)}</strong>
                  </div>
                  <div style="font-size:0.76rem; color:#64748b; margin-top:2px;">
                    Ruta/Zona: <strong>${escapeHtml(summary.ruta)}</strong> · Consolidada: <strong>${escapeHtml(summary.fechaHora)}</strong> · SKUs: <strong>${summary.totalSkus}</strong>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; padding:3px 9px; border-radius:6px; font-size:0.74rem; font-weight:700;">
                    Clientes a despachar: ${summary.totalClientes}
                  </span>
                  <span style="${badgeStyle} padding:3px 9px; border-radius:6px; font-size:0.74rem; font-weight:700;">
                    ${escapeHtml(estado)}
                  </span>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onclick="ConsolidacionModule.imprimirConsolidacion('${escapeHtml(String(cons.id))}')"
                    style="font-weight:600;"
                  >🖨️ Imprimir Reporte</button>
                  ${estado !== "DESPACHADA" && estado !== "ANULADA"
                    ? `<button type="button" class="btn btn-primary btn-sm" onclick="ConsolidacionModule.marcarDespachada('${escapeHtml(String(cons.id))}')">Marcar Despachada</button>`
                    : ""}
                </div>
              </div>

              <div style="font-size:0.78rem; color:#334155; margin-bottom:10px;">
                <strong>Facturas incluidas:</strong> ${facturasLabels}
              </div>

              <div class="table-responsive">
                <table style="margin:0;">
                  <thead>
                    <tr>
                      <th>SKU A DESPACHAR</th>
                      <th>CANTIDAD TOTAL</th>
                      <th>CASILLEROS</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${skuRows}
                  </tbody>
                </table>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  },

  render(container) {
    container.innerHTML = `
      ${this.renderRecomendacionesHtml()}

      <div class="card" style="margin-bottom:18px;">
        <div class="card-header">
          <h3 style="margin:0;">Consolidar Facturas en Camión</h3>
        </div>

        <form id="form-consolidacion">
          <div class="grid-3" style="margin-bottom:14px;">
            <div class="form-group" style="margin-bottom:0;">
              <label>Vehículo / Camión (Placa y Modelo)</label>
              <input type="text" id="cons-vehiculo" placeholder="Ej: Ford Cargo 815 - ABC123" required />
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label>Chofer</label>
              <input type="text" id="cons-chofer" placeholder="Nombre del chofer" required />
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label>Zona / Ruta</label>
              <input type="text" id="cons-zona" placeholder="Ej: Zona Sur / Oeste" />
            </div>
          </div>

          <div style="font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:8px;">
            Seleccionar Facturas a Consolidar
          </div>

          ${this.renderFacturasSeleccionTableHtml()}

          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button type="submit" id="btn-generar-consolidacion" class="btn btn-primary" style="font-weight:700;">
              Generar Consolidación de Carga
            </button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 style="margin:0;">Cargas Consolidadas (Total Clientes y Total SKUs)</h3>
        </div>

        <div class="grid-2" style="margin-bottom:14px;">
          <div class="form-group" style="margin-bottom:0;">
            <label>Filtrar por Chofer o Vehículo</label>
            <input
              type="text"
              id="flt-cons-texto"
              value="${escapeHtml(this.filterTexto)}"
              placeholder="Chofer o camión..."
            />
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Estado</label>
            <select id="flt-cons-estado">
              <option value="" ${this.filterEstado === "" ? "selected" : ""}>Todos</option>
              <option value="CONSOLIDADA" ${this.filterEstado === "CONSOLIDADA" ? "selected" : ""}>Consolidada</option>
              <option value="DESPACHADA" ${this.filterEstado === "DESPACHADA" ? "selected" : ""}>Despachada</option>
              <option value="ANULADA" ${this.filterEstado === "ANULADA" ? "selected" : ""}>Anulada</option>
            </select>
          </div>
        </div>

        ${this.renderCargasConsolidadasListHtml()}
      </div>
    `;

    this.bindEvents();
  },

  toggleFacturaSelection(facturaId, checked) {
    const idNum = Number(facturaId);
    if (checked) this.selectedFacturaIds.add(idNum);
    else this.selectedFacturaIds.delete(idNum);
  },

  refreshListaConsolidadas() {
    const wrap = document.getElementById("cons-lista-cards");
    if (wrap) wrap.outerHTML = this.renderCargasConsolidadasListHtml();
  },

  bindEvents() {
    document.getElementById("form-consolidacion")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await this.generarConsolidacion();
    });

    const txtInp = document.getElementById("flt-cons-texto");
    const estSel = document.getElementById("flt-cons-estado");

    txtInp?.addEventListener("input", () => {
      this.filterTexto = txtInp.value || "";
      this.refreshListaConsolidadas();
    });

    estSel?.addEventListener("change", () => {
      this.filterEstado = estSel.value || "";
      this.refreshListaConsolidadas();
    });
  },

  extractMissingColumn(errMessage = "") {
    const match = String(errMessage).match(/Could not find the '([^']+)' column/i);
    return match ? match[1] : null;
  },

  async writeConsolidacionRow(rowObj) {
    const candidateTables = ["consolidaciones", "cargas_consolidadas", "consolidacion_carga"];
    let lastError = null;

    for (const tableName of candidateTables) {
      let payload = { ...rowObj };

      for (let attempt = 0; attempt < 15; attempt++) {
        const { data, error } = await supabaseClient
          .from(tableName)
          .insert([payload])
          .select()
          .single();

        if (!error && data) {
          return { data, tableName, error: null, localFallback: false };
        }

        lastError = error;
        const msg = String(error?.message || "");
        const missingTable =
          error?.code === "PGRST205" ||
          /could not find the table/i.test(msg);

        const permissionDenied =
          error?.code === "42501" ||
          /permission denied/i.test(msg);

        if (missingTable || permissionDenied) {
          break;
        }

        const missingCol = this.extractMissingColumn(msg);
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          delete payload[missingCol];
          continue;
        }

        break;
      }
    }

    return {
      data: null,
      tableName: null,
      error: lastError,
      localFallback: true
    };
  },

  async generarConsolidacion() {
    if (typeof hasPerm === "function" && !hasPerm("consolidacion", "crear") && !hasPerm("despacho", "crear")) {
      return showToast("Sin permiso para generar consolidación de carga", "error");
    }

    const vehiculo = (document.getElementById("cons-vehiculo")?.value || "").trim();
    const chofer = (document.getElementById("cons-chofer")?.value || "").trim();
    const zona = (document.getElementById("cons-zona")?.value || "").trim() || "General";
    const facturaIds = Array.from(this.selectedFacturaIds);

    if (!vehiculo) {
      return showToast("Indica el vehículo o camión", "error");
    }
    if (!chofer) {
      return showToast("Indica el nombre del chofer", "error");
    }
    if (!facturaIds.length) {
      return showToast("Selecciona al menos una factura para consolidar", "error");
    }

    const facturasSeleccionadas = (AppState.facturas || []).filter(f => facturaIds.includes(Number(f.id)));
    const clientesUnicos = new Set(facturasSeleccionadas.map(f => String(f.cliente_id ?? f.cliente_nombre ?? "")));
    const totalUsd = facturasSeleccionadas.reduce((acc, f) => acc + Number(f.total_usd ?? f.total ?? 0), 0);
    const ahoraIso = new Date().toISOString();
    const numCons = `CONS-${Date.now().toString().slice(-6)}`;

    const rowPayload = {
      numero_consolidacion: numCons,
      vehiculo,
      camion: vehiculo,
      chofer,
      zona,
      ruta: zona,
      estado: "CONSOLIDADA",
      fecha_consolidacion: ahoraIso.slice(0, 10),
      hora_consolidacion: ahoraIso,
      creado_en: ahoraIso,
      facturas_ids: facturaIds,
      total_clientes: clientesUnicos.size,
      total_usd: totalUsd,
      tasa_cambio: Number(AppState.tasaActual || 1)
    };

    const { data: savedCons, error, localFallback } = await this.writeConsolidacionRow(rowPayload);

    const consFinal = {
      ...(savedCons || rowPayload),
      id: savedCons?.id ?? Date.now(),
      numero_consolidacion: savedCons?.numero_consolidacion || numCons,
      facturas_ids: facturaIds,
      _facturasSnapshot: facturasSeleccionadas,
      _localOnly: Boolean(localFallback)
    };

    this.saveLocalBackup(consFinal);
    this.selectedFacturaIds.clear();
    this.lastConsolidacionDraft = consFinal;

    if (!localFallback && savedCons?.id) {
      try {
        await supabaseClient
          .from("facturas")
          .update({ consolidacion_id: savedCons.id, estado_despacho: "CONSOLIDADA" })
          .in("id", facturaIds);
      } catch (_) {}
    }

    if (typeof App !== "undefined" && App.reloadAll) {
      await App.reloadAll();
    }

    const currentBase = Array.isArray(AppState.consolidaciones) ? AppState.consolidaciones : [];
    const alreadyInState = currentBase.some(
      c => String(c.id) === String(consFinal.id) ||
           String(c.numero_consolidacion || "") === String(consFinal.numero_consolidacion)
    );
    if (!alreadyInState) {
      AppState.consolidaciones = [consFinal, ...currentBase];
    }

    const targetContainer =
      document.getElementById("main-content") ||
      document.querySelector(".module-container") ||
      document.body;
    if (targetContainer) {
      this.render(targetContainer);
    }

    if (localFallback) {
      const motivo = error?.message ? ` (${error.message})` : " (revisa permisos GRANT/RLS de la tabla consolidaciones en Supabase)";
      showToast(`Consolidación ${numCons} guardada en respaldo local${motivo}`, "warning");
    } else {
      showToast(`Consolidación ${numCons} guardada correctamente`, "success");
    }

    this.imprimirConsolidacion(consFinal);
  },

  async marcarDespachada(consId) {
    const cons = this.getConsolidacionesList().find(
      c => String(c.id) === String(consId)
    );
    if (!cons) return;

    if (!cons._localOnly) {
      try {
        await supabaseClient
          .from("consolidaciones")
          .update({ estado: "DESPACHADA" })
          .eq("id", cons.id);
      } catch (_) {}
    }

    const updatedCons = { ...cons, estado: "DESPACHADA" };
    this.saveLocalBackup(updatedCons);

    AppState.consolidaciones = (AppState.consolidaciones || []).map(item =>
      String(item.id) === String(cons.id) ? { ...item, estado: "DESPACHADA" } : item
    );

    showToast("Carga marcada como DESPACHADA", "success");
    this.refreshListaConsolidadas();
    if (!cons._localOnly && typeof App !== "undefined" && App.reloadAll) {
      await App.reloadAll();
    }
  },

  imprimirConsolidacion(consIdOrDraft) {
    let consObj = null;

    if (typeof consIdOrDraft === "object" && consIdOrDraft !== null) {
      consObj = consIdOrDraft;
    } else {
      const list = this.getConsolidacionesList();
      consObj = list.find(
        c => String(c.id) === String(consIdOrDraft) || String(c.numero_consolidacion || c.codigo) === String(consIdOrDraft)
      );
      if (!consObj && this.lastConsolidacionDraft && String(this.lastConsolidacionDraft.id) === String(consIdOrDraft)) {
        consObj = this.lastConsolidacionDraft;
      }
    }

    if (!consObj) {
      return showToast("No se encontraron los datos de la consolidación para imprimir", "error");
    }

    const data = this.buildConsolidacionSummary(consObj);

    const skusRowsHtml = data.skusList.length
      ? data.skusList.map(item => {
          const empaquesExactos = item.unidadesTotal / item.upe;
          const empaquesLabel =
            item.upe > 1
              ? `${empaquesExactos.toFixed(2).replace(/\.00$/, "")} ${escapeHtml(item.presentacion)}`
              : `${item.unidadesTotal} ${escapeHtml(item.presentacion)}`;

          return `
            <tr>
              <td>
                <div class="sku-code">${escapeHtml(item.sku)}</div>
                <div class="sku-name">${escapeHtml(item.nombre)}</div>
              </td>
              <td class="num"><strong>${item.unidadesTotal} und</strong></td>
              <td class="num">${empaquesLabel}</td>
              <td class="num">${item.llevaCasillero ? `${item.casillerosTotal} casilleros` : "-"}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="4" class="empty">Sin SKUs detallados registrados.</td></tr>`;

    const facturasRowsHtml = data.facturasCons.length
      ? data.facturasCons.map(f => {
          const cli = this.getClienteById(f.cliente_id) || {};
          const nombreCli = cli.razon_social || cli.nombre || f.cliente_nombre || "Cliente";
          const zonaCli = f.zona || cli.zona || data.ruta;
          const montoUsd = Number(f.total_usd ?? f.total ?? 0);
          return `
            <tr>
              <td><strong>${escapeHtml(f.numero_factura || f.numero_documento || f.numero || f.id)}</strong></td>
              <td>${escapeHtml(nombreCli)}</td>
              <td>${escapeHtml(zonaCli)}</td>
              <td class="num">${fmtUSD(montoUsd)}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="4" class="empty">Facturas consolidadas registradas en el sistema.</td></tr>`;

    const totalBs = data.totalUsd * data.tasa;

    const reportHtml = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Reporte de Consolidación - ${escapeHtml(data.numero)}</title>
        <style>
          * { box-sizing: border-box; }
          body {
            font-family: Arial, Helvetica, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 24px;
            background: #ffffff;
            font-size: 12px;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 12px;
            margin-bottom: 16px;
            gap: 12px;
          }
          .title {
            font-size: 18px;
            font-weight: 800;
            margin: 0 0 4px 0;
          }
          .subtitle {
            color: #475569;
            font-size: 11.5px;
          }
          .badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 6px;
            background: #e2e8f0;
            font-weight: 700;
            font-size: 11px;
          }
          .meta-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 10px;
            margin-bottom: 16px;
          }
          .meta-box {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 8px 10px;
            background: #f8fafc;
          }
          .meta-label {
            font-size: 10px;
            text-transform: uppercase;
            color: #64748b;
            font-weight: 700;
            margin-bottom: 2px;
          }
          .meta-val {
            font-size: 12.5px;
            font-weight: 700;
            color: #0f172a;
          }
          .kpis {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            margin-bottom: 18px;
          }
          .kpi {
            border: 1px solid #94a3b8;
            border-radius: 6px;
            padding: 8px 10px;
            text-align: center;
          }
          .kpi-num {
            font-size: 15px;
            font-weight: 800;
            color: #0369a1;
          }
          .kpi-lbl {
            font-size: 10px;
            color: #475569;
            margin-top: 2px;
            font-weight: 600;
          }
          h3 {
            font-size: 13px;
            margin: 16px 0 8px 0;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: #1e293b;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 14px;
          }
          th, td {
            border: 1px solid #cbd5e1;
            padding: 7px 8px;
            text-align: left;
          }
          th {
            background: #f1f5f9;
            font-size: 11px;
            font-weight: 700;
            color: #334155;
          }
          td.num, th.num {
            text-align: right;
            white-space: nowrap;
          }
          .sku-code { font-weight: 700; }
          .sku-name { font-size: 11px; color: #475569; }
          .empty { text-align: center; color: #64748b; padding: 14px; }
          .footer-summary {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1.5px solid #0f172a;
            padding-top: 10px;
            margin-top: 12px;
            font-weight: 700;
          }
          .no-print {
            margin-bottom: 14px;
            text-align: right;
          }
          .btn-print {
            background: #0284c7;
            color: #fff;
            border: none;
            padding: 8px 14px;
            border-radius: 6px;
            font-weight: 700;
            cursor: pointer;
          }
          @media print {
            body { padding: 0; }
            .no-print { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="no-print">
          <button class="btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
        </div>

        <div class="header">
          <div>
            <div class="title">REPORTE DE CONSOLIDACIÓN DE CARGA — ${escapeHtml(data.numero)}</div>
            <div class="subtitle">Fecha y hora de consolidación: <strong>${escapeHtml(data.fechaHora)}</strong></div>
          </div>
          <span class="badge">${escapeHtml(data.estado)}</span>
        </div>

        <div class="meta-grid">
          <div class="meta-box">
            <div class="meta-label">Vehículo / Camión</div>
            <div class="meta-val">${escapeHtml(data.vehiculo)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">Chofer</div>
            <div class="meta-val">${escapeHtml(data.chofer)}</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">Ruta / Zona</div>
            <div class="meta-val">${escapeHtml(data.ruta)}</div>
          </div>
        </div>

        <div class="kpis">
          <div class="kpi">
            <div class="kpi-num">${data.totalClientes}</div>
            <div class="kpi-lbl">Total Clientes</div>
          </div>
          <div class="kpi">
            <div class="kpi-num">${data.totalSkus}</div>
            <div class="kpi-lbl">Total SKUs</div>
          </div>
          <div class="kpi">
            <div class="kpi-num">${data.totalUnidades} und</div>
            <div class="kpi-lbl">Unidades a Cargar</div>
          </div>
          <div class="kpi">
            <div class="kpi-num">${data.totalCasilleros}</div>
            <div class="kpi-lbl">Total Casilleros</div>
          </div>
        </div>

        <h3>SKUs Consolidados a Despachar</h3>
        <table>
          <thead>
            <tr>
              <th>SKU / Producto</th>
              <th class="num">Cantidad (Unidades)</th>
              <th class="num">Equivalencia Empaque</th>
              <th class="num">Casilleros</th>
            </tr>
          </thead>
          <tbody>
            ${skusRowsHtml}
          </tbody>
        </table>

        <h3>Facturas Incluidas (${data.totalFacturas})</h3>
        <table>
          <thead>
            <tr>
              <th>Factura</th>
              <th>Cliente</th>
              <th>Zona</th>
              <th class="num">Total $</th>
            </tr>
          </thead>
          <tbody>
            ${facturasRowsHtml}
          </tbody>
        </table>

        <div class="footer-summary">
          <div>Hora emisión reporte: ${escapeHtml(new Date().toLocaleTimeString("es-VE"))}</div>
          <div>Monto Consolidado: ${escapeHtml(fmtUSD(data.totalUsd))} · ${escapeHtml(fmtBs(totalBs))}</div>
        </div>

        <script>
          window.addEventListener("load", () => {
            setTimeout(() => window.print(), 200);
          });
        </script>
      </body>
      </html>
    `;

    const win = window.open("", "_blank", "width=920,height=700");
    if (!win) {
      return showToast("Permite las ventanas emergentes para abrir el reporte imprimible", "error");
    }
    win.document.open();
    win.document.write(reportHtml);
    win.document.close();
  }
};
