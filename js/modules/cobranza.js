const CobranzaModule = {
  cobCliDropdownOpen: false,
  ccasEntDropdownOpen: false,

  getMovimientosCasilleros() {
    const raw =
      AppState.movimientosCasilleros ||
      AppState.movimientos_casilleros ||
      AppState.cancelacionesCasilleros ||
      [];
    return Array.isArray(raw) ? raw : [];
  },

  getEntidadNombre(mov, cliMap, provMap) {
    const entidad = String(mov.entidad || (mov.proveedor_id ? "PROVEEDOR" : "CLIENTE")).toUpperCase();
    if (entidad === "PROVEEDOR") {
      return provMap[mov.proveedor_id] || `Proveedor #${mov.proveedor_id || "-"}`;
    }
    return cliMap[mov.cliente_id] || `Cliente #${mov.cliente_id || "-"}`;
  },

  esMovimientoCasilleroAnulado(mov) {
    if (!mov) return true;
    const estado = String(mov.estado || "").trim().toUpperCase();
    const modo = String(mov.tipo_movimiento || "").trim().toUpperCase();
    return (
      mov.anulado === true ||
      estado === "ANULADA" ||
      estado === "ANULADO" ||
      modo === "ANULADA" ||
      modo === "ANULACION_CANCELACION"
    );
  },

  getClientesActivos() {
    return (AppState.clientes || []).filter(c => c && c.activo !== false);
  },

  getProveedoresActivos() {
    return (AppState.proveedores || []).filter(p => p && p.activo !== false);
  },

  getOpcionesEntidadCombo(entidad = "CLIENTE") {
    const esProv = String(entidad || "CLIENTE").toUpperCase() === "PROVEEDOR";
    if (esProv) {
      return this.getProveedoresActivos().map(p => ({
        id: p.id,
        nombre: p.nombre || `Proveedor #${p.id}`,
        sub: p.rif || p.rif_cedula || ""
      }));
    }
    return this.getClientesActivos().map(c => ({
      id: c.id,
      nombre: c.razon_social || c.nombre || `Cliente #${c.id}`,
      sub: c.rif_cedula || c.rif || ""
    }));
  },

  formatOpcionLabel(item) {
    if (!item) return "";
    return item.sub ? `${item.nombre} (${item.sub})` : item.nombre;
  },

  filtrarOpcionesCombo(entidad, rawQuery = "") {
    const q = String(rawQuery || "").trim().toLowerCase();
    const lista = this.getOpcionesEntidadCombo(entidad);
    if (!q) return lista;
    return lista.filter(x =>
      String(x.nombre || "").toLowerCase().includes(q) ||
      String(x.sub || "").toLowerCase().includes(q)
    );
  },

  renderComboListaHtml(entidad, rawQuery, selectedId, onSelectFnName) {
    const matches = this.filtrarOpcionesCombo(entidad, rawQuery);
    if (!matches.length) {
      return `
        <div style="padding:9px 12px; font-size:0.8rem; color:#64748b;">
          No hay coincidencias.
        </div>
      `;
    }

    return matches.slice(0, 50).map(item => {
      const isSel = selectedId && String(item.id) === String(selectedId);
      return `
        <button
          type="button"
          onmousedown="event.preventDefault(); ${onSelectFnName}(${item.id});"
          style="
            width:100%;
            text-align:left;
            border:none;
            border-bottom:1px solid #f1f5f9;
            background:${isSel ? "#eff6ff" : "#ffffff"};
            padding:8px 12px;
            cursor:pointer;
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:10px;
          "
        >
          <span style="font-size:0.82rem; font-weight:${isSel ? "700" : "600"}; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escapeHtml(item.nombre)}
          </span>
          ${item.sub ? `<span style="font-size:0.72rem; color:#64748b; white-space:nowrap;">${escapeHtml(item.sub)}</span>` : ""}
        </button>
      `;
    }).join("");
  },

  toggleCobCliDropdown(forceOpen = null) {
    const listEl = document.getElementById("cob-cli-dropdown");
    const inpEl = document.getElementById("cob-cli-input");
    const selEl = document.getElementById("cob-cli");
    if (!listEl) return;

    this.cobCliDropdownOpen = forceOpen !== null ? Boolean(forceOpen) : !this.cobCliDropdownOpen;
    if (this.cobCliDropdownOpen) {
      const actual = selEl && selEl.value
        ? this.getOpcionesEntidadCombo("CLIENTE").find(x => Number(x.id) === Number(selEl.value))
        : null;
      const queryToUse = actual && inpEl && inpEl.value === this.formatOpcionLabel(actual)
        ? ""
        : (inpEl ? inpEl.value : "");
      listEl.innerHTML = this.renderComboListaHtml(
        "CLIENTE",
        queryToUse,
        selEl?.value || "",
        "CobranzaModule.seleccionarCobCli"
      );
      listEl.style.display = "block";
    } else {
      listEl.style.display = "none";
    }
  },

  onCobCliTyping(rawQuery = "") {
    const selEl = document.getElementById("cob-cli");
    const listEl = document.getElementById("cob-cli-dropdown");
    const q = String(rawQuery || "").trim();

    if (!q && selEl) {
      selEl.value = "";
    } else if (selEl && selEl.value) {
      const actual = this.getOpcionesEntidadCombo("CLIENTE").find(x => Number(x.id) === Number(selEl.value));
      if (actual && q.toLowerCase() !== this.formatOpcionLabel(actual).toLowerCase()) {
        selEl.value = "";
      }
    }

    if (listEl) {
      listEl.innerHTML = this.renderComboListaHtml(
        "CLIENTE",
        q,
        selEl?.value || "",
        "CobranzaModule.seleccionarCobCli"
      );
      listEl.style.display = "block";
      this.cobCliDropdownOpen = true;
    }
  },

  seleccionarCobCli(id) {
    const item = this.getOpcionesEntidadCombo("CLIENTE").find(x => Number(x.id) === Number(id));
    const selEl = document.getElementById("cob-cli");
    const inpEl = document.getElementById("cob-cli-input");
    const listEl = document.getElementById("cob-cli-dropdown");
    if (!item || !selEl) return;

    selEl.value = String(item.id);
    if (inpEl) inpEl.value = this.formatOpcionLabel(item);
    this.cobCliDropdownOpen = false;
    if (listEl) listEl.style.display = "none";
  },

  getCcasEntidadActual() {
    return document.getElementById("ccas-entidad")?.value || "CLIENTE";
  },

  getCcasHiddenInput() {
    const esProv = this.getCcasEntidadActual() === "PROVEEDOR";
    return document.getElementById(esProv ? "ccas-prov" : "ccas-cli");
  },

  toggleCcasEntDropdown(forceOpen = null) {
    const listEl = document.getElementById("ccas-entidad-dropdown");
    const inpEl = document.getElementById("ccas-entidad-input");
    const selEl = this.getCcasHiddenInput();
    const entidad = this.getCcasEntidadActual();
    if (!listEl) return;

    this.ccasEntDropdownOpen = forceOpen !== null ? Boolean(forceOpen) : !this.ccasEntDropdownOpen;
    if (this.ccasEntDropdownOpen) {
      const actual = selEl && selEl.value
        ? this.getOpcionesEntidadCombo(entidad).find(x => Number(x.id) === Number(selEl.value))
        : null;
      const queryToUse = actual && inpEl && inpEl.value === this.formatOpcionLabel(actual)
        ? ""
        : (inpEl ? inpEl.value : "");
      listEl.innerHTML = this.renderComboListaHtml(
        entidad,
        queryToUse,
        selEl?.value || "",
        "CobranzaModule.seleccionarCcasEnt"
      );
      listEl.style.display = "block";
    } else {
      listEl.style.display = "none";
    }
  },

  onCcasEntTyping(rawQuery = "") {
    const selEl = this.getCcasHiddenInput();
    const listEl = document.getElementById("ccas-entidad-dropdown");
    const entidad = this.getCcasEntidadActual();
    const q = String(rawQuery || "").trim();

    if (!q && selEl) {
      selEl.value = "";
    } else if (selEl && selEl.value) {
      const actual = this.getOpcionesEntidadCombo(entidad).find(x => Number(x.id) === Number(selEl.value));
      if (actual && q.toLowerCase() !== this.formatOpcionLabel(actual).toLowerCase()) {
        selEl.value = "";
      }
    }

    if (listEl) {
      listEl.innerHTML = this.renderComboListaHtml(
        entidad,
        q,
        selEl?.value || "",
        "CobranzaModule.seleccionarCcasEnt"
      );
      listEl.style.display = "block";
      this.ccasEntDropdownOpen = true;
    }
  },

  seleccionarCcasEnt(id) {
    const entidad = this.getCcasEntidadActual();
    const item = this.getOpcionesEntidadCombo(entidad).find(x => Number(x.id) === Number(id));
    const selEl = this.getCcasHiddenInput();
    const inpEl = document.getElementById("ccas-entidad-input");
    const listEl = document.getElementById("ccas-entidad-dropdown");
    if (!item || !selEl) return;

    selEl.value = String(item.id);
    if (inpEl) inpEl.value = this.formatOpcionLabel(item);
    this.ccasEntDropdownOpen = false;
    if (listEl) listEl.style.display = "none";
  },

  renderCcasEntidadFieldHtml(entidad = "CLIENTE") {
    const esProv = String(entidad || "CLIENTE").toUpperCase() === "PROVEEDOR";
    const etiqueta = esProv ? "Proveedor" : "Cliente";
    const hiddenId = esProv ? "ccas-prov" : "ccas-cli";
    const placeholder = esProv ? "Buscar proveedor por nombre o RIF..." : "Buscar cliente por nombre o RIF...";

    return `
      <label for="ccas-entidad-input">${etiqueta}</label>
      <input type="hidden" id="${hiddenId}" value="" />
      <div style="position:relative; display:flex; align-items:center;">
        <input
          type="text"
          id="ccas-entidad-input"
          placeholder="${escapeHtml(placeholder)}"
          autocomplete="off"
          style="width:100%; padding-right:30px;"
        />
        <button
          type="button"
          id="btn-ccas-ent-toggle"
          aria-label="Desplegar ${etiqueta.toLowerCase()}"
          style="position:absolute; right:6px; border:none; background:transparent; color:#64748b; font-size:0.85rem; font-weight:700; cursor:pointer; padding:2px 6px;"
        >▾</button>
      </div>
      <div
        id="ccas-entidad-dropdown"
        style="
          display:none;
          position:absolute;
          left:0;
          right:0;
          top:100%;
          margin-top:3px;
          background:#ffffff;
          border:1px solid #cbd5e1;
          border-radius:8px;
          box-shadow:0 12px 28px rgba(15,23,42,0.16);
          max-height:220px;
          overflow-y:auto;
          z-index:60;
        "
      ></div>
    `;
  },

  bindCcasEntidadInputEvents() {
    const inpEl = document.getElementById("ccas-entidad-input");
    const btnEl = document.getElementById("btn-ccas-ent-toggle");
    const listEl = document.getElementById("ccas-entidad-dropdown");

    inpEl?.addEventListener("focus", () => this.toggleCcasEntDropdown(true));
    inpEl?.addEventListener("input", () => this.onCcasEntTyping(inpEl.value));
    inpEl?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const matches = this.filtrarOpcionesCombo(this.getCcasEntidadActual(), inpEl.value);
        if (matches.length === 1) {
          e.preventDefault();
          this.seleccionarCcasEnt(matches[0].id);
        }
      } else if (e.key === "Escape") {
        this.toggleCcasEntDropdown(false);
      }
    });

    btnEl?.addEventListener("click", () => {
      this.toggleCcasEntDropdown();
      if (this.ccasEntDropdownOpen) inpEl?.focus();
    });

    if (listEl) listEl.style.display = "none";
    this.ccasEntDropdownOpen = false;
  },

  toDateISO(raw) {
    if (!raw) return "";
    if (typeof raw === "string") {
      const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    return `${y}-${mo}-${da}`;
  },

  getTimestamp(raw) {
    if (!raw) return 0;
    if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      const [y, m, d] = raw.trim().split("-").map(Number);
      return new Date(y, m - 1, d, 12, 0, 0).getTime();
    }
    const t = new Date(raw).getTime();
    return Number.isNaN(t) ? 0 : t;
  },

  getFiltrosSeccion(prefix) {
    const texto = String(document.getElementById(`${prefix}-buscar`)?.value || "").trim().toLowerCase();
    const desde = String(document.getElementById(`${prefix}-desde`)?.value || "").trim();
    const hasta = String(document.getElementById(`${prefix}-hasta`)?.value || "").trim();
    const activo = Boolean(texto || desde || hasta);
    return { texto, desde, hasta, activo };
  },

  cumpleFiltroFechaYTexto(fechaISO, camposTexto, filtros) {
    if (filtros.desde && (!fechaISO || fechaISO < filtros.desde)) return false;
    if (filtros.hasta && (!fechaISO || fechaISO > filtros.hasta)) return false;
    if (filtros.texto) {
      const combinado = (camposTexto || []).map(x => String(x || "").toLowerCase()).join(" ");
      if (!combinado.includes(filtros.texto)) return false;
    }
    return true;
  },

  getCobranzasFiltradas() {
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    const filtros = this.getFiltrosSeccion("flt-cob");

    const ordenadas = [...(AppState.cobranzas || [])].sort((a, b) => {
      const tb = this.getTimestamp(b.created_at || b.fecha_pago);
      const ta = this.getTimestamp(a.created_at || a.fecha_pago);
      return tb - ta || Number(b.id || 0) - Number(a.id || 0);
    });

    const filtradas = ordenadas.filter(c => {
      const fISO = this.toDateISO(c.fecha_pago || c.created_at);
      const cliNom = cliMap[c.cliente_id] || "";
      return this.cumpleFiltroFechaYTexto(fISO, [cliNom, c.referencia, c.banco, c.moneda], filtros);
    });

    return {
      rows: filtros.activo ? filtradas : filtradas.slice(0, 10),
      totalCoincidencias: filtradas.length,
      filtros
    };
  },

  getPagosProvFiltrados() {
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    const filtros = this.getFiltrosSeccion("flt-pprov");

    const ordenadas = [...(AppState.pagosProveedores || [])].sort((a, b) => {
      const tb = this.getTimestamp(b.created_at || b.fecha_pago);
      const ta = this.getTimestamp(a.created_at || a.fecha_pago);
      return tb - ta || Number(b.id || 0) - Number(a.id || 0);
    });

    const filtradas = ordenadas.filter(p => {
      const fISO = this.toDateISO(p.fecha_pago || p.created_at);
      const provNom = provMap[p.proveedor_id] || "";
      return this.cumpleFiltroFechaYTexto(fISO, [provNom, p.referencia, p.banco, p.moneda], filtros);
    });

    return {
      rows: filtros.activo ? filtradas : filtradas.slice(0, 10),
      totalCoincidencias: filtradas.length,
      filtros
    };
  },

  getCasillerosFiltrados() {
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [t.id, t]));
    const filtros = this.getFiltrosSeccion("flt-cas");

    const base = this.getMovimientosCasilleros().filter(m => {
      const tm = String(m.tipo_movimiento || "").toUpperCase();
      return tm === "DEVOLUCION_FISICA" || tm === "PAGO_BS" || Number(m.cantidad || 0) !== 0 || this.esMovimientoCasilleroAnulado(m);
    });

    const ordenadas = [...base].sort((a, b) => {
      const tb = this.getTimestamp(b.fecha_movimiento || b.created_at || b.fecha_pago);
      const ta = this.getTimestamp(a.fecha_movimiento || a.created_at || a.fecha_pago);
      return tb - ta || Number(b.id || 0) - Number(a.id || 0);
    });

    const filtradas = ordenadas.filter(m => {
      const fISO = this.toDateISO(m.fecha_movimiento || m.created_at || m.fecha_pago);
      const entidadNom = this.getEntidadNombre(m, cliMap, provMap);
      const tipoNom = casMap[m.tipo_casillero_id]?.nombre || "";
      return this.cumpleFiltroFechaYTexto(
        fISO,
        [entidadNom, tipoNom, m.tipo_movimiento, m.referencia, m.banco],
        filtros
      );
    });

    return {
      rows: filtros.activo ? filtradas : filtradas.slice(0, 10),
      totalCoincidencias: filtradas.length,
      filtros
    };
  },

  renderCobranzasRows(data) {
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    if (!data.rows.length) {
      const msg = data.filtros.activo
        ? "No hay cobranzas que coincidan con el filtro."
        : "Sin cobranzas registradas";
      return `<tr><td colspan="6" class="text-center muted">${msg}</td></tr>`;
    }

    return data.rows.map(c => `
      <tr>
        <td>${fmtFecha(c.fecha_pago)}</td>
        <td>${escapeHtml(cliMap[c.cliente_id] || "-")}</td>
        <td>${c.moneda === "USD" ? fmtUSD(c.monto_original) : fmtBs(c.monto_original)}</td>
        <td><strong>${fmtUSD(c.monto_usd)}</strong></td>
        <td>${escapeHtml(c.referencia || "-")}</td>
        <td>
          ${c.id
            ? `<button type="button" class="btn btn-danger btn-sm" onclick="CobranzaModule.anularCobranzaCliente(${c.id})">Anular</button>`
            : "-"}
        </td>
      </tr>
    `).join("");
  },

  renderPagosProvRows(data) {
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    if (!data.rows.length) {
      const msg = data.filtros.activo
        ? "No hay pagos a proveedores que coincidan con el filtro."
        : "Sin pagos a proveedores registrados";
      return `<tr><td colspan="6" class="text-center muted">${msg}</td></tr>`;
    }

    return data.rows.map(p => `
      <tr>
        <td>${fmtFecha(p.fecha_pago)}</td>
        <td>${escapeHtml(provMap[p.proveedor_id] || "-")}</td>
        <td>${p.moneda === "USD" ? fmtUSD(p.monto_original) : fmtBs(p.monto_original)}</td>
        <td><strong>${fmtUSD(p.monto_usd)}</strong></td>
        <td>${escapeHtml(p.referencia || "-")}</td>
        <td>
          ${p.id
            ? `<button type="button" class="btn btn-danger btn-sm" onclick="CobranzaModule.anularPagoProveedor(${p.id})">Anular</button>`
            : "-"}
        </td>
      </tr>
    `).join("");
  },

  renderCasillerosRows(data) {
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [t.id, t]));

    if (!data.rows.length) {
      const msg = data.filtros.activo
        ? "No hay movimientos de casilleros que coincidan con el filtro."
        : "Sin cancelaciones de casilleros registradas";
      return `<tr><td colspan="8" class="text-center muted">${msg}</td></tr>`;
    }

    return data.rows.map(m => {
      const tipoNom = casMap[m.tipo_casillero_id]?.nombre || `Casillero #${m.tipo_casillero_id || "-"}`;
      const modo = String(m.tipo_movimiento || "-").toUpperCase();
      const anulada = this.esMovimientoCasilleroAnulado(m);
      const esAnulable = Boolean(m.id) && !anulada;

      return `
        <tr style="${anulada ? "opacity:0.68; background:#f8fafc;" : ""}">
          <td>${fmtFecha(m.fecha_movimiento || m.created_at || m.fecha_pago)}</td>
          <td>${escapeHtml(this.getEntidadNombre(m, cliMap, provMap))}</td>
          <td>${escapeHtml(tipoNom)}</td>
          <td>${escapeHtml(modo)}</td>
          <td><strong>${Number(m.cantidad || 0)}</strong></td>
          <td>${Number(m.monto_bs || 0) !== 0 ? fmtBs(m.monto_bs) : "-"}</td>
          <td>${escapeHtml(m.referencia || "-")}</td>
          <td>
            ${anulada
              ? `<span class="badge badge-danger">ANULADA</span>`
              : (esAnulable
                ? `<button type="button" class="btn btn-danger btn-sm" onclick="CobranzaModule.anularMovimientoCasillero(${m.id})">Anular</button>`
                : "-")}
          </td>
        </tr>
      `;
    }).join("");
  },

  refrescarHistoriales() {
    const cobData = this.getCobranzasFiltradas();
    const provData = this.getPagosProvFiltrados();
    const casData = this.getCasillerosFiltrados();

    const tbodyCob = document.getElementById("tbody-hist-cobranzas");
    const capCob = document.getElementById("cap-flt-cob");
    if (tbodyCob) tbodyCob.innerHTML = this.renderCobranzasRows(cobData);
    if (capCob) {
      capCob.textContent = cobData.filtros.activo
        ? `Mostrando ${cobData.rows.length} de ${cobData.totalCoincidencias} resultado(s)`
        : `Últimos ${cobData.rows.length} movimientos`;
    }

    const tbodyProv = document.getElementById("tbody-hist-pagos-prov");
    const capProv = document.getElementById("cap-flt-pprov");
    if (tbodyProv) tbodyProv.innerHTML = this.renderPagosProvRows(provData);
    if (capProv) {
      capProv.textContent = provData.filtros.activo
        ? `Mostrando ${provData.rows.length} de ${provData.totalCoincidencias} resultado(s)`
        : `Últimos ${provData.rows.length} movimientos`;
    }

    const tbodyCas = document.getElementById("tbody-hist-casilleros");
    const capCas = document.getElementById("cap-flt-cas");
    if (tbodyCas) tbodyCas.innerHTML = this.renderCasillerosRows(casData);
    if (capCas) {
      capCas.textContent = casData.filtros.activo
        ? `Mostrando ${casData.rows.length} de ${casData.totalCoincidencias} resultado(s)`
        : `Últimos ${casData.rows.length} movimientos`;
    }
  },

  limpiarFiltroSeccion(prefix) {
    const b = document.getElementById(`${prefix}-buscar`);
    const d = document.getElementById(`${prefix}-desde`);
    const h = document.getElementById(`${prefix}-hasta`);
    if (b) b.value = "";
    if (d) d.value = "";
    if (h) h.value = "";
    this.refrescarHistoriales();
  },

  exportarHistorialPDF(tipo) {
    const emp = AppState.empresa || {};
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [t.id, t]));

    let titulo = "";
    let prefix = "";
    let headersHtml = "";
    let rowsHtml = "";
    let resumenHtml = "";

    if (tipo === "cobranzas") {
      titulo = "Reporte de Historial de Cobranzas a Clientes";
      prefix = "flt-cob";
      const data = this.getCobranzasFiltradas();
      const totalUsd = data.rows.reduce((a, b) => a + Number(b.monto_usd || 0), 0);

      headersHtml = `
        <tr>
          <th>Fecha</th>
          <th>Cliente</th>
          <th>Monto</th>
          <th class="text-right">Equiv. $</th>
          <th>Banco</th>
          <th>Referencia</th>
        </tr>
      `;
      rowsHtml = data.rows.length
        ? data.rows.map(c => `
            <tr>
              <td>${fmtFecha(c.fecha_pago)}</td>
              <td>${escapeHtml(cliMap[c.cliente_id] || "-")}</td>
              <td>${c.moneda === "USD" ? fmtUSD(c.monto_original) : fmtBs(c.monto_original)}</td>
              <td class="text-right"><strong>${fmtUSD(c.monto_usd)}</strong></td>
              <td>${escapeHtml(c.banco || "-")}</td>
              <td>${escapeHtml(c.referencia || "-")}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="6" class="text-center">Sin registros para exportar</td></tr>`;

      resumenHtml = `<div><strong>Registros:</strong> ${data.rows.length} · <strong>Total Cobrado ($):</strong> ${fmtUSD(totalUsd)}</div>`;
    } else if (tipo === "pagos_prov") {
      titulo = "Reporte de Historial de Pagos a Proveedores";
      prefix = "flt-pprov";
      const data = this.getPagosProvFiltrados();
      const totalUsd = data.rows.reduce((a, b) => a + Number(b.monto_usd || 0), 0);

      headersHtml = `
        <tr>
          <th>Fecha</th>
          <th>Proveedor</th>
          <th>Monto</th>
          <th class="text-right">Equiv. $</th>
          <th>Banco</th>
          <th>Referencia</th>
        </tr>
      `;
      rowsHtml = data.rows.length
        ? data.rows.map(p => `
            <tr>
              <td>${fmtFecha(p.fecha_pago)}</td>
              <td>${escapeHtml(provMap[p.proveedor_id] || "-")}</td>
              <td>${p.moneda === "USD" ? fmtUSD(p.monto_original) : fmtBs(p.monto_original)}</td>
              <td class="text-right"><strong>${fmtUSD(p.monto_usd)}</strong></td>
              <td>${escapeHtml(p.banco || "-")}</td>
              <td>${escapeHtml(p.referencia || "-")}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="6" class="text-center">Sin registros para exportar</td></tr>`;

      resumenHtml = `<div><strong>Registros:</strong> ${data.rows.length} · <strong>Total Pagado ($):</strong> ${fmtUSD(totalUsd)}</div>`;
    } else {
      titulo = "Reporte de Historial de Cancelaciones y Pagos de Casilleros";
      prefix = "flt-cas";
      const data = this.getCasillerosFiltrados();
      const activos = data.rows.filter(m => !this.esMovimientoCasilleroAnulado(m));
      const totalCant = activos.reduce((a, b) => a + Number(b.cantidad || 0), 0);
      const totalBs = activos.reduce((a, b) => a + Number(b.monto_bs || 0), 0);

      headersHtml = `
        <tr>
          <th>Fecha</th>
          <th>Entidad</th>
          <th>Tipo Casillero</th>
          <th>Modalidad</th>
          <th class="text-right">Cant.</th>
          <th class="text-right">Monto Bs.</th>
          <th>Ref</th>
          <th>Estado</th>
        </tr>
      `;
      rowsHtml = data.rows.length
        ? data.rows.map(m => {
            const tipoNom = casMap[m.tipo_casillero_id]?.nombre || `Casillero #${m.tipo_casillero_id || "-"}`;
            const modo = String(m.tipo_movimiento || "-").toUpperCase();
            const anulada = this.esMovimientoCasilleroAnulado(m);
            return `
              <tr style="${anulada ? "opacity:0.65;" : ""}">
                <td>${fmtFecha(m.fecha_movimiento || m.created_at || m.fecha_pago)}</td>
                <td>${escapeHtml(this.getEntidadNombre(m, cliMap, provMap))}</td>
                <td>${escapeHtml(tipoNom)}</td>
                <td>${escapeHtml(modo)}</td>
                <td class="text-right"><strong>${Number(m.cantidad || 0)}</strong></td>
                <td class="text-right">${Number(m.monto_bs || 0) !== 0 ? fmtBs(m.monto_bs) : "-"}</td>
                <td>${escapeHtml(m.referencia || "-")}</td>
                <td>${anulada ? "ANULADA" : "ACTIVA"}</td>
              </tr>
            `;
          }).join("")
        : `<tr><td colspan="8" class="text-center">Sin registros para exportar</td></tr>`;

      resumenHtml = `<div><strong>Registros:</strong> ${data.rows.length} · <strong>Cant. Neta (Activos):</strong> ${totalCant} · <strong>Monto Bs. (Activos):</strong> ${fmtBs(totalBs)}</div>`;
    }

    const f = this.getFiltrosSeccion(prefix);
    const filtroDesc = [
      f.texto ? `Búsqueda: "${f.texto}"` : "",
      f.desde ? `Desde: ${fmtFecha(f.desde)}` : "",
      f.hasta ? `Hasta: ${fmtFecha(f.hasta)}` : "",
      !f.activo ? "Últimos 10 movimientos" : ""
    ].filter(Boolean).join(" · ");

    let printArea = document.getElementById("print-area");
    if (!printArea) {
      printArea = document.createElement("div");
      printArea.id = "print-area";
      document.body.appendChild(printArea);
    }

    printArea.innerHTML = `
      <style id="cob-rep-pdf-style">
        #print-area .cob-pdf-box {
          font-family: Arial, Helvetica, sans-serif;
          color: #0f172a;
          padding: 10px;
        }
        #print-area .cob-pdf-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2px solid #0f172a;
          padding-bottom: 6px;
          margin-bottom: 10px;
          gap: 12px;
        }
        #print-area .cob-pdf-head h2 {
          margin: 0 0 2px 0;
          font-size: 14px;
        }
        #print-area .cob-pdf-head p {
          margin: 0;
          font-size: 10px;
          color: #475569;
        }
        #print-area .cob-pdf-meta {
          text-align: right;
          font-size: 10px;
        }
        #print-area .cob-pdf-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 10px;
          margin-bottom: 10px;
        }
        #print-area .cob-pdf-table th,
        #print-area .cob-pdf-table td {
          border: 1px solid #cbd5e1;
          padding: 4px 6px;
        }
        #print-area .cob-pdf-table th {
          background: #f1f5f9;
          font-weight: 700;
          text-align: left;
        }
        #print-area .cob-pdf-table th.text-right,
        #print-area .cob-pdf-table td.text-right {
          text-align: right;
        }
        #print-area .cob-pdf-resumen {
          font-size: 11px;
          padding: 6px 8px;
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 4px;
        }
        @media print {
          #print-area .no-print {
            display: none !important;
          }
        }
      </style>
      <div class="no-print print-toolbar">
        <strong>${escapeHtml(titulo)} — Selecciona "Guardar como PDF" en la ventana de impresión</strong>
        <div style="display:flex; gap:8px;">
          <button type="button" class="btn btn-success btn-sm" onclick="window.print()">📄 Guardar / Imprimir PDF</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:#fff; border-color:#94a3b8;" onclick="document.getElementById('print-area').remove()">Cerrar</button>
        </div>
      </div>
      <div class="cob-pdf-box">
        <div class="cob-pdf-head">
          <div>
            <h2>${escapeHtml(emp.nombre || "EMPRESA")}</h2>
            <p><strong>RIF:</strong> ${escapeHtml(emp.rif || "-")} · <strong>${escapeHtml(titulo)}</strong></p>
            <p><strong>Filtro:</strong> ${escapeHtml(filtroDesc)}</p>
          </div>
          <div class="cob-pdf-meta">
            <div><strong>Emitido:</strong> ${escapeHtml(new Date().toLocaleString("es-VE"))}</div>
            <div><strong>Usuario:</strong> ${escapeHtml((AppState.user && AppState.user.nombre) || "Sistema")}</div>
          </div>
        </div>
        <table class="cob-pdf-table">
          <thead>${headersHtml}</thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="cob-pdf-resumen">${resumenHtml}</div>
      </div>
    `;

    setTimeout(() => {
      window.print();
    }, 150);
  },

  renderFiltroToolbar(prefix, placeholderBuscar, tipoPdf) {
    return `
      <div style="background:#f8fafc; border:1px solid var(--border); border-radius:8px; padding:10px; margin-bottom:12px;">
        <div class="grid-4" style="gap:8px; align-items:end;">
          <div class="form-group" style="margin-bottom:0;">
            <label style="font-size:0.74rem;">Buscar</label>
            <input type="text" id="${prefix}-buscar" placeholder="${escapeHtml(placeholderBuscar)}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label style="font-size:0.74rem;">Desde</label>
            <input type="date" id="${prefix}-desde" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label style="font-size:0.74rem;">Hasta</label>
            <input type="date" id="${prefix}-hasta" />
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="CobranzaModule.exportarHistorialPDF('${tipoPdf}')">📄 PDF</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="CobranzaModule.limpiarFiltroSeccion('${prefix}')">Limpiar</button>
          </div>
        </div>
      </div>
    `;
  },

  async recalcularSaldosFacturasCliente(clienteId) {
    const cid = Number(clienteId);
    let cobranzasCli = (AppState.cobranzas || []).filter(c => Number(c.cliente_id) === cid);

    if (!cobranzasCli.length) {
      const { data } = await supabaseClient
        .from("cobranzas_clientes")
        .select("*")
        .eq("cliente_id", cid);
      cobranzasCli = data || [];
    }

    const totalCobrado = Number(
      cobranzasCli.reduce((acc, c) => acc + Number(c.monto_usd || 0), 0).toFixed(2)
    );

    const facturasCli = (AppState.facturas || [])
      .filter(f => Number(f.cliente_id) === cid && String(f.estado || "").toUpperCase() !== "ANULADA")
      .sort((a, b) => String(a.fecha_emision || "").localeCompare(String(b.fecha_emision || "")) || Number(a.id) - Number(b.id));

    let restanteAbono = totalCobrado;

    for (const fac of facturasCli) {
      const totalFac = Number(fac.total_usd || 0);
      const abono = Math.min(totalFac, Math.max(0, restanteAbono));
      const nuevoSaldo = Number(Math.max(0, totalFac - abono).toFixed(2));
      restanteAbono = Number(Math.max(0, restanteAbono - abono).toFixed(2));
      const nuevoEstado = nuevoSaldo <= 0.01 ? "PAGADA" : "PENDIENTE";

      const saldoPrev = Number(fac.saldo_pendiente_usd ?? totalFac);
      const estadoPrev = String(fac.estado || "PENDIENTE").toUpperCase();

      if (Math.abs(saldoPrev - nuevoSaldo) > 0.001 || estadoPrev !== nuevoEstado) {
        await supabaseClient
          .from("facturas")
          .update({
            saldo_pendiente_usd: nuevoSaldo,
            estado: nuevoEstado
          })
          .eq("id", fac.id);

        fac.saldo_pendiente_usd = nuevoSaldo;
        fac.estado = nuevoEstado;
      }
    }
  },

  async recalcularSaldosComprasProveedor(proveedorId) {
    const pid = Number(proveedorId);
    let pagosProv = (AppState.pagosProveedores || []).filter(p => Number(p.proveedor_id) === pid);

    if (!pagosProv.length) {
      const { data } = await supabaseClient
        .from("pagos_proveedores")
        .select("*")
        .eq("proveedor_id", pid);
      pagosProv = data || [];
    }

    const totalPagado = Number(
      pagosProv.reduce((acc, p) => acc + Number(p.monto_usd || 0), 0).toFixed(2)
    );

    const comprasProv = (AppState.compras || [])
      .filter(c => Number(c.proveedor_id) === pid && String(c.estado || "").toUpperCase() !== "ANULADA")
      .sort((a, b) => String(a.fecha_emision || "").localeCompare(String(b.fecha_emision || "")) || Number(a.id) - Number(b.id));

    let restanteAbono = totalPagado;

    for (const comp of comprasProv) {
      const totalComp = Number(comp.total_usd || 0);
      const abono = Math.min(totalComp, Math.max(0, restanteAbono));
      const nuevoSaldo = Number(Math.max(0, totalComp - abono).toFixed(2));
      restanteAbono = Number(Math.max(0, restanteAbono - abono).toFixed(2));
      const nuevoEstado = nuevoSaldo <= 0.01 ? "PAGADA" : "PENDIENTE";

      const saldoPrev = Number(comp.saldo_pendiente_usd ?? totalComp);
      const estadoPrev = String(comp.estado || "PENDIENTE").toUpperCase();

      if (Math.abs(saldoPrev - nuevoSaldo) > 0.001 || estadoPrev !== nuevoEstado) {
        await supabaseClient
          .from("compras")
          .update({
            saldo_pendiente_usd: nuevoSaldo,
            estado: nuevoEstado
          })
          .eq("id", comp.id);

        comp.saldo_pendiente_usd = nuevoSaldo;
        comp.estado = nuevoEstado;
      }
    }
  },

  async anularCobranzaCliente(cobranzaId) {
    if (typeof hasPerm === "function" && !hasPerm("cobranza", "registrar")) {
      return showToast("Sin permiso para anular cobranzas", "error");
    }

    const idNum = parseInt(cobranzaId, 10);
    const cob = (AppState.cobranzas || []).find(c => Number(c.id) === idNum);
    if (!cob) return showToast("No se encontró la cobranza", "error");

    const cliNombre = (AppState.clientes || []).find(c => Number(c.id) === Number(cob.cliente_id))?.razon_social || "Cliente";
    const ok = confirm(`¿Anular la cobranza de ${fmtUSD(cob.monto_usd)} a ${cliNombre} (Ref: ${cob.referencia || "-"})? Se recalculará el saldo de sus facturas.`);
    if (!ok) return;

    const { error } = await supabaseClient
      .from("cobranzas_clientes")
      .delete()
      .eq("id", cob.id);

    if (error) return showToast(error.message, "error");

    AppState.cobranzas = (AppState.cobranzas || []).filter(c => Number(c.id) !== Number(cob.id));
    await this.recalcularSaldosFacturasCliente(cob.cliente_id);

    showToast("Cobranza anulada y saldos de facturas actualizados", "success");
    if (typeof App !== "undefined" && typeof App.reloadAll === "function") {
      await App.reloadAll();
    } else {
      const container = document.getElementById("module-container");
      if (container) this.render(container);
    }
  },

  async anularPagoProveedor(pagoId) {
    if (typeof hasPerm === "function" && !hasPerm("cobranza", "registrar")) {
      return showToast("Sin permiso para anular pagos", "error");
    }

    const idNum = parseInt(pagoId, 10);
    const pago = (AppState.pagosProveedores || []).find(p => Number(p.id) === idNum);
    if (!pago) return showToast("No se encontró el pago a proveedor", "error");

    const provNombre = (AppState.proveedores || []).find(p => Number(p.id) === Number(pago.proveedor_id))?.nombre || "Proveedor";
    const ok = confirm(`¿Anular el pago de ${fmtUSD(pago.monto_usd)} a ${provNombre} (Ref: ${pago.referencia || "-"})? Se recalculará el saldo de sus compras.`);
    if (!ok) return;

    const { error } = await supabaseClient
      .from("pagos_proveedores")
      .delete()
      .eq("id", pago.id);

    if (error) return showToast(error.message, "error");

    AppState.pagosProveedores = (AppState.pagosProveedores || []).filter(p => Number(p.id) !== Number(pago.id));
    await this.recalcularSaldosComprasProveedor(pago.proveedor_id);

    showToast("Pago a proveedor anulado y saldos de CxP actualizados", "success");
    if (typeof App !== "undefined" && typeof App.reloadAll === "function") {
      await App.reloadAll();
    } else {
      const container = document.getElementById("module-container");
      if (container) this.render(container);
    }
  },

  async insertarMovimientoCasilleroResiliente(payloadInicial) {
    let row = { ...payloadInicial };
    for (let i = 0; i < 12; i++) {
      const { data, error } = await supabaseClient
        .from("movimientos_casilleros")
        .insert([row])
        .select();

      if (!error) return { data, error: null };

      const msg = String(error.message || "");
      const matchCol = msg.match(/Could not find the '([^']+)' column of 'movimientos_casilleros'/i);
      if (matchCol && matchCol[1] && Object.prototype.hasOwnProperty.call(row, matchCol[1])) {
        const { [matchCol[1]]: _omit, ...rest } = row;
        row = rest;
        continue;
      }

      return { data: null, error };
    }
    return { data: null, error: { message: "No se pudo registrar el movimiento de casilleros" } };
  },

  async actualizarMovimientoResiliente(movId, payloadInicial) {
    let row = { ...payloadInicial };
    for (let i = 0; i < 12; i++) {
      const { data, error } = await supabaseClient
        .from("movimientos_casilleros")
        .update(row)
        .eq("id", movId)
        .select();

      if (!error) return { data, error: null };

      const msg = String(error.message || "");
      const matchCol = msg.match(/Could not find the '([^']+)' column of 'movimientos_casilleros'/i);
      if (matchCol && matchCol[1] && Object.prototype.hasOwnProperty.call(row, matchCol[1])) {
        const { [matchCol[1]]: _omit, ...rest } = row;
        row = rest;
        continue;
      }

      return { data: null, error };
    }
    return { data: null, error: { message: "No se pudo actualizar el movimiento de casilleros" } };
  },

  async anularMovimientoCasillero(movId) {
    if (typeof hasPerm === "function" && !hasPerm("cobranza", "registrar")) {
      return showToast("Sin permiso para anular movimientos de casilleros", "error");
    }

    const idNum = parseInt(movId, 10);
    const movs = this.getMovimientosCasilleros();
    const mov = movs.find(m => Number(m.id) === idNum);
    if (!mov) return showToast("No se encontró el movimiento de casillero", "error");

    if (this.esMovimientoCasilleroAnulado(mov)) {
      return showToast("Este movimiento ya está anulado", "warning");
    }

    const cantAbs = Math.abs(Number(mov.cantidad || 0));
    if (!cantAbs) return showToast("Cantidad inválida en el movimiento", "error");

    const entidad = String(mov.entidad || (mov.proveedor_id ? "PROVEEDOR" : "CLIENTE")).toUpperCase();
    const modo = String(mov.tipo_movimiento || "").toUpperCase();
    const tipoObj = (AppState.tiposCasillero || []).find(t => Number(t.id) === Number(mov.tipo_casillero_id));

    const ok = confirm(`¿Anular este movimiento de ${cantAbs} casillero(s) (${modo || "CANCELACIÓN"}, Ref: ${mov.referencia || "-"})?`);
    if (!ok) return;

    const usuarioNombre = (AppState.user && AppState.user.nombre) || "Sistema";
    const cantOriginal = Number(mov.cantidad || 0);
    const montoOriginal = Number(mov.monto_bs || 0);
    const notaAnulacion = `ANULADA por ${usuarioNombre} (${new Date().toISOString().slice(0, 10)}) | Cant. orig: ${cantOriginal}, Bs. orig: ${montoOriginal}`;

    const { error } = await this.actualizarMovimientoResiliente(mov.id, {
      tipo_movimiento: "ANULACION_CANCELACION",
      cantidad: 0,
      monto_bs: 0,
      origen_ajuste: mov.origen_ajuste ? `${mov.origen_ajuste} | ${notaAnulacion}` : notaAnulacion
    });

    if (error) return showToast(error.message, "error");

    mov.tipo_movimiento = "ANULACION_CANCELACION";
    mov.cantidad = 0;
    mov.monto_bs = 0;

    if (entidad === "CLIENTE" && modo === "DEVOLUCION_FISICA" && tipoObj) {
      const nuevoStock = Math.max(0, Number(tipoObj.stock_almacen_vacios || 0) - cantAbs);
      await supabaseClient
        .from("tipos_casillero")
        .update({ stock_almacen_vacios: nuevoStock })
        .eq("id", tipoObj.id);
      tipoObj.stock_almacen_vacios = nuevoStock;
    }

    showToast("Movimiento de casilleros anulado", "success");
    if (typeof App !== "undefined" && typeof App.reloadAll === "function") {
      await App.reloadAll();
    } else {
      const container = document.getElementById("module-container");
      if (container) this.render(container);
    }
  },

  render(container) {
    const totalCobradoUsd = (AppState.cobranzas || []).reduce((a, b) => a + Number(b.monto_usd || 0), 0);
    const totalPagadoProvUsd = (AppState.pagosProveedores || []).reduce((a, b) => a + Number(b.monto_usd || 0), 0);
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [t.id, t]));

    this.cobCliDropdownOpen = false;
    this.ccasEntDropdownOpen = false;

    const cobData = this.getCobranzasFiltradas();
    const provData = this.getPagosProvFiltrados();
    const casData = this.getCasillerosFiltrados();

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Cobrado a Clientes</div>
          <div class="kpi-value" style="color:var(--success);">${fmtUSD(totalCobradoUsd)}</div>
          <div class="kpi-sub">${fmtBs(totalCobradoUsd * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Pagado a Proveedores</div>
          <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalPagadoProvUsd)}</div>
          <div class="kpi-sub">${fmtBs(totalPagadoProvUsd * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tasa del Día Seleccionada</div>
          <div class="kpi-value" id="cob-tasa-display">${fmtTasa(AppState.tasaActual)}</div>
          <div class="kpi-sub">Automática según fecha</div>
        </div>
      </div>

      <div class="grid-2">
        <!-- COBRANZA A CLIENTES -->
        <div class="card">
          <div class="card-header"><h3>Reportar Cobranza de Cliente</h3></div>
          <form id="form-cobranza">
            <div class="grid-2">
              <div class="form-group" style="position:relative;">
                <label for="cob-cli-input">Cliente</label>
                <input type="hidden" id="cob-cli" value="" />
                <div style="position:relative; display:flex; align-items:center;">
                  <input
                    type="text"
                    id="cob-cli-input"
                    placeholder="Buscar cliente por nombre o RIF..."
                    autocomplete="off"
                    style="width:100%; padding-right:30px;"
                  />
                  <button
                    type="button"
                    id="btn-cob-cli-toggle"
                    aria-label="Desplegar clientes"
                    style="position:absolute; right:6px; border:none; background:transparent; color:#64748b; font-size:0.85rem; font-weight:700; cursor:pointer; padding:2px 6px;"
                  >▾</button>
                </div>
                <div
                  id="cob-cli-dropdown"
                  style="
                    display:none;
                    position:absolute;
                    left:0;
                    right:0;
                    top:100%;
                    margin-top:3px;
                    background:#ffffff;
                    border:1px solid #cbd5e1;
                    border-radius:8px;
                    box-shadow:0 12px 28px rgba(15,23,42,0.16);
                    max-height:220px;
                    overflow-y:auto;
                    z-index:60;
                  "
                ></div>
              </div>
              <div class="form-group">
                <label>Fecha del Pago</label>
                <input type="date" id="cob-fecha" value="${new Date().toISOString().slice(0, 10)}" required />
              </div>
            </div>
            <div class="grid-3">
              <div class="form-group">
                <label>Moneda</label>
                <select id="cob-moneda">
                  <option value="BS">Bolívares (Bs.)</option>
                  <option value="USD">Dólares ($)</option>
                </select>
              </div>
              <div class="form-group">
                <label>Monto</label>
                <input type="number" step="0.01" min="0.01" id="cob-monto" required />
              </div>
              <div class="form-group">
                <label>Equivalente ($)</label>
                <input type="text" id="cob-equiv" readonly value="$ 0,00" />
              </div>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>Banco</label>
                <input type="text" id="cob-banco" placeholder="Ej: Banesco, Provincial..." />
              </div>
              <div class="form-group">
                <label>Número de Referencia</label>
                <input type="text" id="cob-ref" />
              </div>
            </div>
            <button type="submit" class="btn btn-success">Registrar Cobranza</button>
          </form>
        </div>

        <!-- CANCELACIÓN DE CASILLEROS (DEVOLUCIÓN FÍSICA O PAGO EN BS) -->
        <div class="card">
          <div class="card-header"><h3>Cancelar Casilleros (Devolución o Pago en Bs.)</h3></div>
          <form id="form-cancel-cas">
            <div class="grid-2">
              <div class="form-group">
                <label>Entidad</label>
                <select id="ccas-entidad">
                  <option value="CLIENTE">Cliente</option>
                  <option value="PROVEEDOR">Proveedor</option>
                </select>
              </div>
              <div class="form-group" id="ccas-entidad-wrap" style="position:relative;">
                ${this.renderCcasEntidadFieldHtml("CLIENTE")}
              </div>
            </div>
            <div class="grid-3">
              <div class="form-group">
                <label>Tipo de Casillero</label>
                <select id="ccas-tipo">
                  ${(AppState.tiposCasillero || []).map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Modalidad</label>
                <select id="ccas-modo">
                  <option value="DEVOLUCION_FISICA">Devolución Física</option>
                  <option value="PAGO_BS">Pago en Bs.</option>
                </select>
              </div>
              <div class="form-group">
                <label>Cantidad Casilleros</label>
                <input type="number" min="1" value="1" id="ccas-cant" required />
              </div>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>Banco</label>
                <input type="text" id="ccas-banco" />
              </div>
              <div class="form-group">
                <label>Referencia</label>
                <input type="text" id="ccas-ref" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Aplicar Cancelación de Casilleros</button>
          </form>
        </div>
      </div>

      <!-- PAGOS A PROVEEDORES -->
      <div class="card">
        <div class="card-header"><h3>Registrar Pago a Proveedor</h3></div>
        <form id="form-pago-prov">
          <div class="grid-4">
            <div class="form-group">
              <label>Proveedor</label>
              <select id="pprov-prov" required>
                <option value="">-- Seleccione --</option>
                ${(AppState.proveedores || []).map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Fecha del Pago</label>
              <input type="date" id="pprov-fecha" value="${new Date().toISOString().slice(0, 10)}" required />
            </div>
            <div class="form-group">
              <label>Moneda</label>
              <select id="pprov-moneda">
                <option value="BS">Bolívares (Bs.)</option>
                <option value="USD">Dólares ($)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Monto</label>
              <input type="number" step="0.01" min="0.01" id="pprov-monto" required />
            </div>
          </div>
          <div class="grid-3">
            <div class="form-group"><label>Banco</label><input type="text" id="pprov-banco" /></div>
            <div class="form-group"><label>Referencia</label><input type="text" id="pprov-ref" /></div>
            <div class="form-group" style="display:flex; align-items:flex-end;">
              <button type="submit" class="btn btn-accent full-width">Registrar Pago a Proveedor</button>
            </div>
          </div>
        </form>
      </div>

      <!-- HISTORIAL COBRANZAS Y PAGOS -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <h3>Historial de Cobranzas</h3>
            <span id="cap-flt-cob" class="muted" style="font-size:0.78rem;">Últimos ${cobData.rows.length} movimientos</span>
          </div>
          ${this.renderFiltroToolbar("flt-cob", "Cliente o referencia...", "cobranzas")}
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Monto</th>
                  <th>Equiv. $</th>
                  <th>Ref</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody id="tbody-hist-cobranzas">
                ${this.renderCobranzasRows(cobData)}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <h3>Historial de Pagos a Proveedores</h3>
            <span id="cap-flt-pprov" class="muted" style="font-size:0.78rem;">Últimos ${provData.rows.length} movimientos</span>
          </div>
          ${this.renderFiltroToolbar("flt-pprov", "Proveedor o referencia...", "pagos_prov")}
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Monto</th>
                  <th>Equiv. $</th>
                  <th>Ref</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody id="tbody-hist-pagos-prov">
                ${this.renderPagosProvRows(provData)}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- HISTORIAL DE CANCELACIONES / PAGOS DE CASILLEROS -->
      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <h3>Historial de Cancelaciones y Pagos de Casilleros</h3>
          <span id="cap-flt-cas" class="muted" style="font-size:0.78rem;">Últimos ${casData.rows.length} movimientos</span>
        </div>
        ${this.renderFiltroToolbar("flt-cas", "Cliente, proveedor, casillero o referencia...", "casilleros")}
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Entidad</th>
                <th>Tipo Casillero</th>
                <th>Modalidad</th>
                <th>Cant.</th>
                <th>Monto Bs.</th>
                <th>Ref</th>
                <th>Estado / Acción</th>
              </tr>
            </thead>
            <tbody id="tbody-hist-casilleros">
              ${this.renderCasillerosRows(casData)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents(casMap);
  },

  bindEvents(casMap) {
    const cobCliInp = document.getElementById("cob-cli-input");
    const cobCliToggle = document.getElementById("btn-cob-cli-toggle");
    const cobCliList = document.getElementById("cob-cli-dropdown");

    cobCliInp?.addEventListener("focus", () => this.toggleCobCliDropdown(true));
    cobCliInp?.addEventListener("input", () => this.onCobCliTyping(cobCliInp.value));
    cobCliInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const matches = this.filtrarOpcionesCombo("CLIENTE", cobCliInp.value);
        if (matches.length === 1) {
          e.preventDefault();
          this.seleccionarCobCli(matches[0].id);
        }
      } else if (e.key === "Escape") {
        this.toggleCobCliDropdown(false);
      }
    });
    cobCliToggle?.addEventListener("click", () => {
      this.toggleCobCliDropdown();
      if (this.cobCliDropdownOpen) cobCliInp?.focus();
    });

    this.bindCcasEntidadInputEvents();

    document.addEventListener("click", (e) => {
      const ccasList = document.getElementById("ccas-entidad-dropdown");
      const ccasInp = document.getElementById("ccas-entidad-input");
      const ccasBtn = document.getElementById("btn-ccas-ent-toggle");

      if (cobCliList && cobCliInp) {
        const insideCob =
          cobCliList.contains(e.target) ||
          cobCliInp.contains(e.target) ||
          (cobCliToggle && cobCliToggle.contains(e.target));
        if (!insideCob && this.cobCliDropdownOpen) {
          this.toggleCobCliDropdown(false);
        }
      }

      if (ccasList && ccasInp) {
        const insideCcas =
          ccasList.contains(e.target) ||
          ccasInp.contains(e.target) ||
          (ccasBtn && ccasBtn.contains(e.target));
        if (!insideCcas && this.ccasEntDropdownOpen) {
          this.toggleCcasEntDropdown(false);
        }
      }
    });

    ["flt-cob", "flt-pprov", "flt-cas"].forEach(prefix => {
      ["buscar", "desde", "hasta"].forEach(campo => {
        const el = document.getElementById(`${prefix}-${campo}`);
        if (!el) return;
        el.addEventListener("input", () => this.refrescarHistoriales());
        el.addEventListener("change", () => this.refrescarHistoriales());
      });
    });

    const updateEquiv = () => {
      const fecha = document.getElementById("cob-fecha").value;
      const tasa = DB.getTasaPorFecha(fecha);
      document.getElementById("cob-tasa-display").textContent = fmtTasa(tasa);
      const moneda = document.getElementById("cob-moneda").value;
      const monto = parseFloat(document.getElementById("cob-monto").value) || 0;
      const usd = moneda === "USD" ? monto : monto / Math.max(0.0001, tasa);
      document.getElementById("cob-equiv").value = fmtUSD(usd);
    };

    ["cob-fecha", "cob-moneda", "cob-monto"].forEach(id => {
      document.getElementById(id).addEventListener("input", updateEquiv);
      document.getElementById(id).addEventListener("change", updateEquiv);
    });

    document.getElementById("form-cobranza").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("cobranza", "registrar")) return showToast("Sin permiso para cobranza", "error");

      let cliId = parseInt(document.getElementById("cob-cli").value, 10);
      if (!cliId && cobCliInp && cobCliInp.value.trim()) {
        const matches = this.filtrarOpcionesCombo("CLIENTE", cobCliInp.value.trim());
        if (matches.length === 1) {
          this.seleccionarCobCli(matches[0].id);
          cliId = matches[0].id;
        }
      }
      if (!cliId) return showToast("Seleccione un cliente válido", "error");

      const fecha = document.getElementById("cob-fecha").value;
      const moneda = document.getElementById("cob-moneda").value;
      const montoOrig = parseFloat(document.getElementById("cob-monto").value) || 0;
      const tasa = DB.getTasaPorFecha(fecha);
      const montoUsd = Number((moneda === "USD" ? montoOrig : montoOrig / Math.max(0.0001, tasa)).toFixed(2));

      const { error } = await supabaseClient.from("cobranzas_clientes").insert([{
        cliente_id: cliId,
        fecha_pago: fecha,
        moneda,
        monto_original: montoOrig,
        tasa_dia: tasa,
        monto_usd: montoUsd,
        banco: document.getElementById("cob-banco").value.trim(),
        referencia: document.getElementById("cob-ref").value.trim(),
        reportado_por: AppState.user.nombre
      }]);

      if (error) return showToast(error.message, "error");

      let restante = montoUsd;
      const pendientes = (AppState.facturas || [])
        .filter(f => Number(f.cliente_id) === cliId && Number(f.saldo_pendiente_usd || 0) > 0)
        .sort((a, b) => String(a.fecha_emision || "").localeCompare(String(b.fecha_emision || "")));

      for (const fac of pendientes) {
        if (restante <= 0) break;
        const saldoActual = Number(fac.saldo_pendiente_usd);
        const abono = Math.min(saldoActual, restante);
        const nuevoSaldo = Number((saldoActual - abono).toFixed(2));
        restante = Number((restante - abono).toFixed(2));
        await supabaseClient.from("facturas").update({
          saldo_pendiente_usd: nuevoSaldo,
          estado: nuevoSaldo <= 0.01 ? "PAGADA" : "PENDIENTE"
        }).eq("id", fac.id);
      }

      showToast("Cobranza registrada y aplicada a saldo del cliente", "success");
      await App.reloadAll();
    });

    document.getElementById("ccas-entidad").addEventListener("change", (e) => {
      const wrap = document.getElementById("ccas-entidad-wrap");
      if (!wrap) return;
      wrap.innerHTML = this.renderCcasEntidadFieldHtml(e.target.value);
      this.bindCcasEntidadInputEvents();
    });

    document.getElementById("form-cancel-cas").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("cobranza", "registrar")) return showToast("Sin permiso", "error");

      const entidad = document.getElementById("ccas-entidad").value;
      const tipoId = parseInt(document.getElementById("ccas-tipo").value, 10);
      const modo = document.getElementById("ccas-modo").value;
      const cant = parseInt(document.getElementById("ccas-cant").value, 10) || 1;
      const tipoObj = casMap[tipoId];
      const montoBs = modo === "PAGO_BS" ? Number((cant * Number((tipoObj && tipoObj.costo_actual_bs) || 0)).toFixed(2)) : 0;

      const ccasInp = document.getElementById("ccas-entidad-input");
      let hiddenEnt = this.getCcasHiddenInput();
      let entId = hiddenEnt ? parseInt(hiddenEnt.value, 10) : NaN;

      if ((!entId || Number.isNaN(entId)) && ccasInp && ccasInp.value.trim()) {
        const matches = this.filtrarOpcionesCombo(entidad, ccasInp.value.trim());
        if (matches.length === 1) {
          this.seleccionarCcasEnt(matches[0].id);
          hiddenEnt = this.getCcasHiddenInput();
          entId = hiddenEnt ? parseInt(hiddenEnt.value, 10) : NaN;
        }
      }

      const cliId = entidad === "CLIENTE" ? (Number.isNaN(entId) ? null : entId) : null;
      const provId = entidad === "PROVEEDOR" ? (Number.isNaN(entId) ? null : entId) : null;

      if (entidad === "CLIENTE" && !cliId) return showToast("Seleccione un cliente válido", "error");
      if (entidad === "PROVEEDOR" && !provId) return showToast("Seleccione un proveedor válido", "error");

      const { error } = await this.insertarMovimientoCasilleroResiliente({
        tipo_casillero_id: tipoId,
        entidad,
        cliente_id: cliId,
        proveedor_id: provId,
        tipo_movimiento: modo,
        cantidad: -Math.abs(cant),
        monto_bs: montoBs,
        banco: document.getElementById("ccas-banco").value.trim(),
        referencia: document.getElementById("ccas-ref").value.trim(),
        usuario_nombre: AppState.user.nombre
      });

      if (error) return showToast(error.message, "error");

      if (entidad === "CLIENTE" && modo === "DEVOLUCION_FISICA" && tipoObj) {
        await supabaseClient.from("tipos_casillero").update({
          stock_almacen_vacios: Number(tipoObj.stock_almacen_vacios || 0) + cant
        }).eq("id", tipoId);
      }

      showToast("Cancelación de casilleros registrada", "success");
      await App.reloadAll();
    });

    document.getElementById("form-pago-prov").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("cobranza", "registrar")) return showToast("Sin permiso", "error");

      const provId = parseInt(document.getElementById("pprov-prov").value, 10);
      const fecha = document.getElementById("pprov-fecha").value;
      const moneda = document.getElementById("pprov-moneda").value;
      const montoOrig = parseFloat(document.getElementById("pprov-monto").value) || 0;
      const tasa = DB.getTasaPorFecha(fecha);
      const montoUsd = Number((moneda === "USD" ? montoOrig : montoOrig / Math.max(0.0001, tasa)).toFixed(2));

      const { error } = await supabaseClient.from("pagos_proveedores").insert([{
        proveedor_id: provId,
        fecha_pago: fecha,
        moneda,
        monto_original: montoOrig,
        tasa_dia: tasa,
        monto_usd: montoUsd,
        banco: document.getElementById("pprov-banco").value.trim(),
        referencia: document.getElementById("pprov-ref").value.trim(),
        registrado_por: AppState.user.nombre
      }]);

      if (error) return showToast(error.message, "error");

      let restante = montoUsd;
      const comprasPend = (AppState.compras || [])
        .filter(c => Number(c.proveedor_id) === provId && Number(c.saldo_pendiente_usd || 0) > 0)
        .sort((a, b) => String(a.fecha_emision || "").localeCompare(String(b.fecha_emision || "")));

      for (const comp of comprasPend) {
        if (restante <= 0) break;
        const saldoActual = Number(comp.saldo_pendiente_usd);
        const abono = Math.min(saldoActual, restante);
        const nuevoSaldo = Number((saldoActual - abono).toFixed(2));
        restante = Number((restante - abono).toFixed(2));
        await supabaseClient.from("compras").update({
          saldo_pendiente_usd: nuevoSaldo,
          estado: nuevoSaldo <= 0.01 ? "PAGADA" : "PENDIENTE"
        }).eq("id", comp.id);
      }

      showToast("Pago a proveedor registrado y aplicado a CxP", "success");
      await App.reloadAll();
    });
  }
};
```[cite: 11, 12, 13]

### Cómo verificar que funciona
1. Abre **Cobranzas** y haz clic en el campo **Cliente** de *Reportar Cobranza de Cliente*: debe desplegarse la lista filtrable al escribir nombre o RIF, y al hacer clic en una opción o presionar `Enter` (si queda 1 coincidencia) rellena el campo y guarda el ID en `#cob-cli`[cite: 13].
2. Haz lo mismo en **Cancelar Casilleros** (`#ccas-entidad-input`) tanto con `Entidad = Cliente` como con `Entidad = Proveedor`, y prueba registrar una **Devolución Física** sin que aparezca el error de `estado`[cite: 11, 13].
