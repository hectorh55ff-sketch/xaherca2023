const AjusteInventarioVaciosModule = {
  // =========================================================================
  // 1. ESTADO Y UTILIDADES DE FECHA / USUARIO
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
    return `${y}-${m}-${d}`; },  formatearFecha(valor) { const iso = this.normalizarFechaISO(valor); if (!iso) return "-"; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`;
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
    return cli ? (cli.nombre || cli.razon_social || `Cliente #${clienteId}`) : `Cliente #${clienteId}`;
  },

  obtenerInfoCasillero(tipoId) {
    const lista = (typeof AppState !== "undefined" && AppState.tiposCasillero) ? AppState.tiposCasillero : [];
    const tipo = lista.find(t => Number(t.id) === Number(tipoId));
    return {
      nombre: tipo ? (tipo.nombre || `Casillero #${tipoId}`) : `Casillero #${tipoId}`,
      costoBs: Number((tipo && tipo.costo_actual_bs) || 0)
    };
  },

  // =========================================================================
  // 2. RENDER PRINCIPAL (FORMULARIO + BITÁCORA DE AUDITORÍA)
  // =========================================================================
  render(container) {
    if (!container) return;

    const clientes = ((typeof AppState !== "undefined" && AppState.clientes) || [])
      .filter(c => c && c.activo !== false);
    const tiposCasillero = (typeof AppState !== "undefined" && AppState.tiposCasillero) || [];
    const usuario = this.obtenerUsuarioActual();
    const hoy = this.fechaHoyISO();

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <h3>Ajuste de Inventario — Vacíos Pendientes (Stock Inicial)</h3>
            <p class="muted" style="margin:4px 0 0; font-size:0.82rem;">
              Carga vacíos/casilleros pendientes de stock inicial por cliente sin tocar facturas, cuentas por cobrar ni saldos actuales.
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
              <select id="ajv-cliente" required>
                <option value="">-- Seleccionar cliente --</option>
                ${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.nombre \vert{}\vert{} c.razon_social \vert{}\vert{} `Cliente #${c.id}`)}</option>`).join("")}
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
            <span class="badge badge-warning">NO ALTERA FACTURAS NI SALDOS ACTUALES</span>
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
            <span class="muted" style="font-size:0.8rem;">Quién lo registró, fecha y hora exacta, cantidad, motivo y estado</span>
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
