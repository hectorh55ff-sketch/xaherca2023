// js/admin.js

window.tasaActivaHoy = window.tasaActivaHoy || {
  fecha: null,
  valor: null,
  registro: null
};

let _canalRealtimeAdmin = null;
let _intervaloSyncAdmin = null;

function obtenerFechaHoyLocal() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

async function obtenerTasaActiva(forzarConsulta = false) {
  const hoy = obtenerFechaHoyLocal();

  if (!forzarConsulta && window.tasaActivaHoy.fecha === hoy && window.tasaActivaHoy.valor !== null) {
    return window.tasaActivaHoy.valor;
  }

  const { data: tasaHoy } = await db
    .from('tasas_cambio')
    .select('id, fecha, tasa, moneda_base, moneda_destino')
    .eq('fecha', hoy)
    .maybeSingle();

  if (tasaHoy && tasaHoy.tasa !== null && tasaHoy.tasa !== undefined) {
    window.tasaActivaHoy = {
      fecha: hoy,
      valor: Number(tasaHoy.tasa),
      registro: tasaHoy
    };
    return window.tasaActivaHoy.valor;
  }

  window.tasaActivaHoy = {
    fecha: hoy,
    valor: null,
    registro: null
  };
  return null;
}

function iniciarRealtimeAdmin() {
  if (_canalRealtimeAdmin) {
    return;
  }

  _canalRealtimeAdmin = db
    .channel('sync-admin-tiempo-real')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tasas_cambio' },
      async () => {
        await refrescarHeaderEmpresaYTasa(true);
        if (document.getElementById('tabla-historico-tasas')) {
          await cargarHistoricoTasas();
        }
        if (typeof window.onTasaActualizadaRealtime === 'function') {
          await window.onTasaActualizadaRealtime(window.tasaActivaHoy);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'config_empresa' },
      async () => {
        await refrescarHeaderEmpresaYTasa(true);
        if (document.getElementById('emp-nombre')) {
          await cargarFormularioEmpresa();
        }
      }
    )
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (_canalRealtimeAdmin) {
          db.removeChannel(_canalRealtimeAdmin);
          _canalRealtimeAdmin = null;
        }
      }
    });

  if (!_intervaloSyncAdmin) {
    _intervaloSyncAdmin = setInterval(async () => {
      if (!document.hidden) {
        if (!_canalRealtimeAdmin) {
          iniciarRealtimeAdmin();
        }
        await refrescarHeaderEmpresaYTasa(true);
      }
    }, 30000);
  }
}

