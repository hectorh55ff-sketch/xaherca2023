const CobranzaModule = {
  render(container) {
    const totalCobradoUsd = AppState.cobranzas.reduce((a, b) => a + Number(b.monto_usd || 0), 0);
    const totalPagadoProvUsd = AppState.pagosProveedores.reduce((a, b) => a + Number(b.monto_usd || 0), 0);
    const cliMap = Object.fromEntries(AppState.clientes.map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries(AppState.proveedores.map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t]));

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
              <div class="form-group">
                <label>Cliente</label>
                <select id="cob-cli" required>
                  <option value="">-- Seleccione --</option>
                  ${AppState.clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
                </select>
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
              <div class="form-group" id="ccas-entidad-wrap">
                <label>Cliente</label>
                <select id="ccas-cli">
                  <option value="">-- Seleccione --</option>
                  ${AppState.clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="grid-3">
              <div class="form-group">
                <label>Tipo de Casillero</label>
                <select id="ccas-tipo">
                  ${AppState.tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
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
                ${AppState.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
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
          <div class="card-header"><h3>Historial de Cobranzas</h3></div>
          <div class="table-responsive">
            <table>
              <thead><tr><th>Fecha</th><th>Cliente</th><th>Monto</th><th>Equiv. $</th><th>Ref</th></tr></thead>
              <tbody>
                ${AppState.cobranzas.map(c => `
                  <tr>
                    <td>${fmtFecha(c.fecha_pago)}</td>
                    <td>${escapeHtml(cliMap[c.cliente_id] || "-")}</td>
                    <td>${c.moneda === "USD" ? fmtUSD(c.monto_original) : fmtBs(c.monto_original)}</td>
                    <td><strong>${fmtUSD(c.monto_usd)}</strong></td>
                    <td>${escapeHtml(c.referencia || "-")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Historial de Pagos a Proveedores</h3></div>
          <div class="table-responsive">
            <table>
              <thead><tr><th>Fecha</th><th>Proveedor</th><th>Monto</th><th>Equiv. $</th><th>Ref</th></tr></thead>
              <tbody>
                ${AppState.pagosProveedores.map(p => `
                  <tr>
                    <td>${fmtFecha(p.fecha_pago)}</td>
                    <td>${escapeHtml(provMap[p.proveedor_id] || "-")}</td>
                    <td>${p.moneda === "USD" ? fmtUSD(p.monto_original) : fmtBs(p.monto_original)}</td>
                    <td><strong>${fmtUSD(p.monto_usd)}</strong></td>
                    <td>${escapeHtml(p.referencia || "-")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(casMap);
  },

  bindEvents(casMap) {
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

      const cliId = parseInt(document.getElementById("cob-cli").value, 10);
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

      // Abonar a facturas pendientes del cliente más antiguas
      let restante = montoUsd;
      const pendientes = AppState.facturas
        .filter(f => f.cliente_id === cliId && Number(f.saldo_pendiente_usd || 0) > 0)
        .sort((a, b) => a.fecha_emision.localeCompare(b.fecha_emision));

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
      const esCli = e.target.value === "CLIENTE";
      document.getElementById("ccas-entidad-wrap").innerHTML = esCli
        ? `<label>Cliente</label><select id="ccas-cli">${AppState.clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}</select>`
        : `<label>Proveedor</label><select id="ccas-prov">${AppState.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}</select>`;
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

      const cliId = entidad === "CLIENTE" ? parseInt(document.getElementById("ccas-cli").value, 10) : null;
      const provId = entidad === "PROVEEDOR" ? parseInt(document.getElementById("ccas-prov").value, 10) : null;

      const { error } = await supabaseClient.from("movimientos_casilleros").insert([{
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
      }]);

      if (error) return showToast(error.message, "error");

      // Si hubo devolución física de cliente, sumar vacíos al almacén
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
      const comprasPend = AppState.compras
        .filter(c => c.proveedor_id === provId && Number(c.saldo_pendiente_usd || 0) > 0)
        .sort((a, b) => a.fecha_emision.localeCompare(b.fecha_emision));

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
