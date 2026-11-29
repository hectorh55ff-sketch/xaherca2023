async function guardarClienteSql(event) {
  event.preventDefault();
  const id = document.getElementById('cli-id').value;
  const msg = document.getElementById('msg-cliente');
  if (msg) msg.textContent = '';

  const rifVal = document.getElementById('cli-rif').value.trim();
  const nombreVal = document.getElementById('cli-nombre').value.trim();
  const tipoVal = document.getElementById('cli-tipo').value || 'normal';
  const diasVisitaVal = _obtenerDiasSeleccionadosModalCli();
  const telVal = document.getElementById('cli-telefono').value.trim() || null;
  const correoVal = document.getElementById('cli-correo').value.trim() || null;
  const zonaVal = document.getElementById('cli-zona').value.trim() || null;
  const limiteCredVal = parseFloat(document.getElementById('cli-limite-credito').value) || 0;
  const diasCredVal = parseInt(document.getElementById('cli-dias-credito').value, 10) || 0;
  const envasesCalleVal = parseInt(document.getElementById('cli-envases-calle').value, 10) || 0;
  const dirVal = document.getElementById('cli-direccion').value.trim() || null;

  const basePayload = {
    nombre: nombreVal,
    tipo_cliente: tipoVal,
    telefono: telVal,
    zona: zonaVal,
    limite_credito_usd: limiteCredVal,
    dias_credito: diasCredVal,
    direccion: dirVal
  };

  const variantesRif = [
    { rif: rifVal },
    { cedula: rifVal },
    { identificacion: rifVal },
    {}
  ];

  const variantesEnvases = [
    { envases_en_calle: envasesCalleVal },
    { casilleros_en_calle: envasesCalleVal },
    {}
  ];

  const variantesCorreo = [
    { correo: correoVal },
    { email: correoVal },
    {}
  ];

  const variantesDias = [
    { dias_visita: diasVisitaVal },
    { dias_de_visita: diasVisitaVal },
    { dias_visita: diasVisitaVal.join(', ') },
    {}
  ];

  let errorFinal = null;
  for (const vr of variantesRif) {
    for (const ve of variantesEnvases) {
      for (const vc of variantesCorreo) {
        for (const vd of variantesDias) {
          const pay = { ...basePayload, ...vr, ...ve, ...vc, ...vd };
          const res = id
            ? await db.from('clientes').update(pay).eq('id', id)
            : await db.from('clientes').insert({ ...pay, activo: true, saldo_pendiente_usd: 0 });

          if (!res.error) {
            errorFinal = null;
            break;
          }
          errorFinal = res.error;
        }
        if (!errorFinal) break;
      }
      if (!errorFinal) break;
    }
    if (!errorFinal) break;
  }

  if (errorFinal) {
    alert('Error al guardar cliente en SQL: ' + errorFinal.message);
    return;
  }

  if (msg) msg.textContent = id ? 'Cliente actualizado en SQL.' : 'Cliente registrado en SQL.';
  cerrarModalCliente();
  await cargarClientes();
}
