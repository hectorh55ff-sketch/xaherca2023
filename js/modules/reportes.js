const ReportesModule = {
  activeTab: "cxc_analisis",
  expandedClienteId: null,
  filters: {
    search: "",
    clienteId: "",
    proveedorId: "",
    tipoCasilleroId: "",
    categoriaId: "",
    estado: "TODOS", // TODOS | PENDIENTE | VENCIDA | PAGADA | CON_SALDO | CON_CASILLEROS
    condicion: "TODOS", // TODOS | CONTADO | CREDITO
    ruta: "",
    fechaDesde: "",
    fechaHasta: "",
    saldoMinUsd: "",
    ordenarPor: "monto_desc" // monto_desc | monto_asc | dias_desc | dias_asc | nombre_asc | nombre_desc | stock_desc
  },

  parseDate(val) {
    if (!val) return null;
    const d = new Date(String(val).length <= 10 ? `${val}T00:00:00` : val);
    return Number.isNaN(d.getTime()) ? null : d;
  },

  diasVencidos(fechaVencimiento) {
    const vence = this.parseDate(fechaVencimiento);
    if (!vence) return 0;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    vence.setHours(0, 0, 0, 0);
    const diffMs = hoy.getTime() - vence.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  },

  clasificarAging(dias) {
    if (dias <= 0) return "Al día / Por vencer";
    if (dias <= 15) return "1 - 15 días";
    if (dias <= 30) return "16 - 30 días";
    if (dias <= 60) return "31 - 60 días";
    return "+60 días";
  },

  getTasaRef() {
    return Number(AppState.tasaActual || 1);
  },

  getCategoriasList() {
    const cats = AppState.categorias || [];
    const map = new Map();
    for (const c of cats) {
      const id = String(c.id ?? c.nombre ?? "");
      const nombre = String(c.nombre || c.descripcion || "").trim();
      if (nombre) map.set(id, { id, nombre });
    }
    for (const p of (AppState.productos || [])) {
      const cid = p.categoria_id !== undefined && p.categoria_id !== null && p.categoria_id !== "" ? String(p.categoria_id) : "";
      const cnom = String(p.categoria_nombre || p.categoria || "").trim();
      if (cnom && !map.has(cid || cnom)) {
        map.set(cid || cnom, { id: cid || cnom, nombre: cnom });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  },

  getCostoCajaUsd(prod = {}) {
    const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));

    const packCandidates = [
      prod.costo_compra_usd,
      prod.costo_empaque_usd,
      prod.costo_caja_usd,
      prod.costo_bulto_usd,
      prod.costo_empaque,
      prod.costo_caja,
      prod.costo_compra
    ];

    for (const pVal of packCandidates) {
      if (pVal !== undefined && pVal !== null && pVal !== "") {
        const pNum = Number(pVal);
        if (!Number.isNaN(pNum) && pNum > 0) return pNum;
      }
    }

    const unitCandidates = [
      prod.costo_unitario_usd,
      prod.costo_unidad_usd,
      prod.costo_usd,
      prod.costo_unitario,
      prod.precio_costo_usd,
      prod.precio_costo,
      prod.costo
    ];

    for (const val of unitCandidates) {
      if (val !== undefined && val !== null && val !== "") {
        const num = Number(val);
        if (!Number.isNaN(num) && num > 0) return num * upe;
      }
    }

    const pid = Number(prod.id);
    if (pid && Array.isArray(AppState.comprasDetalle)) {
      const det = [...AppState.comprasDetalle]
        .reverse()
        .find(d => Number(d.producto_id) === pid && (Number(d.costo_unitario_usd || d.precio_unitario_usd || d.costo_usd || d.subtotal_usd || 0) > 0));

      if (det) {
        const cantDet = Math.max(1, Number(det.cantidad || 1));
        const undDet = Math.max(1, Number(det.unidades_totales || (det.venta_por_unidad ? cantDet : cantDet * upe)));
        const costoLinea = Number(det.costo_unitario_usd ?? det.precio_unitario_usd ?? det.costo_usd ?? 0);
        if (costoLinea > 0) {
          return det.venta_por_unidad ? (costoLinea * upe) : costoLinea;
        }
        const subDet = Number(det.subtotal_usd || 0);
        if (subDet > 0) return (subDet / undDet) * upe;
      }
    }

    return 0;
  },

  getCostoUnitarioUsd(prod = {}) {
    const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));
    const costoCaja = this.getCostoCajaUsd(prod);
    if (costoCaja > 0) return costoCaja / upe;

    const unitCandidates = [
      prod.costo_unitario_usd,
      prod.costo_unidad_usd,
      prod.costo_usd,
      prod.costo_unitario,
      prod.precio_costo_usd,
      prod.precio_costo,
      prod.costo
    ];

    for (const val of unitCandidates) {
      if (val !== undefined && val !== null && val !== "") {
        const num = Number(val);
        if (!Number.isNaN(num) && num > 0) return num;
      }
    }

    return 0;
  },

  formatDesgloseStock(stockUnd, upe, presentacion = "caja") {
    const undTotal = Math.max(0, Math.floor(Number(stockUnd || 0)));
    const factor = Math.max(1, Math.floor(Number(upe || 1)));
    const nomEmp = String(presentacion || "caja").trim() || "caja";
    const nomEmpPlural = nomEmp.toLowerCase().endsWith("s") ? nomEmp : `${nomEmp}s`;

    if (factor <= 1) {
      return `${undTotal} und`;
    }

    const cajas = Math.floor(undTotal / factor);
    const sueltas = undTotal % factor;
    const etiquetaCajas = `${cajas} ${cajas === 1 ? nomEmp : nomEmpPlural}`;

    if (sueltas > 0) {
      return `${etiquetaCajas} + ${sueltas} und`;
    }
    return `${etiquetaCajas} (0 und sueltas)`;
  },

  getClienteKey(row) {
    const cid = Number(row?.cliente_id || 0);
    if (cid > 0) return `id:${cid}`;
    return `name:${String(row?.cliente_nombre || "Cliente").trim().toLowerCase()}`;
  },

  getFilteredInventario() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;
    const tasa = this.getTasaRef();

    const cats = AppState.categorias || [];
    const catMap = Object.fromEntries(cats.map(c => [Number(c.id), c.nombre || c.descripcion || ""]));

    const productos = AppState.productos || [];

    return productos
      .map(p => {
        const stockUnd = Number(p.stock_unidades ?? p.stock ?? 0);
        const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
        const costoCajaUsd = this.getCostoCajaUsd(p);
        const costoUnitUsd = upe > 1 && costoCajaUsd > 0 ? (costoCajaUsd / upe) : this.getCostoUnitarioUsd(p);
        const totalUsd = stockUnd * costoUnitUsd;
        const totalBs = totalUsd * tasa;
        const cajasCompletas = upe > 1 ? Math.floor(Math.max(0, stockUnd) / upe) : 0;
        const unidadesSueltas = upe > 1 ? (Math.max(0, Math.floor(stockUnd)) % upe) : Math.max(0, Math.floor(stockUnd));
        const empaques = stockUnd / upe;
        const llevaCas = Boolean(p.lleva_casillero);
        const casillerosDisp = llevaCas ? Math.floor(stockUnd / upe) : 0;
        const categoriaNombre = p.categoria_nombre || catMap[Number(p.categoria_id)] || p.categoria || "Sin categoría";
        const presentacionProd = p.presentacion || "caja";

        return {
          ...p,
          sku_codigo: p.sku || p.codigo || p.id,
          nombre_prod: p.nombre || p.descripcion || "Producto",
          categoria_nombre: categoriaNombre,
          presentacion_prod: presentacionProd,
          stock_und_num: stockUnd,
          upe_num: upe,
          cajas_completas_num: cajasCompletas,
          unidades_sueltas_num: unidadesSueltas,
          desglose_stock_str: this.formatDesgloseStock(stockUnd, upe, presentacionProd),
          empaques_num: empaques,
          costo_caja_usd_num: costoCajaUsd,
          costo_unit_usd_num: costoUnitUsd,
          total_usd_num: totalUsd,
          total_bs_num: totalBs,
          lleva_casillero_bool: llevaCas,
          casilleros_disp_num: casillerosDisp
        };
      })
      .filter(row => {
        if (f.estado === "CON_SALDO" && row.stock_und_num <= 0) return false;
        if (f.estado === "CON_CASILLEROS" && row.casilleros_disp_num <= 0) return false;

        if (f.tipoCasilleroId) {
          const tid = Number(f.tipoCasilleroId);
          if (Number(row.tipo_casillero_id || 0) !== tid) return false;
        }

        if (f.categoriaId) {
          const matchId = String(row.categoria_id || "") === String(f.categoriaId);
          const matchNom = String(row.categoria_nombre || "").toLowerCase() === String(f.categoriaId).toLowerCase();
          if (!matchId && !matchNom) return false;
        }

        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.total_usd_num < saldoMin) return false;

        if (search) {
          const haystack = [
            row.sku_codigo,
            row.nombre_prod,
            row.categoria_nombre,
            row.presentacion_prod
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const catCmp = String(a.categoria_nombre || "Sin categoría").localeCompare(
          String(b.categoria_nombre || "Sin categoría"),
          "es",
          { sensitivity: "base" }
        );
        if (catCmp !== 0) return catCmp;

        switch (f.ordenarPor) {
          case "monto_asc":
            return a.total_usd_num - b.total_usd_num;
          case "nombre_desc":
            return String(b.nombre_prod || "").localeCompare(String(a.nombre_prod || ""), "es", { sensitivity: "base" });
          case "stock_desc":
            return b.stock_und_num - a.stock_und_num;
          case "monto_desc":
            return b.total_usd_num - a.total_usd_num;
          case "nombre_asc":
          default:
            return String(a.sku_codigo || "").localeCompare(String(b.sku_codigo || ""), "es", { sensitivity: "base" });
        }
      });
  },

  groupInventarioByCategoria(invRows) {
    const groups = new Map();
    for (const r of invRows) {
      const cat = String(r.categoria_nombre || "Sin categoría").trim() || "Sin categoría";
      if (!groups.has(cat)) {
        groups.set(cat, {
          categoria: cat,
          items: [],
          total_und: 0,
          total_usd: 0,
          total_bs: 0
        });
      }
      const g = groups.get(cat);
      g.items.push(r);
      g.total_und += r.stock_und_num;
      g.total_usd += r.total_usd_num;
      g.total_bs += r.total_bs_num;
    }
    return Array.from(groups.values());
  },

  getResumenCasilleros() {
    const movs = AppState.movimientosCasilleros || [];
    const clientes = AppState.clientes || [];
    const tipos = AppState.tiposCasillero || [];
    const cliMap = Object.fromEntries(clientes.map(c => [Number(c.id), c]));
    const tipoMap = Object.fromEntries(tipos.map(t => [Number(t.id), t]));

    const facturasAnuladasIds = new Set();
    const facturasAnuladasNums = new Set();
    for (const fac of (AppState.facturas || [])) {
      if (String(fac.estado || "").toUpperCase() === "ANULADA") {
        if (fac.id !== undefined && fac.id !== null) facturasAnuladasIds.add(Number(fac.id));
        const num = String(fac.numero_factura || "").trim().toUpperCase();
        if (num) facturasAnuladasNums.add(num);
      }
    }

    const acc = new Map();
    const clientesConMov = new Set();

    for (const m of movs) {
      const ent = String(m.entidad || "").toUpperCase();
      if (ent.startsWith("PROV")) continue;

      const cid = Number(m.cliente_id ?? m.id_cliente ?? 0);
      if (!cid) continue;

      const tipoMov = String(m.tipo_movimiento ?? m.tipo ?? "").toUpperCase().trim();
      const refNorm = String(m.referencia || "").trim().toUpperCase();
      const obsNorm = String(m.observaciones || m.nota || "").trim().toUpperCase();
      const mFacId = m.factura_id !== undefined && m.factura_id !== null ? Number(m.factura_id) : null;

      // Solo omitir si es anulación pura (no DEVOLUCION_ANULACION_FACTURA)
      const esDevolAnul = tipoMov.includes("DEVOLUCION_ANULACION");
      if (!esDevolAnul && (tipoMov === "ANULACION_CANCELACION" || obsNorm.includes("ANULAD"))) {
        continue;
      }

      if (tipoMov === "PRESTAMO_FACTURA") {
        if (mFacId && facturasAnuladasIds.has(mFacId)) continue;
        if (refNorm && facturasAnuladasNums.has(refNorm)) continue;
      }

      const tid = Number(m.tipo_casillero_id ?? m.tipo_id ?? 0);
      const key = `${cid}__${tid}`;
      clientesConMov.add(cid);

      if (!acc.has(key)) {
        const cli = cliMap[cid] || {};
        const tp = tipoMap[tid] || {};
        acc.set(key, {
          key,
          cliente_id: cid,
          cliente_nombre: cli.razon_social || `Cliente #${cid}`,
          rif_cedula: cli.rif_cedula || "-",
          zona_ruta: cli.zona_ruta || "-",
          telefonos: cli.telefonos || "-",
          tipo_casillero_id: tid,
          tipo_nombre: tp.nombre || "Casillero General",
          prestados: 0,
          devueltos: 0,
          saldo_pendiente: 0,
          monto_bs: 0,
          ultimo_movimiento: null,
          ultima_referencia: "-"
        });
      }

      const row = acc.get(key);
      const rawCant = Number(m.cantidad ?? m.unidades ?? 0);
      const cant = Math.abs(rawCant);

      if (tipoMov === "PAGO_BS") {
        // Solo afecta monto_bs
      } else if (tipoMov === "DEVOLUCION_FISICA" || tipoMov === "DEVOLUCION_ANULACION_FACTURA") {
        row.devueltos += cant;
      } else if (tipoMov === "AJUSTE_INICIAL") {
        if (rawCant >= 0) row.prestados += rawCant;
        else row.devueltos += cant;
      } else if (tipoMov === "PRESTAMO_FACTURA") {
        row.prestados += cant;
      } else if (rawCant < 0) {
        row.devueltos += cant;
      } else {
        row.prestados += cant;
      }

      row.saldo_pendiente = Math.max(0, row.prestados - row.devueltos);
      row.monto_bs += Number(m.monto_bs || 0);

      const fMov = this.parseDate(m.fecha_movimiento || m.created_at);
      if (fMov && (!row.ultimo_movimiento || fMov > row.ultimo_movimiento)) {
        row.ultimo_movimiento = fMov;
        row.ultima_referencia = m.referencia || "-";
      }
    }

    for (const c of clientes) {
      const cid = Number(c.id);
      if (clientesConMov.has(cid)) continue;
      const saldoDirecto = Number(c.casilleros_pendientes || c.saldo_casilleros || 0);
      if (saldoDirecto > 0) {
        acc.set(`${cid}__0`, {
          key: `${cid}__0`,
          cliente_id: cid,
          cliente_nombre: c.razon_social || `Cliente #${cid}`,
          rif_cedula: c.rif_cedula || "-",
          zona_ruta: c.zona_ruta || "-",
          telefonos: c.telefonos || "-",
          tipo_casillero_id: 0,
          tipo_nombre: "Casillero General",
          prestados: saldoDirecto,
          devueltos: 0,
          saldo_pendiente: saldoDirecto,
          monto_bs: 0,
          ultimo_movimiento: null,
          ultima_referencia: "Saldo inicial"
        });
      }
    }

    return Array.from(acc.values());
  },

  getFilteredEntradaCasilleros() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    if (hasta) hasta.setHours(23, 59, 59, 999);

    const movs = AppState.movimientosCasilleros || [];
    const clientes = AppState.clientes || [];
    const tipos = AppState.tiposCasillero || [];
    const cliMap = Object.fromEntries(clientes.map(c => [Number(c.id), c]));
    const tipoMap = Object.fromEntries(tipos.map(t => [Number(t.id), t]));

    const facturasAnuladasIds = new Set();
    const facturasAnuladasNums = new Set();
    for (const fac of (AppState.facturas || [])) {
      if (String(fac.estado || "").toUpperCase() === "ANULADA") {
        if (fac.id !== undefined && fac.id !== null) facturasAnuladasIds.add(Number(fac.id));
        const num = String(fac.numero_factura || "").trim().toUpperCase();
        if (num) facturasAnuladasNums.add(num);
      }
    }

    return movs
      .map(m => {
        const tipoMov = String(m.tipo_movimiento ?? m.tipo ?? "").toUpperCase().trim();
        const rawCant = Number(m.cantidad ?? m.unidades ?? 0);
        const esEntrada =
          tipoMov === "DEVOLUCION_FISICA" ||
          tipoMov === "DEVOLUCION_ANULACION_FACTURA" ||
          tipoMov.includes("DEVOL") ||
          tipoMov.includes("RETORNO") ||
          tipoMov.includes("ENTRADA") ||
          (tipoMov.includes("AJUSTE") && rawCant < 0);

        if (!esEntrada) return null;

        const refNorm = String(m.referencia || "").trim().toUpperCase();
        const obsNorm = String(m.observaciones || m.nota || "").trim().toUpperCase();
        const mFacId = m.factura_id !== undefined && m.factura_id !== null ? Number(m.factura_id) : null;
        if (mFacId && facturasAnuladasIds.has(mFacId)) return null;
        if (refNorm && facturasAnuladasNums.has(refNorm)) return null;
        if (obsNorm.includes("ANULAD") || tipoMov === "ANULACION_CANCELACION") return null;

        const cid = Number(m.cliente_id ?? m.id_cliente ?? 0);
        const tid = Number(m.tipo_casillero_id ?? m.tipo_id ?? 0);
        const cli = cliMap[cid] || {};
        const tp = tipoMap[tid] || {};
        const fMov = this.parseDate(m.fecha_movimiento || m.created_at);
        const fechaKey = fMov
          ? `${fMov.getFullYear()}-${String(fMov.getMonth() + 1).padStart(2, "0")}-${String(fMov.getDate()).padStart(2, "0")}`
          : "Sin fecha";

        return {
          id: m.id,
          fecha_obj: fMov,
          fecha_key: fechaKey,
          cliente_id: cid,
          cliente_nombre: cli.razon_social || (cid ? `Cliente #${cid}` : "Sin cliente"),
          rif_cedula: cli.rif_cedula || "-",
          zona_ruta: cli.zona_ruta || "-",
          tipo_casillero_id: tid,
          tipo_nombre: tp.nombre || "Casillero General",
          tipo_movimiento: m.tipo_movimiento || "DEVOLUCIÓN",
          cantidad: Math.abs(rawCant),
          referencia: m.referencia || "-",
          observaciones: m.observaciones || m.nota || "-"
        };
      })
      .filter(Boolean)
      .filter(row => {
        if (f.clienteId && Number(row.cliente_id) !== Number(f.clienteId)) return false;
        if (f.tipoCasilleroId && Number(row.tipo_casillero_id) !== Number(f.tipoCasilleroId)) return false;
        if (f.ruta && String(row.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) return false;
        if (desde && (!row.fecha_obj || row.fecha_obj < desde)) return false;
        if (hasta && (!row.fecha_obj || row.fecha_obj > hasta)) return false;

        if (search) {
          const hay = [
            row.cliente_nombre,
            row.rif_cedula,
            row.zona_ruta,
            row.tipo_nombre,
            row.referencia,
            row.observaciones,
            row.tipo_movimiento
          ].filter(Boolean).join(" ").toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = a.fecha_obj ? a.fecha_obj.getTime() : 0;
        const tb = b.fecha_obj ? b.fecha_obj.getTime() : 0;
        return tb - ta;
      });
  },

  getFilteredVentasSKU() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    if (hasta) hasta.setHours(23, 59, 59, 999);
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const facturas = (AppState.facturas || []).filter(fac => String(fac.estado || "").toUpperCase() !== "ANULADA");
    const detalles = AppState.facturasDetalle || [];
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const catMap = Object.fromEntries((AppState.categorias || []).map(c => [Number(c.id), c.nombre || c.descripcion || ""]));
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));

    const facFiltradas = new Map();
    for (const fac of facturas) {
      const fEmision = this.parseDate(fac.fecha_emision);
      if (desde && (!fEmision || fEmision < desde)) continue;
      if (hasta && (!fEmision || fEmision > hasta)) continue;
      if (f.clienteId && Number(fac.cliente_id) !== Number(f.clienteId)) continue;
      if (f.condicion !== "TODOS" && String(fac.condicion_pago || "").toUpperCase() !== f.condicion) continue;
      const cli = cliMap[Number(fac.cliente_id)] || {};
      if (f.ruta && String(cli.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) continue;
      facFiltradas.set(Number(fac.id), { fac, cli });
    }

    const porSku = new Map();
    for (const d of detalles) {
      const facEntry = facFiltradas.get(Number(d.factura_id));
      if (!facEntry) continue;

      const pid = Number(d.producto_id || 0);
      const prod = prodMap[pid] || {};
      const upe = Math.max(1, Number(prod.unidades_por_empaque || d.unidades_por_empaque || 1));
      const presentacion = prod.presentacion || d.presentacion || "caja";
      const categoriaId = prod.categoria_id !== undefined && prod.categoria_id !== null ? String(prod.categoria_id) : "";
      const categoriaNombre = prod.categoria_nombre || catMap[Number(prod.categoria_id)] || prod.categoria || "Sin categoría";
      const sku = prod.sku || prod.codigo || pid || "-";
      const nombre = prod.nombre || prod.descripcion || d.producto_nombre || `Producto #${pid}`;

      if (f.categoriaId) {
        const matchId = categoriaId && categoriaId === String(f.categoriaId);
        const matchNom = String(categoriaNombre).toLowerCase() === String(f.categoriaId).toLowerCase();
        if (!matchId && !matchNom) continue;
      }

      if (f.tipoCasilleroId) {
        if (Number(prod.tipo_casillero_id || 0) !== Number(f.tipoCasilleroId)) continue;
      }

      const undVendidas = Number(
        d.unidades_totales ??
        d.cantidad_unidades ??
        (Number(d.cantidad || 0) * (d.venta_por_unidad ? 1 : upe)) ??
        0
      );
      const ventaUsd = Number(
        d.subtotal_usd ??
        d.total_usd ??
        (Number(d.precio_unitario_usd || 0) * Number(d.cantidad || 0)) ??
        0
      );

      if (!porSku.has(pid)) {
        porSku.set(pid, {
          producto_id: pid,
          sku,
          nombre,
          categoria_id: categoriaId,
          categoria_nombre: categoriaNombre,
          upe,
          presentacion,
          unidades_vendidas: 0,
          cajas_completas: 0,
          unidades_sueltas: 0,
          cajas_equivalentes: 0,
          venta_usd: 0,
          facturas_set: new Set(),
          clientes_set: new Set()
        });
      }

      const acc = porSku.get(pid);
      acc.unidades_vendidas += undVendidas;
      acc.venta_usd += ventaUsd;
      acc.facturas_set.add(Number(d.factura_id));
      acc.clientes_set.add(Number(facEntry.fac.cliente_id || 0));
    }

    return Array.from(porSku.values())
      .map(r => {
        const undInt = Math.max(0, Math.floor(r.unidades_vendidas));
        const cajasComp = r.upe > 1 ? Math.floor(undInt / r.upe) : 0;
        const sueltas = r.upe > 1 ? (undInt % r.upe) : undInt;
        return {
          ...r,
          cajas_completas: cajasComp,
          unidades_sueltas: sueltas,
          cajas_equivalentes: r.upe > 1 ? (r.unidades_vendidas / r.upe) : r.unidades_vendidas,
          desglose_vendido: this.formatDesgloseStock(r.unidades_vendidas, r.upe, r.presentacion),
          facturas_count: r.facturas_set.size,
          clientes_count: r.clientes_set.size
        };
      })
      .filter(row => {
        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.venta_usd < saldoMin) return false;
        if (search) {
          const hay = [row.sku, row.nombre, row.categoria_nombre, row.presentacion].filter(Boolean).join(" ").toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (f.ordenarPor) {
          case "monto_asc":
            return a.venta_usd - b.venta_usd;
          case "nombre_asc":
            return String(a.nombre).localeCompare(String(b.nombre), "es", { sensitivity: "base" });
          case "nombre_desc":
            return String(b.nombre).localeCompare(String(a.nombre), "es", { sensitivity: "base" });
          case "stock_desc":
            return b.unidades_vendidas - a.unidades_vendidas;
          case "monto_desc":
          default:
            if (b.cajas_equivalentes !== a.cajas_equivalentes) {
              return b.cajas_equivalentes - a.cajas_equivalentes;
            }
            return b.venta_usd - a.venta_usd;
        }
      });
  },

  getFilteredCxC() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));
    const facturas = (AppState.facturas || []).filter(fac => String(fac.estado || "").toUpperCase() !== "ANULADA");

    return facturas
      .map(fac => {
        const cli = cliMap[Number(fac.cliente_id)] || {};
        const totalUsd = Number(fac.total_usd || 0);
        const saldoUsd = Number(fac.saldo_pendiente_usd ?? totalUsd);
        const abonadoUsd = Math.max(0, totalUsd - saldoUsd);
        const tasa = Number(fac.tasa_cambio || this.getTasaRef());
        const saldoBs = saldoUsd * tasa;
        const esCredito = String(fac.condicion_pago || "").toUpperCase() === "CREDITO";
        const diasCredito = Number(fac.dias_credito ?? cli.dias_credito ?? (esCredito ? 7 : 0));
        let fechaVencCalc = this.parseDate(fac.fecha_vencimiento);
        const fEmisionObj = this.parseDate(fac.fecha_emision);
        if (fEmisionObj && diasCredito > 0) {
          const fVenc = new Date(fEmisionObj.getTime());
          fVenc.setDate(fVenc.getDate() + diasCredito);
          fechaVencCalc = fVenc;
        }
        const fechaVencStr = fechaVencCalc
          ? `${fechaVencCalc.getFullYear()}-${String(fechaVencCalc.getMonth() + 1).padStart(2, "0")}-${String(fechaVencCalc.getDate()).padStart(2, "0")}`
          : fac.fecha_vencimiento;

        const diasVencRaw = saldoUsd > 0.009 ? this.diasVencidos(fechaVencStr) : 0;
        const diasVenc = Math.max(0, diasVencRaw);
        const aging = saldoUsd > 0.009 ? this.clasificarAging(diasVenc) : "Pagada";
        const estadoCalc = saldoUsd <= 0.009
          ? "PAGADA"
          : (diasVenc > 0 ? "VENCIDA" : "PENDIENTE");

        return {
          ...fac,
          fecha_vencimiento: fechaVencStr,
          dias_credito_aplicado: diasCredito,
          cliente_nombre: cli.razon_social || "Cliente",
          rif_cedula: cli.rif_cedula || "",
          zona_ruta: cli.zona_ruta || "",
          telefonos: cli.telefonos || "",
          total_usd_num: totalUsd,
          abonado_usd_num: abonadoUsd,
          saldo_usd_num: saldoUsd,
          saldo_bs_num: saldoBs,
          dias_vencidos: diasVenc,
          aging,
          estado_calc: estadoCalc
        };
      })
      .filter(row => {
        if (f.clienteId && Number(row.cliente_id) !== Number(f.clienteId)) return false;
        if (f.condicion !== "TODOS" && String(row.condicion_pago || "").toUpperCase() !== f.condicion) return false;
        if (f.ruta && String(row.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) return false;

        if (f.estado === "PENDIENTE" && row.estado_calc !== "PENDIENTE") return false;
        if (f.estado === "VENCIDA" && row.estado_calc !== "VENCIDA") return false;
        if (f.estado === "PAGADA" && row.estado_calc !== "PAGADA") return false;
        if (f.estado === "CON_SALDO" && row.saldo_usd_num <= 0.009) return false;

        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.saldo_usd_num < saldoMin) return false;

        const fEmision = this.parseDate(row.fecha_emision);
        if (desde && (!fEmision || fEmision < desde)) return false;
        if (hasta && (!fEmision || fEmision > hasta)) return false;

        if (search) {
          const haystack = [
            row.numero_factura,
            row.cliente_nombre,
            row.rif_cedula,
            row.zona_ruta,
            row.observaciones,
            row.creado_por
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (f.ordenarPor) {
          case "dias_desc":
            return b.dias_vencidos - a.dias_vencidos || b.saldo_usd_num - a.saldo_usd_num;
          case "dias_asc":
            return a.dias_vencidos - b.dias_vencidos || b.saldo_usd_num - a.saldo_usd_num;
          case "monto_asc":
            return a.saldo_usd_num - b.saldo_usd_num;
          case "nombre_asc":
            return String(a.cliente_nombre || "").localeCompare(String(b.cliente_nombre || ""), "es", { sensitivity: "base" });
          case "nombre_desc":
            return String(b.cliente_nombre || "").localeCompare(String(a.cliente_nombre || ""), "es", { sensitivity: "base" });
          case "monto_desc":
          default:
            return b.saldo_usd_num - a.saldo_usd_num;
        }
      });
  },

  getConsolidadoCxCClientes(cxcRows) {
    const casillerosAll = this.getResumenCasilleros();
    const porCliente = new Map();

    for (const r of cxcRows) {
      const key = this.getClienteKey(r);
      const cid = Number(r.cliente_id || 0);

      if (!porCliente.has(key)) {
        const casCli = cid > 0
          ? casillerosAll.filter(c => Number(c.cliente_id) === cid).reduce((s, x) => s + Number(x.saldo_pendiente || 0), 0)
          : 0;

        porCliente.set(key, {
          cliente_key: key,
          cliente_id: cid,
          cliente_nombre: r.cliente_nombre || "Cliente",
          rif_cedula: r.rif_cedula || "-",
          zona_ruta: r.zona_ruta || "-",
          telefonos: r.telefonos || "-",
          facturas_count: 0,
          total_usd: 0,
          abonado_usd: 0,
          saldo_usd: 0,
          vencido_usd: 0,
          max_dias_venc: 0,
          casilleros_pend: casCli
        });
      }

      const cliRow = porCliente.get(key);
      cliRow.facturas_count += 1;
      cliRow.total_usd += r.total_usd_num;
      cliRow.abonado_usd += r.abonado_usd_num;
      cliRow.saldo_usd += r.saldo_usd_num;
      if (r.dias_vencidos > 0) cliRow.vencido_usd += r.saldo_usd_num;
      if (r.dias_vencidos > cliRow.max_dias_venc) cliRow.max_dias_venc = r.dias_vencidos;
    }

    return Array.from(porCliente.values()).sort((a, b) => b.saldo_usd - a.saldo_usd);
  },

  getFilteredCasilleros() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);

    return this.getResumenCasilleros()
      .filter(row => {
        if (f.clienteId && Number(row.cliente_id) !== Number(f.clienteId)) return false;
        if (f.tipoCasilleroId && Number(row.tipo_casillero_id) !== Number(f.tipoCasilleroId)) return false;
        if (f.ruta && String(row.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) return false;
        if (f.estado === "CON_CASILLEROS" && row.saldo_pendiente <= 0) return false;

        if (desde && (!row.ultimo_movimiento || row.ultimo_movimiento < desde)) return false;
        if (hasta && (!row.ultimo_movimiento || row.ultimo_movimiento > hasta)) return false;

        if (search) {
          const haystack = [
            row.cliente_nombre,
            row.rif_cedula,
            row.tipo_nombre,
            row.zona_ruta,
            row.ultima_referencia
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => b.saldo_pendiente - a.saldo_pendiente);
  },

  getFilteredCxP() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const provMap = Object.fromEntries((AppState.proveedores || []).map(p => [Number(p.id), p]));
    const compras = (AppState.compras || []).filter(c => String(c.estado || "").toUpperCase() !== "ANULADA");

    return compras
      .map(c => {
        const prov = provMap[Number(c.proveedor_id)] || {};
        const totalUsd = Number(c.total_usd || 0);
        const saldoUsd = Number(c.saldo_pendiente_usd ?? c.saldo_usd ?? totalUsd);
        const pagadoUsd = Math.max(0, totalUsd - saldoUsd);
        const diasVenc = saldoUsd > 0.009 ? this.diasVencidos(c.fecha_vencimiento) : 0;
        const estadoCalc = saldoUsd <= 0.009
          ? "PAGADA"
          : (diasVenc > 0 ? "VENCIDA" : "PENDIENTE");

        return {
          ...c,
          proveedor_nombre: prov.razon_social || prov.nombre || "Proveedor",
          rif_proveedor: prov.rif || prov.rif_cedula || "",
          total_usd_num: totalUsd,
          pagado_usd_num: pagadoUsd,
          saldo_usd_num: saldoUsd,
          dias_vencidos: diasVenc,
          estado_calc: estadoCalc
        };
      })
      .filter(row => {
        if (f.proveedorId && Number(row.proveedor_id) !== Number(f.proveedorId)) return false;
        if (f.condicion !== "TODOS" && String(row.condicion_pago || "").toUpperCase() !== f.condicion) return false;

        if (f.estado === "PENDIENTE" && row.estado_calc !== "PENDIENTE") return false;
        if (f.estado === "VENCIDA" && row.estado_calc !== "VENCIDA") return false;
        if (f.estado === "PAGADA" && row.estado_calc !== "PAGADA") return false;
        if (f.estado === "CON_SALDO" && row.saldo_usd_num <= 0.009) return false;

        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.saldo_usd_num < saldoMin) return false;

        const fEmision = this.parseDate(row.fecha_emision || row.fecha_compra || row.created_at);
        if (desde && (!fEmision || fEmision < desde)) return false;
        if (hasta && (!fEmision || fEmision > hasta)) return false;

        if (search) {
          const haystack = [
            row.numero_documento || row.numero_factura || row.referencia,
            row.proveedor_nombre,
            row.rif_proveedor,
            row.observaciones
          ].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (f.ordenarPor) {
          case "dias_desc":
            return b.dias_vencidos - a.dias_vencidos || b.saldo_usd_num - a.saldo_usd_num;
          case "dias_asc":
            return a.dias_vencidos - b.dias_vencidos || b.saldo_usd_num - a.saldo_usd_num;
          case "monto_asc":
            return a.saldo_usd_num - b.saldo_usd_num;
          default:
            return b.saldo_usd_num - a.saldo_usd_num;
        }
      });
  },

  getHistorialCliente(clienteId, cxcRows) {
    const cid = Number(clienteId);
    const cli = (AppState.clientes || []).find(c => Number(c.id) === cid) || {};
    const facturasCliente = cxcRows.filter(r => Number(r.cliente_id) === cid);

    const facturaIds = new Set(facturasCliente.map(f => Number(f.id)));
    const cobrosAll = AppState.cobros || AppState.pagosClientes || AppState.abonos || [];
    const abonosCliente = cobrosAll.filter(p => {
      if (Number(p.cliente_id) === cid) return true;
      if (p.factura_id && facturaIds.has(Number(p.factura_id))) return true;
      return false;
    });

    const casillerosCliente = this.getResumenCasilleros().filter(r => Number(r.cliente_id) === cid);

    return {
      cliente: cli,
      facturas: facturasCliente,
      abonos: abonosCliente,
      casilleros: casillerosCliente
    };
  },

  exportCSV() {
    let headers = [];
    let rows = [];
    let filename = "reporte_distrierp.csv";

    if (this.activeTab === "inventario") {
      filename = "reporte_inventario_por_categoria.csv";
      headers = ["Categoria", "SKU", "Producto", "Stock (Cajas y Sueltas)", "Unidades Totales", "Precio Caja USD", "Costo Unitario USD", "Total Inventario USD", "Total Inventario Bs."];
      rows = this.getFilteredInventario().map(r => [
        r.categoria_nombre, r.sku_codigo, r.nombre_prod,
        r.desglose_stock_str, r.stock_und_num,
        r.costo_caja_usd_num.toFixed(4), r.costo_unit_usd_num.toFixed(4),
        r.total_usd_num.toFixed(2), r.total_bs_num.toFixed(2)
      ]);
    } else if (this.activeTab === "cxc_casilleros") {
      filename = "reporte_cxc_casilleros.csv";
      headers = ["Cliente", "RIF/CI", "Ruta", "Tipo Casillero", "Prestados", "Devueltos", "Saldo Pendiente", "Monto Bs.", "Ultima Referencia"];
      rows = this.getFilteredCasilleros().map(r => [
        r.cliente_nombre, r.rif_cedula, r.zona_ruta, r.tipo_nombre,
        r.prestados, r.devueltos, r.saldo_pendiente, Number(r.monto_bs || 0).toFixed(2), r.ultima_referencia
      ]);
    } else if (this.activeTab === "entrada_casilleros") {
      filename = "reporte_entrada_casilleros.csv";
      headers = ["Fecha", "Cliente", "RIF/CI", "Ruta", "Tipo Casillero", "Movimiento", "Cantidad Entrada", "Referencia", "Observaciones"];
      rows = this.getFilteredEntradaCasilleros().map(r => [
        r.fecha_obj ? fmtFecha(r.fecha_obj) : "-", r.cliente_nombre, r.rif_cedula, r.zona_ruta,
        r.tipo_nombre, r.tipo_movimiento, r.cantidad, r.referencia, r.observaciones
      ]);
    } else if (this.activeTab === "v_sku") {
      filename = "reporte_v_sku.csv";
      headers = ["SKU", "Producto", "Categoria", "Cajas/Bultos Completos", "Unidades Sueltas", "Cajas Equiv.", "Total Unidades", "Desglose", "Facturas", "Clientes", "Venta USD"];
      rows = this.getFilteredVentasSKU().map(r => [
        r.sku, r.nombre, r.categoria_nombre,
        r.cajas_completas, r.unidades_sueltas, r.cajas_equivalentes.toFixed(2),
        r.unidades_vendidas, r.desglose_vendido, r.facturas_count, r.clientes_count,
        r.venta_usd.toFixed(2)
      ]);
    } else if (this.activeTab === "ganancia_perdida") {
      filename = "reporte_ganancia_perdida.csv";
      headers = ["Ranking", "SKU", "Producto", "Unidades Vendidas", "Facturacion USD", "Costo Estimado USD", "Ganancia o Perdida USD", "Margen %", "% Aporte Ganancia", "Ganancia por Empaque USD", "Ganancia por Unidad USD", "Stock Actual Und", "Cobertura Ratio", "Top Ruta", "Top Cliente", "Sin Costo Ref", "Resultado Bs."];
      rows = this.getFilteredGananciaPerdida().map((r, idx) => [
        idx + 1, r.sku, r.nombre, r.unidades_vendidas,
        r.venta_usd.toFixed(2), r.costo_usd.toFixed(2), r.ganancia_usd.toFixed(2),
        r.margen_pct.toFixed(1), r.participacion_ganancia_pct.toFixed(1),
        r.ganancia_por_emp_usd.toFixed(2), r.ganancia_por_und_usd.toFixed(4),
        r.stock_actual_und, r.cobertura_ratio.toFixed(2),
        r.top_ruta, r.top_cliente, r.costo_faltante ? "SI" : "NO",
        r.ganancia_bs.toFixed(2)
      ]);
    } else if (this.activeTab === "cxp") {
      filename = "reporte_cxp.csv";
      headers = ["Documento", "Proveedor", "RIF", "Emision", "Vencimiento", "Total USD", "Pagado USD", "Saldo USD", "Dias Vencidos", "Estado"];
      rows = this.getFilteredCxP().map(r => [
        r.numero_documento || r.numero_factura || r.id, r.proveedor_nombre, r.rif_proveedor,
        fmtFecha(r.fecha_emision || r.fecha_compra), fmtFecha(r.fecha_vencimiento),
        r.total_usd_num.toFixed(2), r.pagado_usd_num.toFixed(2), r.saldo_usd_num.toFixed(2),
        r.dias_vencidos, r.estado_calc
      ]);
    } else if (this.activeTab === "cxc_individual") {
      filename = "reporte_cxc_individual_consolidado.csv";
      headers = ["Cliente", "RIF/CI", "Saldo Pendiente USD", "Vencido USD", "Max Dias Venc.", "Casilleros Pend."];
      rows = this.getConsolidadoCxCClientes(this.getFilteredCxC()).map(c => [
        c.cliente_nombre, c.rif_cedula,
        c.saldo_usd.toFixed(2),
        c.vencido_usd > 0.009 ? c.vencido_usd.toFixed(2) : "0.00",
        c.max_dias_venc, c.casilleros_pend
      ]);
    } else {
      filename = "analisis_cxc.csv";
      headers = ["Factura", "Cliente", "RIF/CI", "Ruta", "Emision", "Vencimiento", "Condicion", "Total USD", "Abonado USD", "Saldo USD", "Dias Vencidos", "Tramo Antiguedad", "Estado"];
      rows = this.getFilteredCxC().map(r => [
        r.numero_factura || r.id, r.cliente_nombre, r.rif_cedula, r.zona_ruta,
        fmtFecha(r.fecha_emision), fmtFecha(r.fecha_vencimiento), r.condicion_pago || "-",
        r.total_usd_num.toFixed(2), r.abonado_usd_num.toFixed(2), r.saldo_usd_num.toFixed(2),
        r.dias_vencidos, r.aging, r.estado_calc
      ]);
    }

    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvContent = [headers.map(esc).join(";"), ...rows.map(r => r.map(esc).join(";"))].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (typeof showToast === "function") showToast(`Exportado ${filename}`, "success");
  },

  exportPDF() {
    const tasa = this.getTasaRef();
    const fechaHora = new Date().toLocaleString("es-VE");

    let tituloReporte = "Reporte Gerencial";
    let resumenHtml = "";
    let theadHtml = "";
    let tbodyHtml = "";
    let tfootHtml = "";

    if (this.activeTab === "inventario") {
      const invRows = this.getFilteredInventario();
      const grupos = this.groupInventarioByCategoria(invRows);
      const totalUnd = invRows.reduce((acc, r) => acc + r.stock_und_num, 0);
      const totalUsd = invRows.reduce((acc, r) => acc + r.total_usd_num, 0);
      const totalBs = totalUsd * tasa;

      tituloReporte = "Reporte de Inventario Organizado por Categoría";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Categorías</div><div class="val">${grupos.length}</div></div>
        <div class="kpi-box"><div class="lbl">SKUs Listados</div><div class="val">${invRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Stock Total (Und)</div><div class="val">${totalUnd} und</div></div>
        <div class="kpi-box"><div class="lbl">Total Inventario ($)</div><div class="val">${escapeHtml(fmtUSD(totalUsd))}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>SKU / Código</th>
          <th>Producto</th>
          <th>Stock (Cajas / Sueltas)</th>
          <th class="num">Precio Caja ($)</th>
          <th class="num">Costo Unit. ($)</th>
          <th class="num">Total Inventario ($)</th>
          <th class="num">Equivalente (Bs.)</th>
        </tr>
      `;
      tbodyHtml = grupos.length
        ? grupos.map(g => `
            <tr style="background:#e2e8f0;">
              <td colspan="5"><strong>CATEGORÍA: ${escapeHtml(g.categoria.toUpperCase())} (${g.items.length} SKUs)</strong></td>
              <td class="num"><strong>${escapeHtml(fmtUSD(g.total_usd))}</strong></td>
              <td class="num"><strong>${escapeHtml(fmtBs(g.total_bs))}</strong></td>
            </tr>
            ${g.items.map(r => `
              <tr>
                <td><strong>${escapeHtml(String(r.sku_codigo))}</strong></td>
                <td>${escapeHtml(r.nombre_prod)}</td>
                <td><strong>${escapeHtml(r.desglose_stock_str)}</strong> (${r.stock_und_num} und)</td>
                <td class="num">${r.upe_num > 1 ? escapeHtml(fmtUSD(r.costo_caja_usd_num)) : "—"}</td>
                <td class="num">${escapeHtml(fmtUSD(r.costo_unit_usd_num))}</td>
                <td class="num"><strong>${escapeHtml(fmtUSD(r.total_usd_num))}</strong></td>
                <td class="num">${escapeHtml(fmtBs(r.total_bs_num))}</td>
              </tr>
            `).join("")}
          `).join("")
        : `<tr><td colspan="7" class="empty">No hay productos para exportar.</td></tr>`;
      tfootHtml = `
        <tr>
          <td colspan="2"><strong>TOTAL GENERAL</strong></td>
          <td><strong>${totalUnd} und</strong></td>
          <td class="num">—</td>
          <td class="num">—</td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalUsd))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtBs(totalBs))}</strong></td>
        </tr>
      `;
    } else if (this.activeTab === "cxc_casilleros") {
      const casRows = this.getFilteredCasilleros();
      const totalPrest = casRows.reduce((s, r) => s + Number(r.prestados || 0), 0);
      const totalDev = casRows.reduce((s, r) => s + Number(r.devueltos || 0), 0);
      const totalPend = casRows.reduce((s, r) => s + Number(r.saldo_pendiente || 0), 0);

      tituloReporte = "Reporte de CxC de Casilleros por Cliente";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Registros</div><div class="val">${casRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Prestados</div><div class="val">${totalPrest}</div></div>
        <div class="kpi-box"><div class="lbl">Devueltos</div><div class="val">${totalDev}</div></div>
        <div class="kpi-box"><div class="lbl">Pendientes</div><div class="val">${totalPend}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Cliente</th>
          <th>RIF / Cédula</th>
          <th>Ruta</th>
          <th>Tipo Casillero</th>
          <th class="num">Prestados</th>
          <th class="num">Devueltos</th>
          <th class="num">Pendiente</th>
        </tr>
      `;
      tbodyHtml = casRows.length
        ? casRows.map(r => `
            <tr>
              <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
              <td>${escapeHtml(r.rif_cedula || "-")}</td>
              <td>${escapeHtml(r.zona_ruta || "-")}</td>
              <td>${escapeHtml(r.tipo_nombre)}</td>
              <td class="num">${Number(r.prestados || 0)}</td>
              <td class="num">${Number(r.devueltos || 0)}</td>
              <td class="num"><strong>${Number(r.saldo_pendiente || 0)}</strong></td>
            </tr>
          `).join("")
        : `<tr><td colspan="7" class="empty">No hay movimientos de casilleros para exportar.</td></tr>`;
    } else if (this.activeTab === "entrada_casilleros") {
      const entRows = this.getFilteredEntradaCasilleros();
      const totalEntrada = entRows.reduce((s, r) => s + Number(r.cantidad || 0), 0);
      const tiposUnicos = new Set(entRows.map(r => r.tipo_nombre)).size;
      const clientesUnicos = new Set(entRows.map(r => r.cliente_id)).size;

      const porTipoPdfMap = new Map();
      for (const r of entRows) {
        const k = String(r.tipo_nombre || "Casillero General").trim();
        const cur = porTipoPdfMap.get(k) || { tipo: k, movimientos: 0, total: 0 };
        cur.movimientos += 1;
        cur.total += Number(r.cantidad || 0);
        porTipoPdfMap.set(k, cur);
      }
      const resumenTiposPdf = Array.from(porTipoPdfMap.values()).sort((a, b) => b.total - a.total);

      tituloReporte = "Reporte de Entrada de Casilleros (Devolución Física)";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Total Entradas</div><div class="val">${totalEntrada}</div></div>
        <div class="kpi-box"><div class="lbl">Movimientos</div><div class="val">${entRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Tipos Casillero</div><div class="val">${tiposUnicos}</div></div>
        <div class="kpi-box"><div class="lbl">Clientes</div><div class="val">${clientesUnicos}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Fecha</th>
          <th>Cliente</th>
          <th>Ruta</th>
          <th>Tipo Casillero</th>
          <th>Referencia</th>
          <th>Observación</th>
          <th class="num">Cantidad</th>
        </tr>
      `;
      tbodyHtml = entRows.length
        ? entRows.map(r => `
            <tr>
              <td>${r.fecha_obj ? escapeHtml(fmtFecha(r.fecha_obj)) : "-"}</td>
              <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
              <td>${escapeHtml(r.zona_ruta || "-")}</td>
              <td>${escapeHtml(r.tipo_nombre)}</td>
              <td>${escapeHtml(r.referencia || "-")}</td>
              <td>${escapeHtml(r.observaciones || "-")}</td>
              <td class="num"><strong>${r.cantidad}</strong></td>
            </tr>
          `).join("")
        : `<tr><td colspan="7" class="empty">No hay entradas de casilleros en el filtro seleccionado.</td></tr>`;
      tfootHtml = `
        ${resumenTiposPdf.map(t => `
          <tr style="background:#f1f5f9;">
            <td colspan="6"><strong>Subtotal ${escapeHtml(t.tipo)} (${t.movimientos} mov.)</strong></td>
            <td class="num"><strong>${t.total}</strong></td>
          </tr>
        `).join("")}
        <tr>
          <td colspan="6"><strong>TOTAL CASILLEROS RECIBIDOS</strong></td>
          <td class="num"><strong>${totalEntrada}</strong></td>
        </tr>
      `;
    } else if (this.activeTab === "v_sku") {
      const skuRows = this.getFilteredVentasSKU();
      const totalCajasEq = skuRows.reduce((s, r) => s + r.cajas_equivalentes, 0);
      const totalUnd = skuRows.reduce((s, r) => s + r.unidades_vendidas, 0);
      const totalVenta = skuRows.reduce((s, r) => s + r.venta_usd, 0);

      tituloReporte = "Reporte V SKU — Cajas / Bultos Vendidos por SKU";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">SKUs Vendidos</div><div class="val">${skuRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Cajas/Bultos Eq.</div><div class="val">${totalCajasEq.toFixed(2)}</div></div>
        <div class="kpi-box"><div class="lbl">Total Unidades</div><div class="val">${totalUnd} und</div></div>
        <div class="kpi-box"><div class="lbl">Venta Total ($)</div><div class="val">${escapeHtml(fmtUSD(totalVenta))}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>SKU</th>
          <th>Producto</th>
          <th>Categoría</th>
          <th>Desglose Vendido</th>
          <th class="num">Cajas Eq.</th>
          <th class="num">Total Und.</th>
          <th class="num">Venta ($)</th>
        </tr>
      `;
      tbodyHtml = skuRows.length
        ? skuRows.map(r => `
            <tr>
              <td><strong>${escapeHtml(String(r.sku))}</strong></td>
              <td>${escapeHtml(r.nombre)}</td>
              <td>${escapeHtml(r.categoria_nombre)}</td>
              <td><strong>${escapeHtml(r.desglose_vendido)}</strong></td>
              <td class="num">${r.cajas_equivalentes.toFixed(2)}</td>
              <td class="num">${r.unidades_vendidas}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(r.venta_usd))}</strong></td>
            </tr>
          `).join("")
        : `<tr><td colspan="7" class="empty">No hay ventas por SKU en el rango seleccionado.</td></tr>`;
      tfootHtml = `
        <tr>
          <td colspan="4"><strong>TOTAL GENERAL</strong></td>
          <td class="num"><strong>${totalCajasEq.toFixed(2)}</strong></td>
          <td class="num"><strong>${totalUnd}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalVenta))}</strong></td>
        </tr>
      `;
    } else if (this.activeTab === "cxp") {
      const cxpRows = this.getFilteredCxP();
      const totalCompra = cxpRows.reduce((s, r) => s + r.total_usd_num, 0);
      const totalPagado = cxpRows.reduce((s, r) => s + r.pagado_usd_num, 0);
      const totalSaldo = cxpRows.reduce((s, r) => s + r.saldo_usd_num, 0);

      tituloReporte = "Reporte de Cuentas por Pagar (CxP — Proveedores)";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Documentos</div><div class="val">${cxpRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Total Compras ($)</div><div class="val">${escapeHtml(fmtUSD(totalCompra))}</div></div>
        <div class="kpi-box"><div class="lbl">Pagado ($)</div><div class="val">${escapeHtml(fmtUSD(totalPagado))}</div></div>
        <div class="kpi-box"><div class="lbl">Saldo CxP ($)</div><div class="val">${escapeHtml(fmtUSD(totalSaldo))}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Documento</th>
          <th>Proveedor</th>
          <th>Emisión</th>
          <th>Vencimiento</th>
          <th class="num">Total ($)</th>
          <th class="num">Saldo ($)</th>
          <th class="num">Días Venc.</th>
          <th>Estado</th>
        </tr>
      `;
      tbodyHtml = cxpRows.length
        ? cxpRows.map(r => `
            <tr>
              <td><strong>${escapeHtml(r.numero_documento || r.numero_factura || r.id)}</strong></td>
              <td>${escapeHtml(r.proveedor_nombre)}</td>
              <td>${escapeHtml(fmtFecha(r.fecha_emision || r.fecha_compra))}</td>
              <td>${escapeHtml(fmtFecha(r.fecha_vencimiento))}</td>
              <td class="num">${escapeHtml(fmtUSD(r.total_usd_num))}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(r.saldo_usd_num))}</strong></td>
              <td class="num">${r.dias_vencidos > 0 ? r.dias_vencidos + " d" : "0 d"}</td>
              <td>${escapeHtml(r.estado_calc)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="8" class="empty">No hay cuentas por pagar para exportar.</td></tr>`;
    } else if (this.activeTab === "ganancia_perdida") {
      const gpRows = this.getFilteredGananciaPerdida();
      const totalUnd = gpRows.reduce((s, r) => s + r.unidades_vendidas, 0);
      const totalVenta = gpRows.reduce((s, r) => s + r.venta_usd, 0);
      const totalCosto = gpRows.reduce((s, r) => s + r.costo_usd, 0);
      const totalGan = gpRows.reduce((s, r) => s + r.ganancia_usd, 0);
      const margenGlobal = totalVenta > 0 ? (totalGan / totalVenta) * 100 : 0;

      tituloReporte = "Reporte de Ganancia o Pérdida por Producto (Más Vendidos y Rentabilidad)";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Productos</div><div class="val">${gpRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Facturación ($)</div><div class="val">${escapeHtml(fmtUSD(totalVenta))}</div></div>
        <div class="kpi-box"><div class="lbl">Costo Est. ($)</div><div class="val">${escapeHtml(fmtUSD(totalCosto))}</div></div>
        <div class="kpi-box"><div class="lbl">Ganancia / Pérdida ($)</div><div class="val">${escapeHtml(fmtUSD(totalGan))} (${margenGlobal.toFixed(1)}%)</div></div>
      `;
      theadHtml = `
        <tr>
          <th>#</th>
          <th>SKU</th>
          <th>Producto</th>
          <th class="num">Und. Vendidas</th>
          <th class="num">Facturación ($)</th>
          <th class="num">Costo Est. ($)</th>
          <th class="num">Ganancia / Pérdida ($)</th>
          <th class="num">Margen %</th>
          <th class="num">% Aporte</th>
          <th class="num">Gan. / Emp.</th>
          <th>Top Ruta</th>
        </tr>
      `;
      tbodyHtml = gpRows.length
        ? gpRows.map((r, idx) => `
            <tr>
              <td><strong>${idx + 1}</strong></td>
              <td><strong>${escapeHtml(String(r.sku))}</strong></td>
              <td>${escapeHtml(r.nombre)}${r.costo_faltante ? " (Sin costo ref.)" : ""}</td>
              <td class="num">${r.unidades_vendidas}</td>
              <td class="num">${escapeHtml(fmtUSD(r.venta_usd))}</td>
              <td class="num">${escapeHtml(fmtUSD(r.costo_usd))}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(r.ganancia_usd))}</strong></td>
              <td class="num">${r.margen_pct.toFixed(1)}%</td>
              <td class="num">${r.participacion_ganancia_pct.toFixed(1)}%</td>
              <td class="num">${escapeHtml(fmtUSD(r.ganancia_por_emp_usd))}</td>
              <td>${escapeHtml(r.top_ruta)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="11" class="empty">No hay ventas en el rango o filtros seleccionados.</td></tr>`;
      tfootHtml = `
        <tr>
          <td colspan="3"><strong>TOTAL GENERAL</strong></td>
          <td class="num"><strong>${totalUnd}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalVenta))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalCosto))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalGan))}</strong></td>
          <td class="num"><strong>${margenGlobal.toFixed(1)}%</strong></td>
          <td class="num"><strong>100.0%</strong></td>
          <td class="num">—</td>
          <td>—</td>
        </tr>
      `;
    } else if (this.activeTab === "cxc_individual") {
      const clientesResumen = this.getConsolidadoCxCClientes(this.getFilteredCxC());
      const totalSaldo = clientesResumen.reduce((s, c) => s + c.saldo_usd, 0);
      const totalVenc = clientesResumen.reduce((s, c) => s + c.vencido_usd, 0);
      const totalCas = clientesResumen.reduce((s, c) => s + c.casilleros_pend, 0);

      tituloReporte = "Reporte de Cuentas por Cobrar por Cliente (Consolidado)";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Clientes</div><div class="val">${clientesResumen.length}</div></div>
        <div class="kpi-box"><div class="lbl">Saldo Pendiente ($)</div><div class="val">${escapeHtml(fmtUSD(totalSaldo))}</div></div>
        <div class="kpi-box"><div class="lbl">Vencido ($)</div><div class="val">${escapeHtml(fmtUSD(totalVenc))}</div></div>
        <div class="kpi-box"><div class="lbl">Casilleros Pend.</div><div class="val">${totalCas}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Cliente</th>
          <th>RIF / Cédula</th>
          <th class="num">Saldo Pendiente ($)</th>
          <th class="num">Vencido ($)</th>
          <th class="num">Máx. Días</th>
          <th class="num">Cas.</th>
        </tr>
      `;
      tbodyHtml = clientesResumen.length
        ? clientesResumen.map(c => `
            <tr>
              <td><strong>${escapeHtml(c.cliente_nombre)}</strong></td>
              <td>${escapeHtml(c.rif_cedula)}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(c.saldo_usd))}</strong></td>
              <td class="num">${c.vencido_usd > 0.009 ? escapeHtml(fmtUSD(c.vencido_usd)) : "—"}</td>
              <td class="num">${c.max_dias_venc > 0 ? c.max_dias_venc + " d" : "0 d"}</td>
              <td class="num">${c.casilleros_pend}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="6" class="empty">No hay registros de CxC para exportar.</td></tr>`;
      tfootHtml = `
        <tr>
          <td colspan="2"><strong>TOTAL GENERAL</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalSaldo))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalVenc))}</strong></td>
          <td class="num">—</td>
          <td class="num"><strong>${totalCas}</strong></td>
        </tr>
      `;
    } else {
      const cxcRows = this.getFilteredCxC();
      const totalSaldo = cxcRows.reduce((s, r) => s + r.saldo_usd_num, 0);
      const totalVenc = cxcRows.filter(r => r.dias_vencidos > 0).reduce((s, r) => s + r.saldo_usd_num, 0);

      tituloReporte = "Análisis de Antigüedad de CxC";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Facturas</div><div class="val">${cxcRows.length}</div></div>
        <div class="kpi-box"><div class="lbl">Saldo CxC ($)</div><div class="val">${escapeHtml(fmtUSD(totalSaldo))}</div></div>
        <div class="kpi-box"><div class="lbl">Vencido ($)</div><div class="val">${escapeHtml(fmtUSD(totalVenc))}</div></div>
        <div class="kpi-box"><div class="lbl">Tasa Ref.</div><div class="val">${escapeHtml(fmtBs(tasa))}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Factura</th>
          <th>Cliente</th>
          <th>Emisión</th>
          <th>Vencimiento</th>
          <th class="num">Días Venc.</th>
          <th class="num">Total ($)</th>
          <th class="num">Saldo ($)</th>
          <th>Estado</th>
        </tr>
      `;
      tbodyHtml = cxcRows.length
        ? cxcRows.map(r => `
            <tr>
              <td><strong>${escapeHtml(r.numero_factura || r.id)}</strong></td>
              <td>${escapeHtml(r.cliente_nombre)}</td>
              <td>${escapeHtml(fmtFecha(r.fecha_emision))}</td>
              <td>${escapeHtml(fmtFecha(r.fecha_vencimiento))}</td>
              <td class="num"><strong>${r.dias_vencidos > 0 ? r.dias_vencidos + " días" : "0 días"}</strong></td>
              <td class="num">${escapeHtml(fmtUSD(r.total_usd_num))}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(r.saldo_usd_num))}</strong></td>
              <td>${escapeHtml(r.estado_calc)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="8" class="empty">No hay registros de CxC para exportar.</td></tr>`;
    }

    const pdfHtml = `
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHtml(tituloReporte)}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 22px; font-size: 11.5px; }
          .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; gap: 12px; }
          .title { font-size: 16px; font-weight: 800; margin: 0 0 3px 0; }
          .sub { color: #475569; font-size: 11px; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
          .kpi-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #f8fafc; }
          .kpi-box .lbl { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
          .kpi-box .val { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
          th { background: #f1f5f9; font-size: 10.5px; font-weight: 700; color: #334155; }
          td.num, th.num { text-align: right; white-space: nowrap; }
          tfoot td { background: #f8fafc; font-weight: 700; }
          .empty { text-align: center; color: #64748b; padding: 14px; }
          .no-print { margin-bottom: 12px; text-align: right; }
          .btn-p { background: #0284c7; color: #fff; border: none; padding: 7px 13px; border-radius: 6px; font-weight: 700; cursor: pointer; }
          @media print { body { padding: 0; } .no-print { display: none !important; } }
        </style>
      </head>
      <body>
        <div class="no-print">
          <button class="btn-p" onclick="window.print()">Guardar como PDF / Imprimir</button>
        </div>
        <div class="top">
          <div>
            <div class="title">${escapeHtml(tituloReporte)}</div>
            <div class="sub">Emitido: <strong>${escapeHtml(fechaHora)}</strong> · Tasa ref.: <strong>${escapeHtml(fmtBs(tasa))}</strong></div>
          </div>
        </div>
        <div class="kpis">${resumenHtml}</div>
        <table>
          <thead>${theadHtml}</thead>
          <tbody>${tbodyHtml}</tbody>
          ${tfootHtml ? `<tfoot>${tfootHtml}</tfoot>` : ""}
        </table>
        <script>
          window.addEventListener("load", () => setTimeout(() => window.print(), 200));
        </script>
      </body>
      </html>
    `;

    const win = window.open("", "_blank", "width=960,height=720");
    if (!win) {
      if (typeof showToast === "function") showToast("Permite las ventanas emergentes para exportar el PDF", "error");
      return;
    }
    win.document.open();
    win.document.write(pdfHtml);
    win.document.close();
  },

  render(container) {
    const tasa = this.getTasaRef();
    const f = this.filters;
    const clientes = AppState.clientes || [];
    const proveedores = AppState.proveedores || [];
    const tiposCas = AppState.tiposCasillero || [];
    const categorias = this.getCategoriasList();
    const rutas = Array.from(new Set(clientes.map(c => c.zona_ruta).filter(Boolean))).sort();

    const cxcRows = this.getFilteredCxC();
    const casRows = this.getFilteredCasilleros();
    const cxpRows = this.getFilteredCxP();
    const invRows = this.getFilteredInventario();

    const totalSaldoCxC = cxcRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);
    const totalVencidoCxC = cxcRows.filter(r => r.dias_vencidos > 0).reduce((acc, r) => acc + r.saldo_usd_num, 0);
    const totalCasillerosPend = casRows.reduce((acc, r) => acc + Number(r.saldo_pendiente || 0), 0);
    const totalSaldoCxP = cxpRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);
    const totalValorInventarioUsd = invRows.reduce((acc, r) => acc + r.total_usd_num, 0);
    const totalUnidadesInventario = invRows.reduce((acc, r) => acc + r.stock_und_num, 0);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Inventario ($)</div>
          <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalValorInventarioUsd)}</div>
          <div class="kpi-sub">${fmtBs(totalValorInventarioUsd * tasa)} • ${totalUnidadesInventario} und en ${invRows.length} SKUs</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CxC Filtrada ($)</div>
          <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalSaldoCxC)}</div>
          <div class="kpi-sub">${fmtBs(totalSaldoCxC * tasa)} • ${cxcRows.length} facturas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CxC Vencida ($)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalVencidoCxC)}</div>
          <div class="kpi-sub">${fmtBs(totalVencidoCxC * tasa)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Casilleros en Calle</div>
          <div class="kpi-value" style="color:var(--warning);">${totalCasillerosPend}</div>
          <div class="kpi-sub">${casRows.filter(r => r.saldo_pendiente > 0).length} registros con saldo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">CxP a Proveedores ($)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalSaldoCxP)}</div>
          <div class="kpi-sub">${fmtBs(totalSaldoCxP * tasa)} • ${cxpRows.length} compras</div>
        </div>
      </div>

      <div class="subtabs">
        <button type="button" class="subtab-btn ${this.activeTab === "inventario" ? "active" : ""}" data-rep-tab="inventario">📦 Inventario ($)</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_analisis" ? "active" : ""}" data-rep-tab="cxc_analisis">📊 Análisis CxC (Antigüedad)</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_individual" ? "active" : ""}" data-rep-tab="cxc_individual">👤 CxC Individual</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxc_casilleros" ? "active" : ""}" data-rep-tab="cxc_casilleros">📦 CxC Casilleros</button>
        <button type="button" class="subtab-btn ${this.activeTab === "entrada_casilleros" ? "active" : ""}" data-rep-tab="entrada_casilleros">📥 Entrada de casilleros</button>
        <button type="button" class="subtab-btn ${this.activeTab === "v_sku" ? "active" : ""}" data-rep-tab="v_sku">📊 V SKU</button>
        <button type="button" class="subtab-btn ${this.activeTab === "cxp" ? "active" : ""}" data-rep-tab="cxp">🏭 CxP Proveedores</button>
        <button type="button" class="subtab-btn ${this.activeTab === "ganancia_perdida" ? "active" : ""}" data-rep-tab="ganancia_perdida">💹 Ganancia o Pérdida</button>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Búsqueda Avanzada y Filtros</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <label for="rep-ordenar" style="margin:0; font-size:0.85rem; font-weight:700; color:var(--text-muted);">Ordenar:</label>
            <select id="rep-ordenar" style="width:auto; min-width:210px; padding:5px 8px;">
              <option value="monto_desc" ${f.ordenarPor === "monto_desc" ? "selected" : ""}>Monto: Mayor a menor</option>
              <option value="monto_asc" ${f.ordenarPor === "monto_asc" ? "selected" : ""}>Monto: Menor a mayor</option>
              <option value="dias_desc" ${f.ordenarPor === "dias_desc" ? "selected" : ""}>Días vencidos: Mayor a menor</option>
              <option value="dias_asc" ${f.ordenarPor === "dias_asc" ? "selected" : ""}>Días vencidos: Menor a mayor</option>
              <option value="nombre_asc" ${f.ordenarPor === "nombre_asc" ? "selected" : ""}>Nombre: A → Z</option>
              <option value="nombre_desc" ${f.ordenarPor === "nombre_desc" ? "selected" : ""}>Nombre: Z → A</option>
              <option value="stock_desc" ${f.ordenarPor === "stock_desc" ? "selected" : ""}>Stock / Cantidad: Mayor a menor</option>
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="btn-aplicar-filtros">🔍 Buscar</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-export-pdf">📄 Exportar PDF</button>
            <button type="button" class="btn btn-accent btn-sm" id="btn-export-csv">⬇ Exportar CSV</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-limpiar-filtros">Limpiar Filtros</button>
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label for="rep-search">Búsqueda Avanzada</label>
            <input type="text" id="rep-search" value="${escapeHtml(f.search)}" placeholder="SKU, producto, factura, cliente..." />
          </div>

          <div class="form-group">
            <label for="rep-cliente">Cliente (CxC / Casilleros / V SKU)</label>
            <select id="rep-cliente">
              <option value="">Todos los clientes</option>
              ${clientes.map(c => `<option value="${c.id}" ${Number(f.clienteId) === Number(c.id) ? "selected" : ""}>${escapeHtml(c.razon_social)} (${escapeHtml(c.rif_cedula || "")})</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-proveedor">Proveedor (CxP)</label>
            <select id="rep-proveedor">
              <option value="">Todos los proveedores</option>
              ${proveedores.map(p => `<option value="${p.id}" ${Number(f.proveedorId) === Number(p.id) ? "selected" : ""}>${escapeHtml(p.razon_social || p.nombre || "Proveedor")}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-tipo-cas">Tipo de Casillero</label>
            <select id="rep-tipo-cas">
              <option value="">Todos los casilleros</option>
              ${tiposCas.map(t => `<option value="${t.id}" ${Number(f.tipoCasilleroId) === Number(t.id) ? "selected" : ""}>${escapeHtml(t.nombre)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="grid-4">
          <div class="form-group">
            <label for="rep-categoria">Categoría (Inventario / V SKU)</label>
            <select id="rep-categoria">
              <option value="">Todas las categorías</option>
              ${categorias.map(cat => `<option value="${escapeHtml(cat.id)}" ${String(f.categoriaId) === String(cat.id) ? "selected" : ""}>${escapeHtml(cat.nombre)}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="rep-estado">Estado / Stock / Saldo</label>
            <select id="rep-estado">
              <option value="TODOS" ${f.estado === "TODOS" ? "selected" : ""}>Todos</option>
              <option value="CON_SALDO" ${f.estado === "CON_SALDO" ? "selected" : ""}>Con stock / saldo &gt; 0</option>
              <option value="PENDIENTE" ${f.estado === "PENDIENTE" ? "selected" : ""}>Pendiente (al día)</option>
              <option value="VENCIDA" ${f.estado === "VENCIDA" ? "selected" : ""}>Vencida</option>
              <option value="PAGADA" ${f.estado === "PAGADA" ? "selected" : ""}>Pagada</option>
              <option value="CON_CASILLEROS" ${f.estado === "CON_CASILLEROS" ? "selected" : ""}>Casilleros &gt; 0</option>
            </select>
          </div>

          <div class="form-group">
            <label for="rep-condicion">Condición</label>
            <select id="rep-condicion">
              <option value="TODOS" ${f.condicion === "TODOS" ? "selected" : ""}>Todas</option>
              <option value="CONTADO" ${f.condicion === "CONTADO" ? "selected" : ""}>Contado</option>
              <option value="CREDITO" ${f.condicion === "CREDITO" ? "selected" : ""}>Crédito</option>
            </select>
          </div>

          <div class="form-group">
            <label for="rep-ruta">Zona / Ruta</label>
            <select id="rep-ruta">
              <option value="">Todas las rutas</option>
              ${rutas.map(r => `<option value="${escapeHtml(r)}" ${String(f.ruta).toLowerCase() === String(r).toLowerCase() ? "selected" : ""}>${escapeHtml(r)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label for="rep-saldo-min">Monto / Saldo Mínimo ($)</label>
            <input type="number" step="0.01" min="0" id="rep-saldo-min" value="${escapeHtml(f.saldoMinUsd)}" placeholder="Ej: 50" />
          </div>
          <div class="form-group">
            <label for="rep-desde">Desde Fecha</label>
            <input type="date" id="rep-desde" value="${escapeHtml(f.fechaDesde)}" />
          </div>
          <div class="form-group">
            <label for="rep-hasta">Hasta Fecha</label>
            <input type="date" id="rep-hasta" value="${escapeHtml(f.fechaHasta)}" />
          </div>
        </div>
      </div>

      ${this.renderActiveTabContent(cxcRows, casRows, cxpRows, invRows, tasa)}
    `;

    this.bindEvents(container);
  },

  renderActiveTabContent(cxcRows, casRows, cxpRows, invRows, tasa) {
    if (this.activeTab === "inventario") {
      return this.renderInventario(invRows, tasa);
    }
    if (this.activeTab === "cxc_individual") {
      return this.renderCxCIndividual(cxcRows, tasa);
    }
    if (this.activeTab === "cxc_casilleros") {
      return this.renderCxCCasilleros(casRows, tasa);
    }
    if (this.activeTab === "entrada_casilleros") {
      return this.renderEntradaCasilleros(this.getFilteredEntradaCasilleros());
    }
    if (this.activeTab === "v_sku") {
      return this.renderVentasSKU(this.getFilteredVentasSKU());
    }
    if (this.activeTab === "cxp") {
      return this.renderCxP(cxpRows, tasa);
    }
    if (this.activeTab === "ganancia_perdida") {
      return this.renderGananciaPerdida(this.getFilteredGananciaPerdida(), tasa);
    }
    return this.renderAnalisisCxC(cxcRows, tasa);
  },

  renderInventario(invRows, tasa) {
    const grupos = this.groupInventarioByCategoria(invRows);
    const totalUnidades = invRows.reduce((acc, r) => acc + r.stock_und_num, 0);
    const totalUsd = invRows.reduce((acc, r) => acc + r.total_usd_num, 0);
    const totalBs = totalUsd * tasa;

    return `
      <div class="card">
        <div class="card-header">
          <h3>Reporte de Inventario — Organizado por Categoría</h3>
          <span class="muted">
            Categorías: <strong>${grupos.length}</strong> •
            SKUs: <strong>${invRows.length}</strong> •
            Unidades: <strong>${totalUnidades}</strong> •
            Total Inventario: <strong style="color:var(--primary);">${fmtUSD(totalUsd)}</strong> (${fmtBs(totalBs)})
          </span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>SKU / Código</th>
                <th>Producto</th>
                <th>Categoría</th>
                <th>Stock (Cajas + Sueltas)</th>
                <th>Precio Caja ($)</th>
                <th>Costo Unit. ($)</th>
                <th>Total Inventario ($)</th>
                <th>Equivalente (Bs.)</th>
              </tr>
            </thead>
            <tbody>
              ${grupos.length ? grupos.map(g => `
                <tr style="background:#f1f5f9;">
                  <td colspan="3"><strong>📁 ${escapeHtml(g.categoria.toUpperCase())}</strong> <span class="muted">(${g.items.length} SKUs)</span></td>
                  <td><strong>${g.total_und} und</strong></td>
                  <td>—</td>
                  <td>—</td>
                  <td><strong style="color:var(--primary);">${fmtUSD(g.total_usd)}</strong></td>
                  <td><strong>${fmtBs(g.total_bs)}</strong></td>
                </tr>
                ${g.items.map(r => `
                  <tr>
                    <td><strong>${escapeHtml(String(r.sku_codigo))}</strong></td>
                    <td>
                      <strong>${escapeHtml(r.nombre_prod)}</strong>
                      ${r.upe_num > 1 ? `<br><span class="muted">Empaque x${r.upe_num} (${escapeHtml(r.presentacion_prod)})</span>` : ""}
                    </td>
                    <td>${escapeHtml(r.categoria_nombre)}</td>
                    <td>
                      <span class="badge ${r.stock_und_num > 0 ? "badge-success" : "badge-warning"}">${escapeHtml(r.desglose_stock_str)}</span>
                      ${r.upe_num > 1 ? `<br><span class="muted">${r.stock_und_num} und totales</span>` : ""}
                    </td>
                    <td>${r.upe_num > 1 ? `<strong>${fmtUSD(r.costo_caja_usd_num)}</strong>` : `<span class="muted">—</span>`}</td>
                    <td>${fmtUSD(r.costo_unit_usd_num)}</td>
                    <td><strong>${fmtUSD(r.total_usd_num)}</strong></td>
                    <td>${fmtBs(r.total_bs_num)}</td>
                  </tr>
                `).join("")}
              `).join("") : `<tr><td colspan="8" class="text-center muted">No hay productos que coincidan con los filtros seleccionados.</td></tr>`}
            </tbody>
            ${invRows.length ? `
              <tfoot>
                <tr>
                  <td colspan="3"><strong>TOTAL GENERAL</strong></td>
                  <td><strong>${totalUnidades} und</strong></td>
                  <td>—</td>
                  <td>—</td>
                  <td><strong>${fmtUSD(totalUsd)}</strong></td>
                  <td><strong>${fmtBs(totalBs)}</strong></td>
                </tr>
              </tfoot>
            ` : ""}
          </table>
        </div>
      </div>
    `;
  },

  renderEntradaCasilleros(entRows) {
    const f = this.filters;
    const totalCantidad = entRows.reduce((acc, r) => acc + Number(r.cantidad || 0), 0);

    const porDia = new Map();
    const porTipo = new Map();
    for (const r of entRows) {
      const k = r.fecha_key;
      const cur = porDia.get(k) || { fecha: k, movimientos: 0, total: 0 };
      cur.movimientos += 1;
      cur.total += Number(r.cantidad || 0);
      porDia.set(k, cur);

      const kt = String(r.tipo_nombre || "Casillero General").trim();
      const curT = porTipo.get(kt) || { tipo: kt, movimientos: 0, total: 0 };
      curT.movimientos += 1;
      curT.total += Number(r.cantidad || 0);
      porTipo.set(kt, curT);
    }
    const resumenDias = Array.from(porDia.values()).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const resumenTipos = Array.from(porTipo.values()).sort((a, b) => b.total - a.total);

    const rangoTexto = (f.fechaDesde || f.fechaHasta)
      ? `Filtro de fecha: <strong>${escapeHtml(f.fechaDesde || "Inicio")}</strong> → <strong>${escapeHtml(f.fechaHasta || "Hoy")}</strong>`
      : "Mostrando todas las devoluciones físicas registradas";

    return `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div class="kpi-label">Total Casilleros Entrados</div>
          <div class="kpi-value" style="color:var(--primary);">${totalCantidad}</div>
          <div class="kpi-sub">Devolución física acumulada en filtro</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Movimientos Registrados</div>
          <div class="kpi-value">${entRows.length}</div>
          <div class="kpi-sub">${resumenDias.length} día(s) con entradas</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-header">
          <div>
            <h3>Totales Ingresados por Tipo de Casillero</h3>
            <p class="muted">${rangoTexto}</p>
          </div>
          <span class="muted">Total General: <strong style="color:var(--primary);">${totalCantidad}</strong> casilleros</span>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Tipo de Casillero</th>
                <th>Movimientos</th>
                <th>Total Ingresado</th>
              </tr>
            </thead>
            <tbody>
              ${resumenTipos.length ? resumenTipos.map(t => `
                <tr>
                  <td><strong>${escapeHtml(t.tipo)}</strong></td>
                  <td>${t.movimientos}</td>
                  <td><span class="badge badge-success">${t.total} casilleros</span></td>
                </tr>
              `).join("") : `<tr><td colspan="3" class="text-center muted">Sin entradas por tipo para el rango seleccionado.</td></tr>`}
            </tbody>
            ${resumenTipos.length ? `
              <tfoot>
                <tr>
                  <td><strong>TOTAL GENERAL</strong></td>
                  <td><strong>${entRows.length}</strong></td>
                  <td><strong>${totalCantidad} casilleros</strong></td>
                </tr>
              </tfoot>
            ` : ""}
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-header">
          <div>
            <h3>Resumen Diario de Entrada de Casilleros</h3>
            <p class="muted">${rangoTexto}</p>
          </div>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Movimientos</th>
                <th>Total Casilleros Entrados</th>
              </tr>
            </thead>
            <tbody>
              ${resumenDias.length ? resumenDias.map(d => `
                <tr>
                  <td><strong>${escapeHtml(d.fecha)}</strong></td>
                  <td>${d.movimientos}</td>
                  <td><span class="badge badge-success">${d.total} casilleros</span></td>
                </tr>
              `).join("") : `<tr><td colspan="3" class="text-center muted">Sin entradas de casilleros para el rango seleccionado.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Detalle de Devolución Física de Casilleros</h3>
          <span class="muted">Total: <strong style="color:var(--primary);">${totalCantidad}</strong> casilleros</span>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>RIF / Ruta</th>
                <th>Tipo Casillero</th>
                <th>Movimiento</th>
                <th>Referencia</th>
                <th>Observación</th>
                <th>Cantidad Entrada</th>
              </tr>
            </thead>
            <tbody>
              ${entRows.length ? entRows.map(r => `
                <tr>
                  <td><strong>${r.fecha_obj ? fmtFecha(r.fecha_obj) : "-"}</strong></td>
                  <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
                  <td>${escapeHtml(r.rif_cedula)}<br><span class="muted">${escapeHtml(r.zona_ruta)}</span></td>
                  <td>${escapeHtml(r.tipo_nombre)}</td>
                  <td><span class="badge badge-info">${escapeHtml(r.tipo_movimiento)}</span></td>
                  <td>${escapeHtml(r.referencia)}</td>
                  <td>${escapeHtml(r.observaciones)}</td>
                  <td><strong>${r.cantidad}</strong></td>
                </tr>
              `).join("") : `<tr><td colspan="8" class="text-center muted">No hay devoluciones físicas de casilleros para los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderVentasSKU(skuRows) {
    const f = this.filters;
    const totalCajasEq = skuRows.reduce((s, r) => s + r.cajas_equivalentes, 0);
    const totalCajasComp = skuRows.reduce((s, r) => s + r.cajas_completas, 0);
    const totalSueltas = skuRows.reduce((s, r) => s + r.unidades_sueltas, 0);
    const totalUnd = skuRows.reduce((s, r) => s + r.unidades_vendidas, 0);
    const totalVenta = skuRows.reduce((s, r) => s + r.venta_usd, 0);

    const rangoTexto = (f.fechaDesde || f.fechaHasta)
      ? `Rango: <strong>${escapeHtml(f.fechaDesde || "Inicio")}</strong> → <strong>${escapeHtml(f.fechaHasta || "Hoy")}</strong>`
      : "Todas las fechas (facturas vigentes)";

    return `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div class="kpi-label">SKUs Vendidos</div>
          <div class="kpi-value" style="color:var(--primary);">${skuRows.length}</div>
          <div class="kpi-sub">Con movimiento en el período</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Cajas / Bultos Vendidos</div>
          <div class="kpi-value">${totalCajasEq.toFixed(2)}</div>
          <div class="kpi-sub">${totalCajasComp} completas • ${totalSueltas} und sueltas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Unidades</div>
          <div class="kpi-value">${totalUnd} und</div>
          <div class="kpi-sub">Suma total de unidades vendidas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Venta Total ($)</div>
          <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalVenta)}</div>
          <div class="kpi-sub">Facturado neto en filtro</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Reporte V SKU — Cajas / Bultos Vendidos por SKU</h3>
            <p class="muted">${rangoTexto}</p>
          </div>
          <span class="muted">
            Cajas Eq.: <strong>${totalCajasEq.toFixed(2)}</strong> •
            Unidades: <strong>${totalUnd}</strong> •
            Venta: <strong style="color:var(--primary);">${fmtUSD(totalVenta)}</strong>
          </span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Producto</th>
                <th>Categoría</th>
                <th>Desglose (Cajas / Sueltas)</th>
                <th>Cajas / Bultos Eq.</th>
                <th>Total Unidades</th>
                <th>Facturas</th>
                <th>Clientes</th>
                <th>Venta ($)</th>
              </tr>
            </thead>
            <tbody>
              ${skuRows.length ? skuRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(String(r.sku))}</strong></td>
                  <td>
                    <strong>${escapeHtml(r.nombre)}</strong>
                    ${r.upe > 1 ? `<br><span class="muted">Empaque x${r.upe} (${escapeHtml(r.presentacion)})</span>` : ""}
                  </td>
                  <td>${escapeHtml(r.categoria_nombre)}</td>
                  <td><span class="badge badge-success">${escapeHtml(r.desglose_vendido)}</span></td>
                  <td><strong>${r.cajas_equivalentes.toFixed(2)}</strong></td>
                  <td>${r.unidades_vendidas}</td>
                  <td>${r.facturas_count}</td>
                  <td>${r.clientes_count}</td>
                  <td><strong>${fmtUSD(r.venta_usd)}</strong></td>
                </tr>
              `).join("") : `<tr><td colspan="9" class="text-center muted">No hay ventas por SKU para el rango o filtros seleccionados.</td></tr>`}
            </tbody>
            ${skuRows.length ? `
              <tfoot>
                <tr>
                  <td colspan="4"><strong>TOTAL GENERAL</strong></td>
                  <td><strong>${totalCajasEq.toFixed(2)}</strong></td>
                  <td><strong>${totalUnd}</strong></td>
                  <td>—</td>
                  <td>—</td>
                  <td><strong>${fmtUSD(totalVenta)}</strong></td>
                </tr>
              </tfoot>
            ` : ""}
          </table>
        </div>
      </div>
    `;
  },

  renderAnalisisCxC(cxcRows, tasa) {
    const tramos = ["Al día / Por vencer", "1 - 15 días", "16 - 30 días", "31 - 60 días", "+60 días"];
    const conSaldo = cxcRows.filter(r => r.saldo_usd_num > 0.009);
    const totalSaldo = conSaldo.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    const resumenTramos = tramos.map(tramo => {
      const items = conSaldo.filter(r => r.aging === tramo);
      const montoUsd = items.reduce((acc, r) => acc + r.saldo_usd_num, 0);
      const pct = totalSaldo > 0 ? (montoUsd / totalSaldo) * 100 : 0;
      return { tramo, cantidad: items.length, montoUsd, montoBs: montoUsd * tasa, pct };
    });

    const porClienteMap = new Map();
    for (const r of conSaldo) {
      const key = this.getClienteKey(r);
      if (!porClienteMap.has(key)) {
        porClienteMap.set(key, {
          cliente_id: Number(r.cliente_id || 0),
          cliente_nombre: r.cliente_nombre,
          rif_cedula: r.rif_cedula,
          zona_ruta: r.zona_ruta,
          facturas: 0,
          saldoUsd: 0,
          vencidoUsd: 0,
          maxDias: 0
        });
      }
      const cRow = porClienteMap.get(key);
      cRow.facturas += 1;
      cRow.saldoUsd += r.saldo_usd_num;
      if (r.dias_vencidos > 0) cRow.vencidoUsd += r.saldo_usd_num;
      if (r.dias_vencidos > cRow.maxDias) cRow.maxDias = r.dias_vencidos;
    }

    const rankingClientes = Array.from(porClienteMap.values()).sort((a, b) => {
      if (this.filters.ordenarPor === "dias_desc") return b.maxDias - a.maxDias || b.saldoUsd - a.saldoUsd;
      if (this.filters.ordenarPor === "dias_asc") return a.maxDias - b.maxDias || b.saldoUsd - a.saldoUsd;
      return b.saldoUsd - a.saldoUsd;
    });

    return `
      <div class="card">
        <div class="card-header">
          <h3>Análisis de Antigüedad de CxC (Aging)</h3>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Tramo de Antigüedad</th>
                <th>Facturas</th>
                <th>Saldo USD</th>
                <th>Equivalente Bs.</th>
                <th>% Participación</th>
              </tr>
            </thead>
            <tbody>
              ${resumenTramos.map(t => `
                <tr>
                  <td><strong>${escapeHtml(t.tramo)}</strong></td>
                  <td>${t.cantidad}</td>
                  <td><strong>${fmtUSD(t.montoUsd)}</strong></td>
                  <td>${fmtBs(t.montoBs)}</td>
                  <td><span class="badge ${t.tramo.includes("+60") || t.tramo.includes("31 - 60") ? "badge-danger" : (t.tramo.includes("Al día") ? "badge-success" : "badge-warning")}">${t.pct.toFixed(1)}%</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Detalle de Facturas (CxC — Días Vencidos y Ordenamiento)</h3>
          <span class="muted">${cxcRows.length} factura(s) listadas</span>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Cliente</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Total $</th>
                <th>Saldo $</th>
                <th>Días Venc.</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${cxcRows.length ? cxcRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.numero_factura || r.id)}</strong></td>
                  <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
                  <td>${fmtFecha(r.fecha_emision)}</td>
                  <td>${fmtFecha(r.fecha_vencimiento)}</td>
                  <td>${fmtUSD(r.total_usd_num)}</td>
                  <td><strong>${fmtUSD(r.saldo_usd_num)}</strong></td>
                  <td>${r.dias_vencidos > 0 ? `<span class="badge badge-danger">${r.dias_vencidos} días</span>` : `<span class="badge badge-success">0 días</span>`}</td>
                  <td><span class="badge ${r.estado_calc === "PAGADA" ? "badge-success" : (r.estado_calc === "VENCIDA" ? "badge-danger" : "badge-warning")}">${escapeHtml(r.estado_calc)}</span></td>
                </tr>
              `).join("") : `<tr><td colspan="8" class="text-center muted">No hay facturas con los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Concentración de Deuda por Cliente</h3>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RIF / Cédula</th>
                <th>Ruta</th>
                <th>Facturas</th>
                <th>Saldo Total $</th>
                <th>Vencido $</th>
                <th>Máx. Días Venc.</th>
                <th>% Cartera</th>
              </tr>
            </thead>
            <tbody>
              ${rankingClientes.length ? rankingClientes.map(c => {
                const pct = totalSaldo > 0 ? (c.saldoUsd / totalSaldo) * 100 : 0;
                return `
                  <tr>
                    <td><strong>${escapeHtml(c.cliente_nombre)}</strong></td>
                    <td>${escapeHtml(c.rif_cedula || "-")}</td>
                    <td>${escapeHtml(c.zona_ruta || "-")}</td>
                    <td>${c.facturas}</td>
                    <td><strong>${fmtUSD(c.saldoUsd)}</strong></td>
                    <td style="color:${c.vencidoUsd > 0 ? "var(--danger)" : "inherit"};">${fmtUSD(c.vencidoUsd)}</td>
                    <td>${c.maxDias > 0 ? `<span class="badge badge-danger">${c.maxDias} d</span>` : `<span class="badge badge-success">0 d</span>`}</td>
                    <td>${pct.toFixed(1)}%</td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="8" class="text-center muted">No hay saldos de CxC con los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxCIndividual(cxcRows, tasa) {
    const clientesResumen = this.getConsolidadoCxCClientes(cxcRows);
    const totalDebe = clientesResumen.reduce((acc, c) => acc + c.saldo_usd, 0);
    const totalVencido = clientesResumen.reduce((acc, c) => acc + c.vencido_usd, 0);

    const expandedData = this.expandedClienteId
      ? this.getHistorialCliente(this.expandedClienteId, cxcRows)
      : null;

    return `
      <div class="card">
        <div class="card-header">
          <h3>CxC Individual por Cliente (Clic para ver historial)</h3>
          <span class="muted">Saldo Pendiente Total: <strong style="color:var(--primary);">${fmtUSD(totalDebe)}</strong> (${fmtBs(totalDebe * tasa)}) • Vencido: <strong style="color:var(--danger);">${fmtUSD(totalVencido)}</strong></span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RIF / Cédula</th>
                <th>Saldo Pendiente ($)</th>
                <th>Vencido ($)</th>
                <th>Días Venc.</th>
                <th>Casilleros</th>
                <th>Historial</th>
              </tr>
            </thead>
            <tbody>
              ${clientesResumen.length ? clientesResumen.map(c => {
                const isOpen = Number(this.expandedClienteId) === Number(c.cliente_id);
                const estadoCli = c.saldo_usd <= 0.009
                  ? `<span class="badge badge-success">AL DÍA / PAGADO</span>`
                  : (c.max_dias_venc > 0
                    ? `<span class="badge badge-danger">${c.max_dias_venc} días</span>`
                    : `<span class="badge badge-warning">0 días</span>`);

                return `
                  <tr class="rep-cliente-row" data-cliente-id="${c.cliente_id}" style="cursor:pointer; ${isOpen ? "background:#eff6ff;" : ""}">
                    <td>
                      <strong>${escapeHtml(c.cliente_nombre)}</strong>
                      ${c.telefonos && c.telefonos !== "-" ? `<br><span class="muted">${escapeHtml(c.telefonos)}</span>` : ""}
                    </td>
                    <td>${escapeHtml(c.rif_cedula)}</td>
                    <td><strong>${fmtUSD(c.saldo_usd)}</strong><br><span class="muted">${fmtBs(c.saldo_usd * tasa)}</span></td>
                    <td style="color:${c.vencido_usd > 0.009 ? "var(--danger)" : "inherit"};">${c.vencido_usd > 0.009 ? fmtUSD(c.vencido_usd) : "—"}</td>
                    <td>${estadoCli}</td>
                    <td><span class="badge ${c.casilleros_pend > 0 ? "badge-warning" : "badge-info"}">${c.casilleros_pend}</span></td>
                    <td>
                      <button type="button" class="btn ${isOpen ? "btn-primary" : "btn-outline"} btn-sm" data-toggle-cliente="${c.cliente_id}">
                        ${isOpen ? "▲ Ocultar" : "▼ Ver historial"}
                      </button>
                    </td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="7" class="text-center muted">No hay clientes con movimientos de CxC para los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      ${expandedData ? this.renderHistorialClientePanel(expandedData, tasa) : ""}
    `;
  },

  renderHistorialClientePanel(data, tasa) {
    const cli = data.cliente || {};
    const facturas = data.facturas || [];
    const abonos = data.abonos || [];
    const casilleros = data.casilleros || [];

    const totalFact = facturas.reduce((s, f) => s + f.total_usd_num, 0);
    const totalSaldo = facturas.reduce((s, f) => s + f.saldo_usd_num, 0);
    const totalVenc = facturas.filter(f => f.dias_vencidos > 0).reduce((s, f) => s + f.saldo_usd_num, 0);
    const maxDias = facturas.reduce((m, f) => Math.max(m, Number(f.dias_vencidos || 0)), 0);

    return `
      <div class="card" id="panel-historial-cliente" style="border-left:4px solid var(--primary);">
        <div class="card-header">
          <div>
            <h3>Historial Detallado — ${escapeHtml(cli.razon_social || "Cliente")}</h3>
            <p class="muted">
              RIF/CI: <strong>${escapeHtml(cli.rif_cedula || "-")}</strong> •
              Ruta: <strong>${escapeHtml(cli.zona_ruta || "-")}</strong> •
              Tel: <strong>${escapeHtml(cli.telefonos || "-")}</strong> •
              Dirección: <strong>${escapeHtml(cli.direccion || "-")}</strong>
            </p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-cerrar-historial">✕ Cerrar historial</button>
        </div>

        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card">
            <div class="kpi-label">Debe Actualmente ($)</div>
            <div class="kpi-value" style="color:var(--primary);">${fmtUSD(totalSaldo)}</div>
            <div class="kpi-sub">Eq.: ${fmtBs(totalSaldo * tasa)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Monto Vencido ($)</div>
            <div class="kpi-value" style="color:var(--danger);">${fmtUSD(totalVenc)}</div>
            <div class="kpi-sub">Máx. atraso: ${maxDias} días</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Facturado ($)</div>
            <div class="kpi-value">${fmtUSD(totalFact)}</div>
            <div class="kpi-sub">${facturas.length} factura(s)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Casilleros Pendientes</div>
            <div class="kpi-value" style="color:var(--warning);">${casilleros.reduce((s, c) => s + Number(c.saldo_pendiente || 0), 0)}</div>
            <div class="kpi-sub">${casilleros.length} tipo(s) de casillero</div>
          </div>
        </div>

        <h4 style="margin-bottom:8px; color:var(--primary);">1. Facturas del Cliente</h4>
        <div class="table-responsive" style="margin-bottom:16px;">
          <table>
            <thead>
              <tr>
                <th>Factura</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Condición</th>
                <th>Total $</th>
                <th>Abonado $</th>
                <th>Saldo $</th>
                <th>Días Venc.</th>
                <th>Estado</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              ${facturas.length ? facturas.map(f => `
                <tr>
                  <td><strong>${escapeHtml(f.numero_factura || f.id)}</strong></td>
                  <td>${fmtFecha(f.fecha_emision)}</td>
                  <td>${fmtFecha(f.fecha_vencimiento)}</td>
                  <td>${escapeHtml(f.condicion_pago || "-")}</td>
                  <td>${fmtUSD(f.total_usd_num)}</td>
                  <td>${fmtUSD(f.abonado_usd_num)}</td>
                  <td><strong>${fmtUSD(f.saldo_usd_num)}</strong></td>
                  <td>${f.dias_vencidos > 0 ? `<span class="badge badge-danger">${f.dias_vencidos}</span>` : `0`}</td>
                  <td><span class="badge ${f.estado_calc === "PAGADA" ? "badge-success" : (f.estado_calc === "VENCIDA" ? "badge-danger" : "badge-warning")}">${escapeHtml(f.estado_calc)}</span></td>
                  <td>
                    ${typeof FacturacionModule !== "undefined" && FacturacionModule.imprimirFactura
                      ? `<button type="button" class="btn btn-outline btn-sm" onclick="FacturacionModule.imprimirFactura(${f.id}, false)">🖨️</button>`
                      : ""}
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="10" class="text-center muted">Sin facturas registradas para este cliente.</td></tr>`}
            </tbody>
          </table>
        </div>

        <h4 style="margin-bottom:8px; color:var(--primary);">2. Historial de Abonos / Cobros</h4>
        <div class="table-responsive" style="margin-bottom:16px;">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Referencia / Recibo</th>
                <th>Método / Observación</th>
                <th>Monto USD</th>
                <th>Monto Bs.</th>
              </tr>
            </thead>
            <tbody>
              ${abonos.length ? abonos.map(a => `
                <tr>
                  <td>${fmtFecha(a.fecha_pago || a.fecha_cobro || a.fecha || a.created_at)}</td>
                  <td><strong>${escapeHtml(a.referencia || a.numero_recibo || a.id || "-")}</strong></td>
                  <td>${escapeHtml(a.metodo_pago || a.metodo || a.observaciones || "-")}</td>
                  <td><strong>${fmtUSD(Number(a.monto_usd || 0))}</strong></td>
                  <td>${fmtBs(Number(a.monto_bs || 0))}</td>
                </tr>
              `).join("") : `<tr><td colspan="5" class="text-center muted">No hay abonos/cobros registrados para este cliente.</td></tr>`}
            </tbody>
          </table>
        </div>

        <h4 style="margin-bottom:8px; color:var(--primary);">3. Casilleros del Cliente</h4>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Tipo Casillero</th>
                <th>Prestados</th>
                <th>Devueltos</th>
                <th>Saldo Pendiente</th>
                <th>Últ. Ref.</th>
                <th>Últ. Fecha</th>
              </tr>
            </thead>
            <tbody>
              ${casilleros.length ? casilleros.map(c => `
                <tr>
                  <td><strong>${escapeHtml(c.tipo_nombre)}</strong></td>
                  <td>${Number(c.prestados || 0)}</td>
                  <td>${Number(c.devueltos || 0)}</td>
                  <td><span class="badge ${Number(c.saldo_pendiente || 0) > 0 ? "badge-warning" : "badge-success"}">${Number(c.saldo_pendiente || 0)}</span></td>
                  <td>${escapeHtml(c.ultima_referencia || "-")}</td>
                  <td>${c.ultimo_movimiento ? fmtFecha(c.ultimo_movimiento) : "-"}</td>
                </tr>
              `).join("") : `<tr><td colspan="6" class="text-center muted">Sin movimientos de casilleros para este cliente.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxCCasilleros(casRows) {
    const totalPrestado = casRows.reduce((acc, r) => acc + Number(r.prestados || 0), 0);
    const totalDevuelto = casRows.reduce((acc, r) => acc + Number(r.devueltos || 0), 0);
    const totalPendiente = casRows.reduce((acc, r) => acc + Number(r.saldo_pendiente || 0), 0);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Reporte de CxC de Casilleros por Cliente</h3>
          <span class="muted">Prestados: <strong>${totalPrestado}</strong> • Devueltos: <strong>${totalDevuelto}</strong> • Pendientes: <strong style="color:var(--warning);">${totalPendiente}</strong></span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>RIF / Cédula</th>
                <th>Ruta</th>
                <th>Tipo Casillero</th>
                <th>Prestados</th>
                <th>Devueltos</th>
                <th>Saldo Pendiente</th>
                <th>Últ. Ref.</th>
                <th>Últ. Fecha</th>
              </tr>
            </thead>
            <tbody>
              ${casRows.length ? casRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.cliente_nombre)}</strong></td>
                  <td>${escapeHtml(r.rif_cedula || "-")}</td>
                  <td>${escapeHtml(r.zona_ruta || "-")}</td>
                  <td>${escapeHtml(r.tipo_nombre)}</td>
                  <td>${Number(r.prestados || 0)}</td>
                  <td>${Number(r.devueltos || 0)}</td>
                  <td><span class="badge ${Number(r.saldo_pendiente || 0) > 0 ? "badge-warning" : "badge-success"}">${Number(r.saldo_pendiente || 0)}</span></td>
                  <td>${escapeHtml(r.ultima_referencia || "-")}</td>
                  <td>${r.ultimo_movimiento ? fmtFecha(r.ultimo_movimiento) : "-"}</td>
                </tr>
              `).join("") : `<tr><td colspan="9" class="text-center muted">No hay movimientos o saldos de casilleros para los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderCxP(cxpRows, tasa) {
    const totalCompra = cxpRows.reduce((acc, r) => acc + r.total_usd_num, 0);
    const totalPagado = cxpRows.reduce((acc, r) => acc + r.pagado_usd_num, 0);
    const totalSaldo = cxpRows.reduce((acc, r) => acc + r.saldo_usd_num, 0);

    return `
      <div class="card">
        <div class="card-header">
          <h3>Cuentas por Pagar (CxP — Proveedores)</h3>
          <span class="muted">Total Compras: <strong>${fmtUSD(totalCompra)}</strong> • Pagado: <strong>${fmtUSD(totalPagado)}</strong> • Saldo CxP: <strong style="color:var(--danger);">${fmtUSD(totalSaldo)}</strong> (${fmtBs(totalSaldo * tasa)})</span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Documento</th>
                <th>Proveedor</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Total $</th>
                <th>Pagado $</th>
                <th>Saldo $</th>
                <th>Días Venc.</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${cxpRows.length ? cxpRows.map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.numero_documento || r.numero_factura || r.id)}</strong></td>
                  <td>${escapeHtml(r.proveedor_nombre)}<br><span class="muted">${escapeHtml(r.rif_proveedor || "")}</span></td>
                  <td>${fmtFecha(r.fecha_emision || r.fecha_compra)}</td>
                  <td>${fmtFecha(r.fecha_vencimiento)}</td>
                  <td>${fmtUSD(r.total_usd_num)}</td>
                  <td>${fmtUSD(r.pagado_usd_num)}</td>
                  <td><strong>${fmtUSD(r.saldo_usd_num)}</strong></td>
                  <td>${r.dias_vencidos > 0 ? `<span class="badge badge-danger">${r.dias_vencidos}</span>` : `0`}</td>
                  <td><span class="badge ${r.estado_calc === "PAGADA" ? "badge-success" : (r.estado_calc === "VENCIDA" ? "badge-danger" : "badge-warning")}">${escapeHtml(r.estado_calc)}</span></td>
                </tr>
              `).join("") : `<tr><td colspan="9" class="text-center muted">No hay cuentas por pagar con los filtros seleccionados.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  bindEvents(container) {
    container.querySelectorAll("[data-rep-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.getAttribute("data-rep-tab");
        this.render(container);
      });
    });

    container.querySelectorAll(".rep-cliente-row").forEach(row => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const cid = Number(row.getAttribute("data-cliente-id"));
        this.expandedClienteId = Number(this.expandedClienteId) === cid ? null : cid;
        this.render(container);
        if (this.expandedClienteId) {
          setTimeout(() => {
            document.getElementById("panel-historial-cliente")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 50);
        }
      });
    });

    container.querySelectorAll("[data-toggle-cliente]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const cid = Number(btn.getAttribute("data-toggle-cliente"));
        this.expandedClienteId = Number(this.expandedClienteId) === cid ? null : cid;
        this.render(container);
        if (this.expandedClienteId) {
          setTimeout(() => {
            document.getElementById("panel-historial-cliente")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 50);
        }
      });
    });

    document.getElementById("btn-cerrar-historial")?.addEventListener("click", () => {
      this.expandedClienteId = null;
      this.render(container);
    });

    const mapInputs = [
      ["rep-search", "search"],
      ["rep-cliente", "clienteId"],
      ["rep-proveedor", "proveedorId"],
      ["rep-tipo-cas", "tipoCasilleroId"],
      ["rep-categoria", "categoriaId"],
      ["rep-estado", "estado"],
      ["rep-condicion", "condicion"],
      ["rep-ruta", "ruta"],
      ["rep-saldo-min", "saldoMinUsd"],
      ["rep-desde", "fechaDesde"],
      ["rep-hasta", "fechaHasta"],
      ["rep-ordenar", "ordenarPor"]
    ];

    const syncFiltersFromDOM = () => {
      for (const [elId, prop] of mapInputs) {
        const el = document.getElementById(elId);
        if (el) this.filters[prop] = el.value;
      }
    };

    for (const [elId, prop] of mapInputs) {
      const el = document.getElementById(elId);
      if (!el) continue;
      const evtName = el.tagName === "INPUT" && el.type === "text" ? "input" : "change";
      el.addEventListener(evtName, (e) => {
        this.filters[prop] = e.target.value;
        this.render(container);
      });
    }

    document.getElementById("btn-aplicar-filtros")?.addEventListener("click", () => {
      syncFiltersFromDOM();
      this.render(container);
    });

    document.getElementById("btn-export-pdf")?.addEventListener("click", () => this.exportPDF());
    document.getElementById("btn-export-csv")?.addEventListener("click", () => this.exportCSV());

    document.getElementById("btn-limpiar-filtros")?.addEventListener("click", () => {
      this.expandedClienteId = null;
      this.filters = {
        search: "",
        clienteId: "",
        proveedorId: "",
        tipoCasilleroId: "",
        categoriaId: "",
        estado: "TODOS",
        condicion: "TODOS",
        ruta: "",
        fechaDesde: "",
        fechaHasta: "",
        saldoMinUsd: "",
        ordenarPor: "monto_desc"
      };
      this.render(container);
    });
  },

  getFilteredGananciaPerdida() {
    const f = this.filters;
    const search = (f.search || "").trim().toLowerCase();
    const desde = this.parseDate(f.fechaDesde);
    const hasta = this.parseDate(f.fechaHasta);
    const tasa = this.getTasaRef();
    const saldoMin = f.saldoMinUsd !== "" ? Number(f.saldoMinUsd) : null;

    const facturas = (AppState.facturas || []).filter(fac => String(fac.estado || "").toUpperCase() !== "ANULADA");
    const detalles = AppState.facturasDetalle || [];
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const catMap = Object.fromEntries((AppState.categorias || []).map(c => [Number(c.id), c.nombre || c.descripcion || ""]));
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));

    const facFiltradas = new Map();
    for (const fac of facturas) {
      const fEmision = this.parseDate(fac.fecha_emision);
      if (desde && (!fEmision || fEmision < desde)) continue;
      if (hasta && (!fEmision || fEmision > hasta)) continue;
      if (f.clienteId && Number(fac.cliente_id) !== Number(f.clienteId)) continue;
      if (f.condicion !== "TODOS" && String(fac.condicion_pago || "").toUpperCase() !== f.condicion) continue;
      const cli = cliMap[Number(fac.cliente_id)] || {};
      if (f.ruta && String(cli.zona_ruta || "").toLowerCase() !== String(f.ruta).toLowerCase()) continue;
      facFiltradas.set(Number(fac.id), { fac, cli });
    }

    const porProducto = new Map();
    for (const d of detalles) {
      const facEntry = facFiltradas.get(Number(d.factura_id));
      if (!facEntry) continue;

      const pid = Number(d.producto_id || 0);
      const prod = prodMap[pid] || {};
      const upe = Math.max(1, Number(prod.unidades_por_empaque || d.unidades_por_empaque || 1));
      const presentacion = prod.presentacion || d.presentacion || "caja";
      const stockActualUnd = Number(prod.stock_unidades ?? prod.stock ?? 0);

      const undVendidas = Number(
        d.unidades_totales ??
        d.cantidad_unidades ??
        (Number(d.cantidad || 0) * (d.venta_por_unidad ? 1 : upe)) ??
        0
      );

      const ventaUsd = Number(
        d.subtotal_usd ??
        d.total_usd ??
        (Number(d.precio_unitario_usd || 0) * Number(d.cantidad || 0)) ??
        0
      );

      const costoDet = Number(d.costo_unitario_usd ?? 0);
      const costoUnitUsd = costoDet > 0 ? costoDet : this.getCostoUnitarioUsd(prod);
      const costoFaltante = costoUnitUsd <= 0 && ventaUsd > 0;
      const costoUsd = undVendidas > 0 ? (costoUnitUsd * undVendidas) : 0;
      const gananciaUsd = ventaUsd - costoUsd;
      const margenPct = ventaUsd > 0 ? (gananciaUsd / ventaUsd) * 100 : 0;

      const sku = prod.sku || prod.codigo || pid || "-";
      const nombre = prod.nombre || prod.descripcion || d.producto_nombre || `Producto #${pid}`;
      const categoria = prod.categoria_nombre || catMap[Number(prod.categoria_id)] || prod.categoria || "-";
      const condicion = String(facEntry.fac.condicion_pago || "OTRA").toUpperCase();
      const ruta = String(facEntry.cli.zona_ruta || "Sin ruta").trim() || "Sin ruta";
      const clienteNombre = String(facEntry.cli.razon_social || "Cliente").trim() || "Cliente";

      if (!porProducto.has(pid)) {
        porProducto.set(pid, {
          producto_id: pid,
          sku,
          nombre,
          categoria,
          upe,
          presentacion,
          stock_actual_und: stockActualUnd,
          costo_faltante: costoFaltante,
          facturas_set: new Set(),
          unidades_vendidas: 0,
          venta_usd: 0,
          costo_usd: 0,
          ganancia_usd: 0,
          margen_pct: 0,
          ganancia_bs: 0,
          venta_contado_usd: 0,
          venta_credito_usd: 0,
          ganancia_contado_usd: 0,
          ganancia_credito_usd: 0,
          rutas_map: new Map(),
          clientes_map: new Map()
        });
      }

      const acc = porProducto.get(pid);
      acc.costo_faltante = acc.costo_faltante || costoFaltante;
      acc.facturas_set.add(Number(d.factura_id));
      acc.unidades_vendidas += undVendidas;
      acc.venta_usd += ventaUsd;
      acc.costo_usd += costoUsd;
      acc.ganancia_usd += gananciaUsd;
      acc.ganancia_bs = acc.ganancia_usd * tasa;
      acc.margen_pct = acc.venta_usd > 0 ? (acc.ganancia_usd / acc.venta_usd) * 100 : 0;

      if (condicion === "CONTADO") {
        acc.venta_contado_usd += ventaUsd;
        acc.ganancia_contado_usd += gananciaUsd;
      } else if (condicion === "CREDITO") {
        acc.venta_credito_usd += ventaUsd;
        acc.ganancia_credito_usd += gananciaUsd;
      }

      const rAcc = acc.rutas_map.get(ruta) || { ruta, venta_usd: 0, ganancia_usd: 0, und: 0 };
      rAcc.venta_usd += ventaUsd;
      rAcc.ganancia_usd += gananciaUsd;
      rAcc.und += undVendidas;
      acc.rutas_map.set(ruta, rAcc);

      const cKey = Number(facEntry.fac.cliente_id || 0);
      const cAcc = acc.clientes_map.get(cKey) || { cliente: clienteNombre, venta_usd: 0, ganancia_usd: 0, und: 0 };
      cAcc.venta_usd += ventaUsd;
      cAcc.ganancia_usd += gananciaUsd;
      cAcc.und += undVendidas;
      acc.clientes_map.set(cKey, cAcc);
    }

    const totalGananciaGlobal = Array.from(porProducto.values()).reduce((s, x) => s + x.ganancia_usd, 0);

    return Array.from(porProducto.values())
      .map(r => {
        const gananciaPorUnd = r.unidades_vendidas > 0 ? (r.ganancia_usd / r.unidades_vendidas) : 0;
        const gananciaPorEmp = r.upe > 1 ? (gananciaPorUnd * r.upe) : gananciaPorUnd;
        const coberturaDias = r.unidades_vendidas > 0 ? (r.stock_actual_und / r.unidades_vendidas) : 0;
        const topRuta = Array.from(r.rutas_map.values()).sort((a, b) => b.venta_usd - a.venta_usd)[0] || null;
        const topCliente = Array.from(r.clientes_map.values()).sort((a, b) => b.venta_usd - a.venta_usd)[0] || null;

        return {
          ...r,
          facturas_count: r.facturas_set.size,
          desglose_vendido: this.formatDesgloseStock(r.unidades_vendidas, r.upe, r.presentacion),
          participacion_ganancia_pct: totalGananciaGlobal !== 0 ? (r.ganancia_usd / totalGananciaGlobal) * 100 : 0,
          ganancia_por_und_usd: gananciaPorUnd,
          ganancia_por_emp_usd: gananciaPorEmp,
          cobertura_ratio: coberturaDias,
          top_ruta: topRuta ? topRuta.ruta : "-",
          top_cliente: topCliente ? topCliente.cliente : "-"
        };
      })
      .filter(row => {
        if (saldoMin !== null && !Number.isNaN(saldoMin) && row.venta_usd < saldoMin) return false;
        if (search) {
          const hay = [row.sku, row.nombre, row.categoria, row.top_ruta, row.top_cliente].filter(Boolean).join(" ").toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (f.ordenarPor) {
          case "monto_asc":
            return a.ganancia_usd - b.ganancia_usd;
          case "nombre_asc":
            return String(a.nombre).localeCompare(String(b.nombre), "es", { sensitivity: "base" });
          case "nombre_desc":
            return String(b.nombre).localeCompare(String(a.nombre), "es", { sensitivity: "base" });
          case "stock_desc":
            return b.unidades_vendidas - a.unidades_vendidas;
          case "monto_desc":
          default:
            if (b.unidades_vendidas !== a.unidades_vendidas) {
              return b.unidades_vendidas - a.unidades_vendidas;
            }
            return b.ganancia_usd - a.ganancia_usd;
        }
      });
  },

  renderGananciaPerdida(rows, tasa) {
    const f = this.filters;
    const totalUnd = rows.reduce((s, r) => s + r.unidades_vendidas, 0);
    const totalVenta = rows.reduce((s, r) => s + r.venta_usd, 0);
    const totalCosto = rows.reduce((s, r) => s + r.costo_usd, 0);
    const totalGanancia = rows.reduce((s, r) => s + r.ganancia_usd, 0);
    const margenGlobal = totalVenta > 0 ? (totalGanancia / totalVenta) * 100 : 0;

    const totalContadoVenta = rows.reduce((s, r) => s + r.venta_contado_usd, 0);
    const totalCreditoVenta = rows.reduce((s, r) => s + r.venta_credito_usd, 0);
    const totalContadoGan = rows.reduce((s, r) => s + r.ganancia_contado_usd, 0);
    const totalCreditoGan = rows.reduce((s, r) => s + r.ganancia_credito_usd, 0);

    const topMasVendido = rows.length ? [...rows].sort((a, b) => b.unidades_vendidas - a.unidades_vendidas)[0] : null;
    const topMasRentable = rows.length ? [...rows].sort((a, b) => b.ganancia_usd - a.ganancia_usd)[0] : null;
    const conPerdida = rows.filter(r => r.ganancia_usd < -0.009);
    const sinCosto = rows.filter(r => r.costo_faltante);

    const rutaAgg = new Map();
    for (const r of rows) {
      for (const [k, v] of r.rutas_map.entries()) {
        const cur = rutaAgg.get(k) || { ruta: k, und: 0, venta_usd: 0, ganancia_usd: 0 };
        cur.und += v.und;
        cur.venta_usd += v.venta_usd;
        cur.ganancia_usd += v.ganancia_usd;
        rutaAgg.set(k, cur);
      }
    }
    const topRutas = Array.from(rutaAgg.values()).sort((a, b) => b.venta_usd - a.venta_usd).slice(0, 5);

    const rangoTexto = (f.fechaDesde || f.fechaHasta)
      ? `Rango: <strong>${escapeHtml(f.fechaDesde || "Inicio")}</strong> → <strong>${escapeHtml(f.fechaHasta || "Hoy")}</strong>`
      : "Todas las fechas (facturas vigentes)";

    return `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div class="kpi-label">Unidades Vendidas</div>
          <div class="kpi-value" style="color:var(--primary);">${totalUnd} und</div>
          <div class="kpi-sub">${rows.length} producto(s) facturado(s)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Facturación Neta ($)</div>
          <div class="kpi-value">${fmtUSD(totalVenta)}</div>
          <div class="kpi-sub">Contado: ${fmtUSD(totalContadoVenta)} • Crédito: ${fmtUSD(totalCreditoVenta)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Ganancia / Pérdida ($)</div>
          <div class="kpi-value" style="color:${totalGanancia >= 0 ? "var(--primary)" : "var(--danger)"};">${fmtUSD(totalGanancia)}</div>
          <div class="kpi-sub">${fmtBs(totalGanancia * tasa)} • Margen: ${margenGlobal.toFixed(1)}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Alertas y Líderes</div>
          <div class="kpi-value" style="font-size:1.02rem;">${topMasVendido ? escapeHtml(topMasVendido.nombre) : "—"}</div>
          <div class="kpi-sub">
            ${topMasRentable ? `Mayor ganancia: ${escapeHtml(topMasRentable.nombre)} (${fmtUSD(topMasRentable.ganancia_usd)})` : "Sin datos"}<br>
            <span style="color:${conPerdida.length ? "var(--danger)" : "inherit"};">${conPerdida.length} en pérdida</span> •
            <span style="color:${sinCosto.length ? "var(--warning)" : "inherit"};">${sinCosto.length} sin costo ref.</span>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-header">
          <div>
            <h3>Resumen por Condición de Pago y Top Rutas</h3>
            <p class="muted">Ganancia Contado: <strong>${fmtUSD(totalContadoGan)}</strong> • Ganancia Crédito: <strong>${fmtUSD(totalCreditoGan)}</strong></p>
          </div>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Ruta / Zona</th>
                <th>Und. Vendidas</th>
                <th>Facturación ($)</th>
                <th>Ganancia / Pérdida ($)</th>
                <th>Margen %</th>
              </tr>
            </thead>
            <tbody>
              ${topRutas.length ? topRutas.map(rt => {
                const m = rt.venta_usd > 0 ? (rt.ganancia_usd / rt.venta_usd) * 100 : 0;
                return `
                  <tr>
                    <td><strong>${escapeHtml(rt.ruta)}</strong></td>
                    <td>${rt.und}</td>
                    <td>${fmtUSD(rt.venta_usd)}</td>
                    <td style="color:${rt.ganancia_usd < 0 ? "var(--danger)" : "var(--primary)"};"><strong>${fmtUSD(rt.ganancia_usd)}</strong></td>
                    <td>${m.toFixed(1)}%</td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="5" class="text-center muted">Sin datos por ruta en el período.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>Ganancia o Pérdida — Productos Más Vendidos y Rentabilidad</h3>
            <p class="muted">${rangoTexto} • Incluye ganancia por unidad/empaque, % aporte a ganancia, cobertura vs. stock y alertas de costo/pérdida.</p>
          </div>
          <span class="muted">
            Venta: <strong>${fmtUSD(totalVenta)}</strong> •
            Costo: <strong>${fmtUSD(totalCosto)}</strong> •
            Resultado: <strong style="color:${totalGanancia >= 0 ? "var(--primary)" : "var(--danger)"};">${fmtUSD(totalGanancia)}</strong> (${margenGlobal.toFixed(1)}%)
          </span>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>SKU</th>
                <th>Producto</th>
                <th>Und. Vendidas</th>
                <th>Facturación ($)</th>
                <th>Costo Est. ($)</th>
                <th>Ganancia / Pérdida ($)</th>
                <th>Margen %</th>
                <th>% Aporte Gan.</th>
                <th>Gan. / Emp.</th>
                <th>Stock / Cob.</th>
                <th>Top Ruta / Cliente</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map((r, idx) => {
                const esPerdida = r.ganancia_usd < -0.009;
                const badgeCls = esPerdida ? "badge-danger" : (r.margen_pct >= 20 ? "badge-success" : "badge-warning");
                const cobText = r.unidades_vendidas > 0 ? `${r.stock_actual_und} und (${r.cobertura_ratio.toFixed(1)}x)` : `${r.stock_actual_und} und`;
                return `
                  <tr>
                    <td><strong>${idx + 1}</strong></td>
                    <td><strong>${escapeHtml(String(r.sku))}</strong></td>
                    <td>
                      <strong>${escapeHtml(r.nombre)}</strong>
                      ${r.costo_faltante ? `<br><span class="badge badge-warning">Sin costo ref.</span>` : ""}
                      ${r.upe > 1 ? `<br><span class="muted">${escapeHtml(r.desglose_vendido)} • ${r.facturas_count} fact.</span>` : `<br><span class="muted">${r.facturas_count} fact.</span>`}
                    </td>
                    <td><strong>${r.unidades_vendidas}</strong></td>
                    <td>${fmtUSD(r.venta_usd)}</td>
                    <td>${fmtUSD(r.costo_usd)}</td>
                    <td style="color:${esPerdida ? "var(--danger)" : "var(--primary)"};">
                      <strong>${esPerdida ? "PÉRDIDA " : "GANANCIA "}${fmtUSD(r.ganancia_usd)}</strong>
                      <br><span class="muted">${fmtBs(r.ganancia_bs)}</span>
                    </td>
                    <td><span class="badge ${badgeCls}">${r.margen_pct.toFixed(1)}%</span></td>
                    <td>${r.participacion_ganancia_pct.toFixed(1)}%</td>
                    <td>${fmtUSD(r.ganancia_por_emp_usd)}<br><span class="muted">${fmtUSD(r.ganancia_por_und_usd)}/und</span></td>
                    <td>${escapeHtml(cobText)}</td>
                    <td><strong>${escapeHtml(r.top_ruta)}</strong><br><span class="muted">${escapeHtml(r.top_cliente)}</span></td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="12" class="text-center muted">No hay facturas ni ventas en el rango o filtros seleccionados.</td></tr>`}
            </tbody>
            ${rows.length ? `
              <tfoot>
                <tr>
                  <td colspan="3"><strong>TOTAL GENERAL</strong></td>
                  <td><strong>${totalUnd}</strong></td>
                  <td><strong>${fmtUSD(totalVenta)}</strong></td>
                  <td><strong>${fmtUSD(totalCosto)}</strong></td>
                  <td><strong>${fmtUSD(totalGanancia)}</strong></td>
                  <td><strong>${margenGlobal.toFixed(1)}%</strong></td>
                  <td><strong>100.0%</strong></td>
                  <td>—</td>
                  <td>—</td>
                  <td><strong>${fmtBs(totalGanancia * tasa)}</strong></td>
                </tr>
              </tfoot>
            ` : ""}
          </table>
        </div>
      </div>
    `;
  }
};
