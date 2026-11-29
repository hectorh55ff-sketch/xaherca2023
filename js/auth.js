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
      padding: 7px 14px;
      font-size: 0.85rem;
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
    .btn-primary-admin {
      background-color: #1d4ed8;
    }
    .btn-editar-usr {
      background-color: #b45309;
    }
    .btn-desactivar-usr,
    .btn-secundario-admin {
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

function abrirModalAdmin(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.style.display = 'flex';
}

function cerrarModalAdmin(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.style.display = 'none';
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
              <label for="file-logo-header" style="font-weight:normal; font-size:12px;">O subir imagen desde tu PC</label>
              <input id="file-logo-header" type="file" accept="image/*" onchange="subirLogoEmpresaArchivo(event, 'header')" />
            </div>
            <div>
              <label for="emp-logo-docs">URL Logo Facturas / Listas de Precios</label>
              <input id="emp-logo-docs" type="url" placeholder="https://..." />
              <label for="file-logo-docs" style="font-weight:normal; font-size:12px;">O subir imagen desde tu PC</label>
              <input id="file-logo-docs" type="file" accept="image/*" onchange="subirLogoEmpresaArchivo(event, 'docs')" />
            </div>
          </div>

          <button type="submit" class="btn-accion-admin btn-primary-admin" style="margin-top:12px;">Guardar Empresa</button>
          <div id="msg-empresa" class="ok-msg"></div>
        </form>
      </div>

      <div id="card-tasa-cambio" class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <h4 style="margin:0;">Tasa de Cambio del Día e Histórico</h4>
          <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalTasa()">
            + Agregar / Actualizar Tasa
          </button>
        </div>
        <div id="msg-tasa" class="ok-msg"></div>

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

      <!-- VENTANA FLOTANTE PARA TASA DE CAMBIO -->
      <div id="modal-tasa-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px;">
        <div class="card" style="width:100%; max-width:480px; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
            <h4 id="titulo-modal-tasa" style="margin:0;">Registrar Tasa de Cambio</h4>
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalAdmin('modal-tasa-overlay')">Cerrar</button>
          </div>

          <form onsubmit="guardarTasaDia(event)" style="margin-top:12px;">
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
            <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:10px;">
              <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalAdmin('modal-tasa-overlay')">Cancelar</button>
              <button type="submit" class="btn-accion-admin btn-activar-usr">Guardar Tasa</button>
            </div>
          </form>
        </div>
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
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <h4 style="margin:0;">Usuarios y Permisos</h4>
          <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalCrearUsuario()">
            + Nuevo Usuario
          </button>
        </div>
        <div id="msg-usuario" class="ok-msg"></div>

        <!-- VENTANA FLOTANTE PARA CREAR USUARIO -->
        <div id="modal-crear-usuario-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
          <div class="card" style="width:100%; max-width:780px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e5e7eb; padding-bottom:10px;">
              <h4 style="margin:0;">Crear Nuevo Usuario</h4>
              <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalAdmin('modal-crear-usuario-overlay')">Cerrar</button>
            </div>

            <form id="form-crear-usuario" onsubmit="crearUsuarioConPermisos(event)" style="margin-top:12px;">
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
              <div class="grid">${checksPermisos}</div>

              <div style="margin-top:16px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
                <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalAdmin('modal-crear-usuario-overlay')">Cancelar</button>
                <button type="submit" class="btn-accion-admin btn-activar-usr">Crear Usuario</button>
              </div>
            </form>
          </div>
        </div>

        <div id="panel-editar-usuario" class="card" style="display:none; margin-top:20px; background:#f9fafb; border:1px solid #cbd5e1; box-shadow:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <h4 style="margin:0;">Detalle y Edición de Usuario</h4>
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarPanelEditarUsuario()">Cerrar</button>
          </div>

          <div id="info-auditoria-usuario" style="padding:10px 12px; background:#ffffff; border:1px solid #e5e7eb; border-radius:6px; margin-bottom:14px; font-size:0.92em;"></div>

          <form onsubmit="guardarEdicionUsuario(event)">
            <input id="edit-usr-id" type="hidden" />
            <div class="grid">
              <div>
                <label for="edit-usr-nombre">Nombre completo</label>
                <input id="edit-usr-nombre" type="text" required />
              </div>
              <div>
                <label for="edit-usr-usuario">Usuario (login)</label>
                <input id="edit-usr-usuario" type="text" required />
              </div>
              <div>
                <label for="edit-usr-clave">Nueva contraseña (opcional)</label>
                <input id="edit-usr-clave" type="password" placeholder="Dejar vacío para mantener la actual" />
              </div>
              <div>
                <label for="edit-usr-rol">Rol</label>
                <select id="edit-usr-rol">
                  <option value="vendedor">Vendedor</option>
                  <option value="administracion">Administración</option>
                  <option value="logistica">Consolidación / Carga</option>
                  <option value="cobranzas">Cobranzas</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <div>
                <label for="edit-usr-telefono">Teléfono</label>
                <input id="edit-usr-telefono" type="text" />
              </div>
              <div>
                <label for="edit-usr-correo">Correo electrónico</label>
                <input id="edit-usr-correo" type="email" />
              </div>
              <div>
                <label for="edit-usr-estado">Estado</label>
                <select id="edit-usr-estado">
                  <option value="true">Activo</option>
                  <option value="false">Inactivo</option>
                </select>
              </div>
            </div>

            <label for="edit-usr-direccion">Dirección</label>
            <textarea id="edit-usr-direccion" rows="2"></textarea>

            <label>Permisos habilitados</label>
            <div class="grid">${checksEditarPermisos}</div>

            <div style="margin-top:12px; display:flex; gap:10px;">
              <button type="submit" class="btn-accion-admin btn-primary-admin">Guardar Cambios</button>
              <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarPanelEditarUsuario()">Cancelar</button>
            </div>
            <div id="msg-editar-usuario" class="ok-msg"></div>
          </form>
        </div>

        <table style="margin-top:16px;">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Rol</th>
              <th>Teléfono</th>
              <th>Correo</th>
              <th>Dirección</th>
              <th>Creado por</th>
              <th>Fecha creación</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody id="tabla-usuarios">
            <tr><td colspan="10">Cargando usuarios...</td></tr>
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

async function subirLogoEmpresaArchivo(event, destino) {
  const archivo = event.target && event.target.files ? event.target.files[0] : null;
  const msg = document.getElementById('msg-empresa');
  if (!archivo) return;

  if (!archivo.type.startsWith('image/')) {
    alert('Selecciona un archivo de imagen válido (PNG, JPG, WEBP).');
    event.target.value = '';
    return;
  }

  if (archivo.size > 2 * 1024 * 1024) {
    alert('La imagen supera los 2 MB. Elige una imagen más ligera.');
    event.target.value = '';
    return;
  }

  const extension = (archivo.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const nombreArchivo = `logo-${destino}-${Date.now()}.${extension}`;

  if (msg) msg.textContent = 'Subiendo logo...';

  const { error: uploadError } = await db.storage
    .from('logos-empresa')
    .upload(nombreArchivo, archivo, {
      cacheControl: '3600',
      upsert: true,
      contentType: archivo.type
    });

  if (uploadError) {
    if (msg) msg.textContent = '';
    alert('Error al subir logo: ' + uploadError.message);
    event.target.value = '';
    return;
  }

  const { data: urlData } = db.storage
    .from('logos-empresa')
    .getPublicUrl(nombreArchivo);

  const urlPublica = urlData && urlData.publicUrl ? urlData.publicUrl : '';
  const inputUrl = document.getElementById(destino === 'header' ? 'emp-logo-header' : 'emp-logo-docs');
  if (inputUrl && urlPublica) {
    inputUrl.value = urlPublica;
  }

  if (msg) {
    msg.textContent = 'Logo subido. Haz clic en "Guardar Empresa" para aplicarlo a todos.';
  }
  event.target.value = '';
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

function abrirModalTasa(fechaPrevia = null, tasaPrevia = null) {
  const titulo = document.getElementById('titulo-modal-tasa');
  const inputFecha = document.getElementById('tasa-fecha');
  const inputValor = document.getElementById('tasa-valor');

  if (titulo) titulo.textContent = fechaPrevia ? `Editar Tasa (${fechaPrevia})` : 'Registrar Tasa de Cambio';
  if (inputFecha) inputFecha.value = fechaPrevia || obtenerFechaHoyLocal();
  if (inputValor) inputValor.value = tasaPrevia != null ? Number(tasaPrevia) : '';

  abrirModalAdmin('modal-tasa-overlay');
  if (inputValor) inputValor.focus();
}

function editarTasaHistorico(fecha, tasa) {
  abrirModalTasa(fecha, tasa);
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
      registrado_por: typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null
    }, { onConflict: 'fecha' });

  if (error) {
    alert('Error al guardar tasa: ' + error.message);
    return;
  }

  msg.textContent = `Tasa del ${fecha} guardada correctamente.`;
  document.getElementById('tasa-valor').value = '';
  cerrarModalAdmin('modal-tasa-overlay');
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
    tbody.innerHTML = `<tr><td colspan="4">Error: ${escaparHTML(error.message)}</td></tr>`;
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
        <td>${escaparHTML(row.fecha)}</td>
        <td>${escaparHTML(row.moneda_base)} / ${escaparHTML(row.moneda_destino)}</td>
        <td>${formatoVES(row.tasa)}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarTasaHistorico('${fechaEscapada}', ${tasaNumerica})">
            Editar
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function abrirModalCrearUsuario() {
  const form = document.getElementById('form-crear-usuario');
  if (form) form.reset();
  abrirModalAdmin('modal-crear-usuario-overlay');
  const inputNombre = document.getElementById('usr-nombre');
  if (inputNombre) inputNombre.focus();
}

async function crearUsuarioConPermisos(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-usuario');
  msg.textContent = '';

  const creadorId = typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null;
  const creadorNombre = typeof usuarioActual !== 'undefined' && usuarioActual
    ? (usuarioActual.nombre || usuarioActual.usuario || 'Sistema')
    : 'Sistema';

  const nuevoUsuario = {
    nombre: document.getElementById('usr-nombre').value.trim(),
    usuario: document.getElementById('usr-usuario').value.trim(),
    clave_hash: document.getElementById('usr-clave').value.trim(),
    rol: document.getElementById('usr-rol').value,
    telefono: document.getElementById('usr-telefono').value.trim() || null,
    correo: document.getElementById('usr-correo').value.trim() || null,
    direccion: document.getElementById('usr-direccion').value.trim() || null,
    creado_por: creadorId,
    creado_por_nombre: creadorNombre,
    creado_en: new Date().toISOString(),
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
  cerrarModalAdmin('modal-crear-usuario-overlay');
  await cargarListaUsuarios();
}

function cerrarPanelEditarUsuario() {
  const panel = document.getElementById('panel-editar-usuario');
  const msg = document.getElementById('msg-editar-usuario');
  if (msg) msg.textContent = '';
  if (panel) panel.style.display = 'none';
}

async function abrirEditarUsuario(usuarioId) {
  const usr = _cacheUsuariosAdmin.find(u => String(u.id) === String(usuarioId));
  if (!usr) return;

  const panel = document.getElementById('panel-editar-usuario');
  const infoAuditoria = document.getElementById('info-auditoria-usuario');
  const msg = document.getElementById('msg-editar-usuario');
  if (msg) msg.textContent = '';

  document.getElementById('edit-usr-id').value = usr.id;
  document.getElementById('edit-usr-nombre').value = usr.nombre || '';
  document.getElementById('edit-usr-usuario').value = usr.usuario || '';
  document.getElementById('edit-usr-clave').value = '';
  document.getElementById('edit-usr-rol').value = usr.rol || 'vendedor';
  document.getElementById('edit-usr-telefono').value = usr.telefono || '';
  document.getElementById('edit-usr-correo').value = usr.correo || '';
  document.getElementById('edit-usr-direccion').value = usr.direccion || '';
  document.getElementById('edit-usr-estado').value = usr.activo ? 'true' : 'false';

  const creadorTexto = usr._creadorResuelto || usr.creado_por_nombre || (usr.creado_por ? `ID #${usr.creado_por}` : 'No registrado');
  const fechaCreacionTexto = formatearFechaHoraLocal(usr.creado_en);

  if (infoAuditoria) {
    infoAuditoria.innerHTML = `
      <strong>Información de registro:</strong><br />
      <span><strong>Creado por:</strong> ${escaparHTML(creadorTexto)}</span> &nbsp;|&nbsp;
      <span><strong>Fecha de creación:</strong> ${escaparHTML(fechaCreacionTexto)}</span> &nbsp;|&nbsp;
      <span><strong>ID:</strong> ${escaparHTML(usr.id)}</span>
    `;
  }

  const checkboxes = Array.from(document.querySelectorAll('.chk-editar-permiso'));
  checkboxes.forEach(chk => {
    chk.checked = false;
  });

  const { data: permisosUsr } = await db
    .from('permisos_usuario')
    .select('clave_permiso, habilitado')
    .eq('usuario_id', usr.id);

  if (Array.isArray(permisosUsr)) {
    const habilitados = new Set(
      permisosUsr.filter(p => p.habilitado !== false).map(p => p.clave_permiso)
    );
    checkboxes.forEach(chk => {
      chk.checked = habilitados.has(chk.value);
    });
  }

  if (panel) {
    panel.style.display = 'block';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function guardarEdicionUsuario(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-editar-usuario');
  if (msg) msg.textContent = '';

  const id = document.getElementById('edit-usr-id').value;
  if (!id) return;

  const payload = {
    nombre: document.getElementById('edit-usr-nombre').value.trim(),
    usuario: document.getElementById('edit-usr-usuario').value.trim(),
    rol: document.getElementById('edit-usr-rol').value,
    telefono: document.getElementById('edit-usr-telefono').value.trim() || null,
    correo: document.getElementById('edit-usr-correo').value.trim() || null,
    direccion: document.getElementById('edit-usr-direccion').value.trim() || null,
    activo: document.getElementById('edit-usr-estado').value === 'true'
  };

  const nuevaClave = document.getElementById('edit-usr-clave').value.trim();
  if (nuevaClave) {
    payload.clave_hash = nuevaClave;
  }

  const { error } = await db
    .from('usuarios')
    .update(payload)
    .eq('id', id);

  if (error) {
    alert('Error al actualizar usuario: ' + error.message);
    return;
  }

  const seleccionados = Array.from(document.querySelectorAll('.chk-editar-permiso:checked')).map(chk => ({
    usuario_id: isNaN(Number(id)) ? id : Number(id),
    clave_permiso: chk.value,
    habilitado: true
  }));

  const { error: delError } = await db
    .from('permisos_usuario')
    .delete()
    .eq('usuario_id', id);

  if (delError) {
    alert('Usuario actualizado, pero hubo un error al limpiar permisos anteriores: ' + delError.message);
  } else if (seleccionados.length > 0) {
    const { error: insError } = await db
      .from('permisos_usuario')
      .insert(seleccionados);

    if (insError) {
      alert('Usuario actualizado, pero hubo un error al guardar los nuevos permisos: ' + insError.message);
    }
  }

  if (msg) {
    msg.textContent = 'Información y permisos del usuario actualizados correctamente.';
  }

  await cargarListaUsuarios();
}

async function alternarEstadoUsuario(usuarioId) {
  const usr = _cacheUsuariosAdmin.find(u => String(u.id) === String(usuarioId));
  if (!usr) return;

  const idActualSesion = typeof usuarioActual !== 'undefined' && usuarioActual ? String(usuarioActual.id) : null;
  if (idActualSesion && String(usr.id) === idActualSesion) {
    alert('No puedes desactivar tu propio usuario mientras tienes la sesión abierta.');
    return;
  }

  const nuevoEstado = !usr.activo;
  const accionTexto = nuevoEstado ? 'activar' : 'desactivar';
  const confirmado = confirm(`¿Seguro que deseas ${accionTexto} al usuario "${usr.nombre || usr.usuario}"?`);
  if (!confirmado) return;

  const { error } = await db
    .from('usuarios')
    .update({ activo: nuevoEstado })
    .eq('id', usr.id);

  if (error) {
    alert(`Error al ${accionTexto} usuario: ` + error.message);
    return;
  }

  const msg = document.getElementById('msg-usuario');
  if (msg) {
    msg.textContent = `Usuario "${usr.usuario}" ${nuevoEstado ? 'activado' : 'desactivado'} correctamente.`;
  }

  await cargarListaUsuarios();
}

async function eliminarUsuario(usuarioId) {
  const usr = _cacheUsuariosAdmin.find(u => String(u.id) === String(usuarioId));
  if (!usr) return;

  const idActualSesion = typeof usuarioActual !== 'undefined' && usuarioActual ? String(usuarioActual.id) : null;
  if (idActualSesion && String(usr.id) === idActualSesion) {
    alert('No puedes eliminar tu propio usuario mientras tienes la sesión abierta.');
    return;
  }

  const confirmado = confirm(
    `¿Estás seguro de eliminar permanentemente al usuario "${usr.nombre || usr.usuario}" (${usr.usuario})?\nEsta acción también eliminará sus permisos asignados.`
  );
  if (!confirmado) return;

  const { error: permError } = await db
    .from('permisos_usuario')
    .delete()
    .eq('usuario_id', usr.id);

  if (permError) {
    alert('Error al eliminar permisos del usuario: ' + permError.message);
    return;
  }

  const { error } = await db
    .from('usuarios')
    .delete()
    .eq('id', usr.id);

  if (error) {
    alert('Error al eliminar usuario: ' + error.message);
    return;
  }

  const editIdInput = document.getElementById('edit-usr-id');
  if (editIdInput && String(editIdInput.value) === String(usr.id)) {
    cerrarPanelEditarUsuario();
  }

  const msg = document.getElementById('msg-usuario');
  if (msg) {
    msg.textContent = `Usuario "${usr.usuario}" eliminado correctamente.`;
  }

  await cargarListaUsuarios();
}

async function cargarListaUsuarios() {
  inyectarEstilosBotonesAdmin();
  const tbody = document.getElementById('tabla-usuarios');
  if (!tbody) return;

  const { data, error } = await db
    .from('usuarios')
    .select('*')
    .order('id', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="10">Error: ${escaparHTML(error.message)}</td></tr>`;
    return;
  }

  if (!data || data.length === 0) {
    _cacheUsuariosAdmin = [];
    tbody.innerHTML = '<tr><td colspan="10">No hay usuarios registrados.</td></tr>';
    return;
  }

  const mapaUsuariosPorId = new Map(data.map(u => [String(u.id), u]));
  const idActualSesion = typeof usuarioActual !== 'undefined' && usuarioActual ? String(usuarioActual.id) : null;

  _cacheUsuariosAdmin = data.map(u => {
    const creadorObj = u.creado_por ? mapaUsuariosPorId.get(String(u.creado_por)) : null;
    const creadorResuelto =
      u.creado_por_nombre ||
      (creadorObj ? (creadorObj.nombre || creadorObj.usuario) : null) ||
      (u.creado_por ? `ID #${u.creado_por}` : 'No registrado');

    return {
      ...u,
      _creadorResuelto: creadorResuelto
    };
  });

  tbody.innerHTML = _cacheUsuariosAdmin.map(u => {
    const idEscapado = String(u.id).replace(/'/g, "\\'");
    const esUsuarioActual = idActualSesion && String(u.id) === idActualSesion;
    const estaActivo = Boolean(u.activo);

    const estadoBadge = estaActivo
      ? '<span class="badge-estado-activo">Activo</span>'
      : '<span class="badge-estado-inactivo">Inactivo</span>';

    const claseEstadoBtn = estaActivo ? 'btn-desactivar-usr' : 'btn-activar-usr';
    const textoEstadoBtn = estaActivo ? 'Desactivar' : 'Activar';

    return `
      <tr>
        <td>${escaparHTML(u.nombre || '')}</td>
        <td>${escaparHTML(u.usuario || '')}</td>
        <td>${escaparHTML(u.rol || '')}</td>
        <td>${escaparHTML(u.telefono || '—')}</td>
        <td>${escaparHTML(u.correo || '—')}</td>
        <td>${escaparHTML(u.direccion || '—')}</td>
        <td>${escaparHTML(u._creadorResuelto)}</td>
        <td>${escaparHTML(formatearFechaHoraLocal(u.creado_en))}</td>
        <td>${estadoBadge}</td>
        <td>
          <div class="acciones-usuario-grupo">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="abrirEditarUsuario('${idEscapado}')">
              Editar
            </button>
            <button
              type="button"
              class="btn-accion-admin ${claseEstadoBtn}"
              ${esUsuarioActual ? 'disabled title="No puedes desactivar tu propia sesión"' : ''}
              onclick="alternarEstadoUsuario('${idEscapado}')"
            >
              ${textoEstadoBtn}
            </button>
            <button
              type="button"
              class="btn-accion-admin btn-eliminar-usr"
              ${esUsuarioActual ? 'disabled title="No puedes eliminar tu propia sesión"' : ''}
              onclick="eliminarUsuario('${idEscapado}')"
            >
              Eliminar
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  inyectarEstilosBotonesAdmin();
  if (typeof db !== 'undefined' && db && typeof db.channel === 'function') {
    iniciarRealtimeAdmin();
  }
});
