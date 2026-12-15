const ProductosModule = {
  activeTab: "catalogo",

  getStockInputMeta(presValue, upeValue) {
    const pres = String(presValue || "unidad").toLowerCase();
    const upe = Math.max(1, Number(upeValue || 1));
    const esEmpaque = pres !== "unidad" && upe > 1;
    const presPlural = pres.endsWith("s") ? pres : `${pres}s`;
    const empLabel = `Stock Inicial (${presPlural.charAt(0).toUpperCase() + presPlural.slice(1)})`;
    const undLabel = esEmpaque ? "Unidades Sueltas (+)" : "Stock Inicial (Unidades)";
    const ayudaTexto = esEmpaque
      ? `Total BD: (emp. × ${upe}) + und. sueltas`
      : "Se guarda en BD en unidades";

    return { esEmpaque, upe, empLabel, undLabel, ayudaTexto };
  },

  syncStockInputUI() {
    const presEl = document.getElementById("prod-pres");
    const upeEl = document.getElementById("prod-upe");
    const empGroup = document.getElementById("grp-prod-stock-emp");
    const empInput = document.getElementById("prod-stock-emp");
    const empLbl = document.getElementById("lbl-prod-stock-emp");
    const undLbl = document.getElementById("lbl-prod-stock-und");
    const helpEl = document.getElementById("help-prod-stock");
    if (!presEl || !upeEl || !undLbl) return;

    const meta = this.getStockInputMeta(presEl.value, upeEl.value);
    if (empLbl) empLbl.textContent = meta.empLabel;
    undLbl.textContent = meta.undLabel;
    if (helpEl) helpEl.textContent = meta.ayudaTexto;

    if (empGroup && empInput) {
      empGroup.style.display = meta.esEmpaque ? "" : "none";
      if (!meta.esEmpaque) empInput.value = "0";
    }
  },

  formatStockByPresentacion(p) {
    const stockUnd = Number(p.stock_unidades || 0);
    const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
    const pres = (p.presentacion || "unidad").toLowerCase();

    if (pres === "unidad" || upe === 1) {
      return {
        principal: `${stockUnd} und`,
        secundario: `${escapeHtml(pres)}`
      };
    }

    const completos = Math.floor(stockUnd / upe);
    const restoUnd = stockUnd % upe;
    const plural = completos === 1 ? pres : `${pres}s`;

    return {
      principal: `${completos} ${escapeHtml(plural)}`,
      secundario: restoUnd > 0 ? `+ ${restoUnd} und (${stockUnd} und total)` : `(${stockUnd} und total)`
    };
  },

  getCasilleroBalance(tipoId) {
    const tipo = AppState.tiposCasillero.find(t => Number(t.id) === Number(tipoId));
    const vaciosAlmacen = Number((tipo && tipo.stock_almacen_vacios) || 0);

    const llenosAlmacen = (AppState.productos || [])
      .filter(p =>
        Boolean(p.lleva_casillero) &&
        Number(p.tipo_casillero_id) === Number(tipoId) &&
        Number(p.stock_unidades || 0) > 0
      )
      .reduce((acc, p) => {
        const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
        return acc + Math.floor(Number(p.stock_unidades || 0) / upe);
      }, 0);

    const totalAlmacen = vaciosAlmacen + llenosAlmacen;

    const movs = AppState.movimientosCasilleros.filter(m => Number(m.tipo_casillero_id) === Number(tipoId));
    const enClientes = movs
      .filter(m => m.entidad === "CLIENTE")
      .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

    const debidosProveedor = movs
      .filter(m => m.entidad === "PROVEEDOR")
      .reduce((acc, m) => acc + Number(m.cantidad || 0), 0);

    // Disponible = (vacíos + llenos en almacén) + en clientes - debidos al proveedor
    const disponible = totalAlmacen + enClientes - debidosProveedor;

    return { vaciosAlmacen, llenosAlmacen, totalAlmacen, enClientes, debidosProveedor, disponible };
  },

  calcularValorVacios(cantidadVacios, costoBs, tasaDia) {
    const cant = Math.max(0, Number(cantidadVacios || 0));
    const costo = Math.max(0, Number(costoBs || 0));
    const tasa = Number(tasaDia || AppState.tasaActual || 1);
    const totalBs = cant * costo;
    const totalUsd = tasa > 0 ? totalBs / tasa : 0;
    return { totalBs, totalUsd };
  },

  renderMiniTotalVacios(cantidadVacios, costoBs, tasaDia) {
    const { totalBs, totalUsd } = this.calcularValorVacios(cantidadVacios, costoBs, tasaDia);
    return `
      <div style="font-size:0.7rem; line-height:1.25; color:#64748b; margin-top:2px; font-weight:500;">
        ${fmtBs(totalBs)} · <strong>${fmtUSD(totalUsd)}</strong>
      </div>
    `;
  },

  getCategoryPalette(catId) {
    const palettes = [
      { bg: "#f0f9ff", border: "#bae6fd", badgeBg: "#e0f2fe", badgeText: "#0369a1", accent: "#0284c7" },
      { bg: "#f0fdf4", border: "#bbf7d0", badgeBg: "#dcfce7", badgeText: "#15803d", accent: "#16a34a" },
      { bg: "#fefce8", border: "#fef08a", badgeBg: "#fef9c3", badgeText: "#a16207", accent: "#ca8a04" },
      { bg: "#fdf4ff", border: "#f5d0fe", badgeBg: "#fae8ff", badgeText: "#86198f", accent: "#c026d3" },
      { bg: "#fff7ed", border: "#fed7aa", badgeBg: "#ffedd5", badgeText: "#c2410c", accent: "#ea580c" },
      { bg: "#eef2ff", border: "#c7d2fe", badgeBg: "#e0e7ff", badgeText: "#3730a3", accent: "#4f46e5" },
      { bg: "#f0fdfa", border: "#99f6e4", badgeBg: "#ccfbf1", badgeText: "#0f766e", accent: "#0d9488" },
      { bg: "#fff1f2", border: "#fecdd3", badgeBg: "#ffe4e6", badgeText: "#be123c", accent: "#e11d48" }
    ];
    if (!catId) {
      return { bg: "#f8fafc", border: "#e2e8f0", badgeBg: "#f1f5f9", badgeText: "#475569", accent: "#64748b" };
    }
    const idx = Math.abs(Number(catId) || 0) % palettes.length;
    return palettes[idx];
  },

  getEmpresaInfo() {
    const emp = AppState.empresa || AppState.configEmpresa || AppState.config || {};
    return {
      nombre: emp.nombre || emp.razon_social || "Distribuidora Comercial",
      rif: emp.rif || emp.rif_cedula || "",
      telefono: emp.telefono || emp.telefonos || "",
      direccion: emp.direccion || "",
      logo: emp.logo_url || emp.imagen_url || ""
    };
  },

  formatPriceByCurrency(usdVal, moneda, tasa) {
    const usd = Number(usdVal || 0);
    const bs = usd * Number(tasa || AppState.tasaActual || 1);
    if (moneda === "USD") return `<span><strong>${fmtUSD(usd)}</strong></span>`;
    if (moneda === "BS") return `<span><strong>${fmtBs(bs)}</strong></span>`;
    return `<span><strong>${fmtUSD(usd)}</strong> <span class="bs-sub">${fmtBs(bs)}</span></span>`;
  },

  openPrintPriceListModal() {
    openModal("Imprimir Lista de Precios", `
      <form id="form-print-pricelist">
        <div class="grid-3">
          <div class="form-group">
            <label>Tipo de Cliente</label>
            <select id="lp-tipo-cli">
              <option value="todos">Todos los niveles (Norm / May / Dist)</option>
              <option value="normal">Cliente Normal</option>
              <option value="mayorista">Cliente Mayorista</option>
              <option value="distribuidor">Cliente Distribuidor</option>
            </select>
          </div>
          <div class="form-group">
            <label>Categoría</label>
            <select id="lp-cat">
              <option value="">Todas las categorías</option>
              ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Moneda</label>
            <select id="lp-moneda">
              <option value="AMBAS">Ambas ($ y Bs.)</option>
              <option value="USD">Solo Dólares ($)</option>
              <option value="BS">Solo Bolívares (Bs.)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="checkbox-inline">
            <input type="checkbox" id="lp-solo-activos" checked />
            Mostrar solo SKUs activos (ON)
          </label>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:10px;">
          <button type="submit" class="btn btn-primary">Generar Lista Compacta (Carta)</button>
        </div>
      </form>
    `);

    document.getElementById("form-print-pricelist").addEventListener("submit", (e) => {
      e.preventDefault();
      const opts = {
        tipoCliente: document.getElementById("lp-tipo-cli").value,
        categoriaId: document.getElementById("lp-cat").value,
        moneda: document.getElementById("lp-moneda").value,
        soloActivos: document.getElementById("lp-solo-activos").checked
      };
      closeModal();
      this.printPriceList(opts);
    });
  },

  printPriceList(opts) {
    const tasa = Number(AppState.tasaActual || 1);
    const emp = this.getEmpresaInfo();
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));

    const productosFiltrados = AppState.productos.filter(p => {
      if (opts.soloActivos && !p.activo) return false;
      if (opts.categoriaId && String(p.categoria_id) !== String(opts.categoriaId)) return false;
      return true;
    });

    const grupos = [];
    const categoriasBase = opts.categoriaId
      ? AppState.categorias.filter(c => String(c.id) === String(opts.categoriaId))
      : [...AppState.categorias];

    categoriasBase.forEach(cat => {
      const items = productosFiltrados.filter(p => String(p.categoria_id) === String(cat.id));
      if (items.length) grupos.push({ id: cat.id, nombre: cat.nombre, items });
    });

    const sinCatItems = productosFiltrados.filter(p => !p.categoria_id);
    if (!opts.categoriaId && sinCatItems.length) {
      grupos.push({ id: null, nombre: "Sin Categoría", items: sinCatItems });
    }

    const clienteLabelMap = {
      todos: "Todos los Niveles",
      normal: "Cliente Normal",
      mayorista: "Cliente Mayorista",
      distribuidor: "Cliente Distribuidor"
    };

    const placeholderImg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' height='20' rx='3' fill='%23f1f5f9'/%3E%3Ctext x='50%25' y='62%25' font-size='6.5' font-family='sans-serif' text-anchor='middle' fill='%2364748b'%3ESKU%3C/text%3E%3C/svg%3E";

    const priceHeaders = opts.tipoCliente === "todos"
      ? `<th class="num">Norm.</th><th class="num">May.</th><th class="num">Dist.</th>`
      : `<th class="num">Precio</th>`;

    const sectionsHtml = grupos.length
      ? grupos.map(g => {
          const pal = this.getCategoryPalette(g.id);
          const rowsHtml = g.items.map(p => {
            const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
            const imgSrc = escapeHtml(p.imagen_url || placeholderImg);
            const casText = p.lleva_casillero
              ? `<span class="cas-pill">${escapeHtml(casMap[p.tipo_casillero_id] || "Ret.")}</span>`
              : ``;

            const priceCells = opts.tipoCliente === "todos"
              ? `
                <td class="num">${this.formatPriceByCurrency(p.precio_normal_usd, opts.moneda, tasa)}</td>
                <td class="num">${this.formatPriceByCurrency(p.precio_mayorista_usd, opts.moneda, tasa)}</td>
                <td class="num">${this.formatPriceByCurrency(p.precio_distribuidor_usd, opts.moneda, tasa)}</td>
              `
              : (() => {
                  const val =
                    opts.tipoCliente === "mayorista"
                      ? p.precio_mayorista_usd
                      : opts.tipoCliente === "distribuidor"
                      ? p.precio_distribuidor_usd
                      : p.precio_normal_usd;
                  return `<td class="num">${this.formatPriceByCurrency(val, opts.moneda, tasa)}</td>`;
                })();

            return `
              <tr>
                <td class="img-col"><img src="${imgSrc}" alt="${escapeHtml(p.sku)}" class="thumb" /></td>
                <td class="prod-col">
                  <span class="sku-code">${escapeHtml(p.sku)}</span>
                  <span class="sku-name">${escapeHtml(p.nombre)}</span>
                  <span class="sub-info">${escapeHtml(p.presentacion)}x${upe}</span>
                  ${casText}
                </td>
                ${priceCells}
              </tr>
            `;
          }).join("");

          return `
            <section class="cat-block" style="background:${pal.bg}; border-color:${pal.border};">
              <div class="cat-header" style="border-bottom-color:${pal.border};">
                <span class="cat-dot" style="background:${pal.accent};"></span>
                <span class="cat-title" style="color:${pal.badgeText};">${escapeHtml(g.nombre)}</span>
                <span class="cat-count" style="background:${pal.badgeBg}; color:${pal.badgeText};">${g.items.length}</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th style="width:22px;"></th>
                    <th>Producto</th>
                    ${priceHeaders}
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>
            </section>
          `;
        }).join("")
      : `<div class="empty-state">No hay productos que coincidan con los filtros seleccionados.</div>`;

    const printWindow = window.open("", "_blank", "width=820,height=980");
    if (!printWindow) {
      return showToast("Permite las ventanas emergentes para imprimir la lista de precios", "error");
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Lista de Precios — ${escapeHtml(emp.nombre)}</title>
        <style>
          @page {
            size: letter portrait;
            margin: 6mm 6mm;
          }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #f8fafc;
            color: #1e293b;
            padding: 6px;
            line-height: 1.15;
            font-size: 9.5px;
          }
          .sheet {
            width: 100%;
            max-width: 816px;
            margin: 0 auto;
            background: #ffffff;
            border-radius: 6px;
            padding: 8px 10px;
            border: 1px solid #e2e8f0;
          }
          .doc-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            padding-bottom: 5px;
            border-bottom: 1.5px solid #cbd5e1;
            margin-bottom: 7px;
          }
          .brand-box {
            display: flex;
            align-items: center;
            gap: 7px;
          }
          .brand-logo {
            width: 28px;
            height: 28px;
            object-fit: contain;
            border-radius: 4px;
            border: 1px solid #e2e8f0;
            background: #f8fafc;
            padding: 1px;
          }
          .brand-logo-fallback {
            width: 28px;
            height: 28px;
            border-radius: 4px;
            background: linear-gradient(135deg, #e0f2fe, #dcfce7);
            color: #0f172a;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 0.72rem;
            border: 1px solid #cbd5e1;
          }
          .brand-name { font-size: 0.85rem; font-weight: 700; color: #0f172a; }
          .brand-meta { font-size: 0.65rem; color: #64748b; }
          .list-meta { text-align: right; font-size: 0.65rem; color: #475569; }
          .list-title { font-size: 0.76rem; font-weight: 700; color: #0f172a; }
          .cats-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 6px;
            align-items: start;
          }
          .cat-block {
            border: 1px solid;
            border-radius: 5px;
            padding: 4px 5px;
          }
          .cat-header {
            display: flex;
            align-items: center;
            gap: 4px;
            padding-bottom: 2px;
            margin-bottom: 3px;
            border-bottom: 1px solid;
            break-after: avoid;
          }
          .cat-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; }
          .cat-title { font-size: 0.7rem; font-weight: 700; }
          .cat-count {
            margin-left: auto;
            font-size: 0.58rem;
            font-weight: 700;
            padding: 0 5px;
            border-radius: 999px;
          }
          table { width: 100%; border-collapse: collapse; background: #ffffff; border-radius: 3px; overflow: hidden; }
          th {
            text-align: left;
            font-size: 0.56rem;
            text-transform: uppercase;
            color: #64748b;
            background: #f8fafc;
            padding: 2px 3px;
            border-bottom: 1px solid #e2e8f0;
          }
          td {
            padding: 2px 3px;
            border-bottom: 1px solid #f1f5f9;
            vertical-align: middle;
            font-size: 0.65rem;
          }
          tr { break-inside: avoid; }
          tr:last-child td { border-bottom: none; }
          .img-col { padding: 1px 2px; width: 22px; }
          .thumb {
            width: 18px;
            height: 18px;
            object-fit: cover;
            border-radius: 3px;
            border: 1px solid #e2e8f0;
            display: block;
          }
          .prod-col { word-break: break-word; }
          .sku-code { font-size: 0.58rem; font-weight: 700; color: #64748b; margin-right: 2px; }
          .sku-name { font-weight: 600; color: #0f172a; }
          .sub-info { font-size: 0.57rem; color: #64748b; margin-left: 2px; }
          .cas-pill {
            display: inline-block;
            font-size: 0.54rem;
            padding: 0 3px;
            border-radius: 3px;
            background: #fef3c7;
            color: #92400e;
            font-weight: 600;
            margin-left: 2px;
          }
          .bs-sub { font-size: 0.57rem; color: #475569; font-weight: 400; display: block; }
          .num { text-align: right; white-space: nowrap; }
          th.num { text-align: right; }
          .empty-state { text-align: center; padding: 16px; color: #64748b; }
          .doc-footer {
            margin-top: 6px;
            padding-top: 4px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            font-size: 0.6rem;
            color: #64748b;
          }
          .no-print { margin-bottom: 6px; display: flex; justify-content: flex-end; }
          .btn-print {
            background: #0f172a;
            color: #fff;
            border: none;
            padding: 4px 10px;
            border-radius: 5px;
            font-size: 0.7rem;
            font-weight: 600;
            cursor: pointer;
          }
          @media print {
            body { background: #fff; padding: 0; }
            .sheet { border: none; padding: 0; max-width: 100%; border-radius: 0; }
            .no-print { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="no-print">
            <button class="btn-print" onclick="window.print()">🖨️ Imprimir Carta Vertical</button>
          </div>
          <header class="doc-header">
            <div class="brand-box">
              ${emp.logo
                ? `<img src="${escapeHtml(emp.logo)}" alt="Logo" class="brand-logo" />`
                : `<div class="brand-logo-fallback">${escapeHtml((emp.nombre || "DC").slice(0, 2).toUpperCase())}</div>`}
              <div>
                <div class="brand-name">${escapeHtml(emp.nombre)}</div>
                <div class="brand-meta">
                  ${emp.rif ? `RIF: <strong>${escapeHtml(emp.rif)}</strong>` : ""}
                  ${emp.telefono ? ` • Tel: ${escapeHtml(emp.telefono)}` : ""}
                  ${emp.direccion ? ` • ${escapeHtml(emp.direccion)}` : ""}
                </div>
              </div>
            </div>
            <div class="list-meta">
              <div class="list-title">Lista de Precios (Carta)</div>
              <div><strong>${escapeHtml(clienteLabelMap[opts.tipoCliente] || opts.tipoCliente)}</strong> • ${fmtFecha(new Date().toISOString().slice(0, 10))}</div>
              <div>Tasa: <strong>${fmtTasa(tasa)}</strong></div>
            </div>
          </header>

          <div class="cats-grid">
            ${sectionsHtml}
          </div>

          <footer class="doc-footer">
            <span>Precios sujetos a cambio • Tasa ref.: ${fmtTasa(tasa)}</span>
            <span>${escapeHtml(emp.nombre)}</span>
          </footer>
        </div>
        <script>
          window.addEventListener("load", () => {
            setTimeout(() => { window.print(); }, 250);
          });
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  },

  render(container) {
    container.innerHTML = `
      <div class="subtabs">
        <button class="subtab-btn ${this.activeTab === "catalogo" ? "active" : ""}" data-tab="catalogo">📦 Productos (SKUs)</button>
        <button class="subtab-btn ${this.activeTab === "casilleros" ? "active" : ""}" data-tab="casilleros">🥤 Control de Casilleros</button>
        <button class="subtab-btn ${this.activeTab === "catprov" ? "active" : ""}" data-tab="catprov">🏷️ Categorías y Proveedores</button>
      </div>
      <div id="prod-subview"></div>
    `;

    container.querySelectorAll(".subtab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.render(container);
      });
    });

    if (this.activeTab === "catalogo") this.renderCatalogo(document.getElementById("prod-subview"));
    if (this.activeTab === "casilleros") this.renderCasilleros(document.getElementById("prod-subview"));
    if (this.activeTab === "catprov") this.renderCatProv(document.getElementById("prod-subview"));
  },

  renderCatalogo(target) {
    const inversionTotalUsd = AppState.productos.reduce((acc, p) => {
      const empaques = Number(p.stock_unidades || 0) / Math.max(1, Number(p.unidades_por_empaque || 1));
      return acc + empaques * Number(p.costo_compra_usd || 0);
    }, 0);

    const topVendidos = [...AppState.productos]
      .sort((a, b) => Number(b.unidades_vendidas_total || 0) - Number(a.unidades_vendidas_total || 0))
      .slice(0, 3);

    const gananciaPorProd = {};
    AppState.facturasDetalle.forEach(fd => {
      const ganancia = (Number(fd.precio_unitario_usd || 0) - Number(fd.costo_unitario_usd || 0)) * Number(fd.unidades_totales || 0);
      gananciaPorProd[fd.producto_id] = (gananciaPorProd[fd.producto_id] || 0) + ganancia;
    });

    const topRentables = [...AppState.productos]
      .map(p => ({ ...p, gananciaUsd: gananciaPorProd[p.id] || 0 }))
      .sort((a, b) => b.gananciaUsd - a.gananciaUsd)
      .slice(0, 3);

    const catMap = Object.fromEntries(AppState.categorias.map(c => [c.id, c.nombre]));
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));

    target.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Inversión Total en Almacén</div>
          <div class="kpi-value">${fmtUSD(inversionTotalUsd)}</div>
          <div class="kpi-sub">${fmtBs(inversionTotalUsd * AppState.tasaActual)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Top 3 Más Vendidos</div>
          <div style="margin-top:6px; font-size:0.84rem;">
            ${topVendidos.length ? topVendidos.map((p, i) => `<div><strong>#${i + 1}</strong> ${escapeHtml(p.nombre)} (${p.unidades_vendidas_total || 0} und)</div>`).join("") : '<span class="muted">Sin ventas aún</span>'}
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Top 3 Más Rentables</div>
          <div style="margin-top:6px; font-size:0.84rem;">
            ${topRentables.length ? topRentables.map((p, i) => `<div><strong>#${i + 1}</strong> ${escapeHtml(p.nombre)} (${fmtUSD(p.gananciaUsd)})</div>`).join("") : '<span class="muted">Sin margen aún</span>'}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Agregar / Editar Producto (SKU)</h3>
        </div>
        <form id="form-producto">
          <input type="hidden" id="prod-id" />
          <div class="grid-4">
            <div class="form-group">
              <label>Código SKU</label>
              <input type="text" id="prod-sku" required />
            </div>
            <div class="form-group">
              <label>Nombre del Producto</label>
              <input type="text" id="prod-nombre" required />
            </div>
            <div class="form-group">
              <label>Categoría</label>
              <select id="prod-cat">
                <option value="">-- Sin categoría --</option>
                ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Proveedor Principal</label>
              <select id="prod-prov">
                <option value="">-- Sin proveedor --</option>
                ${AppState.proveedores.map(p => `<option value="${p.id}">${escapeHtml(p.nombre)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label>Presentación</label>
              <select id="prod-pres">
                <option value="caja">Caja</option>
                <option value="bulto">Bulto</option>
                <option value="fardo">Fardo</option>
                <option value="unidad">Unidad</option>
              </select>
            </div>
            <div class="form-group">
              <label>Unidades por Presentación</label>
              <input type="number" min="1" id="prod-upe" value="24" required />
            </div>
            <div class="form-group" id="grp-prod-stock-emp">
              <label id="lbl-prod-stock-emp">Stock Inicial (Cajas)</label>
              <input type="number" min="0" id="prod-stock-emp" value="0" />
            </div>
            <div class="form-group">
              <label id="lbl-prod-stock-und">Unidades Sueltas (+)</label>
              <input type="number" min="0" id="prod-stock-und" value="0" />
              <small id="help-prod-stock" class="muted" style="font-size:0.74rem;">Total BD: (emp. × 24) + und. sueltas</small>
            </div>
          </div>

          <div class="grid-4">
            <div class="form-group">
              <label>Precio Compra ($ / emp.)</label>
              <input type="number" step="0.0001" min="0" id="prod-pcompra" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Normal ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pnormal" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Mayorista ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pmay" value="0" required />
            </div>
            <div class="form-group">
              <label>Precio Venta Distribuidor ($)</label>
              <input type="number" step="0.0001" min="0" id="prod-pdist" value="0" required />
            </div>
          </div>

          <div class="grid-3">
            <div class="form-group">
              <label>URL Imagen Miniatura</label>
              <input type="text" id="prod-img" placeholder="https://..." />
            </div>
            <div class="form-group">
              <label class="checkbox-inline" style="margin-top:24px;">
                <input type="checkbox" id="prod-lleva-cas" />
                ¿Lleva envase / casillero retornable en préstamo?
              </label>
            </div>
            <div class="form-group">
              <label>Tipo de Casillero Asignado</label>
              <select id="prod-tipo-cas">
                <option value="">-- Ninguno --</option>
                ${AppState.tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)} (${fmtBs(t.costo_actual_bs)})</option>`).join("")}
              </select>
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary">Guardar SKU</button>
            <button type="button" class="btn btn-outline" id="btn-reset-prod">Limpiar</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Historial y Catálogo de Productos</h3>
          <button type="button" class="btn btn-accent btn-sm" id="btn-print-pricelist">🖨️ Imprimir Lista de Precios</button>
        </div>
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Buscar SKU o Nombre</label>
            <input type="text" id="flt-prod-q" placeholder="SKU o nombre..." />
          </div>
          <div class="form-group">
            <label>Categoría</label>
            <select id="flt-prod-cat">
              <option value="">Todas</option>
              ${AppState.categorias.map(c => `<option value="${c.id}">${escapeHtml(c.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tipo de Envase / Casillero</label>
            <select id="flt-prod-cas">
              <option value="">Todos</option>
              <option value="con_casillero">Con casillero retornable</option>
              <option value="sin_casillero">Sin casillero</option>
            </select>
          </div>
          <div class="form-group">
            <label>Estado</label>
            <select id="flt-prod-est">
              <option value="">Todos</option>
              <option value="activo">Activo (ON)</option>
              <option value="inactivo">Inactivo (OFF)</option>
            </select>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Img</th>
                <th>SKU / Producto</th>
                <th>Categoría</th>
                <th>Precios ($)</th>
                <th>Stock</th>
                <th>Casillero</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tbody-productos">
              ${this.renderProdRows(AppState.productos, catMap, casMap)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindCatalogoEvents(catMap, casMap);
    this.syncStockInputUI();
  },

  renderProdRows(list, catMap, casMap) {
    if (!list.length) {
      return `<tr><td colspan="8" class="text-center muted">No hay productos registrados.</td></tr>`;
    }
    return list.map(p => {
      const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
      const stockFmt = this.formatStockByPresentacion(p);
      return `
        <tr>
          <td>
            <img class="sku-thumb" src="${escapeHtml(p.imagen_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23e2e8f0'/%3E%3Ctext x='50%25' y='55%25' font-size='10' text-anchor='middle' fill='%2364748b'%3ESKU%3C/text%3E%3C/svg%3E")}" alt="SKU" />
          </td>
          <td>
            <div><strong>${escapeHtml(p.sku)}</strong> — ${escapeHtml(p.nombre)}</div>
            <div class="muted" style="font-size:0.76rem;">${escapeHtml(p.presentacion)} (${upe} und) • Vendidos: ${p.unidades_vendidas_total || 0} und</div>
          </td>
          <td>${escapeHtml(catMap[p.categoria_id] || "-")}</td>
          <td style="font-size:0.78rem;">
            <div>Compra: <strong>${fmtUSD(p.costo_compra_usd)}</strong></div>
            <div>Norm: ${fmtUSD(p.precio_normal_usd)} | May: ${fmtUSD(p.precio_mayorista_usd)}</div>
            <div>Dist: <strong>${fmtUSD(p.precio_distribuidor_usd)}</strong></div>
          </td>
          <td>
            <div><strong>${stockFmt.principal}</strong></div>
            <div class="muted" style="font-size:0.76rem;">${stockFmt.secundario}</div>
          </td>
          <td>
            ${p.lleva_casillero
              ? `<span class="badge badge-warning">${escapeHtml(casMap[p.tipo_casillero_id] || "Retornable")}</span>`
              : `<span class="muted">No</span>`}
          </td>
          <td>
            <span class="badge ${p.activo ? "badge-success" : "badge-danger"}">${p.activo ? "ON" : "OFF"}</span>
          </td>
          <td class="actions-cell">
            <button class="btn btn-outline btn-sm" onclick="ProductosModule.openKardex(${p.id})">Historial</button>
            <button class="btn btn-outline btn-sm" onclick="ProductosModule.editProd(${p.id})">Editar</button>
            <button class="btn btn-warning btn-sm" onclick="ProductosModule.toggleProd(${p.id}, ${!p.activo})">${p.activo ? "OFF" : "ON"}</button>
            <button class="btn btn-danger btn-sm" onclick="ProductosModule.deleteProd(${p.id})">Eliminar</button>
          </td>
        </tr>
      `;
    }).join("");
  },

  bindCatalogoEvents(catMap, casMap) {
    document.getElementById("btn-print-pricelist").addEventListener("click", () => {
      this.openPrintPriceListModal();
    });

    document.getElementById("prod-pres").addEventListener("change", () => this.syncStockInputUI());
    document.getElementById("prod-upe").addEventListener("input", () => this.syncStockInputUI());

    const filterFn = () => {
      const q = document.getElementById("flt-prod-q").value.trim().toLowerCase();
      const cat = document.getElementById("flt-prod-cat").value;
      const cas = document.getElementById("flt-prod-cas").value;
      const est = document.getElementById("flt-prod-est").value;

      const filtered = AppState.productos.filter(p => {
        const mQ = !q || p.sku.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q);
        const mCat = !cat || String(p.categoria_id) === cat;
        const mCas =
          !cas ||
          (cas === "con_casillero" && p.lleva_casillero) ||
          (cas === "sin_casillero" && !p.lleva_casillero);
        const mEst = !est || (est === "activo" && p.activo) || (est === "inactivo" && !p.activo);
        return mQ && mCat && mCas && mEst;
      });

      document.getElementById("tbody-productos").innerHTML = this.renderProdRows(filtered, catMap, casMap);
    };

    ["flt-prod-q", "flt-prod-cat", "flt-prod-cas", "flt-prod-est"].forEach(id => {
      document.getElementById(id).addEventListener("input", filterFn);
      document.getElementById(id).addEventListener("change", filterFn);
    });

    document.getElementById("form-producto").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("prod-id").value;
      if (!id && !hasPerm("productos", "crear")) return showToast("Sin permiso para crear productos", "error");
      if (id && !hasPerm("productos", "editar")) return showToast("Sin permiso para editar productos", "error");

      const pres = document.getElementById("prod-pres").value;
      const upe = Math.max(1, parseInt(document.getElementById("prod-upe").value, 10) || 1);
      const meta = this.getStockInputMeta(pres, upe);
      const empCant = meta.esEmpaque ? Math.max(0, parseInt(document.getElementById("prod-stock-emp").value, 10) || 0) : 0;
      const undSueltas = Math.max(0, parseInt(document.getElementById("prod-stock-und").value, 10) || 0);
      const stockUnidadesNuevo = (empCant * upe) + undSueltas;

      const llevaCas = document.getElementById("prod-lleva-cas").checked;
      const tipoCasVal = document.getElementById("prod-tipo-cas").value;

      const payload = {
        sku: document.getElementById("prod-sku").value.trim(),
        nombre: document.getElementById("prod-nombre").value.trim(),
        categoria_id: document.getElementById("prod-cat").value ? parseInt(document.getElementById("prod-cat").value, 10) : null,
        proveedor_id: document.getElementById("prod-prov").value ? parseInt(document.getElementById("prod-prov").value, 10) : null,
        presentacion: pres,
        unidades_por_empaque: upe,
        costo_compra_usd: parseFloat(document.getElementById("prod-pcompra").value) || 0,
        precio_normal_usd: parseFloat(document.getElementById("prod-pnormal").value) || 0,
        precio_mayorista_usd: parseFloat(document.getElementById("prod-pmay").value) || 0,
        precio_distribuidor_usd: parseFloat(document.getElementById("prod-pdist").value) || 0,
        lleva_casillero: llevaCas,
        tipo_casillero_id: llevaCas && tipoCasVal ? parseInt(tipoCasVal, 10) : null,
        imagen_url: document.getElementById("prod-img").value.trim() || null
      };

      if (id) {
        const prodIdNum = parseInt(id, 10);
        const prodActual = AppState.productos.find(x => Number(x.id) === prodIdNum);
        const stockAnterior = Number((prodActual && prodActual.stock_unidades) || 0);
        const diferenciaUnd = stockUnidadesNuevo - stockAnterior;

        const { error } = await supabaseClient.from("productos").update({
          ...payload,
          stock_unidades: stockUnidadesNuevo,
          modificado_por: AppState.user.nombre,
          modificado_en: new Date().toISOString()
        }).eq("id", prodIdNum);
        if (error) return showToast(error.message, "error");

        if (diferenciaUnd !== 0) {
          const { error: kardexErr } = await supabaseClient.from("kardex_productos").insert([{
            producto_id: prodIdNum,
            tipo_movimiento: "AJUSTE_STOCK",
            referencia: "EDICION SKU",
            cantidad_unidades: diferenciaUnd,
            stock_resultante: stockUnidadesNuevo,
            costo_unitario_usd: payload.costo_compra_usd,
            usuario_nombre: AppState.user.nombre
          }]);
          if (kardexErr) showToast(`Producto actualizado, pero falló el kárdex: ${kardexErr.message}`, "warning");
        }

        showToast("Producto y stock actualizados", "success");
      } else {
        const { data, error } = await supabaseClient.from("productos").insert([{
          ...payload,
          stock_unidades: stockUnidadesNuevo,
          creado_por: AppState.user.nombre
        }]).select().single();
        if (error) return showToast(error.message, "error");

        if (stockUnidadesNuevo > 0) {
          await supabaseClient.from("kardex_productos").insert([{
            producto_id: data.id,
            tipo_movimiento: "AJUSTE_INICIAL",
            referencia: "ALTA SKU",
            cantidad_unidades: stockUnidadesNuevo,
            stock_resultante: stockUnidadesNuevo,
            costo_unitario_usd: payload.costo_compra_usd,
            usuario_nombre: AppState.user.nombre
          }]);
        }
        showToast("SKU creado en SQL", "success");
      }

      await App.reloadAll();
    });

    document.getElementById("btn-reset-prod").addEventListener("click", () => {
      document.getElementById("prod-id").value = "";
      document.getElementById("form-producto").reset();
      this.syncStockInputUI();
    });
  },

  editProd(id) {
    const p = AppState.productos.find(x => x.id === id);
    if (!p) return;
    const upe = Math.max(1, Number(p.unidades_por_empaque || 1));
    const stockUnd = Number(p.stock_unidades || 0);
    const meta = this.getStockInputMeta(p.presentacion, upe);
    const cajasCompletas = meta.esEmpaque ? Math.floor(stockUnd / upe) : 0;
    const unidadesSueltas = meta.esEmpaque ? (stockUnd % upe) : stockUnd;

    document.getElementById("prod-id").value = p.id;
    document.getElementById("prod-sku").value = p.sku;
    document.getElementById("prod-nombre").value = p.nombre;
    document.getElementById("prod-cat").value = p.categoria_id || "";
    document.getElementById("prod-prov").value = p.proveedor_id || "";
    document.getElementById("prod-pres").value = p.presentacion;
    document.getElementById("prod-upe").value = upe;
    document.getElementById("prod-stock-emp").value = cajasCompletas;
    document.getElementById("prod-stock-und").value = unidadesSueltas;
    document.getElementById("prod-img").value = p.imagen_url || "";
    document.getElementById("prod-pcompra").value = p.costo_compra_usd;
    document.getElementById("prod-pnormal").value = p.precio_normal_usd;
    document.getElementById("prod-pmay").value = p.precio_mayorista_usd;
    document.getElementById("prod-pdist").value = p.precio_distribuidor_usd;
    document.getElementById("prod-lleva-cas").checked = Boolean(p.lleva_casillero);
    document.getElementById("prod-tipo-cas").value = p.tipo_casillero_id || "";

    this.syncStockInputUI();
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  async toggleProd(id, activo) {
    if (!hasPerm("productos", "editar")) return showToast("Sin permiso", "error");
    const { error } = await supabaseClient.from("productos").update({ activo }).eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("Estado actualizado", "success");
    await App.reloadAll();
  },

  async deleteProd(id) {
    if (!hasPerm("productos", "eliminar")) return showToast("Sin permiso para eliminar", "error");
    if (!confirm("¿Eliminar este SKU?")) return;
    const { error } = await supabaseClient.from("productos").delete().eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("SKU eliminado", "success");
    await App.reloadAll();
  },

  openKardex(prodId) {
    const prod = AppState.productos.find(p => p.id === prodId);
    const movs = AppState.kardex.filter(k => k.producto_id === prodId);
    openModal(`Historial de Cargos y Descargos — ${prod ? prod.nombre : ""}`, `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Fecha / Hora</th>
              <th>Movimiento</th>
              <th>Referencia</th>
              <th>Cantidad (Und)</th>
              <th>Stock Resultante</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            ${movs.length ? movs.map(m => `
              <tr>
                <td>${fmtFechaHora(m.registrado_en)}</td>
                <td><span class="badge ${m.cantidad_unidades >= 0 ? "badge-success" : "badge-warning"}">${escapeHtml(m.tipo_movimiento)}</span></td>
                <td>${escapeHtml(m.referencia || "-")}</td>
                <td><strong>${m.cantidad_unidades >= 0 ? "+" : ""}${m.cantidad_unidades}</strong></td>
                <td>${m.stock_resultante} und</td>
                <td>${escapeHtml(m.usuario_nombre)}</td>
              </tr>
            `).join("") : `<tr><td colspan="6" class="text-center muted">Sin movimientos registrados.</td></tr>`}
          </tbody>
        </table>
      </div>
    `);
  },

  renderCasilleros(target) {
    const tasaDia = Number(AppState.tasaActual || 1);
    let totalVaciosAlm = 0;
    let totalLlenosAlm = 0;
    let totalEnAlmacen = 0;
    let totalEnClientes = 0;
    let totalDebidosProv = 0;
    let totalDisponible = 0;
    let totalVaciosBs = 0;
    let totalVaciosUsd = 0;

    const balances = AppState.tiposCasillero.map(t => {
      const b = this.getCasilleroBalance(t.id);
      const vaciosDisp = Math.max(0, Number(b.vaciosAlmacen || 0));
      const costoBs = Number(t.costo_actual_bs || 0);
      const valVacios = this.calcularValorVacios(vaciosDisp, costoBs, tasaDia);

      totalVaciosAlm += b.vaciosAlmacen;
      totalLlenosAlm += b.llenosAlmacen;
      totalEnAlmacen += b.totalAlmacen;
      totalEnClientes += b.enClientes;
      totalDebidosProv += b.debidosProveedor;
      totalDisponible += b.disponible;
      totalVaciosBs += valVacios.totalBs;
      totalVaciosUsd += valVacios.totalUsd;

      return { tipo: t, ...b, vaciosDisp, costoBs, ...valVacios };
    });

    const cliMap = Object.fromEntries(AppState.clientes.map(c => [c.id, c.razon_social]));
    const provMap = Object.fromEntries(AppState.proveedores.map(p => [p.id, p.nombre]));
    const casMap = Object.fromEntries(AppState.tiposCasillero.map(t => [t.id, t.nombre]));

    target.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">En Almacén (Llenos + Vacíos)</div>
          <div class="kpi-value">${totalEnAlmacen}</div>
          <div class="kpi-sub">Llenos: ${totalLlenosAlm} • Vacíos: ${totalVaciosAlm}</div>
          <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">Vacíos: ${fmtBs(totalVaciosBs)} · <strong>${fmtUSD(totalVaciosUsd)}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Vacíos en Clientes</div>
          <div class="kpi-value">${totalEnClientes}</div>
          <div class="kpi-sub">En préstamo con clientes</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Debidos a Proveedores</div>
          <div class="kpi-value" style="color:var(--danger);">${totalDebidosProv}</div>
          <div class="kpi-sub">Por devolver / pagar</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Casilleros Disponibles</div>
          <div class="kpi-value" style="color:var(--success);">${totalDisponible}</div>
          <div class="kpi-sub">Almacén + Clientes - Proveedores</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3>Crear / Modificar Tipo de Casillero (Costo en Bs.)</h3>
          </div>
          <form id="form-casillero">
            <input type="hidden" id="cas-id" />
            <div class="grid-2">
              <div class="form-group">
                <label>Nombre del Casillero</label>
                <input type="text" id="cas-nombre" placeholder="Ej: Casillero 24x355ml" required />
              </div>
              <div class="form-group">
                <label>Capacidad (Unidades)</label>
                <input type="number" min="1" id="cas-cap" value="24" required />
              </div>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>Costo Fijo Actual (Bs.)</label>
                <input type="number" step="0.01" min="0" id="cas-costo-bs" value="0" required />
              </div>
              <div class="form-group">
                <label>Vacíos en Almacén</label>
                <input type="number" min="0" id="cas-vacios-alm" value="0" required />
              </div>
            </div>
            <div style="display:flex; gap:10px;">
              <button type="submit" class="btn btn-primary">Guardar Casillero</button>
              <button type="button" class="btn btn-outline" id="btn-reset-cas">Limpiar</button>
            </div>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>Historial de Costos Fijados (Bs.)</h3>
          </div>
          <div class="table-responsive" style="max-height:240px;">
            <table>
              <thead>
                <tr>
                  <th>Casillero</th>
                  <th>Costo Bs.</th>
                  <th>Usuario</th>
                  <th>Fecha / Hora</th>
                </tr>
              </thead>
              <tbody>
                ${AppState.historialCasilleros.map(h => `
                  <tr>
                    <td>${escapeHtml(casMap[h.tipo_casillero_id] || "-")}</td>
                    <td><strong>${fmtBs(h.costo_bs)}</strong></td>
                    <td>${escapeHtml(h.usuario_nombre)}</td>
                    <td>${fmtFechaHora(h.registrado_en)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Existencia por Tipo de Casillero</h3>
          <span class="muted" style="font-size:0.78rem;">Tasa del día: <strong>${fmtTasa(tasaDia)}</strong></span>
        </div>
        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Tipo de Casillero</th>
                <th>Costo Bs.</th>
                <th>Llenos Alm.</th>
                <th>Vacíos Alm.</th>
                <th>Total Almacén</th>
                <th>En Clientes</th>
                <th>Debidos a Prov.</th>
                <th>Total Disponible</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              ${balances.map(b => `
                <tr>
                  <td><strong>${escapeHtml(b.tipo.nombre)}</strong> (${b.tipo.capacidad_unidades} und)</td>
                  <td>${fmtBs(b.costoBs)}</td>
                  <td>${b.llenosAlmacen}</td>
                  <td>
                    <div><strong>${b.vaciosAlmacen}</strong></div>
                    ${this.renderMiniTotalVacios(b.vaciosDisp, b.costoBs, tasaDia)}
                  </td>
                  <td><strong>${b.totalAlmacen}</strong></td>
                  <td>${b.enClientes}</td>
                  <td>${b.debidosProveedor}</td>
                  <td>
                    <div><strong>${b.disponible}</strong></div>
                    ${this.renderMiniTotalVacios(b.vaciosDisp, b.costoBs, tasaDia)}
                  </td>
                  <td><button class="btn btn-outline btn-sm" onclick="ProductosModule.editCasillero(${b.tipo.id})">Editar</button></td>
                </tr>
              `).join("")}
            </tbody>
            <tfoot>
              <tr style="background:#f8fafc; font-weight:700;">
                <td>TOTALES</td>
                <td>-</td>
                <td>${totalLlenosAlm}</td>
                <td>
                  <div>${totalVaciosAlm}</div>
                  <div style="font-size:0.72rem; line-height:1.25; color:#475569; margin-top:2px; font-weight:600;">
                    ${fmtBs(totalVaciosBs)} · <strong>${fmtUSD(totalVaciosUsd)}</strong>
                  </div>
                </td>
                <td>${totalEnAlmacen}</td>
                <td>${totalEnClientes}</td>
                <td>${totalDebidosProv}</td>
                <td>
                  <div>${totalDisponible}</div>
                  <div style="font-size:0.72rem; line-height:1.25; color:#475569; margin-top:2px; font-weight:600;">
                    ${fmtBs(totalVaciosBs)} · <strong>${fmtUSD(totalVaciosUsd)}</strong>
                  </div>
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Movimientos, Préstamos y Pagos de Casilleros</h3>
        </div>
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Vista / Filtro Principal</label>
            <select id="flt-cas-vista">
              <option value="">Todos los movimientos</option>
              <option value="en_clientes">Casilleros en clientes</option>
              <option value="pagos_clientes">Pagos de casilleros clientes</option>
              <option value="en_proveedores">Casilleros en proveedores</option>
              <option value="pagos_proveedores">Pagos de casilleros proveedores</option>
            </select>
          </div>
          <div class="form-group">
            <label>Cliente</label>
            <select id="flt-cas-cli">
              <option value="">Todos los clientes</option>
              ${AppState.clientes.map(c => `<option value="${c.id}">${escapeHtml(c.razon_social)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tipo de Casillero</label>
            <select id="flt-cas-tipo">
              <option value="">Todos los tipos</option>
              ${AppState.tiposCasillero.map(t => `<option value="${t.id}">${escapeHtml(t.nombre)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Desde / Hasta Fecha</label>
            <div style="display:flex; gap:6px;">
              <input type="date" id="flt-cas-desde" />
              <input type="date" id="flt-cas-hasta" />
            </div>
          </div>
        </div>

        <div class="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Entidad</th>
                <th>Cliente / Proveedor</th>
                <th>Tipo Casillero</th>
                <th>Operación</th>
                <th>Cantidad</th>
                <th>Monto Bs.</th>
                <th>Ref / Banco</th>
              </tr>
            </thead>
            <tbody id="tbody-mov-casilleros">
              ${this.renderMovCasRows(AppState.movimientosCasilleros, cliMap, provMap, casMap)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindCasilleroEvents(cliMap, provMap, casMap);
  },

  renderMovCasRows(list, cliMap, provMap, casMap) {
    if (!list.length) {
      return `<tr><td colspan="8" class="text-center muted">No hay movimientos de casilleros para este filtro.</td></tr>`;
    }
    return list.map(m => {
      const entidadNombre = m.entidad === "CLIENTE"
        ? (cliMap[m.cliente_id] || "Cliente")
        : (provMap[m.proveedor_id] || "Proveedor");
      return `
        <tr>
          <td>${fmtFechaHora(m.fecha_movimiento)}</td>
          <td><span class="badge badge-info">${escapeHtml(m.entidad)}</span></td>
          <td><strong>${escapeHtml(entidadNombre)}</strong></td>
          <td>${escapeHtml(casMap[m.tipo_casillero_id] || "-")}</td>
          <td>${escapeHtml(m.tipo_movimiento)}</td>
          <td><strong>${m.cantidad}</strong></td>
          <td>${Number(m.monto_bs || 0) > 0 ? fmtBs(m.monto_bs) : "-"}</td>
          <td>${escapeHtml([m.banco, m.referencia].filter(Boolean).join(" / ") || "-")}</td>
        </tr>
      `;
    }).join("");
  },

  bindCasilleroEvents(cliMap, provMap, casMap) {
    const filterMovs = () => {
      const vista = document.getElementById("flt-cas-vista").value;
      const cli = document.getElementById("flt-cas-cli").value;
      const tipo = document.getElementById("flt-cas-tipo").value;
      const desde = document.getElementById("flt-cas-desde").value;
      const hasta = document.getElementById("flt-cas-hasta").value;

      const filtered = AppState.movimientosCasilleros.filter(m => {
        const fDate = (m.fecha_movimiento || "").slice(0, 10);
        if (cli && String(m.cliente_id) !== cli) return false;
        if (tipo && String(m.tipo_casillero_id) !== tipo) return false;
        if (desde && fDate < desde) return false;
        if (hasta && fDate > hasta) return false;

        if (vista === "en_clientes") return m.entidad === "CLIENTE" && m.tipo_movimiento === "PRESTAMO_FACTURA";
        if (vista === "pagos_clientes") return m.entidad === "CLIENTE" && (m.tipo_movimiento === "PAGO_BS" || m.tipo_movimiento === "DEVOLUCION_FISICA");
        if (vista === "en_proveedores") return m.entidad === "PROVEEDOR" && m.tipo_movimiento === "DEUDA_COMPRA";
        if (vista === "pagos_proveedores") return m.entidad === "PROVEEDOR" && (m.tipo_movimiento === "PAGO_BS" || m.tipo_movimiento === "DEVOLUCION_FISICA");
        return true;
      });

      document.getElementById("tbody-mov-casilleros").innerHTML = this.renderMovCasRows(filtered, cliMap, provMap, casMap);
    };

    ["flt-cas-vista", "flt-cas-cli", "flt-cas-tipo", "flt-cas-desde", "flt-cas-hasta"].forEach(id => {
      document.getElementById(id).addEventListener("change", filterMovs);
    });

    document.getElementById("form-casillero").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("casilleros", "editar")) return showToast("Sin permiso para casilleros", "error");

      const id = document.getElementById("cas-id").value;
      const nombre = document.getElementById("cas-nombre").value.trim();
      const cap = parseInt(document.getElementById("cas-cap").value, 10) || 24;
      const costoBs = parseFloat(document.getElementById("cas-costo-bs").value) || 0;
      const vaciosAlm = parseInt(document.getElementById("cas-vacios-alm").value, 10) || 0;

      if (id) {
        const { error } = await supabaseClient.from("tipos_casillero").update({
          nombre,
          capacidad_unidades: cap,
          costo_actual_bs: costoBs,
          stock_almacen_vacios: vaciosAlm
        }).eq("id", parseInt(id, 10));
        if (error) return showToast(error.message, "error");

        await supabaseClient.from("historial_precio_casillero").insert([{
          tipo_casillero_id: parseInt(id, 10),
          costo_bs: costoBs,
          usuario_nombre: AppState.user.nombre
        }]);
        showToast("Casillero actualizado y precio registrado en historial", "success");
      } else {
        const { data, error } = await supabaseClient.from("tipos_casillero").insert([{
          nombre,
          capacidad_unidades: cap,
          costo_actual_bs: costoBs,
          stock_almacen_vacios: vaciosAlm,
          creado_por: AppState.user.nombre
        }]).select().single();
        if (error) return showToast(error.message, "error");

        await supabaseClient.from("historial_precio_casillero").insert([{
          tipo_casillero_id: data.id,
          costo_bs: costoBs,
          usuario_nombre: AppState.user.nombre
        }]);
        showToast("Tipo de casillero creado", "success");
      }

      await App.reloadAll();
    });

    document.getElementById("btn-reset-cas").addEventListener("click", () => {
      document.getElementById("cas-id").value = "";
      document.getElementById("form-casillero").reset();
    });
  },

  editCasillero(id) {
    const t = AppState.tiposCasillero.find(x => x.id === id);
    if (!t) return;
    document.getElementById("cas-id").value = t.id;
    document.getElementById("cas-nombre").value = t.nombre;
    document.getElementById("cas-cap").value = t.capacidad_unidades;
    document.getElementById("cas-costo-bs").value = t.costo_actual_bs;
    document.getElementById("cas-vacios-alm").value = t.stock_almacen_vacios;
    window.scrollTo({ top: 0, behavior: "smooth" });
  },

  renderCatProv(target) {
    target.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Categorías de Productos</h3></div>
          <form id="form-categoria" style="display:flex; gap:8px; margin-bottom:14px;">
            <input type="text" id="cat-nombre" placeholder="Nueva categoría..." required />
            <button type="submit" class="btn btn-primary">Agregar</button>
          </form>
          <div class="table-responsive">
            <table>
              <thead><tr><th>Categoría</th><th>Estado</th><th>Acciones</th></tr></thead>
              <tbody>
                ${AppState.categorias.length ? AppState.categorias.map(c => `
                  <tr>
                    <td><strong>${escapeHtml(c.nombre)}</strong></td>
                    <td><span class="badge badge-success">Activa</span></td>
                    <td class="actions-cell">
                      <button type="button" class="btn btn-outline btn-sm" onclick="ProductosModule.editCategoria(${c.id})">Editar</button>
                      <button type="button" class="btn btn-danger btn-sm" onclick="ProductosModule.deleteCategoria(${c.id})">Eliminar</button>
                    </td>
                  </tr>
                `).join("") : `<tr><td colspan="3" class="text-center muted">No hay categorías registradas.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Proveedores</h3></div>
          <form id="form-proveedor">
            <input type="hidden" id="prov-id" />
            <div class="grid-2">
              <div class="form-group"><label>RIF</label><input type="text" id="prov-rif" required /></div>
              <div class="form-group"><label>Nombre / Empresa</label><input type="text" id="prov-nombre" required /></div>
            </div>
            <div class="grid-2">
              <div class="form-group"><label>Teléfono</label><input type="text" id="prov-tel" /></div>
              <div class="form-group"><label>Días de Crédito</label><input type="number" min="0" id="prov-dias" value="0" /></div>
            </div>
            <button type="submit" class="btn btn-primary">Guardar Proveedor</button>
          </form>

          <div class="table-responsive" style="margin-top:14px;">
            <table>
              <thead><tr><th>RIF</th><th>Proveedor</th><th>Crédito</th><th>Acción</th></tr></thead>
              <tbody>
                ${AppState.proveedores.map(p => `
                  <tr>
                    <td>${escapeHtml(p.rif)}</td>
                    <td><strong>${escapeHtml(p.nombre)}</strong></td>
                    <td>${p.dias_credito} días</td>
                    <td><button class="btn btn-outline btn-sm" onclick="ProductosModule.editProv(${p.id})">Editar</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById("form-categoria").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!hasPerm("productos", "crear")) return showToast("Sin permiso para crear categorías", "error");
      const nombre = document.getElementById("cat-nombre").value.trim();
      if (!nombre) return;
      const { error } = await supabaseClient.from("categorias").insert([{ nombre }]);
      if (error) return showToast(error.message, "error");
      showToast("Categoría agregada", "success");
      await App.reloadAll();
    });

    document.getElementById("form-proveedor").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("prov-id").value;
      const payload = {
        rif: document.getElementById("prov-rif").value.trim(),
        nombre: document.getElementById("prov-nombre").value.trim(),
        telefono: document.getElementById("prov-tel").value.trim(),
        dias_credito: parseInt(document.getElementById("prov-dias").value, 10) || 0
      };
      const res = id
        ? await supabaseClient.from("proveedores").update(payload).eq("id", parseInt(id, 10))
        : await supabaseClient.from("proveedores").insert([{ ...payload, creado_por: AppState.user.nombre }]);
      if (res.error) return showToast(res.error.message, "error");
      showToast("Proveedor guardado", "success");
      await App.reloadAll();
    });
  },

  editCategoria(id) {
    if (!hasPerm("productos", "editar")) return showToast("Sin permiso para editar categorías", "error");
    const cat = AppState.categorias.find(c => c.id === id);
    if (!cat) return;

    openModal("Editar Categoría", `
      <form id="form-edit-categoria">
        <div class="form-group">
          <label>Nombre de la Categoría</label>
          <input type="text" id="edit-cat-nombre" value="${escapeHtml(cat.nombre)}" required />
        </div>
        <button type="submit" class="btn btn-primary">Guardar Cambios</button>
      </form>
    `);

    document.getElementById("form-edit-categoria").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nuevoNombre = document.getElementById("edit-cat-nombre").value.trim();
      if (!nuevoNombre) return;
      const { error } = await supabaseClient.from("categorias").update({ nombre: nuevoNombre }).eq("id", id);
      if (error) return showToast(error.message, "error");
      closeModal();
      showToast("Categoría actualizada", "success");
      await App.reloadAll();
    });
  },

  async deleteCategoria(id) {
    if (!hasPerm("productos", "eliminar")) return showToast("Sin permiso para eliminar categorías", "error");
    if (!confirm("¿Eliminar esta categoría? Los productos asociados quedarán sin categoría.")) return;
    const { error } = await supabaseClient.from("categorias").delete().eq("id", id);
    if (error) return showToast(error.message, "error");
    showToast("Categoría eliminada", "success");
    await App.reloadAll();
  },

  editProv(id) {
    const p = AppState.proveedores.find(x => x.id === id);
    if (!p) return;
    document.getElementById("prov-id").value = p.id;
    document.getElementById("prov-rif").value = p.rif;
    document.getElementById("prov-nombre").value = p.nombre;
    document.getElementById("prov-tel").value = p.telefono || "";
    document.getElementById("prov-dias").value = p.dias_credito || 0;
  }
};