async function cargarModuloAdmin() {
  iniciarRealtimeAdmin();
  await refrescarHeaderEmpresaYTasa(true);

  const contenedor = document.getElementById('contenedor-admin');
  if (!contenedor) return;

  if (!tienePermiso('admin_empresa') && !tienePermiso('admin_usuarios')) {
    contenedor.innerHTML = '<p>No tienes permisos para ver la administración.</p>';
    return;
  }

  let html = '';

  if (tienePermiso('admin_empresa')) {
    html += `
      <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
        <h4>Datos de la Empresa y Logos</h4>
        <form onsubmit="guardarConfigEmpresa(event)">
          <div class="grid">
            <div>
              <label for="emp-nombre">Nombre de la empresa</label>
              <input id="emp-nombre" type="text" required />
            </div>
            <div>
              <label for="emp-rif">RIF</label>
              <input id="emp-rif" type="text" />
            </div>
            <div>
              <label for="emp-telefonos">Teléfonos</label>
              <input id="emp-telefonos" type="text" />
            </div>
            <div>
              <label for="emp-correo">Correo</label>
              <input id="emp-correo" type="email" />
            </div>
          </div>
          <label for="emp-direccion">Dirección</label>
          <textarea id="emp-direccion" rows="2"></textarea>

          <div class="grid">
            <div>
              <label for="emp-logo-header">URL Logo Encabezado</label>
              <input id="emp-logo-header" type="url" placeholder="https://..." />
            </div>
            <div>
              <label for="emp-logo-docs">URL Logo Facturas / Listas de Precios</label>
              <input id="emp-logo-docs" type="url" placeholder="https://..." />
            </div>
          </div>

          <button type="submit" class="primary">Guardar Empresa</button>
          <div id="msg-empresa" class="ok-msg"></div>
        </form>
      </div>

      <div id="card-tasa-cambio" class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
        <h4>Tasa de Cambio del Día e Histórico</h4>
        <form onsubmit="guardarTasaDia(event)">
          <div class="grid">
            <div>
              <label for="tasa-fecha">Fecha</label>
              <input id="tasa-fecha" type="date" required />
            </div>
            <div>
              <label for="tasa-valor">Tasa (Bs. por USD)</label>
              <input id="tasa-valor" type="number" step="0.0001" min="0.0001" required />
            </div>
          </div>
          <button type="submit" class="primary">Guardar Tasa</button>
          <div id="msg-tasa" class="ok-msg"></div>
        </form>

        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Par</th>
              <th>Tasa</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody id="tabla-historico-tasas">
            <tr><td colspan="4">Cargando histórico...</td></tr>
          </tbody>
        </table>
      </div>
    `;
  }

  if (tienePermiso('admin_usuarios')) {
    const checksPermisos = PERMISOS_DISPONIBLES.map(p => `
      <label style="font-weight:normal; display:flex; align-items:center; gap:8px; margin-top:4px;">
        <input type="checkbox" class="chk-permiso" value="${p.clave}" style="width:auto;" />
        <span>${p.etiqueta}</span>
      </label>
    `).join('');

    html += `
      <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
        <h4>Usuarios y Permisos</h4>
        <form onsubmit="crearUsuarioConPermisos(event)">
          <div class="grid">
            <div>
              <label for="usr-nombre">Nombre completo</label>
              <input id="usr-nombre" type="text" required />
            </div>
            <div>
              <label for="usr-usuario">Usuario (login)</label>
              <input id="usr-usuario" type="text" required />
            </div>
            <div>
              <label for="usr-clave">Contraseña</label>
              <input id="usr-clave" type="password" required />
            </div>
            <div>
              <label for="usr-rol">Rol</label>
              <select id="usr-rol">
                <option value="vendedor">Vendedor</option>
                <option value="administracion">Administración</option>
                <option value="logistica">Consolidación / Carga</option>
                <option value="cobranzas">Cobranzas</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          <label>Permisos habilitados</label>
          <div class="grid">${checksPermisos}</div>

          <button type="submit" class="primary">Crear Usuario</button>
          <div id="msg-usuario" class="ok-msg"></div>
        </form>

        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Rol</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody id="tabla-usuarios">
            <tr><td colspan="4">Cargando usuarios...</td></tr>
          </tbody>
        </table>
      </div>
    `;
  }

  contenedor.innerHTML = html;

  if (tienePermiso('admin_empresa')) {
    const hoy = obtenerFechaHoyLocal();
    const inputFecha = document.getElementById('tasa-fecha');
    if (inputFecha && !inputFecha.value) inputFecha.value = hoy;
    await cargarFormularioEmpresa();
    await cargarHistoricoTasas();
  }

  if (tienePermiso('admin_usuarios')) {
    await cargarListaUsuarios();
  }
}

async function refrescarHeaderEmpresaYTasa(forzarConsulta = false) {
  iniciarRealtimeAdmin();

  const { data: emp } = await db
    .from('config_empresa')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (emp) {
    const tituloEl = document.getElementById('titulo-empresa');
    if (tituloEl) {
      tituloEl.textContent = emp.nombre_empresa || 'Distribuidora';
    }
    const imgHeader = document.getElementById('logo-encabezado-img');
    if (imgHeader) {
      if (emp.logo_encabezado_url) {
        imgHeader.src = emp.logo_encabezado_url;
        imgHeader.style.display = 'block';
      } else {
        imgHeader.style.display = 'none';
      }
    }
  }

  const hoy = obtenerFechaHoyLocal();
  const valorTasa = await obtenerTasaActiva(forzarConsulta);

  const tasaSpan = document.getElementById('tasa-activa-header');
  if (tasaSpan) {
    if (valorTasa !== null && !Number.isNaN(valorTasa)) {
      tasaSpan.textContent = `Tasa del día (${hoy}): ${formatoVES(valorTasa)}`;
    } else {
      tasaSpan.textContent = `Tasa del día (${hoy}): Sin registrar`;
    }
  }
}

async function cargarFormularioEmpresa() {
  const { data: emp } = await db
    .from('config_empresa')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (!emp) return;
  document.getElementById('emp-nombre').value = emp.nombre_empresa || '';
  document.getElementById('emp-rif').value = emp.rif || '';
  document.getElementById('emp-telefonos').value = emp.telefonos || '';
  document.getElementById('emp-correo').value = emp.correo || '';
  document.getElementById('emp-direccion').value = emp.direccion || '';
  document.getElementById('emp-logo-header').value = emp.logo_encabezado_url || '';
  document.getElementById('emp-logo-docs').value = emp.logo_documentos_url || '';
}

