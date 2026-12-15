const PedidosModule = {
  itemsDraft: [],
  editingPedidoId: null,
  selectedProdId: null,
  showPhotos: false,
  displayCurrency: "AMBAS",
  selectedCategoryId: "",
  recentProdIds: [],
  clienteDropdownOpen: false,
  _casilleroNombreCache: {},
  _casilleroFetchPromise: null,

  getLocalDateISO(input = new Date()) {
    if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
      return input.trim();
    }
    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  },

  formatPedidoHora(p) {
    if (!p) return "";
    const candidates = [p.creado_en, p.created_at, p.fecha_creacion, p.hora_pedido, p.fecha_pedido];
    for (const raw of candidates) {
      if (!raw) continue;
      if (typeof raw === "string") {
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) continue;
        const timeMatch = raw.match(/T(\d{2}:\d{2})|\s(\d{2}:\d{2})/);
        if (timeMatch) {
          const d = new Date(raw);
          if (!Number.isNaN(d.getTime())) {
            return d.toLocaleTimeString("es-VE", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true
            });
          }
          return timeMatch[1] || timeMatch[2];
        }
      }
      if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return raw.toLocaleTimeString("es-VE", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      }
    }
    return "";
  },

  parseISODateToUtcDayIndex(isoStr = "") {
    if (typeof isoStr !== "string") return null;
    const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10) - 1;
    const d = parseInt(match[3], 10);
    const utcMs = Date.UTC(y, m, d);
    if (Number.isNaN(utcMs)) return null;
    return Math.floor(utcMs / 86400000);
  },

  addDaysToISO(isoStr, daysToAdd = 0) {
    const baseIdx = this.parseISODateToUtcDayIndex(isoStr);
    if (baseIdx === null) return "";
    const d = new Date((baseIdx + Number(daysToAdd || 0)) * 86400000);
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  },

  getPedidoFechaISO(p) {
    const rawDate = p && (p.fecha_pedido || p.fecha_emision);
    if (typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(rawDate.trim())) {
      return rawDate.trim().slice(0, 10);
    }
    const rawTs = rawDate || (p && (p.creado_en || p.created_at));
    if (!rawTs) return "";
    return this.getLocalDateISO(rawTs);
  },

  getFacturaFechaISO(f, fieldNames = ["fecha_emision", "fecha_factura", "fecha", "creado_en"]) {
    for (const key of fieldNames) {
      const val = f && f[key];
      if (!val) continue;
      if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
        return val.trim().slice(0, 10);
      }
      const iso = this.getLocalDateISO(val);
      if (iso) return iso;
    }
    return "";
  },

  getClienteDiasCredito(cli) {
    if (!cli) return 0;
    const raw =
      cli.dias_credito ??
      cli.diasCredito ??
      cli.credit_days ??
      cli.plazo_credito ??
      0;
    const num = parseInt(raw, 10);
    return Number.isFinite(num) && num > 0 ? num : 0;
  },

  getClienteNivelPrecio(cli) {
    if (!cli) return "normal";
    const raw = String(
      cli.tipo_precio ||
      cli.nivel_precio ||
      cli.lista_precio ||
      cli.categoria_precio ||
      cli.tipo_cliente ||
      "normal"
    ).toLowerCase();

    if (raw.includes("dist")) return "distribuidor";
    if (raw.includes("may")) return "mayorista";
    return "normal";
  },

  getPrecioEmpaquePorCliente(prod, cli) {
    if (!prod) return 0;
    const nivel = this.getClienteNivelPrecio(cli);
    if (nivel === "distribuidor") {
      return Number(prod.precio_distribuidor_usd ?? prod.precio_mayorista_usd ?? prod.precio_normal_usd ?? 0);
    }
    if (nivel === "mayorista") {
      return Number(prod.precio_mayorista_usd ?? prod.precio_normal_usd ?? 0);
    }
    return Number(prod.precio_normal_usd ?? prod.precio_mayorista_usd ?? prod.precio_distribuidor_usd ?? 0);
  },

  getPrecioPorCliente(prod, cli, modoVenta = "EMPAQUE") {
    if (!prod) return 0;
    const precioEmp = this.getPrecioEmpaquePorCliente(prod, cli);
    const upe = Math.max(1, Number(prod.unidades_por_empaque || 1));
    if (String(modoVenta).toUpperCase() === "UNIDAD" && upe > 1) {
      return precioEmp / upe;
    }
    return precioEmp;
  },

  // =========================================================================
  // CONTROL DE EXISTENCIAS FÍSICAS VS COMPROMETIDAS EN PREVENTAS PENDIENTES
  // =========================================================================
  getProductPhysicalStockUnits(prod) {
    if (!prod) return 0;
    return Math.max(0, Number(prod.stock_unidades || 0));
  },

  getReservedUnitsInPendingOrders(prodId) {
    if (!prodId) return 0;

    const pedidosPendientesIds = new Set(
      (AppState.pedidos || [])
        .filter(p => {
          const est = String(p.estado || "PENDIENTE").toUpperCase();
          if (est !== "PENDIENTE") return false;
          if (this.editingPedidoId && Number(p.id) === Number(this.editingPedidoId)) return false;
          return true;
        })
        .map(p => Number(p.id))
    );

    if (!pedidosPendientesIds.size) return 0;

    const prod = (AppState.productos || []).find(x => Number(x.id) === Number(prodId)) || null;
    const detalles = AppState.pedidosDetalle || AppState.pedidoDetalle || [];

    return detalles.reduce((acc, d) => {
      if (Number(d.producto_id) !== Number(prodId)) return acc;
      if (!pedidosPendientesIds.has(Number(d.pedido_id))) return acc;

      if (d.unidades_totales !== undefined && d.unidades_totales !== null) {
        return acc + Math.max(0, Number(d.unidades_totales || 0));
      }

      const cant = Math.max(0, Number(d.cantidad || 0));
      const modo = String(d.modo_venta || "EMPAQUE").toUpperCase();
      const upe = Math.max(1, Number(d.unidades_por_empaque || prod?.unidades_por_empaque || 1));
      const und = modo === "UNIDAD" ? cant : (cant * upe);
      return acc + und;
    }, 0);
  },

  getProductStockUnits(prod) {
    if (!prod) return 0;
    const fisico = this.getProductPhysicalStockUnits(prod);
    const comprometido = this.getReservedUnitsInPendingOrders(prod.id);
    return Math.max(0, Number((fisico - comprometido).toFixed(4)));
  },

  formatPresentacionPlural(presRaw = "bto", cantidad = 1) {
    const base = String(presRaw || "bto").trim() || "bto";
    const lower = base.toLowerCase();
    const esPlural = Math.abs(Number(cantidad || 0)) !== 1;
    if (!esPlural) return base;

    if (lower.endsWith("s")) return base;
    if (lower === "unidad" || lower === "und") return `${base}es`;
    if (/(a|e|i|o|u)$/i.test(lower)) return `${base}s`;
    return `${base}es`;
  },

  formatStockByPresentation(prod, stockUnd) {
    const und = Math.max(0, Number(stockUnd || 0));
    const upe = Math.max(1, Number(prod?.unidades_por_empaque || 1));
    const presRaw = prod?.presentacion || "bto";

    if (upe <= 1) {
      const label = this.formatPresentacionPlural(presRaw, und);
      return `${und} ${label}`;
    }

    const empCompletos = Math.floor(und / upe);
    const sueltas = Number((und - (empCompletos * upe)).toFixed(4));
    const presLabel = this.formatPresentacionPlural(presRaw, empCompletos);

    if (sueltas > 0) {
      return `${empCompletos} ${presLabel} + ${sueltas} und`;
    }
    return `${empCompletos} ${presLabel}`;
  },

  getItemRequiredUnits(item, prod = null) {
    if (!item) return 0;
    const cant = Math.max(0, Number(item.cantidad || 0));
    const modo = String(item.modo_venta || "EMPAQUE").toUpperCase();
    const upe = Math.max(1, Number(item.unidades_por_empaque || prod?.unidades_por_empaque || 1));
    return modo === "UNIDAD" ? cant : (cant * upe);
  },

  getDraftTotalUnitsForProd(prodId, excludeIndex = -1) {
    const prod = (AppState.productos || []).find(x => Number(x.id) === Number(prodId)) || null;
    return this.itemsDraft.reduce((acc, item, idx) => {
      if (idx === excludeIndex) return acc;
      if (Number(item.producto_id) !== Number(prodId)) return acc;
      return acc + this.getItemRequiredUnits(item, prod);
    }, 0);
  },

  formatStockLimitMessage(prod, stockDispUnd) {
    const sku = prod?.sku || "SKU";
    const nombre = prod?.nombre || "Producto";
    const comprometido = this.getReservedUnitsInPendingOrders(prod?.id);
    const compFormatted = comprometido > 0
      ? ` (${this.formatStockByPresentation(prod, comprometido)} comprometidos en preventas pendientes)`
      : "";

    if (stockDispUnd <= 0) {
      return `No se puede tomar preventa de ${sku} (${nombre}): sin stock disponible${compFormatted}.`;
    }
    return `Stock insuficiente para ${sku}: disponible ${this.formatStockByPresentation(prod, stockDispUnd)}${compFormatted}.`;
  },

  getFacturaSaldoPendienteUsd(f) {
    if (!f) return 0;
    const raw = f.saldo_cxc_usd ?? f.saldo_pendiente_usd ?? f.saldo_usd ?? f.total_usd ?? 0;
    return Math.max(0, Number(raw || 0));
  },

  getClienteDeudaUsd(cliId) {
    if (!cliId) return 0;
    const facturas = (AppState.facturas || []).filter(
      f => Number(f.cliente_id) === Number(cliId) && String(f.estado || "").toUpperCase() !== "ANULADA"
    );
    if (facturas.length) {
      return facturas.reduce((acc, f) => acc + this.getFacturaSaldoPendienteUsd(f), 0);
    }
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    if (cli && (cli.saldo_cxc_usd !== undefined || cli.deuda_usd !== undefined || cli.saldo_pendiente_usd !== undefined)) {
      return Math.max(0, Number(cli.saldo_cxc_usd ?? cli.deuda_usd ?? cli.saldo_pendiente_usd ?? 0));
    }
    return 0;
  },

  getClienteEstadoFacturas(cliId, cli = null) {
    if (!cliId) {
      return {
        tieneDeuda: false,
        texto: "",
        tipo: "none"
      };
    }

    const clienteObj = cli || (AppState.clientes || []).find(c => Number(c.id) === Number(cliId)) || {};
    const diasCreditoCliente = this.getClienteDiasCredito(clienteObj);
    const hoyISO = this.getLocalDateISO();
    const hoyIdx = this.parseISODateToUtcDayIndex(hoyISO);

    const facturasAbiertas = (AppState.facturas || []).filter(f => {
      if (Number(f.cliente_id) !== Number(cliId)) return false;
      const estado = String(f.estado || "").toUpperCase();
      if (estado === "ANULADA" || estado === "PAGADA" || estado === "COBRADA") return false;
      return this.getFacturaSaldoPendienteUsd(f) > 0.009;
    });

    const deudaTotal = this.getClienteDeudaUsd(cliId);

    if (!facturasAbiertas.length) {
      if (deudaTotal > 0.009) {
        return {
          tieneDeuda: true,
          texto: `Saldo pendiente sin detalle de factura · Plazo: ${diasCreditoCliente} días`,
          tipo: "pending"
        };
      }
      return {
        tieneDeuda: false,
        texto: "Sin facturas pendientes",
        tipo: "ok"
      };
    }

    const evaluadas = facturasAbiertas.map(f => {
      const emisionISO = this.getFacturaFechaISO(f, ["fecha_emision", "fecha_factura", "fecha", "creado_en"]) || hoyISO;
      const plazoFactura = parseInt(f.dias_credito ?? f.plazo_credito ?? diasCreditoCliente ?? 0, 10);
      const diasPlazo = Number.isFinite(plazoFactura) && plazoFactura >= 0 ? plazoFactura : diasCreditoCliente;

      let vencISO = this.getFacturaFechaISO(f, ["fecha_vencimiento", "vencimiento"]);
      if (!vencISO) {
        vencISO = this.addDaysToISO(emisionISO, diasPlazo) || emisionISO;
      }

      const vencIdx = this.parseISODateToUtcDayIndex(vencISO);
      const diffDias = (hoyIdx !== null && vencIdx !== null) ? (hoyIdx - vencIdx) : 0;
      const docRef = f.numero_factura || f.numero_documento || f.numero || f.id || "";

      return {
        factura: f,
        docRef,
        vencISO,
        diffDias
      };
    });

    const vencidas = evaluadas
      .filter(x => x.diffDias > 0)
      .sort((a, b) => b.diffDias - a.diffDias);

    const cantAbiertas = evaluadas.length;
    const sufijoMulti = cantAbiertas > 1 ? ` (${cantAbiertas} facturas abiertas)` : "";

    if (vencidas.length) {
      const top = vencidas[0];
      const diasVenc = top.diffDias;
      const unidad = diasVenc === 1 ? "día" : "días";
      const refTxt = top.docRef ? `Fact. #${top.docRef}: ` : "";
      return {
        tieneDeuda: true,
        texto: `${refTxt}Vencida hace ${diasVenc} ${unidad}${sufijoMulti}`,
        tipo: "overdue"
      };
    }

    const porVencer = evaluadas
      .filter(x => x.diffDias < 0)
      .sort((a, b) => Math.abs(a.diffDias) - Math.abs(b.diffDias));

    if (porVencer.length) {
      const top = porVencer[0];
      const diasRest = Math.abs(top.diffDias);
      const unidad = diasRest === 1 ? "día" : "días";
      const refTxt = top.docRef ? `Fact. #${top.docRef}: ` : "";
      return {
        tieneDeuda: true,
        texto: `${refTxt}Le quedan ${diasRest} ${unidad} de crédito${sufijoMulti}`,
        tipo: "ok"
      };
    }

    const hoyFact = evaluadas.find(x => x.diffDias === 0) || evaluadas[0];
    const refTxt = hoyFact && hoyFact.docRef ? `Fact. #${hoyFact.docRef}: ` : "";
    return {
      tieneDeuda: true,
      texto: `${refTxt}Vence hoy${sufijoMulti}`,
      tipo: "due_today"
    };
  },

  buildTipoCasilleroMap() {
    const tipoMap = { ...this._casilleroNombreCache };
    const candidateSources = [
      AppState.tiposCasillero,
      AppState.tipos_casillero,
      AppState.existenciaPorTipoCasillero,
      AppState.existenciaTipoCasillero,
      AppState.existenciasTipoCasillero,
      AppState.tiposCasilleros,
      AppState.casillerosTipos,
      AppState.tipoCasillero,
      AppState.tiposEnvases,
      AppState.casilleros,
      AppState.catalogos?.tiposCasillero,
      AppState.catalogos?.tiposCasilleros,
      AppState.catalogos?.existenciaPorTipoCasillero
    ];

    for (const src of candidateSources) {
      if (!src) continue;
      if (Array.isArray(src)) {
        src.forEach(item => {
          if (!item) return;
          const idKey =
            item.tipo_casillero_id ??
            item.casillero_tipo_id ??
            item.id;
          const label =
            item.nombre ||
            item.tipo_de_casillero ||
            item.tipo_casillero ||
            item.tipo_casillero_nombre ||
            item.descripcion ||
            item.tipo ||
            "";
          if (idKey !== undefined && idKey !== null && label) {
            tipoMap[String(idKey)] = String(label).trim();
          }
        });
      } else if (typeof src === "object") {
        Object.entries(src).forEach(([k, v]) => {
          if (typeof v === "string" && v.trim()) {
            tipoMap[String(k)] = v.trim();
          } else if (v && typeof v === "object") {
            const label =
              v.nombre ||
              v.tipo_de_casillero ||
              v.tipo_casillero ||
              v.descripcion ||
              v.tipo ||
              "";
            if (label) tipoMap[String(k)] = String(label).trim();
          }
        });
      }
    }

    (AppState.productos || []).forEach(p => {
      const tid = p.tipo_casillero_id ?? p.casillero_tipo_id ?? p.tipo_envase_id;
      const tname =
        p.tipo_de_casillero ||
        p.tipo_casillero ||
        p.tipo_casillero_nombre ||
        p.nombre_tipo_casillero ||
        p.casillero_nombre;
      if (tid !== undefined && tid !== null && tname && !tipoMap[String(tid)]) {
        tipoMap[String(tid)] = String(tname).trim();
      }
    });

    return tipoMap;
  },

  async asegurarNombresCasillerosDesdeDB(cliId) {
    if (typeof supabaseClient === "undefined" || !supabaseClient) return;
    const desglose = this.getClienteCasillerosDesglose(cliId);
    const tieneFaltantes = desglose.some(d => /^Tipo\s+\d+$/i.test(d.tipo));
    if (!tieneFaltantes) return;

    if (!this._casilleroFetchPromise) {
      this._casilleroFetchPromise = (async () => {
        try {
          const { data, error } = await supabaseClient
            .from("tipos_casillero")
            .select("id, nombre");

          if (error) {
            console.warn("No se pudo leer tipos_casillero (revisa políticas RLS):", error.message);
          } else if (Array.isArray(data) && data.length) {
            data.forEach(row => {
              if (row && row.id !== undefined && row.id !== null && row.nombre) {
                this._casilleroNombreCache[String(row.id)] = String(row.nombre).trim();
              }
            });
          }
        } catch (err) {
          console.warn("Error consultando tipos_casillero:", err);
        }
      })().finally(() => {
        this._casilleroFetchPromise = null;
      });
    }

    await this._casilleroFetchPromise;
    const currentCliId = document.getElementById("ped-cli")?.value || "";
    if (String(currentCliId) === String(cliId)) {
      this.refreshOrderPanelUI();
    }
  },

  resolveTipoCasilleroNombre(mov, prodMap, tipoMap) {
    const directName =
      mov.tipo_casillero_nombre ||
      mov.nombre_tipo_casillero ||
      mov.casillero_tipo_nombre ||
      mov.casillero_nombre ||
      mov.casillero_tipo ||
      mov.tipo_casillero ||
      mov.tipo_envase ||
      mov.envase_nombre ||
      mov.nombre_casillero ||
      "";

    if (directName && typeof directName === "string" && directName.trim()) {
      return directName.trim();
    }

    const tipoId =
      mov.tipo_casillero_id ??
      mov.casillero_tipo_id ??
      mov.tipo_envase_id ??
      mov.casillero_id ??
      (mov.producto_id && prodMap[Number(mov.producto_id)]
        ? (
            prodMap[Number(mov.producto_id)].tipo_casillero_id ??
            prodMap[Number(mov.producto_id)].casillero_tipo_id ??
            prodMap[Number(mov.producto_id)].casillero_id
          )
        : null);

    if (tipoId !== null && tipoId !== undefined && tipoId !== "") {
      const mapped = tipoMap[String(tipoId)];
      if (mapped) {
        return mapped;
      }
      return `Tipo ${tipoId}`;
    }

    if (mov.producto_id && prodMap[Number(mov.producto_id)]) {
      const p = prodMap[Number(mov.producto_id)];
      if (p.tipo_casillero_nombre) return String(p.tipo_casillero_nombre).trim();
      if (p.tipo_casillero) return String(p.tipo_casillero).trim();
      if (p.presentacion) return String(p.presentacion).trim();
    }

    return "General";
  },

  getClienteCasillerosDesglose(cliId) {
    if (!cliId) return [];

    const tipoMap = this.buildTipoCasilleroMap();
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    const movs = (AppState.movimientosCasilleros || []).filter(
      m => String(m.entidad || "").toUpperCase() === "CLIENTE" && Number(m.cliente_id) === Number(cliId)
    );

    const porTipo = new Map();

    movs.forEach(m => {
      const op = String(m.tipo_movimiento || "").toUpperCase();
      const cant = Number(m.cantidad || 0);
      if (!Number.isFinite(cant) || cant === 0) return;

      let delta = 0;
      if (op.includes("PRESTAMO") || op.includes("CARGO") || op.includes("ENTREGA")) {
        delta = cant;
      } else if (op.includes("DEVOLUCION") || op.includes("PAGO") || op.includes("RETORNO")) {
        delta = -cant;
      } else {
        return;
      }

      const nombreTipo = this.resolveTipoCasilleroNombre(m, prodMap, tipoMap);
      const key = nombreTipo.toLowerCase();
      const actual = porTipo.get(key) || { tipo: nombreTipo, cantidad: 0 };
      actual.cantidad = Number((actual.cantidad + delta).toFixed(4));
      porTipo.set(key, actual);
    });

    return Array.from(porTipo.values())
      .filter(item => item.cantidad > 0)
      .sort((a, b) => b.cantidad - a.cantidad || a.tipo.localeCompare(b.tipo));
  },

  getClienteCasillerosPendientes(cliId) {
    const desglose = this.getClienteCasillerosDesglose(cliId);
    return desglose.reduce((acc, item) => acc + Number(item.cantidad || 0), 0);
  },

  renderCasillerosEnCalleHtml(cliId) {
    const desglose = this.getClienteCasillerosDesglose(cliId);
    if (!desglose.length) {
      return `<div style="font-size:0.76rem; color:#475569; margin-top:2px;">Casilleros en calle: <strong>0</strong></div>`;
    }

    const itemsHtml = desglose
      .map(d => `<div style="font-size:0.72rem; line-height:1.25; color:#475569; max-width:210px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(d.tipo)}">${escapeHtml(d.tipo)}: <strong>${d.cantidad}</strong></div>`)
      .join("");

    return `
      <div style="margin-top:2px;">
        <div style="font-size:0.76rem; color:#475569;">Casilleros en calle:</div>
        ${itemsHtml}
      </div>
    `;
  },

  formatPriceBadge(usdVal) {
    const tasa = Number(AppState.tasaActual || 1);
    const usd = Number(usdVal || 0);
    if (this.displayCurrency === "BS") return fmtBs(usd * tasa);
    if (this.displayCurrency === "AMBAS") return `${fmtUSD(usd)} · ${fmtBs(usd * tasa)}`;
    return fmtUSD(usd);
  },

  formatClienteDisplayName(c) {
    return c.razon_social || c.nombre || "Cliente";
  },

  getFilteredClientes(rawQuery = "") {
    const q = String(rawQuery || "").trim().toLowerCase();
    const qDigits = q.replace(/[^a-z0-9]/g, "");
    const clientes = AppState.clientes || [];

    if (!q) return clientes;

    return clientes.filter(c => {
      const nombre = String(c.razon_social || c.nombre || "").toLowerCase();
      const rif = String(c.rif || "").toLowerCase();
      const rifDigits = rif.replace(/[^a-z0-9]/g, "");
      return (
        nombre.includes(q) ||
        rif.includes(q) ||
        (qDigits && rifDigits.includes(qDigits))
      );
    });
  },

  renderClienteDropdownListHtml(rawQuery = "") {
    const matches = this.getFilteredClientes(rawQuery);
    const selectedId = document.getElementById("ped-cli")?.value || "";

    if (!matches.length) {
      return `
        <div style="padding:10px 12px; font-size:0.8rem; color:#64748b;">
          No se encontraron clientes con ese nombre o RIF.
        </div>
      `;
    }

    return matches.slice(0, 40).map(c => {
      const nombre = this.formatClienteDisplayName(c);
      const rif = String(c.rif || "").trim();
      const isSelected = selectedId && String(c.id) === String(selectedId);
      return `
        <button
          type="button"
          onmousedown="event.preventDefault(); PedidosModule.seleccionarClienteDesdeCombo(${c.id});"
          style="
            width:100%;
            text-align:left;
            border:none;
            border-bottom:1px solid #f1f5f9;
            background:${isSelected ? "#eff6ff" : "#ffffff"};
            padding:8px 12px;
            cursor:pointer;
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:8px;
          "
        >
          <span style="font-size:0.82rem; font-weight:${isSelected ? "700" : "600"}; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escapeHtml(nombre)}
          </span>
          <span style="font-size:0.74rem; font-weight:600; color:#475569; white-space:nowrap;">
            ${rif ? `RIF: ${escapeHtml(rif)}` : "Sin RIF"}
          </span>
        </button>
      `;
    }).join("");
  },

  toggleClienteDropdown(forceOpen = null) {
    const listEl = document.getElementById("ped-cli-dropdown");
    const inpEl = document.getElementById("ped-cli-input");
    if (!listEl) return;

    this.clienteDropdownOpen = forceOpen !== null ? Boolean(forceOpen) : !this.clienteDropdownOpen;
    if (this.clienteDropdownOpen) {
      listEl.innerHTML = this.renderClienteDropdownListHtml(inpEl ? inpEl.value : "");
      listEl.style.display = "block";
    } else {
      listEl.style.display = "none";
    }
  },

  onClienteInputTyping(rawQuery = "") {
    const hiddenSel = document.getElementById("ped-cli");
    const listEl = document.getElementById("ped-cli-dropdown");
    const q = String(rawQuery || "").trim();

    if (!q && hiddenSel) {
      hiddenSel.value = "";
      this.recalculateDraftPricesForCliente();
      this.refreshCatalogUI();
      this.refreshOrderPanelUI();
    } else if (hiddenSel && hiddenSel.value) {
      const actual = (AppState.clientes || []).find(c => Number(c.id) === Number(hiddenSel.value));
      const labelActual = actual ? this.formatClienteDisplayName(actual) : "";
      if (q.toLowerCase() !== labelActual.toLowerCase()) {
        hiddenSel.value = "";
        this.refreshOrderPanelUI();
      }
    }

    if (listEl) {
      listEl.innerHTML = this.renderClienteDropdownListHtml(q);
      listEl.style.display = "block";
      this.clienteDropdownOpen = true;
    }

    const qLower = q.toLowerCase();
    const qDigits = qLower.replace(/[^a-z0-9]/g, "");
    const exactRif = (AppState.clientes || []).find(c => {
      const rif = String(c.rif || "").toLowerCase();
      const rifDigits = rif.replace(/[^a-z0-9]/g, "");
      return (rif && rif === qLower) || (qDigits.length >= 6 && rifDigits === qDigits);
    });

    if (exactRif && hiddenSel && String(hiddenSel.value) !== String(exactRif.id)) {
      hiddenSel.value = String(exactRif.id);
      this.recalculateDraftPricesForCliente();
      this.refreshCatalogUI();
      this.refreshOrderPanelUI();
      this.asegurarNombresCasillerosDesdeDB(exactRif.id);
    }
  },

  seleccionarClienteDesdeCombo(cliId) {
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const hiddenSel = document.getElementById("ped-cli");
    const inpEl = document.getElementById("ped-cli-input");
    const listEl = document.getElementById("ped-cli-dropdown");

    if (!cli || !hiddenSel) return;

    hiddenSel.value = String(cli.id);
    if (inpEl) {
      const rif = String(cli.rif || "").trim();
      inpEl.value = rif ? `${this.formatClienteDisplayName(cli)} (${rif})` : this.formatClienteDisplayName(cli);
    }

    this.clienteDropdownOpen = false;
    if (listEl) listEl.style.display = "none";

    this.recalculateDraftPricesForCliente();
    this.refreshCatalogUI();
    this.refreshOrderPanelUI();
    this.asegurarNombresCasillerosDesdeDB(cli.id);
  },

  renderClienteCard(cliId) {
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const condicion = (document.getElementById("ped-condicion")?.value || "Crédito");

    if (!cli) {
      return `
        <div id="ped-cli-card" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; margin-bottom:14px; color:#64748b; font-size:0.84rem;">
          Escribe o selecciona un <strong>Cliente</strong> por nombre o RIF para consultar su lista de precios, días de crédito, deuda y casilleros en calle.
        </div>
      `;
    }

    const nivel = this.getClienteNivelPrecio(cli);
    const nivelLabel =
      nivel === "distribuidor" ? "Distribuidor" :
      nivel === "mayorista" ? "Mayorista" : "Normal";

    const diasCredito = this.getClienteDiasCredito(cli);
    const creditoTexto = diasCredito === 1 ? "1 día de crédito" : `${diasCredito} días de crédito`;
    const deudaUsd = this.getClienteDeudaUsd(cli.id);
    const casillerosHtml = this.renderCasillerosEnCalleHtml(cli.id);
    const estadoFact = this.getClienteEstadoFacturas(cli.id, cli);

    const estadoFactStyle =
      estadoFact.tipo === "overdue"
        ? "background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5;"
        : estadoFact.tipo === "due_today"
        ? "background:#fef3c7; color:#b45309; border:1px solid #fcd34d;"
        : estadoFact.tipo === "ok" && estadoFact.tieneDeuda
        ? "background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd;"
        : "";

    const estadoFactBadge = estadoFact.tieneDeuda && estadoFact.texto
      ? `<span style="display:inline-block; padding:2px 9px; border-radius:999px; font-size:0.73rem; font-weight:700; ${estadoFactStyle}">${escapeHtml(estadoFact.texto)}</span>`
      : "";

    return `
      <div id="ped-cli-card" style="background:#fff1f2; border:1px solid #fecdd3; border-radius:10px; padding:12px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-size:0.98rem; font-weight:700; color:#0f172a;">${escapeHtml(cli.razon_social || cli.nombre || "Cliente")}</div>
          <div style="font-size:0.78rem; color:#475569; margin-top:2px;">
            RIF: <strong>${escapeHtml(cli.rif || "00000")}</strong> · Lista: <strong>${nivelLabel}</strong> · Crédito: <strong>${creditoTexto}</strong>
          </div>
          <div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
            <span style="display:inline-block; background:#dcfce7; color:#15803d; border:1px solid #86efac; padding:2px 9px; border-radius:999px; font-size:0.73rem; font-weight:600;">
              Condición seleccionada: ${escapeHtml(condicion)}
            </span>
            <span style="display:inline-block; background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; padding:2px 9px; border-radius:999px; font-size:0.73rem; font-weight:600;">
              Plazo: ${creditoTexto}
            </span>
            ${estadoFactBadge}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.95rem; font-weight:700; color:#be123c;">Deuda: ${fmtUSD(deudaUsd)}</div>
          ${casillerosHtml}
        </div>
      </div>
    `;
  },

  getFilteredCatalogProducts() {
    const q = (document.getElementById("ped-search-q")?.value || "").trim().toLowerCase();
    const catFilter = this.selectedCategoryId;

    return (AppState.productos || []).filter(p => {
      if (p.activo === false) return false;
      if (catFilter === "__SIN_CAT__") {
        if (p.categoria_id) return false;
      } else if (catFilter) {
        if (String(p.categoria_id) !== String(catFilter)) return false;
      }
      if (q) {
        const sku = String(p.sku || "").toLowerCase();
        const nom = String(p.nombre || "").toLowerCase();
        if (!sku.includes(q) && !nom.includes(q)) return false;
      }
      return true;
    });
  },

  renderProductTile(p, cli) {
    const stockUnd = this.getProductStockUnits(p);
    const reservadoUnd = this.getReservedUnitsInPendingOrders(p.id);
    const agotado = stockUnd <= 0;
    const precio = this.getPrecioPorCliente(p, cli, "EMPAQUE");
    const presLabel = p.presentacion || "bto";
    const skuCode = String(p.sku || "SKU").trim();
    const initials = skuCode.slice(0, 4).toUpperCase();
    const isSelected = Number(this.selectedProdId) === Number(p.id);
    const stockTexto = this.formatStockByPresentation(p, stockUnd);
    const tooltipStock = reservadoUnd > 0
      ? `Físico: ${this.formatStockByPresentation(p, this.getProductPhysicalStockUnits(p))} · Comprometido en preventa: ${this.formatStockByPresentation(p, reservadoUnd)}`
      : `Disponible: ${stockUnd} und`;

    const visualBlock = this.showPhotos
      ? `<div style="height:54px; display:flex; align-items:center; justify-content:center; margin:6px 0; background:#f8fafc; border-radius:6px; overflow:hidden; border:1px solid #f1f5f9;">
           <img src="${escapeHtml(p.imagen_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='48'%3E%3Crect width='64' height='48' fill='%23eef2ff'/%3E%3Ctext x='50%25' y='58%25' font-size='11' font-family='sans-serif' text-anchor='middle' fill='%234f46e5'%3E" + encodeURIComponent(initials) + "%3C/text%3E%3C/svg%3E")}" alt="${escapeHtml(skuCode)}" style="max-height:100%; max-width:100%; object-fit:contain;" />
         </div>`
      : `<div style="background:${agotado ? "#f1f5f9" : "#eef2ff"}; color:${agotado ? "#94a3b8" : "#3730a3"}; font-weight:700; font-size:0.86rem; letter-spacing:0.5px; text-align:center; padding:8px 6px; border-radius:6px; margin:6px 0;">
           ${escapeHtml(initials)}
         </div>`;

    return `
      <div
        role="button"
        tabindex="${agotado ? "-1" : "0"}"
        aria-disabled="${agotado ? "true" : "false"}"
        onclick="PedidosModule.onSelectProductTile(${p.id})"
        style="
          background:${agotado ? "#f8fafc" : "#ffffff"};
          border:1.5px solid ${isSelected && !agotado ? "#0284c7" : "#e2e8f0"};
          border-radius:10px;
          padding:9px 10px;
          cursor:${agotado ? "not-allowed" : "pointer"};
          opacity:${agotado ? "0.62" : "1"};
          display:flex;
          flex-direction:column;
          justify-content:space-between;
          transition:transform 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease;
          box-shadow:${isSelected && !agotado ? "0 0 0 2px rgba(2,132,199,0.18)" : "0 1px 2px rgba(15,23,42,0.04)"};
        "
      >
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:0.68rem;">
            <span style="color:#64748b; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(skuCode)}</span>
            ${agotado
              ? `<span style="background:#fee2e2; color:#b91c1c; font-weight:700; padding:1px 6px; border-radius:999px;">Agotado</span>`
              : `<span style="color:#64748b; white-space:nowrap;" title="${escapeHtml(tooltipStock)}">Stock: ${escapeHtml(stockTexto)}</span>`}
          </div>

          ${visualBlock}

          <div style="font-size:0.8rem; font-weight:700; color:#0f172a; line-height:1.25; margin-bottom:6px; word-break:break-word;">
            ${escapeHtml(p.nombre)}
          </div>
        </div>

        <div style="background:#f8fafc; border-top:1px solid #f1f5f9; border-radius:6px; padding:5px 6px; text-align:center; font-size:0.8rem; font-weight:700; color:${agotado ? "#94a3b8" : "#0284c7"};">
          ${this.formatPriceBadge(precio)} / ${escapeHtml(presLabel)}
        </div>
      </div>
    `;
  },

  renderCatalogGridHtml() {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const filtered = this.getFilteredCatalogProducts();

    const recientesList = this.recentProdIds
      .map(id => filtered.find(p => Number(p.id) === Number(id)))
      .filter(Boolean)
      .slice(0, 4);

    const gridStyle = "display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px;";

    const recientesHtml = recientesList.length
      ? `
        <div style="margin-bottom:14px;">
          <div style="font-size:0.7rem; font-weight:700; letter-spacing:0.06em; color:#64748b; text-transform:uppercase; margin-bottom:7px;">RECIENTES</div>
          <div style="${gridStyle}">
            ${recientesList.map(p => this.renderProductTile(p, cli)).join("")}
          </div>
        </div>
      `
      : "";

    const productosHtml = filtered.length
      ? `<div style="${gridStyle}">${filtered.map(p => this.renderProductTile(p, cli)).join("")}</div>`
      : `<div style="text-align:center; padding:24px; color:#64748b; background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1;">No hay productos que coincidan con el filtro.</div>`;

    return `
      <div id="ped-catalog-container">
        ${recientesHtml}
        <div>
          <div style="font-size:0.7rem; font-weight:700; letter-spacing:0.06em; color:#64748b; text-transform:uppercase; margin-bottom:7px;">PRODUCTOS</div>
          ${productosHtml}
        </div>
      </div>
    `;
  },

  renderCategoryPillsHtml() {
    const categorias = AppState.categorias || [];
    const pillBase = "border:1px solid #e2e8f0; padding:4px 12px; border-radius:999px; font-size:0.76rem; font-weight:600; cursor:pointer; transition:all 0.12s ease;";
    const activeStyle = "background:#d946ef; color:#ffffff; border-color:#d946ef;";
    const inactiveStyle = "background:#f8fafc; color:#334155;";

    return `
      <div id="ped-cat-pills" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
        <button type="button" data-cat="" style="${pillBase} ${this.selectedCategoryId === "" ? activeStyle : inactiveStyle}">Todo</button>
        ${categorias.map(c => {
          const isAct = String(this.selectedCategoryId) === String(c.id);
          return `<button type="button" data-cat="${c.id}" style="${pillBase} ${isAct ? activeStyle : inactiveStyle}">${escapeHtml(c.nombre)}</button>`;
        }).join("")}
        <button type="button" data-cat="__SIN_CAT__" style="${pillBase} ${this.selectedCategoryId === "__SIN_CAT__" ? activeStyle : inactiveStyle}">Sin Categoría</button>
      </div>
    `;
  },

  renderSelectedProductBoxHtml() {
    const p = (AppState.productos || []).find(x => Number(x.id) === Number(this.selectedProdId));
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));

    if (!p) {
      return `
        <div id="ped-selected-box" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; margin-bottom:12px;">
          <div style="font-size:0.68rem; font-weight:700; letter-spacing:0.06em; color:#64748b; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
          <div style="font-size:0.8rem; color:#64748b; margin-top:4px;">Toca un cuadrito de producto para cargarlo aquí.</div>
        </div>
      `;
    }

    const precioEmp = this.getPrecioPorCliente(p, cli, "EMPAQUE");
    const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
    const precioUnd = precioEmp / upe;
    const stockUnd = this.getProductStockUnits(p);
    const reservadoUnd = this.getReservedUnitsInPendingOrders(p.id);
    const agotado = stockUnd <= 0;
    const dispTexto = this.formatStockByPresentation(p, stockUnd);

    return `
      <div id="ped-selected-box" style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:10px; padding:10px 12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <div>
          <div style="font-size:0.66rem; font-weight:700; letter-spacing:0.06em; color:#0369a1; text-transform:uppercase;">PRODUCTO SELECCIONADO</div>
          <div style="font-size:0.85rem; font-weight:700; color:#0f172a; margin-top:2px;">${escapeHtml(p.sku)} — ${escapeHtml(p.nombre)}</div>
          <div style="font-size:0.74rem; color:#475569;">
            Disp: <strong>${escapeHtml(dispTexto)}</strong>${reservadoUnd > 0 ? ` (${escapeHtml(this.formatStockByPresentation(p, reservadoUnd))} reserv.)` : ""} · ${escapeHtml(p.presentacion || "emp")} x${upe} · Emp: <strong>${fmtUSD(precioEmp)}</strong>${upe > 1 ? ` · Und: <strong>${fmtUSD(precioUnd)}</strong>` : ""}
          </div>
        </div>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          ${agotado ? "disabled style=\"opacity:0.45; cursor:not-allowed;\"" : ""}
          onclick="PedidosModule.addProductToDraft(${p.id}, 1)"
        >+1</button>
      </div>
    `;
  },

  renderCasilleroBannerHtml() {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const pendientePrev = cliId ? Math.max(0, this.getClienteCasillerosPendientes(cliId)) : 0;

    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const enDespacho = this.itemsDraft.reduce((acc, item) => {
      const p = prodMap[Number(item.producto_id)] || {};
      const llevaCas = Boolean(p.lleva_casillero ?? item.lleva_casillero);
      if (!llevaCas) return acc;
      const cant = Math.max(0, Number(item.cantidad || 0));
      const esUnidad = String(item.modo_venta || "EMPAQUE").toUpperCase() === "UNIDAD";
      const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
      const casEquiv = esUnidad ? (cant / upe) : cant;
      return acc + Math.ceil(casEquiv);
    }, 0);

    const totalPend = pendientePrev + enDespacho;

    return `
      <div id="ped-cas-banner" style="background:#eff6ff; border:1px solid #bfdbfe; color:#1e3a8a; border-radius:8px; padding:9px 12px; font-size:0.78rem; font-weight:600; margin-bottom:12px;">
        Casillero pendiente: ${pendientePrev} · Casillero en este despacho: ${enDespacho} = Total casillero pendiente: ${totalPend}
      </div>
    `;
  },

  renderDraftItemsTableHtml() {
    if (!this.itemsDraft.length) {
      return `
        <div id="ped-draft-table-wrap" style="border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; margin-bottom:12px; background:#ffffff;">
          <table style="margin:0; width:100%; border-collapse:collapse;">
            <thead>
              <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0;">
                <th style="padding:8px 8px; font-size:0.7rem; text-align:left; color:#64748b;">SKU</th>
                <th style="padding:8px 6px; font-size:0.7rem; text-align:left; color:#64748b;">TIPO</th>
                <th style="padding:8px 6px; font-size:0.7rem; text-align:center; color:#64748b;">CANT.</th>
                <th style="padding:8px 6px; font-size:0.7rem; text-align:right; color:#64748b;">PRECIO</th>
                <th style="padding:8px 6px; font-size:0.7rem; text-align:right; color:#64748b;">SUBTOTAL</th>
                <th style="padding:8px 4px; width:26px;"></th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colspan="6" style="text-align:center; padding:18px 10px; color:#64748b; font-size:0.8rem;">
                  Aún no hay productos añadidos al pedido.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    return `
      <div id="ped-draft-table-wrap" style="border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; margin-bottom:12px; background:#ffffff;">
        <style>
          .ped-qty-input::-webkit-outer-spin-button,
          .ped-qty-input::-webkit-inner-spin-button {
            -webkit-appearance: none;
            margin: 0;
          }
          .ped-qty-input {
            -moz-appearance: textfield;
          }
        </style>
        <table style="margin:0; width:100%; border-collapse:collapse;">
          <thead>
            <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0;">
              <th style="padding:8px 8px; font-size:0.7rem; text-align:left; color:#64748b;">SKU</th>
              <th style="padding:8px 6px; font-size:0.7rem; text-align:left; color:#64748b;">TIPO</th>
              <th style="padding:8px 6px; font-size:0.7rem; text-align:center; color:#64748b;">CANT.</th>
              <th style="padding:8px 6px; font-size:0.7rem; text-align:right; color:#64748b;">PRECIO</th>
              <th style="padding:8px 6px; font-size:0.7rem; text-align:right; color:#64748b;">SUBTOTAL</th>
              <th style="padding:8px 4px; width:26px;"></th>
            </tr>
          </thead>
          <tbody>
            ${this.itemsDraft.map((item, idx) => {
              const p = prodMap[Number(item.producto_id)] || {};
              const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
              const presLabel = p.presentacion || item.presentacion || "emp";
              const modo = String(item.modo_venta || "EMPAQUE").toUpperCase();
              const cant = Number(item.cantidad || 0);
              const precio = Number(item.precio_unitario_usd || 0);
              const sub = cant * precio;
              const stockUnd = this.getProductStockUnits(p);
              const otrasUnd = this.getDraftTotalUnitsForProd(p.id, idx);
              const dispLinea = Math.max(0, stockUnd - otrasUnd);
              const maxParaModo = modo === "UNIDAD" ? dispLinea : Math.floor(dispLinea / upe);
              const dispTexto = this.formatStockByPresentation(p, stockUnd);

              const tipoControl = upe > 1
                ? `
                  <select
                    onchange="PedidosModule.setDraftModoVenta(${idx}, this.value)"
                    style="
                      min-width:86px;
                      padding:4px 6px;
                      border-radius:6px;
                      border:1px solid #cbd5e1;
                      font-size:0.73rem;
                      font-weight:600;
                      color:#1e293b;
                      background:#f8fafc;
                      cursor:pointer;
                    "
                    title="Cambiar entre ${escapeHtml(presLabel)} (x${upe}) o Unidad individual"
                  >
                    <option value="EMPAQUE" ${modo !== "UNIDAD" ? "selected" : ""}>${escapeHtml(presLabel)} (x${upe})</option>
                    <option value="UNIDAD" ${modo === "UNIDAD" ? "selected" : ""}>Unidad</option>
                  </select>
                `
                : `<span style="display:inline-block; background:#f1f5f9; color:#475569; padding:3px 7px; border-radius:6px; font-size:0.72rem; font-weight:600;">${escapeHtml(presLabel)}</span>`;

              return `
                <tr style="border-bottom:1px solid #f1f5f9;">
                  <td style="padding:8px 8px; vertical-align:middle;">
                    <div style="font-weight:700; font-size:0.78rem; color:#0f172a; line-height:1.2;">${escapeHtml(p.sku || item.sku || "")}</div>
                    <div style="font-size:0.7rem; color:#64748b; max-width:118px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:1px;">${escapeHtml(p.nombre || item.nombre || "")}</div>
                    <div style="font-size:0.66rem; color:#0284c7; margin-top:1px;">Disp: ${escapeHtml(dispTexto)}</div>
                  </td>
                  <td style="padding:8px 6px; vertical-align:middle;">${tipoControl}</td>
                  <td style="padding:8px 6px; vertical-align:middle; text-align:center; white-space:nowrap;">
                    <div style="display:inline-flex; align-items:center; background:#f8fafc; border:1px solid #cbd5e1; border-radius:7px; padding:1px;">
                      <button
                        type="button"
                        onclick="PedidosModule.stepDraftQty(${idx}, -1)"
                        style="width:22px; height:24px; border:none; background:transparent; color:#334155; font-weight:700; font-size:0.85rem; cursor:pointer; border-radius:5px;"
                      >-</button>
                      <input
                        type="number"
                        min="0"
                        max="${Math.max(0, maxParaModo)}"
                        step="any"
                        class="ped-qty-input"
                        value="${cant}"
                        onchange="PedidosModule.setDraftQtyManual(${idx}, this.value)"
                        style="width:52px; height:24px; border:none; border-left:1px solid #e2e8f0; border-right:1px solid #e2e8f0; background:#ffffff; color:#0f172a; font-size:0.78rem; font-weight:700; text-align:center; outline:none;"
                      />
                      <button
                        type="button"
                        onclick="PedidosModule.stepDraftQty(${idx}, 1)"
                        style="width:22px; height:24px; border:none; background:transparent; color:#334155; font-weight:700; font-size:0.85rem; cursor:pointer; border-radius:5px;"
                      >+</button>
                    </div>
                  </td>
                  <td style="padding:8px 6px; vertical-align:middle; text-align:right; font-size:0.76rem; color:#334155; white-space:nowrap;">${fmtUSD(precio)}</td>
                  <td style="padding:8px 6px; vertical-align:middle; text-align:right; font-size:0.78rem; font-weight:700; color:#0f172a; white-space:nowrap;">${fmtUSD(sub)}</td>
                  <td style="padding:8px 4px; vertical-align:middle; text-align:center;">
                    <button
                      type="button"
                      onclick="PedidosModule.removeDraftItem(${idx})"
                      style="width:20px; height:20px; border:none; border-radius:999px; background:#fee2e2; color:#dc2626; font-weight:700; font-size:0.75rem; line-height:1; cursor:pointer;"
                      title="Quitar producto"
                    >×</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  },

  renderTotalBoxHtml() {
    const tasa = Number(AppState.tasaActual || 1);
    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.precio_unitario_usd || 0),
      0
    );
    const totalBs = totalUsd * tasa;

    return `
      <div id="ped-total-box" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; margin-bottom:12px;">
        <div style="font-size:0.68rem; font-weight:700; letter-spacing:0.06em; color:#64748b; text-transform:uppercase;">TOTAL PEDIDO</div>
        <div style="font-size:1.15rem; font-weight:800; color:#0f172a; margin-top:4px;">
          ${fmtUSD(totalUsd)} <span style="font-weight:600; color:#475569;">· ${fmtBs(totalBs)}</span>
        </div>
      </div>
    `;
  },

  render(container) {
    const tasa = Number(AppState.tasaActual || 1);
    const hoyISO = this.getLocalDateISO();
    this.clienteDropdownOpen = false;

    container.innerHTML = `
      <div style="display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:0.8rem;">
          <span class="muted">Tasa: <strong>${fmtTasa(tasa)}</strong></span>
          <select id="ped-currency-mode" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.78rem;">
            <option value="USD" ${this.displayCurrency === "USD" ? "selected" : ""}>$ Dólares</option>
            <option value="BS" ${this.displayCurrency === "BS" ? "selected" : ""}>Bs. Bolívares</option>
            <option value="AMBAS" ${this.displayCurrency === "AMBAS" ? "selected" : ""}>$ y Bs.</option>
          </select>
          <button
            type="button"
            id="btn-ped-toggle-fotos"
            style="background:${this.showPhotos ? "#0f172a" : "#ffffff"}; color:${this.showPhotos ? "#ffffff" : "#334155"}; border:1px solid #cbd5e1; padding:5px 10px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer;"
          >${this.showPhotos ? "Ocultar fotos" : "Mostrar fotos"}</button>
        </div>
      </div>

      <form id="form-pedido">
        <div style="display:grid; grid-template-columns:minmax(0, 1.55fr) minmax(360px, 1.05fr); gap:16px; align-items:start;" class="ped-main-grid">
          <div class="card" style="margin-bottom:0;">
            <div class="grid-2">
              <div class="form-group" style="position:relative;">
                <label>Cliente</label>
                <input type="hidden" id="ped-cli" value="" />
                <div style="position:relative; display:flex; align-items:center;">
                  <input
                    type="text"
                    id="ped-cli-input"
                    placeholder="Escribe nombre o RIF del cliente..."
                    autocomplete="off"
                    style="width:100%; padding-right:32px;"
                  />
                  <button
                    type="button"
                    id="btn-ped-cli-toggle"
                    aria-label="Desplegar clientes"
                    style="position:absolute; right:6px; border:none; background:transparent; color:#64748b; font-size:0.85rem; font-weight:700; cursor:pointer; padding:2px 6px;"
                  >▾</button>
                </div>
                <div
                  id="ped-cli-dropdown"
                  style="
                    display:none;
                    position:absolute;
                    left:0;
                    right:0;
                    top:100%;
                    margin-top:3px;
                    background:#ffffff;
                    border:1px solid #cbd5e1;
                    border-radius:8px;
                    box-shadow:0 12px 28px rgba(15,23,42,0.16);
                    max-height:230px;
                    overflow-y:auto;
                    z-index:60;
                  "
                ></div>
              </div>

              <div class="form-group">
                <label>Condición</label>
                <select id="ped-condicion">
                  <option value="Crédito">Crédito</option>
                  <option value="Contado">Contado</option>
                </select>
              </div>
            </div>

            ${this.renderClienteCard("")}

            ${this.renderCategoryPillsHtml()}

            <div style="display:flex; gap:8px; margin-bottom:14px;">
              <input
                type="text"
                id="ped-search-q"
                placeholder="Buscar productos por nombre o SKU..."
                style="flex:1;"
              />
              <button type="button" class="btn btn-dark" id="btn-ped-clear-search">Limpiar</button>
            </div>

            ${this.renderCatalogGridHtml()}
          </div>

          <div class="card" style="margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
              <h3 id="ped-form-title" style="margin:0; font-size:1rem;">Resumen de Pedido</h3>
              <button type="button" class="btn btn-outline btn-sm" id="btn-reset-pedido">Limpiar</button>
            </div>

            <div class="grid-2" style="margin-bottom:10px;">
              <div class="form-group" style="margin-bottom:0;">
                <label style="font-size:0.75rem;">N° Pedido</label>
                <input type="text" id="ped-num" maxlength="20" placeholder="Auto (PED-...)" />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label style="font-size:0.75rem;">Fecha</label>
                <input type="date" id="ped-fecha" value="${hoyISO}" required />
              </div>
            </div>

            ${this.renderSelectedProductBoxHtml()}
            ${this.renderDraftItemsTableHtml()}
            ${this.renderCasilleroBannerHtml()}

            <div class="form-group">
              <label style="font-size:0.75rem;">Observaciones del Vendedor</label>
              <input type="text" id="ped-obs" placeholder="Ej: Revisar envases en calle, entregar temprano..." />
            </div>

            ${this.renderTotalBoxHtml()}

            <button
              type="submit"
              id="btn-save-pedido"
              style="
                width:100%;
                background:#16a34a;
                color:#ffffff;
                border:none;
                padding:11px 16px;
                border-radius:8px;
                font-size:0.9rem;
                font-weight:700;
                cursor:pointer;
                box-shadow:0 2px 6px rgba(22,163,74,0.25);
              "
            >Enviar Pedido a Facturación</button>
          </div>
        </div>
      </form>

      <div style="margin-top:18px;">
        ${this.renderHistorialPedidosCard()}
      </div>

      <div id="ped-detalle-modal" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; padding:20px; overflow-y:auto; align-items:center; justify-content:center;"></div>
    `;

    this.bindFormularioEvents();
    this.bindHistorialPedidosEvents();
  },

  refreshCatalogUI() {
    const pillsEl = document.getElementById("ped-cat-pills");
    if (pillsEl) pillsEl.outerHTML = this.renderCategoryPillsHtml();

    const gridEl = document.getElementById("ped-catalog-container");
    if (gridEl) gridEl.outerHTML = this.renderCatalogGridHtml();

    this.bindCategoryPillEvents();
  },

  refreshOrderPanelUI() {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cliCardEl = document.getElementById("ped-cli-card");
    if (cliCardEl) cliCardEl.outerHTML = this.renderClienteCard(cliId);

    const selBoxEl = document.getElementById("ped-selected-box");
    if (selBoxEl) selBoxEl.outerHTML = this.renderSelectedProductBoxHtml();

    const tblWrapEl = document.getElementById("ped-draft-table-wrap");
    if (tblWrapEl) tblWrapEl.outerHTML = this.renderDraftItemsTableHtml();

    const casBannerEl = document.getElementById("ped-cas-banner");
    if (casBannerEl) casBannerEl.outerHTML = this.renderCasilleroBannerHtml();

    const totBoxEl = document.getElementById("ped-total-box");
    if (totBoxEl) totBoxEl.outerHTML = this.renderTotalBoxHtml();
  },

  onSelectProductTile(prodId) {
    const p = (AppState.productos || []).find(x => Number(x.id) === Number(prodId));
    if (!p) return;
    const stockUnd = this.getProductStockUnits(p);
    if (stockUnd <= 0) {
      if (typeof showToast === "function") {
        showToast(this.formatStockLimitMessage(p, 0), "error");
      }
      return;
    }
    this.selectedProdId = p.id;
    this.addProductToDraft(p.id, 1);
  },

  addProductToDraft(prodId, qtyToAdd = 1) {
    const p = (AppState.productos || []).find(x => Number(x.id) === Number(prodId));
    if (!p) return;

    const stockUnd = this.getProductStockUnits(p);
    if (stockUnd <= 0) {
      if (typeof showToast === "function") {
        showToast(this.formatStockLimitMessage(p, 0), "error");
      }
      return;
    }

    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
    const addQty = Math.max(0.01, Number(qtyToAdd || 1));

    const existingIdx = this.itemsDraft.findIndex(x => Number(x.producto_id) === Number(p.id));
    if (existingIdx >= 0) {
      const modo = String(this.itemsDraft[existingIdx].modo_venta || "EMPAQUE").toUpperCase();
      const factor = modo === "UNIDAD" ? 1 : upe;
      const currentQty = Number(this.itemsDraft[existingIdx].cantidad || 0);
      const nextQty = Number((currentQty + addQty).toFixed(4));
      const otrasUnidades = this.getDraftTotalUnitsForProd(p.id, existingIdx);
      const totalRequerido = otrasUnidades + (nextQty * factor);

      if (totalRequerido > stockUnd + 0.0001) {
        if (typeof showToast === "function") {
          showToast(this.formatStockLimitMessage(p, stockUnd), "error");
        }
        return;
      }

      const precio = this.getPrecioPorCliente(p, cli, modo);
      this.itemsDraft[existingIdx].cantidad = nextQty;
      this.itemsDraft[existingIdx].precio_unitario_usd = precio;
      this.itemsDraft[existingIdx].unidades_por_empaque = upe;
    } else {
      const otrasUnidades = this.getDraftTotalUnitsForProd(p.id, -1);
      const disponibleRestante = Math.max(0, stockUnd - otrasUnidades);

      let modoInicial = "EMPAQUE";
      let qtyInicial = addQty;

      if (upe > 1 && addQty * upe > disponibleRestante + 0.0001) {
        if (disponibleRestante >= 1) {
          modoInicial = "UNIDAD";
          qtyInicial = Math.min(addQty, disponibleRestante);
          if (typeof showToast === "function") {
            showToast(
              `Solo quedan ${disponibleRestante} und disponibles de ${p.sku} (menos de 1 ${p.presentacion || "emp"} x${upe}). Se agregó por Unidad.`,
              "warning"
            );
          }
        } else {
          if (typeof showToast === "function") {
            showToast(this.formatStockLimitMessage(p, stockUnd), "error");
          }
          return;
        }
      } else if (addQty > disponibleRestante + 0.0001) {
        if (typeof showToast === "function") {
          showToast(this.formatStockLimitMessage(p, stockUnd), "error");
        }
        return;
      }

      const precio = this.getPrecioPorCliente(p, cli, modoInicial);
      this.itemsDraft.push({
        producto_id: p.id,
        sku: p.sku || "",
        nombre: p.nombre || "",
        presentacion: p.presentacion || "unidad",
        unidades_por_empaque: upe,
        modo_venta: modoInicial,
        cantidad: qtyInicial,
        precio_unitario_usd: precio,
        lleva_casillero: Boolean(p.lleva_casillero),
        tipo_casillero_id: p.tipo_casillero_id || null
      });
    }

    this.recentProdIds = [p.id, ...this.recentProdIds.filter(id => Number(id) !== Number(p.id))].slice(0, 6);

    this.refreshCatalogUI();
    this.refreshOrderPanelUI();
  },

  setDraftQtyManual(index, rawValue) {
    const item = this.itemsDraft[index];
    if (!item) return;
    const val = Number(rawValue);
    if (!Number.isFinite(val) || val <= 0) {
      this.removeDraftItem(index);
      return;
    }

    const p = (AppState.productos || []).find(x => Number(x.id) === Number(item.producto_id));
    if (p) {
      const stockUnd = this.getProductStockUnits(p);
      const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
      const modo = String(item.modo_venta || "EMPAQUE").toUpperCase();
      const factor = modo === "UNIDAD" ? 1 : upe;
      const otrasUnidades = this.getDraftTotalUnitsForProd(p.id, index);
      const disponibleParaLinea = Math.max(0, stockUnd - otrasUnidades);

      if (val * factor > disponibleParaLinea + 0.0001) {
        const maxPermitido = modo === "UNIDAD"
          ? Math.floor(disponibleParaLinea)
          : Math.floor(disponibleParaLinea / upe);

        if (typeof showToast === "function") {
          showToast(this.formatStockLimitMessage(p, stockUnd), "error");
        }

        if (maxPermitido <= 0) {
          this.removeDraftItem(index);
        } else {
          item.cantidad = maxPermitido;
          this.refreshOrderPanelUI();
        }
        return;
      }
    }

    item.cantidad = val;
    this.refreshOrderPanelUI();
  },

  setDraftModoVenta(index, nuevoModo) {
    const item = this.itemsDraft[index];
    if (!item) return;
    const p = (AppState.productos || []).find(x => Number(x.id) === Number(item.producto_id));
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    const modoNorm = String(nuevoModo || "EMPAQUE").toUpperCase() === "UNIDAD" ? "UNIDAD" : "EMPAQUE";

    if (p) {
      const stockUnd = this.getProductStockUnits(p);
      const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
      const factor = modoNorm === "UNIDAD" ? 1 : upe;
      const otrasUnidades = this.getDraftTotalUnitsForProd(p.id, index);
      const disponibleParaLinea = Math.max(0, stockUnd - otrasUnidades);
      const cantActual = Number(item.cantidad || 0);

      if (cantActual * factor > disponibleParaLinea + 0.0001) {
        const maxPermitido = modoNorm === "UNIDAD"
          ? Math.floor(disponibleParaLinea)
          : Math.floor(disponibleParaLinea / upe);

        if (maxPermitido <= 0) {
          if (typeof showToast === "function") {
            showToast(this.formatStockLimitMessage(p, stockUnd), "error");
          }
          this.refreshOrderPanelUI();
          return;
        }

        item.cantidad = maxPermitido;
        if (typeof showToast === "function") {
          showToast(
            `Cantidad ajustada a ${maxPermitido} por límite de stock disponible (${this.formatStockByPresentation(p, stockUnd)}).`,
            "warning"
          );
        }
      }
    }

    item.modo_venta = modoNorm;
    if (p) {
      item.unidades_por_empaque = Math.max(1, Number(p.unidades_por_empaque || 1));
      item.precio_unitario_usd = this.getPrecioPorCliente(p, cli, modoNorm);
    } else {
      const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
      const baseEmp = Number(item.precio_unitario_usd || 0);
      item.precio_unitario_usd = modoNorm === "UNIDAD" ? (baseEmp / upe) : (baseEmp * upe);
    }

    this.refreshOrderPanelUI();
  },

  stepDraftQty(index, delta) {
    const item = this.itemsDraft[index];
    if (!item) return;
    const nextVal = Number((Number(item.cantidad || 0) + Number(delta || 0)).toFixed(4));
    if (nextVal <= 0) {
      this.removeDraftItem(index);
      return;
    }

    if (Number(delta || 0) > 0) {
      const p = (AppState.productos || []).find(x => Number(x.id) === Number(item.producto_id));
      if (p) {
        const stockUnd = this.getProductStockUnits(p);
        const upe = Math.max(1, Number(item.unidades_por_empaque || p.unidades_por_empaque || 1));
        const modo = String(item.modo_venta || "EMPAQUE").toUpperCase();
        const factor = modo === "UNIDAD" ? 1 : upe;
        const otrasUnidades = this.getDraftTotalUnitsForProd(p.id, index);
        const totalRequerido = otrasUnidades + (nextVal * factor);

        if (totalRequerido > stockUnd + 0.0001) {
          if (typeof showToast === "function") {
            showToast(this.formatStockLimitMessage(p, stockUnd), "error");
          }
          return;
        }
      }
    }

    item.cantidad = nextVal;
    this.refreshOrderPanelUI();
  },

  removeDraftItem(index) {
    this.itemsDraft.splice(index, 1);
    this.refreshOrderPanelUI();
  },

  recalculateDraftPricesForCliente() {
    const cliId = document.getElementById("ped-cli")?.value || "";
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(cliId));
    if (!cli) return;

    this.itemsDraft = this.itemsDraft.map(item => {
      const prod = (AppState.productos || []).find(p => Number(p.id) === Number(item.producto_id));
      if (!prod) return item;
      const modo = String(item.modo_venta || "EMPAQUE").toUpperCase();
      return {
        ...item,
        unidades_por_empaque: Math.max(1, Number(prod.unidades_por_empaque || 1)),
        precio_unitario_usd: this.getPrecioPorCliente(prod, cli, modo)
      };
    });
  },

  bindCategoryPillEvents() {
    document.querySelectorAll("#ped-cat-pills button[data-cat]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.selectedCategoryId = btn.dataset.cat || "";
        this.refreshCatalogUI();
      });
    });
  },

  bindFormularioEvents() {
    const cliInp = document.getElementById("ped-cli-input");
    const cliToggle = document.getElementById("btn-ped-cli-toggle");
    const cliDropdown = document.getElementById("ped-cli-dropdown");
    const condSel = document.getElementById("ped-condicion");
    const searchInp = document.getElementById("ped-search-q");
    const currSel = document.getElementById("ped-currency-mode");

    cliInp?.addEventListener("focus", () => {
      this.toggleClienteDropdown(true);
    });

    cliInp?.addEventListener("input", () => {
      this.onClienteInputTyping(cliInp.value);
    });

    cliInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const matches = this.getFilteredClientes(cliInp.value);
        if (matches.length === 1) {
          e.preventDefault();
          this.seleccionarClienteDesdeCombo(matches[0].id);
        }
      } else if (e.key === "Escape") {
        this.toggleClienteDropdown(false);
      }
    });

    cliToggle?.addEventListener("click", () => {
      this.toggleClienteDropdown();
      if (this.clienteDropdownOpen) cliInp?.focus();
    });

    document.addEventListener("click", (e) => {
      if (!cliDropdown || !cliInp) return;
      const clickedInside = cliDropdown.contains(e.target) || cliInp.contains(e.target) || (cliToggle && cliToggle.contains(e.target));
      if (!clickedInside && this.clienteDropdownOpen) {
        this.toggleClienteDropdown(false);
      }
    });

    currSel?.addEventListener("change", () => {
      this.displayCurrency = currSel.value || "AMBAS";
      this.refreshCatalogUI();
    });

    document.getElementById("btn-ped-toggle-fotos")?.addEventListener("click", () => {
      this.showPhotos = !this.showPhotos;
      const btn = document.getElementById("btn-ped-toggle-fotos");
      if (btn) {
        btn.textContent = this.showPhotos ? "Ocultar fotos" : "Mostrar fotos";
        btn.style.background = this.showPhotos ? "#0f172a" : "#ffffff";
        btn.style.color = this.showPhotos ? "#ffffff" : "#334155";
      }
      this.refreshCatalogUI();
    });

    condSel?.addEventListener("change", () => {
      this.refreshOrderPanelUI();
    });

    this.bindCategoryPillEvents();

    searchInp?.addEventListener("input", () => {
      this.refreshCatalogUI();
    });

    document.getElementById("btn-ped-clear-search")?.addEventListener("click", () => {
      if (searchInp) searchInp.value = "";
      this.selectedCategoryId = "";
      this.refreshCatalogUI();
    });

    document.getElementById("btn-reset-pedido")?.addEventListener("click", () => {
      this.resetFormulario();
    });

    document.getElementById("form-pedido")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await this.guardarPedido();
    });
  },

  resetFormulario() {
    this.editingPedidoId = null;
    this.selectedProdId = null;
    this.itemsDraft = [];
    this.selectedCategoryId = "";
    this.clienteDropdownOpen = false;

    const form = document.getElementById("form-pedido");
    if (form) form.reset();

    const hiddenSel = document.getElementById("ped-cli");
    if (hiddenSel) hiddenSel.value = "";

    const cliInp = document.getElementById("ped-cli-input");
    if (cliInp) cliInp.value = "";

    const cliDropdown = document.getElementById("ped-cli-dropdown");
    if (cliDropdown) cliDropdown.style.display = "none";

    const titleEl = document.getElementById("ped-form-title");
    if (titleEl) titleEl.textContent = "Resumen de Pedido";

    const saveBtn = document.getElementById("btn-save-pedido");
    if (saveBtn) saveBtn.textContent = "Enviar Pedido a Facturación";

    const fechaInp = document.getElementById("ped-fecha");
    if (fechaInp) fechaInp.value = this.getLocalDateISO();

    this.refreshCatalogUI();
    this.refreshOrderPanelUI();
  },

  normalizeCondicionForUI(rawVal = "") {
    const s = String(rawVal).toUpperCase();
    if (s.includes("CONT")) return "Contado";
    return "Crédito";
  },

  normalizeCondicionForDB(rawVal = "") {
    const s = String(rawVal).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (s.includes("CONT")) return "CONTADO";
    return "CREDITO";
  },

  cargarPedidoEnFormulario(pedido) {
    this.editingPedidoId = pedido.id;

    const titleEl = document.getElementById("ped-form-title");
    if (titleEl) {
      titleEl.textContent = `Editando #${pedido.numero_pedido || pedido.numero_documento || pedido.id}`;
    }

    const saveBtn = document.getElementById("btn-save-pedido");
    if (saveBtn) saveBtn.textContent = "Actualizar Pedido";

    const hiddenSel = document.getElementById("ped-cli");
    if (hiddenSel) hiddenSel.value = pedido.cliente_id || "";

    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(pedido.cliente_id));
    const cliInp = document.getElementById("ped-cli-input");
    if (cliInp) {
      if (cli) {
        const rif = String(cli.rif || "").trim();
        cliInp.value = rif ? `${this.formatClienteDisplayName(cli)} (${rif})` : this.formatClienteDisplayName(cli);
      } else {
        cliInp.value = pedido.cliente_nombre || "";
      }
    }

    const condSel = document.getElementById("ped-condicion");
    const rawCond = pedido.condicion_pago || pedido.condicion;
    if (condSel && rawCond) condSel.value = this.normalizeCondicionForUI(rawCond);

    const numInp = document.getElementById("ped-num");
    if (numInp) numInp.value = pedido.numero_pedido || pedido.numero_documento || "";

    const fechaInp = document.getElementById("ped-fecha");
    if (fechaInp) {
      fechaInp.value = this.getPedidoFechaISO(pedido) || this.getLocalDateISO();
    }

    const obsInp = document.getElementById("ped-obs");
    if (obsInp) obsInp.value = pedido.observacion || pedido.notas || "";

    const detalles = (AppState.pedidosDetalle || AppState.pedidoDetalle || []).filter(
      d => Number(d.pedido_id) === Number(pedido.id)
    );

    if (detalles.length) {
      this.itemsDraft = detalles.map(d => {
        const p = (AppState.productos || []).find(x => Number(x.id) === Number(d.producto_id));
        const upe = Math.max(1, Number(d.unidades_por_empaque || p?.unidades_por_empaque || 1));
        const undTot = Number(d.unidades_totales || 0);
        const cant = d.cantidad !== undefined && d.cantidad !== null
          ? Number(d.cantidad)
          : (undTot / upe);
        const modo = String(d.modo_venta || "EMPAQUE").toUpperCase() === "UNIDAD" ? "UNIDAD" : "EMPAQUE";
        return {
          producto_id: d.producto_id,
          sku: p?.sku || "",
          nombre: p?.nombre || "",
          presentacion: p?.presentacion || "unidad",
          unidades_por_empaque: upe,
          modo_venta: modo,
          cantidad: cant,
          precio_unitario_usd: Number(d.precio_unitario_usd || 0),
          lleva_casillero: Boolean(p?.lleva_casillero),
          tipo_casillero_id: p?.tipo_casillero_id || null
        };
      });
    } else {
      this.itemsDraft = [];
    }

    this.refreshCatalogUI();
    this.refreshOrderPanelUI();
    if (pedido.cliente_id) this.asegurarNombresCasillerosDesdeDB(pedido.cliente_id);
  },

  extractMissingColumn(errMessage = "") {
    const match = String(errMessage).match(/Could not find the '([^']+)' column/i);
    return match ? match[1] : null;
  },

  extractNotNullColumn(errMessage = "") {
    const match = String(errMessage).match(/null value in column "([^"]+)"/i);
    return match ? match[1] : null;
  },

  extractVarcharLimit(errMessage = "") {
    const match = String(errMessage).match(/value too long for type character varying\((\d+)\)/i);
    return match ? parseInt(match[1], 10) : null;
  },

  extractCheckConstraint(errMessage = "") {
    const match = String(errMessage).match(/violates check constraint "([^"]+)"/i);
    return match ? match[1] : null;
  },

  clampStringsInObject(obj, maxLen) {
    const out = { ...obj };
    for (const key of Object.keys(out)) {
      if (typeof out[key] === "string" && out[key].length > maxLen) {
        out[key] = out[key].slice(0, maxLen);
      }
    }
    return out;
  },

  async writePedidoRow(rowObj, editId = null) {
    let payload = { ...rowObj };
    let currentMaxLen = 200;
    const condCandidates = ["CREDITO", "CONTADO", "credito", "contado", "Crédito", "Contado"];
    let condIdx = 0;

    for (let attempt = 0; attempt < 20; attempt++) {
      const query = editId
        ? supabaseClient.from("pedidos").update(payload).eq("id", editId).select().single()
        : supabaseClient.from("pedidos").insert([payload]).select().single();

      const { data, error } = await query;
      if (!error) return { data, error: null };

      const missingCol = this.extractMissingColumn(error.message);
      if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
        delete payload[missingCol];
        continue;
      }

      const notNullCol = this.extractNotNullColumn(error.message);
      if (notNullCol && payload[notNullCol] == null) {
        if (notNullCol.includes("fecha")) {
          payload[notNullCol] = this.getLocalDateISO();
        } else if (notNullCol.includes("condicion")) {
          payload[notNullCol] = "CREDITO";
        } else if (notNullCol.includes("total") || notNullCol.includes("tasa") || notNullCol.includes("saldo") || notNullCol.includes("id")) {
          payload[notNullCol] = 0;
        } else {
          const fallbackVal = String(AppState.user?.nombre || AppState.user?.email || "Vendedor");
          payload[notNullCol] = fallbackVal.slice(0, Math.min(20, currentMaxLen));
        }
        continue;
      }

      const varcharLimit = this.extractVarcharLimit(error.message);
      if (varcharLimit) {
        currentMaxLen = Math.min(currentMaxLen, varcharLimit);
        payload = this.clampStringsInObject(payload, currentMaxLen);
        continue;
      }

      const checkName = this.extractCheckConstraint(error.message);
      if (checkName && checkName.includes("condicion")) {
        const currentVal = String(payload.condicion_pago ?? payload.condicion ?? "");
        const isContado = currentVal.toUpperCase().includes("CONT");
        if (condIdx < condCandidates.length) {
          const baseCand = condCandidates[condIdx++];
          const nextCond = isContado
            ? baseCand.replace(/cred/i, "CONT").replace(/CRED/i, "CONTADO")
            : baseCand;
          if (Object.prototype.hasOwnProperty.call(payload, "condicion_pago")) {
            payload.condicion_pago = nextCond;
          }
          if (Object.prototype.hasOwnProperty.call(payload, "condicion")) {
            payload.condicion = nextCond;
          }
          continue;
        }
      }

      return { data: null, error };
    }
    return { data: null, error: { message: "No se pudo guardar el pedido por incompatibilidad de esquema." } };
  },

  async insertDetalleRows(rowsList) {
    if (!rowsList.length) return;
    let payloadRows = rowsList.map(r => ({ ...r }));

    for (let attempt = 0; attempt < 14; attempt++) {
      const { error } = await supabaseClient.from("pedidos_detalle").insert(payloadRows);
      if (!error) return;

      const missingCol = this.extractMissingColumn(error.message);
      if (missingCol && Object.prototype.hasOwnProperty.call(payloadRows[0], missingCol)) {
        payloadRows = payloadRows.map(r => {
          const copy = { ...r };
          delete copy[missingCol];
          return copy;
        });
        continue;
      }

      const notNullCol = this.extractNotNullColumn(error.message);
      if (notNullCol) {
        payloadRows = payloadRows.map(r => ({
          ...r,
          [notNullCol]: r[notNullCol] ?? 0
        }));
        continue;
      }

      const varcharLimit = this.extractVarcharLimit(error.message);
      if (varcharLimit) {
        payloadRows = payloadRows.map(r => this.clampStringsInObject(r, varcharLimit));
        continue;
      }

      return;
    }
  },

  async guardarPedido() {
    const isEdit = Boolean(this.editingPedidoId);
    if (typeof hasPerm === "function") {
      if (!isEdit && !hasPerm("pedidos", "crear")) {
        return showToast("Sin permiso para crear pedidos", "error");
      }
      if (isEdit && !hasPerm("pedidos", "editar")) {
        return showToast("Sin permiso para editar pedidos", "error");
      }
    }

    const cliId = parseInt(document.getElementById("ped-cli")?.value || "0", 10);
    const condicionUI = document.getElementById("ped-condicion")?.value || "Crédito";
    const condicionDB = this.normalizeCondicionForDB(condicionUI);
    const fechaPedido = document.getElementById("ped-fecha")?.value || this.getLocalDateISO();
    const obs = (document.getElementById("ped-obs")?.value || "").trim();
    const numManual = (document.getElementById("ped-num")?.value || "").trim().slice(0, 20);
    const tasa = Number(AppState.tasaActual || 1);
    const vendedorNombre = String(AppState.user?.nombre || AppState.user?.full_name || AppState.user?.email || "Vendedor").slice(0, 20);

    if (!cliId) {
      return showToast("Selecciona un cliente para el pedido", "error");
    }
    if (!this.itemsDraft.length) {
      return showToast("Agrega al menos un producto al pedido", "error");
    }

    const unidadesPorProducto = new Map();
    for (const item of this.itemsDraft) {
      const prodId = Number(item.producto_id);
      const prod = (AppState.productos || []).find(p => Number(p.id) === prodId);
      const reqUnd = this.getItemRequiredUnits(item, prod);
      if (reqUnd <= 0) {
        return showToast(`Cantidad inválida en ${item.sku || "un producto"}`, "error");
      }
      unidadesPorProducto.set(prodId, (unidadesPorProducto.get(prodId) || 0) + reqUnd);
    }

    for (const [prodId, reqUnd] of unidadesPorProducto.entries()) {
      const prod = (AppState.productos || []).find(p => Number(p.id) === prodId);
      if (!prod) continue;
      const stockDispUnd = this.getProductStockUnits(prod);
      if (reqUnd > stockDispUnd + 0.0001) {
        return showToast(this.formatStockLimitMessage(prod, stockDispUnd), "error");
      }
    }

    const totalUsd = this.itemsDraft.reduce(
      (acc, item) => acc + Number(item.cantidad || 0) * Number(item.precio_unitario_usd || 0),
      0
    );

    const autoNum = `PED-${Date.now().toString().slice(-8)}`;
    const numeroPedido = (numManual || autoNum).slice(0, 20);

    const baseRow = {
      cliente_id: cliId,
      numero_pedido: numeroPedido,
      numero_documento: numeroPedido,
      fecha_pedido: fechaPedido,
      fecha_emision: fechaPedido,
      condicion_pago: condicionDB,
      condicion: condicionDB,
      total_usd: totalUsd,
      tasa_cambio: tasa,
      observacion: obs || null,
      notas: obs || null,
      vendedor_nombre: vendedorNombre
    };

    if (!isEdit) {
      baseRow.estado = "PENDIENTE";
    }

    const { data: pedidoSaved, error } = await this.writePedidoRow(baseRow, isEdit ? this.editingPedidoId : null);
    if (error) return showToast(error.message, "error");

    const pedidoId = isEdit ? this.editingPedidoId : pedidoSaved.id;

    try {
      if (isEdit) {
        await supabaseClient.from("pedidos_detalle").delete().eq("pedido_id", pedidoId);
      }

      const detalleRows = this.itemsDraft.map(item => {
        const upe = Math.max(1, Number(item.unidades_por_empaque || 1));
        const cant = Number(item.cantidad || 0);
        const precio = Number(item.precio_unitario_usd || 0);
        const esUnidad = String(item.modo_venta || "EMPAQUE").toUpperCase() === "UNIDAD";
        const undTot = esUnidad ? Math.round(cant) : Math.round(cant * upe);
        return {
          pedido_id: pedidoId,
          producto_id: item.producto_id,
          cantidad: cant,
          unidades_por_empaque: upe,
          unidades_totales: undTot,
          precio_unitario_usd: precio,
          subtotal_usd: cant * precio
        };
      });

      await this.insertDetalleRows(detalleRows);
    } catch (_) {}

    showToast(isEdit ? "Pedido actualizado correctamente" : "Pedido guardado correctamente", "success");
    this.resetFormulario();
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  },

  getPedidoVendedorNombre(p) {
    if (!p) return "Vendedor";
    const direct =
      p.vendedor_nombre ||
      p.nombre_vendedor ||
      p.preventista_nombre ||
      p.preventista ||
      p.vendedor ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();

    const vendId = p.vendedor_id ?? p.preventista_id ?? p.usuario_id;
    if (vendId !== undefined && vendId !== null) {
      const listaVend = AppState.vendedores || AppState.preventistas || AppState.usuarios || [];
      const found = listaVend.find(u => Number(u.id) === Number(vendId));
      if (found) return found.nombre || found.full_name || found.email || `Vend. #${vendId}`;
    }

    return "Vendedor";
  },

  hasActiveHistorialSearch() {
    const cliId = document.getElementById("flt-ped-cli")?.value || "";
    const estado = document.getElementById("flt-ped-est")?.value || "";
    const numQ = (document.getElementById("flt-ped-num")?.value || "").trim();
    const desde = document.getElementById("flt-ped-desde")?.value || "";
    const hasta = document.getElementById("flt-ped-hasta")?.value || "";
    return Boolean(cliId || estado || numQ || desde || hasta);
  },

  updateHistorialCaption() {
    const capEl = document.getElementById("flt-ped-caption");
    if (!capEl) return;
    if (this.hasActiveHistorialSearch()) {
      capEl.textContent = "Resultados de búsqueda avanzada";
    } else {
      capEl.textContent = `Pedidos de hoy (${fmtFecha(this.getLocalDateISO())})`;
    }
  },

  renderHistorialPedidosCard() {
    const clientes = AppState.clientes || [];
    const pedidosHoy = this.getFilteredPedidos();
    const hoyISO = this.getLocalDateISO();

    return `
      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <h3>Historial de Pedidos</h3>
          <div style="display:flex; align-items:center; gap:8px;">
            <span id="flt-ped-caption" class="muted" style="font-size:0.82rem;">Pedidos de hoy (${fmtFecha(hoyISO)})</span>
            <button type="button" class="btn btn-outline btn-sm" id="btn-flt-ped-hoy">Solo hoy</button>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Cliente</label>
            <select id="flt-ped-cli">
              <option value="">Todos</option>
              ${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social || c.nombre || "Cliente")}</option>`).join("")}
            </select>
          </div>

          <div class="form-group">
            <label>Estado</label>
            <select id="flt-ped-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="FACTURADO">Facturado</option>
              <option value="ANULADO">Anulado</option>
            </select>
          </div>

          <div class="form-group">
            <label>N° Pedido</label>
            <input type="text" id="flt-ped-num" placeholder="Buscar pedido..." />
          </div>

          <div class="form-group">
            <label>Fecha Desde / Hasta</label>
            <div style="display:flex; gap:6px;">
              <input type="date" id="flt-ped-desde" />
              <input type="date" id="flt-ped-hasta" />
            </div>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>PEDIDO</th>
                <th>CLIENTE / VENDEDOR / HORA</th>
                <th>FECHA</th>
                <th>TOTAL ($ / BS.)</th>
                <th>ESTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody id="tbody-historial-pedidos">
              ${this.renderHistorialPedidosRows(pedidosHoy)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  getFilteredPedidos() {
    const cliId = document.getElementById("flt-ped-cli")?.value || "";
    const estado = document.getElementById("flt-ped-est")?.value || "";
    const numQ = (document.getElementById("flt-ped-num")?.value || "").trim().toLowerCase();
    const desde = document.getElementById("flt-ped-desde")?.value || "";
    const hasta = document.getElementById("flt-ped-hasta")?.value || "";
    const hasSearch = Boolean(cliId || estado || numQ || desde || hasta);
    const hoyISO = this.getLocalDateISO();

    return (AppState.pedidos || []).filter(p => {
      const fDate = this.getPedidoFechaISO(p);
      const estActual = String(p.estado || "PENDIENTE").toUpperCase();
      const numPed = String(p.numero_pedido || p.numero_documento || p.id || "").toLowerCase();

      if (!hasSearch) {
        return fDate === hoyISO;
      }

      if (cliId && String(p.cliente_id) !== String(cliId)) return false;
      if (estado && estActual !== estado) return false;
      if (numQ && !numPed.includes(numQ)) return false;
      if (desde && (!fDate || fDate < desde)) return false;
      if (hasta && (!fDate || fDate > hasta)) return false;
      return true;
    });
  },

  renderHistorialPedidosRows(pedidosList) {
    const tasa = Number(AppState.tasaActual || 1);
    const cliMap = Object.fromEntries(
      (AppState.clientes || []).map(c => [Number(c.id), c.razon_social || c.nombre || "Cliente"])
    );
    const isDefaultToday = !this.hasActiveHistorialSearch();

    const ordenados = [...pedidosList].sort((a, b) => {
      const da = new Date(a.creado_en || a.created_at || a.fecha_pedido || a.fecha_emision || 0).getTime();
      const db = new Date(b.creado_en || b.created_at || b.fecha_pedido || b.fecha_emision || 0).getTime();
      return db - da || Number(b.id || 0) - Number(a.id || 0);
    });

    const rowsToShow = isDefaultToday ? ordenados : ordenados.slice(0, 50);

    if (!rowsToShow.length) {
      const msg = isDefaultToday
        ? "No hay pedidos registrados hoy. Usa los filtros para buscar en otras fechas."
        : "No hay pedidos para este filtro.";
      return `<tr><td colspan="6" class="text-center muted">${msg}</td></tr>`;
    }

    return rowsToShow.map(p => {
      const estado = String(p.estado || "PENDIENTE").toUpperCase();
      const esAnulado = estado === "ANULADO";
      const esFacturado = estado === "FACTURADO";
      const bloqueado = esAnulado || esFacturado;

      const badgeClass =
        esAnulado ? "badge-danger" :
        esFacturado ? "badge-success" : "badge-warning";

      const rowStyle = esAnulado
        ? "background:#f8fafc; color:#94a3b8; opacity:0.78;"
        : esFacturado
        ? "background:#f0fdf4;"
        : "";

      const strikeStyle = esAnulado ? "text-decoration:line-through; color:#94a3b8;" : "";
      const totalUsd = Number(p.total_usd || 0);
      const vendedorNombre = this.getPedidoVendedorNombre(p);
      const horaStr = this.formatPedidoHora(p);
      const metaSubline = horaStr
        ? `Vendedor: <strong>${escapeHtml(vendedorNombre)}</strong> · Hora: <strong>${escapeHtml(horaStr)}</strong>`
        : `Vendedor: <strong>${escapeHtml(vendedorNombre)}</strong>`;

      return `
        <tr style="${rowStyle}">
          <td style="${strikeStyle}"><strong>${escapeHtml(p.numero_pedido || p.numero_documento || p.id)}</strong></td>
          <td style="${strikeStyle}">
            <div>${escapeHtml(cliMap[Number(p.cliente_id)] || p.cliente_nombre || "-")}</div>
            <div style="font-size:0.72rem; color:${esAnulado ? "#94a3b8" : "#64748b"}; margin-top:1px;">
              ${metaSubline}
            </div>
          </td>
          <td style="${strikeStyle}">${fmtFecha(p.fecha_pedido || p.fecha_emision || p.creado_en)}</td>
          <td style="${strikeStyle}">
            <div><strong>${fmtUSD(totalUsd)}</strong></div>
            <div class="muted" style="font-size:0.75rem;">${fmtBs(totalUsd * tasa)}</div>
          </td>
          <td><span class="badge ${badgeClass}">${escapeHtml(estado)}</span></td>
          <td class="actions-cell" style="white-space:nowrap;">
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onclick="PedidosModule.verPedido(${p.id})"
            >Ver</button>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              ${bloqueado ? "disabled aria-disabled=\"true\" style=\"opacity:0.45; cursor:not-allowed;\"" : ""}
              onclick="PedidosModule.editarPedido(${p.id})"
            >Editar</button>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              ${bloqueado ? "disabled aria-disabled=\"true\" style=\"opacity:0.45; cursor:not-allowed;\"" : ""}
              onclick="PedidosModule.anularPedido(${p.id})"
            >Anular</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  calcularFechaVencimiento(p, diasCredito = 0, esContado = false) {
    if (esContado) {
      return "Vence: Contado (inmediato)";
    }

    const baseISO = this.getPedidoFechaISO(p) || this.getLocalDateISO();
    const parts = baseISO.split("-").map(n => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(Number.isNaN)) {
      return `Vence: +${diasCredito} días`;
    }

    const fechaBase = new Date(parts[0], parts[1] - 1, parts[2]);
    const dias = Math.max(0, parseInt(diasCredito || 0, 10));
    fechaBase.setDate(fechaBase.getDate() + dias);

    const vencISO = this.getLocalDateISO(fechaBase);
    const vencFmt = typeof fmtFecha === "function"
      ? fmtFecha(vencISO)
      : `${String(fechaBase.getDate()).padStart(2, "0")}/${String(fechaBase.getMonth() + 1).padStart(2, "0")}/${fechaBase.getFullYear()}`;

    return `Vence: ${vencFmt}`;
  },

  verPedido(id) {
    const p = (AppState.pedidos || []).find(x => Number(x.id) === Number(id));
    if (!p) return;

    const modal = document.getElementById("ped-detalle-modal");
    if (!modal) return;

    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(p.cliente_id)) || {};
    const prodMap = Object.fromEntries((AppState.productos || []).map(pr => [Number(pr.id), pr]));
    const detalles = (AppState.pedidosDetalle || AppState.pedidoDetalle || []).filter(
      d => Number(d.pedido_id) === Number(p.id)
    );

    const estado = String(p.estado || "PENDIENTE").toUpperCase();
    const esAnulado = estado === "ANULADO";
    const esFacturado = estado === "FACTURADO";
    const tasa = Number(p.tasa_cambio || AppState.tasaActual || 1);
    const totalUsd = Number(p.total_usd || 0);
    const totalBs = totalUsd * tasa;
    const condicionLabel = this.normalizeCondicionForUI(p.condicion_pago || p.condicion || "CREDITO");
    const esContado = condicionLabel.toLowerCase().includes("cont");
    const diasCredito = this.getClienteDiasCredito(cli);
    const vencimientoTexto = this.calcularFechaVencimiento(p, diasCredito, esContado);
    const numPedido = p.numero_pedido || p.numero_documento || p.id;
    const fechaStr = fmtFecha(p.fecha_pedido || p.fecha_emision || p.creado_en);
    const horaStr = this.formatPedidoHora(p);
    const vendedorStr = this.getPedidoVendedorNombre(p);
    const obsStr = p.observacion || p.notas || "Sin observaciones";

    const badgeStyle = esAnulado
      ? "background:#fee2e2; color:#b91c1c; border:1px solid #fecaca;"
      : esFacturado
      ? "background:#dcfce7; color:#15803d; border:1px solid #86efac;"
      : "background:#fef3c7; color:#b45309; border:1px solid #fde68a;";

    const rowsHtml = detalles.length
      ? detalles.map(d => {
          const prod = prodMap[Number(d.producto_id)] || {};
          const sku = prod.sku || d.sku || "-";
          const nombre = prod.nombre || d.nombre || `Producto #${d.producto_id}`;
          const upe = Math.max(1, Number(d.unidades_por_empaque || prod.unidades_por_empaque || 1));
          const pres = prod.presentacion || d.presentacion || "emp";
          const cant = Number(d.cantidad ?? (upe > 1 ? Number(d.unidades_totales || 0) / upe : Number(d.unidades_totales || 0)));
          const precioUsd = Number(d.precio_unitario_usd || 0);
          const subUsd = d.subtotal_usd !== undefined && d.subtotal_usd !== null ? Number(d.subtotal_usd) : (cant * precioUsd);
          const tipoTexto = String(d.modo_venta || "").toUpperCase() === "UNIDAD"
            ? "Unidad"
            : (upe > 1 ? `${pres} (x${upe})` : pres);

          return `
            <tr style="border-bottom:1px solid #f1f5f9;">
              <td style="padding:8px 10px; font-size:0.78rem; font-weight:700; color:#0f172a;">${escapeHtml(sku)}</td>
              <td style="padding:8px 10px; font-size:0.8rem; color:#1e293b;">${escapeHtml(nombre)}</td>
              <td style="padding:8px 10px; font-size:0.76rem; color:#475569;">${escapeHtml(tipoTexto)}</td>
              <td style="padding:8px 10px; font-size:0.8rem; font-weight:700; text-align:center; color:#0f172a;">${cant}</td>
              <td style="padding:8px 10px; font-size:0.78rem; text-align:right; color:#334155;">${fmtUSD(precioUsd)}</td>
              <td style="padding:8px 10px; font-size:0.8rem; font-weight:700; text-align:right; color:#0f172a;">${fmtUSD(subUsd)}</td>
            </tr>
          `;
        }).join("")
      : `
        <tr>
          <td colspan="6" style="padding:18px 10px; text-align:center; color:#64748b; font-size:0.82rem;">
            No hay líneas de detalle registradas para este pedido (Total registrado: <strong>${fmtUSD(totalUsd)}</strong>).
          </td>
        </tr>
      `;

    modal.innerHTML = `
      <div
        onclick="event.stopPropagation()"
        style="
          background:#ffffff;
          border-radius:14px;
          width:100%;
          max-width:780px;
          max-height:90vh;
          overflow:hidden;
          display:flex;
          flex-direction:column;
          box-shadow:0 20px 50px rgba(15,23,42,0.28);
          border:1px solid #e2e8f0;
        "
      >
        <div style="padding:16px 20px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:12px; background:#f8fafc;">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <h3 style="margin:0; font-size:1.05rem; font-weight:800; color:#0f172a;">Pedido #${escapeHtml(numPedido)}</h3>
            <span style="display:inline-block; padding:3px 10px; border-radius:999px; font-size:0.72rem; font-weight:700; ${badgeStyle}">
              ${escapeHtml(estado)}
            </span>
          </div>
          <button
            type="button"
            onclick="PedidosModule.cerrarModalPedido()"
            style="border:none; background:#e2e8f0; color:#0f172a; width:30px; height:30px; border-radius:8px; font-weight:800; font-size:1rem; cursor:pointer;"
            title="Cerrar"
          >×</button>
        </div>

        <div style="padding:18px 20px; overflow-y:auto;">
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
            <div>
              <div style="font-size:0.68rem; font-weight:700; color:#64748b; text-transform:uppercase;">Cliente</div>
              <div style="font-size:0.86rem; font-weight:700; color:#0f172a; margin-top:2px;">${escapeHtml(cli.razon_social || cli.nombre || p.cliente_nombre || "-")}</div>
              <div style="font-size:0.74rem; color:#475569;">RIF: <strong>${escapeHtml(cli.rif || "-")}</strong></div>
            </div>

            <div>
              <div style="font-size:0.68rem; font-weight:700; color:#64748b; text-transform:uppercase;">Fecha, Hora y Condición</div>
              <div style="font-size:0.84rem; font-weight:700; color:#0f172a; margin-top:2px;">${escapeHtml(fechaStr)}${horaStr ? ` · ${escapeHtml(horaStr)}` : ""}</div>
              <div style="font-size:0.74rem; color:#475569;">${escapeHtml(condicionLabel)} (${diasCredito} días)</div>
              <div style="font-size:0.74rem; font-weight:700; color:#0369a1; margin-top:2px;">${escapeHtml(vencimientoTexto)}</div>
            </div>

            <div>
              <div style="font-size:0.68rem; font-weight:700; color:#64748b; text-transform:uppercase;">Vendedor y Tasa</div>
              <div style="font-size:0.84rem; font-weight:700; color:#0f172a; margin-top:2px;">${escapeHtml(vendedorStr)}</div>
              <div style="font-size:0.74rem; color:#475569;">Tasa: <strong>${fmtTasa(tasa)}</strong></div>
            </div>
          </div>

          <div style="border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; margin-bottom:14px;">
            <table style="width:100%; border-collapse:collapse; margin:0;">
              <thead>
                <tr style="background:#f1f5f9; border-bottom:1px solid #e2e8f0;">
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:left; color:#475569;">SKU</th>
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:left; color:#475569;">PRODUCTO</th>
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:left; color:#475569;">PRESENTACIÓN</th>
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:center; color:#475569;">CANT.</th>
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:right; color:#475569;">PRECIO</th>
                  <th style="padding:8px 10px; font-size:0.7rem; text-align:right; color:#475569;">SUBTOTAL</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:14px; flex-wrap:wrap; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
            <div style="max-width:420px;">
              <div style="font-size:0.68rem; font-weight:700; color:#64748b; text-transform:uppercase;">Observaciones</div>
              <div style="font-size:0.8rem; color:#334155; margin-top:2px;">${escapeHtml(obsStr)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.68rem; font-weight:700; color:#64748b; text-transform:uppercase;">Total del Pedido</div>
              <div style="font-size:1.1rem; font-weight:800; color:#0f172a; margin-top:2px;">${fmtUSD(totalUsd)}</div>
              <div style="font-size:0.8rem; font-weight:600; color:#475569;">${fmtBs(totalBs)}</div>
            </div>
          </div>
        </div>

        <div style="padding:12px 20px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:flex-end; gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="PedidosModule.cerrarModalPedido()">Cerrar</button>
        </div>
      </div>
    `;

    modal.style.display = "flex";
    modal.onclick = () => this.cerrarModalPedido();
  },

  cerrarModalPedido() {
    const modal = document.getElementById("ped-detalle-modal");
    if (!modal) return;
    modal.style.display = "none";
    modal.innerHTML = "";
  },

  bindHistorialPedidosEvents() {
    const refreshRows = () => {
      this.updateHistorialCaption();
      const tbody = document.getElementById("tbody-historial-pedidos");
      if (!tbody) return;
      tbody.innerHTML = this.renderHistorialPedidosRows(this.getFilteredPedidos());
    };

    ["flt-ped-cli", "flt-ped-est", "flt-ped-num", "flt-ped-desde", "flt-ped-hasta"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", refreshRows);
      el.addEventListener("change", refreshRows);
    });

    document.getElementById("btn-flt-ped-hoy")?.addEventListener("click", () => {
      const cliEl = document.getElementById("flt-ped-cli");
      const estEl = document.getElementById("flt-ped-est");
      const numEl = document.getElementById("flt-ped-num");
      const desdeEl = document.getElementById("flt-ped-desde");
      const hastaEl = document.getElementById("flt-ped-hasta");
      if (cliEl) cliEl.value = "";
      if (estEl) estEl.value = "";
      if (numEl) numEl.value = "";
      if (desdeEl) desdeEl.value = "";
      if (hastaEl) hastaEl.value = "";
      refreshRows();
    });
  },

  editarPedido(id) {
    if (typeof hasPerm === "function" && !hasPerm("pedidos", "editar")) {
      return showToast("Sin permiso para editar pedidos", "error");
    }
    const p = (AppState.pedidos || []).find(x => Number(x.id) === Number(id));
    if (!p) return;

    const estado = String(p.estado || "PENDIENTE").toUpperCase();
    if (estado === "FACTURADO" || estado === "ANULADO") {
      return showToast(`No se puede editar un pedido ${estado.toLowerCase()}`, "error");
    }

    this.cargarPedidoEnFormulario(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  async anularPedido(id) {
    if (typeof hasPerm === "function" && !hasPerm("pedidos", "eliminar") && !hasPerm("pedidos", "editar")) {
      return showToast("Sin permiso para anular pedidos", "error");
    }
    const p = (AppState.pedidos || []).find(x => Number(x.id) === Number(id));
    if (!p) return;

    const estado = String(p.estado || "PENDIENTE").toUpperCase();
    if (estado === "FACTURADO" || estado === "ANULADO") {
      return showToast(`El pedido ya está ${estado.toLowerCase()}`, "error");
    }

    const pedLabel = p.numero_pedido || p.numero_documento || p.id;
    if (!confirm(`¿Anular el pedido #${pedLabel}? El registro quedará guardado como ANULADO.`)) return;

    const { error } = await supabaseClient
      .from("pedidos")
      .update({ estado: "ANULADO" })
      .eq("id", p.id);

    if (error) return showToast(error.message, "error");

    if (this.editingPedidoId && Number(this.editingPedidoId) === Number(p.id)) {
      this.resetFormulario();
    }

    showToast("Pedido anulado", "success");
    if (typeof App !== "undefined" && App.reloadAll) await App.reloadAll();
  }
};
