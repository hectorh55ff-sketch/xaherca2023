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
