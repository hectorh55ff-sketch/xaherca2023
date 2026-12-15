const ComprasModule = {
  itemsDraft: [],
  vaciosDraft: [],
  editingCompraId: null,
  prodDropdownOpen: false,

  getLocalDateISO(input = new Date()) {
    if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
      return input.trim();
    }
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  },

  getCompraFechaISO(c) {
    if (!c) return "";
    const raw = c.fecha_emision || c.fecha_compra || c.creado_en || c.created_at || "";
    if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw.trim())) {
      return raw.trim().slice(0, 10);
    }
    return this.getLocalDateISO(raw);
  },

  formatCompraHora(c) {
    if (!c) return "";
    const candidates = [c.creado_en, c.created_at, c.fecha_creacion, c.hora_compra, c.fecha_emision];
    for (const raw of candidates) {
      if (!raw) continue;
      if (typeof raw === "string") {
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) continue;
        const normalized = raw.trim().replace(" ", "T");
        const d = new Date(normalized);
        if (!Number.isNaN(d.getTime())) {
          return d.toLocaleTimeString("es-VE", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
          });
        }
        const timeMatch = raw.match(/T(\d{2}:\d{2})|\s(\d{2}:\d{2})/);
        if (timeMatch) return timeMatch[1] || timeMatch[2];
      }
      if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return raw.toLocaleTimeString("es-VE", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      }
    }
    return "";
  },

  getCompraUsuarioNombre(c) {
    if (!c) return "Usuario";
    const direct =
      c.creado_por ||
      c.usuario_nombre ||
      c.cargado_por ||
      c.vendedor_nombre ||
      c.usuario ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();

    const userId = c.creado_por_id ?? c.usuario_id;
    if (userId !== undefined && userId !== null) {
      const listaUsers = AppState.usuarios || [];
      const found = listaUsers.find(u => Number(u.id) === Number(userId));
      if (found) return found.nombre || found.full_name || found.email || `Usuario #${userId}`;
    }

    return "Usuario";
  },

  formatFechaCorta(input) {
    const iso = this.getCompraFechaISO({ fecha_emision: input });
    if (typeof fmtFecha === "function") {
      return fmtFecha(input || iso);
    }
    if (!iso) return "-";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  },

  getProveedorDiasCredito(provId) {
    const prov = (AppState.proveedores || []).find(p => Number(p.id) === Number(provId));
    return Number((prov && prov.dias_credito) || 0);
  },

  calcularFechaVencimiento(fechaEmisionStr, diasCredito) {
    const baseISO = fechaEmisionStr || this.getLocalDateISO();
    const parts = String(baseISO).slice(0, 10).split("-").map(n => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const base = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    if (Number.isNaN(base.getTime())) return null;
    base.setDate(base.getDate() + Math.max(0, Number(diasCredito || 0)));
    return this.getLocalDateISO(base);
  },

  getActiveProductos() {
    return (AppState.productos || []).filter(p => p.activo !== false);
  },

  getFilteredProductos(rawQuery = "") {
    const q = String(rawQuery || "").trim().toLowerCase();
    const productos = this.getActiveProductos();
    if (!q) return productos;

    return productos.filter(p => {
      const nombre = String(p.nombre || "").toLowerCase();
      const sku = String(p.sku || "").toLowerCase();
      const pres = String(p.presentacion || "").toLowerCase();
      return nombre.includes(q) || sku.includes(q) || pres.includes(q);
    });
  },

  formatProductoDisplayLabel(p) {
    if (!p) return "";
    const sku = String(p.sku || "").trim();
    const nom = String(p.nombre || "Producto").trim();
    return sku ? `${nom} (${sku})` : nom;
  },

  renderProductoDropdownListHtml(rawQuery = "") {
    const matches = this.getFilteredProductos(rawQuery);
    const selectedId = document.getElementById("comp-item-prod")?.value || "";

    if (!matches.length) {
      return `
        <div style="padding:10px 12px; font-size:0.8rem; color:#64748b;">
          No se encontraron productos con ese nombre o SKU.
        </div>
      `;
    }

    return matches.slice(0, 50).map(p => {
      const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
      const pres = p.presentacion || "emp";
      const costo = Number(p.costo_compra_usd || 0);
      const isSelected = selectedId && String(p.id) === String(selectedId);

      return `
        <button
          type="button"
          onmousedown="event.preventDefault(); ComprasModule.seleccionarProductoDesdeCombo(${p.id});"
          style="
            width:100%;
            text-align:left;
            border:none;
            border-bottom:1px solid #f1f5f9;
            background:${isSelected ? "#eff6ff" : "#ffffff"};
            padding:8px 12px;
            cursor:pointer;
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:10px;
          "
        >
          <span style="font-size:0.82rem; font-weight:${isSelected ? "700" : "600"}; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escapeHtml(p.nombre || "Producto")}
          </span>
          <span style="font-size:0.73rem; font-weight:600; color:#475569; white-space:nowrap;">
            ${escapeHtml(p.sku || "S/SKU")} · ${escapeHtml(pres)} x${upe} · ${fmtUSD(costo)}
          </span>
        </button>
      `;
    }).join("");
  },

  toggleProductoDropdown(forceOpen = null) {
    const listEl = document.getElementById("comp-item-prod-dropdown");
    const inpEl = document.getElementById("comp-item-prod-input");
    if (!listEl) return;

    this.prodDropdownOpen = forceOpen !== null ? Boolean(forceOpen) : !this.prodDropdownOpen;
    if (this.prodDropdownOpen) {
      const currentVal = inpEl ? inpEl.value : "";
      const hiddenSel = document.getElementById("comp-item-prod");
      const actual = hiddenSel && hiddenSel.value
        ? this.getActiveProductos().find(p => Number(p.id) === Number(hiddenSel.value))
        : null;
      const queryToUse = actual && currentVal === this.formatProductoDisplayLabel(actual) ? "" : currentVal;

      listEl.innerHTML = this.renderProductoDropdownListHtml(queryToUse);
      listEl.style.display = "block";
    } else {
      listEl.style.display = "none";
    }
  },

  onProductoInputTyping(rawQuery = "") {
    const hiddenSel = document.getElementById("comp-item-prod");
    const listEl = document.getElementById("comp-item-prod-dropdown");
    const q = String(rawQuery || "").trim();

    if (!q && hiddenSel) {
      hiddenSel.value = "";
    } else if (hiddenSel && hiddenSel.value) {
      const actual = this.getActiveProductos().find(p => Number(p.id) === Number(hiddenSel.value));
      const labelActual = actual ? this.formatProductoDisplayLabel(actual) : "";
      if (q.toLowerCase() !== labelActual.toLowerCase()) {
        hiddenSel.value = "";
      }
    }

    if (listEl) {
      listEl.innerHTML = this.renderProductoDropdownListHtml(q);
      listEl.style.display = "block";
      this.prodDropdownOpen = true;
    }
  },

  seleccionarProductoDesdeCombo(prodId) {
    const p = this.getActiveProductos().find(x => Number(x.id) === Number(prodId));
    const hiddenSel = document.getElementById("comp-item-prod");
    const inpEl = document.getElementById("comp-item-prod-input");
    const costoInp = document.getElementById("comp-item-costo");
    const listEl = document.getElementById("comp-item-prod-dropdown");

    if (!p || !hiddenSel) return;

    hiddenSel.value = String(p.id);
    if (inpEl) {
      inpEl.value = this.formatProductoDisplayLabel(p);
    }
    if (costoInp) {
      costoInp.value = Number(p.costo_compra_usd || 0);
    }

    this.prodDropdownOpen = false;
    if (listEl) listEl.style.display = "none";
  },

  setProductoSeleccionado(prodId = "") {
    const hiddenSel = document.getElementById("comp-item-prod");
    const inpEl = document.getElementById("comp-item-prod-input");
    const costoInp = document.getElementById("comp-item-costo");
    const listEl = document.getElementById("comp-item-prod-dropdown");

    this.prodDropdownOpen = false;
    if (listEl) listEl.style.display = "none";

    if (!prodId) {
      if (hiddenSel) hiddenSel.value = "";
      if (inpEl) inpEl.value = "";
      return;
    }

    const p = this.getActiveProductos().find(x => Number(x.id) === Number(prodId));
    if (!p) {
      if (hiddenSel) hiddenSel.value = "";
      if (inpEl) inpEl.value = "";
      return;
    }

    if (hiddenSel) hiddenSel.value = String(p.id);
    if (inpEl) inpEl.value = this.formatProductoDisplayLabel(p);
    if (costoInp) costoInp.value = Number(p.costo_compra_usd || 0);
  },

  openNuevoSkuModal() {
    if (typeof hasPerm === "function" && !hasPerm("productos", "crear")) {
      return showToast("Sin permiso para crear productos", "error");
    }

    const provActual = document.getElementById("comp-prov")?.value || "";

    openModal("Crear Nuevo SKU al Instante", `
      <form id="form-quick-sku">
        <div class="grid-4">
          <div class="form-group">
            <label>Código SKU</label>
            <input type="text" id="qsku-codigo" required />
          </div>
          <div class="form-group">
            <label>Nombre del Producto</label>
            <input type="text" id="qsku-nombre" required />
          </div>
          <div class="form-group">
            <label>Categoría</label>
            <select id="qsku-cat">
              <option value="">-- Sin categoría --</option>
              ${(AppState.categorias || []).map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Proveedor Principal</label>
            <select id="qsku-prov">
              <option value="">-- Sin proveedor --</option>
              ${(AppState.proveedores || []).map(p => `<option value="${p.id}" ${String(p.id) === String(provActual) ? "selected" : ""}>${escapeHtml(p.nombre)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label>Presentación</label>
            <select id="qsku-pres">
              <option value="caja">Caja</option>
              <option value="bulto">Bulto</option>
              <option value="fardo">Fardo</option>
              <option value="unidad">Unidad</option>
            </select>
          </div>
          <div class="form-group">
            <label>Unidades por Presentación</label>
            <input type="number" min="1" id="qsku-upe" value="24" required />
          </div>
          <div class="form-group">
            <label>Stock Inicial (Unidades)</label>
            <input type="number" min="0" id="qsku-stock" value="0" />
          </div>
          <div class="form-group">
            <label>URL Imagen Miniatura</label>
            <input type="text" id="qsku-img" placeholder="https://..." />
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label>Precio Compra ($ / emp.)</label>
            <input type="number" step="0.0001" min="0" id="qsku-pcompra" value="0" required />
          </div>
          <div class="form-group">
            <label>Precio Venta Normal ($)</label>
            <input type="number" step="0.0001" min="0" id="qsku-pnormal" value="0" required />
          </div>
          <div class="form-group">
            <label>Precio Venta Mayorista ($)</label>
            <input type="number" step="0.0001" min="0" id="qsku-pmay" value="0" required />
          </div>
          <div class="form-group">
            <label>Precio Venta Distribuidor ($)</label>
            <input type="number" step="0.0001" min="0" id="qsku-pdist" value="0" required />
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="checkbox-inline">
              <input type="checkbox" id="qsku-lleva-cas" />
              ¿Lleva envase / casillero retornable en préstamo?
            </label>
          </div>
          <div class="form-group">
            <label>Tipo de Casillero Asignado</label>
            <select id="qsku-tipo-cas">
              <option value="">-- Ninguno --</option>
              ${(AppState.tiposCasillero || []).map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
            </select>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:10px;">
          <button type="button" class="btn btn-outline" onclick="closeModal()">Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar y Seleccionar SKU</button>
        </div>
      </form>
    `);

    document.getElementById("form-quick-sku").addEventListener("submit", async (e) => {
      e.preventDefault();

      const stockInicial = parseInt(document.getElementById("qsku-stock").value, 10) || 0;
      const llevaCas = document.getElementById("qsku-lleva-cas").checked;
      const tipoCasVal = document.getElementById("qsku-tipo-cas").value;
      const costoCompra = parseFloat(document.getElementById("qsku-pcompra").value) || 0;

      const payload = {
        sku: document.getElementById("qsku-codigo").value.trim(),
        nombre: document.getElementById("qsku-nombre").value.trim(),
        categoria_id: document.getElementById("qsku-cat").value ? parseInt(document.getElementById("qsku-cat").value, 10) : null,
        proveedor_id: document.getElementById("qsku-prov").value ? parseInt(document.getElementById("qsku-prov").value, 10) : null,
        presentacion: document.getElementById("qsku-pres").value,
        unidades_por_empaque: Math.max(1, parseInt(document.getElementById("qsku-upe").value, 10) || 1),
        costo_compra_usd: costoCompra,
        precio_normal_usd: parseFloat(document.getElementById("qsku-pnormal").value) || 0,
        precio_mayorista_usd: parseFloat(document.getElementById("qsku-pmay").value) || 0,
        precio_distribuidor_usd: parseFloat(document.getElementById("qsku-pdist").value) || 0,
        lleva_casillero: llevaCas,
        tipo_casillero_id: llevaCas && tipoCasVal ? parseInt(tipoCasVal, 10) : null,
        imagen_url: document.getElementById("qsku-img").value.trim() || null,
        stock_unidades: stockInicial,
        creado_por: AppState.user?.nombre || ""
      };

      const { data, error } = await supabaseClient.from("productos").insert([payload]).select().single();
      if (error) return showToast(error.message, "error");

      if (stockInicial > 0) {
        await supabaseClient.from("kardex_productos").insert([{
          producto_id: data.id,
          tipo_movimiento: "AJUSTE_INICIAL",
          referencia: "ALTA SKU EN COMPRA",
          cantidad_unidades: stockInicial,
          stock_resultante: stockInicial,
          costo_unitario_usd: costoCompra,
          usuario_nombre: AppState.user?.nombre || ""
        }]);
      }

      if (typeof App !== "undefined" && App.reloadAll) {
        await App.reloadAll();
      } else {
        AppState.productos = [...(AppState.productos || []), data];
      }

      this.setProductoSeleccionado(data.id);
      const costoInp = document.getElementById("comp-item-costo");
      if (costoInp) costoInp.value = costoCompra;

      closeModal();
      showToast("SKU creado y seleccionado en la compra", "success");
    });
  },

  render(container) {
    const proveedores = AppState.proveedores || [];
    const tiposCasillero = AppState.tiposCasillero || [];
    const tasa = Number(AppState.tasaActual || 1);
    const hoyISO = this.getLocalDateISO();
    this.prodDropdownOpen = false;

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="align-items:flex-start;">
          <h3 id="comp-form-title">Registrar Nueva Compra / Factura de Proveedor</h3>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
            <span class="muted" style="font-size:0.82rem;">Tasa ref.: <strong>${fmtTasa(tasa)}</strong></span>
            <button
              type="button"
              id="btn-open-new-sku"
              style="
                background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
                color: #ffffff;
                border: 1px solid #0284c7;
                padding: 5px 12px;
                border-radius: 6px;
                font-size: 0.78rem;
                font-weight: 600;
                cursor: pointer;
                box-shadow: 0 2px 6px rgba(2, 132, 199, 0.25);
                display: inline-flex;
                align-items: center;
                gap: 4px;
              "
            >+ Nuevo SKU</button>
          </div>
        </div>

        <form id="form-compra">
          <div class="grid-4">
            <div class="form-group">
              <label>Proveedor</label>
              <select id="comp-prov" required>
                <option value="">-- Seleccionar proveedor --</option>
                ${proveedores.map(p => `<option value="${p.id}" data-dias="${Number(p.dias_credito || 0)}">${escapeHtml(p.nombre)} (${Number(p.dias_credito || 0)}d)</option>`).join("")}
              </select>
            </div>

            <div class="form-group">
              <label>N° Documento / Factura</label>
              <input type="text" id="comp-doc" placeholder="Ej: 0005" required />
            </div>

            <div class="form-group">
              <label>Fecha Emisión</label>
              <input type="date" id="comp-emision" value="${hoyISO}" required />
            </div>

            <div class="form-group">
              <label>Días Crédito / Vencimiento</label>
              <div style="display:flex; gap:6px; align-items:center;">
                <input type="number" min="0" id="comp-dias" value="0" style="width:78px;" />
                <input type="date" id="comp-vence" />
              </div>
            </div>
          </div>

          <div class="grid-4" style="background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:12px;">
            <div class="form-group" style="margin-bottom:0; position:relative;">
              <label>Producto (Nombre o SKU)</label>
              <input type="hidden" id="comp-item-prod" value="" />
              <div style="position:relative; display:flex; align-items:center;">
                <input
                  type="text"
                  id="comp-item-prod-input"
                  placeholder="Buscar producto por nombre o SKU..."
                  autocomplete="off"
                  style="width:100%; padding-right:30px;"
                />
                <button
                  type="button"
                  id="btn-comp-prod-toggle"
                  aria-label="Desplegar productos"
                  style="position:absolute; right:6px; border:none; background:transparent; color:#64748b; font-size:0.85rem; font-weight:700; cursor:pointer; padding:2px 6px;"
                >▾</button>
              </div>
              <div
                id="comp-item-prod-dropdown"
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
                  max-height:240px;
                  overflow-y:auto;
                  z-index:60;
                "
              ></div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label>Cantidad (Empaques / Und)</label>
              <input type="number" min="0.01" step="0.01" id="comp-item-cant" value="1" />
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label>Costo Unitario ($)</label>
              <input type="number" min="0" step="0.0001" id="comp-item-costo" value="0" />
            </div>

            <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
              <button type="button" class="btn btn-outline" id="btn-add-comp-item" style="width:100%;">+ Agregar Ítem</button>
            </div>
          </div>

          <div class="table-responsive" style="margin-bottom:12px;">
            <table>
              <thead>
                <tr>
                  <th>SKU / Producto</th>
                  <th>Presentación</th>
                  <th>Cantidad</th>
                  <th>Unidades Tot.</th>
                  <th>Costo Unit. ($)</th>
                  <th>Subtotal ($)</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody id="tbody-comp-items">
                ${this.renderDraftItemsRows()}
              </tbody>
            </table>
          </div>

          <div style="background:#fffbeb; padding:10px; border-radius:8px; border:1px solid #fde68a; margin-bottom:12px;">
            <div style="font-size:0.84rem; font-weight:700; color:#92400e; margin-bottom:8px;">
              Vacíos / Casilleros en Cuenta por Pagar a Proveedor (Opcional)
            </div>
            <div class="grid-4" style="margin-bottom:8px;">
              <div class="form-group" style="margin-bottom:0;">
                <label>Tipo de Casillero</label>
                <select id="comp-vacio-tipo">
                  <option value="">-- Seleccionar casillero --</option>
                  ${tiposCasillero.map(t => `<option value="${t.id}" data-costo="${Number(t.costo_actual_bs || 0)}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs || 0)})</option>`).join("")}
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label>Cantidad Vacíos</label>
                <input type="number" min="1" step="1" id="comp-vacio-cant" value="1" />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label>Costo Unitario (Bs.)</label>
                <input type="number" min="0" step="0.01" id="comp-vacio-costo" value="0" />
              </div>
              <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
                <button type="button" class="btn btn-outline" id="btn-add-comp-vacio" style="width:100%;">+ Agregar Vacíos</button>
              </div>
            </div>
            <div class="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Tipo de Casillero</th>
                    <th>Cantidad</th>
                    <th>Costo Unit. (Bs.)</th>
                    <th>Monto Total (Bs.)</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody id="tbody-comp-vacios">
                  ${this.renderDraftVaciosRows()}
                </tbody>
              </table>
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div id="comp-totales-box" style="font-size:0.9rem;">
              ${this.renderTotalesHtml()}
            </div>
            <div style="display:flex; gap:8px;">
              <button type="submit" class="btn btn-primary" id="btn-save-compra">Guardar Compra</button>
              <button type="button" class="btn btn-outline" id="btn-reset-compra">Limpiar</button>
            </div>
          </div>
        </form>
      </div>

      ${this.renderHistorialComprasCard()}
    `;

    this.bindFormularioEvents();
    this.bindHistorialComprasEvents();
  },

  renderDraftItemsRows() {
    if (!this.itemsDraft.length) {
      return `<tr><td colspan="7" class="text-center muted">No hay ítems agregados a la compra.</td></tr>`;
    }

    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    return this.itemsDraft.map((item, idx) => {
      const p = prodMap[Number(item.producto_id)] || {};
      const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
      const cant = Number(item.cantidad || 0);
      const costo = Number(item.costo_unitario_usd || 0);
      const undTotales = cant * upe;
      const subtotal = cant * costo;

      return `
        <tr>
          <td><strong>${escapeHtml(p.sku || "")}</strong> — ${escapeHtml(p.nombre || item.nombre || "Producto")}</td>
          <td>${escapeHtml(p.presentacion || "unidad")} (${upe} und)</td>
          <td>${cant}</td>
          <td><strong>${undTotales}</strong> und</td>
          <td>${fmtUSD(costo)}</td>
          <td><strong>${fmtUSD(subtotal)}</strong></td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" onclick="ComprasModule.removeDraftItem(${idx})">Quitar</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  renderDraftVaciosRows() {
    if (!this.vaciosDraft.length) {
      return `<tr><td colspan="5" class="text-center muted">No hay vacíos/casilleros agregados a la cuenta del proveedor.</td></tr>`;
    }

    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [Number(t.id), t.nombre]));

    return this.vaciosDraft.map((v, idx) => {
      const nombreCas = casMap[Number(v.tipo_casillero_id)] || v.nombre || `Tipo #${v.tipo_casillero_id}`;
      const cant = Number(v.cantidad || 0);
      const costoBs = Number(v.costo_bs || 0);
      const montoBs = cant * costoBs;

      return `
        <tr>
          <td><strong>${escapeHtml(nombreCas)}</strong></td>
          <td><strong>${cant}</strong></td>
          <td>${fmtBs(costoBs)}</td>
          <td><strong>${fmtBs(montoBs)}</strong></td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" onclick="ComprasModule.removeDraftVacio(${idx})">Quitar</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  renderTotalesHtml() {
    const tasa = Number(AppState.tasaActual || 1);
    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.costo_unitario_usd || 0),
      0
    );
    const totalVaciosCant = this.vaciosDraft.reduce((acc, v) => acc + Number(v.cantidad || 0), 0);
    const totalVaciosBs = this.vaciosDraft.reduce(
      (acc, v) => acc + Number(v.cantidad || 0) * Number(v.costo_bs || 0),
      0
    );
    const vaciosSub = totalVaciosCant > 0
      ? ` • Vacíos a prov.: <strong>${totalVaciosCant}</strong> (${fmtBs(totalVaciosBs)})`
      : "";

    return `
      Total Compra: <strong>${fmtUSD(totalUsd)}</strong>
      <span class="muted">(${fmtBs(totalUsd * tasa)})${vaciosSub}</span>
    `;
  },

  refreshDraftUI() {
    const tbody = document.getElementById("tbody-comp-items");
    if (tbody) tbody.innerHTML = this.renderDraftItemsRows();
    const tbodyVacios = document.getElementById("tbody-comp-vacios");
    if (tbodyVacios) tbodyVacios.innerHTML = this.renderDraftVaciosRows();
    const totBox = document.getElementById("comp-totales-box");
    if (totBox) totBox.innerHTML = this.renderTotalesHtml();
  },

  removeDraftItem(index) {
    this.itemsDraft.splice(index, 1);
    this.refreshDraftUI();
  },

  removeDraftVacio(index) {
    this.vaciosDraft.splice(index, 1);
    this.refreshDraftUI();
  },

  syncVencimientoInput() {
    const emisionEl = document.getElementById("comp-emision");
    const diasEl = document.getElementById("comp-dias");
    const venceEl = document.getElementById("comp-vence");
    if (!emisionEl || !diasEl || !venceEl) return;

    const vence = this.calcularFechaVencimiento(emisionEl.value, diasEl.value);
    if (vence) venceEl.value = vence;
  },

  bindFormularioEvents() {
    const provSel = document.getElementById("comp-prov");
    const diasInp = document.getElementById("comp-dias");
    const emisionInp = document.getElementById("comp-emision");
    const hiddenProd = document.getElementById("comp-item-prod");
    const prodInp = document.getElementById("comp-item-prod-input");
    const prodToggle = document.getElementById("btn-comp-prod-toggle");
    const prodDropdown = document.getElementById("comp-item-prod-dropdown");
    const costoInp = document.getElementById("comp-item-costo");
    const vacioTipoSel = document.getElementById("comp-vacio-tipo");
    const vacioCostoInp = document.getElementById("comp-vacio-costo");

    document.getElementById("btn-open-new-sku")?.addEventListener("click", () => {
      this.openNuevoSkuModal();
    });

    provSel?.addEventListener("change", () => {
      const dias = this.getProveedorDiasCredito(provSel.value);
      if (diasInp) diasInp.value = dias;
      this.syncVencimientoInput();
    });

    diasInp?.addEventListener("input", () => this.syncVencimientoInput());
    emisionInp?.addEventListener("change", () => this.syncVencimientoInput());
    this.syncVencimientoInput();

    vacioTipoSel?.addEventListener("change", () => {
      const tipoId = parseInt(vacioTipoSel.value || "0", 10);
      const tipo = (AppState.tiposCasillero || []).find(t => Number(t.id) === tipoId);
      if (vacioCostoInp && tipo) {
        vacioCostoInp.value = Number(tipo.costo_actual_bs || 0);
      }
    });

    document.getElementById("btn-add-comp-vacio")?.addEventListener("click", () => {
      const tipoId = parseInt(vacioTipoSel?.value || "0", 10);
      const cant = parseInt(document.getElementById("comp-vacio-cant")?.value || "0", 10);
      const tipo = (AppState.tiposCasillero || []).find(t => Number(t.id) === tipoId);
      const costoBsRaw = parseFloat(vacioCostoInp?.value || "");
      const costoBs = !Number.isNaN(costoBsRaw) && costoBsRaw >= 0
        ? costoBsRaw
        : Number(tipo?.costo_actual_bs || 0);

      if (!tipoId || !cant || cant <= 0) {
        return showToast("Selecciona un tipo de casillero y una cantidad mayor a 0", "error");
      }

      const existente = this.vaciosDraft.find(v => Number(v.tipo_casillero_id) === tipoId);
      if (existente) {
        existente.cantidad = Number(existente.cantidad || 0) + cant;
        existente.costo_bs = costoBs;
      } else {
        this.vaciosDraft.push({
          tipo_casillero_id: tipoId,
          nombre: tipo?.nombre || "",
          cantidad: cant,
          costo_bs: costoBs
        });
      }

      this.refreshDraftUI();
    });

    prodInp?.addEventListener("focus", () => {
      this.toggleProductoDropdown(true);
    });

    prodInp?.addEventListener("input", () => {
      this.onProductoInputTyping(prodInp.value);
    });

    prodInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const matches = this.getFilteredProductos(prodInp.value);
        if (matches.length === 1) {
          e.preventDefault();
          this.seleccionarProductoDesdeCombo(matches[0].id);
        }
      } else if (e.key === "Escape") {
        this.toggleProductoDropdown(false);
      }
    });

    prodToggle?.addEventListener("click", () => {
      this.toggleProductoDropdown();
      if (this.prodDropdownOpen) prodInp?.focus();
    });

    document.addEventListener("click", (e) => {
      if (!prodDropdown || !prodInp) return;
      const clickedInside =
        prodDropdown.contains(e.target) ||
        prodInp.contains(e.target) ||
        (prodToggle && prodToggle.contains(e.target));
      if (!clickedInside && this.prodDropdownOpen) {
        this.toggleProductoDropdown(false);
      }
    });

    document.getElementById("btn-add-comp-item")?.addEventListener("click", () => {
      let prodId = parseInt(hiddenProd?.value || "0", 10);

      if (!prodId && prodInp && prodInp.value.trim()) {
        const matches = this.getFilteredProductos(prodInp.value.trim());
        if (matches.length === 1) {
          this.seleccionarProductoDesdeCombo(matches[0].id);
          prodId = matches[0].id;
        }
      }

      const cant = parseFloat(document.getElementById("comp-item-cant")?.value || "0");
      const costo = parseFloat(costoInp?.value || "0");

      if (!prodId || cant <= 0) {
        return showToast("Selecciona un producto válido y una cantidad mayor a 0", "error");
      }

      const p = (AppState.productos || []).find(x => Number(x.id) === prodId);
      const upe = Math.max(1, Number(p?.unidades_por_empaque || 1));

      this.itemsDraft.push({
        producto_id: prodId,
        nombre: p?.nombre || "",
        presentacion: p?.presentacion || "unidad",
        unidades_por_empaque: upe,
        cantidad: cant,
        costo_unitario_usd: costo >= 0 ? costo : 0
      });

      this.refreshDraftUI();
    });

    document.getElementById("btn-reset-compra")?.addEventListener("click", () => {
      this.resetFormulario();
    });

    document.getElementById("form-compra")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await this.guardarCompra();
    });
  },

  resetFormulario() {
    this.editingCompraId = null;
    this.itemsDraft = [];
    this.vaciosDraft = [];
    const form = document.getElementById("form-compra");
    if (form) form.reset();
    const titleEl = document.getElementById("comp-form-title");
    if (titleEl) titleEl.textContent = "Registrar Nueva Compra / Factura de Proveedor";
    const saveBtn = document.getElementById("btn-save-compra");
    if (saveBtn) saveBtn.textContent = "Guardar Compra";
    const emisionInp = document.getElementById("comp-emision");
    if (emisionInp) emisionInp.value = this.getLocalDateISO();
    this.setProductoSeleccionado("");
    this.syncVencimientoInput();
    this.refreshDraftUI();
  },

  async sincronizarVaciosProveedor(compraId, provId, numDoc, fechaEmision) {
    const refTag = `COMPRA #${numDoc}`;
    try {
      await supabaseClient
        .from("movimientos_casilleros")
        .delete()
        .eq("entidad", "PROVEEDOR")
        .eq("tipo_movimiento", "DEUDA_COMPRA")
        .eq("referencia", refTag);
    } catch (_) {}

    if (compraId) {
      try {
        await supabaseClient
          .from("movimientos_casilleros")
          .delete()
          .eq("entidad", "PROVEEDOR")
          .eq("tipo_movimiento", "DEUDA_COMPRA")
          .eq("compra_id", compraId);
      } catch (_) {}
    }

    const validos = (this.vaciosDraft || []).filter(v => Number(v.tipo_casillero_id) > 0 && Number(v.cantidad || 0) > 0);
    if (!validos.length) return;

    const fechaMov = fechaEmision
      ? `${String(fechaEmision).slice(0, 10)}T12:00:00`
      : new Date().toISOString();

    const rowsConCompraId = validos.map(v => {
      const cant = Number(v.cantidad || 0);
      const tipo = (AppState.tiposCasillero || []).find(t => Number(t.id) === Number(v.tipo_casillero_id));
      const costoBs = Number(v.costo_bs ?? tipo?.costo_actual_bs ?? 0);
      return {
        compra_id: compraId,
        entidad: "PROVEEDOR",
        proveedor_id: Number(provId),
        cliente_id: null,
        tipo_casillero_id: Number(v.tipo_casillero_id),
        tipo_movimiento: "DEUDA_COMPRA",
        cantidad: cant,
        monto_bs: cant * costoBs,
        referencia: refTag,
        banco: null,
        fecha_movimiento: fechaMov,
        usuario_nombre: AppState.user?.nombre || "Sistema"
      };
    });

    let { error } = await supabaseClient.from("movimientos_casilleros").insert(rowsConCompraId);
    if (error && /compra_id/i.test(String(error.message || ""))) {
      const rowsSinCompraId = rowsConCompraId.map(({ compra_id, ...rest }) => rest);
      const retry = await supabaseClient.from("movimientos_casilleros").insert(rowsSinCompraId);
      error = retry.error;
    }

    if (error) {
      showToast(`Compra guardada, pero hubo un error al registrar vacíos al proveedor: ${error.message}`, "warning");
    }
  },

  cargarCompraEnFormulario(compra) {
    this.editingCompraId = compra.id;
    const titleEl = document.getElementById("comp-form-title");
    if (titleEl) {
      titleEl.textContent = `Editando Compra #${compra.numero_documento || compra.id}`;
    }
    const saveBtn = document.getElementById("btn-save-compra");
    if (saveBtn) saveBtn.textContent = "Actualizar Compra";

    const provSel = document.getElementById("comp-prov");
    if (provSel) provSel.value = compra.proveedor_id || "";

    const docInp = document.getElementById("comp-doc");
    if (docInp) docInp.value = compra.numero_documento || "";

    const emisionInp = document.getElementById("comp-emision");
    if (emisionInp) {
      emisionInp.value = this.getCompraFechaISO(compra) || this.getLocalDateISO();
    }

    const diasInp = document.getElementById("comp-dias");
    if (diasInp) diasInp.value = Number(compra.dias_credito || 0);

    const venceInp = document.getElementById("comp-vence");
    if (venceInp && compra.fecha_vencimiento) {
      venceInp.value = String(compra.fecha_vencimiento).slice(0, 10);
    } else {
      this.syncVencimientoInput();
    }

    const detalles = (AppState.comprasDetalle || []).filter(d => Number(d.compra_id) === Number(compra.id));
    if (detalles.length) {
      this.itemsDraft = detalles.map(d => {
        const p = (AppState.productos || []).find(x => Number(x.id) === Number(d.producto_id));
        const upe = Math.max(1, Number(d.unidades_por_empaque || p?.unidades_por_empaque || 1));
        const undTot = Number(d.unidades_totales || 0);
        const cant = d.cantidad !== undefined && d.cantidad !== null
          ? Number(d.cantidad)
          : (undTot / upe);
        return {
          producto_id: d.producto_id,
          nombre: p?.nombre || "",
          presentacion: p?.presentacion || "unidad",
          unidades_por_empaque: upe,
          cantidad: cant,
          costo_unitario_usd: Number(d.costo_unitario_usd || 0)
        };
      });
    } else {
      this.itemsDraft = [];
    }

    const refTag = `COMPRA #${compra.numero_documento || compra.id}`;
    const movsVacios = (AppState.movimientosCasilleros || []).filter(m =>
      m.entidad === "PROVEEDOR" &&
      m.tipo_movimiento === "DEUDA_COMPRA" &&
      ((compra.id && Number(m.compra_id) === Number(compra.id)) || m.referencia === refTag)
    );
    this.vaciosDraft = movsVacios.map(m => {
      const cant = Number(m.cantidad || 0);
      const tipo = (AppState.tiposCasillero || []).find(t => Number(t.id) === Number(m.tipo_casillero_id));
      const costoBs = cant > 0 && Number(m.monto_bs || 0) > 0
        ? Number(m.monto_bs) / cant
        : Number(tipo?.costo_actual_bs || 0);
      return {
        tipo_casillero_id: Number(m.tipo_casillero_id),
        nombre: tipo?.nombre || "",
        cantidad: cant,
        costo_bs: costoBs
      };
    });

    this.refreshDraftUI();
  },

  async guardarCompra() {
    const isEdit = Boolean(this.editingCompraId);
    if (typeof hasPerm === "function") {
      if (!isEdit && !hasPerm("compras", "crear")) {
        return showToast("Sin permiso para registrar compras", "error");
      }
      if (isEdit && !hasPerm("compras", "editar")) {
        return showToast("Sin permiso para editar compras", "error");
      }
    }

    const provId = parseInt(document.getElementById("comp-prov")?.value || "0", 10);
    const numDoc = (document.getElementById("comp-doc")?.value || "").trim();
    const fechaEmision = document.getElementById("comp-emision")?.value || this.getLocalDateISO();
    const diasCredito = parseInt(document.getElementById("comp-dias")?.value || "0", 10) || 0;
    const fechaVencimiento = document.getElementById("comp-vence")?.value || this.calcularFechaVencimiento(fechaEmision, diasCredito);
    const tasa = Number(AppState.tasaActual || 1);

    if (!provId || !numDoc) {
      return showToast("Completa el proveedor y el número de documento", "error");
    }

    if (!this.itemsDraft.length) {
      return showToast("Agrega al menos un producto a la compra", "error");
    }

    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.costo_unitario_usd || 0),
      0
    );

    if (isEdit) {
      const { error } = await supabaseClient
        .from("compras")
        .update({
          proveedor_id: provId,
          numero_documento: numDoc,
          fecha_emision: fechaEmision,
          dias_credito: diasCredito,
          fecha_vencimiento: fechaVencimiento,
          total_usd: totalUsd,
          tasa_cambio: tasa
        })
        .eq("id", this.editingCompraId);

      if (error) return showToast(error.message, "error");

      await this.sincronizarVaciosProveedor(this.editingCompraId, provId, numDoc, fechaEmision);

      showToast("Compra actualizada correctamente", "success");
      this.resetFormulario();
      if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
      return;
    }

    const { data: compraCreada, error: compErr } = await supabaseClient
      .from("compras")
      .insert([{
        proveedor_id: provId,
        numero_documento: numDoc,
        fecha_emision: fechaEmision,
        dias_credito: diasCredito,
        fecha_vencimiento: fechaVencimiento,
        total_usd: totalUsd,
        estado: "PENDIENTE",
        tasa_cambio: tasa,
        creado_por: AppState.user?.nombre || ""
      }])
      .select()
      .single();

    if (compErr) return showToast(compErr.message, "error");

    for (const item of this.itemsDraft) {
      const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
      const undTotales = Math.round(Number(item.cantidad || 0) * upe);
      const costoUnit = Number(item.costo_unitario_usd || 0);
      const prod = (AppState.productos || []).find(p => Number(p.id) === Number(item.producto_id));

      if (typeof supabaseClient.from === "function") {
        await supabaseClient.from("compras_detalle").insert([{
          compra_id: compraCreada.id,
          producto_id: item.producto_id,
          cantidad: Number(item.cantidad || 0),
          unidades_por_empaque: upe,
          unidades_totales: undTotales,
          costo_unitario_usd: costoUnit
        }]);
      }

      if (prod && undTotales > 0) {
        const stockResultante = Number(prod.stock_unidades || 0) + undTotales;
        await supabaseClient
          .from("productos")
          .update({
            stock_unidades: stockResultante,
            costo_compra_usd: costoUnit
          })
          .eq("id", prod.id);

        await supabaseClient
          .from("kardex_productos")
          .insert([{
            producto_id: prod.id,
            tipo_movimiento: "COMPRA",
            referencia: `COMPRA #${numDoc}`,
            cantidad_unidades: undTotales,
            stock_resultante: stockResultante,
            costo_unitario_usd: costoUnit,
            usuario_nombre: AppState.user?.nombre || ""
          }]);
      }
    }

    await this.sincronizarVaciosProveedor(compraCreada.id, provId, numDoc, fechaEmision);

    showToast("Compra registrada e inventario actualizado", "success");
    this.resetFormulario();
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  },

  hasActiveHistorialSearch() {
    const provId = document.getElementById("flt-comp-prov")?.value || "";
    const estado = document.getElementById("flt-comp-est")?.value || "";
    const docQ = (document.getElementById("flt-comp-doc")?.value || "").trim();
    const desde = document.getElementById("flt-comp-desde")?.value || "";
    const hasta = document.getElementById("flt-comp-hasta")?.value || "";
    return Boolean(provId || estado || docQ || desde || hasta);
  },

  updateHistorialCaption() {
    const capEl = document.getElementById("flt-comp-caption");
    if (!capEl) return;
    if (this.hasActiveHistorialSearch()) {
      capEl.textContent = "Resultados de búsqueda avanzada";
    } else {
      capEl.textContent = `Compras de hoy (${this.formatFechaCorta(this.getLocalDateISO())})`;
    }
  },

  renderHistorialComprasCard() {
    const proveedores = AppState.proveedores || [];
    const comprasHoy = this.getFilteredCompras();
    const hoyISO = this.getLocalDateISO();

    return `
      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <h3>Historial de Compras y Cuentas por Pagar</h3>
          <div style="display:flex; align-items:center; gap:8px;">
            <span id="flt-comp-caption" class="muted" style="font-size:0.82rem;">Compras de hoy (${this.formatFechaCorta(hoyISO)})</span>
            <button type="button" class="btn btn-outline btn-sm" id="btn-flt-comp-hoy">Solo hoy</button>
          </div>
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
                <th>PROVEEDOR / USUARIO / HORA</th>
                <th>EMISIÓN / VENCE</th>
                <th>TOTAL $</th>
                <th>SALDO CXP $</th>
                <th>ESTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody id="tbody-historial-compras">
              ${this.renderHistorialComprasRows(comprasHoy)}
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
    const hasSearch = Boolean(provId || estado || docQ || desde || hasta);
    const hoyISO = this.getLocalDateISO();

    return (AppState.compras || []).filter(c => {
      const fDate = this.getCompraFechaISO(c);
      const estActual = String(c.estado || "PENDIENTE").toUpperCase();
      const docNum = String(c.numero_documento || c.id || "").toLowerCase();

      if (!hasSearch) {
        return fDate === hoyISO;
      }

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
    const isDefaultToday = !this.hasActiveHistorialSearch();

    const ordenadas = [...comprasList].sort((a, b) => {
      const da = new Date(a.creado_en || a.created_at || a.fecha_emision || 0).getTime();
      const db = new Date(b.creado_en || b.created_at || b.fecha_emision || 0).getTime();
      return db - da || Number(b.id || 0) - Number(a.id || 0);
    });

    const rowsToShow = isDefaultToday ? ordenadas : ordenadas.slice(0, 50);

    if (!rowsToShow.length) {
      const msg = isDefaultToday
        ? "No hay compras registradas hoy. Usa los filtros para buscar compras anteriores."
        : "No hay compras registradas para este filtro.";
      return `<tr><td colspan="7" class="text-center muted">${msg}</td></tr>`;
    }

    return rowsToShow.map(c => {
      const estado = String(c.estado || "PENDIENTE").toUpperCase();
      const badgeClass =
        estado === "ANULADA" ? "badge-danger" :
        estado === "PAGADA" ? "badge-success" : "badge-warning";

      const diasText = c.dias_credito ? ` (${c.dias_credito}d)` : "";
      const venceText = c.fecha_vencimiento
        ? ` → <strong>${this.formatFechaCorta(c.fecha_vencimiento)}</strong>${diasText}`
        : "";
      const anulada = estado === "ANULADA";
      const saldoCxp = anulada
        ? 0
        : (c.saldo_cxp_usd !== undefined && c.saldo_cxp_usd !== null ? c.saldo_cxp_usd : c.total_usd);

      const usuarioNombre = this.getCompraUsuarioNombre(c);
      const horaStr = this.formatCompraHora(c);
      const metaSubline = horaStr
        ? `Cargado por: <strong>${escapeHtml(usuarioNombre)}</strong> · Hora: <strong>${escapeHtml(horaStr)}</strong>`
        : `Cargado por: <strong>${escapeHtml(usuarioNombre)}</strong>`;

      return `
        <tr>
          <td><strong>${escapeHtml(c.numero_documento || c.id)}</strong></td>
          <td>
            <div>${escapeHtml(provMap[c.proveedor_id] || c.proveedor_nombre || "-")}</div>
            <div style="font-size:0.72rem; color:#64748b; margin-top:1px;">
              ${metaSubline}
            </div>
          </td>
          <td>${this.formatFechaCorta(c.fecha_emision || c.creado_en)}${venceText}</td>
          <td>${fmtUSD(c.total_usd)}</td>
          <td><strong>${fmtUSD(saldoCxp)}</strong></td>
          <td><span class="badge ${badgeClass}">${escapeHtml(estado)}</span></td>
          <td class="actions-cell">
            <button type="button" class="btn btn-outline btn-sm" onclick="ComprasModule.verFacturaModal(${c.id})">Ver Factura</button>
            <button type="button" class="btn btn-outline btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.editarCompra(${c.id})">Editar</button>
            <button type="button" class="btn btn-outline btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.modificarCompraModal(${c.id})">Modificar</button>
            <button type="button" class="btn btn-danger btn-sm" ${anulada ? "disabled" : ""} onclick="ComprasModule.anularCompra(${c.id})">Anular</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  async verFacturaModal(id) {
    const c = (AppState.compras || []).find(x => Number(x.id) === Number(id));
    if (!c) return showToast("Factura de compra no encontrada", "error");

    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [Number(p.id), p.nombre]));
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [Number(t.id), t.nombre]));

    const matchCompraId = (row) => {
      const fk = row?.compra_id ?? row?.factura_compra_id ?? row?.id_compra ?? row?.compraId;
      return fk !== undefined && fk !== null && Number(fk) === Number(c.id);
    };

    const fuentesLocales = [
      AppState.comprasDetalle,
      AppState.compras_detalle,
      AppState.detalleCompras,
      AppState.detalle_compras,
      AppState.compraItems,
      AppState.itemsCompra,
      c.detalles,
      c.items,
      c.productos
    ];

    let detalles = [];
    for (const src of fuentesLocales) {
      if (Array.isArray(src) && src.length) {
        const filtrados = src.filter(matchCompraId);
        if (filtrados.length) {
          detalles = filtrados;
          break;
        }
        if (src === c.detalles || src === c.items || src === c.productos) {
          detalles = src;
          break;
        }
      }
    }

    if (!detalles.length && typeof supabaseClient !== "undefined" && typeof supabaseClient.from === "function") {
      const consultas = [
        { tabla: "compras_detalle", col: "compra_id" },
        { tabla: "compras_detalle", col: "factura_compra_id" },
        { tabla: "detalle_compras", col: "compra_id" },
        { tabla: "compras_items", col: "compra_id" }
      ];

      for (const q of consultas) {
        try {
          const { data, error } = await supabaseClient
            .from(q.tabla)
            .select("*")
            .eq(q.col, c.id);
          if (!error && Array.isArray(data) && data.length) {
            detalles = data;
            if (Array.isArray(AppState.comprasDetalle)) {
              const idsExistentes = new Set(AppState.comprasDetalle.map(x => Number(x.id)));
              for (const row of data) {
                if (!row.id || !idsExistentes.has(Number(row.id))) {
                  AppState.comprasDetalle.push(row);
                }
              }
            }
            break;
          }
        } catch (_) {}
      }
    }

    const refTag = `COMPRA #${c.numero_documento || c.id}`;
    const docNum = String(c.numero_documento || "").trim();
    const vaciosCompra = (AppState.movimientosCasilleros || []).filter(m =>
      String(m.entidad || "").toUpperCase() === "PROVEEDOR" &&
      String(m.tipo_movimiento || "").toUpperCase() === "DEUDA_COMPRA" &&
      (
        (c.id && m.compra_id !== undefined && m.compra_id !== null && Number(m.compra_id) === Number(c.id)) ||
        m.referencia === refTag ||
        (docNum && String(m.referencia || "").includes(docNum))
      )
    );

    const estado = String(c.estado || "PENDIENTE").toUpperCase();
    const anulada = estado === "ANULADA";
    const totalUsd = Number(c.total_usd || 0);
    const saldoCxp = anulada
      ? 0
      : (c.saldo_cxp_usd !== undefined && c.saldo_cxp_usd !== null ? Number(c.saldo_cxp_usd) : totalUsd);
    const tasa = Number(c.tasa_cambio || AppState.tasaActual || 1);
    const provNombre = provMap[Number(c.proveedor_id)] || c.proveedor_nombre || "-";
    const docLabel = c.numero_documento || c.id;

    const filasDetalle = detalles.length
      ? detalles.map(d => {
          const prodId = d.producto_id ?? d.id_producto ?? d.productoId;
          const p = prodMap[Number(prodId)] || {};
          const upe = Math.max(1, Number(d.unidades_por_empaque ?? d.upe ?? p.unidades_por_empaque ?? 1));
          const undTotRaw = d.unidades_totales ?? d.unidades ?? d.cantidad_unidades;
          const cant = d.cantidad !== undefined && d.cantidad !== null
            ? Number(d.cantidad)
            : (undTotRaw !== undefined ? Number(undTotRaw) / upe : 0);
          const undTot = undTotRaw !== undefined && undTotRaw !== null
            ? Number(undTotRaw)
            : Math.round(cant * upe);
          const costoUnit = Number(d.costo_unitario_usd ?? d.precio_unitario_usd ?? d.costo_usd ?? d.costo ?? 0);
          const subtotal = d.subtotal_usd !== undefined && d.subtotal_usd !== null
            ? Number(d.subtotal_usd)
            : (cant * costoUnit);
          const nombreProd = d.producto_nombre || d.nombre || p.nombre || `Producto #${prodId || "?"}`;
          const skuProd = d.sku || p.sku || "";
          const presProd = d.presentacion || p.presentacion || "unidad";

          return `
            <tr>
              <td><strong>${escapeHtml(skuProd)}</strong> ${escapeHtml(nombreProd)}</td>
              <td>${escapeHtml(presProd)} (${upe} und)</td>
              <td>${cant}</td>
              <td><strong>${undTot}</strong> und</td>
              <td>${fmtUSD(costoUnit)}</td>
              <td><strong>${fmtUSD(subtotal)}</strong></td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="6" class="text-center muted">No hay líneas de detalle registradas en BD para esta compra.</td></tr>`;

    const filasVacios = vaciosCompra.length
      ? vaciosCompra.map(v => `
          <tr>
            <td><strong>${escapeHtml(casMap[Number(v.tipo_casillero_id)] || `Tipo #${v.tipo_casillero_id}`)}</strong></td>
            <td><strong>${Number(v.cantidad || 0)}</strong></td>
            <td>${fmtBs(v.monto_bs || 0)}</td>
            <td>${escapeHtml(v.referencia || refTag)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="4" class="text-center muted">Sin vacíos/casilleros cargados a cuenta del proveedor en esta factura.</td></tr>`;

    openModal(`Factura de Compra #${escapeHtml(String(docLabel))}`, `
      <div class="grid-4" style="margin-bottom:14px; background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Proveedor</label>
          <div><strong>${escapeHtml(provNombre)}</strong></div>
          <div class="muted" style="font-size:0.75rem;">Cargado por: ${escapeHtml(this.getCompraUsuarioNombre(c))}</div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Emisión / Vencimiento</label>
          <div>${this.formatFechaCorta(c.fecha_emision || c.creado_en)}${c.fecha_vencimiento ? ` → <strong>${this.formatFechaCorta(c.fecha_vencimiento)}</strong>` : ""}</div>
          <div class="muted" style="font-size:0.75rem;">Crédito: ${Number(c.dias_credito || 0)} días</div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Total Compra</label>
          <div><strong>${fmtUSD(totalUsd)}</strong></div>
          <div class="muted" style="font-size:0.75rem;">${fmtBs(totalUsd * tasa)} (Tasa: ${fmtTasa(tasa)})</div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Saldo CxP / Estado</label>
          <div><strong style="color:${anulada ? "#64748b" : "var(--danger)"};">${fmtUSD(saldoCxp)}</strong></div>
          <div style="margin-top:2px;"><span class="badge ${anulada ? "badge-danger" : estado === "PAGADA" ? "badge-success" : "badge-warning"}">${escapeHtml(estado)}</span></div>
        </div>
      </div>

      <h4 style="margin:8px 0 6px;">Detalle de Productos</h4>
      <div class="table-responsive" style="margin-bottom:14px;">
        <table>
          <thead>
            <tr>
              <th>SKU / Producto</th>
              <th>Presentación</th>
              <th>Cantidad</th>
              <th>Unidades Tot.</th>
              <th>Costo Unit. ($)</th>
              <th>Subtotal ($)</th>
            </tr>
          </thead>
          <tbody>${filasDetalle}</tbody>
        </table>
      </div>

      <h4 style="margin:8px 0 6px;">Vacíos / Casilleros en Cuenta por Pagar a Proveedor</h4>
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Tipo de Casillero</th>
              <th>Cantidad</th>
              <th>Monto Bs.</th>
              <th>Referencia</th>
            </tr>
          </thead>
          <tbody>${filasVacios}</tbody>
        </table>
      </div>

      <div style="display:flex; justify-content:flex-end; margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cerrar</button>
      </div>
    `);
  },

  bindHistorialComprasEvents() {
    const refreshRows = () => {
      this.updateHistorialCaption();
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

    document.getElementById("btn-flt-comp-hoy")?.addEventListener("click", () => {
      const provEl = document.getElementById("flt-comp-prov");
      const estEl = document.getElementById("flt-comp-est");
      const docEl = document.getElementById("flt-comp-doc");
      const desdeEl = document.getElementById("flt-comp-desde");
      const hastaEl = document.getElementById("flt-comp-hasta");
      if (provEl) provEl.value = "";
      if (estEl) estEl.value = "";
      if (docEl) docEl.value = "";
      if (desdeEl) desdeEl.value = "";
      if (hastaEl) hastaEl.value = "";
      refreshRows();
    });
  },

  editarCompra(id) {
    if (typeof hasPerm === "function" && !hasPerm("compras", "editar")) {
      return showToast("Sin permiso para editar compras", "error");
    }
    const c = (AppState.compras || []).find(x => Number(x.id) === Number(id));
    if (!c) return;
    this.cargarCompraEnFormulario(c);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
            <input type="date" id="mod-comp-emision" value="${escapeHtml(this.getCompraFechaISO(c))}" />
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

      const { error } = await supabaseClient
        .from("compras")
        .update({
          numero_documento: nuevoDoc,
          proveedor_id: nuevoProvId,
          fecha_emision: nuevaEmision,
          fecha_vencimiento: nuevoVence,
          total_usd: nuevoTotal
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
    if (!confirm(`¿Anular la compra #${docLabel}? Se eliminará su información de Cuentas por Pagar, casilleros y se revertirá el inventario.`)) {
      return;
    }

    const { error } = await supabaseClient
      .from("compras")
      .update({
        estado: "ANULADA"
      })
      .eq("id", c.id);

    if (error) return showToast(error.message, "error");

    try {
      await supabaseClient.from("cuentas_por_pagar").delete().eq("compra_id", c.id);
    } catch (_) {}
    try {
      await supabaseClient.from("pagos_proveedores").delete().eq("compra_id", c.id);
    } catch (_) {}

    try {
      await supabaseClient.from("movimientos_casilleros").delete().eq("compra_id", c.id);
    } catch (_) {}
    try {
      await supabaseClient
        .from("movimientos_casilleros")
        .delete()
        .ilike("referencia", `%${docLabel}%`);
    } catch (_) {}

    const detalles = (AppState.comprasDetalle || []).filter(d => Number(d.compra_id) === Number(c.id));
    for (const d of detalles) {
      const prod = (AppState.productos || []).find(p => Number(p.id) === Number(d.producto_id));
      const upe = Math.max(1, Number(d.unidades_por_empaque || prod?.unidades_por_empaque || 1));
      const undTotales = Number(d.unidades_totales || (Number(d.cantidad || 0) * upe) || 0);

      if (prod && undTotales > 0) {
        const stockResultante = Math.max(0, Number(prod.stock_unidades || 0) - undTotales);
        await supabaseClient
          .from("productos")
          .update({ stock_unidades: stockResultante })
          .eq("id", prod.id);

        await supabaseClient
          .from("kardex_productos")
          .insert([{
            producto_id: prod.id,
            tipo_movimiento: "ANULACION_COMPRA",
            referencia: `ANULACIÓN COMPRA #${docLabel}`,
            cantidad_unidades: -undTotales,
            stock_resultante: stockResultante,
            costo_unitario_usd: Number(d.costo_unitario_usd || prod.costo_compra_usd || 0),
            usuario_nombre: AppState.user?.nombre || ""
          }]);
      }
    }

    if (this.editingCompraId && Number(this.editingCompraId) === Number(c.id)) {
      this.resetFormulario();
    }

    showToast("Compra anulada y registros de CxP y casilleros eliminados", "success");
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  }
};
