const AjusteInventarioVaciosModule = {
  // =========================================================================
  // 1. ESTADO Y UTILIDADES DE FECHA / USUARIO / TASA
  // =========================================================================
  estado: {
    historial: []
  },

  fechaHoyISO() {
    const ahora = new Date();
    const y = ahora.getFullYear();
    const m = String(ahora.getMonth() + 1).padStart(2, "0");
    const d = String(ahora.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  },

  normalizarFechaISO(valor) {
    if (!valor) return "";
    if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}/.test(valor.trim())) {
      return valor.trim().slice(0, 10);
    }
    const f = valor instanceof Date ? valor : new Date(valor);
    if (Number.isNaN(f.getTime())) return "";
    const y = f.getFullYear();
    const m = String(f.getMonth() + 1).padStart(2, "0");
    const d = String(f.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  },

  formatearFecha(valor) {
    const iso = this.normalizarFechaISO(valor);
    if (!iso) return "-";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  },

  formatearFechaHora(valor) {
    if (!valor) return "-";
    const f = new Date(String(valor).replace(" ", "T"));
    if (Number.isNaN(f.getTime())) return String(valor);
    return f.toLocaleString("es-VE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    });
  },

  obtenerUsuarioActual() {
    const user = (typeof AppState !== "undefined" && AppState.user) ? AppState.user : {};
    return {
      id: user.id ?? null,
      nombre: String(user.nombre || user.full_name || user.usuario || user.email || "Usuario").trim()
    };
  },

  obtenerNombreCliente(clienteId) {
    const lista = (typeof AppState !== "undefined" && AppState.clientes) ? AppState.clientes : [];
    const cli = lista.find(c => Number(c.id) === Number(clienteId));
    return cli ? (cli.razon_social || cli.nombre || `Cliente #${clienteId}`) : `Cliente #${clienteId}`;
  },

  obtenerInfoCasillero(tipoId) {
    const lista = (typeof AppState !== "undefined" && AppState.tiposCasillero) ? AppState.tiposCasillero : [];
    const tipo = lista.find(t => Number(t.id) === Number(tipoId));
    return {
      nombre: tipo ? (tipo.nombre || `Casillero #${tipoId}`) : `Casillero #${tipoId}`,
      costoBs: Number((tipo && tipo.costo_actual_bs) || 0),
      stockAlmacen: Number((tipo && tipo.stock_almacen_vacios) || 0)
    };
  },

  obtenerTasaCorte(fechaCorte) {
    if (typeof DB !== "undefined" && typeof DB.getTasaPorFecha === "function") {
      return Number(DB.getTasaPorFecha(fechaCorte) || AppState.tasaActual || 1);
    }
    return Number((typeof AppState !== "undefined" && AppState.tasaActual) || 1);
  },

  obtenerClientesActivos() {
    return ((typeof AppState !== "undefined" && AppState.clientes) || [])
      .filter(c => c && c.activo !== false);
  },

  renderOpcionesCliente(filtroTexto = "", clienteSeleccionadoId = "") {
    const q = String(filtroTexto || "").trim().toLowerCase();
    const clientes = this.obtenerClientesActivos();
    const selIdNum = Number(clienteSeleccionadoId || 0);

    const filtrados = clientes.filter(c => {
      if (selIdNum && Number(c.id) === selIdNum) return true;
      if (!q) return true;
      const nombre = String(c.razon_social || c.nombre || "").toLowerCase();
      const rif = String(c.rif_cedula || c.rif || "").toLowerCase();
      const idStr = String(c.id || "");
      return nombre.includes(q) || rif.includes(q) || idStr.includes(q);
    });

    const opciones = filtrados.map(c => {
      const label = c.razon_social || c.nombre || `Cliente #${c.id}`;
      const selected = selIdNum && Number(c.id) === selIdNum ? " selected" : "";
      return `<option value="${c.id}"${selected}>${escapeHtml(label)}</option>`;
    });

    return `<option value="">-- Seleccionar cliente (${filtrados.length}) --</option>${opciones.join("")}`;
  },

  filtrarSelectorCliente() {
    const inputBuscar = document.getElementById("ajv-cliente-buscar");
    const selectCli = document.getElementById("ajv-cliente");
    if (!selectCli) return;

    const currentVal = selectCli.value || "";
    const q = (inputBuscar?.value || "").trim().toLowerCase();
    selectCli.innerHTML = this.renderOpcionesCliente(q, currentVal);

    if (!currentVal && q) {
      const clientes = this.obtenerClientesActivos();
      const matches = clientes.filter(c => {
        const nombre = String(c.razon_social || c.nombre || "").toLowerCase();
        const rif = String(c.rif_cedula || c.rif || "").toLowerCase();
        return nombre.includes(q) || rif.includes(q);
      });
      if (matches.length === 1) {
        selectCli.value = String(matches[0].id);
      }
    }

    this.actualizarPreview();
  },

  // =========================================================================
  // 2. RENDER PRINCIPAL (FORMULARIO + BITÁCORA DE AUDITORÍA)
  // =========================================================================
  render(container) {
    if (!container) return;

    const tiposCasillero = (typeof AppState !== "undefined" && AppState.tiposCasillero) || [];
    const usuario = this.obtenerUsuarioActual();
    const hoy = this.fechaHoyISO();

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <h3>Ajuste de Inventario — Vacíos Pendientes (Stock Inicial)</h3>
            <p class="muted" style="margin:4px 0 0; font-size:0.82rem;">
              Registra el stock inicial de vacíos/casilleros pendientes del cliente y suma su monto al saldo pendiente de casilleros sin alterar facturas anteriores.
            </p>
          </div>
          <div style="font-size:0.8rem; text-align:right;" class="muted">
            <div>Usuario: <strong>${escapeHtml(usuario.nombre)}</strong></div>
            <div>Registro auditable con fecha y hora</div>
          </div>
        </div>

        <form id="form-ajuste-vacios">
          <div class="grid-4">
            <div class="form-group">
              <label>Cliente</label>
              <input
                type="text"
                id="ajv-cliente-buscar"
                placeholder="Escribir nombre o RIF para filtrar..."
                autocomplete="off"
                style="margin-bottom:6px;"
              />
              <select id="ajv-cliente" required>
                ${this.renderOpcionesCliente("", "")}
              </select>
            </div>

            <div class="form-group">
              <label>Tipo de Casillero</label>
              <select id="ajv-casillero" required>
                <option value="">-- Seleccionar casillero --</option>
                ${tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs || 0)})</option>`).join("")}
              </select>
            </div>

            <div class="form-group">
              <label>Vacíos Pendientes (Stock Inicial)</label>
              <input type="number" id="ajv-cantidad" min="1" step="1" value="1" required />
            </div>

            <div class="form-group">
              <label>Fecha de Corte</label>
              <input type="date" id="ajv-fecha" value="${hoy}" required />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label>Motivo / Observación</label>
              <input type="text" id="ajv-motivo" value="Stock inicial de vacíos pendientes" required />
            </div>

            <div class="form-group">
              <label>Referencia</label>
              <input type="text" id="ajv-referencia" value="AJUSTE_INICIAL_VACIOS" required />
            </div>
          </div>

          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div id="ajv-preview" style="font-size:0.85rem;">${this.renderPreviewHtml()}</div>
            <span class="badge badge-info">SUMA A SALDO PENDIENTE DE VACÍOS</span>
          </div>

          <div style="display:flex; justify-content:flex-end; gap:8px;">
            <button type="submit" class="btn btn-primary" id="btn-ajv-guardar">Guardar Ajuste Inicial</button>
            <button type="button" class="btn btn-outline" id="btn-ajv-limpiar">Limpiar</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div>
            <h3>Registro Auditable de Ajustes Iniciales</h3>
            <span class="muted" style="font-size:0.8rem;">Quién lo registró, fecha y hora exacta, cantidad, monto pendiente, motivo y estado</span>
          </div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <input type="text" id="ajv-buscar" placeholder="Buscar cliente, motivo o usuario..." style="min-width:210px;" />
            <select id="ajv-estado-filtro">
              <option value="">Todos</option>
              <option value="ACTIVO">Activos</option>
              <option value="REVERTIDO">Revertidos</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btn-ajv-actualizar">Actualizar</button>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th># / FECHA Y HORA</th>
                <th>USUARIO</th>
                <th>CLIENTE</th>
                <th>CASILLERO / CANTIDAD</th>
                <th>CORTE / REFERENCIA / MOTIVO</th>
                <th>ESTADO</th>
                <th>ACCIÓN</th>
              </tr>
            </thead>
            <tbody id="tbody-ajv-auditoria">
              ${this.renderFilasAuditoria(this.obtenerFilasFiltradas())}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.enlazarEventos();
    this.cargarAuditoria();
  },

  renderPreviewHtml() {
    const clienteId = document.getElementById("ajv-cliente")?.value || "";
    const tipoId = document.getElementById("ajv-casillero")?.value || "";
    const cantidad = Math.max(0, parseInt(document.getElementById("ajv-cantidad")?.value || "0", 10) || 0);
    const fechaCorte = document.getElementById("ajv-fecha")?.value || this.fechaHoyISO();
    const usuario = this.obtenerUsuarioActual();

    const nombreCliente = clienteId ? this.obtenerNombreCliente(clienteId) : "Sin seleccionar";
    const infoCasillero = tipoId ? this.obtenerInfoCasillero(tipoId) : { nombre: "Sin seleccionar", costoBs: 0 };
    const valorRefBs = cantidad * infoCasillero.costoBs;
    const tasa = this.obtenerTasaCorte(fechaCorte);
    const valorRefUsd = valorRefBs / Math.max(0.0001, tasa);

    return `
      Cliente: <strong>${escapeHtml(nombreCliente)}</strong> ·
      Casillero: <strong>${escapeHtml(infoCasillero.nombre)}</strong> ·
      Vacíos: <strong>${cantidad}</strong> ·
      Saldo Pend. Bs.: <strong>${fmtBs(valorRefBs)}</strong> (${typeof fmtUSD === "function" ? fmtUSD(valorRefUsd) : `$ ${valorRefUsd.toFixed(2)}`}) ·
      Corte: <strong>${escapeHtml(this.formatearFecha(fechaCorte))}</strong> ·
      Por: <strong>${escapeHtml(usuario.nombre)}</strong>
    `;
  },

  actualizarPreview() {
    const box = document.getElementById("ajv-preview");
    if (box) box.innerHTML = this.renderPreviewHtml();
  },

  // =========================================================================
  // 3. CONSULTA, FILTRADO Y TABLA DE AUDITORÍA
  // =========================================================================
  async cargarAuditoria() {
    if (typeof supabaseClient === "undefined" || !supabaseClient || typeof supabaseClient.from !== "function") {
      this.actualizarTablaAuditoria();
      return;
    }

    try {
      const { data, error } = await supabaseClient
        .from("ajustes_vacios_iniciales")
        .select("*")
        .order("creado_en", { ascending: false })
        .limit(200);

      if (!error && Array.isArray(data)) {
        this.estado.historial = data;
      }
    } catch (_) {}

    this.actualizarTablaAuditoria();
  },

  obtenerFilasFiltradas() {
    const texto = (document.getElementById("ajv-buscar")?.value || "").trim().toLowerCase();
    const estadoFiltro = (document.getElementById("ajv-estado-filtro")?.value || "").trim().toUpperCase();

    return (this.estado.historial || []).filter(fila => {
      const est = String(fila.estado || "ACTIVO").toUpperCase();
      if (estadoFiltro && est !== estadoFiltro) return false;
      if (!texto) return true;

      const cliente = this.obtenerNombreCliente(fila.cliente_id).toLowerCase();
      const casillero = this.obtenerInfoCasillero(fila.tipo_casillero_id).nombre.toLowerCase();
      const usuario = String(fila.creado_por_nombre || "").toLowerCase();
      const motivo = String(fila.motivo || "").toLowerCase();
      const ref = String(fila.referencia || "").toLowerCase();
      const id = String(fila.id || "").toLowerCase();

      return (
        cliente.includes(texto) ||
        casillero.includes(texto) ||
        usuario.includes(texto) ||
        motivo.includes(texto) ||
        ref.includes(texto) ||
        id.includes(texto)
      );
    });
  },

  renderFilasAuditoria(filas) {
    if (!filas || !filas.length) {
      return `<tr><td colspan="7" class="text-center muted">No hay ajustes iniciales registrados.</td></tr>`;
    }

    return filas.map(r => {
      const est = String(r.estado || "ACTIVO").toUpperCase();
      const esRevertido = est === "REVERTIDO";
      const badgeClass = esRevertido ? "badge-danger" : "badge-success";
      const casillero = this.obtenerInfoCasillero(r.tipo_casillero_id);
      const cantidad = Number(r.cantidad_vacios || 0);
      const montoRefBs = Number(r.monto_referencial_bs ?? (cantidad * casillero.costoBs));

      const detalleReversion = esRevertido
        ? `<div style="font-size:0.72rem; color:#991b1b; margin-top:3px;">
             Revertido por <strong>${escapeHtml(r.revertido_por_nombre || "Usuario")}</strong> · ${escapeHtml(this.formatearFechaHora(r.revertido_en))}
             ${r.motivo_reversion ? `<br/>Motivo: ${escapeHtml(r.motivo_reversion)}` : ""}
           </div>`
        : "";

      return `
        <tr>
          <td>
            <div><strong>#${escapeHtml(String(r.id || "-"))}</strong></div>
            <div style="font-size:0.75rem; color:#475569;">${escapeHtml(this.formatearFechaHora(r.creado_en))}</div>
          </td>
          <td><strong>${escapeHtml(r.creado_por_nombre || "Usuario")}</strong></td>
          <td><strong>${escapeHtml(this.obtenerNombreCliente(r.cliente_id))}</strong></td>
          <td>
            <div><strong>${escapeHtml(casillero.nombre)}</strong>: <strong>${cantidad}</strong> vacíos</div>
            <div style="font-size:0.74rem; color:#64748b;">Saldo Pend. Bs.: ${fmtBs(montoRefBs)}</div>
          </td>
          <td>
            <div>Corte: <strong>${escapeHtml(this.formatearFecha(r.fecha_corte))}</strong> · <span class="muted">${escapeHtml(r.referencia || "AJUSTE_INICIAL_VACIOS")}</span></div>
            <div style="font-size:0.76rem; color:#334155;">${escapeHtml(r.motivo || "-")}</div>
            ${detalleReversion}
          </td>
          <td><span class="badge ${badgeClass}">${escapeHtml(est)}</span></td>
          <td class="actions-cell">
            ${
              esRevertido
                ? `<span class="muted" style="font-size:0.75rem;">Revertido</span>`
                : `<button type="button" class="btn btn-danger btn-sm" onclick="AjusteInventarioVaciosModule.revertirAjuste(${r.id})">Revertir</button>`
            }
          </td>
        </tr>
      `;
    }).join("");
  },

  actualizarTablaAuditoria() {
    const tbody = document.getElementById("tbody-ajv-auditoria");
    if (!tbody) return;
    tbody.innerHTML = this.renderFilasAuditoria(this.obtenerFilasFiltradas());
  },

  // =========================================================================
  // 4. EVENTOS, GUARDADO Y REVERSIÓN AUDITABLE
  // =========================================================================
  enlazarEventos() {
    const buscarCliEl = document.getElementById("ajv-cliente-buscar");
    if (buscarCliEl) {
      buscarCliEl.addEventListener("input", () => this.filtrarSelectorCliente());
      buscarCliEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          const selectCli = document.getElementById("ajv-cliente");
          if (selectCli && !selectCli.value) {
            const firstOption = Array.from(selectCli.options).find(opt => opt.value !== "");
            if (firstOption) {
              e.preventDefault();
              selectCli.value = firstOption.value;
              this.actualizarPreview();
            }
          }
        }
      });
    }

    ["ajv-cliente", "ajv-casillero", "ajv-cantidad", "ajv-fecha"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => this.actualizarPreview());
      el.addEventListener("change", () => this.actualizarPreview());
    });

    ["ajv-buscar", "ajv-estado-filtro"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => this.actualizarTablaAuditoria());
      el.addEventListener("change", () => this.actualizarTablaAuditoria());
    });

    document.getElementById("btn-ajv-actualizar")?.addEventListener("click", async () => {
      await this.cargarAuditoria();
      showToast("Registro de auditoría actualizado", "success");
    });

    document.getElementById("btn-ajv-limpiar")?.addEventListener("click", () => {
      this.limpiarFormulario();
    });

    document.getElementById("form-ajuste-vacios")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await this.guardarAjuste();
    });
  },

  limpiarFormulario() {
    const form = document.getElementById("form-ajuste-vacios");
    if (form) form.reset();

    const buscarCliEl = document.getElementById("ajv-cliente-buscar");
    if (buscarCliEl) buscarCliEl.value = "";

    const selectCli = document.getElementById("ajv-cliente");
    if (selectCli) selectCli.innerHTML = this.renderOpcionesCliente("", "");

    const fechaEl = document.getElementById("ajv-fecha");
    if (fechaEl) fechaEl.value = this.fechaHoyISO();

    const cantEl = document.getElementById("ajv-cantidad");
    if (cantEl) cantEl.value = "1";

    const motivoEl = document.getElementById("ajv-motivo");
    if (motivoEl) motivoEl.value = "Stock inicial de vacíos pendientes";

    const refEl = document.getElementById("ajv-referencia");
    if (refEl) refEl.value = "AJUSTE_INICIAL_VACIOS";

    this.actualizarPreview();
  },

  async guardarAjuste() {
    const clienteId = parseInt(document.getElementById("ajv-cliente")?.value || "0", 10);
    const tipoCasilleroId = parseInt(document.getElementById("ajv-casillero")?.value || "0", 10);
    const cantidad = parseInt(document.getElementById("ajv-cantidad")?.value || "0", 10);
    const fechaCorte = document.getElementById("ajv-fecha")?.value || this.fechaHoyISO();
    const motivo = (document.getElementById("ajv-motivo")?.value || "").trim() || "Stock inicial de vacíos pendientes";
    const referencia = (document.getElementById("ajv-referencia")?.value || "").trim() || "AJUSTE_INICIAL_VACIOS";

    if (!clienteId || !tipoCasilleroId || !cantidad || cantidad <= 0) {
      return showToast("Selecciona un cliente, un casillero y una cantidad mayor a 0", "error");
    }

    const usuario = this.obtenerUsuarioActual();
    const casillero = this.obtenerInfoCasillero(tipoCasilleroId);
    const montoRefBs = Number((cantidad * casillero.costoBs).toFixed(2));
    const tasaCorte = this.obtenerTasaCorte(fechaCorte);
    const montoRefUsd = Number((montoRefBs / Math.max(0.0001, tasaCorte)).toFixed(2));
    const ahoraISO = new Date().toISOString();
    const fechaMovISO = `${String(fechaCorte).slice(0, 10)}T12:00:00`;

    const { data: creado, error: errAudit } = await supabaseClient
      .from("ajustes_vacios_iniciales")
      .insert([{
        cliente_id: clienteId,
        tipo_casillero_id: tipoCasilleroId,
        cantidad_vacios: cantidad,
        costo_referencial_bs: casillero.costoBs,
        monto_referencial_bs: montoRefBs,
        fecha_corte: fechaCorte,
        motivo,
        referencia,
        estado: "ACTIVO",
        creado_por_id: usuario.id,
        creado_por_nombre: usuario.nombre,
        creado_en: ahoraISO
      }])
      .select()
      .single();

    if (errAudit) {
      return showToast(`Error al guardar auditoría: ${errAudit.message}`, "error");
    }

    const { error: errMov } = await supabaseClient
      .from("movimientos_casilleros")
      .insert([{
        entidad: "CLIENTE",
        cliente_id: clienteId,
        proveedor_id: null,
        factura_id: null,
        compra_id: null,
        tipo_casillero_id: tipoCasilleroId,
        tipo_movimiento: "AJUSTE_INICIAL",
        cantidad,
        monto_bs: montoRefBs,
        referencia: `${referencia} #${creado.id}`,
        fecha_movimiento: fechaMovISO,
        usuario_nombre: usuario.nombre,
        origen_ajuste: "AJUSTE_INVENTARIO_INICIAL",
        ajuste_inicial_id: creado.id,
        es_saldo_inicial: true
      }]);

    if (errMov) {
      await supabaseClient
        .from("ajustes_vacios_iniciales")
        .update({
          estado: "REVERTIDO",
          revertido_por_nombre: "Sistema",
          revertido_en: new Date().toISOString(),
          motivo_reversion: `Error al insertar movimiento: ${errMov.message}`
        })
        .eq("id", creado.id);

      return showToast(`Error al registrar vacíos iniciales: ${errMov.message}`, "error");
    }

    this.estado.historial.unshift(creado);
    this.limpiarFormulario();
    this.actualizarTablaAuditoria();

    if (typeof App !== "undefined" && typeof App.reloadAll === "function") {
      try {
        await App.reloadAll();
        if (typeof App.navigate === "function") {
          App.navigate("ajuste-inventario-vacios");
        }
      } catch (_) {}
    }

    showToast(
      `Ajuste #${creado.id} guardado: +${cantidad} vacíos (${fmtBs(montoRefBs)} / ${typeof fmtUSD === "function" ? fmtUSD(montoRefUsd) : `$${montoRefUsd.toFixed(2)}`})`,
      "success"
    );
  },

  async revertirAjuste(ajusteId) {
    const registro = (this.estado.historial || []).find(r => Number(r.id) === Number(ajusteId));
    if (!registro || String(registro.estado || "").toUpperCase() === "REVERTIDO") return;

    const clienteNombre = this.obtenerNombreCliente(registro.cliente_id);
    const motivoRev = prompt(
      `Motivo de reversión para el ajuste #${registro.id} (${clienteNombre}, ${registro.cantidad_vacios} vacíos):`,
      "Corrección de stock inicial"
    );
    if (motivoRev === null) return;

    const usuario = this.obtenerUsuarioActual();
    const ahoraISO = new Date().toISOString();
    const motivoFinal = (motivoRev || "").trim() || "Revertido manualmente";

    const { error: errUpd } = await supabaseClient
      .from("ajustes_vacios_iniciales")
      .update({
        estado: "REVERTIDO",
        revertido_por_nombre: usuario.nombre,
        revertido_en: ahoraISO,
        motivo_reversion: motivoFinal
      })
      .eq("id", registro.id);

    if (errUpd) {
      return showToast(`No se pudo revertir el ajuste: ${errUpd.message}`, "error");
    }

    try {
      await supabaseClient
        .from("movimientos_casilleros")
        .delete()
        .eq("ajuste_inicial_id", registro.id);
    } catch (_) {}

    registro.estado = "REVERTIDO";
    registro.revertido_por_nombre = usuario.nombre;
    registro.revertido_en = ahoraISO;
    registro.motivo_reversion = motivoFinal;

    if (typeof App !== "undefined" && typeof App.reloadAll === "function") {
      try {
        await App.reloadAll();
        if (typeof App.navigate === "function") {
          App.navigate("ajuste-inventario-vacios");
        }
      } catch (_) {}
    }

    this.actualizarTablaAuditoria();
    showToast(`Ajuste #${registro.id} revertido y saldo actualizado`, "success");
  }
};
