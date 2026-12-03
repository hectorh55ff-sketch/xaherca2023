const ConsolidacionModule = {
  render(container) {
    const sinConsolidar = AppState.facturas.filter(f => !f.consolidacion_id);
    const cliMap = Object.fromEntries(AppState.clientes.map(c => [c.id, c]));
    const prodMap = Object.fromEntries(AppState.productos.map(p => [p.id, p]));

    // Recomendaciones operativas automáticas
    const recomendaciones = [];
    if (sinConsolidar.length >= 3) {
      recomendaciones.push(`Tienes ${sinConsolidar.length} facturas listas sin camión asignado: agrupa las de misma zona/ruta para reducir kilómetros en vacío.`);
    }
    const sinCasilleros = AppState.tiposCasillero.filter(t => ProductosModule.getCasilleroBalance(t.id).disponible <= 10);
    if (sinCasilleros.length) {
      recomendaciones.push(`Revisa disponibilidad de envases antes de despachar: ${sinCasilleros.map(x => x.nombre).join(", ")} tienen baja disponibilidad.`);
    }
    if (!recomendaciones.length) {
      recomendaciones.push("Carga bajo control: verifica que los casilleros cargados coincidan con los envases vacíos retirados en ruta.");
    }

    container.innerHTML = `
      <div class="alert-box alert-info">
        <strong>Recomendaciones de Despacho:</strong>
        <ul style="margin-left:18px; margin-top:6px;">
          ${recomendaciones.map(r => `<li>${escapeHtml(r)}</li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Consolidar Facturas en Camión</h3>
        </div>
        <form id="form-consolidacion">
          <div class="grid-3">
            <div class="form-group">
              <label>Vehículo / Camión (Placa y Modelo)</label>
              <input type="text" id="cons-vehiculo" placeholder="Ej: Ford Cargo 815 - ABC123" required />
            </div>
            <div class="form-group">
              <label>Chofer</label>
              <input type="text" id="cons-chofer" placeholder="Nombre del chofer" required />
            </div>
            <div class="form-group">
              <label>Zona / Ruta</label>
              <input type="text" id="cons-zona" placeholder="Ej: Zona Sur / Oeste" />
            </div>
          </div>

          <div class="form-group">
            <label>Seleccionar Facturas a Consolidar</label>
            <div class="table-responsive" style="max-height:240px;">
              <table>
                <thead>
                  <tr>
                    <th>Sel.</th>
                    <th>Factura</th>
                    <th>Cliente</th>
                    <th>Zona</th>
                    <th>Total $</th>
                  </tr>
                </thead>
                <tbody>
                  ${sinConsolidar.length ? sinConsolidar.map(f => {
                    const cli = cliMap[f.cliente_id] || {};
                    return `
                      <tr>
                        <td><input type="checkbox" class="cons-fac-chk" value="${f.id}" /></td>
                        <td><strong>${escapeHtml(f.numero_factura)}</strong></td>
                        <td>${escapeHtml(cli.razon_social || "-")}</td>
                        <td>${escapeHtml(cli.zona_ruta || "-")}</td>
                        <td>${fmtUSD(f.total_usd)}</td>
                      </tr>
                    `;
                  }).join("") : `<tr><td colspan="5" class="text-center muted">No hay facturas pendientes de consolidar.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          <button type="submit" class="btn btn-primary">Generar Consolidación de Carga</button>
        </form>
      </div>

      <!-- CONSOLIDACIONES CREADAS Y MANIFIESTO POR CLIENTE / SKU -->
      <div class="card">
        <div class="card-header">
          <h3>Cargas Consolidadas (Total Clientes y Total SKUs)</h3>
        </div>
        <div class="grid-2" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Filtrar por Chofer o Vehículo</label>
            <input type="text" id="flt-cons-q" placeholder="Chofer o camión..." />
          </div>
          <div class="form-group">
            <label>Estado</label>
            <select id="flt-cons-est">
              <option value="">Todos</option>
              <option value="ABIERTA">ABIERTA</option>
              <option value="DESPACHADA">DESPACHADA</option>
            </select>
          </div>
        </div>

        <div id="lista-consolidaciones">
          ${this.renderConsolidacionesList(AppState.consolidaciones, cliMap, prodMap)}
        </div>
      </div>
    `;

    this.bindEvents(cliMap, prodMap);
  },

  renderConsolidacionesList(list, cliMap, prodMap) {
    if (!list.length) return `<p class="muted">No hay consolidaciones registradas.</p>`;

    return list.map(c => {
      const facs = AppState.facturas.filter(f => f.consolidacion_id === c.id);
      const clientesUnicos = new Set(facs.map(f => f.cliente_id));
      const totalClientes = clientesUnicos.size;

      const skuTotals = {};
      facs.forEach(f => {
        AppState.facturasDetalle.filter(fd => fd.factura_id === f.id).forEach(fd => {
          if (!skuTotals[fd.producto_id]) {
            skuTotals[fd.producto_id] = { unidades: 0, casilleros: 0 };
          }
          skuTotals[fd.producto_id].unidades += Number(fd.unidades_totales || 0);
          skuTotals[fd.producto_id].casilleros += Number(fd.cantidad_casilleros || 0);
        });
      });

      const skuRows = Object.entries(skuTotals).map(([pid, st]) => {
        const p = prodMap[pid] || {};
        const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
        const emp = (st.unidades / upe).toFixed(2);
        return `
          <tr>
            <td><strong>${escapeHtml(p.sku || "")}</strong> — ${escapeHtml(p.nombre || "Producto")}</td>
            <td><strong>${st.unidades} und</strong> (${emp} ${escapeHtml(p.presentacion || "emp")})</td>
            <td>${st.casilleros > 0 ? `${st.casilleros} casilleros` : "-"}</td>
          </tr>
        `;
      }).join("");

      return `
        <div class="card" style="background:var(--bg-subtle);">
          <div class="card-header">
            <div>
              <strong>${escapeHtml(c.codigo)}</strong> — ${escapeHtml(c.vehiculo)} | Chofer: <strong>${escapeHtml(c.chofer)}</strong>
            </div>
            <div>
              <span class="badge badge-info">Clientes a despachar: ${totalClientes}</span>
              <span class="badge ${c.estado === "DESPACHADA" ? "badge-success" : "badge-warning"}">${escapeHtml(c.estado)}</span>
              ${c.estado !== "DESPACHADA" ? `<button class="btn btn-success btn-sm" onclick="ConsolidacionModule.marcarDespachada(${c.id})">Marcar Despachada</button>` : ""}
            </div>
          </div>
          <div style="font-size:0.84rem; margin-bottom:8px;">
            <strong>Facturas incluidas:</strong> ${facs.map(f => `${f.numero_factura} (${escapeHtml((cliMap[f.cliente_id] || {}).razon_social || "")})`).join(", ") || "Ninguna"}
          </div>
          <div class="table-responsive">
            <table>
              <thead><tr><th>SKU a Despachar</th><th>Cantidad Total</th><th>Casilleros</th></tr></thead>
              <tbody>${skuRows || `<tr><td colspan="3" class="text-center muted">Sin SKUs</td></tr>`}</tbody>
            </table>
          </div>
        </div>
      `;
    }).join("");
  },

  bindEvents(cliMap, prodMap) {
    document.getElementById("form-consolidacion").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("consolidacion", "crear")) return showToast("Sin permiso para consolidar carga", "error");

      const selectedIds = Array.from(document.querySelectorAll(".cons-fac-chk:checked")).map(x => parseInt(x.value, 10));
      if (!selectedIds.length) return showToast("Selecciona al menos una factura", "error");

      const codigo = `CONS-${Date.now().toString().slice(-6)}`;
      const { data: cons, error } = await supabaseClient.from("consolidaciones_carga").insert([{
        codigo,
        vehiculo: document.getElementById("cons-vehiculo").value.trim(),
        chofer: document.getElementById("cons-chofer").value.trim(),
        zona_referencia: document.getElementById("cons-zona").value.trim(),
        estado: "ABIERTA",
        creado_por: AppState.user.nombre
      }]).select().single();

      if (error) return showToast(error.message, "error");

      for (const fid of selectedIds) {
        await supabaseClient.from("facturas").update({ consolidacion_id: cons.id }).eq("id", fid);
      }

      showToast(`Consolidación ${codigo} creada`, "success");
      await App.reloadAll();
    });

    const filterCons = () => {
      const q = document.getElementById("flt-cons-q").value.trim().toLowerCase();
      const est = document.getElementById("flt-cons-est").value;
      const filtered = AppState.consolidaciones.filter(c =>
        (!q || c.chofer.toLowerCase().includes(q) || c.vehiculo.toLowerCase().includes(q)) &&
        (!est || c.estado === est)
      );
      document.getElementById("lista-consolidaciones").innerHTML = this.renderConsolidacionesList(filtered, cliMap, prodMap);
    };

    document.getElementById("flt-cons-q").addEventListener("input", filterCons);
    document.getElementById("flt-cons-est").addEventListener("change", filterCons);
  },

  async marcarDespachada(id) {
    const { error } = await supabaseClient.from("consolidaciones_carga").update({ estado: "DESPACHADA" }).eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("Carga marcada como DESPACHADA", "success");
    await App.reloadAll();
  }
};
