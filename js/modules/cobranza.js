const CobranzaModule = {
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

  esMovimientoCasilleroAnulado(mov, todosMovs = null) {
    if (!mov) return true;
    const modo = String(mov.tipo_movimiento || "").toUpperCase();
    if (modo === "ANULACION_CANCELACION" || modo.startsWith("ANUL")) return true;
    if (mov.anulado === true || String(mov.estado || "").toUpperCase() === "ANULADO") return true;

    const lista = Array.isArray(todosMovs) ? todosMovs : this.getMovimientosCasilleros();
    const refOrig = String(mov.referencia || "").trim().toUpperCase();
    const cantOrig = Math.abs(Number(mov.cantidad || 0));
    const entidadOrig = String(mov.entidad || (mov.proveedor_id ? "PROVEEDOR" : "CLIENTE")).toUpperCase();
    const tipoCasOrig = Number(mov.tipo_casillero_id || 0);
    const idOrig = mov.id;

    return lista.some(otro => {
      if (!otro || otro === mov) return false;
      const otroModo = String(otro.tipo_movimiento || "").toUpperCase();
      if (otroModo !== "ANULACION_CANCELACION") return false;

      const otroRef = String(otro.referencia || "").trim().toUpperCase();
      const mismaEntidad = String(otro.entidad || (otro.proveedor_id ? "PROVEEDOR" : "CLIENTE")).toUpperCase() === entidadOrig;
      const mismoTipo = Number(otro.tipo_casillero_id || 0) === tipoCasOrig;
      const mismaCant = Math.abs(Number(otro.cantidad || 0)) === cantOrig;

      if (idOrig !== undefined && idOrig !== null && otroRef === `ANUL-${String(idOrig).trim().toUpperCase()}`) {
        return true;
      }
      if (refOrig && otroRef === `ANUL-${refOrig}` && mismaEntidad && mismoTipo && mismaCant) {
        return true;
      }
      return false;
    });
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

  async anularMovimientoCasillero(movId) {
    if (typeof hasPerm === "function" && !hasPerm("cobranza", "registrar")) {
      return showToast("Sin permiso para anular movimientos de casilleros", "error");
    }

    const idNum = parseInt(movId, 10);
    const movs = this.getMovimientosCasilleros();
    const mov = movs.find(m => Number(m.id) === idNum);
    if (!mov) return showToast("No se encontró el movimiento de casillero", "error");

    if (this.esMovimientoCasilleroAnulado(mov, movs)) {
      return showToast("Este movimiento ya fue anulado anteriormente", "warning");
    }

    const cantAbs = Math.abs(Number(mov.cantidad || 0));
    if (!cantAbs) return showToast("Cantidad inválida en el movimiento", "error");

    const entidad = String(mov.entidad || (mov.proveedor_id ? "PROVEEDOR" : "CLIENTE")).toUpperCase();
    const modo = String(mov.tipo_movimiento || "").toUpperCase();
    const tipoObj = (AppState.tiposCasillero || []).find(t => Number(t.id) === Number(mov.tipo_casillero_id));

    const ok = confirm(`¿Anular este movimiento de ${cantAbs} casillero(s) (${modo || "CANCELACIÓN"}, Ref: ${mov.referencia || "-"})? Se registrará un ajuste compensatorio.`);
    if (!ok) return;

    const refOrig = mov.referencia ? String(mov.referencia).trim() : "";
    const { error } = await supabaseClient.from("movimientos_casilleros").insert([{
      tipo_casillero_id: mov.tipo_casillero_id,
      entidad,
      cliente_id: entidad === "CLIENTE" ? mov.cliente_id : null,
      proveedor_id: entidad === "PROVEEDOR" ? mov.proveedor_id : null,
      tipo_movimiento: "ANULACION_CANCELACION",
      cantidad: cantAbs,
      monto_bs: -Math.abs(Number(mov.monto_bs || 0)),
      banco: mov.banco || "",
      referencia: refOrig ? `ANUL-${refOrig}` : `ANUL-${mov.id}`,
      usuario_nombre: (AppState.user && AppState.user.nombre) || "Sistema"
    }]);

    if (error) return showToast(error.message, "error");

    mov.anulado = true;

    if (entidad === "CLIENTE" && modo === "DEVOLUCION_FISICA" && tipoObj) {
      const nuevoStock = Math.max(0, Number(tipoObj.stock_almacen_vacios || 0) - cantAbs);
      await supabaseClient
        .from("tipos_casillero")
        .update({ stock_almacen_vacios: nuevoStock })
        .eq("id", tipoObj.id);
      tipoObj.stock_almacen_vacios = nuevoStock;
    }

    showToast("Movimiento de casilleros anulado y compensado", "success");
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
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [t.id, t]));

    const todosMovsCas = this.getMovimientosCasilleros();
    const movsCas = todosMovsCas.filter(m => {
      const tm = String(m.tipo_movimiento || "").toUpperCase();
      return tm === "DEVOLUCION_FISICA" || tm === "PAGO_BS" || tm === "ANULACION_CANCELACION" || Number(m.cantidad || 0) < 0;
    });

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
                  ${(AppState.clientes || []).map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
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
                  ${(AppState.clientes || []).map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
                </select>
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
          <div class="card-header"><h3>Historial de Cobranzas</h3></div>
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
              <tbody>
                ${(AppState.cobranzas || []).length
                  ? (AppState.cobranzas || []).map(c => `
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
                    `).join("")
                  : `<tr><td colspan="6" class="text-center muted">Sin cobranzas registradas</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Historial de Pagos a Proveedores</h3></div>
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
              <tbody>
                ${(AppState.pagosProveedores || []).length
                  ? (AppState.pagosProveedores || []).map(p => `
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
                    `).join("")
                  : `<tr><td colspan="6" class="text-center muted">Sin pagos a proveedores registrados</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- HISTORIAL DE CANCELACIONES / PAGOS DE CASILLEROS -->
      <div class="card">
        <div class="card-header"><h3>Historial de Cancelaciones y Pagos de Casilleros</h3></div>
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
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              ${movsCas.length
                ? movsCas.map(m => {
                    const tipoNom = casMap[m.tipo_casillero_id]?.nombre || `Casillero #${m.tipo_casillero_id || "-"}`;
                    const modo = String(m.tipo_movimiento || "-").toUpperCase();
                    const esAsientoAnulacion = modo === "ANULACION_CANCELACION" || modo.startsWith("ANUL");
                    const yaAnulado = this.esMovimientoCasilleroAnulado(m, todosMovsCas);
                    const esAnulable = Boolean(m.id) && !esAsientoAnulacion && !yaAnulado && Number(m.cantidad || 0) < 0;

                    let estiloFila = "";
                    let badgeModo = escapeHtml(modo);
                    let celdaAccion = "-";

                    if (esAsientoAnulacion) {
                      estiloFila = "background:#fffbeb; color:#78350f;";
                      badgeModo = `<span style="display:inline-block; padding:2px 7px; border-radius:999px; font-size:0.72rem; font-weight:700; background:#fef3c7; color:#92400e; border:1px solid #fcd34d;">${escapeHtml(modo)}</span>`;
                      celdaAccion = `<span style="font-size:0.75rem; font-weight:600; color:#92400e;">Ajuste / Reverso</span>`;
                    } else if (yaAnulado) {
                      estiloFila = "background:#f8fafc; color:#94a3b8; text-decoration:line-through;";
                      badgeModo = `<span style="display:inline-block; padding:2px 7px; border-radius:999px; font-size:0.72rem; font-weight:700; background:#e2e8f0; color:#475569; text-decoration:none;">${escapeHtml(modo)} · ANULADO</span>`;
                      celdaAccion = `<span style="display:inline-block; padding:2px 8px; border-radius:6px; font-size:0.75rem; font-weight:700; background:#e2e8f0; color:#64748b; border:1px solid #cbd5e1; cursor:not-allowed; user-select:none;" title="Este movimiento ya fue anulado">Anulado</span>`;
                    } else if (esAnulable) {
                      celdaAccion = `<button type="button" class="btn btn-danger btn-sm" onclick="CobranzaModule.anularMovimientoCasillero(${m.id})">Anular</button>`;
                    }

                    return `
                      <tr style="${estiloFila}">
                        <td>${fmtFecha(m.fecha_movimiento || m.created_at || m.fecha_pago)}</td>
                        <td>${escapeHtml(this.getEntidadNombre(m, cliMap, provMap))}</td>
                        <td>${escapeHtml(tipoNom)}</td>
                        <td>${badgeModo}</td>
                        <td><strong>${Number(m.cantidad || 0)}</strong></td>
                        <td>${Number(m.monto_bs || 0) !== 0 ? fmtBs(m.monto_bs) : "-"}</td>
                        <td>${escapeHtml(m.referencia || "-")}</td>
                        <td style="text-decoration:none;">${celdaAccion}</td>
                      </tr>
                    `;
                  }).join("")
                : `<tr><td colspan="8" class="text-center muted">Sin cancelaciones de casilleros registradas</td></tr>`}
            </tbody>
          </table>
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
      const esCli = e.target.value === "CLIENTE";
      document.getElementById("ccas-entidad-wrap").innerHTML = esCli
        ? `<label>Cliente</label><select id="ccas-cli">${(AppState.clientes || []).map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}</select>`
        : `<label>Proveedor</label><select id="ccas-prov">${(AppState.proveedores || []).map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}</select>`;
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
