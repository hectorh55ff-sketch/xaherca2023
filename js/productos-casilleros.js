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

function _esFacturaEliminadaCasillero(compra = null, item = null, mov = null) {
  const estadosBaja = ['eliminada', 'eliminado', 'anulada', 'anulado', 'cancelada', 'cancelado', 'nula', 'nulo', 'borrada', 'borrado'];

  if (compra) {
    if (compra.anulada === true || compra.eliminada === true || compra.activa === false || compra.activo === false) {
      return true;
    }
    const estadoCompra = String(compra.estado || compra.estatus || '').trim().toLowerCase();
    if (estadosBaja.includes(estadoCompra)) return true;

    const textoCompra = `${compra.notas || ''} ${compra.observacion || ''} ${compra.motivo || ''}`.toLowerCase();
    if (/\[(eliminad[oa]|anulad[oa]|cancelad[oa])|factura\s+eliminada|compra\s+eliminada|anulada/i.test(textoCompra)) {
      return true;
    }
  }

  if (item) {
    if (item.anulada === true || item.eliminada === true) return true;
    const estadoItem = String(item.estado || '').trim().toLowerCase();
    if (estadosBaja.includes(estadoItem)) return true;
  }

  if (mov) {
    if (mov.anulada === true || mov.eliminada === true) return true;
    const estadoMov = String(mov.estado || mov.tipo_movimiento || '').trim().toLowerCase();
    if (estadosBaja.includes(estadoMov)) return true;

    const textoMov = `${mov.documento_ref || ''} ${mov.observacion || ''} ${mov.referencia || ''} ${mov.referencia_pago || ''}`.toLowerCase();
    if (/\[(eliminad[oa]|anulad[oa]|cancelad[oa])|eliminad[oa]|anulad[oa]/i.test(textoMov)) {
      return true;
    }
  }

  return false;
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

    <!-- MÓDULO DE REPORTES DE CASILLEROS (100% SQL) -->
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb; margin-top:16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
        <div>
          <h4 style="margin:0;">Reportes de Casilleros</h4>
          <small style="color:#64748b;">Consulta directa a SQL (unificado con cuentas por cobrar y cobranzas; excluye anulados/eliminados).</small>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="btn-rep-cas-clientes" class="btn-accion-admin btn-primary-admin" onclick="seleccionarReporteCasilleros('clientes')">
            Casilleros en Clientes
          </button>
          <button type="button" id="btn-rep-cas-pagos" class="btn-accion-admin btn-secundario-admin" onclick="seleccionarReporteCasilleros('pagos_clientes')">
            Pagos de Casilleros (Clientes)
          </button>
          <button type="button" id="btn-rep-cas-proveedores" class="btn-accion-admin btn-secundario-admin" onclick="seleccionarReporteCasilleros('proveedores')">
            Casilleros Proveedores
          </button>
          <button type="button" id="btn-rep-cas-pagos-prov" class="btn-accion-admin btn-secundario-admin" onclick="seleccionarReporteCasilleros('pagos_proveedores')">
            Pagos de Casilleros (Proveedores)
          </button>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="imprimirReporteCasillerosActual()">
            Imprimir
          </button>
        </div>
      </div>

      <input id="rep-cas-tipo-activo" type="hidden" value="clientes" />

      <div style="padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:12px;">
        <div style="display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap;">
          <div style="flex:0 0 135px; min-width:125px;">
            <label for="rep-cas-desde" style="font-size:11.5px; margin-bottom:2px; display:block;">Fecha Desde</label>
            <input id="rep-cas-desde" type="date" onchange="cargarReporteCasillerosSql()" style="padding:5px 7px; font-size:12px; height:31px;" />
          </div>
          <div style="flex:0 0 135px; min-width:125px;">
            <label for="rep-cas-hasta" style="font-size:11.5px; margin-bottom:2px; display:block;">Fecha Hasta</label>
            <input id="rep-cas-hasta" type="date" onchange="cargarReporteCasillerosSql()" style="padding:5px 7px; font-size:12px; height:31px;" />
          </div>
          <div id="wrap-filtro-rep-cliente" style="flex:1 1 165px; min-width:145px;">
            <label for="rep-cas-cliente" style="font-size:11.5px; margin-bottom:2px; display:block;">Cliente</label>
            <input id="rep-cas-cliente" type="text" placeholder="Buscar cliente..." oninput="cargarReporteCasillerosSql()" style="padding:5px 7px; font-size:12px; height:31px;" />
          </div>
          <div id="wrap-filtro-rep-proveedor" style="flex:1 1 165px; min-width:145px; display:none;">
            <label for="rep-cas-proveedor" style="font-size:11.5px; margin-bottom:2px; display:block;">Proveedor</label>
            <input id="rep-cas-proveedor" type="text" placeholder="Buscar proveedor..." oninput="cargarReporteCasillerosSql()" style="padding:5px 7px; font-size:12px; height:31px;" />
          </div>
          <div style="flex:1 1 165px; min-width:145px;">
            <label for="rep-cas-tipo-id" style="font-size:11.5px; margin-bottom:2px; display:block;">Tipo de Casillero</label>
            <select id="rep-cas-tipo-id" onchange="cargarReporteCasillerosSql()" style="padding:5px 7px; font-size:12px; height:31px;">
              <option value="">Todos los casilleros</option>
            </select>
          </div>
          <div style="flex:0 0 auto;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="limpiarFiltrosReporteCasilleros()" style="padding:5px 10px; font-size:12px; height:31px; white-space:nowrap;">
              Limpiar Filtros
            </button>
          </div>
        </div>
      </div>

      <div id="area-impresion-reporte-casilleros">
        <div id="resumen-reporte-casilleros" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:10px; margin-bottom:12px;"></div>
        <div style="overflow-x:auto;">
          <table>
            <thead id="thead-reporte-casilleros"></thead>
            <tbody id="tbody-reporte-casilleros">
              <tr><td>Cargando reporte desde SQL...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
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

async function _poblarFiltroCasillerosReporte(listaCasilleros = null) {
  const select = document.getElementById('rep-cas-tipo-id');
  if (!select) return;

  const actual = select.value;
  let datos = listaCasilleros;
  if (!Array.isArray(datos)) {
    const { data } = await db.from('casilleros').select('id, codigo, nombre').order('codigo', { ascending: true });
    datos = data || [];
  }

  select.innerHTML = '<option value="">Todos los casilleros</option>' + datos
    .map(c => `<option value="${c.id}">${_escapar(c.codigo || '')} - ${_escapar(c.nombre || '')}</option>`)
    .join('');

  if (actual) select.value = actual;
}

async function seleccionarReporteCasilleros(tipoReporte) {
  const inputTipo = document.getElementById('rep-cas-tipo-activo');
  if (inputTipo) inputTipo.value = tipoReporte;

  const mapaBotones = {
    clientes: 'btn-rep-cas-clientes',
    pagos_clientes: 'btn-rep-cas-pagos',
    proveedores: 'btn-rep-cas-proveedores',
    pagos_proveedores: 'btn-rep-cas-pagos-prov'
  };

  Object.entries(mapaBotones).forEach(([clave, idBtn]) => {
    const btn = document.getElementById(idBtn);
    if (!btn) return;
    if (clave === tipoReporte) {
      btn.classList.remove('btn-secundario-admin');
      btn.classList.add('btn-primary-admin');
    } else {
      btn.classList.remove('btn-primary-admin');
      btn.classList.add('btn-secundario-admin');
    }
  });

  const esProveedor = tipoReporte === 'proveedores' || tipoReporte === 'pagos_proveedores';
  const wrapCliente = document.getElementById('wrap-filtro-rep-cliente');
  const wrapProveedor = document.getElementById('wrap-filtro-rep-proveedor');
  if (wrapCliente) wrapCliente.style.display = esProveedor ? 'none' : 'block';
  if (wrapProveedor) wrapProveedor.style.display = esProveedor ? 'block' : 'none';

  await cargarReporteCasillerosSql();
}

function limpiarFiltrosReporteCasilleros() {
  const fDesde = document.getElementById('rep-cas-desde');
  const fHasta = document.getElementById('rep-cas-hasta');
  const fCliente = document.getElementById('rep-cas-cliente');
  const fProveedor = document.getElementById('rep-cas-proveedor');
  const fTipoCas = document.getElementById('rep-cas-tipo-id');

  if (fDesde) fDesde.value = '';
  if (fHasta) fHasta.value = '';
  if (fCliente) fCliente.value = '';
  if (fProveedor) fProveedor.value = '';
  if (fTipoCas) fTipoCas.value = '';

  cargarReporteCasillerosSql();
}

function _renderTarjetasResumenCasilleros(tarjetas) {
  const contenedor = document.getElementById('resumen-reporte-casilleros');
  if (!contenedor) return;

  contenedor.innerHTML = tarjetas.map(t => `
    <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px;">
      <div style="font-size:11.5px; color:#64748b;">${_escapar(t.titulo)}</div>
      <div style="font-size:16px; font-weight:700; color:#0f172a; margin-top:2px;">${_escapar(t.valor)}</div>
      ${t.sub ? `<div style="font-size:11px; color:#64748b; margin-top:2px;">${_escapar(t.sub)}</div>` : ''}
    </div>
  `).join('');
}

async function cargarReporteCasillerosSql() {
  const tipoReporte = document.getElementById('rep-cas-tipo-activo')?.value || 'clientes';
  const fechaDesde = document.getElementById('rep-cas-desde')?.value || '';
  const fechaHasta = document.getElementById('rep-cas-hasta')?.value || '';
  const filtroCliente = (document.getElementById('rep-cas-cliente')?.value || '').trim().toLowerCase();
  const filtroProveedor = (document.getElementById('rep-cas-proveedor')?.value || '').trim().toLowerCase();
  const filtroCasilleroId = document.getElementById('rep-cas-tipo-id')?.value || '';

  const thead = document.getElementById('thead-reporte-casilleros');
  const tbody = document.getElementById('tbody-reporte-casilleros');
  if (!thead || !tbody) return;

  tbody.innerHTML = '<tr><td colspan="7">Consultando reporte desde SQL...</td></tr>';

  const { data: casillerosSql, error: errCas } = await db
    .from('casilleros')
    .select('id, codigo, nombre, monto_bs');

  if (errCas) {
    tbody.innerHTML = `<tr><td colspan="7">Error al consultar casilleros: ${_escapar(errCas.message)}</td></tr>`;
    return;
  }

  const mapaCas = new Map((casillerosSql || []).map(c => [String(c.id), c]));

  if (tipoReporte === 'clientes') {
    thead.innerHTML = `
      <tr>
        <th>Cliente</th>
        <th>Casillero</th>
        <th>Entregados</th>
        <th>Devueltos / Pagados</th>
        <th>Saldo Pendiente</th>
        <th>Monto Unit. Bs.</th>
        <th>Por Cobrar Estimado Bs.</th>
      </tr>
    `;

    // Fuente única unificada con Cuentas por Cobrar de Casilleros (incluye pagos en casilleros_pagos_clientes y cobros_facturas)
    const { data: vistaData, error: errVista } = await db
      .from('v_casilleros_cuentas_por_cobrar_clientes')
      .select('*');

    if (errVista) {
      tbody.innerHTML = `<tr><td colspan="7">Error al consultar vista unificada de casilleros: ${_escapar(errVista.message)}</td></tr>`;
      return;
    }

    let filasVista = vistaData || [];

    // Si hay filtro de fechas, acotamos a clientes/casilleros con movimientos o pagos en ese rango
    if (fechaDesde || fechaHasta) {
      let qMov = db.from('casilleros_movimientos_clientes').select('cliente_nombre, casillero_id, fecha_movimiento');
      let qPag = db.from('casilleros_pagos_clientes').select('cliente_nombre, casillero_id, fecha_pago');
      if (fechaDesde) {
        qMov = qMov.gte('fecha_movimiento', fechaDesde);
        qPag = qPag.gte('fecha_pago', fechaDesde);
      }
      if (fechaHasta) {
        qMov = qMov.lte('fecha_movimiento', fechaHasta);
        qPag = qPag.lte('fecha_pago', fechaHasta);
      }
      const [{ data: mRango }, { data: pRango }] = await Promise.all([qMov, qPag]);
      const permitidos = new Set([
        ...(mRango || []).map(x => `${String(x.cliente_nombre || '').trim().toLowerCase()}__${String(x.casillero_id ?? '')}`),
        ...(pRango || []).map(x => `${String(x.cliente_nombre || '').trim().toLowerCase()}__${String(x.casillero_id ?? '')}`)
      ]);
      filasVista = filasVista.filter(r =>
        permitidos.has(`${String(r.cliente_nombre || '').trim().toLowerCase()}__${String(r.casillero_id ?? '')}`)
      );
    }

    if (filtroCasilleroId) {
      filasVista = filasVista.filter(r => String(r.casillero_id ?? '') === String(filtroCasilleroId));
    }
    if (filtroCliente) {
      filasVista = filasVista.filter(r => String(r.cliente_nombre || '').toLowerCase().includes(filtroCliente));
    }

    const consolidado = filasVista
      .map(r => {
        const casId = String(r.casillero_id ?? '');
        const cas = mapaCas.get(casId);
        const cliente = String(r.cliente_nombre || 'Cliente sin nombre').trim() || 'Cliente sin nombre';
        const casilleroNombre = (r.casillero_codigo || r.casillero_nombre)
          ? `${r.casillero_codigo || ''} — ${r.casillero_nombre || ''}`
          : (cas ? `${cas.codigo || ''} — ${cas.nombre || ''}` : `Casillero #${casId}`);
        const entregados = Number(r.unidades_entregadas || 0);
        const devueltos = Number(r.unidades_devueltas || 0);
        const pagadosUnd = Number(r.unidades_pagadas || 0);
        const saldoPendienteUnd = Number(r.saldo_pendiente_und ?? Math.max(0, entregados - devueltos - pagadosUnd));
        const montoUnitBs = Number(r.monto_unitario_bs || (cas && cas.monto_bs) || 0);
        const montoPagadoBs = Number(r.monto_pagado_bs || 0);
        const porCobrarBs = Number(
          r.por_cobrar_estimado_bs ?? Math.max(0, Number(((saldoPendienteUnd * montoUnitBs) - montoPagadoBs).toFixed(4)))
        );

        return {
          cliente,
          casilleroNombre,
          entregados,
          devueltos,
          pagadosUnd,
          montoPagadoBs,
          saldoPendienteUnd,
          montoUnitBs,
          porCobrarBs,
          descargosTotales: devueltos + pagadosUnd
        };
      })
      .filter(item => item.saldoPendienteUnd > 0 || item.entregados > 0 || item.descargosTotales > 0 || item.montoPagadoBs > 0)
      .sort((a, b) => b.porCobrarBs - a.porCobrarBs || b.saldoPendienteUnd - a.saldoPendienteUnd);

    const totalPendienteUnd = consolidado.reduce((acc, x) => acc + x.saldoPendienteUnd, 0);
    const totalPorCobrarBs = consolidado.reduce((acc, x) => acc + x.porCobrarBs, 0);
    const totalCobradoBs = consolidado.reduce((acc, x) => acc + x.montoPagadoBs, 0);
    const clientesConSaldo = new Set(
      consolidado.filter(x => x.saldoPendienteUnd > 0 || x.porCobrarBs > 0).map(x => x.cliente.toLowerCase())
    ).size;

    _renderTarjetasResumenCasilleros([
      { titulo: 'Clientes con Saldo', valor: String(clientesConSaldo), sub: `${consolidado.length} línea(s) unificadas` },
      { titulo: 'Pendiente por Cobrar (Und.)', valor: `${totalPendienteUnd} und.`, sub: 'Entregados − devueltos − pagados' },
      { titulo: 'Por Cobrar Estimado (Bs.)', valor: _formatearMontoBsCasillero(totalPorCobrarBs), sub: `Cobrado unificado: ${_formatearMontoBsCasillero(totalCobradoBs)}` }
    ]);

    if (consolidado.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No hay movimientos de casilleros en clientes para los filtros seleccionados.</td></tr>';
      return;
    }

    tbody.innerHTML = consolidado.map(item => {
      const detalleDescargo = item.pagadosUnd > 0
        ? `${item.devueltos} dev. + ${item.pagadosUnd} pag.`
        : `${item.devueltos} und.`;

      return `
        <tr>
          <td><strong>${_escapar(item.cliente)}</strong></td>
          <td>${_escapar(item.casilleroNombre)}</td>
          <td>${item.entregados} und.</td>
          <td>${_escapar(detalleDescargo)}</td>
          <td><strong>${item.saldoPendienteUnd} und.</strong></td>
          <td>${_formatearMontoBsCasillero(item.montoUnitBs)}</td>
          <td><strong>${_formatearMontoBsCasillero(item.porCobrarBs)}</strong></td>
        </tr>
      `;
    }).join('');
    return;
  }

  if (tipoReporte === 'pagos_clientes') {
    thead.innerHTML = `
      <tr>
        <th>Fecha Pago</th>
        <th>Cliente</th>
        <th>Casillero</th>
        <th>Cantidad</th>
        <th>Método / Referencia</th>
        <th>Registrado por</th>
        <th>Monto Bs.</th>
      </tr>
    `;

    let query = db
      .from('casilleros_pagos_clientes')
      .select('*')
      .order('fecha_pago', { ascending: false })
      .order('id', { ascending: false });

    if (fechaDesde) query = query.gte('fecha_pago', fechaDesde);
    if (fechaHasta) query = query.lte('fecha_pago', fechaHasta);
    if (filtroCasilleroId) query = query.eq('casillero_id', filtroCasilleroId);

    const { data, error } = await query;
    if (error) {
      tbody.innerHTML = `<tr><td colspan="7">Error al consultar pagos de clientes: ${_escapar(error.message)}</td></tr>`;
      return;
    }

    let pagos = (data || []).filter(p => !_esFacturaEliminadaCasillero(null, null, p));
    if (filtroCliente) {
      pagos = pagos.filter(p => String(p.cliente_nombre || '').toLowerCase().includes(filtroCliente));
    }

    const totalCobradoBs = pagos.reduce((acc, p) => acc + Number(p.monto_bs || 0), 0);
    const totalUnidadesPagadas = pagos.reduce((acc, p) => acc + Number(p.cantidad_pagada || 0), 0);

    _renderTarjetasResumenCasilleros([
      { titulo: 'Pagos Registrados', valor: String(pagos.length), sub: 'Filtrados desde SQL' },
      { titulo: 'Unidades Cubiertas', valor: `${totalUnidadesPagadas} und.`, sub: 'En registros con cantidad' },
      { titulo: 'Total Cobrado (Bs.)', valor: _formatearMontoBsCasillero(totalCobradoBs), sub: 'Suma en bolívares' }
    ]);

    if (pagos.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No hay pagos de casilleros de clientes para los filtros seleccionados.</td></tr>';
      return;
    }

    tbody.innerHTML = pagos.map(p => {
      const cas = mapaCas.get(String(p.casillero_id));
      const refTexto = [p.metodo_pago, p.referencia_pago].filter(Boolean).join(' · ') || '—';
      return `
        <tr>
          <td>${_escapar(p.fecha_pago || '—')}</td>
          <td><strong>${_escapar(p.cliente_nombre || '—')}</strong></td>
          <td>${_escapar(cas ? `${cas.codigo || ''} — ${cas.nombre || ''}` : `Casillero #${p.casillero_id}`)}</td>
          <td>${Number(p.cantidad_pagada || 0)} und.</td>
          <td>${_escapar(refTexto)}</td>
          <td>${_escapar(p.registrado_por || 'Usuario')}</td>
          <td><strong>${_formatearMontoBsCasillero(p.monto_bs)}</strong></td>
        </tr>
      `;
    }).join('');
    return;
  }

  if (tipoReporte === 'pagos_proveedores') {
    thead.innerHTML = `
      <tr>
        <th>Fecha Pago</th>
        <th>Proveedor</th>
        <th>Casillero</th>
        <th>Cantidad</th>
        <th>Método / Referencia</th>
        <th>Registrado por</th>
        <th>Monto Bs.</th>
      </tr>
    `;

    let query = db
      .from('casilleros_pagos_proveedores')
      .select('*')
      .order('fecha_pago', { ascending: false })
      .order('id', { ascending: false });

    if (fechaDesde) query = query.gte('fecha_pago', fechaDesde);
    if (fechaHasta) query = query.lte('fecha_pago', fechaHasta);
    if (filtroCasilleroId) query = query.eq('casillero_id', filtroCasilleroId);

    const { data, error } = await query;
    if (error) {
      tbody.innerHTML = `<tr><td colspan="7">Error al consultar pagos de proveedores: ${_escapar(error.message)}</td></tr>`;
      return;
    }

    let pagosProv = (data || []).filter(p => !_esFacturaEliminadaCasillero(null, null, p));
    if (filtroProveedor) {
      pagosProv = pagosProv.filter(p => String(p.proveedor_nombre || '').toLowerCase().includes(filtroProveedor));
    }

    const totalPagadoBs = pagosProv.reduce((acc, p) => acc + Number(p.monto_bs || 0), 0);
    const totalUnidadesPagadas = pagosProv.reduce((acc, p) => acc + Number(p.cantidad_pagada || 0), 0);

    _renderTarjetasResumenCasilleros([
      { titulo: 'Pagos a Proveedores', valor: String(pagosProv.length), sub: 'Filtrados desde SQL' },
      { titulo: 'Unidades Cubiertas', valor: `${totalUnidadesPagadas} und.`, sub: 'En registros con cantidad' },
      { titulo: 'Total Pagado (Bs.)', valor: _formatearMontoBsCasillero(totalPagadoBs), sub: 'Suma en bolívares' }
    ]);

    if (pagosProv.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No hay pagos de casilleros a proveedores para los filtros seleccionados.</td></tr>';
      return;
    }

    tbody.innerHTML = pagosProv.map(p => {
      const cas = mapaCas.get(String(p.casillero_id));
      const refTexto = [p.metodo_pago, p.referencia_pago].filter(Boolean).join(' · ') || '—';
      return `
        <tr>
          <td>${_escapar(p.fecha_pago || '—')}</td>
          <td><strong>${_escapar(p.proveedor_nombre || '—')}</strong></td>
          <td>${_escapar(cas ? `${cas.codigo || ''} — ${cas.nombre || ''}` : `Casillero #${p.casillero_id}`)}</td>
          <td>${Number(p.cantidad_pagada || 0)} und.</td>
          <td>${_escapar(refTexto)}</td>
          <td>${_escapar(p.registrado_por || 'Usuario')}</td>
          <td><strong>${_formatearMontoBsCasillero(p.monto_bs)}</strong></td>
        </tr>
      `;
    }).join('');
    return;
  }

  if (tipoReporte === 'proveedores') {
    thead.innerHTML = `
      <tr>
        <th>Fecha</th>
        <th>Proveedor</th>
        <th>Casillero</th>
        <th>Movimiento</th>
        <th>Cantidad</th>
        <th>Documento / Obs.</th>
        <th>Monto Bs.</th>
      </tr>
    `;

    const [{ data: movsSql, error: errMov }, { data: comprasSql, error: errComp }, { data: itemsSql }, { data: productosSql }] = await Promise.all([
      db.from('casilleros_movimientos_proveedores').select('*').order('fecha_movimiento', { ascending: false }).order('id', { ascending: false }),
      db.from('compras').select('*').order('fecha_compra', { ascending: false }).order('id', { ascending: false }),
      db.from('compra_items').select('*'),
      db.from('productos').select('*')
    ]);

    if (errMov) {
      tbody.innerHTML = `<tr><td colspan="7">Error al consultar casilleros de proveedores: ${_escapar(errMov.message)}</td></tr>`;
      return;
    }
    if (errComp) {
      tbody.innerHTML = `<tr><td colspan="7">Error al consultar compras para casilleros de proveedores: ${_escapar(errComp.message)}</td></tr>`;
      return;
    }

    const mapaCompras = new Map((comprasSql || []).map(c => [String(c.id), c]));
    const comprasEliminadasPorDoc = new Set(
      (comprasSql || [])
        .filter(c => _esFacturaEliminadaCasillero(c, null, null))
        .map(c => String(c.numero_documento || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const comprasCubiertasEnMovs = new Set();
    let movs = (movsSql || [])
      .filter(m => {
        if (_esFacturaEliminadaCasillero(null, null, m)) return false;
        if (m.compra_id && mapaCompras.has(String(m.compra_id))) {
          const comp = mapaCompras.get(String(m.compra_id));
          if (_esFacturaEliminadaCasillero(comp, null, m)) return false;
          comprasCubiertasEnMovs.add(`id:${String(m.compra_id)}`);
        }
        const docKey = String(m.documento_ref || '').replace(/^doc:\s*/i, '').trim().toLowerCase();
        if (docKey && comprasEliminadasPorDoc.has(docKey)) return false;
        if (docKey) comprasCubiertasEnMovs.add(`doc:${docKey}`);
        return true;
      })
      .map(m => {
        const cas = mapaCas.get(String(m.casillero_id));
        const cant = Number(m.cantidad || 0);
        const montoUnit = Number((cas && cas.monto_bs) || 0);
        const montoBs = Number(m.monto_bs || (cant * montoUnit));
        return {
          fecha: String(m.fecha_movimiento || '').slice(0, 10) || '—',
          proveedor: m.proveedor_nombre || '—',
          casilleroId: String(m.casillero_id),
          casilleroTexto: cas ? `${cas.codigo || ''} — ${cas.nombre || ''}` : `Casillero #${m.casillero_id}`,
          movimiento: m.tipo_movimiento || 'cargo_compra',
          cantidad: cant,
          detalle: [m.documento_ref, m.observacion].filter(Boolean).join(' · ') || '—',
          montoBs
        };
      });

    const mapaProd = new Map((productosSql || []).map(p => [String(p.id), p]));
    const casilleroPorNombre = new Map(
      (casillerosSql || []).map(c => [String(c.nombre || '').trim().toLowerCase(), c])
    );

    for (const it of (itemsSql || [])) {
      const compra = mapaCompras.get(String(it.compra_id));
      if (!compra || _esFacturaEliminadaCasillero(compra, it, null)) continue;

      const docCompraKey = String(compra.numero_documento || '').trim().toLowerCase();
      if (comprasCubiertasEnMovs.has(`id:${String(compra.id)}`) || (docCompraKey && comprasCubiertasEnMovs.has(`doc:${docCompraKey}`))) {
        continue;
      }

      const prod = mapaProd.get(String(it.producto_id));
      if (!prod || !prod.envase_retornable || !prod.tipo_envase_retornable) continue;

      const cas = casilleroPorNombre.get(String(prod.tipo_envase_retornable).trim().toLowerCase());
      if (!cas) continue;

      const fechaCompra = String(compra.fecha_compra || '').slice(0, 10);
      const { unidadesPorCaja } = typeof _obtenerDatosEmpaqueProducto === 'function'
        ? _obtenerDatosEmpaqueProducto(prod)
        : { unidadesPorCaja: Number(prod.unidades_por_caja || 1) || 1 };

      const cantCasilleros = it.tipo_ingreso === 'Caja'
        ? Number(it.cantidad_ingresada || 0)
        : Math.ceil(Number(it.cantidad || 0) / unidadesPorCaja);

      if (cantCasilleros <= 0) continue;

      const montoBs = cantCasilleros * Number(cas.monto_bs || 0);
      movs.push({
        fecha: fechaCompra || '—',
        proveedor: compra.proveedor || '—',
        casilleroId: String(cas.id),
        casilleroTexto: `${cas.codigo || ''} — ${cas.nombre || ''}`,
        movimiento: 'cargo_compra',
        cantidad: cantCasilleros,
        detalle: compra.numero_documento ? `Doc: ${compra.numero_documento}` : `Compra #${compra.id}`,
        montoBs
      });
    }

    if (fechaDesde) movs = movs.filter(m => m.fecha !== '—' && m.fecha >= fechaDesde);
    if (fechaHasta) movs = movs.filter(m => m.fecha !== '—' && m.fecha <= fechaHasta);
    if (filtroCasilleroId) movs = movs.filter(m => String(m.casilleroId) === String(filtroCasilleroId));
    if (filtroProveedor) {
      movs = movs.filter(m => String(m.proveedor || '').toLowerCase().includes(filtroProveedor));
    }

    const totalUnidades = movs.reduce((acc, m) => acc + Number(m.cantidad || 0), 0);
    const totalMontoBs = movs.reduce((acc, m) => acc + Number(m.montoBs || 0), 0);

    _renderTarjetasResumenCasilleros([
      { titulo: 'Movimientos con Proveedores', valor: String(movs.length), sub: 'Solo facturas vigentes en SQL' },
      { titulo: 'Unidades en Movimientos', valor: `${totalUnidades} und.`, sub: 'Cargos / devoluciones / pagos' },
      { titulo: 'Monto Total (Bs.)', valor: _formatearMontoBsCasillero(totalMontoBs), sub: 'Suma en bolívares' }
    ]);

    if (movs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No hay movimientos de casilleros con proveedores para los filtros seleccionados.</td></tr>';
      return;
    }

    tbody.innerHTML = movs.map(m => `
      <tr>
        <td>${_escapar(m.fecha)}</td>
        <td><strong>${_escapar(m.proveedor)}</strong></td>
        <td>${_escapar(m.casilleroTexto)}</td>
        <td>${_escapar(m.movimiento)}</td>
        <td><strong>${Number(m.cantidad || 0)} und.</strong></td>
        <td>${_escapar(m.detalle)}</td>
        <td><strong>${_formatearMontoBsCasillero(m.montoBs)}</strong></td>
      </tr>
    `).join('');
  }
}

function imprimirReporteCasillerosActual() {
  const area = document.getElementById('area-impresion-reporte-casilleros');
  const tipo = document.getElementById('rep-cas-tipo-activo')?.value || 'clientes';
  if (!area) return;

  const titulos = {
    clientes: 'Reporte de Casilleros en Clientes',
    pagos_clientes: 'Reporte de Pagos de Casilleros de Clientes',
    proveedores: 'Reporte de Casilleros Proveedores',
    pagos_proveedores: 'Reporte de Pagos de Casilleros de Proveedores'
  };

  const ventana = window.open('', '_blank', 'width=960,height=720');
  if (!ventana) {
    alert('Permite las ventanas emergentes en tu navegador para imprimir el reporte.');
    return;
  }

  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>${_escapar(titulos[tipo] || 'Reporte de Casilleros')}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
        h2 { margin-top: 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border-bottom: 1px solid #d1d5db; padding: 8px; text-align: left; font-size: 13px; }
        th { background: #f3f4f6; }
        @media print { body { margin: 0; } }
      </style>
    </head>
    <body>
      <h2>${_escapar(titulos[tipo] || 'Reporte de Casilleros')}</h2>
      ${area.innerHTML}
      <script>
        window.onload = function () {
          window.print();
          window.onafterprint = function () { window.close(); };
        };
      <\/script>
    </body>
    </html>
  `);
  ventana.document.close();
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
  await _poblarFiltroCasillerosReporte(lista);

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9">No hay casilleros registrados.</td></tr>';
    await cargarReporteCasillerosSql();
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

  await cargarReporteCasillerosSql();
}
```[cite: 11]

### Qué queda unificado ahora
* El reporte **Casilleros en Clientes** en `productos-casilleros.js` ahora consulta `v_casilleros_cuentas_por_cobrar_clientes` directamente, tomando `unidades_entregadas`, `unidades_devueltas`, `unidades_pagadas`, `saldo_pendiente_und`, `monto_unitario_bs`, `monto_pagado_bs` y `por_cobrar_estimado_bs`[cite: 11].
* Cuando registres o anules un pago en **Cobranzas** (ya sea desde **Cuentas por Cobrar** marcando casilleros o desde **Pagos de Casilleros**), el cambio se refleja tanto en la vista SQL como en el reporte de **Casilleros en Clientes** y en **Cuentas por Cobrar**[cite: 10, 11].

Guarda ambos archivos (`js/cobranzas.js` y `js/productos-casilleros.js`), recarga con **`Ctrl + F5`** y haz una prueba registrando un cobro de casilleros para confirmar que ambos módulos muestran exactamente los mismos números[cite: 10, 11]. ¿Qué resultado te muestra en pantalla al probarlo?
