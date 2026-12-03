const ComprasHistorialMixin = {
  renderHistorialComprasCard() {
    const proveedores = AppState.proveedores || [];
    const compras = AppState.compras || [];

    return `
      <div class="card">
        <div class="card-header">
          <h3>Historial de Compras y Cuentas por Pagar</h3>
          <span class="muted" style="font-size:0.82rem;">Mostrando últimas 10 compras</span>
        </div>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Filtrar por Proveedor</label>
            <select id="flt-comp-prov">
              <option value="">Todos</option>
              ${proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label>Estado de Cuenta por Pagar</label>
            <select id="flt-comp-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="PAGADA">Pagada</option>
              <option value="ANULADA">Anulada</option>
            </select>
          </div>

          <div class="form-group">
            <label>N° Documento</label>
            <input type="text" id="flt-comp-doc" placeholder="Buscar factura..." />
          </div>

          <div class="form-group">
            <label>Fecha Desde / Hasta</label>
            <div style="display:flex; gap:6px;">
              <input type="date" id="flt-comp-desde" title="Fecha desde" />
              <input type="date" id="flt-comp-hasta" title="Fecha hasta" />
            </div>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>DOCUMENTO</th>
                <th>PROVEEDOR</th>
                <th>EMISIÓN / VENCE</th>
                <th>TOTAL $</th>
                <th>SALDO CXP $</th>
                <th>ESTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody id="tbody-historial-compras">
              ${this.renderHistorialComprasRows(compras)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  getFilteredCompras() {
    const provId = document.getElementById("flt-comp-prov")?.value || "";
    const estado = document.getElementById("flt-comp-est")?.value || "";
    const docQ = (document.getElementById("flt-comp-doc")?.value || "").trim().toLowerCase();
    const desde = document.getElementById("flt-comp-desde")?.value || "";
    const hasta = document.getElementById("flt-comp-hasta")?.value || "";

    return (AppState.compras || []).filter(c => {
      const fDate = String(c.fecha_emision || c.creado_en || "").slice(0, 10);
      const estActual = String(c.estado || "PENDIENTE").toUpperCase();
      const docNum = String(c.numero_documento || c.id || "").toLowerCase();

      if (provId && String(c.proveedor_id) !== String(provId)) return false;
      if (estado && estActual !== estado) return false;
      if (docQ && !docNum.includes(docQ)) return false;
      if (desde && (!fDate || fDate < desde)) return false;
      if (hasta && (!fDate || fDate > hasta)) return false;
      return true;
    });
  },

  renderHistorialComprasRows(comprasList) {
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));

    const ultimas10 = [...comprasList]
      .sort((a, b) => {
        const da = new Date(a.fecha_emision || a.creado_en || 0).getTime();
        const db = new Date(b.fecha_emision || b.creado_en || 0).getTime();
        return db - da || Number(b.id || 0) - Number(a.id || 0);
      })
      .slice(0, 10);

    if (!ultimas10.length) {
      return `<tr><td colspan="7" class="text-center muted">No hay compras registradas para este filtro.</td></tr>`;
    }

    return ultimas10.map(c => {
      const estado = String(c.estado || "PENDIENTE").toUpperCase();
      const badgeClass =
        estado === "ANULADA" ? "badge-danger" :
        estado === "PAGADA" ? "badge-success" : "badge-warning";

      const diasText = c.dias_credito ? ` (${c.dias_credito}d)` : "";
      const venceText = c.fecha_vencimiento
        ? ` → <strong>${fmtFecha(c.fecha_vencimiento)}</strong>${diasText}`
        : "";
      const anulada = estado === "ANULADA";
      const saldoCxp = c.saldo_cxp_usd !== undefined && c.saldo_cxp_usd !== null
        ? c.saldo_cxp_usd
        : c.total_usd;

      return `
        <tr>
          <td><strong>${escapeHtml(c.numero_documento || c.id)}</strong></td>
          <td>${escapeHtml(provMap[c.proveedor_id] || c.proveedor_nombre || "-")}</td>
          <td>${fmtFecha(c.fecha_emision || c.creado_en)}${venceText}</td>
          <td>${fmtUSD(c.total_usd)}</td>
          <td><strong>${fmtUSD(saldoCxp)}</strong></td>
          <td><span class="badge ${badgeClass}">${escapeHtml(estado)}</span></td>
          <td class="actions-cell">
            <button type="button" class="btn btn-outline btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.editarCompra(${c.id})">Editar</button>
            <button type="button" class="btn btn-outline btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.modificarCompraModal(${c.id})">Modificar</button>
            <button type="button" class="btn btn-danger btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.anularCompra(${c.id})">Anular</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  bindHistorialComprasEvents() {
    const refreshRows = () => {
      const tbody = document.getElementById("tbody-historial-compras");
      if (!tbody) return;
      tbody.innerHTML = this.renderHistorialComprasRows(this.getFilteredCompras());
    };

    ["flt-comp-prov", "flt-comp-est", "flt-comp-doc", "flt-comp-desde", "flt-comp-hasta"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", refreshRows);
      el.addEventListener("change", refreshRows);
    });
  },

  editarCompra(id) {
    if (typeof hasPerm === "function" && !hasPerm("compras", "editar")) {
      return showToast("Sin permiso para editar compras", "error");
    }
    const c = (AppState.compras || []).find(x => Number(x.id) === Number(id));
    if (!c) return;

    if (typeof this.cargarCompraEnFormulario === "function") {
      this.cargarCompraEnFormulario(c);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    this.modificarCompraModal(id);
  },

  modificarCompraModal(id) {
    if (typeof hasPerm === "function" && !hasPerm("compras", "editar")) {
      return showToast("Sin permiso para modificar compras", "error");
    }
    const c = (AppState.compras || []).find(x => Number(x.id) === Number(id));
    if (!c) return;

    const proveedores = AppState.proveedores || [];
    const saldoActual = c.saldo_cxp_usd !== undefined && c.saldo_cxp_usd !== null
      ? Number(c.saldo_cxp_usd)
      : Number(c.total_usd || 0);

    openModal(`Modificar Compra #${escapeHtml(c.numero_documento || c.id)}`, `
      <form id="form-mod-compra">
        <div class="grid-2">
          <div class="form-group">
            <label>N° Documento</label>
            <input type="text" id="mod-comp-doc" value="${escapeHtml(c.numero_documento || "")}" required />
          </div>
          <div class="form-group">
            <label>Proveedor</label>
            <select id="mod-comp-prov">
              ${proveedores.map(p => `<option value="${p.id}" ${Number(p.id) === Number(c.proveedor_id) ? "selected" : ""}>${escapeHtml(p.nombre)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label>Fecha Emisión</label>
            <input type="date" id="mod-comp-emision" value="${escapeHtml(String(c.fecha_emision || c.creado_en || "").slice(0, 10))}" />
          </div>
          <div class="form-group">
            <label>Fecha Vencimiento</label>
            <input type="date" id="mod-comp-vence" value="${escapeHtml(String(c.fecha_vencimiento || "").slice(0, 10))}" />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label>Total Compra ($)</label>
            <input type="number" step="0.01" min="0" id="mod-comp-total" value="${Number(c.total_usd || 0)}" required />
          </div>
          <div class="form-group">
            <label>Saldo CxP ($)</label>
            <input type="number" step="0.01" min="0" id="mod-comp-saldo" value="${saldoActual}" required />
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">
          <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar Cambios</button>
        </div>
      </form>
    `);

    document.getElementById("form-mod-compra").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nuevoDoc = document.getElementById("mod-comp-doc").value.trim();
      const nuevoProvId = document.getElementById("mod-comp-prov").value
        ? parseInt(document.getElementById("mod-comp-prov").value, 10)
        : c.proveedor_id;
      const nuevaEmision = document.getElementById("mod-comp-emision").value || c.fecha_emision;
      const nuevoVence = document.getElementById("mod-comp-vence").value || null;
      const nuevoTotal = parseFloat(document.getElementById("mod-comp-total").value) || 0;
      const nuevoSaldo = parseFloat(document.getElementById("mod-comp-saldo").value) || 0;
      const nuevoEstado = nuevoSaldo <= 0 ? "PAGADA" : "PENDIENTE";

      const { error } = await supabaseClient
        .from("compras")
        .update({
          numero_documento: nuevoDoc,
          proveedor_id: nuevoProvId,
          fecha_emision: nuevaEmision,
          fecha_vencimiento: nuevoVence,
          total_usd: nuevoTotal,
          saldo_cxp_usd: nuevoSaldo,
          estado: nuevoEstado,
          modificado_por: AppState.user?.nombre || "",
          modificado_en: new Date().toISOString()
        })
        .eq("id", c.id);

      if (error) return showToast(error.message, "error");
      closeModal();
      showToast("Compra modificada correctamente", "success");
      if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
    });
  },

  async anularCompra(id) {
    if (typeof hasPerm === "function" && !hasPerm("compras", "eliminar") && !hasPerm("compras", "editar")) {
      return showToast("Sin permiso para anular compras", "error");
    }
    const c = (AppState.compras || []).find(x => Number(x.id) === Number(id));
    if (!c) return;

    const docLabel = c.numero_documento || c.id;
    if (!confirm(`¿Anular la compra #${docLabel}? El documento quedará marcado como ANULADA y el saldo CxP en $0,00.`)) {
      return;
    }

    const { error } = await supabaseClient
      .from("compras")
      .update({
        estado: "ANULADA",
        saldo_cxp_usd: 0,
        modificado_por: AppState.user?.nombre || "",
        modificado_en: new Date().toISOString()
      })
      .eq("id", c.id);

    if (error) return showToast(error.message, "error");
    showToast("Compra anulada correctamente", "success");
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  }
};

const ComprasModule = {
  ...ComprasHistorialMixin,

  render(container) {
    container.innerHTML = this.renderHistorialComprasCard();
    this.bindHistorialComprasEvents();
  }
};
