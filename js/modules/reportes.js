} else if (this.activeTab === "cxc_individual") {
      const cxcRows = this.getFilteredCxC();
      const casillerosAll = this.getResumenCasilleros();
      const porCliente = new Map();

      for (const r of cxcRows) {
        const cid = Number(r.cliente_id);
        if (!porCliente.has(cid)) {
          const casCli = casillerosAll
            .filter(c => Number(c.cliente_id) === cid)
            .reduce((s, x) => s + Number(x.saldo_pendiente || 0), 0);

          porCliente.set(cid, {
            cliente_id: cid,
            cliente_nombre: r.cliente_nombre,
            rif_cedula: r.rif_cedula || "-",
            zona_ruta: r.zona_ruta || "-",
            facturas_count: 0,
            total_usd: 0,
            abonado_usd: 0,
            saldo_usd: 0,
            vencido_usd: 0,
            max_dias_venc: 0,
            casilleros_pend: casCli
          });
        }
        const c = porCliente.get(cid);
        c.facturas_count += 1;
        c.total_usd += r.total_usd_num;
        c.abonado_usd += r.abonado_usd_num;
        c.saldo_usd += r.saldo_usd_num;
        if (r.dias_vencidos > 0) c.vencido_usd += r.saldo_usd_num;
        if (r.dias_vencidos > c.max_dias_venc) c.max_dias_venc = r.dias_vencidos;
      }

      const clientesResumen = Array.from(porCliente.values()).sort((a, b) => b.saldo_usd - a.saldo_usd);
      const totalFact = clientesResumen.reduce((s, c) => s + c.total_usd, 0);
      const totalAbon = clientesResumen.reduce((s, c) => s + c.abonado_usd, 0);
      const totalSaldo = clientesResumen.reduce((s, c) => s + c.saldo_usd, 0);
      const totalVenc = clientesResumen.reduce((s, c) => s + c.vencido_usd, 0);
      const totalFacturas = clientesResumen.reduce((s, c) => s + c.facturas_count, 0);
      const totalCas = clientesResumen.reduce((s, c) => s + c.casilleros_pend, 0);

      tituloReporte = "Reporte de Cuentas por Cobrar por Cliente (Consolidado)";
      resumenHtml = `
        <div class="kpi-box"><div class="lbl">Clientes</div><div class="val">${clientesResumen.length}</div></div>
        <div class="kpi-box"><div class="lbl">Facturas</div><div class="val">${totalFacturas}</div></div>
        <div class="kpi-box"><div class="lbl">Saldo CxC ($)</div><div class="val">${escapeHtml(fmtUSD(totalSaldo))}</div></div>
        <div class="kpi-box"><div class="lbl">Vencido ($)</div><div class="val">${escapeHtml(fmtUSD(totalVenc))}</div></div>
      `;
      theadHtml = `
        <tr>
          <th>Cliente</th>
          <th>RIF / Cédula</th>
          <th>Ruta</th>
          <th class="num">Fact.</th>
          <th class="num">Total ($)</th>
          <th class="num">Abonado ($)</th>
          <th class="num">Deuda Total ($)</th>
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
              <td>${escapeHtml(c.zona_ruta)}</td>
              <td class="num">${c.facturas_count}</td>
              <td class="num">${escapeHtml(fmtUSD(c.total_usd))}</td>
              <td class="num">${escapeHtml(fmtUSD(c.abonado_usd))}</td>
              <td class="num"><strong>${escapeHtml(fmtUSD(c.saldo_usd))}</strong></td>
              <td class="num">${escapeHtml(fmtUSD(c.vencido_usd))}</td>
              <td class="num">${c.max_dias_venc > 0 ? c.max_dias_venc + " d" : "0 d"}</td>
              <td class="num">${c.casilleros_pend}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="10" class="empty">No hay registros de CxC para exportar.</td></tr>`;
      tfootHtml = `
        <tr>
          <td colspan="3"><strong>TOTAL GENERAL</strong></td>
          <td class="num"><strong>${totalFacturas}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalFact))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalAbon))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalSaldo))}</strong></td>
          <td class="num"><strong>${escapeHtml(fmtUSD(totalVenc))}</strong></td>
          <td class="num">—</td>
          <td class="num"><strong>${totalCas}</strong></td>
        </tr>
      `;
