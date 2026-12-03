const ComprasModule = {
  items: [],

  render(container) {
    const totalCxP = AppState.compras.reduce((acc, c) => acc + Number(c.saldo_pendiente_usd || 0), 0);
    const provMap = Object.fromEntries(AppState.proveedores.map(p => [p.id, p.nombre]));

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Cuentas por Pagar (USD)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalCxP)}</div>
          <div class="kpi-sub">${fmtBs(totalCxP * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Compras Registradas</div>
          <div class="kpi-value">${AppState.compras.length}</div>
          <div class="kpi-sub">En base de datos</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Nueva Compra e Ingreso de Inventario</h3>
          <button type="button" class="btn btn-accent btn-sm" id="btn-quick-sku">+ Agregar SKU Nuevo</button>
        </div>

        <form id="form-compra">
          <div class="grid-4">
            <div class="form-group">
              <label>N° Factura / Control Proveedor</label>
              <input type="text" id="comp-doc" required />
            </div>
            <div class="form-group">
              <label>Proveedor</label>
              <select id="comp-prov" required>
                <option value="">-- Seleccione --</option>
                ${AppState.proveedores.map(p => `<option value="${p.id}" data-dias="${p.dias_credito}">${escapeHtml(p.nombre)} (${p.dias_credito}d)</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Fecha Emisión</label>
              <input type="date" id="comp-fecha" value="${new Date().toISOString().slice(0, 10)}" required />
            </div>
            <div class="form-group">
              <label>Días de Crédito</label>
              <input type="number" min="0" id="comp-dias" value="0" />
            </div>
          </div>

          <div class="card" style="background:var(--bg-subtle); margin-top:8px;">
            <div class="grid-4">
              <div class="form-group">
                <label>Producto (SKU)</label>
                <select id="comp-prod">
                  <option value="">-- Seleccionar SKU --</option>
                  ${AppState.productos.map(p => `<option value="${p.id}">${escapeHtml(p.sku)} — ${escapeHtml(p.nombre)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Cantidad</label>
                <input type="number" step="0.01" min="0.01" id="comp-cant" value="1" />
              </div>
              <div class="form-group">
                <label>Casilleros a deber Prov.</label>
                <input type="number" min="0" id="comp-cas-cant" value="0" />
              </div>
              <div class="form-group">
                <label>Precio Compra ($)</label>
                <input type="number" step="0.0001" min="0" id="comp-pcompra" value="0" />
              </div>
            </div>
            <div class="grid-4">
              <div class="form-group">
                <label>Precio Venta Normal ($)</label>
                <input type="number" step="0.0001" min="0" id="comp-pventa" value="0" />
              </div>
              <div class="form-group">
                <label>Precio Mayorista ($)</label>
                <input type="number" step="0.0001" min="0" id="comp-pmay" value="0" />
              </div>
              <div class="form-group">
                <label>Precio Distribuidor ($)</label>
                <input type="number" step="0.0001" min="0" id="comp-pdist" value="0" />
              </div>
              <div class="form-group" style="display:flex; align-items:flex-end;">
                <button type="button" class="btn btn-primary full-width" id="btn-add-comp-item">+ Añadir al Detalle</button>
              </div>
            </div>
          </div>

          <div class="table-responsive" style="margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Producto</th>
                  <th>Cant.</th>
                  <th>Unidades</th>
                  <th>Casilleros</th>
                  <th>Costo $</th>
                  <th>Subtotal $</th>
                  <th>Quitar</th>
                </tr>
              </thead>
              <tbody id="tbody-comp-items">
                ${this.renderCompItems()}
              </tbody>
            </table>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div><strong>Total Compra:</strong> <span id="comp-total-label" style="font-size:1.15rem; color:var(--primary);">${fmtUSD(this.getCompTotal())}</span></div>
            <button type="submit" class="btn btn-success">Registrar Compra y Actualizar Stock</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Historial de Compras y Cuentas por Pagar</h3>
        </div>
        <div class="grid-3" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Filtrar por Proveedor</label>
            <select id="flt-comp-prov">
              <option value="">Todos</option>
              ${AppState.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Estado de Cuenta por Pagar</label>
            <select id="flt-comp-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente por pagar</option>
              <option value="PAGADA">Pagada</option>
            </select>
          </div>
          <div class="form-group">
            <label>N° Documento</label>
            <input type="text" id="flt-comp-doc" placeholder="Buscar factura..." />
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Documento</th>
                <th>Proveedor</th>
                <th>Emisión / Vence</th>
                <th>Total $</th>
                <th>Saldo CxP $</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody id="tbody-compras-hist">
              ${this.renderComprasRows(AppState.compras, provMap)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents(provMap);
  },

  getCompTotal() {
    return this.items.reduce((acc, i) => acc + Number(i.subtotal_usd || 0), 0);
  },

  renderCompItems() {
    if (!this.items.length) {
      return `<tr><td colspan="8" class="text-center muted">Agrega productos a la compra.</td></tr>`;
    }
    return this.items.map((it, idx) => `
      <tr>
        <td>${escapeHtml(it.sku)}</td>
        <td>${escapeHtml(it.nombre)}</td>
        <td>${it.cantidad}</td>
        <td>${it.unidades_totales} und</td>
        <td>${it.cantidad_casilleros > 0 ? `${it.cantidad_casilleros} cas.` : "-"}</td>
        <td>${fmtUSD(it.costo_unitario_usd)}</td>
        <td><strong>${fmtUSD(it.subtotal_usd)}</strong></td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="ComprasModule.removeItem(${idx})">✕</button></td>
      </tr>
    `).join("");
  },

  removeItem(idx) {
    this.items.splice(idx, 1);
    document.getElementById("tbody-comp-items").innerHTML = this.renderCompItems();
    document.getElementById("comp-total-label").textContent = fmtUSD(this.getCompTotal());
  },

  renderComprasRows(list, provMap) {
    if (!list.length) return `<tr><td colspan="6" class="text-center muted">Sin compras registradas.</td></tr>`;
    return list.map(c => `
      <tr>
        <td><strong>${escapeHtml(c.numero_documento)}</strong></td>
        <td>${escapeHtml(provMap[c.proveedor_id] || "-")}</td>
        <td>${fmtFecha(c.fecha_emision)} → <strong>${fmtFecha(c.fecha_vencimiento)}</strong> (${c.dias_credito}d)</td>
        <td>${fmtUSD(c.total_usd)}</td>
        <td><strong>${fmtUSD(c.saldo_pendiente_usd)}</strong></td>
        <td><span class="badge ${c.estado === "PAGADA" ? "badge-success" : "badge-warning"}">${escapeHtml(c.estado)}</span></td>
      </tr>
    `).join("");
  },

  bindEvents(provMap) {
    const syncCasDefault = () => {
      const prod = AppState.productos.find(x => x.id === parseInt(document.getElementById("comp-prod").value, 10));
      const cant = parseFloat(document.getElementById("comp-cant").value) || 0;
      const casInput = document.getElementById("comp-cas-cant");
      if (prod && prod.lleva_casillero && prod.tipo_casillero_id) {
        casInput.value = Math.round(cant);
      } else {
        casInput.value = 0;
      }
    };

    document.getElementById("comp-prov").addEventListener("change", (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.dataset.dias) {
        document.getElementById("comp-dias").value = opt.dataset.dias;
      }
    });

    document.getElementById("comp-prod").addEventListener("change", (e) => {
      const p = AppState.productos.find(x => x.id === parseInt(e.target.value, 10));
      if (!p) return;
      document.getElementById("comp-pcompra").value = p.costo_compra_usd;
      document.getElementById("comp-pventa").value = p.precio_normal_usd;
      document.getElementById("comp-pmay").value = p.precio_mayorista_usd;
      document.getElementById("comp-pdist").value = p.precio_distribuidor_usd;
      syncCasDefault();
    });

    document.getElementById("comp-cant").addEventListener("input", syncCasDefault);

    document.getElementById("btn-add-comp-item").addEventListener("click", () => {
      const prodId = parseInt(document.getElementById("comp-prod").value, 10);
      const prod = AppState.productos.find(x => x.id === prodId);
      if (!prod) return showToast("Selecciona un SKU", "error");

      const cant = parseFloat(document.getElementById("comp-cant").value) || 0;
      const costo = parseFloat(document.getElementById("comp-pcompra").value) || 0;
      const casCant = parseInt(document.getElementById("comp-cas-cant").value, 10) || 0;
      if (cant <= 0) return showToast("Cantidad inválida", "error");

      const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));
      const unidadesTotales = Math.round(cant * upe);
      const subtotal = Number((cant * costo).toFixed(2));
      const aplicaCas = Boolean(prod.lleva_casillero && prod.tipo_casillero_id && casCant > 0);

      this.items.push({
        producto_id: prod.id,
        sku: prod.sku,
        nombre: prod.nombre,
        cantidad: cant,
        unidades_totales: unidadesTotales,
        costo_unitario_usd: costo,
        precio_normal_usd: parseFloat(document.getElementById("comp-pventa").value) || prod.precio_normal_usd,
        precio_mayorista_usd: parseFloat(document.getElementById("comp-pmay").value) || prod.precio_mayorista_usd,
        precio_distribuidor_usd: parseFloat(document.getElementById("comp-pdist").value) || prod.precio_distribuidor_usd,
        subtotal_usd: subtotal,
        lleva_casillero: aplicaCas,
        tipo_casillero_id: aplicaCas ? prod.tipo_casillero_id : null,
        cantidad_casilleros: aplicaCas ? casCant : 0
      });

      document.getElementById("tbody-comp-items").innerHTML = this.renderCompItems();
      document.getElementById("comp-total-label").textContent = fmtUSD(this.getCompTotal());
    });

    document.getElementById("btn-quick-sku").addEventListener("click", () => {
      const provSeleccionado = document.getElementById("comp-prov").value || "";

      openModal("Crear SKU Rápido durante Compra", `
        <form id="form-quick-sku">
          <div class="grid-2">
            <div class="form-group"><label>SKU</label><input type="text" id="qsku-cod" required /></div>
            <div class="form-group"><label>Nombre</label><input type="text" id="qsku-nom" required /></div>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label>Categoría</label>
              <select id="qsku-cat">
                <option value="">-- Sin categoría --</option>
                ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Proveedor</label>
              <select id="qsku-prov">
                <option value="">-- Sin proveedor --</option>
                ${AppState.proveedores.map(p => `<option value="${p.id}" ${String(p.id) === String(provSeleccionado) ? "selected" : ""}>${escapeHtml(p.nombre)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="grid-3">
            <div class="form-group"><label>Presentación</label>
              <select id="qsku-pres"><option value="caja">Caja</option><option value="bulto">Bulto</option><option value="fardo">Fardo</option><option value="unidad">Unidad</option></select>
            </div>
            <div class="form-group"><label>Unid./Empaque</label><input type="number" min="1" id="qsku-upe" value="24" required /></div>
            <div class="form-group"><label>Costo Compra $</label><input type="number" step="0.0001" id="qsku-costo" value="10" required /></div>
          </div>
          <div class="grid-3">
            <div class="form-group"><label>Venta Normal $</label><input type="number" step="0.0001" id="qsku-norm" value="14" required /></div>
            <div class="form-group"><label>Venta Mayorista $</label><input type="number" step="0.0001" id="qsku-may" value="13" required /></div>
            <div class="form-group"><label>Venta Distribuidor $</label><input type="number" step="0.0001" id="qsku-dist" value="12" required /></div>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="checkbox-inline">
                <input type="checkbox" id="qsku-lleva-cas" />
                ¿Lleva envase / casillero retornable?
              </label>
            </div>
            <div class="form-group">
              <label>Tipo de Casillero</label>
              <select id="qsku-tipo-cas">
                <option value="">-- Ninguno --</option>
                ${AppState.tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>URL Imagen Miniatura</label>
            <input type="text" id="qsku-img" placeholder="https://..." />
          </div>
          <button type="submit" class="btn btn-primary">Guardar SKU y Seleccionar</button>
        </form>
      `);

      document.getElementById("form-quick-sku").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const llevaCas = document.getElementById("qsku-lleva-cas").checked;
        const tipoCasVal = document.getElementById("qsku-tipo-cas").value;
        const catVal = document.getElementById("qsku-cat").value;
        const provVal = document.getElementById("qsku-prov").value;

        const { data, error } = await supabaseClient.from("productos").insert([{
          sku: document.getElementById("qsku-cod").value.trim(),
          nombre: document.getElementById("qsku-nom").value.trim(),
          categoria_id: catVal ? parseInt(catVal, 10) : null,
          proveedor_id: provVal ? parseInt(provVal, 10) : null,
          presentacion: document.getElementById("qsku-pres").value,
          unidades_por_empaque: Math.max(1, parseInt(document.getElementById("qsku-upe").value, 10) || 1),
          costo_compra_usd: parseFloat(document.getElementById("qsku-costo").value) || 0,
          precio_normal_usd: parseFloat(document.getElementById("qsku-norm").value) || 0,
          precio_mayorista_usd: parseFloat(document.getElementById("qsku-may").value) || 0,
          precio_distribuidor_usd: parseFloat(document.getElementById("qsku-dist").value) || 0,
          lleva_casillero: llevaCas,
          tipo_casillero_id: llevaCas && tipoCasVal ? parseInt(tipoCasVal, 10) : null,
          imagen_url: document.getElementById("qsku-img").value.trim() || null,
          stock_unidades: 0,
          creado_por: AppState.user.nombre
        }]).select().single();

        if (error) return showToast(error.message, "error");
        closeModal();
        showToast("SKU creado con toda su información", "success");
        await App.reloadAll();
        const sel = document.getElementById("comp-prod");
        if (sel) {
          sel.value = data.id;
          sel.dispatchEvent(new Event("change"));
        }
      });
    });

    document.getElementById("form-compra").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("compras", "crear")) return showToast("Sin permiso para registrar compras", "error");
      if (!this.items.length) return showToast("Agrega al menos un producto", "error");

      const numDoc = document.getElementById("comp-doc").value.trim();
      const provId = parseInt(document.getElementById("comp-prov").value, 10);
      const fechaEmision = document.getElementById("comp-fecha").value;
      const diasCred = parseInt(document.getElementById("comp-dias").value, 10) || 0;
      const venc = new Date(fechaEmision + "T12:00:00");
      venc.setDate(venc.getDate() + diasCred);
      const fechaVenc = venc.toISOString().slice(0, 10);
      const totalUsd = Number(this.getCompTotal().toFixed(2));
      const tasa = DB.getTasaPorFecha(fechaEmision);

      const { data: compra, error } = await supabaseClient.from("compras").insert([{
        numero_documento: numDoc,
        proveedor_id: provId,
        fecha_emision: fechaEmision,
        dias_credito: diasCred,
        fecha_vencimiento: fechaVenc,
        tasa_cambio: tasa,
        total_usd: totalUsd,
        saldo_pendiente_usd: totalUsd,
        estado: "PENDIENTE",
        creado_por: AppState.user.nombre
      }]).select().single();

      if (error) return showToast(error.message, "error");

      const acumuladosPorCasillero = {};

      for (const it of this.items) {
        await supabaseClient.from("compras_detalle").insert([{
          compra_id: compra.id,
          producto_id: it.producto_id,
          modo_ingreso: "empaque",
          cantidad_ingresada: it.cantidad,
          unidades_totales: it.unidades_totales,
          costo_unitario_usd: it.costo_unitario_usd,
          subtotal_usd: it.subtotal_usd
        }]);

        const prodActual = AppState.productos.find(p => p.id === it.producto_id);
        const nuevoStock = Number(prodActual.stock_unidades || 0) + Number(it.unidades_totales || 0);

        await supabaseClient.from("productos").update({
          stock_unidades: nuevoStock,
          costo_compra_usd: it.costo_unitario_usd,
          precio_normal_usd: it.precio_normal_usd,
          precio_mayorista_usd: it.precio_mayorista_usd,
          precio_distribuidor_usd: it.precio_distribuidor_usd,
          modificado_por: AppState.user.nombre,
          modificado_en: new Date().toISOString()
        }).eq("id", it.producto_id);

        await supabaseClient.from("kardex_productos").insert([{
          producto_id: it.producto_id,
          tipo_movimiento: "CARGO_COMPRA",
          referencia: `COMPRA ${compra.numero_documento}`,
          cantidad_unidades: it.unidades_totales,
          stock_resultante: nuevoStock,
          costo_unitario_usd: it.costo_unitario_usd,
          usuario_nombre: AppState.user.nombre
        }]);

        if (it.lleva_casillero && it.tipo_casillero_id && Number(it.cantidad_casilleros || 0) > 0) {
          const tipoCas = AppState.tiposCasillero.find(t => t.id === it.tipo_casillero_id);
          const cantCas = Number(it.cantidad_casilleros);
          const montoBs = Number((cantCas * Number((tipoCas && tipoCas.costo_actual_bs) || 0)).toFixed(2));

          await supabaseClient.from("movimientos_casilleros").insert([{
            tipo_casillero_id: it.tipo_casillero_id,
            entidad: "PROVEEDOR",
            proveedor_id: provId,
            compra_id: compra.id,
            tipo_movimiento: "DEUDA_COMPRA",
            cantidad: cantCas,
            monto_bs: montoBs,
            referencia: `COMPRA ${numDoc}`,
            usuario_nombre: AppState.user.nombre
          }]);

          acumuladosPorCasillero[it.tipo_casillero_id] = (acumuladosPorCasillero[it.tipo_casillero_id] || 0) + cantCas;
        }
      }

      for (const [tipoIdStr, cantSumada] of Object.entries(acumuladosPorCasillero)) {
        const tipoId = parseInt(tipoIdStr, 10);
        const tipoCas = AppState.tiposCasillero.find(t => t.id === tipoId);
        if (tipoCas) {
          await supabaseClient.from("tipos_casillero").update({
            stock_almacen_vacios: Number(tipoCas.stock_almacen_vacios || 0) + cantSumada
          }).eq("id", tipoId);
        }
      }

      this.items = [];
      showToast("Compra registrada, inventario, almacén y deuda de casilleros actualizados", "success");
      await App.reloadAll();
    });

    const filterCompras = () => {
      const p = document.getElementById("flt-comp-prov").value;
      const est = document.getElementById("flt-comp-est").value;
      const doc = document.getElementById("flt-comp-doc").value.trim().toLowerCase();
      const rows = AppState.compras.filter(c =>
        (!p || String(c.proveedor_id) === p) &&
        (!est || c.estado === est) &&
        (!doc || c.numero_documento.toLowerCase().includes(doc))
      );
      document.getElementById("tbody-compras-hist").innerHTML = this.renderComprasRows(rows, provMap);
    };

    ["flt-comp-prov", "flt-comp-est", "flt-comp-doc"].forEach(id => {
      document.getElementById(id).addEventListener("input", filterCompras);
      document.getElementById(id).addEventListener("change", filterCompras);
    });
  }
};
