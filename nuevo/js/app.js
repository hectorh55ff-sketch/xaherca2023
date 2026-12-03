const MODULES = {
  admin: { title: "Administrativo", handler: AdminModule },
  clientes: { title: "Clientes", handler: ClientesModule },
  productos: { title: "Productos y Casilleros", handler: ProductosModule },
  compras: { title: "Compras y Cuentas por Pagar", handler: ComprasModule },
  pedidos: { title: "Pedidos (Preventa)", handler: PedidosModule },
  facturacion: { title: "Facturación", handler: FacturacionModule },
  consolidacion: { title: "Consolidación de Carga", handler: ConsolidacionModule },
  cobranza: { title: "Cobranza y Pagos a Proveedores", handler: CobranzaModule }
};

function showToast(msg, type = "info") {
  const el = document.getElementById("global-feedback");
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

const App = {
  async init() {
    document.getElementById("btn-close-modal").addEventListener("click", closeModal);
    document.getElementById("modal-overlay").addEventListener("click", (e) => {
      if (e.target.id === "modal-overlay") closeModal();
    });

    document.getElementById("btn-open-sidebar").addEventListener("click", () => {
      document.getElementById("sidebar").classList.add("open");
      document.getElementById("sidebar-backdrop").classList.remove("hidden");
    });

    const closeSide = () => {
      document.getElementById("sidebar").classList.remove("open");
      document.getElementById("sidebar-backdrop").classList.add("hidden");
    };
    document.getElementById("btn-close-sidebar").addEventListener("click", closeSide);
    document.getElementById("sidebar-backdrop").addEventListener("click", closeSide);

    document.getElementById("btn-refresh-all").addEventListener("click", () => this.reloadAll());
    document.getElementById("btn-logout").addEventListener("click", () => {
      AppState.user = null;
      document.getElementById("app-shell").classList.add("hidden");
      document.getElementById("login-screen").classList.remove("hidden");
      document.getElementById("login-form").reset();
    });

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        const mod = btn.dataset.module;
        if (!hasPerm(mod, "ver")) {
          return showToast("No tienes permiso para acceder a este módulo", "error");
        }
        this.navigate(mod);
        closeSide();
      });
    });

    document.getElementById("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("login-error");
      errBox.classList.add("hidden");

      const uLogin = document.getElementById("login-user").value.trim();
      const pass = document.getElementById("login-pass").value.trim();

      try {
        await DB.loadAll();
        const found = AppState.usuarios.find(
          u => u.usuario_login.toLowerCase() === uLogin.toLowerCase() && u.clave_acceso === pass
        );
        if (!found) {
          errBox.textContent = "Usuario o clave incorrectos.";
          errBox.classList.remove("hidden");
          return;
        }
        if (!found.activo) {
          errBox.textContent = "Este usuario está desactivado.";
          errBox.classList.remove("hidden");
          return;
        }

        AppState.user = found;
        document.getElementById("login-screen").classList.add("hidden");
        document.getElementById("app-shell").classList.remove("hidden");
        this.syncHeaderAndPerms();
        const firstAllowed = Object.keys(MODULES).find(m => hasPerm(m, "ver")) || "admin";
        this.navigate(firstAllowed);
      } catch (err) {
        errBox.textContent = `Error de conexión SQL: ${err.message}`;
        errBox.classList.remove("hidden");
      }
    });
  },

  syncHeaderAndPerms() {
    const emp = AppState.empresa || {};
    document.getElementById("sidebar-empresa-nombre").textContent = emp.nombre || "DistriERP";
    document.getElementById("sidebar-empresa-rif").textContent = `RIF: ${emp.rif || "-"}`;
    document.getElementById("sidebar-tasa").textContent = fmtTasa(AppState.tasaActual);
    document.getElementById("session-user-name").textContent = AppState.user.nombre;
    document.getElementById("session-user-rol").textContent = AppState.user.rol_nombre;

    document.querySelectorAll(".nav-item").forEach(btn => {
      const mod = btn.dataset.module;
      btn.style.display = hasPerm(mod, "ver") ? "flex" : "none";
    });
  },

  navigate(modKey) {
    const mod = MODULES[modKey];
    if (!mod) return;
    AppState.currentModule = modKey;

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.module === modKey);
    });
    document.getElementById("module-title").textContent = mod.title;
    const container = document.getElementById("module-container");
    mod.handler.render(container);
  },

  async reloadAll() {
    try {
      await DB.loadAll();
      this.syncHeaderAndPerms();
      this.navigate(AppState.currentModule);
      showToast("Datos sincronizados con SQL", "success");
    } catch (err) {
      showToast(`Error SQL: ${err.message}`, "error");
    }
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
