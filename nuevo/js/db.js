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
      consolRes,
      cobranzasRes,
      pagosProvRes
    ] = await Promise.all([
      supabaseClient.from("empresa").select("*").order("id", { ascending: true }).limit(1),
      supabaseClient.from("roles").select("*").order("id", { ascending: true }),
      supabaseClient.from("usuarios").select("*").order("id", { ascending: true }),
      supabaseClient.from("historial_tasa_cambiaria").select("*").order("registrado_en", { ascending: false }),
      supabaseClient.from("clientes").select("*").order("id", { ascending: false }),
      supabaseClient.from("proveedores").select("*").order("id", { ascending: true }),
      supabaseClient.from("categorias").select("*").order("nombre", { ascending: true }),
      supabaseClient.from("tipos_casillero").select("*").order("id", { ascending: true }),
      supabaseClient.from("historial_precio_casillero").select("*").order("registrado_en", { ascending: false }),
      supabaseClient.from("movimientos_casilleros").select("*").order("fecha_movimiento", { ascending: false }),
      supabaseClient.from("productos").select("*").order("id", { ascending: false }),
      supabaseClient.from("kardex_productos").select("*").order("registrado_en", { ascending: false }),
      supabaseClient.from("compras").select("*").order("creado_en", { ascending: false }),
      supabaseClient.from("compras_detalle").select("*").order("id", { ascending: true }),
      supabaseClient.from("pedidos").select("*").order("creado_en", { ascending: false }),
      supabaseClient.from("pedidos_detalle").select("*").order("id", { ascending: true }),
      supabaseClient.from("facturas").select("*").order("facturado_en", { ascending: false }),
      supabaseClient.from("facturas_detalle").select("*").order("id", { ascending: true }),
      supabaseClient.from("consolidaciones_carga").select("*").order("creado_en", { ascending: false }),
      supabaseClient.from("cobranzas_clientes").select("*").order("registrado_en", { ascending: false }),
      supabaseClient.from("pagos_proveedores").select("*").order("registrado_en", { ascending: false })
    ]);

    const errors = [
      empresaRes.error, rolesRes.error, usuariosRes.error, tasasRes.error,
      clientesRes.error, proveedoresRes.error, categoriasRes.error, casillerosRes.error,
      histCasRes.error, movCasRes.error, productosRes.error, kardexRes.error,
      comprasRes.error, comprasDetRes.error, pedidosRes.error, pedidosDetRes.error,
      facturasRes.error, facturasDetRes.error, consolRes.error, cobranzasRes.error,
      pagosProvRes.error
    ].filter(Boolean);

    if (errors.length > 0) {
      throw new Error(errors[0].message);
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
    AppState.consolidaciones = consolRes.data || [];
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
