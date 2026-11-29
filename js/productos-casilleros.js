// js/productos-casilleros.js

function obtenerPlantillaSubpestanaCasilleros() {
  return `
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0;">Casilleros y Envases Retornables</h4>
        <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalCasillero()">
          + Nuevo Tipo de Casillero
        </button>
      </div>
      <div id="msg-casillero" class="ok-msg"></div>

      <table>
        <thead>
          <tr>
            <th>Tipo de Casillero</th>
            <th>Código</th>
            <th>En Almacén</th>
            <th>En Clientes (Préstamos)</th>
            <th>Por Pagar Proveedor</th>
            <th>Total Neto</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-casilleros">
          <tr><td colspan="8">Cargando casilleros...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA CREAR / EDITAR TIPO DE CASILLERO -->
    <div id="modal-casillero-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:680px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-casillero" style="margin:0; font-size:18px;">Crear Nuevo Tipo de Casillero</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Defina el nombre del envase retornable y su existencia inicial en almacén.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cerrar</button>
        </div>

        <form onsubmit="guardarCasillero(event)" style="margin-top:12px;">
          <input id="cas-id" type="hidden" />
          <div class="grid">
            <div>
              <label for="cas-codigo">Identificador / Código</label>
              <input id="cas-codigo" type="text" placeholder="Ej: cesta_malta_24" required />
            </div>
            <div>
              <label for="cas-nombre">Nombre del Tipo de Casillero *</label>
              <input id="cas-nombre" type="text" placeholder="Ej: Cesta Malta 24x" required />
            </div>
          </div>

          <div class="grid">
            <div>
              <label for="cas-stock">En Almacén (und.)</label>
              <input id="cas-stock" type="number" step="1" min="0" value="0" required />
            </div>
            <div>
              <label for="cas-clientes">En Clientes / Préstamos (und.)</label>
              <input id="cas-clientes" type="number" step="1" min="0" value="0" required />
            </div>
            <div>
              <label for="cas-proveedor">Por Pagar Proveedor (und.)</label>
              <input id="cas-proveedor" type="number" step="1" value="0" required />
            </div>
          </div>

          <div>
            <label for="cas-descripcion">Descripción / Observación</label>
            <input id="cas-descripcion" type="text" placeholder="Opcional" />
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cancelar</button>
            <button type="submit" id="btn-guardar-casillero" class="btn-accion-admin btn-activar-usr">Crear Tipo de Casillero</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function abrirModalCasillero(casilleroId = null) {
  const overlay = document.getElementById('modal-casillero-overlay');
  const titulo = document.getElementById('titulo-modal-casillero');
  const btnGuardar = document.getElementById('btn-guardar-casillero');

  if (casilleroId) {
    const { data: c, error } = await db
      .from('casilleros')
      .select('*')
      .eq('id', casilleroId)
      .maybeSingle();

    if (error || !c) {
      alert('No se pudo cargar el casillero desde SQL.');
      return;
    }

    if (titulo) titulo.textContent = `Editar Tipo de Casillero: ${c.codigo || ''}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios Casillero';

    document.getElementById('cas-id').value = c.id;
    document.getElementById('cas-codigo').value = c.codigo || '';
    document.getElementById('cas-nombre').value = c.nombre || '';
    document.getElementById('cas-stock').value = Number(c.stock_almacen || 0);
    document.getElementById('cas-clientes').value = Number(c.en_clientes || 0);
    document.getElementById('cas-proveedor').value = Number(c.por_pagar_proveedor || 0);
    document.getElementById('cas-descripcion').value = c.descripcion || '';
  } else {
    if (titulo) titulo.textContent = 'Crear Nuevo Tipo de Casillero';
    if (btnGuardar) btnGuardar.textContent = 'Crear Tipo de Casillero';

    document.getElementById('cas-id').value = '';
    document.getElementById('cas-codigo').value = '';
    document.getElementById('cas-nombre').value = '';
    document.getElementById('cas-stock').value = '0';
    document.getElementById('cas-clientes').value = '0';
    document.getElementById('cas-proveedor').value = '0';
    document.getElementById('cas-descripcion').value = '';
  }

  if (overlay) {
    overlay.style.display = 'flex';
    document.getElementById('cas-codigo').focus();
  }
}

