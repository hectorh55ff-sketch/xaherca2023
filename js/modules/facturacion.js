const FacturacionModule = {
  selectedPedidoId: null,
  reemplazandoFacturaId: null,
  reemplazandoNumeroFactura: "",
  items: [],
  prodDropdownOpen: false,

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

  getFacturaFechaISO(f) {
    if (!f) return "";
    const raw = f.fecha_emision || f.fecha_factura || f.created_at || f.fecha_creacion || "";
    if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw.trim())) {
      return raw.trim().slice(0, 10);
    }
    return this.getLocalDateISO(raw);
  },

  formatFechaCorta(input) {
    const iso = this.getFacturaFechaISO({ fecha_emision: input });
    if (typeof fmtFecha === "function") {
      const formatted = String(fmtFecha(input || iso) || "").trim();
      if (formatted && formatted !== "-" && formatted.toLowerCase() !== "invalid date") {
        return formatted;
      }
    }
    if (!iso) return "-";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  },

  parseLocalDate(isoStr) {
    const clean = String(isoStr || "").trim().slice(0, 10);
    const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10) - 1;
    const d = parseInt(match[3], 10);
    const dt = new Date(y, m, d, 12, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  },

  getDiasCreditoCliente(cliente = null, pedido = null) {
    const candidatos = [
      cliente?.dias_credito,
      cliente?.diasCredito,
      cliente?.plazo_credito,
      cliente?.plazoCredito,
      cliente?.plazo_dias,
      cliente?.dias_plazo,
      cliente?.dias_vencimiento,
      cliente?.credito_dias,
      cliente?.condicion_dias,
      pedido?.dias_credito,
      pedido?.diasCredito,
      pedido?.plazo_credito,
      pedido?.dias_plazo
    ];

    for (const raw of candidatos) {
      if (raw === null || raw === undefined || raw === "") continue;
      const n = parseInt(String(raw).replace(/[^\d-]/g, ""), 10);
      if (!Number.isNaN(n) && n > 0) return n;
    }

    return 15;
  },

  calcularFechaVencimientoFactura(fechaEmisionStr, condicionPago, cliente = null, pedido = null) {
    const baseISO = this.getLocalDateISO(fechaEmisionStr) || this.getLocalDateISO();
    const baseDate = this.parseLocalDate(baseISO);
    if (!baseDate) return baseISO;

    const cond = String(condicionPago || "CONTADO").trim().toUpperCase();
    if (cond !== "CREDITO") {
      return baseISO;
    }

    const dias = this.getDiasCreditoCliente(cliente, pedido);
    const vencDate = new Date(baseDate.getTime());
    vencDate.setDate(vencDate.getDate() + dias);
    return this.getLocalDateISO(vencDate);
  },

  getVencimientoDisplay(f, cli = null) {
    const emisionISO = this.getFacturaFechaISO(f);
    const rawVenc = f?.fecha_vencimiento || f?.vencimiento || f?.fecha_vence || "";
    const vencISO = this.getLocalDateISO(rawVenc);
    const cond = String(f?.condicion_pago || "").trim().toUpperCase();

    if (cond === "CREDITO") {
      if (!vencISO || (emisionISO && vencISO === emisionISO)) {
        const ped = f?.pedido_id
          ? (AppState.pedidos || []).find(p => Number(p.id) === Number(f.pedido_id))
          : null;
        const calculadaISO = this.calcularFechaVencimientoFactura(emisionISO || this.getLocalDateISO(), "CREDITO", cli, ped);
        return this.formatFechaCorta(calculadaISO);
      }
    }

    return rawVenc ? fmtFecha(rawVenc) : "-";
  },

  getRolNormalizado() {
    const user = AppState.user || {};
    return String(user.rol || user.role || user.perfil || user.tipo || user.cargo || "")
      .trim()
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  },

  puedeEditarPrecioFactura() {
    const rol = this.getRolNormalizado();
    if (["VENDEDOR", "CAJERO", "OPERADOR", "REPARTIDOR", "CHOFER", "CONSULTA", "LECTURA"].includes(rol)) {
      return false;
    }
    if (["ADMIN", "ADMINISTRADOR", "SUPERADMIN", "GERENTE", "SUPERVISOR", "DUENO", "OWNER"].includes(rol)) {
      return true;
    }
    return true;
  },

  puedeAnularFactura() {
    const rol = this.getRolNormalizado();
    if (["VENDEDOR", "CAJERO", "OPERADOR", "REPARTIDOR", "CHOFER", "CONSULTA", "LECTURA"].includes(rol)) {
      return false;
    }
    if (["ADMIN", "ADMINISTRADOR", "SUPERADMIN", "GERENTE", "SUPERVISOR", "DUENO", "OWNER"].includes(rol)) {
      return true;
    }
    return true;
  },

  getActiveProductos() {
    return (AppState.productos || []).filter(p => p.activo !== false);
  },

  getFilteredProductos(rawQuery = "") {
    const q = String(rawQuery || "").trim().toLowerCase();
    const productos = this.getActiveProductos();
    if (!q) return productos;

    return productos.filter(p => {
      const nombre = String(p.nombre || "").toLowerCase();
      const sku = String(p.sku || "").toLowerCase();
      const pres = String(p.presentacion || "").toLowerCase();
      return nombre.includes(q) || sku.includes(q) || pres.includes(q);
    });
  },

  formatProductoDisplayLabel(p) {
    if (!p) return "";
    const sku = String(p.sku || "").trim();
    const nom = String(p.nombre || "Producto").trim();
    const stock = Number(p.stock_unidades || 0);
    return sku ? `${nom} (${sku}) — Stock: ${stock} und` : `${nom} — Stock: ${stock} und`;
  },

  renderProductoDropdownListHtml(rawQuery = "") {
    const matches = this.getFilteredProductos(rawQuery);
    const selectedId = document.getElementById("fac-prod-sel")?.value || "";

    if (!matches.length) {
      return `
        <div style="padding:10px 12px; font-size:0.8rem; color:#64748b;">
          No se encontraron productos con ese nombre o SKU.
        </div>
      `;
    }

    return matches.slice(0, 50).map(p => {
      const stock = Number(p.stock_unidades || 0);
      const sku = p.sku || "S/SKU";
      const isSelected = selectedId && String(p.id) === String(selectedId);

      return `
        <button
          type="button"
          onmousedown="event.preventDefault(); FacturacionModule.seleccionarProductoDesdeCombo(${p.id});"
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
            gap:10px;
          "
        >
          <span style="font-size:0.82rem; font-weight:${isSelected ? "700" : "600"}; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escapeHtml(p.nombre || "Producto")}
          </span>
          <span style="font-size:0.73rem; font-weight:600; color:${stock > 0 ? "#475569" : "#dc2626"}; white-space:nowrap;">
            ${escapeHtml(sku)} · Stock: ${stock} und
          </span>
        </button>
      `;
    }).join("");
  },

  toggleProductoDropdown(forceOpen = null) {
    const listEl = document.getElementById("fac-prod-dropdown");
    const inpEl = document.getElementById("fac-prod-input");
    if (!listEl) return;

    this.prodDropdownOpen = forceOpen !== null ? Boolean(forceOpen) : !this.prodDropdownOpen;
    if (this.prodDropdownOpen) {
      const currentVal = inpEl ? inpEl.value : "";
      const hiddenSel = document.getElementById("fac-prod-sel");
      const actual = hiddenSel && hiddenSel.value
        ? this.getActiveProductos().find(p => Number(p.id) === Number(hiddenSel.value))
        : null;
      const queryToUse = actual && currentVal === this.formatProductoDisplayLabel(actual) ? "" : currentVal;

      listEl.innerHTML = this.renderProductoDropdownListHtml(queryToUse);
      listEl.style.display = "block";
    } else {
      listEl.style.display = "none";
    }
  },

  onProductoInputTyping(rawQuery = "") {
    const hiddenSel = document.getElementById("fac-prod-sel");
    const listEl = document.getElementById("fac-prod-dropdown");
    const q = String(rawQuery || "").trim();

    if (!q && hiddenSel) {
      hiddenSel.value = "";
    } else if (hiddenSel && hiddenSel.value) {
      const actual = this.getActiveProductos().find(p => Number(p.id) === Number(hiddenSel.value));
      const labelActual = actual ? this.formatProductoDisplayLabel(actual) : "";
      if (q.toLowerCase() !== labelActual.toLowerCase()) {
        hiddenSel.value = "";
      }
    }

    if (listEl) {
      listEl.innerHTML = this.renderProductoDropdownListHtml(q);
      listEl.style.display = "block";
      this.prodDropdownOpen = true;
    }
  },

  seleccionarProductoDesdeCombo(prodId) {
    const p = this.getActiveProductos().find(x => Number(x.id) === Number(prodId));
    const hiddenSel = document.getElementById("fac-prod-sel");
    const inpEl = document.getElementById("fac-prod-input");
    const listEl = document.getElementById("fac-prod-dropdown");

    if (!p || !hiddenSel) return;

    hiddenSel.value = String(p.id);
    if (inpEl) {
      inpEl.value = this.formatProductoDisplayLabel(p);
    }

    this.prodDropdownOpen = false;
    if (listEl) listEl.style.display = "none";
  },

  setProductoSeleccionado(prodId = "") {
    const hiddenSel = document.getElementById("fac-prod-sel");
    const inpEl = document.getElementById("fac-prod-input");
    const listEl = document.getElementById("fac-prod-dropdown");

    this.prodDropdownOpen = false;
    if (listEl) listEl.style.display = "none";

    if (!prodId) {
      if (hiddenSel) hiddenSel.value = "";
      if (inpEl) inpEl.value = "";
      return;
    }

    const p = this.getActiveProductos().find(x => Number(x.id) === Number(prodId));
    if (!p) {
      if (hiddenSel) hiddenSel.value = "";
      if (inpEl) inpEl.value = "";
      return;
    }

    if (hiddenSel) hiddenSel.value = String(p.id);
    if (inpEl) inpEl.value = this.formatProductoDisplayLabel(p);
  },

  getPedidoVendedorNombre(pedido, cli = null) {
    if (!pedido && !cli) return "Sin asignar";

    const direct =
      pedido?.vendedor_nombre ||
      pedido?.vendedor ||
      pedido?.usuario_nombre ||
      pedido?.creado_por ||
      pedido?.asesor_nombre ||
      cli?.vendedor_nombre ||
      cli?.vendedor ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();

    const vendId =
      pedido?.vendedor_id ??
      pedido?.usuario_id ??
      pedido?.creado_por_id ??
      cli?.vendedor_id ??
      cli?.usuario_id ??
      null;

    if (vendId !== undefined && vendId !== null && vendId !== "") {
      const usuarios = AppState.usuarios || [];
      const foundUser = usuarios.find(u => Number(u.id) === Number(vendId));
      if (foundUser) return foundUser.nombre || foundUser.full_name || foundUser.usuario || `Vendedor #${vendId}`;

      const vendedores = AppState.vendedores || [];
      const foundVend = vendedores.find(v => Number(v.id) === Number(vendId));
      if (foundVend) return foundVend.nombre || foundVend.full_name || `Vendedor #${vendId}`;
    }

    return "Sin asignar";
  },

  getFacturaVendedorNombre(fac, cli = null) {
    if (!fac && !cli) return "Sin asignar";

    const direct =
      fac?.vendedor_nombre ||
      fac?.vendedor ||
      fac?.asesor_nombre ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();

    if (fac?.pedido_id) {
      const ped = (AppState.pedidos || []).find(p => Number(p.id) === Number(fac.pedido_id));
      if (ped) {
        const nomPed = this.getPedidoVendedorNombre(ped, cli);
        if (nomPed && nomPed !== "Sin asignar") return nomPed;
      }
    }

    if (cli) {
      const nomCli = this.getPedidoVendedorNombre(null, cli);
      if (nomCli && nomCli !== "Sin asignar") return nomCli;
    }

    return "Sin asignar";
  },

  formatPedidoHora(pedido) {
    if (!pedido) return "";

    const candidatos = [
      pedido.hora_pedido,
      pedido.hora,
      pedido.created_at,
      pedido.fecha_creacion,
      pedido.fecha_registro,
      pedido.registrado_en,
      pedido.fecha_pedido,
      pedido.fecha_emision,
      pedido.fecha
    ];

    for (const raw of candidatos) {
      if (!raw) continue;

      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) continue;

        const horaSolaMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM|a\.\s*m\.|p\.\s*m\.))?$/i);
        if (horaSolaMatch) {
          let hh = parseInt(horaSolaMatch[1], 10);
          const mm = horaSolaMatch[2];
          const ampmRaw = (horaSolaMatch[4] || "").toLowerCase().replace(/\s+/g, "");
          let period = "";
          if (ampmRaw.startsWith("p")) period = "p. m.";
          else if (ampmRaw.startsWith("a")) period = "a. m.";
          else {
            period = hh >= 12 ? "p. m." : "a. m.";
            hh = hh % 12 || 12;
          }
          return `${String(hh).padStart(2, "0")}:${mm} ${period}`;
        }

        const normalized = trimmed.replace(" ", "T");
        const d = new Date(normalized);
        if (!Number.isNaN(d.getTime())) {
          return d.toLocaleTimeString("es-VE", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
          });
        }

        const isoTimeMatch = trimmed.match(/[T\s](\d{2}):(\d{2})/);
        if (isoTimeMatch) {
          let hh = parseInt(isoTimeMatch[1], 10);
          const mm = isoTimeMatch[2];
          const period = hh >= 12 ? "p. m." : "a. m.";
          hh = hh % 12 || 12;
          return `${String(hh).padStart(2, "0")}:${mm} ${period}`;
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

  getFechaPedido(pedido) {
    if (!pedido) return "-";

    const candidatos = [
      pedido.fecha_pedido,
      pedido.fecha_emision,
      pedido.fecha,
      pedido.created_at,
      pedido.fecha_creacion,
      pedido.fecha_registro,
      pedido.registrado_en
    ];

    let raw = candidatos.find(v => v !== null && v !== undefined && String(v).trim() !== "");

    if (!raw) {
      const keys = Object.keys(pedido);
      const fechaKey = keys.find(k =>
        /fecha|date|cread|registr|emision|solicitud/i.test(k) &&
        pedido[k] !== null &&
        pedido[k] !== undefined &&
        String(pedido[k]).trim() !== ""
      );
      if (fechaKey) raw = pedido[fechaKey];
    }

    if (!raw) {
      const pid = Number(pedido.id);
      const det = (AppState.pedidosDetalle || []).find(d => Number(d.pedido_id) === pid);
      raw = det && (det.fecha_pedido || det.fecha || det.created_at || det.fecha_creacion);
    }

    if (!raw) return "-";

    if (typeof fmtFecha === "function") {
      const formatted = String(fmtFecha(raw) || "").trim();
      if (formatted && formatted !== "-" && formatted.toLowerCase() !== "invalid date") {
        return formatted;
      }
    }

    const strRaw = String(raw).trim();
    const matchIsoDate = strRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (matchIsoDate) {
      return `${matchIsoDate[3]}/${matchIsoDate[2]}/${matchIsoDate[1]}`;
    }

    const dObj = new Date(strRaw);
    if (!Number.isNaN(dObj.getTime())) {
      const dd = String(dObj.getDate()).padStart(2, "0");
      const mm = String(dObj.getMonth() + 1).padStart(2, "0");
      const yyyy = dObj.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }

    return strRaw.slice(0, 10) || "-";
  },

  getTotalPedido(pedido) {
    if (!pedido) return 0;
    const direct = Number(pedido.total_usd ?? pedido.monto_usd ?? pedido.total ?? 0);
    if (direct > 0) return direct;

    const pid = Number(pedido.id);
    const dets = (AppState.pedidosDetalle || []).filter(d => Number(d.pedido_id) === pid);
    if (!dets.length) return 0;

    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(pedido.cliente_id)) || null;
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    return dets.reduce((acc, d) => {
      const sub = Number(d.subtotal_usd ?? d.subtotal ?? 0);
      if (sub > 0) return acc + sub;

      const cant = Number(d.cantidad ?? d.cant ?? 1);
      let precio = Number(d.precio_unitario_usd ?? d.precio_usd ?? d.precio ?? 0);

      if (!precio || precio <= 0) {
        const prod = prodMap[Number(d.producto_id)];
        precio = this.getPrecioProducto(prod, cli, Boolean(d.venta_por_unidad));
      }

      return acc + (cant * precio);
    }, 0);
  },

  getCostoReferenciaItem(prod, ventaPorUnidad = false) {
    if (!prod) return 0;
    const costoEmpaque = Number(prod.costo_compra_usd || prod.costo_usd || 0);
    if (!ventaPorUnidad) return costoEmpaque;
    const factor = Math.max(1, Number(prod.unidades_por_empaque || 1));
    return costoEmpaque / factor;
  },

  getNextNumeroFactura() {
    const nums = (AppState.facturas || [])
      .map(f => {
        const m = String(f.numero_factura || "").match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      });
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `FAC-${String(next).padStart(6, "0")}`;
  },

  getPedidosPendientes() {
    return (AppState.pedidos || []).filter(p => {
      const est = String(p.estado || "").trim().toUpperCase();
      return est !== "FACTURADO" && est !== "ANULADO";
    });
  },

  getLimiteCreditoCliente(cliente) {
    if (!cliente) return 0;
    return Number(
      cliente.limite_credito_usd ??
      cliente.limite_usd ??
      cliente.limite_credito ??
      0
    );
  },

  getSaldoActualCliente(clienteId, excluirFacturaId = null) {
    const cid = Number(clienteId);
    const exclId = excluirFacturaId ? Number(excluirFacturaId) : null;
    return (AppState.facturas || [])
      .filter(f => {
        if (exclId && Number(f.id) === exclId) return false;
        return Number(f.cliente_id) === cid && String(f.estado || "").trim().toUpperCase() !== "ANULADA";
      })
      .reduce((acc, f) => acc + Number(f.saldo_pendiente_usd ?? f.total_usd ?? 0), 0);
  },

  validarLimiteCredito(clienteId, totalFacturaUsd, excluirFacturaId = null) {
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(clienteId));
    if (!cli) return { ok: true };

    const limiteUsd = this.getLimiteCreditoCliente(cli);
    if (limiteUsd <= 0) return { ok: true };

    const saldoActualUsd = this.getSaldoActualCliente(clienteId, excluirFacturaId);
    const disponibleUsd = Math.max(0, limiteUsd - saldoActualUsd);
    const nuevoSaldoUsd = saldoActualUsd + Number(totalFacturaUsd || 0);

    if (nuevoSaldoUsd > limiteUsd + 0.009) {
      return {
        ok: false,
        limiteUsd,
        saldoActualUsd,
        disponibleUsd,
        excesoUsd: nuevoSaldoUsd - limiteUsd,
        clienteNombre: cli.razon_social || "Cliente"
      };
    }

    return { ok: true, limiteUsd, saldoActualUsd, disponibleUsd, nuevoSaldoUsd };
  },

  getResumenCasillerosFactura(fac, dets = []) {
    const cid = Number(fac.cliente_id);
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [Number(t.id), t.nombre]));
    const movs = (AppState.movimientosCasilleros || []).filter(m => {
      const esCliente = !m.entidad || String(m.entidad).toUpperCase() === "CLIENTE";
      return esCliente && Number(m.cliente_id) === cid;
    });

    const porTipo = {};
    const ensureTipo = (tipoId) => {
      const key = tipoId ? Number(tipoId) : 0;
      if (!porTipo[key]) {
        porTipo[key] = {
          tipoId: key,
          nombre: key ? (casMap[key] || `Casillero #${key}`) : "Casillero",
          saldoTotal: 0,
          enEstaFactura: 0
        };
      }
      return porTipo[key];
    };

    const refFac = String(fac.numero_factura || "").trim();

    for (const m of movs) {
      const entry = ensureTipo(m.tipo_casillero_id);
      const tipoMov = String(m.tipo_movimiento || "").trim().toUpperCase();
      let cant = Number(m.cantidad || 0);

      if (tipoMov.includes("DEVOL") || tipoMov.includes("RETORNO") || tipoMov.includes("ENTRADA") || tipoMov.includes("PAGO")) {
        cant = -Math.abs(cant);
      } else if (tipoMov.includes("PREST") || tipoMov.includes("ENTREGA") || tipoMov.includes("CARGO") || tipoMov.includes("FACTURA") || tipoMov.includes("SALIDA")) {
        cant = Math.abs(cant);
      }

      entry.saldoTotal += cant;
      if (refFac && String(m.referencia || "").trim() === refFac && cant > 0) {
        entry.enEstaFactura += cant;
      }
    }

    const tieneMovEstaFactura = Object.values(porTipo).some(x => x.enEstaFactura > 0);
    for (const d of dets) {
      const cantCas = Number(d.cantidad_casilleros || 0);
      if (cantCas > 0) {
        const entry = ensureTipo(d.tipo_casillero_id);
        entry.enEstaFactura += cantCas;
        if (!tieneMovEstaFactura) {
          entry.saldoTotal += cantCas;
        }
      }
    }

    const lista = Object.values(porTipo).filter(x => x.saldoTotal !== 0 || x.enEstaFactura > 0);
    const totalConDespacho = lista.reduce((acc, x) => acc + x.saldoTotal, 0);
    const totalDespacho = lista.reduce((acc, x) => acc + x.enEstaFactura, 0);
    const saldoAnterior = totalConDespacho - totalDespacho;

    return {
      lista,
      totalConDespacho,
      totalDespacho,
      saldoAnterior
    };
  },

  async insertarFacturaResiliente(basePayload) {
    const estados = ["PENDIENTE", "EMITIDA"];
    let lastError = null;

    for (const estadoCandidato of estados) {
      let row = { ...basePayload, estado: estadoCandidato };

      for (let intento = 0; intento < 12; intento++) {
        const res = await supabaseClient
          .from("facturas")
          .insert([row])
          .select()
          .single();

        if (!res.error && res.data) {
          return { data: res.data, error: null };
        }

        lastError = res.error;
        const msg = String(res.error?.message || "");
        const matchCol = msg.match(/Could not find the '([^']+)' column of 'facturas'/i);

        if (matchCol && matchCol[1] && Object.prototype.hasOwnProperty.call(row, matchCol[1])) {
          const { [matchCol[1]]: _omit, ...rest } = row;
          row = rest;
          continue;
        }

        if (msg.toLowerCase().includes("check")) {
          break;
        }

        return { data: null, error: res.error };
      }
    }

    return { data: null, error: lastError };
  },

  async insertarDetalleResiliente(rowsPayload) {
    if (!rowsPayload.length) return { error: null };

    let currentRows = rowsPayload.map(r => ({ ...r }));
    for (let intento = 0; intento < 10; intento++) {
      const { error } = await supabaseClient.from("facturas_detalle").insert(currentRows);
      if (!error) return { error: null };

      const msg = String(error.message || "");
      const matchCol = msg.match(/Could not find the '([^']+)' column of 'facturas_detalle'/i);
      if (matchCol && matchCol[1] && Object.prototype.hasOwnProperty.call(currentRows[0], matchCol[1])) {
        const colName = matchCol[1];
        currentRows = currentRows.map(r => {
          const { [colName]: _omit, ...rest } = r;
          return rest;
        });
        continue;
      }

      return { error };
    }

    return { error: { message: "No se pudo insertar el detalle de la factura" } };
  },

  async ejecutarAnulacionInterna(facturaId, motivoDirecto = null) {
    const fid = parseInt(facturaId, 10);
    if (!fid) return { ok: false, message: "ID de factura inválido" };

    const fac = (AppState.facturas || []).find(f => Number(f.id) === fid);
    if (!fac) return { ok: false, message: "No se encontró la factura" };

    const estadoActual = String(fac.estado || "").trim().toUpperCase();
    if (estadoActual === "ANULADA") {
      return { ok: true, yaEstabaAnulada: true, numFac: fac.numero_factura || `FAC-${fid}` };
    }

    const totalUsd = Number(fac.total_usd || 0);
    const saldoUsd = Number(fac.saldo_pendiente_usd ?? totalUsd);
    if (estadoActual === "PAGADA" || (totalUsd > 0 && saldoUsd < totalUsd - 0.009)) {
      return { ok: false, message: "No se puede anular una factura que ya tiene cobros o pagos aplicados" };
    }

    const numFac = fac.numero_factura || `FAC-${fid}`;
    const motivo = String(motivoDirecto || "Anulación por corrección/edición de factura").trim();
    const usuarioNombre = (AppState.user && AppState.user.nombre) || "Admin/Gerente";

    const { error: updErr } = await supabaseClient
      .from("facturas")
      .update({
        estado: "ANULADA",
        saldo_pendiente_usd: 0
      })
      .eq("id", fid);

    if (updErr) {
      return { ok: false, message: `No se pudo anular la factura ${numFac}: ${updErr.message}` };
    }

    const dets = (AppState.facturasDetalle || []).filter(d => Number(d.factura_id) === fid);
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    for (const d of dets) {
      if (!d.producto_id) continue;
      const prod = prodMap[Number(d.producto_id)];
      const factor = Math.max(1, Number(prod?.unidades_por_empaque || 1));
      const undsDevolver = Number(
        d.unidades_totales ??
        (d.venta_por_unidad ? Number(d.cantidad || 0) : Number(d.cantidad || 0) * factor)
      );

      if (undsDevolver > 0 && prod) {
        const stockActual = Number(prod.stock_unidades || 0);
        const nuevoStock = stockActual + undsDevolver;

        await supabaseClient
          .from("productos")
          .update({ stock_unidades: nuevoStock })
          .eq("id", prod.id);

        prod.stock_unidades = nuevoStock;

        await supabaseClient
          .from("kardex_productos")
          .insert([{
            producto_id: prod.id,
            tipo_movimiento: "DEVOLUCION_ANULACION_FACTURA",
            referencia: numFac,
            cantidad_unidades: undsDevolver,
            stock_resultante: nuevoStock,
            costo_unitario_usd: Number(d.costo_unitario_usd ?? prod.costo_compra_usd ?? 0),
            usuario_nombre: usuarioNombre
          }]);
      }

      const cantCas = Number(d.cantidad_casilleros || 0);
      if (cantCas > 0 && d.tipo_casillero_id && fac.cliente_id) {
        await supabaseClient
          .from("movimientos_casilleros")
          .insert([{
            tipo_casillero_id: Number(d.tipo_casillero_id),
            entidad: "CLIENTE",
            cliente_id: Number(fac.cliente_id),
            factura_id: fid,
            tipo_movimiento: "DEVOLUCION_ANULACION_FACTURA",
            cantidad: cantCas,
            monto_bs: 0,
            referencia: numFac,
            usuario_nombre: usuarioNombre,
            fecha_movimiento: new Date().toISOString(),
            origen_ajuste: `ANULACION (${usuarioNombre}): ${motivo}`
          }]);
      }
    }

    fac.estado = "ANULADA";
    fac.saldo_pendiente_usd = 0;

    return { ok: true, numFac, motivo };
  },

  async anularFactura(facturaId) {
    if (!this.puedeAnularFactura()) {
      return showToast("Solo usuarios con rol Admin o Gerente pueden anular facturas", "error");
    }

    const fid = parseInt(facturaId, 10);
    if (!fid) return;

    const fac = (AppState.facturas || []).find(f => Number(f.id) === fid);
    if (!fac) {
      return showToast("No se encontró la factura", "error");
    }

    const estadoActual = String(fac.estado || "").trim().toUpperCase();
    if (estadoActual === "ANULADA") {
      return showToast("Esta factura ya está anulada", "warning");
    }

    const totalUsd = Number(fac.total_usd || 0);
    const saldoUsd = Number(fac.saldo_pendiente_usd ?? totalUsd);
    if (estadoActual === "PAGADA" || (totalUsd > 0 && saldoUsd < totalUsd - 0.009)) {
      return showToast("No se puede anular una factura que ya tiene cobros o pagos aplicados", "error");
    }

    const numFac = fac.numero_factura || `FAC-${fid}`;
    const motivoRaw = prompt(
      `Motivo para anular la factura ${numFac} (quedará ANULADA y se devolverán los productos al inventario):`,
      "Error en facturación"
    );
    if (motivoRaw === null) return;
    const motivo = String(motivoRaw || "").trim() || "Anulación administrativa";

    try {
      const res = await this.ejecutarAnulacionInterna(fid, motivo);
      if (!res.ok) {
        return showToast(res.message, "error");
      }

      if (typeof DB !== "undefined" && typeof DB.loadAll === "function") {
        await DB.loadAll();
      }

      const container = document.getElementById("module-container");
      if (container) this.render(container);

      showToast(`Factura ${numFac} anulada (${motivo}) y productos devueltos al inventario`, "success");
    } catch (err) {
      showToast(`Error al anular factura: ${err.message || err}`, "error");
    }
  },

  cargarItemsDeFacturaEnFormulario(facturaId) {
    const fid = parseInt(facturaId, 10);
    if (!fid) return;
    const fac = (AppState.facturas || []).find(f => Number(f.id) === fid);
    if (!fac) return;

    const estadoActual = String(fac.estado || "").trim().toUpperCase();
    if (estadoActual === "ANULADA") {
      return showToast("No se puede copiar una factura ya anulada", "warning");
    }

    const dets = (AppState.facturasDetalle || []).filter(d => Number(d.factura_id) === fid);
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    this.selectedPedidoId = fac.pedido_id ? Number(fac.pedido_id) : null;
    this.reemplazandoFacturaId = fid;
    this.reemplazandoNumeroFactura = fac.numero_factura || `FAC-${fid}`;

    this.items = dets.map(d => {
      const p = prodMap[Number(d.producto_id)] || {};
      const ventaPorUnidad = Boolean(d.venta_por_unidad);
      const precioUnit = Number(d.precio_unitario_usd || 0);
      return {
        producto_id: d.producto_id,
        sku: p.sku || "",
        nombre: p.nombre || d.nombre || "Producto",
        venta_por_unidad: ventaPorUnidad,
        cantidad: Number(d.cantidad || 1),
        unidades_totales: Number(d.unidades_totales || d.cantidad || 1),
        precio_lista_usd: precioUnit,
        precio_unitario_usd: precioUnit,
        costo_referencia_usd: this.getCostoReferenciaItem(p, ventaPorUnidad),
        precio_especial: false,
        editando_precio: false,
        desde_preventa: false,
        subtotal_usd: Number(d.subtotal_usd || 0),
        lleva_casillero: Boolean(d.lleva_casillero),
        tipo_casillero_id: d.tipo_casillero_id || null,
        cantidad_casilleros: Number(d.cantidad_casilleros || 0)
      };
    });

    const cliSel = document.getElementById("fac-cliente");
    if (cliSel && fac.cliente_id) cliSel.value = String(fac.cliente_id);

    const condSel = document.getElementById("fac-condicion");
    if (condSel && fac.condicion_pago) condSel.value = String(fac.condicion_pago).trim().toUpperCase();

    const obsInp = document.getElementById("fac-obs");
    if (obsInp) obsInp.value = `Corrección de ${this.reemplazandoNumeroFactura}`;

    this.actualizarBannerReemplazo();
    this.refreshTotalsAndTable();
    showToast(
      `Editando desde ${this.reemplazandoNumeroFactura}: al guardar se anulará ${this.reemplazandoNumeroFactura} y se devolverán sus productos al inventario.`,
      "info"
    );
    document.getElementById("form-facturacion")?.scrollIntoView({ behavior: "smooth", block: "start" });
  },

  actualizarBannerReemplazo() {
    const bannerEl = document.getElementById("fac-reemplazo-alerta");
    if (!bannerEl) return;

    if (this.reemplazandoFacturaId) {
      bannerEl.style.display = "block";
      bannerEl.className = "alert-box alert-warn";
      bannerEl.innerHTML = `✏️ <strong>Modo corrección de factura:</strong> Al procesar esta factura se anulará <strong>${escapeHtml(this.reemplazandoNumeroFactura || `FAC-${this.reemplazandoFacturaId}`)}</strong>, retornando sus productos al inventario antes de aplicar los nuevos descuentos. <button type="button" class="btn btn-outline btn-sm" style="margin-left:8px;" onclick="FacturacionModule.cancelarModoReemplazo()">Cancelar reemplazo</button>`;
    } else {
      bannerEl.style.display = "none";
      bannerEl.innerHTML = "";
    }
  },

  cancelarModoReemplazo() {
    this.reemplazandoFacturaId = null;
    this.reemplazandoNumeroFactura = "";
    this.actualizarBannerReemplazo();
  },

  getPrecioProducto(prod, cliente, ventaPorUnidad = false) {
    if (!prod) return 0;
    const tipo = (cliente && cliente.tipo_cliente) || "normal";
    let precioEmpaque = Number(prod.precio_normal_usd || 0);
    if (tipo === "mayorista" && Number(prod.precio_mayorista_usd || 0) > 0) {
      precioEmpaque = Number(prod.precio_mayorista_usd);
    } else if (tipo === "distribuidor" && Number(prod.precio_distribuidor_usd || 0) > 0) {
      precioEmpaque = Number(prod.precio_distribuidor_usd);
    }

    if (ventaPorUnidad) {
      if (Number(prod.precio_unidad_usd || 0) > 0) {
        return Number(prod.precio_unidad_usd);
      }
      const factor = Math.max(1, Number(prod.unidades_por_empaque || 1));
      return precioEmpaque / factor;
    }
    return precioEmpaque;
  },

  habilitarEdicionPrecio(idx) {
    if (!this.puedeEditarPrecioFactura()) {
      return showToast("Solo usuarios con rol Admin pueden editar precios", "error");
    }
    const item = this.items[idx];
    if (!item) return;
    item.editando_precio = true;
    this.refreshTotalsAndTable();

    setTimeout(() => {
      const inp = document.getElementById(`inp-precio-item-${idx}`);
      if (inp) {
        inp.focus();
        inp.select();
      }
    }, 20);
  },

  actualizarPrecioItem(idx, nuevoValor, cerrarEdicion = false) {
    if (!this.puedeEditarPrecioFactura()) {
      return showToast("Solo usuarios con rol Admin pueden otorgar precios especiales", "error");
    }
    const item = this.items[idx];
    if (!item) return;

    const precio = Math.max(0, parseFloat(nuevoValor) || 0);
    const precioBase = Number(item.precio_lista_usd ?? item.precio_unitario_usd ?? 0);

    item.precio_unitario_usd = precio;
    item.subtotal_usd = Number(item.cantidad || 0) * precio;
    item.precio_especial = Math.abs(precio - precioBase) > 0.00009;
    if (cerrarEdicion) item.editando_precio = false;

    const costoRef = Number(item.costo_referencia_usd || 0);
    if (costoRef > 0 && precio < costoRef) {
      showToast(`Aviso: precio (${fmtUSD(precio)}) por debajo del costo (${fmtUSD(costoRef)})`, "warning");
    }

    this.refreshTotalsAndTable();
  },

  restaurarPrecioItem(idx) {
    const item = this.items[idx];
    if (!item) return;
    const precioBase = Number(item.precio_lista_usd ?? item.precio_unitario_usd ?? 0);
    item.precio_unitario_usd = precioBase;
    item.subtotal_usd = Number(item.cantidad || 0) * precioBase;
    item.precio_especial = false;
    item.editando_precio = false;
    this.refreshTotalsAndTable();
  },

  recalcularPreciosSegunCliente() {
    if (this.selectedPedidoId || this.reemplazandoFacturaId) return;
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(document.getElementById("fac-cliente")?.value));
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    let huboCambio = false;

    for (const it of this.items) {
      if (!it.producto_id || it.desde_preventa) continue;
      const prod = prodMap[Number(it.producto_id)];
      if (!prod) continue;
      const nuevoPrecioLista = this.getPrecioProducto(prod, cli, Boolean(it.venta_por_unidad));
      it.precio_lista_usd = nuevoPrecioLista;
      if (!it.precio_especial) {
        it.precio_unitario_usd = nuevoPrecioLista;
        it.subtotal_usd = Number(it.cantidad || 0) * nuevoPrecioLista;
        huboCambio = true;
      }
    }

    if (huboCambio) this.refreshTotalsAndTable();
  },

  async eliminarPedidoPendiente(pedidoId) {
    const pid = parseInt(pedidoId, 10);
    if (!pid) return;

    const ped = (AppState.pedidos || []).find(p => Number(p.id) === pid);
    const etiqueta = ped ? (ped.numero_pedido || `PED-${pid}`) : `Pedido #${pid}`;

    if (!confirm(`¿Seguro que deseas eliminar el pedido ${etiqueta}?`)) {
      return;
    }

    try {
      await supabaseClient.from("pedidos_detalle").delete().eq("pedido_id", pid);

      const { error } = await supabaseClient.from("pedidos").delete().eq("id", pid);
      if (error) {
        const { error: updErr } = await supabaseClient
          .from("pedidos")
          .update({ estado: "ANULADO" })
          .eq("id", pid);
        if (updErr) {
          return showToast(`No se pudo eliminar ${etiqueta}: ${error.message}`, "error");
        }
      }

      AppState.pedidos = (AppState.pedidos || []).filter(p => Number(p.id) !== pid);
      AppState.pedidosDetalle = (AppState.pedidosDetalle || []).filter(d => Number(d.pedido_id) !== pid);

      if (Number(this.selectedPedidoId) === pid) {
        this.selectedPedidoId = null;
        this.items = [];
      }

      if (typeof DB !== "undefined" && typeof DB.loadAll === "function") {
        await DB.loadAll();
      }

      const container = document.getElementById("module-container");
      if (container) this.render(container);

      showToast(`Pedido ${etiqueta} eliminado`, "success");
    } catch (err) {
      showToast(`Error al eliminar pedido: ${err.message || err}`, "error");
    }
  },

  hasActiveFacturasSearch() {
    const q = (document.getElementById("flt-fac-buscar")?.value || "").trim();
    const est = document.getElementById("flt-fac-est")?.value || "";
    const desde = document.getElementById("flt-fac-desde")?.value || "";
    const hasta = document.getElementById("flt-fac-hasta")?.value || "";
    return Boolean(q || est || desde || hasta);
  },

  updateFacturasCaption() {
    const capEl = document.getElementById("flt-fac-caption");
    if (!capEl) return;
    if (this.hasActiveFacturasSearch()) {
      capEl.textContent = "Resultados de búsqueda avanzada";
    } else {
      capEl.textContent = `Facturas de hoy (${this.formatFechaCorta(this.getLocalDateISO())})`;
    }
  },

  getFilteredFacturas() {
    const q = (document.getElementById("flt-fac-buscar")?.value || "").trim().toLowerCase();
    const est = (document.getElementById("flt-fac-est")?.value || "").trim().toUpperCase();
    const desde = document.getElementById("flt-fac-desde")?.value || "";
    const hasta = document.getElementById("flt-fac-hasta")?.value || "";
    const hasSearch = Boolean(q || est || desde || hasta);
    const hoyISO = this.getLocalDateISO();
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));

    return (AppState.facturas || []).filter(f => {
      const fDate = this.getFacturaFechaISO(f);
      const estActual = String(f.estado || "PENDIENTE").trim().toUpperCase();

      if (!hasSearch) {
        return fDate === hoyISO;
      }

      if (est && estActual !== est) return false;
      if (desde && (!fDate || fDate < desde)) return false;
      if (hasta && (!fDate || fDate > hasta)) return false;

      if (q) {
        const numFac = String(f.numero_factura || f.id || "").toLowerCase();
        const cli = cliMap[Number(f.cliente_id)];
        const cliNom = String(cli?.razon_social || f.cliente_nombre || "").toLowerCase();
        const cliRif = String(cli?.rif_cedula || "").toLowerCase();
        const vendNom = String(this.getFacturaVendedorNombre(f, cli) || "").toLowerCase();
        if (!numFac.includes(q) && !cliNom.includes(q) && !cliRif.includes(q) && !vendNom.includes(q)) {
          return false;
        }
      }

      return true;
    });
  },

  renderFacturasRows(facturasList) {
    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));
    const isDefaultToday = !this.hasActiveFacturasSearch();
    const puedeAnular = this.puedeAnularFactura();

    const ordenadas = [...(facturasList || [])].sort((a, b) => {
      const da = new Date(a.created_at || a.fecha_creacion || a.fecha_emision || 0).getTime();
      const db = new Date(b.created_at || b.fecha_creacion || b.fecha_emision || 0).getTime();
      return db - da || Number(b.id || 0) - Number(a.id || 0);
    });

    const rowsToShow = isDefaultToday ? ordenadas : ordenadas.slice(0, 50);

    if (!rowsToShow.length) {
      const msg = isDefaultToday
        ? "No hay facturas emitidas hoy. Usa el buscador o los filtros para consultar facturas de otros días."
        : "No hay facturas que coincidan con la búsqueda.";
      return `<tr><td colspan="9" class="text-center muted">${msg}</td></tr>`;
    }

    return rowsToShow.map(f => {
      const cli = cliMap[Number(f.cliente_id)];
      const estado = String(f.estado || "PENDIENTE").trim().toUpperCase();
      const vendedorNombre = this.getFacturaVendedorNombre(f, cli);
      const totalUsd = Number(f.total_usd || 0);
      const saldoUsd = Number(f.saldo_pendiente_usd ?? totalUsd);
      const esAnulable = puedeAnular && estado !== "ANULADA" && estado !== "PAGADA";

      return `
        <tr style="${estado === "ANULADA" ? "opacity:0.72;" : ""}">
          <td><strong>${escapeHtml(f.numero_factura || f.id)}</strong></td>
          <td>
            <div>${escapeHtml(cli ? cli.razon_social : "Cliente #" + f.cliente_id)}</div>
            <div style="font-size:0.72rem; color:#64748b; margin-top:1px;">
              Vendedor: <strong>${escapeHtml(vendedorNombre)}</strong>
            </div>
          </td>
          <td>${fmtFecha(f.fecha_emision)}</td>
          <td>${escapeHtml(this.getVencimientoDisplay(f, cli))}</td>
          <td>${escapeHtml(f.condicion_pago || "-")}</td>
          <td><strong>${fmtUSD(totalUsd)}</strong></td>
          <td>${fmtUSD(saldoUsd)}</td>
          <td><span class="badge ${estado === "PAGADA" ? "badge-success" : (estado === "ANULADA" ? "badge-danger" : "badge-warning")}">${escapeHtml(estado || "PENDIENTE")}</span></td>
          <td class="actions-cell">
            <button type="button" class="btn btn-primary btn-sm" onclick="FacturacionModule.imprimirFactura(${f.id}, false)">🖨️ 2 Copias</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="ClientesModule && ClientesModule.viewFacturaDetalle && ClientesModule.viewFacturaDetalle(${f.id})">Ver</button>
            ${esAnulable
              ? `
                <button type="button" class="btn btn-outline btn-sm" title="Cargar ítems al formulario para corregir y reemplazar factura" onclick="FacturacionModule.cargarItemsDeFacturaEnFormulario(${f.id})">✏️ Copiar</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="FacturacionModule.anularFactura(${f.id})">Anular</button>
              `
              : ""}
          </td>
        </tr>
      `;
    }).join("");
  },

  bindFacturasHistorialEvents() {
    const refreshRows = () => {
      this.updateFacturasCaption();
      const tbody = document.getElementById("tbody-facturas-emitidas");
      if (!tbody) return;
      tbody.innerHTML = this.renderFacturasRows(this.getFilteredFacturas());
    };

    ["flt-fac-buscar", "flt-fac-est", "flt-fac-desde", "flt-fac-hasta"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", refreshRows);
      el.addEventListener("change", refreshRows);
    });

    document.getElementById("btn-flt-fac-hoy")?.addEventListener("click", () => {
      const buscarEl = document.getElementById("flt-fac-buscar");
      const estEl = document.getElementById("flt-fac-est");
      const desdeEl = document.getElementById("flt-fac-desde");
      const hastaEl = document.getElementById("flt-fac-hasta");
      if (buscarEl) buscarEl.value = "";
      if (estEl) estEl.value = "";
      if (desdeEl) desdeEl.value = "";
      if (hastaEl) hastaEl.value = "";
      refreshRows();
    });
  },

  render(container) {
    const tasaActual = Number(AppState.tasaActual || 1);
    const hoyLocal = this.getLocalDateISO();
    const pendientes = this.getPedidosPendientes();
    const facturasActivas = (AppState.facturas || []).filter(f => String(f.estado || "").trim().toUpperCase() !== "ANULADA");
    const totalFacturadoUsd = facturasActivas.reduce((acc, f) => acc + Number(f.total_usd || 0), 0);
    const saldoPorCobrarUsd = facturasActivas.reduce((acc, f) => acc + Number(f.saldo_pendiente_usd ?? f.total_usd ?? 0), 0);
    const esAdminPrecio = this.puedeEditarPrecioFactura();
    this.prodDropdownOpen = false;

    const cliMap = Object.fromEntries((AppState.clientes || []).map(c => [Number(c.id), c]));
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const facturasHoy = this.getFilteredFacturas();

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Pedidos por Facturar</div>
          <div class="kpi-value">${pendientes.length}</div>
          <div class="kpi-sub">Listos para convertir en factura</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Facturado ($)</div>
          <div class="kpi-value">${fmtUSD(totalFacturadoUsd)}</div>
          <div class="kpi-sub">${fmtBs(totalFacturadoUsd * tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Saldo por Cobrar ($)</div>
          <div class="kpi-value" style="color:var(--danger);">${fmtUSD(saldoPorCobrarUsd)}</div>
          <div class="kpi-sub">${facturasActivas.length} facturas emitidas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tasa del Día</div>
          <div class="kpi-value">${fmtTasa(tasaActual)}</div>
          <div class="kpi-sub">Referencia cambiaria</div>
        </div>
      </div>

      ${pendientes.length ? `
        <div class="card" style="border-left:4px solid var(--accent);">
          <div class="card-header">
            <h3>Pedidos Pendientes por Facturar (${pendientes.length})</h3>
            <span class="muted">Haz clic en "Cargar en Factura" para tomar un pedido de preventa</span>
          </div>
          <div class="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>N° Pedido</th>
                  <th>Cliente / Vendedor / Hora</th>
                  <th>Fecha</th>
                  <th>Condición</th>
                  <th>Total $</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                ${pendientes.map(p => {
                  const cli = cliMap[Number(p.cliente_id)];
                  const isSel = Number(this.selectedPedidoId) === Number(p.id);
                  const totalPed = this.getTotalPedido(p);
                  const fechaPed = this.getFechaPedido(p);
                  const vendedorNombre = this.getPedidoVendedorNombre(p, cli);
                  const horaStr = this.formatPedidoHora(p);
                  const metaSubline = horaStr
                    ? `Vendedor: <strong>${escapeHtml(vendedorNombre)}</strong> · Hora: <strong>${escapeHtml(horaStr)}</strong>`
                    : `Vendedor: <strong>${escapeHtml(vendedorNombre)}</strong>`;

                  return `
                    <tr style="${isSel ? "background:#eff6ff;" : ""}">
                      <td><strong>${escapeHtml(p.numero_pedido || "PED-" + p.id)}</strong></td>
                      <td>
                        <div>${escapeHtml(cli ? cli.razon_social : "Cliente #" + p.cliente_id)}</div>
                        <div style="font-size:0.72rem; color:#64748b; margin-top:1px;">
                          ${metaSubline}
                        </div>
                      </td>
                      <td>${escapeHtml(fechaPed)}</td>
                      <td>${escapeHtml(p.condicion_pago || "-")}</td>
                      <td><strong>${fmtUSD(totalPed)}</strong></td>
                      <td><span class="badge badge-warning">${escapeHtml(p.estado || "PENDIENTE")}</span></td>
                      <td class="actions-cell">
                        <button type="button" class="btn ${isSel ? "btn-success" : "btn-primary"} btn-sm" onclick="FacturacionModule.seleccionarPedido(${p.id})">
                          ${isSel ? "✓ Cargado" : "Cargar en Factura"}
                        </button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="FacturacionModule.eliminarPedidoPendiente(${p.id})">
                          🗑 Eliminar
                        </button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <h3>Procesar Nueva Factura</h3>
          ${esAdminPrecio ? `<span class="badge badge-info">✏️ Ajuste manual de precios disponible (Admin)</span>` : ""}
        </div>

        <div id="fac-reemplazo-alerta" class="alert-box alert-warn" style="display:none;"></div>

        <form id="form-facturacion">
          <div class="grid-4">
            <div class="form-group">
              <label for="fac-pedido">Cargar desde Pedido (Opcional)</label>
              <select id="fac-pedido">
                <option value="">-- Venta / Facturación directa --</option>
                ${pendientes.map(p => {
                  const cli = cliMap[Number(p.cliente_id)];
                  const totalPed = this.getTotalPedido(p);
                  return `<option value="${p.id}" ${Number(this.selectedPedidoId) === Number(p.id) ? "selected" : ""}>
                    ${escapeHtml(p.numero_pedido || "PED-" + p.id)} — ${escapeHtml(cli ? cli.razon_social : "Cliente #" + p.cliente_id)} (${fmtUSD(totalPed)})
                  </option>`;
                }).join("")}
              </select>
            </div>

            <div class="form-group">
              <label for="fac-cliente">Cliente</label>
              <select id="fac-cliente" required>
                <option value="">Seleccione un cliente...</option>
                ${(AppState.clientes || []).map(c => `
                  <option value="${c.id}">${escapeHtml(c.razon_social)} (${escapeHtml(c.rif_cedula || "")})</option>
                `).join("")}
              </select>
            </div>

            <div class="form-group">
              <label for="fac-numero">N° Factura</label>
              <input type="text" id="fac-numero" value="${escapeHtml(this.getNextNumeroFactura())}" required />
            </div>

            <div class="form-group">
              <label for="fac-condicion">Condición de Pago</label>
              <select id="fac-condicion">
                <option value="CONTADO">Contado</option>
                <option value="CREDITO">Crédito</option>
              </select>
            </div>
          </div>

          <div id="fac-limite-alerta" class="alert-box alert-info" style="display:none;"></div>

          <div class="grid-3">
            <div class="form-group">
              <label for="fac-fecha">Fecha de Emisión</label>
              <input type="date" id="fac-fecha" value="${hoyLocal}" required />
            </div>

            <div class="form-group">
              <label for="fac-vence">Fecha de Vencimiento</label>
              <input type="date" id="fac-vence" value="${hoyLocal}" required />
            </div>

            <div class="form-group">
              <label for="fac-tasa">Tasa de Cambio (Bs. / USD)</label>
              <input type="number" step="0.0001" min="0.0001" id="fac-tasa" value="${tasaActual}" required />
            </div>
          </div>

          <div class="grid-4" style="background:var(--bg-subtle); padding:12px; border-radius:8px; border:1px solid var(--border); margin-bottom:14px;">
            <div class="form-group" style="position:relative;">
              <label for="fac-prod-input">Producto (Nombre o SKU)</label>
              <input type="hidden" id="fac-prod-sel" value="" />
              <div style="position:relative; display:flex; align-items:center;">
                <input
                  type="text"
                  id="fac-prod-input"
                  placeholder="Buscar producto por nombre o SKU..."
                  autocomplete="off"
                  style="width:100%; padding-right:30px;"
                />
                <button
                  type="button"
                  id="btn-fac-prod-toggle"
                  aria-label="Desplegar productos"
                  style="position:absolute; right:6px; border:none; background:transparent; color:#64748b; font-size:0.85rem; font-weight:700; cursor:pointer; padding:2px 6px;"
                >▾</button>
              </div>
              <div
                id="fac-prod-dropdown"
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
                  max-height:240px;
                  overflow-y:auto;
                  z-index:60;
                "
              ></div>
            </div>

            <div class="form-group">
              <label for="fac-cant-sel">Cantidad</label>
              <input type="number" step="1" min="1" id="fac-cant-sel" value="1" />
            </div>

            <div class="form-group">
              <label for="fac-modalidad-sel">Modalidad</label>
              <select id="fac-modalidad-sel">
                <option value="empaque">Empaque / Bulto / Caja</option>
                <option value="unidad">Unidad suelta</option>
              </select>
            </div>

            <div class="form-group" style="display:flex; align-items:flex-end;">
              <button type="button" class="btn btn-accent full-width" id="btn-add-fac-item">+ Agregar Ítem</button>
            </div>
          </div>

          <div class="table-responsive" style="margin-bottom:14px;">
            <table>
              <thead>
                <tr>
                  <th>Producto (SKU)</th>
                  <th>Modalidad</th>
                  <th>Cant.</th>
                  <th>Unidades</th>
                  <th>Precio $</th>
                  <th>Casilleros</th>
                  <th>Subtotal $</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody id="tbody-fac-items">
                ${this.renderItemsRows(prodMap)}
              </tbody>
            </table>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label for="fac-obs">Observaciones</label>
              <input type="text" id="fac-obs" placeholder="Observaciones de entrega, despacho o cobranza..." />
            </div>

            <div class="alert-box alert-info" style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <div>
                <strong>TOTAL FACTURA:</strong>
                <span id="fac-total-usd" style="font-size:1.1rem; font-weight:800; margin-left:6px;">${fmtUSD(this.getTotalUsd())}</span>
              </div>
              <div>
                <strong>EQUIVALENTE:</strong>
                <span id="fac-total-bs" style="font-size:1.05rem; font-weight:700; margin-left:6px;">${fmtBs(this.getTotalUsd() * tasaActual)}</span>
              </div>
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary" id="btn-procesar-factura">🧾 Procesar e Imprimir Factura (2 Copias en 1 Hoja)</button>
            <button type="button" class="btn btn-outline" id="btn-limpiar-fac">Limpiar Formulario</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <h3>Facturas Emitidas</h3>
          <div style="display:flex; align-items:center; gap:8px;">
            <span id="flt-fac-caption" class="muted" style="font-size:0.82rem;">Facturas de hoy (${this.formatFechaCorta(hoyLocal)})</span>
            <button type="button" class="btn btn-outline btn-sm" id="btn-flt-fac-hoy">Solo hoy</button>
          </div>
        </div>

        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label for="flt-fac-buscar">Buscar N° Factura, Cliente o Vendedor</label>
            <input type="text" id="flt-fac-buscar" placeholder="Ej: FAC-000019, cliente o vendedor..." />
          </div>

          <div class="form-group">
            <label for="flt-fac-est">Estado</label>
            <select id="flt-fac-est">
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="PAGADA">Pagada</option>
              <option value="ANULADA">Anulada</option>
            </select>
          </div>

          <div class="form-group">
            <label for="flt-fac-desde">Fecha Desde</label>
            <input type="date" id="flt-fac-desde" title="Fecha desde" />
          </div>

          <div class="form-group">
            <label for="flt-fac-hasta">Fecha Hasta</label>
            <input type="date" id="flt-fac-hasta" title="Fecha hasta" />
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>N° Factura</th>
                <th>Cliente</th>
                <th>Emisión</th>
                <th>Vencimiento</th>
                <th>Condición</th>
                <th>Total $</th>
                <th>Saldo $</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tbody-facturas-emitidas">
              ${this.renderFacturasRows(facturasHoy)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents();
    this.bindFacturasHistorialEvents();
    this.actualizarBannerReemplazo();
    if (this.selectedPedidoId && !this.reemplazandoFacturaId) {
      const selPedido = document.getElementById("fac-pedido");
      if (selPedido) selPedido.value = String(this.selectedPedidoId);
      this.cargarDesdePedido(this.selectedPedidoId);
    } else {
      this.updateLimiteAlerta();
    }
  },

  seleccionarPedido(pedidoId) {
    this.reemplazandoFacturaId = null;
    this.reemplazandoNumeroFactura = "";
    this.actualizarBannerReemplazo();
    this.selectedPedidoId = pedidoId ? parseInt(pedidoId, 10) : null;
    const selPedido = document.getElementById("fac-pedido");
    if (selPedido) selPedido.value = this.selectedPedidoId ? String(this.selectedPedidoId) : "";
    this.cargarDesdePedido(this.selectedPedidoId);
    document.getElementById("form-facturacion")?.scrollIntoView({ behavior: "smooth", block: "start" });
  },

  getTotalUsd() {
    return (this.items || []).reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0);
  },

  updateLimiteAlerta() {
    const alertaEl = document.getElementById("fac-limite-alerta");
    if (!alertaEl) return;

    const clienteId = parseInt(document.getElementById("fac-cliente")?.value, 10);
    if (!clienteId) {
      alertaEl.style.display = "none";
      alertaEl.textContent = "";
      return;
    }

    const cli = (AppState.clientes || []).find(c => Number(c.id) === clienteId);
    const limiteUsd = this.getLimiteCreditoCliente(cli);
    if (limiteUsd <= 0) {
      alertaEl.style.display = "none";
      return;
    }

    const saldoActualUsd = this.getSaldoActualCliente(clienteId, this.reemplazandoFacturaId);
    const disponibleUsd = Math.max(0, limiteUsd - saldoActualUsd);
    const totalUsd = this.getTotalUsd();
    const check = this.validarLimiteCredito(clienteId, totalUsd, this.reemplazandoFacturaId);

    alertaEl.style.display = "block";
    if (!check.ok) {
      alertaEl.className = "alert-box alert-warn";
      alertaEl.innerHTML = `⛔ <strong>Límite excedido:</strong> ${escapeHtml(cli.razon_social)} tiene límite de <strong>${fmtUSD(limiteUsd)}</strong>, saldo actual de <strong>${fmtUSD(saldoActualUsd)}</strong> y disponible de <strong>${fmtUSD(disponibleUsd)}</strong>. La factura de <strong>${fmtUSD(totalUsd)}</strong> excede por <strong>${fmtUSD(check.excesoUsd)}</strong>.`;
    } else {
      alertaEl.className = "alert-box alert-info";
      alertaEl.innerHTML = `💳 <strong>Límite de crédito:</strong> ${fmtUSD(limiteUsd)} • <strong>Saldo actual:</strong> ${fmtUSD(saldoActualUsd)} • <strong>Disponible:</strong> <strong>${fmtUSD(disponibleUsd)}</strong>`;
    }
  },

  renderItemsRows(prodMap = null) {
    const map = prodMap || Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const esAdminPrecio = this.puedeEditarPrecioFactura();

    if (!this.items || !this.items.length) {
      return `<tr><td colspan="8" class="text-center muted">Agregue productos o seleccione un pedido para facturar.</td></tr>`;
    }

    return this.items.map((it, idx) => {
      const p = map[Number(it.producto_id)] || {};
      const precioActual = Number(it.precio_unitario_usd || 0);
      const precioLista = Number(it.precio_lista_usd ?? precioActual);
      const costoRef = Number(it.costo_referencia_usd ?? this.getCostoReferenciaItem(p, Boolean(it.venta_por_unidad)));
      const esEspecial = Boolean(it.precio_especial) || Math.abs(precioActual - precioLista) > 0.00009;
      const bajoCosto = costoRef > 0 && precioActual < costoRef;
      const editando = esAdminPrecio && Boolean(it.editando_precio);

      let celdaPrecio = "";
      if (editando) {
        celdaPrecio = `
          <div style="display:flex; align-items:center; gap:4px;">
            <input
              id="inp-precio-item-${idx}"
              type="number"
              step="0.0001"
              min="0"
              value="${precioActual}"
              onchange="FacturacionModule.actualizarPrecioItem(${idx}, this.value, true)"
              onkeydown="if(event.key==='Enter'){ event.preventDefault(); FacturacionModule.actualizarPrecioItem(${idx}, this.value, true); }"
              style="width:94px; padding:4px 6px; border:1px solid ${bajoCosto ? "#ef4444" : "#2563eb"}; border-radius:4px; font-weight:700; text-align:right; background:${bajoCosto ? "#fef2f2" : "#eff6ff"};"
            />
            <button type="button" class="btn btn-primary btn-sm" style="padding:2px 6px;" title="Confirmar precio" onclick="FacturacionModule.actualizarPrecioItem(${idx}, document.getElementById('inp-precio-item-${idx}').value, true)">✓</button>
          </div>
        `;
      } else {
        celdaPrecio = `
          <div style="display:flex; align-items:center; gap:6px;">
            <strong style="color:${esEspecial ? (bajoCosto ? "#dc2626" : "#1d4ed8") : "inherit"};">${fmtUSD(precioActual)}</strong>
            ${esAdminPrecio
              ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px; font-size:0.75rem;" title="Editar precio manualmente (Admin)" onclick="FacturacionModule.habilitarEdicionPrecio(${idx})">✏️</button>`
              : ""}
            ${esAdminPrecio && esEspecial
              ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px; font-size:0.75rem;" title="Restaurar precio original (${fmtUSD(precioLista)})" onclick="FacturacionModule.restaurarPrecioItem(${idx})">↺</button>`
              : ""}
          </div>
          ${esEspecial
            ? `<div style="font-size:0.7rem; color:${bajoCosto ? "#dc2626" : "#1d4ed8"};">Especial (Orig: ${fmtUSD(precioLista)})</div>`
            : (it.desde_preventa ? `<div style="font-size:0.68rem; color:#64748b;">Precio preventa</div>` : "")}
        `;
      }

      return `
        <tr>
          <td><strong>${escapeHtml(p.sku || "")}</strong> — ${escapeHtml(p.nombre || it.nombre || "Producto")}</td>
          <td>${it.venta_por_unidad ? "Unidad" : escapeHtml(p.presentacion || "Empaque")}</td>
          <td>${Number(it.cantidad || 0)}</td>
          <td>${Number(it.unidades_totales || 0)} und</td>
          <td>${celdaPrecio}</td>
          <td>${Number(it.cantidad_casilleros || 0)}</td>
          <td><strong>${fmtUSD(it.subtotal_usd || 0)}</strong></td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" onclick="FacturacionModule.removeItem(${idx})">✕</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  refreshTotalsAndTable() {
    const tbody = document.getElementById("tbody-fac-items");
    if (tbody) tbody.innerHTML = this.renderItemsRows();

    const tasa = parseFloat(document.getElementById("fac-tasa")?.value) || Number(AppState.tasaActual || 1);
    const totalUsd = this.getTotalUsd();
    const elUsd = document.getElementById("fac-total-usd");
    const elBs = document.getElementById("fac-total-bs");
    if (elUsd) elUsd.textContent = fmtUSD(totalUsd);
    if (elBs) elBs.textContent = fmtBs(totalUsd * tasa);

    this.updateLimiteAlerta();
  },

  removeItem(idx) {
    this.items.splice(idx, 1);
    this.refreshTotalsAndTable();
  },

  cargarDesdePedido(pedidoId) {
    this.selectedPedidoId = pedidoId ? parseInt(pedidoId, 10) : null;
    const inpFecha = document.getElementById("fac-fecha");
    const inpVence = document.getElementById("fac-vence");
    const hoyLocal = this.getLocalDateISO();

    if (!this.selectedPedidoId) {
      this.items = [];
      if (inpFecha && !inpFecha.value) inpFecha.value = hoyLocal;
      if (inpVence && inpFecha) {
        const condActual = document.getElementById("fac-condicion")?.value || "CONTADO";
        const cliActual = (AppState.clientes || []).find(c => Number(c.id) === Number(document.getElementById("fac-cliente")?.value));
        inpVence.value = this.calcularFechaVencimientoFactura(inpFecha.value, condActual, cliActual, null);
      }
      this.refreshTotalsAndTable();
      return;
    }

    const ped = (AppState.pedidos || []).find(p => Number(p.id) === this.selectedPedidoId);
    if (!ped) return;

    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(ped.cliente_id)) || null;
    const cliSelect = document.getElementById("fac-cliente");
    if (cliSelect && ped.cliente_id) cliSelect.value = String(ped.cliente_id);

    const condSelect = document.getElementById("fac-condicion");
    const condValor = ped.condicion_pago
      ? String(ped.condicion_pago).trim().toUpperCase()
      : (this.getDiasCreditoCliente(cli, ped) > 0 ? "CREDITO" : "CONTADO");
    if (condSelect) condSelect.value = condValor;

    const fechaEmisionCalc = hoyLocal;
    if (inpFecha) inpFecha.value = fechaEmisionCalc;
    if (inpVence) {
      inpVence.value = this.calcularFechaVencimientoFactura(fechaEmisionCalc, condValor, cli, ped);
    }

    const obsInput = document.getElementById("fac-obs");
    if (obsInput && ped.observaciones) obsInput.value = ped.observaciones;

    const dets = (AppState.pedidosDetalle || []).filter(d => Number(d.pedido_id) === this.selectedPedidoId);
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));

    if (dets.length) {
      this.items = dets.map(d => {
        const p = prodMap[Number(d.producto_id)] || {};
        const factor = Math.max(1, Number(p.unidades_por_empaque || 1));
        const ventaPorUnidad = Boolean(d.venta_por_unidad);
        const cant = Number(d.cantidad || 1);
        const unds = Number(d.unidades_totales || (ventaPorUnidad ? cant : cant * factor));

        let precioUnit = Number(
          d.precio_unitario_usd ??
          d.precio_usd ??
          d.precio ??
          (cant > 0 && Number(d.subtotal_usd || 0) > 0 ? Number(d.subtotal_usd) / cant : 0)
        );

        if (!precioUnit || precioUnit <= 0) {
          precioUnit = this.getPrecioProducto(p, cli, ventaPorUnidad);
        }

        const subtotal = Number(d.subtotal_usd || 0) > 0 ? Number(d.subtotal_usd) : (cant * precioUnit);
        const llevaCas = Boolean(p.lleva_casillero ?? d.lleva_casillero);
        const cantCas = llevaCas && !ventaPorUnidad ? Number(d.cantidad_casilleros || cant) : 0;
        const costoRef = this.getCostoReferenciaItem(p, ventaPorUnidad);

        return {
          producto_id: d.producto_id,
          sku: p.sku || "",
          nombre: p.nombre || d.producto_nombre || "Producto",
          venta_por_unidad: ventaPorUnidad,
          cantidad: cant,
          unidades_totales: unds,
          precio_lista_usd: precioUnit,
          precio_unitario_usd: precioUnit,
          costo_referencia_usd: costoRef,
          precio_especial: false,
          editando_precio: false,
          desde_preventa: true,
          subtotal_usd: subtotal,
          lleva_casillero: llevaCas,
          tipo_casillero_id: p.tipo_casillero_id || d.tipo_casillero_id || null,
          cantidad_casilleros: cantCas
        };
      });
    } else if (this.getTotalPedido(ped) > 0) {
      const totPed = this.getTotalPedido(ped);
      this.items = [{
        producto_id: null,
        sku: "",
        nombre: `Pedido ${ped.numero_pedido || "PED-" + ped.id}`,
        venta_por_unidad: false,
        cantidad: 1,
        unidades_totales: 1,
        precio_lista_usd: totPed,
        precio_unitario_usd: totPed,
        costo_referencia_usd: 0,
        precio_especial: false,
        editando_precio: false,
        desde_preventa: true,
        subtotal_usd: totPed,
        lleva_casillero: false,
        tipo_casillero_id: null,
        cantidad_casilleros: 0
      }];
    } else {
      this.items = [];
    }

    this.refreshTotalsAndTable();
  },

  bindEvents() {
    const selPedido = document.getElementById("fac-pedido");
    const selCliente = document.getElementById("fac-cliente");
    const inpTasa = document.getElementById("fac-tasa");
    const inpFecha = document.getElementById("fac-fecha");
    const inpVence = document.getElementById("fac-vence");
    const selCond = document.getElementById("fac-condicion");
    const hiddenProd = document.getElementById("fac-prod-sel");
    const prodInp = document.getElementById("fac-prod-input");
    const prodToggle = document.getElementById("btn-fac-prod-toggle");
    const prodDropdown = document.getElementById("fac-prod-dropdown");

    const syncVencimiento = () => {
      const cond = selCond?.value || "CONTADO";
      const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(selCliente?.value));
      const ped = this.selectedPedidoId
        ? (AppState.pedidos || []).find(p => Number(p.id) === Number(this.selectedPedidoId))
        : null;
      const fechaEmision = this.getLocalDateISO(inpFecha?.value) || this.getLocalDateISO();
      if (inpFecha && !inpFecha.value) inpFecha.value = fechaEmision;
      if (inpVence) {
        inpVence.value = this.calcularFechaVencimientoFactura(fechaEmision, cond, cli, ped);
      }
    };

    selPedido?.addEventListener("change", (e) => {
      this.reemplazandoFacturaId = null;
      this.reemplazandoNumeroFactura = "";
      this.actualizarBannerReemplazo();
      this.cargarDesdePedido(e.target.value);
    });

    selCliente?.addEventListener("change", () => {
      const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(selCliente?.value));
      if (!this.selectedPedidoId && !this.reemplazandoFacturaId && selCond && cli) {
        selCond.value = this.getDiasCreditoCliente(cli, null) > 0 ? "CREDITO" : "CONTADO";
      }
      syncVencimiento();
      this.recalcularPreciosSegunCliente();
      this.updateLimiteAlerta();
    });
    selCond?.addEventListener("change", syncVencimiento);
    inpFecha?.addEventListener("change", syncVencimiento);
    syncVencimiento();
    inpTasa?.addEventListener("input", () => this.refreshTotalsAndTable());

    prodInp?.addEventListener("focus", () => {
      this.toggleProductoDropdown(true);
    });

    prodInp?.addEventListener("input", () => {
      this.onProductoInputTyping(prodInp.value);
    });

    prodInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const matches = this.getFilteredProductos(prodInp.value);
        if (matches.length === 1) {
          e.preventDefault();
          this.seleccionarProductoDesdeCombo(matches[0].id);
        }
      } else if (e.key === "Escape") {
        this.toggleProductoDropdown(false);
      }
    });

    prodToggle?.addEventListener("click", () => {
      this.toggleProductoDropdown();
      if (this.prodDropdownOpen) prodInp?.focus();
    });

    document.addEventListener("click", (e) => {
      if (!prodDropdown || !prodInp) return;
      const clickedInside =
        prodDropdown.contains(e.target) ||
        prodInp.contains(e.target) ||
        (prodToggle && prodToggle.contains(e.target));
      if (!clickedInside && this.prodDropdownOpen) {
        this.toggleProductoDropdown(false);
      }
    });

    document.getElementById("btn-add-fac-item")?.addEventListener("click", () => {
      let prodId = parseInt(hiddenProd?.value || "0", 10);

      if (!prodId && prodInp && prodInp.value.trim()) {
        const matches = this.getFilteredProductos(prodInp.value.trim());
        if (matches.length === 1) {
          this.seleccionarProductoDesdeCombo(matches[0].id);
          prodId = matches[0].id;
        }
      }

      const cant = parseFloat(document.getElementById("fac-cant-sel").value);
      const modalidad = document.getElementById("fac-modalidad-sel").value;
      const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(selCliente?.value));
      const prod = (AppState.productos || []).find(p => Number(p.id) === prodId);

      if (!prod) return showToast("Seleccione un producto válido", "error");
      if (!cant || cant <= 0) return showToast("Ingrese una cantidad mayor a cero", "error");

      const ventaPorUnidad = modalidad === "unidad";
      const factor = Math.max(1, Number(prod.unidades_por_empaque || 1));
      const unidadesTotales = ventaPorUnidad ? cant : cant * factor;
      const precioUnitUsd = this.getPrecioProducto(prod, cli, ventaPorUnidad);
      const costoRefUsd = this.getCostoReferenciaItem(prod, ventaPorUnidad);
      const subtotalUsd = cant * precioUnitUsd;
      const llevaCas = Boolean(prod.lleva_casillero) && !ventaPorUnidad;
      const cantCas = llevaCas ? cant : 0;

      this.items.push({
        producto_id: prod.id,
        sku: prod.sku || "",
        nombre: prod.nombre,
        venta_por_unidad: ventaPorUnidad,
        cantidad: cant,
        unidades_totales: unidadesTotales,
        precio_lista_usd: precioUnitUsd,
        precio_unitario_usd: precioUnitUsd,
        costo_referencia_usd: costoRefUsd,
        precio_especial: false,
        editando_precio: false,
        desde_preventa: false,
        subtotal_usd: subtotalUsd,
        lleva_casillero: llevaCas,
        tipo_casillero_id: prod.tipo_casillero_id || null,
        cantidad_casilleros: cantCas
      });

      this.refreshTotalsAndTable();
    });

    document.getElementById("btn-limpiar-fac")?.addEventListener("click", () => {
      const hoy = this.getLocalDateISO();
      this.selectedPedidoId = null;
      this.reemplazandoFacturaId = null;
      this.reemplazandoNumeroFactura = "";
      this.items = [];
      document.getElementById("form-facturacion").reset();
      document.getElementById("fac-numero").value = this.getNextNumeroFactura();
      document.getElementById("fac-tasa").value = Number(AppState.tasaActual || 1);
      document.getElementById("fac-fecha").value = hoy;
      document.getElementById("fac-vence").value = hoy;
      this.setProductoSeleccionado("");
      this.actualizarBannerReemplazo();
      this.refreshTotalsAndTable();
    });

    document.getElementById("form-facturacion")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (typeof hasPerm === "function" && !hasPerm("facturacion", "procesar")) {
        return showToast("Sin permiso para procesar facturas", "error");
      }

      const hoyLocal = this.getLocalDateISO();
      const clienteId = parseInt(document.getElementById("fac-cliente").value, 10);
      const numeroFactura = document.getElementById("fac-numero").value.trim();
      const condicionPago = document.getElementById("fac-condicion").value;
      const fechaEmision = this.getLocalDateISO(document.getElementById("fac-fecha").value) || hoyLocal;
      const cliObj = (AppState.clientes || []).find(c => Number(c.id) === clienteId) || {};
      const pedObj = this.selectedPedidoId
        ? (AppState.pedidos || []).find(p => Number(p.id) === Number(this.selectedPedidoId))
        : null;
      const fechaVencimiento =
        this.getLocalDateISO(document.getElementById("fac-vence").value) ||
        this.calcularFechaVencimientoFactura(fechaEmision, condicionPago, cliObj, pedObj);
      const tasaCambio = parseFloat(document.getElementById("fac-tasa").value) || Number(AppState.tasaActual || 1);
      let observaciones = document.getElementById("fac-obs").value.trim();

      if (!clienteId) return showToast("Seleccione un cliente", "error");
      if (!numeroFactura) return showToast("Indique el número de factura", "error");
      if (!this.items.length) return showToast("Agregue al menos un producto a la factura", "error");

      const totalUsd = this.getTotalUsd();
      const limiteCheck = this.validarLimiteCredito(clienteId, totalUsd, this.reemplazandoFacturaId);
      if (!limiteCheck.ok) {
        this.updateLimiteAlerta();
        return showToast(
          `Límite de crédito excedido para ${limiteCheck.clienteNombre}: disponible ${fmtUSD(limiteCheck.disponibleUsd)} de ${fmtUSD(limiteCheck.limiteUsd)}`,
          "error"
        );
      }

      const usuarioNombre = (AppState.user && AppState.user.nombre) || "Sistema";
      const vendedorNombre = this.getPedidoVendedorNombre(pedObj, cliObj) !== "Sin asignar"
        ? this.getPedidoVendedorNombre(pedObj, cliObj)
        : usuarioNombre;

      const itemsSnapshot = [...this.items];
      const itemsEspeciales = itemsSnapshot.filter(it => it.precio_especial);
      if (itemsEspeciales.length) {
        const notaEsp = `Precio especial aplicado (${usuarioNombre}): ` +
          itemsEspeciales.map(it => `${it.sku || it.nombre} ${fmtUSD(it.precio_unitario_usd)}`).join(", ");
        observaciones = observaciones ? `${observaciones} | ${notaEsp}` : notaEsp;
      }

      if (this.reemplazandoFacturaId) {
        const resAnul = await this.ejecutarAnulacionInterna(
          this.reemplazandoFacturaId,
          `Reemplazada por ${numeroFactura}`
        );
        if (!resAnul.ok) {
          return showToast(resAnul.message || "No se pudo anular la factura original antes de emitir la nueva", "error");
        }
      }

      const { data: facInsertada, error: facErr } = await this.insertarFacturaResiliente({
        numero_factura: numeroFactura,
        cliente_id: clienteId,
        pedido_id: this.selectedPedidoId || null,
        vendedor_nombre: vendedorNombre,
        facturado_por: usuarioNombre,
        fecha_emision: fechaEmision,
        fecha_vencimiento: fechaVencimiento,
        condicion_pago: condicionPago,
        tasa_cambio: tasaCambio,
        total_usd: totalUsd,
        saldo_pendiente_usd: totalUsd
      });

      if (facErr || !facInsertada) {
        return showToast(facErr ? facErr.message : "Error al crear la factura", "error");
      }

      if (observaciones) {
        facInsertada.observaciones = observaciones;
      }

      const facturaId = facInsertada.id;

      const detallePayload = itemsSnapshot
        .filter(it => it.producto_id)
        .map(it => ({
          factura_id: facturaId,
          producto_id: it.producto_id,
          venta_por_unidad: it.venta_por_unidad,
          cantidad: it.cantidad,
          unidades_totales: it.unidades_totales,
          precio_unitario_usd: it.precio_unitario_usd,
          costo_unitario_usd: Number(it.costo_referencia_usd || 0),
          subtotal_usd: it.subtotal_usd,
          lleva_casillero: it.lleva_casillero,
          tipo_casillero_id: it.tipo_casillero_id,
          cantidad_casilleros: it.cantidad_casilleros
        }));

      if (detallePayload.length) {
        const { error: detErr } = await this.insertarDetalleResiliente(detallePayload);
        if (detErr) {
          showToast(`Factura creada, pero falló el detalle: ${detErr.message}`, "error");
        }
      }

      for (const it of itemsSnapshot) {
        if (!it.producto_id) continue;
        const prod = (AppState.productos || []).find(p => Number(p.id) === Number(it.producto_id));
        if (prod) {
          const stockActual = Number(prod.stock_unidades || 0);
          const nuevoStock = Math.max(0, stockActual - Number(it.unidades_totales || 0));
          await supabaseClient.from("productos").update({ stock_unidades: nuevoStock }).eq("id", prod.id);
          prod.stock_unidades = nuevoStock;

          await supabaseClient.from("kardex_productos").insert([{
            producto_id: prod.id,
            tipo_movimiento: "SALIDA_FACTURA",
            referencia: numeroFactura,
            cantidad_unidades: -Number(it.unidades_totales || 0),
            stock_resultante: nuevoStock,
            costo_unitario_usd: Number(it.costo_referencia_usd ?? prod.costo_compra_usd ?? 0),
            usuario_nombre: usuarioNombre
          }]);
        }

        if (it.lleva_casillero && Number(it.cantidad_casilleros || 0) > 0 && it.tipo_casillero_id) {
          await supabaseClient.from("movimientos_casilleros").insert([{
            tipo_casillero_id: it.tipo_casillero_id,
            entidad: "CLIENTE",
            cliente_id: clienteId,
            factura_id: facturaId,
            tipo_movimiento: "PRESTAMO_FACTURA",
            cantidad: Number(it.cantidad_casilleros),
            monto_bs: 0,
            referencia: numeroFactura,
            usuario_nombre: usuarioNombre,
            fecha_movimiento: new Date().toISOString()
          }]);
        }
      }

      if (this.selectedPedidoId) {
        await supabaseClient
          .from("pedidos")
          .update({ estado: "FACTURADO" })
          .eq("id", this.selectedPedidoId);
      }

      const numReemplazada = this.reemplazandoNumeroFactura;
      this.selectedPedidoId = null;
      this.reemplazandoFacturaId = null;
      this.reemplazandoNumeroFactura = "";
      this.items = [];

      if (typeof DB !== "undefined" && typeof DB.loadAll === "function") {
        await DB.loadAll();
      }

      if (!(AppState.facturas || []).some(f => Number(f.id) === Number(facturaId))) {
        AppState.facturas = [facInsertada, ...(AppState.facturas || [])];
      }

      const yaTieneDetalles = (AppState.facturasDetalle || []).some(d => Number(d.factura_id) === Number(facturaId));
      if (!yaTieneDetalles && detallePayload.length) {
        const nuevosDetalles = detallePayload.map((d, i) => ({ id: `tmp-${Date.now()}-${i}`, ...d }));
        AppState.facturasDetalle = [...nuevosDetalles, ...(AppState.facturasDetalle || [])];
      }

      const container = document.getElementById("module-container");
      if (container) this.render(container);

      const msgExito = numReemplazada
        ? `Factura ${numeroFactura} emitida y ${numReemplazada} anulada con devolución de inventario.`
        : `Factura ${numeroFactura} registrada. Preparando impresión...`;
      showToast(msgExito, "success");
      this.imprimirFactura(facturaId, true);
    });
  },

  imprimirFactura(facturaId, autoPrint = true) {
    const fac = (AppState.facturas || []).find(f => Number(f.id) === Number(facturaId));
    if (!fac) {
      if (typeof showToast === "function") showToast("No se encontró la factura para imprimir", "error");
      return;
    }

    const emp = AppState.empresa || {};
    const redes = emp.redes_sociales || {};
    const cli = (AppState.clientes || []).find(c => Number(c.id) === Number(fac.cliente_id)) || {};
    const prodMap = Object.fromEntries((AppState.productos || []).map(p => [Number(p.id), p]));
    const casMap = Object.fromEntries((AppState.tiposCasillero || []).map(t => [Number(t.id), t.nombre]));

    const rawDets = (AppState.facturasDetalle || []).filter(d => Number(d.factura_id) === Number(fac.id));
    const vistos = new Set();
    const dets = rawDets.filter(d => {
      const key = d.id !== undefined && d.id !== null && !String(d.id).startsWith("tmp-")
        ? `id-${d.id}`
        : `row-${d.producto_id}-${d.venta_por_unidad ? 1 : 0}-${d.cantidad}-${d.subtotal_usd}`;
      if (vistos.has(key)) return false;
      vistos.add(key);
      return true;
    });

    const tasa = Number(fac.tasa_cambio || AppState.tasaActual || 1);
    const totalUsd = Number(fac.total_usd || 0);
    const totalBs = Number(fac.total_bs || (totalUsd * tasa));
    const saldoUsd = Number(fac.saldo_pendiente_usd ?? totalUsd);
    const casRes = this.getResumenCasillerosFactura(fac, dets);

    const detalleTiposTexto = casRes.lista.length
      ? casRes.lista
          .map(x => `${escapeHtml(x.nombre)}: <strong>${x.saldoTotal}</strong>`)
          .join(" • ")
      : "0";

    const filasHtml = dets.length
      ? dets.map(d => {
          const p = prodMap[Number(d.producto_id)] || {};
          const skuText = String(p.sku || "").trim();
          const nomText = String(p.nombre || d.nombre || "Producto").trim();
          const descProducto = skuText && nomText.toLowerCase() !== skuText.toLowerCase()
            ? `<strong>${escapeHtml(skuText)}</strong> · ${escapeHtml(nomText)}`
            : `<strong>${escapeHtml(nomText || skuText)}</strong>`;

          const modalidad = d.venta_por_unidad ? "Und" : (p.presentacion || "Emp");
          const cantCas = Number(d.cantidad_casilleros || 0);
          const casTexto = cantCas > 0
            ? `${cantCas} (${escapeHtml(casMap[Number(d.tipo_casillero_id)] || "Cas.")})`
            : "-";

          return `
            <tr>
              <td class="col-prod">${descProducto}</td>
              <td class="nowrap">${escapeHtml(modalidad)}</td>
              <td class="text-right nowrap">${Number(d.cantidad || 0)}</td>
              <td class="text-right nowrap">${Number(d.unidades_totales || d.cantidad || 0)}</td>
              <td class="text-right nowrap">${fmtUSD(d.precio_unitario_usd || 0)}</td>
              <td class="text-right nowrap"><strong>${fmtUSD(d.subtotal_usd || 0)}</strong></td>
              <td class="col-cas">${casTexto}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="7" class="text-center">Sin detalles registrados</td></tr>`;

    const contactoPartes = [
      emp.telefonos ? `Tel: ${emp.telefonos}` : "",
      emp.correo ? `Email: ${emp.correo}` : "",
      redes.whatsapp ? `WA: ${redes.whatsapp}` : "",
      redes.instagram ? `IG: ${redes.instagram}` : ""
    ].filter(Boolean);

    const renderCopia = (etiquetaCopia, extraClass = "") => `
      <section class="fac-copia-paginada ${extraClass}">
        <div class="fac-top-bloque">
          <div class="fac-print-header">
            <div class="fac-print-membrete">
              <h2>${escapeHtml(emp.nombre || "EMPRESA")}</h2>
              <p><strong>RIF:</strong> ${escapeHtml(emp.rif || "-")}${emp.direccion ? ` · ${escapeHtml(emp.direccion)}` : ""}</p>
              ${contactoPartes.length ? `<p>${escapeHtml(contactoPartes.join(" · "))}</p>` : ""}
            </div>
            <div class="fac-print-meta">
              <div class="fac-copia-tag">${escapeHtml(etiquetaCopia)}</div>
              <div><strong>FACT:</strong> ${escapeHtml(fac.numero_factura || fac.id)} · <strong>COND:</strong> ${escapeHtml(fac.condicion_pago || "-")}</div>
              <div><strong>EMISIÓN:</strong> ${fmtFecha(fac.fecha_emision)} · <strong>VENCE:</strong> ${escapeHtml(this.getVencimientoDisplay(fac, cli))}</div>
            </div>
          </div>

          <div class="fac-print-cliente">
            <div><strong>Cliente:</strong> ${escapeHtml(cli.razon_social || "-")} <strong>(RIF/CI:</strong> ${escapeHtml(cli.rif_cedula || "-")}<strong>)</strong></div>
            <div><strong>Dir.:</strong> ${escapeHtml(cli.direccion || "-")} · <strong>Ruta:</strong> ${escapeHtml(cli.zona_ruta || "-")} · <strong>Tel:</strong> ${escapeHtml(cli.telefonos || "-")}</div>
          </div>

          <table class="fac-print-table">
            <thead>
              <tr>
                <th>Producto / SKU</th>
                <th>Mod.</th>
                <th class="text-right">Cant.</th>
                <th class="text-right">Und.</th>
                <th class="text-right">P. Unit $</th>
                <th class="text-right">Subtotal $</th>
                <th>Casill.</th>
              </tr>
            </thead>
            <tbody>${filasHtml}</tbody>
          </table>
        </div>

        <div class="fac-print-footer">
          <div class="fac-print-notas">
            <div><strong>Tasa:</strong> ${fmtTasa(tasa)} · <strong>Estado:</strong> ${escapeHtml(fac.estado || "PENDIENTE")} · <strong>Saldo:</strong> ${fmtUSD(saldoUsd)}</div>
            <div class="fac-casilleros-box">
              <strong>Casilleros (saldo por tipo):</strong> ${detalleTiposTexto}
            </div>
            ${fac.observaciones ? `<div class="fac-obs-line"><strong>Obs.:</strong> ${escapeHtml(fac.observaciones)}</div>` : ""}
            <div class="fac-print-firmas">
              <span>Elab.: ${escapeHtml(fac.facturado_por || fac.vendedor_nombre || (AppState.user && AppState.user.nombre) || "-")}</span>
              <span>Firma / Sello: ___________________</span>
            </div>
          </div>

          <div class="fac-print-totales">
            <div class="tot-row"><span>Total Bs.:</span><strong>${fmtBs(totalBs)}</strong></div>
            <div class="tot-final"><span>TOTAL USD:</span><span>${fmtUSD(totalUsd)}</span></div>
          </div>
        </div>
      </section>
    `;

    let printArea = document.getElementById("print-area");
    if (!printArea) {
      printArea = document.createElement("div");
      printArea.id = "print-area";
      document.body.appendChild(printArea);
    }

    printArea.innerHTML = `
      <style id="fac-print-style-op3">
        #print-area {
          position: fixed;
          inset: 0;
          z-index: 9999;
          width: 100%;
          max-width: 100%;
          background: #ffffff;
          color: #000000;
          overflow-y: auto;
          padding: 12px 16px;
        }
        #print-area,
        #print-area * {
          box-sizing: border-box;
        }
        #print-area .print-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          width: 100%;
          background: #0f172a;
          color: #ffffff;
          padding: 8px 12px;
          border-radius: 6px;
          margin-bottom: 10px;
        }
        #print-area .print-factura-wrapper {
          width: 100%;
          max-width: 100%;
          margin: 0;
          background: #ffffff;
          color: #000000;
        }
        #print-area .fac-copia-paginada,
        #print-area .fac-copia-paginada * {
          font-family: Arial, Helvetica, sans-serif;
          font-size: 7px;
          line-height: 1.18;
          color: #0f172a;
        }
        #print-area .fac-copia-paginada {
          display: block;
          width: 100%;
          max-width: 100%;
          padding: 3px 0;
          background: #ffffff;
          height: auto;
          min-height: 0;
          max-height: none;
          overflow: visible;
        }
        #print-area .fac-top-bloque {
          width: 100%;
          background: #ffffff;
        }
        #print-area .fac-print-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 6px;
          width: 100%;
          border-bottom: 1.2px solid #0f172a;
          padding-bottom: 2px;
          margin-bottom: 3px;
          background: #ffffff;
        }
        #print-area .fac-print-membrete h2 {
          margin: 0 0 1px 0;
          font-size: 8.5px;
          font-weight: 700;
        }
        #print-area .fac-print-membrete p {
          margin: 0;
          font-size: 6.5px;
          color: #334155;
        }
        #print-area .fac-print-meta {
          text-align: right;
          font-size: 6.5px;
        }
        #print-area .fac-copia-tag {
          display: inline-block;
          font-size: 6.5px;
          font-weight: 700;
          border: 1px solid #0f172a;
          border-radius: 2px;
          padding: 0.5px 3px;
          margin-bottom: 1px;
        }
        #print-area .fac-print-cliente {
          width: 100%;
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 2px;
          padding: 2px 5px;
          margin-bottom: 3px;
          font-size: 6.8px;
        }
        #print-area .fac-print-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 6.8px;
          margin-bottom: 4px;
          background: #ffffff;
        }
        #print-area .fac-print-table thead {
          display: table-header-group;
        }
        #print-area .fac-print-table tr {
          background: #ffffff;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #print-area .fac-print-table th,
        #print-area .fac-print-table td {
          border: 1px solid #cbd5e1;
          padding: 1.5px 3px;
          vertical-align: middle;
          font-size: 6.8px;
          background: #ffffff;
        }
        #print-area .fac-print-table th {
          background: #f1f5f9;
          font-weight: 700;
          font-size: 6.8px;
          white-space: nowrap;
        }
        #print-area .fac-print-table td.nowrap {
          white-space: nowrap;
        }
        #print-area .fac-print-table td.col-prod {
          word-break: break-word;
        }
        #print-area .fac-print-table td.col-cas {
          font-size: 6.4px;
          line-height: 1.12;
        }
        #print-area .fac-print-footer {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 6px;
          width: 100%;
          margin-top: 4px;
          padding-top: 4px;
          background: #ffffff;
          break-inside: avoid;
          page-break-inside: avoid;
          font-size: 6.8px;
        }
        #print-area .fac-print-notas {
          flex: 1;
        }
        #print-area .fac-casilleros-box {
          margin-top: 2px;
          padding: 1.5px 4px;
          border: 1px dashed #64748b;
          background: #ffffff;
          border-radius: 2px;
          font-size: 6.5px;
        }
        #print-area .fac-obs-line {
          margin-top: 2px;
          font-size: 6.5px;
          color: #334155;
        }
        #print-area .fac-print-firmas {
          display: flex;
          justify-content: space-between;
          gap: 6px;
          margin-top: 3px;
          font-size: 6.5px;
        }
        #print-area .fac-print-totales {
          min-width: 108px;
          border: 1px solid #0f172a;
          border-radius: 2px;
          padding: 2px 5px;
          background: #f8fafc;
          font-size: 6.8px;
        }
        #print-area .fac-print-totales .tot-row {
          display: flex;
          justify-content: space-between;
          gap: 5px;
          white-space: nowrap;
        }
        #print-area .fac-print-totales .tot-final {
          display: flex;
          justify-content: space-between;
          gap: 5px;
          margin-top: 1.5px;
          padding-top: 1.5px;
          border-top: 1px solid #0f172a;
          font-size: 7.5px;
          font-weight: 800;
          white-space: nowrap;
        }
        #print-area .corte-linea-paginada {
          width: 100%;
          text-align: center;
          font-size: 6.5px;
          color: #475569;
          background: #ffffff;
          margin: 6px 0;
          padding: 1px 0;
          border-top: 1px dashed #94a3b8;
          border-bottom: 1px dashed #94a3b8;
          break-inside: avoid;
          page-break-inside: avoid;
          white-space: nowrap;
          overflow: hidden;
        }
        @media print {
          body > *:not(#print-area) {
            display: none !important;
          }
          #print-area {
            position: static !important;
            inset: auto !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
          }
          #print-area .no-print {
            display: none !important;
          }
          #print-area .fac-copia-paginada {
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: 0 !important;
            background: #ffffff !important;
          }
          #print-area .fac-copia-paginada,
          #print-area .fac-copia-paginada * {
            font-size: 6.8px !important;
            line-height: 1.15 !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
          #print-area .fac-print-membrete h2 {
            font-size: 8.2px !important;
          }
          #print-area .fac-print-membrete p,
          #print-area .fac-print-meta,
          #print-area .fac-copia-tag,
          #print-area .fac-casilleros-box,
          #print-area .fac-obs-line,
          #print-area .fac-print-firmas,
          #print-area .fac-print-table td.col-cas {
            font-size: 6.2px !important;
          }
          #print-area .fac-print-totales .tot-final {
            font-size: 7.4px !important;
          }
          #print-area .fac-print-table th,
          #print-area .fac-print-table td {
            padding: 1.2px 2.5px !important;
          }
          #print-area .fac-copia-paginada,
          #print-area .print-factura-wrapper {
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
          }
          #print-area .copia-segunda-pagina {
            break-before: page !important;
            page-break-before: always !important;
          }
        }
      </style>
      <div class="no-print print-toolbar">
        <strong>Factura ${escapeHtml(fac.numero_factura || fac.id)} — Opción 3 (Tablas Paginadas + Letra Compacta)</strong>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-success btn-sm" onclick="window.print()">🖨️ Imprimir</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:#fff; border-color:#94a3b8;" onclick="document.getElementById('print-area').remove()">Cerrar</button>
        </div>
      </div>
      <div class="print-factura-wrapper">
        ${renderCopia("COPIA 1 DE 2 • ORIGINAL CLIENTE", "copia-primera")}
        <div class="corte-linea-paginada no-print">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - ✂</div>
        ${renderCopia("COPIA 2 DE 2 • ARCHIVO / CONTROL", "copia-segunda-pagina")}
      </div>
    `;

    if (autoPrint) {
      setTimeout(() => {
        window.print();
      }, 150);
    }
  }
};
