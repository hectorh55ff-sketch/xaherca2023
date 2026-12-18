const FacturaPrint = {
  getResumenCasilleros(fac, dets = []) {
    let snap = fac?.casilleros_snapshot;
    if (typeof snap === "string" && snap.trim()) {
      try {
        snap = JSON.parse(snap);
      } catch (_) {
        snap = null;
      }
    }

    if (snap && Array.isArray(snap.items)) {
      const lista = snap.items.map(x => ({
        tipoId: Number(x.tipoId || 0),
        nombre: String(x.nombre || "Casillero"),
        saldoAnterior: Number(x.saldoAnterior || 0),
        enEstaFactura: Number(x.despachado ?? x.enEstaFactura ?? 0),
        saldoTotal: Number(x.saldoResultante ?? x.saldoTotal ?? 0)
      }));

      const totalConDespacho = Number(
        snap.totales?.saldoResultante ?? lista.reduce((acc, x) => acc + x.saldoTotal, 0)
      );
      const totalDespacho = Number(
        snap.totales?.despachado ?? lista.reduce((acc, x) => acc + x.enEstaFactura, 0)
      );
      const saldoAnterior = Number(
        snap.totales?.saldoAnterior ?? lista.reduce((acc, x) => acc + x.saldoAnterior, 0)
      );

      return {
        lista,
        totalConDespacho,
        totalDespacho,
        saldoAnterior
      };
    }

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
      const cant = Number(m.cantidad || 0);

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

  getTiposRetornoCasilleros() {
    const catalogo = Array.isArray(AppState.tiposCasillero) ? AppState.tiposCasillero : [];
    const activos = catalogo.filter(t => t && t.activo !== false && String(t.nombre || "").trim());

    if (activos.length) {
      return activos.map(t => String(t.nombre).trim());
    }

    return [
      "CASILLERO 1,25LX6U (6 und)",
      "CASILLERO 222MLX36U (36 und)",
      "CASILLERO 350MLX24U (24 und)"
    ];
  },

  renderRetornoCasillerosHtml() {
    const tipos = this.getTiposRetornoCasilleros();
    const filas = tipos
      .map(tipo => `
        <tr>
          <td class="col-retorno-tipo">${escapeHtml(tipo)}</td>
          <td class="col-retorno-cant"></td>
        </tr>
      `)
      .join("");

    return `
      <div class="fac-retorno-box">
        <table class="fac-retorno-table">
          <thead>
            <tr>
              <th colspan="2" class="retorno-titulo">Retorno de Casilleros</th>
            </tr>
            <tr>
              <th>Tipo</th>
              <th class="col-retorno-cant-th">Cantidad</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
    `;
  },

  imprimir(facturaId, autoPrint = true) {
    const fac = (AppState.facturas || []).find(f => Number(f.id) === Number(facturaId));
    if (!fac) {
      if (typeof showToast === "function") showToast("No se encontró la factura para imprimir", "error");
      return;
    }

    const modFac = typeof FacturacionModule !== "undefined" ? FacturacionModule : null;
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
    const casRes = this.getResumenCasilleros(fac, dets);
    const venceTexto = modFac && typeof modFac.getVencimientoDisplay === "function"
      ? modFac.getVencimientoDisplay(fac, cli)
      : (fac.fecha_vencimiento ? fmtFecha(fac.fecha_vencimiento) : "-");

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

    const retornoCasillerosHtml = this.renderRetornoCasillerosHtml();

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
              <div><strong>EMISIÓN:</strong> ${fmtFecha(fac.fecha_emision)} · <strong>VENCE:</strong> ${escapeHtml(venceTexto)}</div>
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

        <div class="fac-bottom-bloque">
          ${retornoCasillerosHtml}

          <div class="fac-print-footer">
            <div class="fac-print-notas">
              <div><strong>Tasa:</strong> ${fmtTasa(tasa)} · <strong>Estado:</strong> ${escapeHtml(fac.estado || "PENDIENTE")} · <strong>Saldo:</strong> ${fmtUSD(saldoUsd)}</div>
              <div class="fac-casilleros-box">
                <strong>Casilleros (saldo por tipo):</strong> ${detalleTiposTexto}
              </div>
              ${fac.observaciones ? `<div class="fac-obs-line"><strong>Obs.:</strong> ${escapeHtml(fac.observaciones)}</div>` : ""}
              <div class="fac-print-firmas">
                <span>Elab.: ${escapeHtml(fac.facturado_por || fac.vendedor_nombre || (AppState.user && AppState.user.nombre) || "-")}</span>
                <span>Firma / Sello: ___________________________</span>
              </div>
            </div>

            <div class="fac-print-totales">
              <div class="tot-row"><span>Total Bs.:</span><strong>${fmtBs(totalBs)}</strong></div>
              <div class="tot-final"><span>TOTAL USD:</span><span>${fmtUSD(totalUsd)}</span></div>
            </div>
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
      <style id="fac-print-style-190">
        #print-area,
        #print-area * {
          box-sizing: border-box;
        }
        #print-area .fac-copia-paginada,
        #print-area .fac-copia-paginada * {
          font-family: Arial, Helvetica, sans-serif;
          font-size: 13px;
          line-height: 1.32;
          color: #0f172a;
        }
        #print-area .fac-copia-paginada {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 215mm;
          padding: 8px 6px;
          height: auto;
          max-height: none;
          overflow: visible;
        }
        #print-area .fac-top-bloque,
        #print-area .fac-bottom-bloque {
          width: 100%;
        }
        #print-area .fac-print-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 14px;
          border-bottom: 2px solid #0f172a;
          padding-bottom: 6px;
          margin-bottom: 8px;
        }
        #print-area .fac-print-membrete h2 {
          margin: 0 0 3px 0;
          font-size: 16.5px;
          font-weight: 700;
        }
        #print-area .fac-print-membrete p {
          margin: 1px 0;
          font-size: 11.5px;
          color: #334155;
        }
        #print-area .fac-print-meta {
          text-align: right;
          font-size: 11.5px;
        }
        #print-area .fac-copia-tag {
          display: inline-block;
          font-size: 11.5px;
          font-weight: 700;
          border: 1.5px solid #0f172a;
          border-radius: 3px;
          padding: 2px 7px;
          margin-bottom: 4px;
        }
        #print-area .fac-print-cliente {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          border-radius: 4px;
          padding: 6px 10px;
          margin-bottom: 8px;
          font-size: 12.5px;
        }
        #print-area .fac-print-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12.5px;
          margin-bottom: 12px;
        }
        #print-area .fac-print-table thead {
          display: table-header-group;
        }
        #print-area .fac-print-table tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #print-area .fac-print-table th,
        #print-area .fac-print-table td {
          border: 1px solid #cbd5e1;
          padding: 5px 7px;
          vertical-align: middle;
          font-size: 12.5px;
        }
        #print-area .fac-print-table th {
          background: #f1f5f9;
          font-weight: 700;
          font-size: 12.5px;
          white-space: nowrap;
        }
        #print-area .fac-print-table td.nowrap {
          white-space: nowrap;
        }
        #print-area .fac-print-table td.col-prod {
          word-break: break-word;
        }
        #print-area .fac-print-table td.col-cas {
          font-size: 11.5px;
          line-height: 1.25;
        }
        #print-area .fac-retorno-box {
          margin-bottom: 8px;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #print-area .fac-retorno-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        #print-area .fac-retorno-table th,
        #print-area .fac-retorno-table td {
          border: 1.2px solid #0f172a;
          padding: 4px 8px;
          font-size: 12px;
        }
        #print-area .fac-retorno-table th.retorno-titulo {
          text-align: center;
          font-weight: 700;
          background: #f8fafc;
        }
        #print-area .fac-retorno-table th {
          text-align: center;
          font-weight: 700;
          background: #f1f5f9;
        }
        #print-area .fac-retorno-table td.col-retorno-tipo {
          text-align: center;
          font-weight: 600;
          width: 72%;
        }
        #print-area .fac-retorno-table th.col-retorno-cant-th,
        #print-area .fac-retorno-table td.col-retorno-cant {
          width: 28%;
          min-width: 90px;
          background: #ffffff;
        }
        #print-area .fac-print-footer {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 14px;
          margin-top: auto;
          padding-top: 8px;
          break-inside: avoid;
          page-break-inside: avoid;
          font-size: 12.5px;
        }
        #print-area .fac-print-notas {
          flex: 1;
        }
        #print-area .fac-casilleros-box {
          margin-top: 5px;
          padding: 4px 8px;
          border: 1px dashed #64748b;
          border-radius: 3px;
          font-size: 11.5px;
        }
        #print-area .fac-obs-line {
          margin-top: 5px;
          font-size: 11.5px;
          color: #334155;
        }
        #print-area .fac-print-firmas {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 8px;
          font-size: 11.5px;
        }
        #print-area .fac-print-totales {
          min-width: 215px;
          border: 1.5px solid #0f172a;
          border-radius: 4px;
          padding: 6px 10px;
          background: #f8fafc;
          font-size: 12.5px;
        }
        #print-area .fac-print-totales .tot-row {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          white-space: nowrap;
        }
        #print-area .fac-print-totales .tot-final {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          margin-top: 4px;
          padding-top: 4px;
          border-top: 1.5px solid #0f172a;
          font-size: 14.5px;
          font-weight: 800;
          white-space: nowrap;
        }
        #print-area .corte-linea-paginada {
          text-align: center;
          font-size: 11.5px;
          color: #475569;
          margin: 10px 0;
          padding: 3px 0;
          border-top: 1px dashed #94a3b8;
          border-bottom: 1px dashed #94a3b8;
          break-inside: avoid;
          page-break-inside: avoid;
          white-space: nowrap;
          overflow: hidden;
        }
        @media print {
          #print-area .no-print {
            display: none !important;
          }
          #print-area .fac-copia-paginada {
            min-height: 235mm !important;
            padding: 4px 0 !important;
          }
          #print-area .fac-copia-paginada,
          #print-area .fac-copia-paginada * {
            font-size: 12.5px !important;
            line-height: 1.28 !important;
          }
          #print-area .fac-print-membrete h2 {
            font-size: 16px !important;
          }
          #print-area .fac-print-membrete p,
          #print-area .fac-print-meta,
          #print-area .fac-copia-tag,
          #print-area .fac-casilleros-box,
          #print-area .fac-obs-line,
          #print-area .fac-print-firmas,
          #print-area .fac-print-table td.col-cas {
            font-size: 11px !important;
          }
          #print-area .fac-retorno-table th,
          #print-area .fac-retorno-table td {
            padding: 3.5px 6px !important;
            font-size: 11.5px !important;
          }
          #print-area .fac-print-totales .tot-final {
            font-size: 14px !important;
          }
          #print-area .fac-print-table th,
          #print-area .fac-print-table td {
            padding: 4px 6px !important;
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
        <strong>Factura ${escapeHtml(fac.numero_factura || fac.id)} — Escala 190% (2 Copias)</strong>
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
Con esto ya tienes el SQL aplicado y ambos módulos (`facturacion.js` y `factura-print.js`) listos para recargar con **Ctrl + F5** y probar una factura con casilleros. ¿Cómo te va con la prueba?
