// js/productos-compras.js

const _cacheCuentasPorPagarCompras = {
  hoyStr: '',
  porVencer: [],
  vencidas: []
};

function _obtenerFechaHoyLocalFallback() {
  const dt = new Date();
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function _sumarDiasAFecha(fechaStr, dias) {
  const base = String(fechaStr || _obtenerFechaHoyLocalFallback()).slice(0, 10);
  const partes = base.split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return base;
  const dt = new Date(Date.UTC(partes[0], partes[1] - 1, partes[2] + Number(dias || 0)));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function _diasEntreFechas(desdeStr, hastaStr) {
  if (!desdeStr || !hastaStr) return 0;
  const a = String(desdeStr).slice(0, 10).split('-').map(Number);
  const b = String(hastaStr).slice(0, 10).split('-').map(Number);
  if (a.length !== 3 || b.length !== 3 || a.some(Number.isNaN) || b.some(Number.isNaN)) return 0;
  const utcA = Date.UTC(a[0], a[1] - 1, a[2]);
  const utcB = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((utcB - utcA) / 86400000);
}

function _obtenerHoraActualTexto() {
  const dt = new Date();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${min}:${ss}`;
}

function _obtenerFechaHoraActualTexto() {
  return `${_obtenerFechaHoyLocalFallback()} ${_obtenerHoraActualTexto()}`;
}

function _obtenerClaveBorradorSesion() {
  if (typeof usuarioActual !== 'undefined' && usuarioActual) {
    const idOrEmail = usuarioActual.id || usuarioActual.email || usuarioActual.nombre;
    if (idOrEmail) return String(idOrEmail).trim();
  }
  if (!window._sessionBorradorCompraId) {
    window._sessionBorradorCompraId = 'sess-' + Math.random().toString(36).slice(2, 10);
  }
  return window._sessionBorradorCompraId;
}

function _resolverVinculoCasilleroCompra(prod) {
  if (!prod) return { esRetornable: false, casilleroId: null, nombreCasillero: null };
  const tieneCasId = prod.casillero_id !== undefined && prod.casillero_id !== null && String(prod.casillero_id).trim() !== '';
  const nombreRef = String(prod.tipo_envase_retornable || '').trim();
  const esRet = Boolean(prod.envase_retornable) || tieneCasId || Boolean(nombreRef);
  if (!esRet) return { esRetornable: false, casilleroId: null, nombreCasillero: null };
  return {
    esRetornable: true,
    casilleroId: tieneCasId ? String(prod.casillero_id).trim() : null,
    nombreCasillero: nombreRef || null
  };
}

async function _buscarCasilleroCompraMatch(vinculo) {
  if (!vinculo || !vinculo.esRetornable) return null;
  if (vinculo.casilleroId) {
    const { data } = await db.from('casilleros').select('*').eq('id', vinculo.casilleroId).maybeSingle();
    if (data) return data;
  }
  if (vinculo.nombreCasillero) {
    const { data } = await db.from('casilleros').select('*').ilike('nombre', vinculo.nombreCasillero).maybeSingle();
    if (data) return data;
  }
  return null;
}

function obtenerPlantillaSubpestanaCompras() {
  return `
    <div class="card" style="box-shadow:none; border:1px solid #e5e7eb;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
        <h4 style="margin:0;">Registro de Compras (Entrada de Inventario)</h4>
        <button type="button" class="btn-accion-admin btn-primary-admin" onclick="abrirModalCompra()">
          + Nueva Compra / Factura
        </button>
      </div>
      <div id="msg-compra" class="ok-msg"></div>

      <!-- CUADROS RESUMEN: TOP 3 PRODUCTOS MES ACTUAL + CUENTAS POR PAGAR / FACTURAS VENCIDAS -->
      <div style="margin-top:12px; display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:12px;">
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
            <span style="font-weight:700; font-size:13px; color:#0f172a;">Top 3 Productos Más Comprados</span>
            <small id="label-mes-top3-compras" style="color:#64748b; font-size:11px;">Mes actual</small>
          </div>
          <table style="margin-top:4px;">
            <thead>
              <tr>
                <th style="font-size:11.5px; padding:5px 6px;">#</th>
                <th style="font-size:11.5px; padding:5px 6px;">Producto / SKU</th>
                <th style="font-size:11.5px; padding:5px 6px;">Cantidad</th>
                <th style="font-size:11.5px; padding:5px 6px;">Monto USD</th>
              </tr>
            </thead>
            <tbody id="tbody-top3-compras-mes">
              <tr><td colspan="4" style="font-size:12px; color:#64748b;">Calculando Top 3 del mes...</td></tr>
            </tbody>
          </table>
        </div>

        <div id="panel-cuentas-por-pagar-compras" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px;">
          <span style="font-weight:700; font-size:13px; color:#0f172a;">Cuentas por Pagar (Proveedores)</span>
          <p style="margin:6px 0 0; font-size:12px; color:#64748b;">Cargando cuentas por pagar y vencimientos...</p>
        </div>
      </div>

      <!-- FILTROS DE COMPRAS EN UNA SOLA LÍNEA -->
      <div style="margin-top:10px; padding:10px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="display:flex; align-items:flex-end; gap:8px; flex-wrap:wrap;">
          <div style="flex:0 0 132px; min-width:120px;">
            <label for="filtro-compra-desde" style="font-size:11.5px; margin-bottom:2px; display:block;">Fecha Desde</label>
            <input id="filtro-compra-desde" type="date" onchange="cargarCompras()" style="padding:5px 7px; font-size:12px; height:31px; width:100%; box-sizing:border-box;" />
          </div>
          <div style="flex:0 0 132px; min-width:120px;">
            <label for="filtro-compra-hasta" style="font-size:11.5px; margin-bottom:2px; display:block;">Fecha Hasta</label>
            <input id="filtro-compra-hasta" type="date" onchange="cargarCompras()" style="padding:5px 7px; font-size:12px; height:31px; width:100%; box-sizing:border-box;" />
          </div>
          <div style="flex:0 0 112px; min-width:96px;">
            <label for="filtro-compra-doc" style="font-size:11.5px; margin-bottom:2px; display:block;">Nro. Documento</label>
            <input id="filtro-compra-doc" type="text" placeholder="Ej: 0001" oninput="cargarCompras()" style="padding:5px 7px; font-size:12px; height:31px; width:100%; box-sizing:border-box;" />
          </div>
          <div style="flex:0 0 135px; min-width:110px;">
            <label for="filtro-compra-proveedor" style="font-size:11.5px; margin-bottom:2px; display:block;">Proveedor</label>
            <input id="filtro-compra-proveedor" type="text" placeholder="Ej: Polar" oninput="cargarCompras()" style="padding:5px 7px; font-size:12px; height:31px; width:100%; box-sizing:border-box;" />
          </div>
          <div style="flex:1 1 160px; min-width:140px;">
            <label for="filtro-compra-producto" style="font-size:11.5px; margin-bottom:2px; display:block;">Producto / SKU</label>
            <select id="filtro-compra-producto" onchange="cargarCompras()" style="padding:5px 7px; font-size:12px; height:31px; width:100%; box-sizing:border-box;">
              <option value="">Todos los productos</option>
            </select>
          </div>
          <div style="flex:0 0 auto;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="limpiarFiltrosCompras()" style="padding:5px 10px; font-size:12px; height:31px; white-space:nowrap;">
              Limpiar Filtros
            </button>
          </div>
        </div>
        <div style="margin-top:6px;">
          <small id="info-resumen-compras" style="color:#64748b; font-size:11.5px;">Mostrando las últimas 5 compras</small>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Documento</th>
            <th>Proveedor</th>
            <th>Tasa</th>
            <th>Total USD</th>
            <th>Total Bs.</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody id="tabla-compras">
          <tr><td colspan="7">Cargando compras...</td></tr>
        </tbody>
      </table>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA VER FACTURA / DETALLE DE COMPRA -->
    <div id="modal-ver-compra-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:860px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 style="margin:0; font-size:18px;">Detalle de Factura / Compra</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Información completa de la compra y los SKU ingresados al inventario.
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-primary-admin" onclick="imprimirFacturaCompraActual()">
              Imprimir
            </button>
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalVerCompra()">
              Cerrar
            </button>
          </div>
        </div>

        <div id="contenido-factura-compra" style="margin-top:14px;">
          Cargando detalle de compra...
        </div>
      </div>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA VER FACTURAS POR VENCER / VENCIDAS -->
    <div id="modal-cxp-facturas-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:900px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 id="titulo-modal-cxp-facturas" style="margin:0; font-size:18px;">Facturas por Pagar</h4>
            <p id="subtitulo-modal-cxp-facturas" style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Relación de facturas pendientes con el proveedor.
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-primary-admin" onclick="imprimirReporteCxpActual()">
              Imprimir
            </button>
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCxpFacturas()">
              Cerrar
            </button>
          </div>
        </div>

        <div id="contenido-modal-cxp-facturas" style="margin-top:14px;">
          Cargando facturas...
        </div>
      </div>
    </div>

    <!-- VENTANA MODAL DEDICADA PARA REGISTRAR COMPRA CON MÚLTIPLES SKU -->
    <div id="modal-compra-overlay" style="display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; justify-content:center; align-items:center; padding:16px; overflow-y:auto;">
      <div class="card" style="width:100%; max-width:920px; max-height:92vh; overflow-y:auto; margin:auto; border-radius:12px; box-shadow:0 20px 40px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1px solid #e5e7eb; padding-bottom:12px;">
          <div>
            <h4 style="margin:0; font-size:18px;">Registrar Compra de Proveedor (Multi-SKU)</h4>
            <p style="margin:4px 0 0; font-size:13px; color:#6b7280;">
              Agrega varios SKU en la misma compra, calcula el costo promedio ponderado y actualiza stock y casilleros retornables.
            </p>
          </div>
          <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCompra()">Cerrar</button>
        </div>

        <form onsubmit="registrarCompraProducto(event)" style="margin-top:12px;">
          <div class="grid">
            <div>
              <label for="compra-doc">Nro. Factura / Documento</label>
              <input id="compra-doc" type="text" placeholder="Ej: FAC-1042" />
            </div>
            <div>
              <label for="compra-proveedor">Proveedor *</label>
              <input id="compra-proveedor" type="text" required />
            </div>
            <div>
              <label for="compra-fecha">Fecha de Compra *</label>
              <input id="compra-fecha" type="date" required onchange="actualizarVistaVencimientoCreditoCompra()" />
            </div>
            <div>
              <label for="compra-dias-credito">Días de Crédito</label>
              <input id="compra-dias-credito" type="number" step="1" min="0" value="0" oninput="actualizarVistaVencimientoCreditoCompra()" />
            </div>
            <div>
              <label for="compra-tasa">Tasa de Cambio (Bs./USD) *</label>
              <input id="compra-tasa" type="number" step="0.0001" min="0.0001" required oninput="_renderizarItemsCompraBorrador()" />
            </div>
          </div>
          <div style="margin-top:4px;">
            <small id="info-vencimiento-credito-compra" style="color:#475569; font-size:12px;">
              Condición: Contado (0 días de crédito) — Vence el mismo día de compra.
            </small>
          </div>

          <div class="card" style="background:#f8fafc; border:1px solid #cbd5e1; box-shadow:none; margin-top:14px; padding:14px;">
            <h5 style="margin:0 0 8px;">Agregar SKU a esta Compra</h5>
            <div class="grid">
              <div>
                <label for="compra-producto">Producto / SKU *</label>
                <select id="compra-producto" onchange="alSeleccionarProductoCompra()">
                  <option value="">Selecciona un producto...</option>
                </select>
              </div>
              <div>
                <label for="compra-tipo-ingreso">Ingresar como</label>
                <select id="compra-tipo-ingreso" onchange="actualizarAyudaCantidadCompra()">
                  <option value="Unidad">Unidades</option>
                  <option value="Caja">Cajas / Empaques</option>
                </select>
              </div>
              <div>
                <label id="lbl-compra-cantidad" for="compra-cantidad">Cantidad</label>
                <input id="compra-cantidad" type="number" step="1" min="1" placeholder="Ej: 10" oninput="actualizarAyudaCantidadCompra()" />
              </div>
              <div>
                <label id="lbl-compra-costo" for="compra-costo">Costo Unitario (USD)</label>
                <input id="compra-costo" type="number" step="0.0001" min="0.0001" placeholder="0.0000" />
              </div>
              <div>
                <label for="compra-vencimiento">Vencimiento Lote (Opcional)</label>
                <input id="compra-vencimiento" type="date" />
              </div>
            </div>

            <!-- REFERENCIA Y EDICIÓN RÁPIDA DE LOS 3 PRECIOS DE VENTA DEL SKU -->
            <div style="margin-top:12px; padding:10px 12px; background:#ffffff; border:1px solid #e2e8f0; border-radius:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                <small style="font-weight:600; color:#334155;">
                  Precios de Venta del SKU (Normal / Mayorista / Distribuidor) — Referencia y edición rápida:
                </small>
                <small id="estado-precios-sku-compra" style="color:#64748b;">Selecciona un SKU</small>
              </div>
              <div class="grid">
                <div>
                  <label for="compra-precio-normal">Precio Normal ($)</label>
                  <input id="compra-precio-normal" type="number" step="0.0001" min="0" placeholder="0.0000" />
                </div>
                <div>
                  <label for="compra-precio-mayor">Precio Mayorista ($)</label>
                  <input id="compra-precio-mayor" type="number" step="0.0001" min="0" placeholder="Opcional" />
                </div>
                <div>
                  <label for="compra-precio-dist">Precio Distribuidor ($)</label>
                  <input id="compra-precio-dist" type="number" step="0.0001" min="0" placeholder="Opcional" />
                </div>
              </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-top:12px;">
              <small id="ayuda-unidades-compra" style="color:#475569;">Selecciona un producto para tomar su presentación y unidades por caja desde la base de datos.</small>
              <button type="button" class="btn-accion-admin btn-primary-admin" onclick="agregarItemCompraBorrador()">
                + Agregar SKU a la Compra
              </button>
            </div>

            <table>
              <thead>
                <tr>
                  <th>SKU / Producto</th>
                  <th>Ingreso</th>
                  <th>Unidades Reales</th>
                  <th>Costo Unit. USD</th>
                  <th>Subtotal USD</th>
                  <th>Vencimiento</th>
                  <th>Quitar</th>
                </tr>
              </thead>
              <tbody id="tabla-items-compra-borrador">
                <tr><td colspan="7">Aún no has agregado SKU a esta compra.</td></tr>
              </tbody>
            </table>

            <div id="resumen-totales-compra" style="margin-top:12px; text-align:right; font-weight:700; font-size:15px;">
              Total Compra: $ 0.00 (Bs. 0,00)
            </div>
          </div>

          <label for="compra-notas">Notas / Observaciones</label>
          <input id="compra-notas" type="text" placeholder="Observaciones de la factura o guía..." />

          <div style="margin-top:18px; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-accion-admin btn-secundario-admin" onclick="cerrarModalCompra()">Cancelar</button>
            <button type="submit" class="btn-accion-admin btn-activar-usr">Confirmar Compra y Actualizar Inventario</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function cerrarModalCxpFacturas() {
  const overlay = document.getElementById('modal-cxp-facturas-overlay');
  if (overlay) overlay.style.display = 'none';
}

function imprimirReporteCxpActual() {
  const area = document.getElementById('area-impresion-cxp');
  if (!area) return;

  const ventana = window.open('', '_blank', 'width=920,height=720');
  if (!ventana) {
    alert('Permite las ventanas emergentes en tu navegador para imprimir el reporte.');
    return;
  }

  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Reporte de Cuentas por Pagar</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 24px;
          color: #111827;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
        }
        th, td {
          border-bottom: 1px solid #d1d5db;
          padding: 8px;
          text-align: left;
          font-size: 13px;
        }
        th {
          background: #f3f4f6;
        }
        @media print {
          body { margin: 0; }
        }
      </style>
    </head>
    <body>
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

async function abrirPestanaFacturasCxp(tipo) {
  const overlay = document.getElementById('modal-cxp-facturas-overlay');
  const contenedor = document.getElementById('contenido-modal-cxp-facturas');
  const tituloModal = document.getElementById('titulo-modal-cxp-facturas');
  const subtituloModal = document.getElementById('subtitulo-modal-cxp-facturas');
  if (!overlay || !contenedor) return;

  const esVencidas = tipo === 'vencidas';
  const lista = esVencidas
    ? _cacheCuentasPorPagarCompras.vencidas
    : _cacheCuentasPorPagarCompras.porVencer;
  const hoyStr = _cacheCuentasPorPagarCompras.hoyStr || _obtenerFechaHoyLocalFallback();

  const tituloEncabezado = esVencidas
    ? 'FACTURAS VENCIDAS'
    : 'FACTURAS POR VENCER';

  if (tituloModal) {
    tituloModal.textContent = esVencidas
      ? 'Detalle de Facturas Vencidas (Proveedores)'
      : 'Detalle de Facturas por Vencer (Proveedores)';
  }
  if (subtituloModal) {
    subtituloModal.textContent = esVencidas
      ? 'Facturas con fecha de vencimiento superada a la fecha actual.'
      : 'Facturas a crédito o abiertas pendientes de vencer.';
  }

  contenedor.innerHTML = '<p>Cargando información...</p>';
  overlay.style.display = 'flex';

  const { data: empresa } = await db
    .from('config_empresa')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const totalUsd = lista.reduce((acc, item) => acc + Number(item.montoUsd || 0), 0);
  const totalBs = lista.reduce((acc, item) => acc + Number(item.montoBs || 0), 0);

  const filasHtml = lista.length > 0
    ? lista.map(item => {
      const detalleVenc = esVencidas
        ? `${Math.abs(item.diasRestantes)} día(s) vencida`
        : (item.diasRestantes === 0 ? 'Vence hoy' : `En ${item.diasRestantes} día(s)`);

      return `
        <tr>
          <td><strong>${_escapar(item.doc)}</strong></td>
          <td>${_escapar(item.proveedor)}</td>
          <td>${item.diasCredito > 0 ? `${item.diasCredito} días` : 'Contado'}</td>
          <td>${_escapar(item.fechaCompra || '—')}</td>
          <td><strong>${_escapar(item.fechaVence || '—')}</strong></td>
          <td>${_escapar(detalleVenc)}</td>
          <td>${_formatoUSD(item.montoUsd)}</td>
          <td>${_formatoBsLocal(item.montoBs)}</td>
        </tr>
      `;
    }).join('')
    : `<tr><td colspan="8">No hay ${esVencidas ? 'facturas vencidas' : 'facturas por vencer'} a la fecha (${_escapar(hoyStr)}).</td></tr>`;

  contenedor.innerHTML = `
    <div id="area-impresion-cxp" style="position:relative; background:#ffffff; color:#111827; padding:14px; border:1px solid #e5e7eb; border-radius:8px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; border-bottom:2px solid #111827; padding-bottom:12px;">
        <div>
          <h3 style="margin:0; font-size:20px;">${_escapar((empresa && empresa.nombre_empresa) || 'Distribuidora')}</h3>
          ${empresa && empresa.rif ? `<div style="font-size:13px; color:#374151;">RIF: ${_escapar(empresa.rif)}</div>` : ''}
          ${empresa && empresa.telefonos ? `<div style="font-size:13px; color:#374151;">Teléfonos: ${_escapar(empresa.telefonos)}</div>` : ''}
          ${empresa && empresa.direccion ? `<div style="font-size:12px; color:#6b7280;">${_escapar(empresa.direccion)}</div>` : ''}
        </div>
        <div style="text-align:right;">
          <div style="font-size:16px; font-weight:700;">${_escapar(tituloEncabezado)}</div>
          <div style="font-size:13px;"><strong>Fecha de corte:</strong> ${_escapar(hoyStr)}</div>
          <div style="font-size:13px;"><strong>Total facturas:</strong> ${lista.length}</div>
        </div>
      </div>

      <div style="margin-top:12px; display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; background:#f9fafb; padding:10px 12px; border-radius:6px; border:1px solid #e5e7eb;">
        <div><strong>Condición:</strong> ${esVencidas ? 'Vencidas por pagar' : 'Por vencer'}</div>
        <div><strong>Facturas listadas:</strong> ${lista.length}</div>
        <div><strong>Corte:</strong> ${_escapar(hoyStr)}</div>
      </div>

      <table style="margin-top:14px;">
        <thead>
          <tr>
            <th>Documento</th>
            <th>Proveedor</th>
            <th>Crédito</th>
            <th>Fecha Compra</th>
            <th>Vencimiento</th>
            <th>Estado</th>
            <th>Monto USD</th>
            <th>Monto Bs.</th>
          </tr>
        </thead>
        <tbody>
          ${filasHtml}
        </tbody>
      </table>

      <div style="margin-top:16px; display:flex; justify-content:flex-end;">
        <div style="min-width:260px; background:#f9fafb; border:1px solid #d1d5db; border-radius:8px; padding:12px;">
          <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span>Total USD:</span>
            <strong>${_formatoUSD(totalUsd)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:15px;">
            <span>Total Bs.:</span>
            <strong>${_formatoBsLocal(totalBs)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;
}

function _extraerDiasCreditoCompra(c) {
  if (c?.dias_credito != null && c.dias_credito !== '') {
    return Math.max(0, parseInt(c.dias_credito, 10) || 0);
  }
  const match = String(c?.notas || '').match(/\[CREDITO:\s*(\d+)\s*d[ií]as?(?:\s*\|\s*Vence:\s*([^\]]+))?\]/i);
  if (match && match[1]) {
    return Math.max(0, parseInt(match[1], 10) || 0);
  }
  return 0;
}

function _obtenerVencimientoPagoCompra(c) {
  if (c?.fecha_vencimiento_pago) {
    return String(c.fecha_vencimiento_pago).slice(0, 10);
  }
  const match = String(c?.notas || '').match(/\[CREDITO:\s*\d+\s*d[ií]as?\s*\|\s*Vence:\s*(\d{4}-\d{2}-\d{2})\]/i);
  if (match && match[1]) {
    return match[1];
  }
  const dias = _extraerDiasCreditoCompra(c);
  const base = c?.fecha_compra || _obtenerFechaHoyLocalFallback();
  return _sumarDiasAFecha(base, dias);
}

function _estaPagadaCompra(c) {
  if (!c) return false;
  if (c.pagada === true || c.cancelada_pago === true) return true;
  const estadoPago = String(c.estado_pago || c.estado || '').trim().toLowerCase();
  return ['pagada', 'pagado', 'saldada', 'saldado', 'liquidada'].includes(estadoPago);
}

function _extraerMetaCreacion(c) {
  let usuario = c?.creada_por_nombre || c?.usuario_nombre || '';
  let hora = c?.hora_compra || '';

  const notas = String(c?.notas || '');
  const match = notas.match(/\[CREADA(?:\s+por\s+([^\]|]+))?(?:\s*\|\s*([^\]]+))?\]/i);
  if (match) {
    if (!usuario && match[1]) usuario = match[1].trim();
    if (!hora && match[2]) hora = match[2].trim();
  }

  if (!hora && c?.created_at) {
    const dt = new Date(c.created_at);
    if (!Number.isNaN(dt.getTime())) {
      const hh = String(dt.getHours()).padStart(2, '0');
      const min = String(dt.getMinutes()).padStart(2, '0');
      const ss = String(dt.getSeconds()).padStart(2, '0');
      hora = `${hh}:${min}:${ss}`;
    }
  }

  return {
    hora: hora || '',
    usuario: usuario || ''
  };
}

function _extraerMetaEliminacion(c) {
  let usuario = c?.eliminada_por || c?.anulada_por || '';
  let fechaHora = c?.eliminada_en || c?.anulada_en || '';

  const notas = String(c?.notas || '');
  const match = notas.match(/\[ELIMINADA(?:\s+por\s+([^\]|]+))?(?:\s*\|\s*([^\]]+))?\]/i);
  if (match) {
    if (!usuario && match[1]) usuario = match[1].trim();
    if (!fechaHora && match[2]) fechaHora = match[2].trim();
  }

  if (!fechaHora && c?.updated_at) {
    const dt = new Date(c.updated_at);
    if (!Number.isNaN(dt.getTime())) {
      const yyyy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      const hh = String(dt.getHours()).padStart(2, '0');
      const min = String(dt.getMinutes()).padStart(2, '0');
      const ss = String(dt.getSeconds()).padStart(2, '0');
      fechaHora = `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
    }
  }

  return {
    usuario: usuario || 'Administrador',
    fechaHora: fechaHora || _obtenerFechaHoraActualTexto()
  };
}

function _esCompraAnulada(c) {
  if (!c) return false;
  if (c.anulada === true || c.eliminada === true) return true;
  const estado = String(c.estado || '').trim().toLowerCase();
  if (estado === 'anulada' || estado === 'eliminada' || estado === 'cancelada') return true;
  return /\[ELIMINADA/i.test(String(c.notas || '')) || /\[ANULADA/i.test(String(c.notas || ''));
}

async function _existeDocumentoCompraActivo(numeroDocumento) {
  const docLimpio = String(numeroDocumento || '').trim().toLowerCase();
  if (!docLimpio) return null;

  const { data, error } = await db
    .from('compras')
    .select('*')
    .order('id', { ascending: false });

  if (error || !Array.isArray(data)) {
    return null;
  }

  const coincidenciaActiva = data.find(row => {
    const docRow = String(row?.numero_documento ?? '').trim().toLowerCase();
    return docRow !== '' && docRow === docLimpio && !_esCompraAnulada(row);
  });

  return coincidenciaActiva || null;
}

async function _cargarBorradorCompraSql() {
  const clave = _obtenerClaveBorradorSesion();
  let { data, error } = await db
    .from('compra_items_borrador')
    .select('*')
    .eq('sesion_key', clave)
    .order('id', { ascending: true });

  if (error) {
    const fallback = await db
      .from('compra_items_borrador')
      .select('*')
      .order('id', { ascending: true });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    alert('No se pudo leer el borrador desde SQL (verifica la tabla compra_items_borrador): ' + error.message);
    return [];
  }

  return Array.isArray(data) ? data : [];
}

async function _guardarItemBorradorSql(item) {
  const rawUserId = typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null;
  const userId = typeof _esUuidValido === 'function' && _esUuidValido(rawUserId) ? rawUserId.trim() : null;
  const clave = _obtenerClaveBorradorSesion();

  let { error } = await db
    .from('compra_items_borrador')
    .insert({ ...item, sesion_key: clave, creado_por: userId });

  if (error) {
    const fallback = await db
      .from('compra_items_borrador')
      .insert({ ...item, creado_por: userId });
    error = fallback.error;
  }

  if (error) {
    alert('Error al guardar el ítem en SQL (compra_items_borrador): ' + error.message);
    return false;
  }
  return true;
}

async function _quitarItemBorradorSql(uid) {
  const { error } = await db
    .from('compra_items_borrador')
    .delete()
    .eq('uid', uid);

  if (error) {
    alert('Error al quitar el ítem en SQL (compra_items_borrador): ' + error.message);
    return false;
  }
  return true;
}

async function _limpiarBorradorCompraSql() {
  const clave = _obtenerClaveBorradorSesion();
  let { error } = await db
    .from('compra_items_borrador')
    .delete()
    .eq('sesion_key', clave);

  if (error) {
    const fallback = await db
      .from('compra_items_borrador')
      .delete()
      .not('id', 'is', null);
    error = fallback.error;
  }

  if (error) {
    alert('Error al limpiar el borrador en SQL (compra_items_borrador): ' + error.message);
    return false;
  }
  return true;
}

function actualizarVistaVencimientoCreditoCompra() {
  const fechaCompra = document.getElementById('compra-fecha')?.value || _obtenerFechaHoyLocalFallback();
  const dias = Math.max(0, parseInt(document.getElementById('compra-dias-credito')?.value, 10) || 0);
  const elInfo = document.getElementById('info-vencimiento-credito-compra');
  if (!elInfo) return;

  if (dias <= 0) {
    elInfo.textContent = 'Condición: Contado (0 días de crédito) — Vence el mismo día de compra.';
    return;
  }
  const fechaVence = _sumarDiasAFecha(fechaCompra, dias);
  elInfo.textContent = `Condición: Crédito a ${dias} día(s) — Vence el ${fechaVence}.`;
}

async function _actualizarPanelResumenCompras(comprasActivas) {
  const cuerpoTop3 = document.getElementById('tbody-top3-compras-mes');
  const etiquetaMes = document.getElementById('label-mes-top3-compras');
  const panelCxp = document.getElementById('panel-cuentas-por-pagar-compras');
  if (!cuerpoTop3 && !panelCxp) return;

  const hoyStr = typeof obtenerFechaHoyLocal === 'function'
    ? obtenerFechaHoyLocal()
    : _obtenerFechaHoyLocalFallback();
  const prefijoMes = hoyStr.slice(0, 7);

  if (etiquetaMes) {
    etiquetaMes.textContent = `Mes: ${prefijoMes}`;
  }

  const pendientes = (comprasActivas || []).filter(c => !_estaPagadaCompra(c));
  let totalPendienteUsd = 0;
  let totalPendienteBs = 0;
  const vencidas = [];
  const porVencer = [];

  for (const c of pendientes) {
    const montoUsd = Number(c.total_usd || 0);
    const tasa = Number(c.tasa_cambio || 0);
    const montoBs = Number(c.total_ves || (montoUsd * tasa));
    totalPendienteUsd += montoUsd;
    totalPendienteBs += montoBs;

    const diasCredito = _extraerDiasCreditoCompra(c);
    const fechaVence = _obtenerVencimientoPagoCompra(c);
    const diasRestantes = _diasEntreFechas(hoyStr, fechaVence);

    const detalle = {
      id: c.id,
      doc: c.numero_documento || `Compra #${c.id}`,
      proveedor: c.proveedor || 'Sin proveedor',
      fechaCompra: String(c.fecha_compra || '').slice(0, 10),
      diasCredito,
      fechaVence,
      diasRestantes,
      montoUsd,
      montoBs
    };

    if (fechaVence && fechaVence < hoyStr) {
      vencidas.push(detalle);
    } else {
      porVencer.push(detalle);
    }
  }

  vencidas.sort((a, b) => a.fechaVence.localeCompare(b.fechaVence));
  porVencer.sort((a, b) => a.fechaVence.localeCompare(b.fechaVence));

  _cacheCuentasPorPagarCompras.hoyStr = hoyStr;
  _cacheCuentasPorPagarCompras.porVencer = porVencer;
  _cacheCuentasPorPagarCompras.vencidas = vencidas;

  if (panelCxp) {
    let totalVencidoUsd = 0;
    let totalVencidoBs = 0;
    for (const v of vencidas) {
      totalVencidoUsd += v.montoUsd;
      totalVencidoBs += v.montoBs;
    }

    const filasVencidasHtml = vencidas.length > 0
      ? `
        <div style="margin-top:8px; padding-top:8px; border-top:1px dashed #fca5a5;">
          <div style="font-size:11.5px; font-weight:700; color:#991b1b; margin-bottom:4px;">
            Facturas vencidas (${vencidas.length}) — Total vencido: ${_formatoUSD(totalVencidoUsd)} (${_formatoBsLocal(totalVencidoBs)})
          </div>
          <div style="max-height:110px; overflow-y:auto; display:flex; flex-direction:column; gap:4px;">
            ${vencidas.map(v => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11.5px; background:#fef2f2; border:1px solid #fecaca; border-radius:6px; padding:4px 8px;">
                <div>
                  <strong>${_escapar(v.doc)}</strong> · ${_escapar(v.proveedor)}
                  <span style="color:#b91c1c;">(Venció ${v.fechaVence} · ${Math.abs(v.diasRestantes)}d atraso)</span>
                </div>
                <div style="white-space:nowrap; font-weight:700; color:#991b1b;">
                  ${_formatoUSD(v.montoUsd)}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `
      : `
        <div style="margin-top:8px; font-size:11.5px; color:#15803d;">
          Sin facturas vencidas por pagar a la fecha (${hoyStr}).
        </div>
      `;

    panelCxp.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <span style="font-weight:700; font-size:13px; color:#0f172a;">Cuentas por Pagar (Proveedores)</span>
        <span style="font-size:11px; padding:2px 7px; border-radius:999px; font-weight:700; background:${vencidas.length > 0 ? '#fee2e2' : '#dcfce7'}; color:${vencidas.length > 0 ? '#991b1b' : '#166534'};">
          ${vencidas.length > 0 ? `${vencidas.length} Vencida(s)` : 'Al día'}
        </span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; font-size:12px;">
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; padding:6px 8px;">
          <div style="color:#64748b; font-size:11px;">Saldo Pendiente</div>
          <div style="font-weight:700; color:#0f172a;">${_formatoUSD(totalPendienteUsd)}</div>
          <div style="color:#64748b; font-size:11px;">${_formatoBsLocal(totalPendienteBs)}</div>
        </div>
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; padding:6px 8px;">
          <div style="color:#64748b; font-size:11px;">Facturas Abiertas</div>
          <div style="font-weight:700; color:#0f172a;">${pendientes.length}</div>
          <div style="font-size:11px;">
            <a href="#" onclick="event.preventDefault(); abrirPestanaFacturasCxp('por_vencer');" style="color:#2563eb; text-decoration:underline; font-weight:600;">
              ${porVencer.length} por vencer
            </a>
          </div>
        </div>
        <div style="background:${vencidas.length > 0 ? '#fef2f2' : '#ffffff'}; border:1px solid ${vencidas.length > 0 ? '#fecaca' : '#e2e8f0'}; border-radius:6px; padding:6px 8px;">
          <div style="color:${vencidas.length > 0 ? '#b91c1c' : '#64748b'}; font-size:11px;">Vencidas</div>
          <div style="font-weight:700; color:${vencidas.length > 0 ? '#991b1b' : '#0f172a'};">${vencidas.length}</div>
          <div style="font-size:11px;">
            <a href="#" onclick="event.preventDefault(); abrirPestanaFacturasCxp('vencidas');" style="color:${vencidas.length > 0 ? '#b91c1c' : '#2563eb'}; text-decoration:underline; font-weight:600;">
              ${_formatoUSD(totalVencidoUsd)}
            </a>
          </div>
        </div>
      </div>
      ${filasVencidasHtml}
    `;
  }

  if (!cuerpoTop3) return;

  const comprasMes = (comprasActivas || []).filter(c => String(c.fecha_compra || '').startsWith(prefijoMes));
  if (comprasMes.length === 0) {
    cuerpoTop3.innerHTML = '<tr><td colspan="4" style="font-size:12px; color:#64748b;">Sin compras registradas en el mes actual.</td></tr>';
    return;
  }

  const idsComprasMes = comprasMes.map(c => c.id);
  const [{ data: itemsMes }, { data: productosSql }] = await Promise.all([
    db.from('compra_items').select('*').in('compra_id', idsComprasMes),
    db.from('productos').select('*')
  ]);

  const mapaProd = new Map((productosSql || []).map(p => [String(p.id), p]));
  const acumulado = new Map();

  for (const it of (itemsMes || [])) {
    const key = String(it.producto_id);
    const prod = mapaProd.get(key);
    const sku = prod ? _obtenerSkuProducto(prod) : `ID #${it.producto_id}`;
    const nombre = prod ? prod.nombre : 'Producto';
    const cant = Number(it.cantidad || it.cantidad_ingresada || 0);
    const subUsd = Number(it.subtotal_usd || (cant * Number(it.costo_unitario_usd || 0)));

    const prev = acumulado.get(key) || { sku, nombre, cantidad: 0, subtotalUsd: 0 };
    prev.cantidad += cant;
    prev.subtotalUsd += subUsd;
    acumulado.set(key, prev);
  }

  const top3 = Array.from(acumulado.values())
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 3);

  if (top3.length === 0) {
    cuerpoTop3.innerHTML = '<tr><td colspan="4" style="font-size:12px; color:#64748b;">Sin ítems de compra en el mes actual.</td></tr>';
    return;
  }

  cuerpoTop3.innerHTML = top3.map((row, idx) => `
    <tr>
      <td style="font-size:12px;"><strong>#${idx + 1}</strong></td>
      <td style="font-size:12px;">
        <strong>${_escapar(row.sku)}</strong> — ${_escapar(row.nombre)}
      </td>
      <td style="font-size:12px;"><strong>${row.cantidad.toLocaleString('es-VE')} und.</strong></td>
      <td style="font-size:12px;">${_formatoUSD(row.subtotalUsd)}</td>
    </tr>
  `).join('');
}

async function _poblarSelectProductosCompra() {
  const { data } = await db.from('productos').select('*').order('id', { ascending: true });
  const productosSql = data || [];

  const select = document.getElementById('compra-producto');
  if (select) {
    const actual = select.value;
    select.innerHTML = '<option value="">Selecciona un producto...</option>' + productosSql
      .filter(p => p.activo !== false)
      .map(p => {
        const { tipoEmpaque, unidadesPorCaja } = _obtenerDatosEmpaqueProducto(p);
        return `<option value="${p.id}">${_escapar(_obtenerSkuProducto(p))} - ${_escapar(p.nombre)} (${_escapar(tipoEmpaque)} x ${unidadesPorCaja} · Stock: ${Number(p.stock || 0)})</option>`;
      })
      .join('');
    if (actual) select.value = actual;
  }

  const filtroProd = document.getElementById('filtro-compra-producto');
  if (filtroProd) {
    const actualFiltro = filtroProd.value;
    filtroProd.innerHTML = '<option value="">Todos los productos</option>' + productosSql
      .map(p => `<option value="${p.id}">${_escapar(_obtenerSkuProducto(p))} - ${_escapar(p.nombre)}</option>`)
      .join('');
    if (actualFiltro) filtroProd.value = actualFiltro;
  }
}

function _cargarPreciosVentaEnCompra(prod) {
  const inpNormal = document.getElementById('compra-precio-normal');
  const inpMayor = document.getElementById('compra-precio-mayor');
  const inpDist = document.getElementById('compra-precio-dist');
  const estadoEl = document.getElementById('estado-precios-sku-compra');

  if (!prod) {
    if (inpNormal) inpNormal.value = '';
    if (inpMayor) inpMayor.value = '';
    if (inpDist) inpDist.value = '';
    if (estadoEl) estadoEl.textContent = 'Selecciona un SKU';
    return;
  }

  const pNormal = prod.precio_venta_normal ?? prod.precio_usd;
  const pMayor = prod.precio_venta_mayorista ?? prod.precio_mayorista_usd;
  const pDist = prod.precio_venta_distribuidora ?? prod.precio_distribuidor_usd;

  if (inpNormal) inpNormal.value = pNormal != null ? Number(pNormal) : '';
  if (inpMayor) inpMayor.value = pMayor != null ? Number(pMayor) : '';
  if (inpDist) inpDist.value = pDist != null ? Number(pDist) : '';
  if (estadoEl) estadoEl.textContent = `Cargado de BD (${_obtenerSkuProducto(prod)}) — editable`;
}

async function actualizarAyudaCantidadCompra() {
  const prodId = document.getElementById('compra-producto')?.value;
  const tipoIngreso = document.getElementById('compra-tipo-ingreso')?.value || 'Unidad';
  const cantIngresada = parseInt(document.getElementById('compra-cantidad')?.value, 10) || 0;
  const lblCant = document.getElementById('lbl-compra-cantidad');
  const lblCosto = document.getElementById('lbl-compra-costo');
  const ayuda = document.getElementById('ayuda-unidades-compra');

  let prod = null;
  if (prodId) {
    const { data } = await db.from('productos').select('*').eq('id', prodId).maybeSingle();
    prod = data || null;
  }

  const { esCaja, tipoEmpaque, unidadesPorCaja } = _obtenerDatosEmpaqueProducto(prod);

  if (tipoIngreso === 'Caja') {
    if (lblCant) lblCant.textContent = `Cantidad de ${esCaja ? tipoEmpaque + 's' : 'Cajas'}`;
    if (lblCosto) lblCosto.textContent = `Costo por ${esCaja ? tipoEmpaque : 'Caja'} (USD)`;
  } else {
    if (lblCant) lblCant.textContent = 'Cantidad de Unidades';
    if (lblCosto) lblCosto.textContent = 'Costo Unitario (USD)';
  }

  if (!ayuda) return;
  if (!prod) {
    ayuda.textContent = 'Selecciona un producto para tomar su presentación y unidades por caja desde la base de datos.';
    return;
  }

  const vincCas = _resolverVinculoCasilleroCompra(prod);
  const retornoInfo = vincCas.esRetornable
    ? ` · Casillero retornable: ${vincCas.nombreCasillero || `ID #${vincCas.casilleroId}`}`
    : '';
  const empaqueBdTexto = esCaja
    ? `BD: ${tipoEmpaque} de ${unidadesPorCaja} unidades`
    : `BD: ${tipoEmpaque} (1 unidad)`;

  const totalUnidadesPreview = cantIngresada > 0
    ? ` · Total a sumar: ${tipoIngreso === 'Caja' ? cantIngresada * unidadesPorCaja : cantIngresada} und.`
    : '';

  ayuda.textContent = `${empaqueBdTexto}${retornoInfo}${totalUnidadesPreview}.`;
}

async function alSeleccionarProductoCompra() {
  const prodId = document.getElementById('compra-producto')?.value;
  const selectTipo = document.getElementById('compra-tipo-ingreso');

  let prod = null;
  if (prodId) {
    const { data } = await db.from('productos').select('*').eq('id', prodId).maybeSingle();
    prod = data || null;
  }

  if (prod && selectTipo) {
    const { esCaja } = _obtenerDatosEmpaqueProducto(prod);
    selectTipo.value = esCaja ? 'Caja' : 'Unidad';
  } else if (selectTipo) {
    selectTipo.value = 'Unidad';
  }

  _cargarPreciosVentaEnCompra(prod);
  await autocompletarCostoCompra(prod);
}

async function autocompletarCostoCompra(prodPreCargado = null) {
  const prodId = document.getElementById('compra-producto')?.value;
  const tipoIngreso = document.getElementById('compra-tipo-ingreso')?.value || 'Unidad';
  const inputCosto = document.getElementById('compra-costo');
  const inputVenc = document.getElementById('compra-vencimiento');

  let prod = prodPreCargado;
  if (!prod && prodId) {
    const { data } = await db.from('productos').select('*').eq('id', prodId).maybeSingle();
    prod = data || null;
  }

  await actualizarAyudaCantidadCompra();

  if (prod && inputCosto) {
    const costoBaseUnd = Number(prod.costo_usd || 0);
    const { unidadesPorCaja } = _obtenerDatosEmpaqueProducto(prod);
    const sugerido = tipoIngreso === 'Caja' ? (costoBaseUnd * unidadesPorCaja) : costoBaseUnd;
    if (sugerido > 0) {
      inputCosto.value = Number(sugerido.toFixed(4));
    }
  }
  if (prod && inputVenc && prod.fecha_vencimiento && !inputVenc.value) {
    inputVenc.value = prod.fecha_vencimiento;
  }
}

async function abrirModalCompra() {
  const overlay = document.getElementById('modal-compra-overlay');
  await _poblarSelectProductosCompra();

  const tasaHoy = typeof obtenerTasaActiva === 'function' ? await obtenerTasaActiva(true) : null;
  const fechaHoy = typeof obtenerFechaHoyLocal === 'function' ? obtenerFechaHoyLocal() : _obtenerFechaHoyLocalFallback();
  const inputFecha = document.getElementById('compra-fecha');
  const inputDiasCredito = document.getElementById('compra-dias-credito');
  const inputTasa = document.getElementById('compra-tasa');
  const inputDoc = document.getElementById('compra-doc');
  const inputProv = document.getElementById('compra-proveedor');
  const inputNotas = document.getElementById('compra-notas');

  if (inputFecha) inputFecha.value = fechaHoy;
  if (inputDiasCredito) inputDiasCredito.value = '0';
  if (inputTasa) inputTasa.value = tasaHoy ? Number(tasaHoy) : '';
  if (inputDoc) inputDoc.value = '';
  if (inputProv) inputProv.value = '';
  if (inputNotas) inputNotas.value = '';
  actualizarVistaVencimientoCreditoCompra();

  await _limpiarCamposItemCompra();
  await _renderizarItemsCompraBorrador();

  if (overlay) {
    overlay.style.display = 'flex';
    if (inputProv) inputProv.focus();
  }
}

function cerrarModalCompra() {
  const overlay = document.getElementById('modal-compra-overlay');
  if (overlay) overlay.style.display = 'none';
}

async function _limpiarCamposItemCompra() {
  const selProd = document.getElementById('compra-producto');
  const selTipo = document.getElementById('compra-tipo-ingreso');
  const inpCant = document.getElementById('compra-cantidad');
  const inpCosto = document.getElementById('compra-costo');
  const inpVenc = document.getElementById('compra-vencimiento');

  if (selProd) selProd.value = '';
  if (selTipo) selTipo.value = 'Unidad';
  if (inpCant) inpCant.value = '';
  if (inpCosto) inpCosto.value = '';
  if (inpVenc) inpVenc.value = '';
  _cargarPreciosVentaEnCompra(null);
  await actualizarAyudaCantidadCompra();
}

async function agregarItemCompraBorrador() {
  const prodId = document.getElementById('compra-producto')?.value;
  if (!prodId) {
    alert('Selecciona un producto para agregar a la compra.');
    return;
  }

  const { data: prod, error: errProd } = await db
    .from('productos')
    .select('*')
    .eq('id', prodId)
    .maybeSingle();

  if (errProd || !prod) {
    alert('No se pudo obtener el producto desde SQL.');
    return;
  }

  const tipoIngreso = document.getElementById('compra-tipo-ingreso')?.value || 'Unidad';
  const cantidadIngresada = parseInt(document.getElementById('compra-cantidad')?.value, 10) || 0;
  const costoIngresado = parseFloat(document.getElementById('compra-costo')?.value) || 0;
  const fechaVenc = document.getElementById('compra-vencimiento')?.value || null;

  const precioNormalVal = document.getElementById('compra-precio-normal')?.value;
  const precioMayorVal = document.getElementById('compra-precio-mayor')?.value;
  const precioDistVal = document.getElementById('compra-precio-dist')?.value;

  if (cantidadIngresada <= 0) {
    alert('Ingresa una cantidad mayor a 0.');
    return;
  }
  if (costoIngresado <= 0) {
    alert('Ingresa un costo mayor a 0.');
    return;
  }

  const { tipoEmpaque, unidadesPorCaja } = _obtenerDatosEmpaqueProducto(prod);
  const unidadesReales = tipoIngreso === 'Caja' ? (cantidadIngresada * unidadesPorCaja) : cantidadIngresada;
  const costoUnitarioReal = tipoIngreso === 'Caja' ? (costoIngresado / unidadesPorCaja) : costoIngresado;
  const subtotalUsd = cantidadIngresada * costoIngresado;

  const baseNormal = prod.precio_venta_normal ?? prod.precio_usd ?? 0;
  const precioNormalEditado = precioNormalVal !== '' ? parseFloat(precioNormalVal) : Number(baseNormal);
  const precioMayorEditado = precioMayorVal !== '' ? parseFloat(precioMayorVal) : null;
  const precioDistEditado = precioDistVal !== '' ? parseFloat(precioDistVal) : null;

  const vincCas = _resolverVinculoCasilleroCompra(prod);

  const nuevoItem = {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    producto_id: prod.id,
    sku: _obtenerSkuProducto(prod),
    nombre: prod.nombre,
    tipo_ingreso: tipoIngreso,
    tipo_empaque: tipoEmpaque,
    cantidad_ingresada: cantidadIngresada,
    unidades_por_caja: unidadesPorCaja,
    unidades_reales: unidadesReales,
    costo_unitario_usd: Number(costoUnitarioReal.toFixed(4)),
    subtotal_usd: Number(subtotalUsd.toFixed(4)),
    fecha_vencimiento: fechaVenc,
    precio_usd: Number(precioNormalEditado.toFixed(4)),
    precio_mayorista_usd: precioMayorEditado != null ? Number(precioMayorEditado.toFixed(4)) : null,
    precio_distribuidor_usd: precioDistEditado != null ? Number(precioDistEditado.toFixed(4)) : null,
    envase_retornable: vincCas.esRetornable,
    tipo_envase_retornable: vincCas.nombreCasillero
  };

  const guardado = await _guardarItemBorradorSql(nuevoItem);
  if (!guardado) return;

  await _limpiarCamposItemCompra();
  await _renderizarItemsCompraBorrador();
}

async function quitarItemCompraBorrador(uid) {
  const quitado = await _quitarItemBorradorSql(uid);
  if (!quitado) return;
  await _renderizarItemsCompraBorrador();
}

async function _renderizarItemsCompraBorrador() {
  const tbody = document.getElementById('tabla-items-compra-borrador');
  const resumen = document.getElementById('resumen-totales-compra');
  if (!tbody) return;

  const itemsSql = await _cargarBorradorCompraSql();
  const tasa = parseFloat(document.getElementById('compra-tasa')?.value) || 0;

  if (itemsSql.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">Aún no has agregado SKU a esta compra.</td></tr>';
    if (resumen) resumen.textContent = 'Total Compra: $ 0.00 (Bs. 0,00)';
    return;
  }

  let totalUsd = 0;
  tbody.innerHTML = itemsSql.map(item => {
    totalUsd += Number(item.subtotal_usd || 0);
    const uidEsc = String(item.uid).replace(/'/g, "\\'");
    const etiquetaEmpaque = item.tipo_empaque || 'Caja';
    const ingresoDesc = item.tipo_ingreso === 'Caja'
      ? `${item.cantidad_ingresada} ${etiquetaEmpaque}(s) × ${item.unidades_por_caja} und`
      : `${item.cantidad_ingresada} und.`;

    const preciosResumen = [
      `N: ${_formatoUSD(item.precio_usd)}`,
      item.precio_mayorista_usd != null ? `M: ${_formatoUSD(item.precio_mayorista_usd)}` : null,
      item.precio_distribuidor_usd != null ? `D: ${_formatoUSD(item.precio_distribuidor_usd)}` : null
    ].filter(Boolean).join(' · ');

    return `
      <tr>
        <td>
          <strong>${_escapar(item.sku)}</strong> - ${_escapar(item.nombre)}<br />
          <small style="color:#64748b;">Precios: ${_escapar(preciosResumen)}</small>
        </td>
        <td>${_escapar(ingresoDesc)}</td>
        <td><strong>${item.unidades_reales} und.</strong></td>
        <td>${_formatoUSD(item.costo_unitario_usd)}</td>
        <td>${_formatoUSD(item.subtotal_usd)}</td>
        <td>${_escapar(item.fecha_vencimiento || '—')}</td>
        <td>
          <button type="button" class="btn-accion-admin btn-eliminar-usr" onclick="quitarItemCompraBorrador('${uidEsc}')">Quitar</button>
        </td>
      </tr>
    `;
  }).join('');

  if (resumen) {
    const totalBs = tasa > 0 ? totalUsd * tasa : 0;
    resumen.textContent = `Total Compra (${itemsSql.length} SKU): ${_formatoUSD(totalUsd)} (${_formatoBsLocal(totalBs)})`;
  }
}

async function registrarCompraProducto(event) {
  event.preventDefault();
  const msg = document.getElementById('msg-compra');
  if (msg) msg.textContent = '';

  const itemsBorradorSql = await _cargarBorradorCompraSql();

  const tasa = parseFloat(document.getElementById('compra-tasa')?.value) || 0;
  const fechaHoy = typeof obtenerFechaHoyLocal === 'function' ? obtenerFechaHoyLocal() : _obtenerFechaHoyLocalFallback();
  const fecha = document.getElementById('compra-fecha')?.value || fechaHoy;
  const diasCredito = Math.max(0, parseInt(document.getElementById('compra-dias-credito')?.value, 10) || 0);
  const fechaVencimientoPago = _sumarDiasAFecha(fecha, diasCredito);
  const proveedor = document.getElementById('compra-proveedor')?.value.trim();
  const docNum = document.getElementById('compra-doc')?.value.trim() || null;
  const notasBase = document.getElementById('compra-notas')?.value.trim() || '';

  if (!proveedor) {
    alert('Ingresa el nombre del proveedor.');
    return;
  }
  if (tasa <= 0) {
    alert('Ingresa una tasa de cambio válida mayor a 0.');
    return;
  }
  if (itemsBorradorSql.length === 0) {
    alert('Agrega al menos un SKU a la compra antes de guardar.');
    return;
  }

  if (docNum) {
    const duplicadaActiva = await _existeDocumentoCompraActivo(docNum);
    if (duplicadaActiva) {
      alert(`El número de documento "${docNum}" ya está registrado en la compra #${duplicadaActiva.id} (${duplicadaActiva.proveedor}). No se puede repetir a menos que la factura esté eliminada.`);
      return;
    }
  }

  const usuarioCreador = typeof _obtenerUsuarioActualNombre === 'function'
    ? await _obtenerUsuarioActualNombre()
    : 'Usuario';
  const horaRegistro = _obtenerHoraActualTexto();
  const marcaCreacion = `[CREADA por ${usuarioCreador} | ${horaRegistro}]`;
  const marcaCredito = `[CREDITO: ${diasCredito} dias | Vence: ${fechaVencimientoPago}]`;
  const notasFinales = [notasBase, marcaCreacion, marcaCredito].filter(Boolean).join(' ');

  const totalUsd = itemsBorradorSql.reduce((acc, it) => acc + Number(it.subtotal_usd || 0), 0);
  const totalBs = totalUsd * tasa;
  const rawUserId = typeof usuarioActual !== 'undefined' && usuarioActual ? usuarioActual.id : null;
  const creadoPorId = typeof _esUuidValido === 'function' && _esUuidValido(rawUserId) ? rawUserId.trim() : null;

  const payloadCompra = {
    numero_documento: docNum,
    proveedor,
    fecha_compra: fecha,
    hora_compra: horaRegistro,
    creada_por_nombre: usuarioCreador,
    dias_credito: diasCredito,
    fecha_vencimiento_pago: fechaVencimientoPago,
    estado_pago: 'pendiente',
    tasa_cambio: tasa,
    total_usd: Number(totalUsd.toFixed(4)),
    total_ves: Number(totalBs.toFixed(4)),
    notas: notasFinales,
    creado_por: creadoPorId
  };

  let { data: compraCreada, error: errCompra } = await db
    .from('compras')
    .insert(payloadCompra)
    .select('id')
    .single();

  if (errCompra) {
    const resFallback = await db
      .from('compras')
      .insert({
        numero_documento: docNum,
        proveedor,
        fecha_compra: fecha,
        tasa_cambio: tasa,
        total_usd: Number(totalUsd.toFixed(4)),
        total_ves: Number(totalBs.toFixed(4)),
        notas: notasFinales,
        creado_por: creadoPorId
      })
      .select('id')
      .single();
    compraCreada = resFallback.data;
    errCompra = resFallback.error;
  }

  if (errCompra || !compraCreada) {
    alert('Error al registrar compra: ' + (errCompra ? errCompra.message : 'No se devolvió ID de compra'));
    return;
  }

  const itemsInsertar = itemsBorradorSql.map(it => ({
    compra_id: compraCreada.id,
    producto_id: it.producto_id,
    cantidad: it.unidades_reales,
    cantidad_ingresada: it.cantidad_ingresada,
    tipo_ingreso: it.tipo_ingreso,
    unidades_por_caja: it.unidades_por_caja,
    costo_unitario_usd: it.costo_unitario_usd,
    subtotal_usd: it.subtotal_usd,
    fecha_vencimiento: it.fecha_vencimiento
  }));

  const { error: errItems } = await db.from('compra_items').insert(itemsInsertar);
  if (errItems) {
    alert('Compra guardada, pero hubo un error al registrar los ítems: ' + errItems.message);
  }

  const acumCasilleros = new Map();
  const snapshotCostosPrevios = [];

  for (const it of itemsBorradorSql) {
    const { data: prod } = await db
      .from('productos')
      .select('*')
      .eq('id', it.producto_id)
      .maybeSingle();
    if (!prod) continue;

    const { unidadesPorCaja } = _obtenerDatosEmpaqueProducto(prod);
    const stockAnterior = Number(prod.stock || 0);
    const costoAnterior = Number(prod.costo_usd || 0);
    const undSumadas = Number(it.unidades_reales || 0);
    const costoUnitCompra = Number(it.costo_unitario_usd || 0);
    const nuevoStock = stockAnterior + undSumadas;
    const nuevoCosto = nuevoStock > 0
      ? ((stockAnterior * costoAnterior) + (undSumadas * costoUnitCompra)) / nuevoStock
      : costoUnitCompra;

    snapshotCostosPrevios.push({
      producto_id: prod.id,
      sku: _obtenerSkuProducto(prod),
      stock_anterior: stockAnterior,
      costo_anterior_usd: Number(costoAnterior.toFixed(4)),
      unidades_sumadas: undSumadas
    });

    const pNormalFinal = it.precio_usd != null ? Number(it.precio_usd) : Number(prod.precio_venta_normal ?? prod.precio_usd ?? 0);
    const pMayorFinal = it.precio_mayorista_usd != null ? Number(it.precio_mayorista_usd) : (prod.precio_venta_mayorista ?? prod.precio_mayorista_usd ?? null);
    const pDistFinal = it.precio_distribuidor_usd != null ? Number(it.precio_distribuidor_usd) : (prod.precio_venta_distribuidora ?? prod.precio_distribuidor_usd ?? null);

    const updateProdPrincipal = {
      stock: nuevoStock,
      costo_usd: Number(nuevoCosto.toFixed(4)),
      precio_usd: pNormalFinal,
      precio_venta_normal: pNormalFinal,
      precio_mayorista_usd: pMayorFinal,
      precio_venta_mayorista: pMayorFinal,
      precio_distribuidor_usd: pDistFinal,
      precio_venta_distribuidora: pDistFinal
    };
    if (it.fecha_vencimiento) {
      updateProdPrincipal.fecha_vencimiento = it.fecha_vencimiento;
    }

    let resUpdateProd = await db.from('productos').update(updateProdPrincipal).eq('id', prod.id);
    if (resUpdateProd.error) {
      const updateProdFallback = {
        stock: nuevoStock,
        costo_usd: Number(nuevoCosto.toFixed(4)),
        precio_usd: pNormalFinal,
        precio_mayorista_usd: pMayorFinal,
        precio_distribuidor_usd: pDistFinal
      };
      if (it.fecha_vencimiento) updateProdFallback.fecha_vencimiento = it.fecha_vencimiento;
      await db.from('productos').update(updateProdFallback).eq('id', prod.id);
    }

    const vincCas = _resolverVinculoCasilleroCompra(prod);
    if (vincCas.esRetornable) {
      const cantidadCasilleros = it.tipo_ingreso === 'Caja'
        ? Number(it.cantidad_ingresada || 0)
        : Math.ceil(undSumadas / unidadesPorCaja);

      const claveCas = vincCas.casilleroId
        ? `id:${vincCas.casilleroId}`
        : `nom:${String(vincCas.nombreCasillero).trim().toLowerCase()}`;

      const prevCas = acumCasilleros.get(claveCas) || { vinc: vincCas, cantidad: 0 };
      prevCas.cantidad += cantidadCasilleros;
      acumCasilleros.set(claveCas, prevCas);
    }
  }

  if (snapshotCostosPrevios.length > 0) {
    const marcaSnapshot = `[COSTOS_PREV:${JSON.stringify(snapshotCostosPrevios)}]`;
    await db.from('compras').update({ notas: `${notasFinales} ${marcaSnapshot}` }).eq('id', compraCreada.id);
  }

  for (const { vinc, cantidad: sumaCant } of acumCasilleros.values()) {
    if (sumaCant <= 0) continue;
    const cas = await _buscarCasilleroCompraMatch(vinc);
    if (cas) {
      const nuevoAlmacen = Number(cas.stock_almacen || 0) + sumaCant;
      const nuevaCuentaPorPagar = Number(cas.por_pagar_proveedor || 0) + sumaCant;
      await db.from('casilleros').update({
        stock_almacen: nuevoAlmacen,
        por_pagar_proveedor: nuevaCuentaPorPagar
      }).eq('id', cas.id);
    }
  }

  if (msg) {
    msg.textContent = `Compra registrada (${itemsBorradorSql.length} SKU · ${_formatoUSD(totalUsd)} · Crédito ${diasCredito}d). Inventario, almacén y casilleros por pagar actualizados.`;
  }

  await _limpiarBorradorCompraSql();
  cerrarModalCompra();

  await Promise.all([
    typeof cargarCasilleros === 'function' ? cargarCasilleros() : Promise.resolve(),
    typeof _poblarOpcionesEnvaseRetornable === 'function' ? _poblarOpcionesEnvaseRetornable() : Promise.resolve(),
    typeof cargarProductos === 'function' ? cargarProductos() : Promise.resolve(),
    _poblarSelectProductosCompra(),
    cargarCompras()
  ]);
}

function _construirMarcaAguaHtml(meta) {
  return `
    <div class="marca-agua-eliminada" style="
      position:absolute;
      inset:0;
      display:flex;
      flex-direction:column;
      justify-content:center;
      align-items:center;
      pointer-events:none;
      z-index:20;
      overflow:hidden;
    ">
      <div style="
        transform:rotate(-26deg);
        border:4px solid rgba(220, 38, 38, 0.28);
        color:rgba(220, 38, 38, 0.32);
        padding:16px 32px;
        border-radius:12px;
        text-align:center;
        font-weight:800;
        user-select:none;
        background:rgba(255, 255, 255, 0.25);
      ">
        <div style="font-size:32px; letter-spacing:2px;">FACTURA ELIMINADA</div>
        <div style="font-size:14px; margin-top:6px;">Por: ${_escapar(meta.usuario)}</div>
        <div style="font-size:13px; margin-top:2px;">Fecha y Hora: ${_escapar(meta.fechaHora)}</div>
      </div>
    </div>
  `;
}

async function verFacturaCompra(compraId) {
  const overlay = document.getElementById('modal-ver-compra-overlay');
  const contenedor = document.getElementById('contenido-factura-compra');
  if (!overlay || !contenedor) return;

  contenedor.innerHTML = '<p>Cargando información de la factura...</p>';
  overlay.style.display = 'flex';

  const { data: compra, error: errCompra } = await db
    .from('compras')
    .select('*')
    .eq('id', compraId)
    .maybeSingle();

  if (errCompra || !compra) {
    contenedor.innerHTML = '<p>No se encontró el registro de compra en la base de datos.</p>';
    return;
  }

  const anulada = _esCompraAnulada(compra);
  const metaEliminacion = anulada ? _extraerMetaEliminacion(compra) : null;
  const diasCredito = _extraerDiasCreditoCompra(compra);
  const fechaVencePago = _obtenerVencimientoPagoCompra(compra);

  const [{ data: empresa }, { data: items, error: errItems }, { data: productosSql }] = await Promise.all([
    db.from('config_empresa').select('*').eq('id', 1).maybeSingle(),
    db.from('compra_items').select('*').eq('compra_id', compra.id).order('id', { ascending: true }),
    db.from('productos').select('*')
  ]);

  if (errItems) {
    contenedor.innerHTML = `<p>Error al cargar los ítems de la compra: ${_escapar(errItems.message)}</p>`;
    return;
  }

  const mapaProd = new Map((productosSql || []).map(p => [String(p.id), p]));
  const listaItems = items || [];

  const filasItems = listaItems.length > 0
    ? listaItems.map(it => {
      const prod = mapaProd.get(String(it.producto_id));
      const skuTexto = prod ? _obtenerSkuProducto(prod) : `ID #${it.producto_id}`;
      const nombreProd = prod ? prod.nombre : 'Producto';
      const { tipoEmpaque, unidadesPorCaja } = _obtenerDatosEmpaqueProducto({
        ...(prod || {}),
        unidades_por_caja: it.unidades_por_caja || (prod && prod.unidades_por_caja) || 1
      });
      const cantIngresada = Number(it.cantidad_ingresada || it.cantidad || 0);
      const tipoIngreso = it.tipo_ingreso || 'Unidad';
      const ingresoFmt = tipoIngreso === 'Caja'
        ? `${cantIngresada} ${tipoEmpaque}(s) × ${unidadesPorCaja} und`
        : `${cantIngresada} und.`;
      const undReales = Number(it.cantidad || cantIngresada);
      const costoUnit = Number(it.costo_unitario_usd || 0);
      const subtotalUsd = Number(it.subtotal_usd || (undReales * costoUnit));
      const subtotalBs = subtotalUsd * Number(compra.tasa_cambio || 0);

      return `
        <tr>
          <td><strong>${_escapar(skuTexto)}</strong> — ${_escapar(nombreProd)}</td>
          <td>${_escapar(ingresoFmt)}</td>
          <td><strong>${undReales} und.</strong></td>
          <td>${_formatoUSD(costoUnit)}</td>
          <td>${_formatoUSD(subtotalUsd)}</td>
          <td>${_formatoBsLocal(subtotalBs)}</td>
          <td>${_escapar(it.fecha_vencimiento || (prod && prod.fecha_vencimiento) || '—')}</td>
        </tr>
      `;
    }).join('')
    : '<tr><td colspan="7">No hay ítems detallados registrados para esta compra.</td></tr>';

  const notasLimpias = String(compra.notas || '')
    .replace(/\s*\[CREADA[^\]]*\]/gi, '')
    .replace(/(?:\s*\[ANULADA\])+/gi, '')
    .replace(/\s*\[ELIMINADA[^\]]*\]/gi, '')
    .replace(/\s*\[CREDITO[^\]]*\]/gi, '')
    .replace(/\s*\[COSTOS_PREV:[^\]]*\]/gi, '')
    .trim();

  contenedor.innerHTML = `
    <div id="area-impresion-factura" style="position:relative; background:#ffffff; color:#111827; padding:14px; border:1px solid #e5e7eb; border-radius:8px; overflow:hidden;">
      ${anulada ? _construirMarcaAguaHtml(metaEliminacion) : ''}
      ${anulada ? `
        <div style="position:relative; z-index:25; margin-bottom:12px; padding:8px 12px; background:#fef2f2; color:#991b1b; border:1px solid #fecaca; border-radius:6px; font-size:13px; font-weight:600;">
          FACTURA ELIMINADA — Por: ${_escapar(metaEliminacion.usuario)} · Fecha y hora: ${_escapar(metaEliminacion.fechaHora)}
        </div>
      ` : ''}
      <div style="position:relative; z-index:10; display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; border-bottom:2px solid #111827; padding-bottom:12px;">
        <div>
          <h3 style="margin:0; font-size:20px;">${_escapar((empresa && empresa.nombre_empresa) || 'Distribuidora')}</h3>
          ${empresa && empresa.rif ? `<div style="font-size:13px; color:#374151;">RIF: ${_escapar(empresa.rif)}</div>` : ''}
          ${empresa && empresa.telefonos ? `<div style="font-size:13px; color:#374151;">Teléfonos: ${_escapar(empresa.telefonos)}</div>` : ''}
          ${empresa && empresa.direccion ? `<div style="font-size:12px; color:#6b7280;">${_escapar(empresa.direccion)}</div>` : ''}
        </div>
        <div style="text-align:right;">
          <div style="font-size:16px; font-weight:700;">SOPORTE DE COMPRA #${_escapar(compra.id)}</div>
          <div style="font-size:13px;"><strong>Documento:</strong> ${_escapar(compra.numero_documento || '—')}</div>
          <div style="font-size:13px;"><strong>Fecha:</strong> ${_escapar(compra.fecha_compra)}</div>
          <div style="font-size:13px;"><strong>Crédito:</strong> ${diasCredito > 0 ? `${diasCredito} días (Vence ${fechaVencePago})` : 'Contado'}</div>
          <div style="font-size:13px;"><strong>Tasa:</strong> ${_formatoBsLocal(compra.tasa_cambio)}</div>
        </div>
      </div>

      <div style="position:relative; z-index:10; margin-top:12px; display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px; background:#f9fafb; padding:10px 12px; border-radius:6px; border:1px solid #e5e7eb;">
        <div><strong>Proveedor:</strong> ${_escapar(compra.proveedor || '—')}</div>
        <div><strong>Total SKU:</strong> ${listaItems.length}</div>
        <div><strong>Notas:</strong> ${_escapar(notasLimpias || 'Sin observaciones')}</div>
      </div>

      <table style="position:relative; z-index:10; margin-top:14px;">
        <thead>
          <tr>
            <th>SKU / Producto</th>
            <th>Presentación / Ingreso</th>
            <th>Unidades Reales</th>
            <th>Costo Unit. USD</th>
            <th>Subtotal USD</th>
            <th>Subtotal Bs.</th>
            <th>Vencimiento</th>
          </tr>
        </thead>
        <tbody>
          ${filasItems}
        </tbody>
      </table>

      <div style="position:relative; z-index:10; margin-top:16px; display:flex; justify-content:flex-end;">
        <div style="min-width:260px; background:#f9fafb; border:1px solid #d1d5db; border-radius:8px; padding:12px;">
          <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span>Total USD:</span>
            <strong>${_formatoUSD(compra.total_usd)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:15px;">
            <span>Total Bs.:</span>
            <strong>${_formatoBsLocal(compra.total_ves)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;
}

function cerrarModalVerCompra() {
  const overlay = document.getElementById('modal-ver-compra-overlay');
  if (overlay) overlay.style.display = 'none';
}

function imprimirFacturaCompraActual() {
  const area = document.getElementById('area-impresion-factura');
  if (!area) return;

  const ventana = window.open('', '_blank', 'width=900,height=700');
  if (!ventana) {
    alert('Permite las ventanas emergentes en tu navegador para imprimir la factura.');
    return;
  }

  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Factura de Compra</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 24px;
          color: #111827;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
        }
        th, td {
          border-bottom: 1px solid #d1d5db;
          padding: 8px;
          text-align: left;
          font-size: 13px;
        }
        th {
          background: #f3f4f6;
        }
        @media print {
          body { margin: 0; }
        }
      </style>
    </head>
    <body>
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

function _extraerSnapshotCostosCompra(compra) {
  const match = String(compra?.notas || '').match(/\[COSTOS_PREV:(\[[\s\S]*?\])\]/);
  if (!match || !match[1]) return new Map();
  try {
    const arr = JSON.parse(match[1]);
    return new Map(arr.map(x => [String(x.producto_id), x]));
  } catch (_) {
    return new Map();
  }
}

async function eliminarCompra(id) {
  const { data: c, error: errCompra } = await db
    .from('compras')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (errCompra || !c) {
    alert('No se encontró la compra en la base de datos.');
    return;
  }
  if (_esCompraAnulada(c)) {
    alert('Esta factura ya fue eliminada anteriormente.');
    return;
  }
  if (!confirm(`¿Eliminar la compra #${c.id} (${c.proveedor}) y rebajar las cantidades del inventario? El registro quedará desactivado en gris claro.`)) return;

  const { data: itemsCompra, error: errLeerItems } = await db
    .from('compra_items')
    .select('*')
    .eq('compra_id', c.id);

  if (errLeerItems) {
    alert('Error al consultar los ítems de la compra: ' + errLeerItems.message);
    return;
  }

  const listaItems = itemsCompra || [];
  const mapaSnapshot = _extraerSnapshotCostosCompra(c);
  const acumReversionCasilleros = new Map();

  for (const it of listaItems) {
    const { data: prod } = await db
      .from('productos')
      .select('*')
      .eq('id', it.producto_id)
      .maybeSingle();
    if (!prod) continue;

    const unidadesARebajar = Number(it.cantidad || 0);
    const stockActual = Number(prod.stock || 0);
    const nuevoStock = Math.max(0, stockActual - unidadesARebajar);
    const snap = mapaSnapshot.get(String(prod.id));

    const updateProd = { stock: nuevoStock };
    if (snap && snap.costo_anterior_usd !== undefined) {
      updateProd.costo_usd = Number(snap.costo_anterior_usd || 0);
    }

    const { error: errProd } = await db
      .from('productos')
      .update(updateProd)
      .eq('id', prod.id);

    if (errProd) {
      alert(`Error al rebajar stock del producto "${prod.nombre}": ` + errProd.message);
      return;
    }

    const vincCas = _resolverVinculoCasilleroCompra(prod);
    if (vincCas.esRetornable) {
      const { unidadesPorCaja } = _obtenerDatosEmpaqueProducto({
        ...prod,
        unidades_por_caja: it.unidades_por_caja || prod.unidades_por_caja || 1
      });
      const cantCasilleros = it.tipo_ingreso === 'Caja'
        ? Number(it.cantidad_ingresada || 0)
        : Math.ceil(unidadesARebajar / unidadesPorCaja);

      const claveCas = vincCas.casilleroId
        ? `id:${vincCas.casilleroId}`
        : `nom:${String(vincCas.nombreCasillero).trim().toLowerCase()}`;

      const prevCas = acumReversionCasilleros.get(claveCas) || { vinc: vincCas, cantidad: 0 };
      prevCas.cantidad += cantCasilleros;
      acumReversionCasilleros.set(claveCas, prevCas);
    }
  }

  for (const { vinc, cantidad: restaCant } of acumReversionCasilleros.values()) {
    if (restaCant <= 0) continue;
    const cas = await _buscarCasilleroCompraMatch(vinc);
    if (cas) {
      const nuevoAlmacen = Math.max(0, Number(cas.stock_almacen || 0) - restaCant);
      const nuevaCuentaPorPagar = Math.max(0, Number(cas.por_pagar_proveedor || 0) - restaCant);
      await db.from('casilleros').update({
        stock_almacen: nuevoAlmacen,
        por_pagar_proveedor: nuevaCuentaPorPagar
      }).eq('id', cas.id);
    }
  }

  const usuarioElimino = typeof _obtenerUsuarioActualNombre === 'function'
    ? await _obtenerUsuarioActualNombre()
    : 'Usuario';
  const fechaHoraElimino = _obtenerFechaHoraActualTexto();
  const marcaNota = `[ELIMINADA por ${usuarioElimino} | ${fechaHoraElimino}]`;
  const notasBase = String(c.notas || '')
    .replace(/(?:\s*\[ANULADA\])+/gi, '')
    .replace(/\s*\[ELIMINADA[^\]]*\]/gi, '')
    .replace(/\s*\[COSTOS_PREV:[^\]]*\]/gi, '')
    .trim();
  const notaActualizada = notasBase ? `${notasBase} ${marcaNota}` : marcaNota;

  let { error: errMarcar } = await db
    .from('compras')
    .update({
      anulada: true,
      estado: 'eliminada',
      eliminada_por: usuarioElimino,
      eliminada_en: fechaHoraElimino,
      notas: notaActualizada
    })
    .eq('id', c.id);

  if (errMarcar) {
    const resFallback = await db
      .from('compras')
      .update({
        anulada: true,
        estado: 'eliminada',
        notas: notaActualizada
      })
      .eq('id', c.id);
    errMarcar = resFallback.error;
  }

  if (errMarcar) {
    const resFallbackNotas = await db
      .from('compras')
      .update({ notas: notaActualizada })
      .eq('id', c.id);
    errMarcar = resFallbackNotas.error;
  }

  if (errMarcar) {
    alert('Error al marcar la compra como eliminada: ' + errMarcar.message);
    return;
  }

  const msg = document.getElementById('msg-compra');
  if (msg) {
    msg.textContent = `Compra #${c.id} eliminada por ${usuarioElimino} (${fechaHoraElimino}) y stock revertido.`;
  }

  await Promise.all([
    typeof cargarCasilleros === 'function' ? cargarCasilleros() : Promise.resolve(),
    typeof _poblarOpcionesEnvaseRetornable === 'function' ? _poblarOpcionesEnvaseRetornable() : Promise.resolve(),
    typeof cargarProductos === 'function' ? cargarProductos() : Promise.resolve(),
    _poblarSelectProductosCompra(),
    cargarCompras()
  ]);
}

