const AdminModule = {
  getDefaultPerms() {
    return {
      admin: { ver: true, editar: true },
      clientes: { ver: true, crear: true, editar: true },
      productos: { ver: true, crear: true, editar: true, eliminar: true },
      casilleros: { ver: true, editar: true },
      compras: { ver: true, crear: true },
      pedidos: { ver: true, crear: true },
      facturacion: { ver: true, procesar: true },
      consolidacion: { ver: true, crear: true },
      cobranza: { ver: true, registrar: true },
      reportes: { ver: true, exportar: true }
    };
  },

  normalizePerms(rawPerms) {
    let parsed = rawPerms;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch (_) {
        parsed = {};
      }
    }
    if (!parsed || typeof parsed !== "object") {
      parsed = {};
    }

    const schema = {
      admin: ["ver", "editar"],
      clientes: ["ver", "crear", "editar"],
      productos: ["ver", "crear", "editar", "eliminar"],
      casilleros: ["ver", "editar"],
      compras: ["ver", "crear"],
      pedidos: ["ver", "crear"],
      facturacion: ["ver", "procesar"],
      consolidacion: ["ver", "crear"],
      cobranza: ["ver", "registrar"],
      reportes: ["ver", "exportar"]
    };

    const clean = {};
    for (const [mod, actions] of Object.entries(schema)) {
      clean[mod] = {};
      const modPerms = parsed[mod] && typeof parsed[mod] === "object" ? parsed[mod] : {};
      for (const act of actions) {
        clean[mod][act] = Boolean(modPerms[act]);
      }
    }
    return clean;
  },

  getRolesDisponibles() {
    const dbRoles = Array.isArray(AppState.roles) ? AppState.roles.filter(Boolean) : [];
    if (dbRoles.length > 0) return dbRoles;

    return [
      { id: 1, nombre: "Gerente" },
      { id: 2, nombre: "Supervisor" },
      { id: 3, nombre: "Vendedor / Preventa" },
      { id: 4, nombre: "Facturación" },
      { id: 5, nombre: "Almacén / Despacho" },
      { id: 6, nombre: "Cobranza / Caja" },
      { id: 7, nombre: "Reportes / Auditoría" }
    ];
  },

  getRolNombreById(rolId) {
    const roles = this.getRolesDisponibles();
    const match = roles.find(r => Number(r.id) === Number(rolId));
    return match ? match.nombre : "Usuario";
  },

  getPresetPermsByRoleName(roleName = "") {
    const rol = String(roleName || "").trim().toLowerCase();
    const base = {
      admin: { ver: false, editar: false },
      clientes: { ver: false, crear: false, editar: false },
      productos: { ver: false, crear: false, editar: false, eliminar: false },
      casilleros: { ver: false, editar: false },
      compras: { ver: false, crear: false },
      pedidos: { ver: false, crear: false },
      facturacion: { ver: false, procesar: false },
      consolidacion: { ver: false, crear: false },
      cobranza: { ver: false, registrar: false },
      reportes: { ver: false, exportar: false }
    };

    if (rol.includes("gerente")) {
      return this.getDefaultPerms();
    }
    if (rol.includes("supervisor")) {
      return {
        ...base,
        clientes: { ver: true, crear: true, editar: true },
        productos: { ver: true, crear: true, editar: true, eliminar: false },
        casilleros: { ver: true, editar: true },
        compras: { ver: true, crear: true },
        pedidos: { ver: true, crear: true },
        facturacion: { ver: true, procesar: true },
        consolidacion: { ver: true, crear: true },
        cobranza: { ver: true, registrar: true },
        reportes: { ver: true, exportar: true }
      };
    }
    if (rol.includes("vendedor") || rol.includes("preventa")) {
      return {
        ...base,
        clientes: { ver: true, crear: true, editar: true },
        productos: { ver: true, crear: false, editar: false, eliminar: false },
        pedidos: { ver: true, crear: true }
      };
    }
    if (rol.includes("factur")) {
      return {
        ...base,
        clientes: { ver: true, crear: true, editar: true },
        productos: { ver: true, crear: false, editar: false, eliminar: false },
        pedidos: { ver: true, crear: false },
        facturacion: { ver: true, procesar: true }
      };
    }
    if (rol.includes("almac") || rol.includes("despacho")) {
      return {
        ...base,
        productos: { ver: true, crear: true, editar: true, eliminar: false },
        casilleros: { ver: true, editar: true },
        compras: { ver: true, crear: true },
        consolidacion: { ver: true, crear: true }
      };
    }
    if (rol.includes("cobranza") || rol.includes("caja")) {
      return {
        ...base,
        clientes: { ver: true, crear: false, editar: true },
        casilleros: { ver: true, editar: true },
        cobranza: { ver: true, registrar: true }
      };
    }
    if (rol.includes("reporte") || rol.includes("auditor")) {
      return {
        ...base,
        reportes: { ver: true, exportar: true }
      };
    }

    return base;
  },

  render(container) {
    const emp = AppState.empresa || {};
    const redes = emp.redes_sociales || {};
    const roles = this.getRolesDisponibles();
    const usuarios = Array.isArray(AppState.usuarios) ? AppState.usuarios : [];
    const historialTasas = Array.isArray(AppState.historialTasas) ? AppState.historialTasas : [];

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Tasa Cambiaria Vigente</div>
          <div class="kpi-value">${fmtTasa(AppState.tasaActual)}</div>
          <div class="kpi-sub">Actualizada en base de datos</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Usuarios Activos</div>
          <div class="kpi-value">${usuarios.filter(u => u.activo !== false).length}</div>
          <div class="kpi-sub">Total registrados: ${usuarios.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Registros de Tasa</div>
          <div class="kpi-value">${historialTasas.length}</div>
          <div class="kpi-sub">Auditoría fecha/hora/usuario</div>
        </div>
      </div>

      <div class="grid-2">
        <!-- DATOS DE LA EMPRESA -->
        <div class="card">
          <div class="card-header">
            <h3>Datos de la Empresa</h3>
          </div>
          <form id="form-empresa">
            <div class="grid-2">
              <div class="form-group">
                <label>Nombre o Razón Social</label>
                <input type="text" id="emp-nombre" value="${escapeHtml(emp.nombre || "")}" required />
              </div>
              <div class="form-group">
                <label>RIF</label>
                <input type="text" id="emp-rif" value="${escapeHtml(emp.rif || "")}" required />
              </div>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>Teléfonos</label>
                <input type="text" id="emp-telefonos" value="${escapeHtml(emp.telefonos || "")}" />
              </div>
              <div class="form-group">
                <label>Correo Electrónico</label>
                <input type="email" id="emp-correo" value="${escapeHtml(emp.correo || "")}" />
              </div>
            </div>
            <div class="form-group">
              <label>Dirección</label>
              <textarea id="emp-direccion" rows="2">${escapeHtml(emp.direccion || "")}</textarea>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>Instagram</label>
                <input type="text" id="emp-ig" value="${escapeHtml(redes.instagram || "")}" />
              </div>
              <div class="form-group">
                <label>WhatsApp</label>
                <input type="text" id="emp-wa" value="${escapeHtml(redes.whatsapp || "")}" />
              </div>
              <div class="form-group">
                <label>Facebook</label>
                <input type="text" id="emp-fb" value="${escapeHtml(redes.facebook || "")}" />
              </div>
              <div class="form-group">
                <label>TikTok</label>
                <input type="text" id="emp-tt" value="${escapeHtml(redes.tiktok || "")}" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Guardar Datos de Empresa</button>
            ${emp.actualizado_en ? `<p class="muted" style="margin-top:8px;">Última edición: ${escapeHtml(emp.actualizado_por || "")} — ${fmtFechaHora(emp.actualizado_en)}</p>` : ""}
          </form>
        </div>

        <!-- TASA CAMBIARIA E HISTORIAL -->
        <div class="card">
          <div class="card-header">
            <h3>Tasa Cambiaria (Bs / USD)</h3>
          </div>
          <form id="form-tasa">
            <div class="grid-2">
              <div class="form-group">
                <label>Nueva Tasa (Bs.)</label>
                <input type="number" step="0.0001" min="0.0001" id="tasa-valor" value="${AppState.tasaActual}" required />
              </div>
              <div class="form-group">
                <label>Fecha de Vigencia</label>
                <input type="date" id="tasa-fecha" value="${new Date().toISOString().slice(0, 10)}" required />
              </div>
            </div>
            <button type="submit" class="btn btn-accent">Registrar Nueva Tasa</button>
          </form>

          <div class="table-responsive" style="margin-top:16px; max-height:260px;">
            <table>
              <thead>
                <tr>
                  <th>Tasa</th>
                  <th>Vigencia</th>
                  <th>Usuario</th>
                  <th>Fecha / Hora</th>
                </tr>
              </thead>
              <tbody>
                ${historialTasas.map(t => `
                  <tr>
                    <td><strong>${fmtTasa(t.tasa_bs)}</strong></td>
                    <td>${fmtFecha(t.fecha_vigencia)}</td>
                    <td>${escapeHtml(t.usuario_nombre)}</td>
                    <td>${fmtFechaHora(t.registrado_en)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- USUARIOS Y PERMISOS -->
      <div class="card">
        <div class="card-header">
          <h3>Creación y Control de Usuarios y Permisos</h3>
        </div>
        <form id="form-usuario">
          <input type="hidden" id="usr-id" />
          <div class="grid-4">
            <div class="form-group">
              <label>Nombre Completo</label>
              <input type="text" id="usr-nombre" required />
            </div>
            <div class="form-group">
              <label>Usuario de Acceso</label>
              <input type="text" id="usr-login" required />
            </div>
            <div class="form-group">
              <label>Clave</label>
              <input type="text" id="usr-clave" required />
            </div>
            <div class="form-group">
              <label>Rol</label>
              <select id="usr-rol">
                ${roles.map(r => `<option value="${r.id}">${escapeHtml(r.nombre)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="form-group">
            <label>Permisos por Módulo y Función</label>
            <div class="perm-grid" id="perm-matrix">
              ${this.renderPermBoxes(this.getDefaultPerms())}
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary" id="btn-save-user">Guardar Usuario</button>
            <button type="button" class="btn btn-outline" id="btn-reset-user">Limpiar formulario</button>
          </div>
        </form>

        <div class="table-responsive" style="margin-top:18px;">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Auditoría Creación / Edición</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${usuarios.map(u => {
                const rolLabel = u.rol_nombre || this.getRolNombreById(u.rol_id);
                return `
                  <tr>
                    <td><strong>${escapeHtml(u.nombre)}</strong></td>
                    <td>${escapeHtml(u.usuario_login)}</td>
                    <td><span class="badge badge-info">${escapeHtml(rolLabel)}</span></td>
                    <td>
                      <span class="badge ${u.activo !== false ? "badge-success" : "badge-danger"}">
                        ${u.activo !== false ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div style="font-size:0.78rem;">Creado: ${escapeHtml(u.creado_por || "-")} (${fmtFechaHora(u.creado_en)})</div>
                      ${u.modificado_en ? `<div style="font-size:0.78rem;" class="muted">Editado: ${escapeHtml(u.modificado_por || "-")} (${fmtFechaHora(u.modificado_en)})</div>` : ""}
                    </td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-outline btn-sm" onclick="AdminModule.editUser(${u.id})">Editar</button>
                      <button type="button" class="btn btn-warning btn-sm" onclick="AdminModule.toggleUser(${u.id}, ${u.activo === false})">
                        ${u.activo !== false ? "Desactivar" : "Activar"}
                      </button>
                      <button type="button" class="btn btn-danger btn-sm" onclick="AdminModule.deleteUser(${u.id})">Eliminar</button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents();
  },

  renderPermBoxes(perms) {
    const normalized = this.normalizePerms(perms);
    const modulos = [
      ["admin", "Administrativo", ["ver", "editar"]],
      ["clientes", "Clientes", ["ver", "crear", "editar"]],
      ["productos", "Productos", ["ver", "crear", "editar", "eliminar"]],
      ["casilleros", "Casilleros", ["ver", "editar"]],
      ["compras", "Compras", ["ver", "crear"]],
      ["pedidos", "Pedidos", ["ver", "crear"]],
      ["facturacion", "Facturación", ["ver", "procesar"]],
      ["consolidacion", "Consolidación", ["ver", "crear"]],
      ["cobranza", "Cobranza y Pagos", ["ver", "registrar"]],
      ["reportes", "Reportes", ["ver", "exportar"]]
    ];

    return modulos.map(([key, label, actions]) => {
      const p = normalized[key] || {};
      return `
        <div class="perm-box">
          <strong>${label}</strong>
          ${actions.map(act => `
            <label class="checkbox-inline">
              <input type="checkbox" class="perm-check" data-mod="${key}" data-act="${act}" ${p[act] === true ? "checked" : ""} />
              ${act.toUpperCase()}
            </label>
          `).join("")}
        </div>
      `;
    }).join("");
  },

  collectPerms() {
    const result = this.normalizePerms({});
    document.querySelectorAll(".perm-check").forEach(chk => {
      const mod = chk.dataset.mod;
      const act = chk.dataset.act;
      if (result[mod] && Object.prototype.hasOwnProperty.call(result[mod], act)) {
        result[mod][act] = Boolean(chk.checked);
      }
    });
    return result;
  },

  bindEvents() {
    document.getElementById("form-empresa").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!App.hasUserPerm("admin", "editar")) return showToast("Sin permiso para editar empresa", "error");

      const payload = {
        nombre: document.getElementById("emp-nombre").value.trim(),
        rif: document.getElementById("emp-rif").value.trim(),
        telefonos: document.getElementById("emp-telefonos").value.trim(),
        correo: document.getElementById("emp-correo").value.trim(),
        direccion: document.getElementById("emp-direccion").value.trim(),
        redes_sociales: {
          instagram: document.getElementById("emp-ig").value.trim(),
          whatsapp: document.getElementById("emp-wa").value.trim(),
          facebook: document.getElementById("emp-fb").value.trim(),
          tiktok: document.getElementById("emp-tt").value.trim()
        },
        actualizado_por: AppState.user.nombre,
        actualizado_en: new Date().toISOString()
      };

      const { error } = AppState.empresa
        ? await supabaseClient.from("empresa").update(payload).eq("id", AppState.empresa.id)
        : await supabaseClient.from("empresa").insert([payload]);

      if (error) return showToast(error.message, "error");
      showToast("Datos de empresa guardados en SQL", "success");
      await App.reloadAll();
    });

    document.getElementById("form-tasa").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!App.hasUserPerm("admin", "editar")) return showToast("Sin permiso para actualizar tasa", "error");

      const tasa = parseFloat(document.getElementById("tasa-valor").value);
      const fecha = document.getElementById("tasa-fecha").value;

      const { error } = await supabaseClient.from("historial_tasa_cambiaria").insert([{
        tasa_bs: tasa,
        fecha_vigencia: fecha,
        usuario_nombre: AppState.user.nombre
      }]);

      if (error) return showToast(error.message, "error");
      showToast("Nueva tasa cambiaria registrada", "success");
      await App.reloadAll();
    });

    document.getElementById("usr-rol")?.addEventListener("change", (e) => {
      const rolNombre = this.getRolNombreById(e.target.value);
      const preset = this.getPresetPermsByRoleName(rolNombre);
      document.getElementById("perm-matrix").innerHTML = this.renderPermBoxes(preset);
    });

    document.getElementById("form-usuario").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!App.hasUserPerm("admin", "editar")) return showToast("Sin permiso para gestionar usuarios", "error");

      const id = document.getElementById("usr-id").value;
      const rolId = parseInt(document.getElementById("usr-rol").value, 10);
      const rolNombre = this.getRolNombreById(rolId);
      const permisos = this.collectPerms();

      const base = {
        nombre: document.getElementById("usr-nombre").value.trim(),
        usuario_login: document.getElementById("usr-login").value.trim(),
        clave_acceso: document.getElementById("usr-clave").value.trim(),
        rol_id: rolId,
        permisos
      };

      let res;
      if (id) {
        res = await supabaseClient.from("usuarios").update({
          ...base,
          modificado_por: AppState.user.nombre,
          modificado_en: new Date().toISOString()
        }).eq("id", parseInt(id, 10));
      } else {
        res = await supabaseClient.from("usuarios").insert([{
          ...base,
          activo: true,
          creado_por: AppState.user.nombre
        }]);
      }

      if (res.error) return showToast(res.error.message, "error");

      if (id && Number(id) === Number(AppState.user && AppState.user.id)) {
        AppState.user = { ...AppState.user, ...base, rol_nombre: rolNombre };
        savePersistedUser(AppState.user);
      }

      showToast(id ? "Usuario actualizado" : "Usuario creado", "success");
      await App.reloadAll();
    });

    document.getElementById("btn-reset-user").addEventListener("click", () => {
      document.getElementById("usr-id").value = "";
      document.getElementById("form-usuario").reset();
      document.getElementById("perm-matrix").innerHTML = this.renderPermBoxes(this.getDefaultPerms());
    });
  },

  editUser(id) {
    const u = (AppState.usuarios || []).find(x => Number(x.id) === Number(id));
    if (!u) return;
    document.getElementById("usr-id").value = u.id;
    document.getElementById("usr-nombre").value = u.nombre || "";
    document.getElementById("usr-login").value = u.usuario_login || "";
    document.getElementById("usr-clave").value = u.clave_acceso || "";
    document.getElementById("usr-rol").value = u.rol_id || "";
    document.getElementById("perm-matrix").innerHTML = this.renderPermBoxes(u.permisos || {});
    window.scrollTo({ top: document.getElementById("form-usuario").offsetTop - 80, behavior: "smooth" });
  },

  async toggleUser(id, activo) {
    if (!App.hasUserPerm("admin", "editar")) return showToast("Sin permiso", "error");
    const { error } = await supabaseClient.from("usuarios").update({
      activo: Boolean(activo),
      modificado_por: AppState.user.nombre,
      modificado_en: new Date().toISOString()
    }).eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("Estado de usuario actualizado", "success");
    await App.reloadAll();
  },

  async deleteUser(id) {
    if (!App.hasUserPerm("admin", "editar")) return showToast("Sin permiso", "error");
    if (Number(id) === Number(AppState.user.id)) return showToast("No puedes eliminar tu propio usuario activo", "error");
    if (!confirm("¿Eliminar definitivamente este usuario?")) return;
    const { error } = await supabaseClient.from("usuarios").delete().eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("Usuario eliminado", "success");
    await App.reloadAll();
  }
};
