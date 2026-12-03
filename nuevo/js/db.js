const supabaseClient = window.supabase.createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  }
);

async function safeSelect(tableName, orderCol = null, ascending = true, limitNum = null) {
  try {
    let query = supabaseClient.from(tableName).select("*");
    if (orderCol) query = query.order(orderCol, { ascending });
    if (limitNum) query = query.limit(limitNum);
    const { data, error } = await query;
    return { data: data || [], error: error || null };
  } catch (err) {
    return { data: [], error: err };
  }
}

const DB = {
  async loadAll() {
    const [
      empresaRes,
      rolesRes,
      usuariosRes,
      tasasRes,
      clientesRes,
      proveedoresRes,
      categoriasRes,
      casillerosRes,
      histCasRes,
      movCasRes,
      productosRes,
      kardexRes,
      comprasRes,
      comprasDetRes,
      pedidosRes,
      pedidosDetRes,
      facturasRes,
      facturasDetRes,
      consolCargaRes,
      consolRes,
      cobranzasRes,
      pagosProvRes
    ] = await Promise.all([
      safeSelect("empresa", "id", true, 1),
      safeSelect("roles", "id", true),
      safeSelect("usuarios", "id", true),
      safeSelect("historial_tasa_cambiaria", "registrado_en", false),
      safeSelect("clientes", "id", false),
      safeSelect("proveedores", "id", true),
      safeSelect("categorias", "nombre", true),
      safeSelect("tipos_casillero", "id", true),
      safeSelect("historial_precio_casillero", "registrado_en", false),
      safeSelect("movimientos_casilleros", "fecha_movimiento", false),
      safeSelect("productos", "id", false),
      safeSelect("kardex_productos", "registrado_en", false),
      safeSelect("compras", "creado_en", false),
      safeSelect("compras_detalle", "id", true),
      safeSelect("pedidos", "creado_en", false),
      safeSelect("pedidos_detalle", "id", true),
      safeSelect("facturas", "facturado_en", false),
      safeSelect("facturas_detalle", "id", true),
      safeSelect("consolidaciones_carga", "creado_en", false),
      safeSelect("consolidaciones", "id", false),
      safeSelect("cobranzas_clientes", "registrado_en", false),
      safeSelect("pagos_proveedores", "registrado_en", false)
    ]);

    if (usuariosRes.error) {
      throw new Error(`Tabla usuarios: ${usuariosRes.error.message}`);
    }
    if (rolesRes.error) {
      throw new Error(`Tabla roles: ${rolesRes.error.message}`);
    }

    AppState.empresa = (empresaRes.data && empresaRes.data[0]) || null;
    AppState.roles = rolesRes.data || [];
    const roleMap = Object.fromEntries(AppState.roles.map(r => [r.id, r.nombre]));
    AppState.usuarios = (usuariosRes.data || []).map(u => ({
      ...u,
      rol_nombre: roleMap[u.rol_id] || "Usuario"
    }));
    AppState.historialTasas = tasasRes.data || [];
    AppState.tasaActual = AppState.historialTasas.length > 0
      ? Number(AppState.historialTasas[0].tasa_bs)
      : 1;

    AppState.clientes = clientesRes.data || [];
    AppState.proveedores = proveedoresRes.data || [];
    AppState.categorias = categoriasRes.data || [];
    AppState.tiposCasillero = casillerosRes.data || [];
    AppState.historialCasilleros = histCasRes.data || [];
    AppState.movimientosCasilleros = movCasRes.data || [];
    AppState.productos = productosRes.data || [];
    AppState.kardex = kardexRes.data || [];
    AppState.compras = comprasRes.data || [];
    AppState.comprasDetalle = comprasDetRes.data || [];
    AppState.pedidos = pedidosRes.data || [];
    AppState.pedidosDetalle = pedidosDetRes.data || [];
    AppState.facturas = facturasRes.data || [];
    AppState.facturasDetalle = facturasDetRes.data || [];
    AppState.consolidaciones =
      (consolRes.data && consolRes.data.length ? consolRes.data : consolCargaRes.data) || [];
    AppState.cobranzas = cobranzasRes.data || [];
    AppState.pagosProveedores = pagosProvRes.data || [];

    if (AppState.user) {
      const updatedSelf = AppState.usuarios.find(u => u.id === AppState.user.id);
      if (updatedSelf) AppState.user = updatedSelf;
    }
  },

  getTasaPorFecha(fechaStr) {
    if (!fechaStr || !AppState.historialTasas.length) return AppState.tasaActual;
    const match = AppState.historialTasas.find(t => t.fecha_vigencia <= fechaStr);
    return match ? Number(match.tasa_bs) : AppState.tasaActual;
  }
};
