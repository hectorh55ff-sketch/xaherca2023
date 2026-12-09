const ReportesModule = {
  activeTab: "cxc_analisis",
  filters: {
    search: "",
    clienteId: "",
    proveedorId: "",
    tipoCasilleroId: "",
    estado: "TODOS", // TODOS | PENDIENTE | VENCIDA | PAGADA | CON_SALDO | CON_CASILLEROS
    condicion: "TODOS", // TODOS | CONTADO | CREDITO
    ruta: "",
    fechaDesde: "",
    fechaHasta: "",
    saldoMinUsd: ""
  },

  parseDate(val) {
    if (!val) return null;
    const d = new Date(String(val).length <= 10 ? `${val}T00:00:00` : val);
    return Number.isNaN(d.getTime()) ? null : d;
  },

  diasVencidos(fechaVencimiento) {
    const vence = this.parseDate(fechaVencimiento);
    if (!vence) return 0;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    vence.setHours(0, 0, 0, 0);
    const diffMs = hoy.getTime() - vence.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  },

  clasificarAging(dias) {
    if (dias <= 0) return "Al día / Por vencer";
    if (dias <= 15) return "1 - 15 días";
    if (dias <= 30) return "16 - 30 días";
    if (dias <= 60) return "31 - 60 días";
    return "+60 días";
  },

  getTasaRef() {
    return Number(AppState.tasaActual || 1);
  },

  // Calcula saldo neto de casilleros por cliente y tipo
  getResumenCasilleros() {
    const movs = AppState.movimientosCasilleros || [];
    const clientes = AppState.clientes || [];
    const tipos = AppState.tiposCasillero || [];
    const cliMap = Object.fromEntries(clientes.map(c => [Number(c.id), c]));
    const tipoMap = Object.fromEntries(tipos.map(t => [Number(t.id), t]));

    // Agrupa por cliente_id + tipo_casillero_id
    const acc = new Map();

    for (const m of movs) {
      if (m.entidad && String(m.entidad).toUpperCase() !== "CLIENTE") continue;
      const cid = Number(m.cliente_id || 0);
      const tid = Number(m.tipo_casillero_id || 0);
      if (!cid) continue;

      const key = `${cid}__${tid}`;
      if (!acc.has(key)) {
        const cli = cliMap[cid] || {};
        const tp = tipoMap[tid] || {};
        acc.set(key, {
          key,
          cliente_id: cid,
          cliente_nombre: cli.razon_social || `Cliente #${cid}`,
          rif_cedula: cli.rif_cedula || "-",
          zona_ruta: cli.zona_ruta || "-",
          telefonos: cli.telefonos || "-",
          tipo_casillero_id: tid,
          tipo_nombre: tp.nombre || "Casillero General",
          prestados: 0,
          devueltos: 0,
          saldo_pendiente: 0,
          monto_bs: 0,
          ultimo_movimiento: null,
          ultima_referencia: "-"
        });
      }

      const row = acc.get(key);
      const cant = Math.abs(Number(m.cantidad || 0));
      const tipoMov = String(m.tipo_movimiento || "").toUpperCase();

      if (tipoMov.includes("DEVOL") || tipoMov.includes("RETORNO") || tipoMov.includes("ENTRADA")) {
        row.devueltos += cant;
      } else if (tipoMov.includes("AJUSTE")) {
        // Si viene firmado en cantidad, respeta signo; si no, suma
        const signedCant = Number(m.cantidad || 0);
        if (signedCant >= 0) row.prestados += signedCant;
        else row.devueltos += Math.abs(signedCant);
      } else {
        row.prestados += cant;
      }

      row.saldo_pendiente = Math.max(0, row.prestados - row.devueltos);
      row.monto_bs += Number(m.monto_bs || 0);

      const fMov = this.parseDate(m.fecha_movimiento || m.created_at);
      if (fMov && (!row.ultimo_movimiento || fMov > row.ultimo_movimiento)) {
        row.ultimo_movimiento = fMov;
        row.ultima_referencia = m.referencia || "-";
      }
    }

    // También incluye clientes que tengan casilleros pendientes registrados directamente en el objeto cliente si aplica
    for (const c of clientes) {
      const cid = Number(c.id);
      const saldoDirecto = Number(c.casilleros_pendientes || c.saldo_casilleros || 0);
      const tieneMov = Array.from(acc.values()).some(r => r.cliente_id === cid);
      if (!tieneMov && saldoDirecto > 0) {
        acc.set(`${cid}__0`, {
          key: `${cid}__0`,
          cliente_id: cid,
          cliente_nombre: c.razon_social || `Cliente #${cid}`,
          rif_cedula: c.rif_cedula || "-",
          zona_ruta: c.zona_ruta || "-",
          telefonos: c.telefonos || "-",
          tipo_casillero_id: 0,
          tipo_nombre: "Casillero General",
          prestados: saldoDirecto,
          devueltos: 0,
          saldo_pendiente: saldoDirecto,
          monto_bs: 0,
          ultimo_movimiento: null,
          ultima_referencia: "Saldo inicial"
        });
      }
    }

    return Array.from(acc.values());
  },

  // Filtra CxC (facturas activas)
  getFilteredCxC() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));
    const facturas = (AppState.facturas || []).filter(fac => String(fac.estado || "").toUpperCase() !== "ANULADA");

    return facturas
      .map(fac => {
        const cli = cliMap[Number(fac.cliente_id)] || {};
        const totalUsd = Number(fac.total_usd || 0);
        const saldoUsd = Number(fac.saldo_pendiente_usd ?? totalUsd);
        const abonadoUsd = Math.max(0, totalUsd - saldoUsd);
        const tasa = Number(fac.tasa_cambio || this.getTasaRef());
        const saldoBs = saldoUsd * tasa;
        const diasVenc = saldoUsd > 0.009 ? this.diasVencidos(fac.fecha_vencimiento) : 0;
        const aging = saldoUsd > 0.009 ? this.clasificarAging(diasVenc) : "Pagada";
        const estadoCalc = saldoUsd <= 0.009
          ? "PAGADA"
          : (diasVenc > 0 ? "VENCIDA" : "PENDIENTE");

        return {
          ...fac,
          cliente_nombre: cli.razon_social || "Cliente",
          rif_cedula: cli.rif_cedula || "",
          zona_ruta: cli.zona_ruta || "",
          telefonos: cli.telefonos || "",
          total_usd_num: totalUsd,
          abonado_usd_num: abonadoUsd,
          saldo_usd_num: saldoUsd,
          saldo_bs_num: saldoBs,
          dias_vencidos: diasVenc,
          aging,
          estado_calc: estadoCalc
        };
      })
      .filter(row => {
        if (f.clienteId && Number(row.cliente_id) !== Number(f.clienteId)) return false;
        if (f.condicion !== "TODOS" && String(row.condicion_pago || "").toUpperCase() !== f.condicion) return false;
        if (f.ruta && String(row.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) return false;

        if (f.estado === "PENDIENTE" && row.estado_calc !== "PENDIENTE") return false;
        if (f.estado === "VENCIDA" && row.estado_calc !== "VENCIDA") return false;
        if (f.estado === "PAGADA" && row.estado_calc !== "PAGADA") return false;
        if (f.estado === "CON_SALDO" && row.saldo_usd_num <= 0.009) return false;

        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.saldo_usd_num < saldoMin) return false;

        const fEmision = this.parseDate(row.fecha_emision);
        if (desde && (!fEmision || fEmision < desde)) return false;
        if (hasta && (!fEmision || fEmision > hasta)) return false;

        if (search) {
          const haystack = [
            row.numero_factura,
            row.cliente_nombre,
            row.rif_cedula,
            row.zona_ruta,
            row.observaciones,
            row.creado_por
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => b.saldo_usd_num - a.saldo_usd_num);
  },

  // Filtra CxC de Casilleros
  getFilteredCasilleros() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);

    return this.getResumenCasilleros()
      .filter(row => {
        if (f.clienteId && Number(row.cliente_id) !== Number(f.clienteId)) return false;
        if (f.tipoCasilleroId && Number(row.tipo_casillero_id) !== Number(f.tipoCasilleroId)) return false;
        if (f.ruta && String(row.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) return false;
        if (f.estado === "CON_CASILLEROS" && row.saldo_pendiente <= 0) return false;

        if (desde && (!row.ultimo_movimiento || row.ultimo_movimiento < desde)) return false;
        if (hasta && (!row.ultimo_movimiento || row.ultimo_movimiento > hasta)) return false;

        if (search) {
          const haystack = [
            row.cliente_nombre,
            row.rif_cedula,
            row.tipo_nombre,
            row.zona_ruta,
            row.ultima_referencia
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => b.saldo_pendiente - a.saldo_pendiente);
  },

  // Filtra CxP (compras / cuentas por pagar)
  getFilteredCxP() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [Number(p.id), p]));
    const compras = (AppState.compras || []).filter(c => String(c.estado || "").toUpperCase() !== "ANULADA");

    return compras
      .map(c => {
        const prov = provMap[Number(c.proveedor_id)] || {};
        const totalUsd = Number(c.total_usd || 0);
        const saldoUsd = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? totalUsd);
        const pagadoUsd = Math.max(0, totalUsd - saldoUsd);
        const diasVenc = saldoUsd > 0.009 ? this.diasVencidos(c.fecha_vencimiento) : 0;
        const estadoCalc = saldoUsd <= 0.009
          ? "PAGADA"
          : (diasVenc > 0 ? "VENCIDA" : "PENDIENTE");

        return {
          ...c,
          proveedor_nombre: prov.razon_social || prov.nombre || "Proveedor",
          rif_proveedor: prov.rif || prov.rif_cedula || "",
          total_usd_num: totalUsd,
          pagado_usd_num: pagadoUsd,
          saldo_usd_num: saldoUsd,
          dias_vencidos: diasVenc,
          estado_calc: estadoCalc
        };
      })
      .filter(row => {
        if (f.proveedorId && Number(row.proveedor_id) !== Number(f.proveedorId)) return false;
        if (f.condicion !== "TODOS" && String(row.condicion_pago || "").toUpperCase() !== f.condicion) return false;

        if (f.estado === "PENDIENTE" && row.estado_calc !== "PENDIENTE") return false;
        if (f.estado === "VENCIDA" && row.estado_calc !== "VENCIDA") return false;
        if (f.estado === "PAGADA" && row.estado_calc !== "PAGADA") return false;
        if (f.estado === "CON_SALDO" && row.saldo_usd_num <= 0.009) return false;

        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.saldo_usd_num < saldoMin) return false;

        const fEmision = this.parseDate(row.fecha_emision || row.fecha_compra || row.created_at);
        if (desde && (!fEmision || fEmision < desde)) return false;
        if (hasta && (!fEmision || fEmision > hasta)) return false;

        if (search) {
          const haystack = [
            row.numero_documento || row.numero_factura || row.referencia,
            row.proveedor_nombre,
            row.rif_proveedor,
            row.observaciones
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => b.saldo_usd_num - a.saldo_usd_num);
  },

  exportCSV() {
    let headers = [];
    let rows = [];
    let filename = "reporte_distrierp.csv";

    if (this.activeTab === "cxc_casilleros") {
      filename = "reporte_cxc_casilleros.csv";
      headers = ["Cliente", "RIF/CI", "Ruta", "Tipo Casillero", "Prestados", "Devueltos", "Saldo Pendiente", "Monto Bs.", "Ultima Referencia"];
      rows = this.getFilteredCasilleros().map(r => [
        r.cliente_nombre, r.rif_cedula, r.zona_ruta, r.tipo_nombre,
        r.prestados, r.devueltos, r.saldo_pendiente, Number(r.monto_bs || 0).toFixed(2), r.ultima_referencia
      ]);
    } else if (this.activeTab === "cxp") {
      filename = "reporte_cxp.csv";
      headers = ["Documento", "Proveedor", "RIF", "Emision", "Vencimiento", "Total USD", "Pagado USD", "Saldo USD", "Dias Vencidos", "Estado"];
      rows = this.getFilteredCxP().map(r => [
        r.numero_documento || r.numero_factura || r.id, r.proveedor_nombre, r.rif_proveedor,
        fmtFecha(r.fecha_emision || r.fecha_compra), fmtFecha(r.fecha_vencimiento),
        r.total_usd_num.toFixed(2), r.pagado_usd_num.toFixed(2), r.saldo_usd_num.toFixed(2),
        r.dias_vencidos, r.estado_calc
      ]);
    } else {
      filename = this.activeTab === "cxc_individual" ? "reporte_cxc_individual.csv" : "analisis_cxc.csv";
      headers = ["Factura", "Cliente", "RIF/CI", "Ruta", "Emision", "Vencimiento", "Condicion", "Total USD", "Abonado USD", "Saldo USD", "Dias Vencidos", "Tramo Antiguedad", "Estado"];
      rows = this.getFilteredCxC().map(r => [
        r.numero_factura || r.id, r.cliente_nombre, r.rif_cedula, r.zona_ruta,
        fmtFecha(r.fecha_emision), fmtFecha(r.fecha_vencimiento), r.condicion_pago || "-",
        r.total_usd_num.toFixed(2), r.abonado_usd_num.toFixed(2), r.saldo_usd_num.toFixed(2),
        r.dias_vencidos, r.aging, r.estado_calc
      ]);
    }

    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvContent = [headers.map(esc).join(";"), ...rows.map(r => r.map(esc).join(";"))].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (typeof showToast === "function") showToast(`Exportado ${filename}`, "success");
  },

  render(container) {
    const tasa = this.getTasaRef();
    const f = this.filters;
    const clientes = AppState.clientes || [];
    const proveedores = AppState.proveedores || [];
    const tiposCas = AppState.tiposCasillero || [];
    const rutas = Array.from(new Set(clientes.map(c => c.zona_ruta).filter(Boolean))).sort();

    const cxcRows = this.getFilteredCxC();
    const casRows = this.getFilteredCasilleros();
    const cxpRows = this.getFilteredCxP();

    const totalSaldoCxC = cxcRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);
    const totalVencidoCxC = cxcRows.filter(r => r.dias_vencidos > 0).reduce((acc, r) => acc + r.saldo_usd_num, 0);
    const totalCasillerosPend = casRows.reduce((acc, r) => acc + Number(r.saldo_pendiente || 0), 0);
    const totalSaldoCxP = cxpRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">CxC Filtrada ($)</div>
          <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalSaldoCxC)}</div>
          <div class="kpi-sub">${fmtBs(totalSaldoCxC * tasa)} • ${cxcRows.length} facturas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CxC Vencida ($)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalVencidoCxC)}</div>
          <div class="kpi-sub">${fmtBs(totalVencidoCxC * tasa)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Casilleros en Calle</div>
          <div class="kpi-value" style="color:var(--warning);">${totalCasillerosPend}</div>
          <div class="kpi-sub">${casRows.filter(r => r.saldo_pendiente > 0).length} registros con saldo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CxP a Proveedores ($)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalSaldoCxP)}</div>
          <div class="kpi-sub">${fmtBs(totalSaldoCxP * tasa)} • ${cxpRows.length} compras</div>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_analisis" ? "active" : ""}" data-rep-tab="cxc_analisis">📊 Análisis CxC (Antigüedad)</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_individual" ? "active" : ""}" data-rep-tab="cxc_individual">👤 CxC Individual</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_casilleros" ? "active" : ""}" data-rep-tab="cxc_casilleros">📦 CxC Casilleros</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxp" ? "active" : ""}" data-rep-tab="cxp">🏭 CxP Proveedores</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Búsqueda Avanzada y Filtros</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-accent btn-sm" id="btn-export-csv">⬇ Exportar CSV</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-limpiar-filtros">Limpiar Filtros</button>
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label for="rep-search">Búsqueda Avanzada</label>
            <input type="text" id="rep-search" value="${escapeHtml(f.search)}" placeholder="Factura, cliente, RIF, ruta, obs..." />
          </div>

          <div class="form-group">
            <label for="rep-cliente">Cliente (CxC / Casilleros)</label>
            <select id="rep-cliente">
              <option value="">Todos los clientes</option>
              ${clientes.map(c => `<option value="${c.id}" ${Number(f.clienteId) === Number(c.id) ? "selected" : ""}>${escapeHtml(c.razon_social)} (${escapeHtml(c.rif_cedula || "")})</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-proveedor">Proveedor (CxP)</label>
            <select id="rep-proveedor">
              <option value="">Todos los proveedores</option>
              ${proveedores.map(p => `<option value="${p.id}" ${Number(f.proveedorId) === Number(p.id) ? "selected" : ""}>${escapeHtml(p.razon_social || p.nombre || "Proveedor")}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-tipo-cas">Tipo de Casillero</label>
            <select id="rep-tipo-cas">
              <option value="">Todos los casilleros</option>
              ${tiposCas.map(t => `<option value="${t.id}" ${Number(f.tipoCasilleroId) === Number(t.id) ? "selected" : ""}>${escapeHtml(t.nombre)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label for="rep-estado">Estado / Saldo</label>
            <select id="rep-estado">
              <option value="TODOS" ${f.estado === "TODOS" ? "selected" : ""}>Todos</option>
              <option value="CON_SALDO" ${f.estado === "CON_SALDO" ? "selected" : ""}>Con saldo pendiente</option>
              <option value="PENDIENTE" ${f.estado === "PENDIENTE" ? "selected" : ""}>Pendiente (al día)</option>
              <option value="VENCIDA" ${f.estado === "VENCIDA" ? "selected" : ""}>Vencida</option>
              <option value="PAGADA" ${f.estado === "PAGADA" ? "selected" : ""}>Pagada</option>
              <option value="CON_CASILLEROS" ${f.estado === "CON_CASILLEROS" ? "selected" : ""}>Casilleros pendientes &gt; 0</option>
            </select>
          </div>

          <div class="form-group">
            <label for="rep-condicion">Condición</label>
            <select id="rep-condicion">
              <option value="TODOS" ${f.condicion === "TODOS" ? "selected" : ""}>Todas</option>
              <option value="CONTADO" ${f.condicion === "CONTADO" ? "selected" : ""}>Contado</option>
              <option value="CREDITO" ${f.condicion === "CREDITO" ? "selected" : ""}>Crédito</option>
            </select>
          </div>

          <div class="form-group">
            <label for="rep-ruta">Zona / Ruta</label>
            <select id="rep-ruta">
              <option value="">Todas las rutas</option>
              ${rutas.map(r => `<option value="${escapeHtml(r)}" ${String(f.ruta).toLowerCase() === String(r).toLowerCase() ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-saldo-min">Saldo Mínimo ($)</label>
            <input type="number" step="0.01" min="0" id="rep-saldo-min" value="${escapeHtml(f.saldoMinUsd)}" placeholder="Ej: 50" />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label for="rep-desde">Desde Fecha</label>
            <input type="date" id="rep-desde" value="${escapeHtml(f.fechaDesde)}" />
          </div>
          <div class="form-group">
            <label for="rep-hasta">Hasta Fecha</label>
            <input type="date" id="rep-hasta" value="${escapeHtml(f.fechaHasta)}" />
          </div>
        </div>
      </div>

      ${this.renderActiveTabContent(cxcRows, casRows, cxpRows, tasa)}
    `;

    this.bindEvents(container);
  },

  renderActiveTabContent(cxcRows, casRows, cxpRows, tasa) {
    if (this.activeTab === "cxc_individual") {
      return this.renderCxCIndividual(cxcRows, tasa);
    }
    if (this.activeTab === "cxc_casilleros") {
      return this.renderCxCCasilleros(casRows, tasa);
    }
    if (this.activeTab === "cxp") {
      return this.renderCxP(cxpRows, tasa);
    }
    return this.renderAnalisisCxC(cxcRows, tasa);
  },

  renderAnalisisCxC(cxcRows, tasa) {
    const tramos = ["Al día / Por vencer", "1 - 15 días", "16 - 30 días", "31 - 60 días", "+60 días"];
    const conSaldo = cxcRows.filter(r => r.saldo_usd_num > 0.009);
    const totalSaldo = conSaldo.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    const resumenTramos = tramos.map(tramo => {
      const items = conSaldo.filter(r => r.aging === tramo);
      const montoUsd = items.reduce((acc, r) => acc + r.saldo_usd_num, 0);
      const pct = totalSaldo > 0 ? (montoUsd / totalSaldo) * 100 : 0;
      return { tramo, cantidad: items.length, montoUsd, montoBs: montoUsd * tasa, pct };
    });

    // Concentración por cliente
    const porClienteMap = new Map();
    for (const r of conSaldo) {
      const cid = Number(r.cliente_id);
      if (!porClienteMap.has(cid)) {
        porClienteMap.set(cid, {
          cliente_id: cid,
          cliente_nombre: r.cliente_nombre,
          rif_cedula: r.rif_cedula,
          zona_ruta: r.zona_ruta,
          facturas: 0,
          saldoUsd: 0,
          vencidoUsd: 0,
          maxDias: 0
        });
      }
      const cRow = porClienteMap.get(cid);
      cRow.facturas += 1;
      cRow.saldoUsd += r.saldo_usd_num;
      if (r.dias_vencidos > 0) cRow.vencidoUsd += r.saldo_usd_num;
      if (r.dias_vencidos > cRow.maxDias) cRow.maxDias = r.dias_vencidos;
    }

    const rankingClientes = Array.from(porClienteMap.values()).sort((a, b) => b.saldoUsd - a.saldoUsd);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Análisis de Antigüedad de CxC (Aging)</h3>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Tramo de Antigüedad</th>
                <th>Facturas</th>
                <th>Saldo USD</th>
                <th>Equivalente Bs.</th>
                <th>% Participación</th>
              </tr>
            </thead>
            <tbody>
              ${resumenTramos.map(t => `
                <tr>
                  <td><strong>${escapeHtml(t.tramo)}</strong></td>
                  <td>${t.cantidad}</td>
                  <td><strong>${fmtUSD(t.montoUsd)}</strong></td>
                  <td>${fmtBs(t.montoBs)}</td>
                  <td><span class="badge ${t.tramo.includes("+60") || t.tramo.includes("31 - 60") ? "badge-danger" : (t.tramo.includes("Al día") ? "badge-success" : "badge-warning")}">${t.pct.toFixed(1)}%</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Concentración de Deuda por Cliente</h3>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RIF / Cédula</th>
                <th>Ruta</th>
                <th>Facturas</th>
                <th>Saldo Total $</th>
                <th>Vencido $</th>
                <th>Máx. Días Venc.</th>
                <th>% Cartera</th>
              </tr>
            </thead>
            <tbody>
              ${rankingClientes.length ? rankingClientes.map(c => {
                const pct = totalSaldo > 0 ? (c.saldoUsd / totalSaldo) * 100 : 0;
                return `
                  <tr>
                    <td><strong>${escapeHtml(c.cliente_nombre)}</strong></td>
                    <td>${escapeHtml(c.rif_cedula || "-")}</td>
                    <td>${escapeHtml(c.zona_ruta || "-")}</td>
                    <td>${c.facturas}</td>
                    <td><strong>${fmtUSD(c.saldoUsd)}</strong></td>
                    <td style="color:${c.vencidoUsd > 0 ? "var(--danger)" : "inherit"};">${fmtUSD(c.vencidoUsd)}</td>
                    <td>${c.maxDias > 0 ? `<span class="badge badge-danger">${c.maxDias} d</span>` : `<span class="badge badge-success">0 d</span>`}</td>
                    <td>${pct.toFixed(1)}%</td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="8" class="text-center muted">No hay saldos de CxC con los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxCIndividual(cxcRows, tasa) {
    const totalEmitido = cxcRows.reduce((acc, r) => acc + r.total_usd_num, 0);
    const totalAbonado = cxcRows.reduce((acc, r) => acc + r.abonado_usd_num, 0);
    const totalSaldo = cxcRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Detalle de CxC Individual por Factura y Cliente</h3>
          <span class="muted">Emitido: <strong>${fmtUSD(totalEmitido)}</strong> • Abonado: <strong>${fmtUSD(totalAbonado)}</strong> • Saldo: <strong>${fmtUSD(totalSaldo)}</strong> (${fmtBs(totalSaldo * tasa)})</span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Cliente</th>
                <th>Ruta</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Total $</th>
                <th>Abonado $</th>
                <th>Saldo $</th>
                <th>Días Venc.</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              ${cxcRows.length ? cxcRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.numero_factura || r.id)}</strong></td>
                  <td>${escapeHtml(r.cliente_nombre)}<br><span class="muted">${escapeHtml(r.rif_cedula || "")}</span></td>
                  <td>${escapeHtml(r.zona_ruta || "-")}</td>
                  <td>${fmtFecha(r.fecha_emision)}</td>
                  <td>${fmtFecha(r.fecha_vencimiento)}</td>
                  <td>${fmtUSD(r.total_usd_num)}</td>
                  <td>${fmtUSD(r.abonado_usd_num)}</td>
                  <td><strong>${fmtUSD(r.saldo_usd_num)}</strong></td>
                  <td>${r.dias_vencidos > 0 ? `<span class="badge badge-danger">${r.dias_vencidos}</span>` : `0`}</td>
                  <td><span class="badge ${r.estado_calc === "PAGADA" ? "badge-success" : (r.estado_calc === "VENCIDA" ? "badge-danger" : "badge-warning")}">${escapeHtml(r.estado_calc)}</span></td>
                  <td class="actions-cell">
                    ${typeof FacturacionModule !== "undefined" && FacturacionModule.imprimirFactura
                      ? `<button type="button" class="btn btn-outline btn-sm" onclick="FacturacionModule.imprimirFactura(${r.id}, false)">🖨️</button>`
                      : ""}
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="11" class="text-center muted">Sin resultados de CxC con los filtros actuales.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxCCasilleros(casRows) {
    const totalPrestado = casRows.reduce((acc, r) => acc + Number(r.prestados || 0), 0);
    const totalDevuelto = casRows.reduce((acc, r) => acc + Number(r.devueltos || 0), 0);
    const totalPendiente = casRows.reduce((acc, r) => acc + Number(r.saldo_pendiente || 0), 0);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Reporte de CxC de Casilleros por Cliente</h3>
          <span class="muted">Prestados: <strong>${totalPrestado}</strong> • Devueltos: <strong>${totalDevuelto}</strong> • Pendientes: <strong style="color:var(--warning);">${totalPendiente}</strong></span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RIF / Cédula</th>
                <th>Ruta</th>
                <th>Tipo Casillero</th>
                <th>Prestados</th>
                <th>Devueltos</th>
                <th>Saldo Pendiente</th>
                <th>Últ. Ref.</th>
                <th>Últ. Fecha</th>
              </tr>
            </thead>
            <tbody>
              ${casRows.length ? casRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
                  <td>${escapeHtml(r.rif_cedula || "-")}</td>
                  <td>${escapeHtml(r.zona_ruta || "-")}</td>
                  <td>${escapeHtml(r.tipo_nombre)}</td>
                  <td>${Number(r.prestados || 0)}</td>
                  <td>${Number(r.devueltos || 0)}</td>
                  <td><span class="badge ${Number(r.saldo_pendiente || 0) > 0 ? "badge-warning" : "badge-success"}">${Number(r.saldo_pendiente || 0)}</span></td>
                  <td>${escapeHtml(r.ultima_referencia || "-")}</td>
                  <td>${r.ultimo_movimiento ? fmtFecha(r.ultimo_movimiento) : "-"}</td>
                </tr>
              `).join("") : `<tr><td colspan="9" class="text-center muted">No hay movimientos o saldos de casilleros para los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxP(cxpRows, tasa) {
    const totalCompra = cxpRows.reduce((acc, r) => acc + r.total_usd_num, 0);
    const totalPagado = cxpRows.reduce((acc, r) => acc + r.pagado_usd_num, 0);
    const totalSaldo = cxpRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Cuentas por Pagar (CxP — Proveedores)</h3>
          <span class="muted">Total Compras: <strong>${fmtUSD(totalCompra)}</strong> • Pagado: <strong>${fmtUSD(totalPagado)}</strong> • Saldo CxP: <strong style="color:var(--danger);">${fmtUSD(totalSaldo)}</strong> (${fmtBs(totalSaldo * tasa)})</span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Documento</th>
                <th>Proveedor</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Total $</th>
                <th>Pagado $</th>
                <th>Saldo $</th>
                <th>Días Venc.</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${cxpRows.length ? cxpRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.numero_documento || r.numero_factura || r.id)}</strong></td>
                  <td>${escapeHtml(r.proveedor_nombre)}<br><span class="muted">${escapeHtml(r.rif_proveedor || "")}</span></td>
                  <td>${fmtFecha(r.fecha_emision || r.fecha_compra)}</td>
                  <td>${fmtFecha(r.fecha_vencimiento)}</td>
                  <td>${fmtUSD(r.total_usd_num)}</td>
                  <td>${fmtUSD(r.pagado_usd_num)}</td>
                  <td><strong>${fmtUSD(r.saldo_usd_num)}</strong></td>
                  <td>${r.dias_vencidos > 0 ? `<span class="badge badge-danger">${r.dias_vencidos}</span>` : `0`}</td>
                  <td><span class="badge ${r.estado_calc === "PAGADA" ? "badge-success" : (r.estado_calc === "VENCIDA" ? "badge-danger" : "badge-warning")}">${escapeHtml(r.estado_calc)}</span></td>
                </tr>
              `).join("") : `<tr><td colspan="9" class="text-center muted">No hay cuentas por pagar con los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  bindEvents(container) {
    container.querySelectorAll("[data-rep-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.getAttribute("data-rep-tab");
        this.render(container);
      });
    });

    const mapInputs = [
      ["rep-search", "search"],
      ["rep-cliente", "clienteId"],
      ["rep-proveedor", "proveedorId"],
      ["rep-tipo-cas", "tipoCasilleroId"],
      ["rep-estado", "estado"],
      ["rep-condicion", "condicion"],
      ["rep-ruta", "ruta"],
      ["rep-saldo-min", "saldoMinUsd"],
      ["rep-desde", "fechaDesde"],
      ["rep-hasta", "fechaHasta"]
    ];

    for (const [elId, prop] of mapInputs) {
      const el = document.getElementById(elId);
      if (!el) continue;
      const evtName = el.tagName === "INPUT" && el.type === "text" ? "input" : "change";
      el.addEventListener(evtName, (e) => {
        this.filters[prop] = e.target.value;
        this.render(container);
      });
    }

    document.getElementById("btn-export-csv")?.addEventListener("click", () => this.exportCSV());

    document.getElementById("btn-limpiar-filtros")?.addEventListener("click", () => {
      this.filters = {
        search: "",
        clienteId: "",
        proveedorId: "",
        tipoCasilleroId: "",
        estado: "TODOS",
        condicion: "TODOS",
        ruta: "",
        fechaDesde: "",
        fechaHasta: "",
        saldoMinUsd: ""
      };
      this.render(container);
    });
  }
};