async function guardarConfigEmpresa(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-empresa');
  msg.textContent = '';

  const payload = {
    id: 1,
    nombre_empresa: document.getElementById('emp-nombre').value.trim(),
    rif: document.getElementById('emp-rif').value.trim(),
    telefonos: document.getElementById('emp-telefonos').value.trim(),
    correo: document.getElementById('emp-correo').value.trim(),
    direccion: document.getElementById('emp-direccion').value.trim(),
    logo_encabezado_url: document.getElementById('emp-logo-header').value.trim() || null,
    logo_documentos_url: document.getElementById('emp-logo-docs').value.trim() || null,
    actualizado_en: new Date().toISOString()
  };

  const { error } = await db.from('config_empresa').upsert(payload);
  if (error) {
    alert('Error al guardar empresa: ' + error.message);
    return;
  }

  msg.textContent = 'Datos de empresa guardados correctamente.';
  await refrescarHeaderEmpresaYTasa(true);
}

function editarTasaHistorico(fecha, tasa) {
  const inputFecha = document.getElementById('tasa-fecha');
  const inputValor = document.getElementById('tasa-valor');
  const msg = document.getElementById('msg-tasa');
  const card = document.getElementById('card-tasa-cambio');

  if (inputFecha) inputFecha.value = fecha;
  if (inputValor) {
    inputValor.value = Number(tasa);
    inputValor.focus();
  }
  if (msg) {
    msg.textContent = `Editando tasa del ${fecha}. Modifica el valor y haz clic en "Guardar Tasa".`;
  }
  if (card) {
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function guardarTasaDia(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-tasa');
  msg.textContent = '';

  const fecha = document.getElementById('tasa-fecha').value;
  const tasa = parseFloat(document.getElementById('tasa-valor').value);

  const { error } = await db
    .from('tasas_cambio')
    .upsert({
      fecha,
      tasa,
      moneda_base: 'USD',
      moneda_destino: 'VES',
      registrado_por: usuarioActual ? usuarioActual.id : null
    }, { onConflict: 'fecha' });

  if (error) {
    alert('Error al guardar tasa: ' + error.message);
    return;
  }

  msg.textContent = `Tasa del ${fecha} guardada correctamente.`;
  document.getElementById('tasa-valor').value = '';
  await cargarHistoricoTasas();
  await refrescarHeaderEmpresaYTasa(true);
}

async function cargarHistoricoTasas() {
  const tbody = document.getElementById('tabla-historico-tasas');
  if (!tbody) return;

  const { data, error } = await db
    .from('tasas_cambio')
    .select('fecha, tasa, moneda_base, moneda_destino')
    .order('fecha', { ascending: false })
    .limit(20);

  if (error) {
    tbody.innerHTML = `<tr><td colspan="4">Error: ${error.message}</td></tr>`;
    return;
  }

  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No hay tasas registradas aún.</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(row => {
    const fechaEscapada = String(row.fecha).replace(/'/g, "\\'");
    const tasaNumerica = Number(row.tasa);
    return `
      <tr>
        <td>${row.fecha}</td>
        <td>${row.moneda_base} / ${row.moneda_destino}</td>
        <td>${formatoVES(row.tasa)}</td>
        <td>
          <button type="button" onclick="editarTasaHistorico('${fechaEscapada}', ${tasaNumerica})">
            Editar
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

async function crearUsuarioConPermisos(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-usuario');
  msg.textContent = '';

  const nuevoUsuario = {
    nombre: document.getElementById('usr-nombre').value.trim(),
    usuario: document.getElementById('usr-usuario').value.trim(),
    clave_hash: document.getElementById('usr-clave').value.trim(),
    rol: document.getElementById('usr-rol').value,
    activo: true
  };

  const { data: creado, error } = await db
    .from('usuarios')
    .insert(nuevoUsuario)
    .select('id')
    .single();

  if (error) {
    alert('Error al crear usuario: ' + error.message);
    return;
  }

  const seleccionados = Array.from(document.querySelectorAll('.chk-permiso:checked')).map(chk => ({
    usuario_id: creado.id,
    clave_permiso: chk.value,
    habilitado: true
  }));

  if (seleccionados.length > 0) {
    const { error: permError } = await db.from('permisos_usuario').insert(seleccionados);
    if (permError) {
      alert('Usuario creado, pero hubo un error en permisos: ' + permError.message);
    }
  }

  msg.textContent = 'Usuario y permisos creados correctamente.';
  event.target.reset();
  await cargarListaUsuarios();
}

async function cargarListaUsuarios() {
  const tbody = document.getElementById('tabla-usuarios');
  if (!tbody) return;

  const { data, error } = await db
    .from('usuarios')
    .select('id, nombre, usuario, rol, activo')
    .order('id', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="4">Error: ${error.message}</td></tr>`;
    return;
  }

  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No hay usuarios registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(u => `
    <tr>
      <td>${u.nombre}</td>
      <td>${u.usuario}</td>
      <td>${u.rol}</td>
      <td>${u.activo ? 'Activo' : 'Inactivo'}</td>
    </tr>
  `).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof db !== 'undefined' && db && typeof db.channel === 'function') {
    iniciarRealtimeAdmin();
  }
});
