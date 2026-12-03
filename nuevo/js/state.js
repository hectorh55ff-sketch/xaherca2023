// Estado en memoria RAM exclusivamente (cero localStorage / cero sessionStorage)
const AppState = {
  user: null,
  empresa: null,
  tasaActual: 1,
  historialTasas: [],
  usuarios: [],
  roles: [],
  clientes: [],
  proveedores: [],
  categorias: [],
  tiposCasillero: [],
  historialCasilleros: [],
  movimientosCasilleros: [],
  productos: [],
  kardex: [],
  compras: [],
  comprasDetalle: [],
  pedidos: [],
  pedidosDetalle: [],
  facturas: [],
  facturasDetalle: [],
  consolidaciones: [],
  cobranzas: [],
  pagosProveedores: [],
  currentModule: "admin"
};

function hasPerm(modulo, accion = "ver") {
  if (!AppState.user) return false;
  const rol = (AppState.user.rol_nombre || "").toLowerCase();
  if (rol === "gerente") return true;
  const perms = AppState.user.permisos || {};
  return Boolean(perms[modulo] && perms[modulo][accion]);
}

function fmtUSD(val) {
  const n = Number(val || 0);
  return `$ ${n.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtBs(val) {
  const n = Number(val || 0);
  return `Bs. ${n.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtTasa(val) {
  const n = Number(val || 0);
  return `Bs. ${n.toLocaleString("es-VE", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

function fmtFechaHora(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleString("es-VE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function fmtFecha(iso) {
  if (!iso) return "-";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return d.toLocaleDateString("es-VE");
}

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
