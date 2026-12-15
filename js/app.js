const MODULES = {
  admin: { title: "Administrativo", handler: AdminModule },
  clientes: { title: "Clientes", handler: ClientesModule },
  productos: { title: "Productos y Casilleros", handler: ProductosModule },
  compras: { title: "Compras y Cuentas por Pagar", handler: ComprasModule },const MODULES = {
  admin: { title: "Administrativo", handler: AdminModule },
  clientes: { title: "Clientes", handler: ClientesModule },
  productos: { title: "Productos y Casilleros", handler: ProductosModule },
  compras: { title: "Compras y Cuentas por Pagar", handler: ComprasModule },
  "ajuste-inventario-vacios": {
    title: "Ajuste de Inventario — Vacíos Iniciales",
    handler: typeof AjusteInventarioVaciosModule !== "undefined" ? AjusteInventarioVaciosModule : null
  },
  pedidos: { title: "Pedidos (Preventa)", handler: PedidosModule },
  facturacion: { title: "Facturación", handler: FacturacionModule },
  consolidacion: { title: "Consolidación de Carga", handler: ConsolidacionModule },
  cobranza: { title: "Cobranza y Pagos a Proveedores", handler: CobranzaModule },
  reportes: { title: "Reportes y Análisis", handler: ReportesModule }
};

const SESSION_STORAGE_KEY = "distrierp_session_user_v1";

function showToast(msg, type = "info") {
  const el = document.getElementById("global-feedback");
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${type}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.className = "toast hidden";
  }, 3500);
}

function openModal(title, html) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = html;
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

function savePersistedUser(userObj) {
  try {
    if (userObj) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userObj));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch (_) {}
}

function readPersistedUser() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function parseUserPerms(rawPerms) {
  if (!rawPerms) return null;
  if (typeof rawPerms === "string") {
    try {
      return JSON.parse(rawPerms);
    } catch (_) {
      return null;
    }
  }
  return typeof rawPerms === "object" ? rawPerms : null;
}

function resolveUserRoleName(userObj) {
  if (!userObj) return "Usuario";
  if (userObj.rol_nombre) return userObj.rol_nombre;
  if (userObj.rol) return userObj.rol;
  const roles = (typeof AppState !== "undefined" && Array.isArray(AppState.roles)) ? AppState.roles : [];
  const found = roles.find(r => Number(r.id) === Number(userObj.rol_id));
  return found ? found.nombre : "Usuario";
}

function safeHasPerm(mod, action = "ver") {
  const u = (typeof AppState !== "undefined" && AppState.user) || null;
  if (!u || u.activo === false) return false;

  let modKey = String(mod || "").trim().toLowerCase();
  if (modKey === "ajuste-inventario-vacios") {
    modKey = "compras";
  }
  const actKey = String(action || "ver").trim().toLowerCase();
  const perms = parseUserPerms(u.permisos);

  // Si el usuario tiene permisos explícitos configurados, respetar estrictamente lo tildado/destildado
  if (perms && perms[modKey] && typeof perms[modKey] === "object") {
    if (Object.prototype.hasOwnProperty.call(perms[modKey], actKey)) {
      return perms[modKey][actKey] === true;
    }
    if (actKey !== "ver" && Object.prototype.hasOwnProperty.call(perms[modKey], "ver")) {
      return perms[modKey].ver === true;
    }
    return false;
  }

  // Si tiene objeto de permisos pero el módulo no está habilitado allí, denegar
  if (perms && Object.keys(perms).length > 0) {
    return false;
  }

  // Respaldo solo si el usuario no tiene matriz de permisos guardada
  if (typeof hasPerm === "function") {
    try {
      return Boolean(hasPerm(modKey, actKey));
    } catch (_) {
      return false;
    }
  }

  return false;
}