function limpiarFiltrosCompras() {
  const fDesde = document.getElementById('filtro-compra-desde');
  const fHasta = document.getElementById('filtro-compra-hasta');
  const fDoc = document.getElementById('filtro-compra-doc');
  const fProv = document.getElementById('filtro-compra-proveedor');
  const fProd = document.getElementById('filtro-compra-producto');

  if (fDesde) fDesde.value = '';
  if (fHasta) fHasta.value = '';
  if (fDoc) fDoc.value = '';
  if (fProv) fProv.value = '';
  if (fProd) fProd.value = '';

  cargarCompras();
}

async function cargarCompras() {
  const tbody = document.getElementById('tabla-compras');
  const resumenEl = document.getElementById('info-resumen-compras');
  if (!tbody) return;

  const { data: todasActivas } = await db
    .from('compras')
    .select('*')
    .order('fecha_compra', { ascending: false })
    .order('id', { ascending: false });

  const comprasNoAnuladas = (todasActivas || []).filter(c => !_esCompraAnulada(c));
  await _actualizarPanelResumenCompras(comprasNoAnuladas);

  const fechaDesde = document.getElementById('filtro-compra-desde')?.value || '';
  const fechaHasta = document.getElementById('filtro-compra-hasta')?.value || '';
  const docFiltro = (document.getElementById('filtro-compra-doc')?.value || '').trim().toLowerCase();
  const proveedorFiltro = (document.getElementById('filtro-compra-proveedor')?.value || '').trim().toLowerCase();
  const productoFiltro = document.getElementById('filtro-compra-producto')?.value || '';

  const hayFiltros = Boolean(fechaDesde || fechaHasta || docFiltro || proveedorFiltro || productoFiltro);

  let query = db
    .from('compras')
    .select('*')
    .order('fecha_compra', { ascending: false })
    .order('id', { ascending: false });

  if (fechaDesde) {
    query = query.gte('fecha_compra', fechaDesde);
  }
  if (fechaHasta) {
    query = query.lte('fecha_compra', fechaHasta);
  }
  if (!hayFiltros) {
    query = query.limit(5);
  } else {
    query = query.limit(100);
  }

  const { data, error } = await query;
  if (error) {
    tbody.innerHTML = `<tr><td colspan="7">Error: ${_escapar(error.message)}</td></tr>`;
    return;
  }

  let lista = data || [];

  if (docFiltro) {
    lista = lista.filter(c => String(c.numero_documento || '').toLowerCase().includes(docFiltro));
  }

  if (proveedorFiltro) {
    lista = lista.filter(c => String(c.proveedor || '').toLowerCase().includes(proveedorFiltro));
  }

  if (productoFiltro && lista.length > 0) {
    const compraIds = lista.map(c => c.id);
    const { data: itemsMatch } = await db
      .from('compra_items')
      .select('compra_id')
      .eq('producto_id', productoFiltro)
      .in('compra_id', compraIds);

    const idsConProducto = new Set((itemsMatch || []).map(x => String(x.compra_id)));
    lista = lista.filter(c => idsConProducto.has(String(c.id)));
  }

  if (resumenEl) {
    resumenEl.textContent = hayFiltros
      ? `Resultados filtrados: ${lista.length} compra(s)`
      : `Mostrando las últimas ${lista.length} compra(s)`;
  }

  if (lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No hay compras que coincidan con el criterio.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map(c => {
    const idEsc = String(c.id).replace(/'/g, "\\'");
    const anulada = _esCompraAnulada(c);
    const metaElim = anulada ? _extraerMetaEliminacion(c) : null;
    const metaCreacion = _extraerMetaCreacion(c);
    const diasCredito = _extraerDiasCreditoCompra(c);
    const fechaVence = _obtenerVencimientoPagoCompra(c);

    const estiloFila = anulada
      ? 'style="background:#f1f5f9; color:#94a3b8; opacity:0.82;"'
      : '';
    const estiloTexto = anulada ? 'text-decoration:line-through; color:#94a3b8;' : '';
    const colorSubMeta = anulada ? '#cbd5e1' : '#94a3b8';

    const partesSubMeta = [
      metaCreacion.hora,
      metaCreacion.usuario,
      !anulada && diasCredito > 0 ? `Créd. ${diasCredito}d (Vence ${fechaVence})` : null
    ].filter(Boolean).join(' · ');

    return `
      <tr ${estiloFila} aria-disabled="${anulada ? 'true' : 'false'}">
        <td>
          <span style="${estiloTexto}">${_escapar(c.fecha_compra)}</span>
          ${partesSubMeta
            ? `<br /><small style="font-size:10.5px; line-height:1.2; color:${colorSubMeta};">${_escapar(partesSubMeta)}</small>`
            : ''
          }
        </td>
        <td style="${estiloTexto}">${_escapar(c.numero_documento || '—')}</td>
        <td>
          <span style="${estiloTexto}">${_escapar(c.proveedor)}</span>
          ${anulada
            ? `<br /><small style="color:#94a3b8; font-weight:600;">Eliminada por ${_escapar(metaElim.usuario)} (${_escapar(metaElim.fechaHora)})</small>`
            : ''
          }
        </td>
        <td style="${estiloTexto}">${_formatoBsLocal(c.tasa_cambio)}</td>
        <td style="${estiloTexto}">${_formatoUSD(c.total_usd)}</td>
        <td style="${estiloTexto}">${_formatoBsLocal(c.total_ves)}</td>
        <td>
          <div class="acciones-usuario-grupo">
            <button type="button" class="btn-accion-admin btn-primary-admin" onclick="verFacturaCompra('${idEsc}')">Ver Factura</button>
            <button
              type="button"
              class="btn-accion-admin btn-eliminar-usr"
              ${anulada ? 'disabled style="opacity:0.45; cursor:not-allowed; pointer-events:none;"' : `onclick="eliminarCompra('${idEsc}')"`}
            >
              Eliminar
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}
