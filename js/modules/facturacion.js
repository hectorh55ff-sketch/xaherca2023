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
