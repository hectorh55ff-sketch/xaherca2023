const MODULES = {
  admin: { title: "Administrativo", handler: AdminModule },
  clientes: { title: "Clientes", handler: ClientesModule },
  productos: { title: "Productos y Casilleros", handler: ProductosModule },
  compras: { title: "Compras y Cuentas por Pagar", handler: ComprasModule },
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

function safeHasPerm(mod, action = "ver") {
  if (mod === "reportes") {
    const u = (typeof AppState !== "undefined" && AppState.user) || null;
    const rol = String((u && u.rol_nombre) || (u && u.rol) || "").toLowerCase();
    if (rol.includes("gerente") || rol.includes("admin")) return true;
    const p = u && u.permisos && u.permisos.reportes;
    if (p && typeof p === "object") {
      return Boolean(p[action] ?? p.ver ?? p.exportar);
    }
  }

  if (typeof hasPerm !== "function") return true;
  try {
    return Boolean(hasPerm(mod, action));
  } catch (_) {
    return true;
  }
}

const App = {
  enterAppShell(userObj, preferredMod = null) {
    AppState.user = userObj;
    savePersistedUser(userObj);

    const loginScreen = document.getElementById("login-screen");
    const appShell = document.getElementById("app-shell");
    if (loginScreen) loginScreen.classList.add("hidden");
    if (appShell) appShell.classList.remove("hidden");

    this.syncHeaderAndPerms();

    const firstAllowed =
      preferredMod && safeHasPerm(preferredMod, "ver")
        ? preferredMod
        : Object.keys(MODULES).find(m => safeHasPerm(m, "ver")) || "admin";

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
    if (userRolEl) userRolEl.textContent = AppState.user?.rol_nombre || "Rol";

    document.querySelectorAll(".nav-item").forEach(btn => {
      const mod = btn.dataset.module;
      btn.style.display = safeHasPerm(mod, "ver") ? "flex" : "none";
    });
  },

  navigate(modKey) {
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
      this.syncHeaderAndPerms();
      this.navigate(AppState.currentModule || "admin");
      showToast("Datos sincronizados con SQL", "success");
    } catch (err) {
      showToast(`Error SQL: ${err.message || err}`, "error");
    }
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