const App = {
  hasUserPerm(mod, action = "ver") {
    return safeHasPerm(mod, action);
  },

  enrichUser(userObj) {
    if (!userObj) return null;
    const usuarios = (typeof AppState !== "undefined" && Array.isArray(AppState.usuarios)) ? AppState.usuarios : [];
    const latest = usuarios.find(
      u => (userObj.id != null && Number(u.id) === Number(userObj.id)) ||
           (userObj.usuario_login && String(u.usuario_login || "").toLowerCase() === String(userObj.usuario_login).toLowerCase())
    );
    const merged = { ...(latest || {}), ...userObj };
    if (latest && latest.permisos !== undefined) merged.permisos = latest.permisos;
    if (latest && latest.activo !== undefined) merged.activo = latest.activo;
    merged.rol_nombre = latest?.rol_nombre || userObj.rol_nombre || resolveUserRoleName(merged);
    return merged;
  },

  enterAppShell(userObj, preferredMod = null) {
    const activeUser = this.enrichUser(userObj);
    AppState.user = activeUser;
    savePersistedUser(activeUser);

    const loginScreen = document.getElementById("login-screen");
    const appShell = document.getElementById("app-shell");
    if (loginScreen) loginScreen.classList.add("hidden");
    if (appShell) appShell.classList.remove("hidden");

    this.syncHeaderAndPerms();

    const firstAllowed =
      preferredMod && safeHasPerm(preferredMod, "ver")
        ? preferredMod
        : Object.keys(MODULES).find(m => safeHasPerm(m, "ver")) || null;

    if (!firstAllowed) {
      const container = document.getElementById("module-container");
      if (container) {
        container.innerHTML = `<div class="card"><h3>Sin módulos habilitados</h3><p class="muted">Este usuario no tiene permisos de lectura activos.</p></div>`;
      }
      return;
    }

    this.navigate(firstAllowed);
  },

  async init() {
    document.getElementById("btn-close-modal")?.addEventListener("click", closeModal);
    document.getElementById("modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-overlay") closeModal();
    });

    document.getElementById("btn-open-sidebar")?.addEventListener("click", () => {
      document.getElementById("sidebar")?.classList.add("open");
      document.getElementById("sidebar-backdrop")?.classList.remove("hidden");
    });

    const closeSide = () => {
      document.getElementById("sidebar")?.classList.remove("open");
      document.getElementById("sidebar-backdrop")?.classList.add("hidden");
    };
    document.getElementById("btn-close-sidebar")?.addEventListener("click", closeSide);
    document.getElementById("sidebar-backdrop")?.addEventListener("click", closeSide);

    document.getElementById("btn-refresh-all")?.addEventListener("click", () => this.reloadAll());

    document.getElementById("btn-logout")?.addEventListener("click", () => {
      AppState.user = null;
      savePersistedUser(null);
      document.getElementById("app-shell")?.classList.add("hidden");
      document.getElementById("login-screen")?.classList.remove("hidden");
      document.getElementById("login-form")?.reset();
      closeSide();
    });

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        const mod = btn.dataset.module;
        if (!safeHasPerm(mod, "ver")) {
          return showToast("No tienes permiso para acceder a este módulo", "error");
        }
        this.navigate(mod);
        closeSide();
      });
    });

    const savedUser = readPersistedUser();
    if (savedUser && savedUser.activo !== false) {
      try {
        await DB.loadAll();
        const freshUser = (AppState.usuarios || []).find(
          u => String(u.id) === String(savedUser.id) ||
               String(u.usuario_login || "").toLowerCase() === String(savedUser.usuario_login || "").toLowerCase()
        ) || savedUser;

        if (freshUser && freshUser.activo !== false) {
          this.enterAppShell(freshUser, AppState.currentModule);
          return;
        }
      } catch (_) {
        this.enterAppShell(savedUser, AppState.currentModule);
        return;
      }
    }

    document.getElementById("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("login-error");
      if (errBox) errBox.classList.add("hidden");

      const uLogin = (document.getElementById("login-user")?.value || "").trim();
      const pass = (document.getElementById("login-pass")?.value || "").trim();

      try {
        await DB.loadAll();
        const usuarios = Array.isArray(AppState.usuarios) ? AppState.usuarios : [];
        const found = usuarios.find(
          u => String(u.usuario_login || "").toLowerCase() === uLogin.toLowerCase() &&
               String(u.clave_acceso || "") === pass
        );

        if (!found) {
          if (errBox) {
            errBox.textContent = "Usuario o clave incorrectos.";
            errBox.classList.remove("hidden");
          }
          return;
        }

        if (found.activo === false) {
          if (errBox) {
            errBox.textContent = "Este usuario está desactivado.";
            errBox.classList.remove("hidden");
          }
          return;
        }

        this.enterAppShell(found);
      } catch (err) {
        if (errBox) {
          errBox.textContent = `Error de conexión SQL: ${err.message || err}`;
          errBox.classList.remove("hidden");
        }
      }
    });
  },

  syncHeaderAndPerms() {
    const emp = AppState.empresa || {};
    const empNameEl = document.getElementById("sidebar-empresa-nombre");
    const empRifEl = document.getElementById("sidebar-empresa-rif");
    const tasaEl = document.getElementById("sidebar-tasa");
    const userNameEl = document.getElementById("session-user-name");
    const userRolEl = document.getElementById("session-user-rol");

    if (empNameEl) empNameEl.textContent = emp.nombre || "DistriERP";
    if (empRifEl) empRifEl.textContent = `RIF: ${emp.rif || "-"}`;
    if (tasaEl) tasaEl.textContent = typeof fmtTasa === "function" ? fmtTasa(AppState.tasaActual) : String(AppState.tasaActual || "0,0000");
    if (userNameEl) userNameEl.textContent = AppState.user?.nombre || "Usuario";
    if (userRolEl) userRolEl.textContent = resolveUserRoleName(AppState.user);

    document.querySelectorAll(".nav-item").forEach(btn => {
      const mod = btn.dataset.module;
      btn.style.display = safeHasPerm(mod, "ver") ? "flex" : "none";
    });
  },

  navigate(modKey) {
    if (!safeHasPerm(modKey, "ver")) {
      return showToast("No tienes permiso para acceder a este módulo", "error");
    }
    const mod = MODULES[modKey];
    if (!mod || !mod.handler || typeof mod.handler.render !== "function") return;
    AppState.currentModule = modKey;

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.module === modKey);
    });

    const titleEl = document.getElementById("module-title");
    if (titleEl) titleEl.textContent = mod.title;

    const container = document.getElementById("module-container");
    if (container) {
      mod.handler.render(container);
    }
  },

  async reloadAll() {
    try {
      await DB.loadAll();
      if (AppState.user) {
        AppState.user = this.enrichUser(AppState.user);
        savePersistedUser(AppState.user);
      }
      this.syncHeaderAndPerms();
      const targetMod = safeHasPerm(AppState.currentModule, "ver")
        ? AppState.currentModule
        : Object.keys(MODULES).find(m => safeHasPerm(m, "ver")) || "admin";
      this.navigate(targetMod);
      showToast("Datos sincronizados con SQL", "success");
    } catch (err) {
      showToast(`Error SQL: ${err.message || err}`, "error");
    }
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
```[cite: 10]

Asegúrate de que en `js/modules/` el archivo tenga exactamente el nombre `ajuste-inventario-vacios.js` (igual que en `index.html`) y que el usuario con el que entras tenga `compras.ver = true`[cite: 8, 9, 10]. Una vez subidos `index.html`, `app.js` y `js/modules/ajuste-inventario-vacios.js`, recarga la página (o haz clic en **Actualizar**) y debería aparecer en el menú[cite: 8, 9, 10].
  "ajuste-inventario-vacios": {
    title: "Ajuste de Inventario — Vacíos Iniciales",
    handler: typeof AjusteInventarioVaciosModule !== "undefined" ? AjusteInventarioVaciosModule : null
  },
  pedidos: { title: "Pedidos (Preventa)", handler: PedidosModule },
  facturacion: { title: "Facturación", handler: FacturacionModule },
  consolidacion: { title: "Consolidación de Carga", handler: ConsolidacionModule },
  cobranza: { title: "Cobranza y Pagos a Proveedores", handler: CobranzaModule },
  reportes: { title: "Reportes y Análisis", handler: ReportesModule }
};

const SESSION_STORAGE_KEY = "distrierp_session_user_v1";

function showToast(msg, type = "info") {
  const el = document.getElementById("global-feedback");
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${type}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.className = "toast hidden";
  }, 3500);
}

function openModal(title, html) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = html;
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

function savePersistedUser(userObj) {
  try {
    if (userObj) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(userObj));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch (_) {}
}

function readPersistedUser() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function parseUserPerms(rawPerms) {
  if (!rawPerms) return null;
  if (typeof rawPerms === "string") {
    try {
      return JSON.parse(rawPerms);
    } catch (_) {
      return null;
    }
  }
  return typeof rawPerms === "object" ? rawPerms : null;
}

function resolveUserRoleName(userObj) {
  if (!userObj) return "Usuario";
  if (userObj.rol_nombre) return userObj.rol_nombre;
  if (userObj.rol) return userObj.rol;
  const roles = (typeof AppState !== "undefined" && Array.isArray(AppState.roles)) ? AppState.roles : [];
  const found = roles.find(r => Number(r.id) === Number(userObj.rol_id));
  return found ? found.nombre : "Usuario";
}

function safeHasPerm(mod, action = "ver") {
  const u = (typeof AppState !== "undefined" && AppState.user) || null;
  if (!u || u.activo === false) return false;

  let modKey = String(mod || "").trim().toLowerCase();
  if (modKey === "ajuste-inventario-vacios") {
    modKey = "compras";
  }
  const actKey = String(action || "ver").trim().toLowerCase();
  const perms = parseUserPerms(u.permisos);

  // Si el usuario tiene permisos explícitos configurados, respetar estrictamente lo tildado/destildado
  if (perms && perms[modKey] && typeof perms[modKey] === "object") {
    if (Object.prototype.hasOwnProperty.call(perms[modKey], actKey)) {
      return perms[modKey][actKey] === true;
    }
    if (actKey !== "ver" && Object.prototype.hasOwnProperty.call(perms[modKey], "ver")) {
      return perms[modKey].ver === true;
    }
    return false;
  }

  // Si tiene objeto de permisos pero el módulo no está habilitado allí, denegar
  if (perms && Object.keys(perms).length > 0) {
    return false;
  }

  // Respaldo solo si el usuario no tiene matriz de permisos guardada
  if (typeof hasPerm === "function") {
    try {
      return Boolean(hasPerm(modKey, actKey));
    } catch (_) {
      return false;
    }
  }

  return false;
}

const App = {
  hasUserPerm(mod, action = "ver") {
    return safeHasPerm(mod, action);
  },

  enrichUser(userObj) {
    if (!userObj) return null;
    const usuarios = (typeof AppState !== "undefined" && Array.isArray(AppState.usuarios)) ? AppState.usuarios : [];
    const latest = usuarios.find(
      u => (userObj.id != null && Number(u.id) === Number(userObj.id)) ||
           (userObj.usuario_login && String(u.usuario_login || "").toLowerCase() === String(userObj.usuario_login).toLowerCase())
    );
    const merged = { ...(latest || {}), ...userObj };
    if (latest && latest.permisos !== undefined) merged.permisos = latest.permisos;
    if (latest && latest.activo !== undefined) merged.activo = latest.activo;
    merged.rol_nombre = latest?.rol_nombre || userObj.rol_nombre || resolveUserRoleName(merged);
    return merged;
  },

  enterAppShell(userObj, preferredMod = null) {
    const activeUser = this.enrichUser(userObj);
    AppState.user = activeUser;
    savePersistedUser(activeUser);

    const loginScreen = document.getElementById("login-screen");
    const appShell = document.getElementById("app-shell");
    if (loginScreen) loginScreen.classList.add("hidden");
    if (appShell) appShell.classList.remove("hidden");

    this.syncHeaderAndPerms();

    const firstAllowed =
      preferredMod && safeHasPerm(preferredMod, "ver")
        ? preferredMod
        : Object.keys(MODULES).find(m => safeHasPerm(m, "ver")) || null;

    if (!firstAllowed) {
      const container = document.getElementById("module-container");
      if (container) {
        container.innerHTML = `<div class="card"><h3>Sin módulos habilitados</h3><p class="muted">Este usuario no tiene permisos de lectura activos.</p></div>`;
      }
      return;
    }

    this.navigate(firstAllowed);
  },

  async init() {
    document.getElementById("btn-close-modal")?.addEventListener("click", closeModal);
    document.getElementById("modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-overlay") closeModal();
    });

    document.getElementById("btn-open-sidebar")?.addEventListener("click", () => {
      document.getElementById("sidebar")?.classList.add("open");
      document.getElementById("sidebar-backdrop")?.classList.remove("hidden");
    });

    const closeSide = () => {
      document.getElementById("sidebar")?.classList.remove("open");
      document.getElementById("sidebar-backdrop")?.classList.add("hidden");
    };
    document.getElementById("btn-close-sidebar")?.addEventListener("click", closeSide);
    document.getElementById("sidebar-backdrop")?.addEventListener("click", closeSide);

    document.getElementById("btn-refresh-all")?.addEventListener("click", () => this.reloadAll());

    document.getElementById("btn-logout")?.addEventListener("click", () => {
      AppState.user = null;
      savePersistedUser(null);
      document.getElementById("app-shell")?.classList.add("hidden");
      document.getElementById("login-screen")?.classList.remove("hidden");
      document.getElementById("login-form")?.reset();
      closeSide();
    });

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        const mod = btn.dataset.module;
        if (!safeHasPerm(mod, "ver")) {
          return showToast("No tienes permiso para acceder a este módulo", "error");
        }
        this.navigate(mod);
        closeSide();
      });
    });

    const savedUser = readPersistedUser();
    if (savedUser && savedUser.activo !== false) {
      try {
        await DB.loadAll();
        const freshUser = (AppState.usuarios || []).find(
          u => String(u.id) === String(savedUser.id) ||
               String(u.usuario_login || "").toLowerCase() === String(savedUser.usuario_login || "").toLowerCase()
        ) || savedUser;

        if (freshUser && freshUser.activo !== false) {
          this.enterAppShell(freshUser, AppState.currentModule);
          return;
        }
      } catch (_) {
        this.enterAppShell(savedUser, AppState.currentModule);
        return;
      }
    }

    document.getElementById("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("login-error");
      if (errBox) errBox.classList.add("hidden");

      const uLogin = (document.getElementById("login-user")?.value || "").trim();
      const pass = (document.getElementById("login-pass")?.value || "").trim();

      try {
        await DB.loadAll();
        const usuarios = Array.isArray(AppState.usuarios) ? AppState.usuarios : [];
        const found = usuarios.find(
          u => String(u.usuario_login || "").toLowerCase() === uLogin.toLowerCase() &&
               String(u.clave_acceso || "") === pass
        );

        if (!found) {
          if (errBox) {
            errBox.textContent = "Usuario o clave incorrectos.";
            errBox.classList.remove("hidden");
          }
          return;
        }

        if (found.activo === false) {
          if (errBox) {
            errBox.textContent = "Este usuario está desactivado.";
            errBox.classList.remove("hidden");
          }
          return;
        }

        this.enterAppShell(found);
      } catch (err) {
        if (errBox) {
          errBox.textContent = `Error de conexión SQL: ${err.message || err}`;
          errBox.classList.remove("hidden");
        }
      }
    });
  },

  syncHeaderAndPerms() {
    const emp = AppState.empresa || {};
    const empNameEl = document.getElementById("sidebar-empresa-nombre");
    const empRifEl = document.getElementById("sidebar-empresa-rif");
    const tasaEl = document.getElementById("sidebar-tasa");
    const userNameEl = document.getElementById("session-user-name");
    const userRolEl = document.getElementById("session-user-rol");

    if (empNameEl) empNameEl.textContent = emp.nombre || "DistriERP";
    if (empRifEl) empRifEl.textContent = `RIF: ${emp.rif || "-"}`;
    if (tasaEl) tasaEl.textContent = typeof fmtTasa === "function" ? fmtTasa(AppState.tasaActual) : String(AppState.tasaActual || "0,0000");
    if (userNameEl) userNameEl.textContent = AppState.user?.nombre || "Usuario";
    if (userRolEl) userRolEl.textContent = resolveUserRoleName(AppState.user);

    document.querySelectorAll(".nav-item").forEach(btn => {
      const mod = btn.dataset.module;
      btn.style.display = safeHasPerm(mod, "ver") ? "flex" : "none";
    });
  },

  navigate(modKey) {
    if (!safeHasPerm(modKey, "ver")) {
      return showToast("No tienes permiso para acceder a este módulo", "error");
    }
    const mod = MODULES[modKey];
    if (!mod || !mod.handler || typeof mod.handler.render !== "function") return;
    AppState.currentModule = modKey;

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.module === modKey);
    });

    const titleEl = document.getElementById("module-title");
    if (titleEl) titleEl.textContent = mod.title;

    const container = document.getElementById("module-container");
    if (container) {
      mod.handler.render(container);
    }
  },

  async reloadAll() {
    try {
      await DB.loadAll();
      if (AppState.user) {
        AppState.user = this.enrichUser(AppState.user);
        savePersistedUser(AppState.user);
      }
      this.syncHeaderAndPerms();
      const targetMod = safeHasPerm(AppState.currentModule, "ver")
        ? AppState.currentModule
        : Object.keys(MODULES).find(m => safeHasPerm(m, "ver")) || "admin";
      this.navigate(targetMod);
      showToast("Datos sincronizados con SQL", "success");
    } catch (err) {
      showToast(`Error SQL: ${err.message || err}`, "error");
    }
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
```[cite: 10]

Asegúrate de que en `js/modules/` el archivo tenga exactamente el nombre `ajuste-inventario-vacios.js` (igual que en `index.html`) y que el usuario con el que entras tenga `compras.ver = true`[cite: 8, 9, 10]. Una vez subidos `index.html`, `app.js` y `js/modules/ajuste-inventario-vacios.js`, recarga la página (o haz clic en **Actualizar**) y debería aparecer en el menú[cite: 8, 9, 10].
