getStockInputMeta(presValue, upeValue) {
    const pres = String(presValue || "unidad").toLowerCase();
    const upe = Math.max(1, Number(upeValue || 1));
    const esEmpaque = pres !== "unidad" && upe > 1;
    const labelTexto = esEmpaque
      ? `Stock Inicial (${pres.charAt(0).toUpperCase() + pres.slice(1)}s)`
      : "Stock Inicial (Unidades)";
    const ayudaTexto = esEmpaque
      ? `Se guarda en BD como: cantidad × ${upe} und/emp.`
      : "Se guarda en BD en unidades";

    return { esEmpaque, upe, labelTexto, ayudaTexto };
  },

  syncStockInputUI() {
    const presEl = document.getElementById("prod-pres");
    const upeEl = document.getElementById("prod-upe");
    const lblEl = document.getElementById("lbl-prod-stock");
    const helpEl = document.getElementById("help-prod-stock");
    if (!presEl || !upeEl || !lblEl) return;

    const meta = this.getStockInputMeta(presEl.value, upeEl.value);
    lblEl.textContent = meta.labelTexto;
    if (helpEl) helpEl.textContent = meta.ayudaTexto;
  },

  renderCatalogo(target) {
    const inversionTotalUsd = AppState.productos.reduce((acc, p) => {
      const empaques = Number(p.stock_unidades || 0) / Math.max(1, Number(p.unidades_por_empaque || 1));
      return acc + empaques * Number(p.costo_compra_usd || 0);
    }, 0);

    const topVendidos = [...AppState.productos]
      .sort((a, b) => Number(b.unidades_vendidas_total || 0) - Number(a.unidades_vendidas_total || 0))
      .slice(0, 3);

    const gananciaPorProd = {};
    AppState.facturasDetalle.forEach(fd => {
      const ganancia = (Number(fd.precio_unitario_usd || 0) - Number(fd.costo_unitario_usd || 0)) * Number(fd.unidades_totales || 0);
      gananciaPorProd[fd.producto_id] = (gananciaPorProd[fd.producto_id] || 0) + ganancia;
    });

    const topRentables = [...AppState.productos]
      .map(p => ({ ...p, gananciaUsd: gananciaPorProd[p.id] || 0 }))
      .sort((a, b) => b.gananciaUsd - a.gananciaUsd)
      .slice(0, 3);

    const catMap = Object.fromEntries(AppState.categorias.map(c => [c.id, c.nombre]));
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));

    target.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Inversión Total en Almacén</div>
          <div class="kpi-value">${fmtUSD(inversionTotalUsd)}</div>
          <div class="kpi-sub">${fmtBs(inversionTotalUsd * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Top 3 Más Vendidos</div>
          <div style="margin-top:6px; font-size:0.84rem;">
            ${topVendidos.length ? topVendidos.map((p, i) => `<div><strong>#${i + 1}</strong> ${escapeHtml(p.nombre)} (${p.unidades_vendidas_total || 0} und)</div>`).join("") : '<span class="muted">Sin ventas aún</span>'}
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Top 3 Más Rentables</div>
          <div style="margin-top:6px; font-size:0.84rem;">
            ${topRentables.length ? topRentables.map((p, i) => `<div><strong>#${i + 1}</strong> ${escapeHtml(p.nombre)} (${fmtUSD(p.gananciaUsd)})</div>`).join("") : '<span class="muted">Sin margen aún</span>'}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Agregar / Editar Producto (SKU)</h3>
        </div>
        <form id="form-producto">
          <input type="hidden" id="prod-id" />
          <div class="grid-4">
            <div class="form-group">
              <label>Código SKU</label>
              <input type="text" id="prod-sku" required />
            </div>
            <div class="form-group">
              <label>Nombre del Producto</label>
              <input type="text" id="prod-nombre" required />
            </div>
            <div class="form-group">
              <label>Categoría</label>
              <select id="prod-cat">
                <option value="">-- Sin categoría --</option>
                ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Proveedor Principal</label>
              <select id="prod-prov">
                <option value="">-- Sin proveedor --</option>
                ${AppState.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label>Presentación</label>
              <select id="prod-pres">
                <option value="caja">Caja</option>
                <option value="bulto">Bulto</option>
                <option value="fardo">Fardo</option>
                <option value="unidad">Unidad</option>
              </select>
            </div>
            <div class="form-group">
              <label>Unidades por Presentación</label>
              <input type="number" min="1" id="prod-upe" value="24" required />
            </div>
            <div class="form-group">
              <label id="lbl-prod-stock">Stock Inicial (Cajas)</label>
              <input type="number" step="any" min="0" id="prod-stock" value="0" />
              <small id="help-prod-stock" class="muted" style="font-size:0.74rem;">Se guarda en BD como: cantidad × 24 und/emp.</small>
            </div>
            <div class="form-group">
              <label>URL Imagen Miniatura</label>
              <input type="text" id="prod-img" placeholder="https://..." />
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label>Precio Compra ($ / emp.)</label>
              <input type="number" step="0.0001" min="0" id="prod-pcompra" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Normal ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pnormal" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Mayorista ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pmay" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Distribuidor ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pdist" value="0" required />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="checkbox-inline">
                <input type="checkbox" id="prod-lleva-cas" />
                ¿Lleva envase / casillero retornable en préstamo?
              </label>
            </div>
            <div class="form-group">
              <label>Tipo de Casillero Asignado</label>
              <select id="prod-tipo-cas">
                <option value="">-- Ninguno --</option>
                ${AppState.tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
              </select>
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary">Guardar SKU</button>
            <button type="button" class="btn btn-outline" id="btn-reset-prod">Limpiar</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Historial y Catálogo de Productos</h3>
          <button type="button" class="btn btn-accent btn-sm" id="btn-print-pricelist">🖨️ Imprimir Lista de Precios</button>
        </div>
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Buscar SKU o Nombre</label>
            <input type="text" id="flt-prod-q" placeholder="SKU o nombre..." />
          </div>
          <div class="form-group">
            <label>Categoría</label>
            <select id="flt-prod-cat">
              <option value="">Todas</option>
              ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tipo de Envase / Casillero</label>
            <select id="flt-prod-cas">
              <option value="">Todos</option>
              <option value="con_casillero">Con casillero retornable</option>
              <option value="sin_casillero">Sin casillero</option>
            </select>
          </div>
          <div class="form-group">
            <label>Estado</label>
            <select id="flt-prod-est">
              <option value="">Todos</option>
              <option value="activo">Activo (ON)</option>
              <option value="inactivo">Inactivo (OFF)</option>
            </select>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Img</th>
                <th>SKU / Producto</th>
                <th>Categoría</th>
                <th>Precios ($)</th>
                <th>Stock</th>
                <th>Casillero</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tbody-productos">
              ${this.renderProdRows(AppState.productos, catMap, casMap)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindCatalogoEvents(catMap, casMap);
    this.syncStockInputUI();
  },

  bindCatalogoEvents(catMap, casMap) {
    document.getElementById("btn-print-pricelist").addEventListener("click", () => {
      this.openPrintPriceListModal();
    });

    document.getElementById("prod-pres").addEventListener("change", () => this.syncStockInputUI());
    document.getElementById("prod-upe").addEventListener("input", () => this.syncStockInputUI());

    const filterFn = () => {
      const q = document.getElementById("flt-prod-q").value.trim().toLowerCase();
      const cat = document.getElementById("flt-prod-cat").value;
      const cas = document.getElementById("flt-prod-cas").value;
      const est = document.getElementById("flt-prod-est").value;

      const filtered = AppState.productos.filter(p => {
        const mQ = !q || p.sku.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q);
        const mCat = !cat || String(p.categoria_id) === cat;
        const mCas =
          !cas ||
          (cas === "con_casillero" && p.lleva_casillero) ||
          (cas === "sin_casillero" && !p.lleva_casillero);
        const mEst = !est || (est === "activo" && p.activo) || (est === "inactivo" && !p.activo);
        return mQ && mCat && mCas && mEst;
      });

      document.getElementById("tbody-productos").innerHTML = this.renderProdRows(filtered, catMap, casMap);
    };

    ["flt-prod-q", "flt-prod-cat", "flt-prod-cas", "flt-prod-est"].forEach(id => {
      document.getElementById(id).addEventListener("input", filterFn);
      document.getElementById(id).addEventListener("change", filterFn);
    });

    document.getElementById("form-producto").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("prod-id").value;
      if (!id && !hasPerm("productos", "crear")) return showToast("Sin permiso para crear productos", "error");
      if (id && !hasPerm("productos", "editar")) return showToast("Sin permiso para editar productos", "error");

      const pres = document.getElementById("prod-pres").value;
      const upe = Math.max(1, parseInt(document.getElementById("prod-upe").value, 10) || 1);
      const valorIngresado = Math.max(0, parseFloat(document.getElementById("prod-stock").value) || 0);
      const meta = this.getStockInputMeta(pres, upe);
      const stockUnidadesNuevo = Math.round(meta.esEmpaque ? valorIngresado * upe : valorIngresado);

      const llevaCas = document.getElementById("prod-lleva-cas").checked;
      const tipoCasVal = document.getElementById("prod-tipo-cas").value;

      const payload = {
        sku: document.getElementById("prod-sku").value.trim(),
        nombre: document.getElementById("prod-nombre").value.trim(),
        categoria_id: document.getElementById("prod-cat").value ? parseInt(document.getElementById("prod-cat").value, 10) : null,
        proveedor_id: document.getElementById("prod-prov").value ? parseInt(document.getElementById("prod-prov").value, 10) : null,
        presentacion: pres,
        unidades_por_empaque: upe,
        costo_compra_usd: parseFloat(document.getElementById("prod-pcompra").value) || 0,
        precio_normal_usd: parseFloat(document.getElementById("prod-pnormal").value) || 0,
        precio_mayorista_usd: parseFloat(document.getElementById("prod-pmay").value) || 0,
        precio_distribuidor_usd: parseFloat(document.getElementById("prod-pdist").value) || 0,
        lleva_casillero: llevaCas,
        tipo_casillero_id: llevaCas && tipoCasVal ? parseInt(tipoCasVal, 10) : null,
        imagen_url: document.getElementById("prod-img").value.trim() || null
      };

      if (id) {
        const prodIdNum = parseInt(id, 10);
        const prodActual = AppState.productos.find(x => Number(x.id) === prodIdNum);
        const stockAnterior = Number((prodActual && prodActual.stock_unidades) || 0);
        const diferenciaUnd = stockUnidadesNuevo - stockAnterior;

        const { error } = await supabaseClient.from("productos").update({
          ...payload,
          stock_unidades: stockUnidadesNuevo,
          modificado_por: AppState.user.nombre,
          modificado_en: new Date().toISOString()
        }).eq("id", prodIdNum);
        if (error) return showToast(error.message, "error");

        if (diferenciaUnd !== 0) {
          const { error: kardexErr } = await supabaseClient.from("kardex_productos").insert([{
            producto_id: prodIdNum,
            tipo_movimiento: "AJUSTE_STOCK",
            referencia: "EDICION SKU",
            cantidad_unidades: diferenciaUnd,
            stock_resultante: stockUnidadesNuevo,
            costo_unitario_usd: payload.costo_compra_usd,
            usuario_nombre: AppState.user.nombre
          }]);
          if (kardexErr) showToast(`Producto actualizado, pero falló el kárdex: ${kardexErr.message}`, "warning");
        }

        showToast("Producto y stock actualizados", "success");
      } else {
        const { data, error } = await supabaseClient.from("productos").insert([{
          ...payload,
          stock_unidades: stockUnidadesNuevo,
          creado_por: AppState.user.nombre
        }]).select().single();
        if (error) return showToast(error.message, "error");

        if (stockUnidadesNuevo > 0) {
          await supabaseClient.from("kardex_productos").insert([{
            producto_id: data.id,
            tipo_movimiento: "AJUSTE_INICIAL",
            referencia: "ALTA SKU",
            cantidad_unidades: stockUnidadesNuevo,
            stock_resultante: stockUnidadesNuevo,
            costo_unitario_usd: payload.costo_compra_usd,
            usuario_nombre: AppState.user.nombre
          }]);
        }
        showToast("SKU creado en SQL", "success");
      }

      await App.reloadAll();
    });

    document.getElementById("btn-reset-prod").addEventListener("click", () => {
      document.getElementById("prod-id").value = "";
      document.getElementById("form-producto").reset();
      this.syncStockInputUI();
    });
  },

  editProd(id) {
    const p = AppState.productos.find(x => x.id === id);
    if (!p) return;
    const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
    const stockUnd = Number(p.stock_unidades || 0);
    const meta = this.getStockInputMeta(p.presentacion, upe);
    const valorEnPresentacion = meta.esEmpaque
      ? Number((stockUnd / upe).toFixed(4))
      : stockUnd;

    document.getElementById("prod-id").value = p.id;
    document.getElementById("prod-sku").value = p.sku;
    document.getElementById("prod-nombre").value = p.nombre;
    document.getElementById("prod-cat").value = p.categoria_id || "";
    document.getElementById("prod-prov").value = p.proveedor_id || "";
    document.getElementById("prod-pres").value = p.presentacion;
    document.getElementById("prod-upe").value = upe;
    document.getElementById("prod-stock").value = valorEnPresentacion;
    document.getElementById("prod-img").value = p.imagen_url || "";
    document.getElementById("prod-pcompra").value = p.costo_compra_usd;
    document.getElementById("prod-pnormal").value = p.precio_normal_usd;
    document.getElementById("prod-pmay").value = p.precio_mayorista_usd;
    document.getElementById("prod-pdist").value = p.precio_distribuidor_usd;
    document.getElementById("prod-lleva-cas").checked = Boolean(p.lleva_casillero);
    document.getElementById("prod-tipo-cas").value = p.tipo_casillero_id || "";

    this.syncStockInputUI();
    window.scrollTo({ top: 0, behavior: "smooth" });
  },
```[cite: 10]

Con esto, si el producto está en **caja** con `24` unidades por caja y colocas `3` en el campo de stock, se guardan `72` unidades (`stock_unidades = 72`), al volver a editarlo aparece `3` cajas, y al cambiarlo (por ejemplo a `5` cajas) actualiza el stock en BD y deja registrado el ajuste en el historial[cite: 10].
