// js/productos-casilleros.js

function _formatearMontoBsCasillero(valor) {
  const num = Number(valor || 0);
  if (typeof _formatoBsLocal === 'function') {
    return _formatoBsLocal(num);
  }
  return 'Bs. ' + num.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  });
}

function _formatearFechaHoraSqlCasillero(isoStr) {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return String(isoStr);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

async function _obtenerDatosUsuarioSqlCasillero() {
  let nombre = 'Usuario';
  if (typeof _obtenerUsuarioActualNombre === 'function') {
    try {
      const n = await _obtenerUsuarioActualNombre();
      if (n) nombre = n;
    } catch (_) {}
  } else if (typeof usuarioActual !== 'undefined' && usuarioActual) {
    nombre = usuarioActual.nombre || usuarioActual.email || 'Usuario';
  }

  const rawId = typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null;
  const userId = typeof _esUuidValido === 'function' && _esUuidValido(rawId) ? rawId.trim() : null;

  return { nombre, userId };
}

async function _registrarHistorialMontoBsSql({
  casilleroId,
  montoAnteriorBs,
  montoNuevoBs,
  motivo = null
}) {
  const { nombre, userId } = await _obtenerDatosUsuarioSqlCasillero();

  const { error } = await db
    .from('casilleros_monto_historial')
    .insert({
      casillero_id: casilleroId,
      monto_anterior_bs: Number(Number(montoAnteriorBs || 0).toFixed(4)),
      monto_nuevo_bs: Number(Number(montoNuevoBs || 0).toFixed(4)),
      editado_por_id: userId,
      editado_por_nombre: nombre,
      motivo: motivo ? String(motivo).trim() : null
    });

  if (error) {
    throw new Error('No se pudo registrar el historial de monto en Bs. en SQL: ' + error.message);
  }
}

function obtenerPlantillaSubpestanaCasilleros() {
  return `
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0;">Casilleros y Envases Retornables</h4>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="abrirModalHistorialMontoCasillero()">
            Historial Monto Bs.
          </button>
          <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalCasillero()">
            + Nuevo Tipo de Casillero
          </button>
        </div>
      </div>
      <div id="msg-casillero" class="ok-msg"></div>

      <table>
        <thead>
          <tr>
            <th>Tipo de Casillero</th>
            <th>Código</th>
            <th>Monto Bs.</th>
            <th>En Almacén</th>
            <th>En Clientes (Préstamos)</th>
            <th>Por Pagar Proveedor</th>
            <th>Total Neto</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-casilleros">
          <tr><td colspan="9">Cargando casilleros...</td></tr>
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
              Defina el nombre del envase retornable, su monto en Bs. y su existencia inicial en almacén.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cerrar</button>
        </div>

        <form onsubmit="guardarCasillero(event)" style="margin-top:12px;">
          <input id="cas-id" type="hidden" />
          <input id="cas-monto-anterior-bs" type="hidden" value="0" />
          <div class="grid">
            <div>
              <label for="cas-codigo">Identificador / Código</label>
              <input id="cas-codigo" type="text" placeholder="Ej: cesta_malta_24" required />
            </div>
            <div>
              <label for="cas-nombre">Nombre del Tipo de Casillero *</label>
              <input id="cas-nombre" type="text" placeholder="Ej: Cesta Malta 24x" required />
            </div>
            <div>
              <label for="cas-monto-bs">Monto (Bs.) *</label>
              <input id="cas-monto-bs" type="number" step="0.0001" min="0" value="0.0000" required />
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

          <div class="grid">
            <div>
              <label for="cas-motivo-monto">Motivo del Cambio de Monto Bs. (Opcional)</label>
              <input id="cas-motivo-monto" type="text" placeholder="Ej: Ajuste de tarifa de casillero" />
            </div>
            <div>
              <label for="cas-descripcion">Descripción / Observación</label>
              <input id="cas-descripcion" type="text" placeholder="Opcional" />
            </div>
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCasillero()">Cancelar</button>
            <button type="submit" id="btn-guardar-casillero" class="btn-accion-admin btn-activar-usr">Crear Tipo de Casillero</button>
          </div>
        </form>
      </div>
    </div>

    <!-- VENTANA MODAL RÁPIDA PARA EDITAR MONTO EN BS. -->
    <div id="modal-monto-bs-casillero-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:520px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-monto-bs-casillero" style="margin:0; font-size:18px;">Editar Monto en Bs.</h4>
            <p id="subtitulo-modal-monto-bs-casillero" style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Actualiza el monto en Bs. y guarda el registro en el historial SQL.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalMontoBsCasillero()">Cerrar</button>
        </div>

        <form onsubmit="guardarMontoBsCasillero(event)" style="margin-top:12px;">
          <input id="monto-cas-id" type="hidden" />
          <input id="monto-cas-anterior" type="hidden" />

          <div style="margin-bottom:10px; padding:8px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; font-size:13px;">
            Monto actual en SQL: <strong id="texto-monto-actual-casillero">Bs. 0,00</strong>
          </div>

          <div class="grid">
            <div>
              <label for="monto-cas-nuevo">Nuevo Monto (Bs.) *</label>
              <input id="monto-cas-nuevo" type="number" step="0.0001" min="0" required />
            </div>
            <div>
              <label for="monto-cas-motivo">Motivo / Observación (Opcional)</label>
              <input id="monto-cas-motivo" type="text" placeholder="Ej: Actualización de precio de envase" />
            </div>
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalMontoBsCasillero()">Cancelar</button>
            <button type="submit" class="btn-accion-admin btn-activar-usr">Guardar Monto Bs.</button>
          </div>
        </form>
      </div>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA HISTORIAL DE MONTO EN BS. -->
    <div id="modal-historial-monto-casillero-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:920px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-historial-monto-casillero" style="margin:0; font-size:18px;">Historial de Cambios — Monto en Bs.</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Registro auditado desde SQL con usuario, fecha, hora y montos anterior/nuevo.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalHistorialMontoCasillero()">Cerrar</button>
        </div>

        <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div style="min-width:240px; flex:1 1 260px;">
            <label for="filtro-historial-casillero-id" style="font-size:12px; margin-bottom:3px; display:block;">Filtrar por Casillero</label>
            <select id="filtro-historial-casillero-id" onchange="cargarHistorialMontoCasilleroSql()">
              <option value="">Todos los casilleros</option>
            </select>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cargarHistorialMontoCasilleroSql()">
            Actualizar desde SQL
          </button>
        </div>

        <div style="margin-top:12px; overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>Fecha y Hora</th>
                <th>Casillero</th>
                <th>Monto Anterior</th>
                <th>Monto Nuevo</th>
                <th>Editado por</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody id="tabla-historial-monto-casillero">
              <tr><td colspan="6">Cargando historial desde SQL...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function abrirModalCasillero(casilleroId = null) {
  const overlay = document.getElementById('modal-casillero-overlay');
  const titulo = document.getElementById('titulo-modal-casillero');
  const btnGuardar = document.getElementById('btn-guardar-casillero');

  document.getElementById('cas-motivo-monto').value = '';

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

    const montoBsActual = Number(c.monto_bs || 0);
    if (titulo) titulo.textContent = `Editar Tipo de Casillero: ${c.codigo || ''}`;
    if (btnGuardar) btnGuardar.textContent = 'Guardar Cambios Casillero';

    document.getElementById('cas-id').value = c.id;
    document.getElementById('cas-codigo').value = c.codigo || '';
    document.getElementById('cas-nombre').value = c.nombre || '';
    document.getElementById('cas-monto-bs').value = montoBsActual;
    document.getElementById('cas-monto-anterior-bs').value = montoBsActual;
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
    document.getElementById('cas-monto-bs').value = '0';
    document.getElementById('cas-monto-anterior-bs').value = '0';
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

  const montoNuevoBs = Number((parseFloat(document.getElementById('cas-monto-bs').value) || 0).toFixed(4));
  const montoAnteriorBs = Number((parseFloat(document.getElementById('cas-monto-anterior-bs').value) || 0).toFixed(4));
  const motivoMonto = document.getElementById('cas-motivo-monto').value.trim() || null;

  const payload = {
    codigo: document.getElementById('cas-codigo').value.trim(),
    nombre: document.getElementById('cas-nombre').value.trim(),
    monto_bs: montoNuevoBs,
    stock_almacen: parseInt(document.getElementById('cas-stock').value, 10) || 0,
    en_clientes: parseInt(document.getElementById('cas-clientes').value, 10) || 0,
    por_pagar_proveedor: parseInt(document.getElementById('cas-proveedor').value, 10) || 0,
    descripcion: document.getElementById('cas-descripcion').value.trim() || null
  };

  try {
    if (id) {
      const { error } = await db.from('casilleros').update(payload).eq('id', id);
      if (error) {
        alert('Error al guardar casillero: ' + error.message);
        return;
      }

      if (montoNuevoBs !== montoAnteriorBs) {
        await _registrarHistorialMontoBsSql({
          casilleroId: id,
          montoAnteriorBs,
          montoNuevoBs,
          motivo: motivoMonto || 'Actualización desde formulario de casillero'
        });
      }
    } else {
      const { data: creado, error } = await db
        .from('casilleros')
        .insert({ ...payload, activo: true })
        .select('id')
        .single();

      if (error || !creado) {
        alert('Error al crear casillero: ' + (error ? error.message : 'No se devolvió ID'));
        return;
      }

      if (montoNuevoBs !== 0) {
        await _registrarHistorialMontoBsSql({
          casilleroId: creado.id,
          montoAnteriorBs: 0,
          montoNuevoBs,
          motivo: motivoMonto || 'Monto inicial al crear casillero'
        });
      }
    }
  } catch (err) {
    alert(err.message);
    return;
  }

  if (msg) {
    msg.textContent = id ? 'Tipo de casillero actualizado correctamente.' : 'Tipo de casillero creado correctamente.';
  }
  cerrarModalCasillero();
  await cargarCasilleros();
  if (typeof _poblarOpcionesEnvaseRetornable === 'function') {
    await _poblarOpcionesEnvaseRetornable();
  }
}

async function abrirModalMontoBsCasillero(casilleroId) {
  const overlay = document.getElementById('modal-monto-bs-casillero-overlay');
  if (!overlay) return;

  const { data: c, error } = await db
    .from('casilleros')
    .select('id, codigo, nombre, monto_bs')
    .eq('id', casilleroId)
    .maybeSingle();

  if (error || !c) {
    alert('No se pudo consultar el monto en Bs. desde SQL.');
    return;
  }

  const montoActual = Number(c.monto_bs || 0);
  document.getElementById('monto-cas-id').value = c.id;
  document.getElementById('monto-cas-anterior').value = montoActual;
  document.getElementById('monto-cas-nuevo').value = montoActual;
  document.getElementById('monto-cas-motivo').value = '';
  document.getElementById('titulo-modal-monto-bs-casillero').textContent =
    `Editar Monto en Bs. — ${c.codigo || ''} (${c.nombre || ''})`;
  document.getElementById('texto-monto-actual-casillero').textContent =
    _formatearMontoBsCasillero(montoActual);

  overlay.style.display = 'flex';
  document.getElementById('monto-cas-nuevo').focus();
}

function cerrarModalMontoBsCasillero() {
  const overlay = document.getElementById('modal-monto-bs-casillero-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function guardarMontoBsCasillero(event) {
  event.preventDefault();
  const id = document.getElementById('monto-cas-id').value;
  const montoAnteriorBs = Number((parseFloat(document.getElementById('monto-cas-anterior').value) || 0).toFixed(4));
  const montoNuevoBs = Number((parseFloat(document.getElementById('monto-cas-nuevo').value) || 0).toFixed(4));
  const motivo = document.getElementById('monto-cas-motivo').value.trim() || null;
  const msg = document.getElementById('msg-casillero');

  if (!id) return;

  if (montoNuevoBs === montoAnteriorBs) {
    alert('El nuevo monto en Bs. es igual al monto actual en SQL.');
    return;
  }

  try {
    const { error: errUpdate } = await db
      .from('casilleros')
      .update({ monto_bs: montoNuevoBs })
      .eq('id', id);

    if (errUpdate) {
      alert('Error al actualizar monto en Bs.: ' + errUpdate.message);
      return;
    }

    await _registrarHistorialMontoBsSql({
      casilleroId: id,
      montoAnteriorBs,
      montoNuevoBs,
      motivo
    });
  } catch (err) {
    alert(err.message);
    return;
  }

  if (msg) {
    msg.textContent = `Monto en Bs. actualizado a ${_formatearMontoBsCasillero(montoNuevoBs)} y guardado en historial SQL.`;
  }
  cerrarModalMontoBsCasillero();
  await cargarCasilleros();
}

async function abrirModalHistorialMontoCasillero(casilleroIdFiltro = '') {
  const overlay = document.getElementById('modal-historial-monto-casillero-overlay');
  const selectFiltro = document.getElementById('filtro-historial-casillero-id');
  if (!overlay) return;

  const { data: casillerosSql } = await db
    .from('casilleros')
    .select('id, codigo, nombre')
    .order('codigo', { ascending: true });

  if (selectFiltro) {
    selectFiltro.innerHTML = '<option value="">Todos los casilleros</option>' + (casillerosSql || [])
      .map(c => `<option value="${c.id}">${_escapar(c.codigo || '')} - ${_escapar(c.nombre || '')}</option>`)
      .join('');
    selectFiltro.value = casilleroIdFiltro ? String(casilleroIdFiltro) : '';
  }

  overlay.style.display = 'flex';
  await cargarHistorialMontoCasilleroSql();
}

function cerrarModalHistorialMontoCasillero() {
  const overlay = document.getElementById('modal-historial-monto-casillero-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function cargarHistorialMontoCasilleroSql() {
  const tbody = document.getElementById('tabla-historial-monto-casillero');
  const filtroId = document.getElementById('filtro-historial-casillero-id')?.value || '';
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6">Consultando historial en SQL...</td></tr>';

  let query = db
    .from('casilleros_monto_historial')
    .select('*')
    .order('editado_en', { ascending: false })
    .order('id', { ascending: false });

  if (filtroId) {
    query = query.eq('casillero_id', filtroId);
  }

  const [{ data: historial, error }, { data: casillerosSql }] = await Promise.all([
    query,
    db.from('casilleros').select('id, codigo, nombre')
  ]);

  if (error) {
    tbody.innerHTML = `<tr><td colspan="6">Error al leer historial desde SQL: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  const mapaCas = new Map((casillerosSql || []).map(c => [String(c.id), c]));
  const filas = historial || [];

  if (filas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6">No hay registros de cambios de monto en Bs. en SQL.</td></tr>';
    return;
  }

  tbody.innerHTML = filas.map(h => {
    const cas = mapaCas.get(String(h.casillero_id));
    const nombreCas = cas
      ? `<strong>${_escapar(cas.codigo || '')}</strong> — ${_escapar(cas.nombre || '')}`
      : `Casillero #${_escapar(h.casillero_id)}`;

    return `
      <tr>
        <td>${_escapar(_formatearFechaHoraSqlCasillero(h.editado_en))}</td>
        <td>${nombreCas}</td>
        <td>${_formatearMontoBsCasillero(h.monto_anterior_bs)}</td>
        <td><strong>${_formatearMontoBsCasillero(h.monto_nuevo_bs)}</strong></td>
        <td>${_escapar(h.editado_por_nombre || 'Usuario')}</td>
        <td>${_escapar(h.motivo || '—')}</td>
      </tr>
    `;
  }).join('');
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
    tbody.innerHTML = `<tr><td colspan="9">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  const lista = data || [];
  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay casilleros registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const activo = Boolean(c.activo);
    const montoBs = Number(c.monto_bs || 0);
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
        <td>
          <strong>${_formatearMontoBsCasillero(montoBs)}</strong><br />
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
            <button type="button" class="btn-accion-admin btn-editar-usr" style="padding:3px 7px; font-size:11px;" onclick="abrirModalMontoBsCasillero('${idEsc}')">Editar Bs.</button>
            <button type="button" class="btn-accion-admin btn-secundario-admin" style="padding:3px 7px; font-size:11px;" onclick="abrirModalHistorialMontoCasillero('${idEsc}')">Historial</button>
          </div>
        </td>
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