function cerrarModalCasillero() {
  const overlay = document.getElementById('modal-casillero-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function editarCasillero(id) {
  await abrirModalCasillero(id);
}

async function guardarCasillero(event) {
  event.preventDefault();
  const id = document.getElementById('cas-id').value;
  const msg = document.getElementById('msg-casillero');
  if (msg) msg.textContent = '';

  const payload = {
    codigo: document.getElementById('cas-codigo').value.trim(),
    nombre: document.getElementById('cas-nombre').value.trim(),
    stock_almacen: parseInt(document.getElementById('cas-stock').value, 10) || 0,
    en_clientes: parseInt(document.getElementById('cas-clientes').value, 10) || 0,
    por_pagar_proveedor: parseInt(document.getElementById('cas-proveedor').value, 10) || 0,
    descripcion: document.getElementById('cas-descripcion').value.trim() || null
  };

  const query = id
    ? db.from('casilleros').update(payload).eq('id', id)
    : db.from('casilleros').insert({ ...payload, activo: true });

  const { error } = await query;
  if (error) {
    alert('Error al guardar casillero: ' + error.message);
    return;
  }

  if (msg) msg.textContent = id ? 'Tipo de casillero actualizado correctamente.' : 'Tipo de casillero creado correctamente.';
  cerrarModalCasillero();
  await cargarCasilleros();
  if (typeof _poblarOpcionesEnvaseRetornable === 'function') {
    await _poblarOpcionesEnvaseRetornable();
  }
}

async function alternarEstadoCasillero(id) {
  const { data: c, error: errRead } = await db
    .from('casilleros')
    .select('id, activo')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !c) return;

  const { error } = await db
    .from('casilleros')
    .update({ activo: !c.activo })
    .eq('id', c.id);

  if (error) {
    alert('Error al cambiar estado del casillero: ' + error.message);
    return;
  }
  await cargarCasilleros();
  if (typeof _poblarOpcionesEnvaseRetornable === 'function') {
    await _poblarOpcionesEnvaseRetornable();
  }
}

async function eliminarCasillero(id) {
  const { data: c, error: errRead } = await db
    .from('casilleros')
    .select('id, codigo, nombre')
    .eq('id', id)
    .maybeSingle();

  if (errRead || !c) return;
  if (!confirm(`¿Eliminar el casillero "${c.codigo} - ${c.nombre}"?`)) return;

  const { error } = await db.from('casilleros').delete().eq('id', c.id);
  if (error) {
    alert('Error al eliminar casillero: ' + error.message);
    return;
  }
  await cargarCasilleros();
  if (typeof _poblarOpcionesEnvaseRetornable === 'function') {
    await _poblarOpcionesEnvaseRetornable();
  }
}

async function cargarCasilleros() {
  const tbody = document.getElementById('tabla-casilleros');
  if (!tbody) return;

  const { data, error } = await db.from('casilleros').select('*').order('codigo', { ascending: true });
  if (error) {
    tbody.innerHTML = `<tr><td colspan="8">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  const lista = data || [];
  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8">No hay casilleros registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const activo = Boolean(c.activo);
    const enAlmacen = Number(c.stock_almacen || 0);
    const enClientes = Number(c.en_clientes || 0);
    const porPagar = Number(c.por_pagar_proveedor || 0);
    const totalNeto = enAlmacen + enClientes - porPagar;

    return `
      <tr>
        <td>
          <strong>${_escapar(c.nombre)}</strong>
          ${c.descripcion ? `<br /><small style="color:#6b7280;">${_escapar(c.descripcion)}</small>` : ''}
        </td>
        <td style="color:#6b7280;">${_escapar(c.codigo)}</td>
        <td><strong>${enAlmacen} und.</strong></td>
        <td><strong>${enClientes} und.</strong></td>
        <td><strong>${porPagar} und.</strong></td>
        <td><strong>${totalNeto} und.</strong></td>
        <td><span class="${activo ? 'badge-estado-activo' : 'badge-estado-inactivo'}">${activo ? 'Activo' : 'Inactivo'}</span></td>
        <td>
          <div class="acciones-usuario-grupo">
            <button type="button" class="btn-accion-admin btn-editar-usr" onclick="editarCasillero('${idEsc}')">Editar</button>
            <button type="button" class="btn-accion-admin ${activo ? 'btn-desactivar-usr' : 'btn-activar-usr'}" onclick="alternarEstadoCasillero('${idEsc}')">${activo ? 'Desactivar' : 'Activar'}</button>
            <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="eliminarCasillero('${idEsc}')">Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
