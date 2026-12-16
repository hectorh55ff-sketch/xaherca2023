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
