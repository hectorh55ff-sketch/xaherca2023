// js/admin.js

window.tasaActivaHoy = window.tasaActivaHoy || {
  fecha: null,
  valor: null,
  registro: null
};

let _canalRealtimeAdmin = null;
let _intervaloSyncAdmin = null;
let _cacheUsuariosAdmin = [];

function inyectarEstilosBotonesAdmin() {
  if (document.getElementById('estilos-botones-admin')) return;

  const style = document.createElement('style');
  style.id = 'estilos-botones-admin';
  style.textContent = `
    .acciones-usuario-grupo {
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: flex-start;
    }
    .btn-accion-admin {
      border: none;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 0.84rem;
      font-weight: 600;
      color: #ffffff;
      cursor: pointer;
      white-space: nowrap;
      line-height: 1.25;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
      transition: transform 0.12s ease, filter 0.15s ease, box-shadow 0.15s ease;
    }
    .btn-accion-admin:hover:not(:disabled) {
      filter: brightness(1.07);
      transform: translateY(-1px);
      box-shadow: 0 3px 6px rgba(0, 0, 0, 0.16);
    }
    .btn-accion-admin:active:not(:disabled) {
      transform: translateY(0);
    }
    .btn-accion-admin:disabled {
      opacity: 0.45;
      cursor: not-allowed;
      box-shadow: none;
    }
    .btn-editar-usr {
      background-color: #b45309;
    }
    .btn-desactivar-usr {
      background-color: #475569;
    }
    .btn-activar-usr {
      background-color: #0f766e;
    }
    .btn-eliminar-usr {
      background-color: #b91c1c;
    }
    .badge-estado-activo {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      background-color: #dcfce7;
      color: #166534;
    }
    .badge-estado-inactivo {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      background-color: #fee2e2;
      color: #991b1b;
    }
  `;
  document.head.appendChild(style);
}

function obtenerFechaHoyLocal() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function formatearFechaHoraLocal(valorFecha) {
  if (!valorFecha) return 'No registrada';
  const fechaObj = new Date(valorFecha);
  if (Number.isNaN(fechaObj.getTime())) return String(valorFecha);
  return fechaObj.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escaparHTML(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'usuarios' },
      async () => {
        if (document.getElementById('tabla-usuarios')) {
          await cargarListaUsuarios();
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
  inyectarEstilosBotonesAdmin();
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
    const listaPermisos = typeof PERMISOS_DISPONIBLES !== 'undefined' ? PERMISOS_DISPONIBLES : [];

    const checksPermisos = listaPermisos.map(p => `
      <label style="font-weight:normal; display:flex; align-items:center; gap:8px; margin-top:4px;">
        <input type="checkbox" class="chk-permiso" value="${escaparHTML(p.clave)}" style="width:auto;" />
        <span>${escaparHTML(p.etiqueta)}</span>
      </label>
    `).join('');

    const checksEditarPermisos = listaPermisos.map(p => `
      <label style="font-weight:normal; display:flex; align-items:center; gap:8px; margin-top:4px;">
        <input type="checkbox" class="chk-editar-permiso" value="${escaparHTML(p.clave)}" style="width:auto;" />
        <span>${escaparHTML(p.etiqueta)}</span>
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
            <div>
              <label for="usr-telefono">Teléfono</label>
              <input id="usr-telefono" type="text" placeholder="Ej: 0414-0000000" />
            </div>
            <div>
              <label for="usr-correo">Correo electrónico</label>
              <input id="usr-correo" type="email" placeholder="correo@ejemplo.com" />
            </div>
          </div>

          <label for="usr-direccion">Dirección</label>
          <textarea id="usr-direccion" rows="2" placeholder="Dirección completa del usuario"></textarea>

          <label>Permisos habilitados</label>
