// Interfaz del planificador de crafteo para la ventana principal (interior de #craft-planner-grid).
// Renderiza los dos paneles («Planificador de ruta» y «¿Merece la pena?») y gestiona sus eventos delegados.
import './plan-vista.css';
import {
  formatearProbabilidad,
  formatearRangosDeModPob,
  gruposDisponibles,
  type EstadoCrafteo,
  type GrupoCrafteo,
  type TipoAfijoPob,
} from '../crafteo';
import { coincidePlan, imagenesMonedas, textoSiguiente, type IconoMoneda } from '../plan-calculo';
import {
  MAX_OBJETIVOS,
  NOTA_PLAN,
  textoEstado,
  tiersObjetivo,
  type FalloPlan,
  type ObjetivoPlan,
  type PasoPlan,
  type PlanGuardado,
  type ResultadoPlan,
} from '../planificador';

export type Compra =
  | { estado: 'libre' }
  | { estado: 'buscando' }
  | { estado: 'lista'; precio?: number; total: number; enlace: string; sinReconocer: number }
  | { estado: 'error'; mensaje: string };

export interface DatosPlan {
  crafteo: EstadoCrafteo;
  plan: PlanGuardado | null;
  resultado: ResultadoPlan | FalloPlan | 'calculando' | null;
  formatear: (valorPrimaria: number) => string;
  compra: Compra;
  icono?: IconoMoneda;
  /** Moneda elegida para los precios: id de poe.ninja, o '' para la automática. */
  unidad?: string;
}

interface AccionesPlan {
  datos: () => DatosPlan | null;
  cambiarPlan: (plan: PlanGuardado | null) => void;
  cambiarUnidad: (unidad: string) => void;
  comprarHecho: () => void;
  abrirEnlace: (url: string) => void;
}

const MAX_POR_LADO = 3;

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const ORBE_DE_UNIDAD: Record<string, string> = { div: 'Divine Orb', ex: 'Exalted Orb', chaos: 'Chaos Orb' };

/** Precio escapado, con la imagen del orbe en lugar de «div», «ex» o «chaos» (si no carga, vuelve el texto). */
function conIcono(texto: string, icono?: IconoMoneda): string {
  return esc(texto).replace(/(\d) (div|ex|chaos)(?![a-z])/g, (todo, cifra: string, unidad: string) => {
    const url = icono?.(ORBE_DE_UNIDAD[unidad]);
    return url ? `${cifra} <img class="moneda moneda-ico" src="${esc(url)}" alt="${unidad}" title="${unidad}" draggable="false">` : todo;
  });
}

const UNIDADES = [['', 'Automática'], ['chaos', 'Chaos'], ['exalted', 'Exalted'], ['divine', 'Divine']];

function selectorUnidad(elegida = ''): string {
  const opciones = UNIDADES.map(([v, t]) => `<option value="${v}"${v === elegida ? ' selected' : ''}>${t}</option>`).join('');
  return `<label class="plan-unidad c-muted">Precios en <select data-plan="unidad">${opciones}</select></label>`;
}

/** «131 – 634 [orbe]»: si las dos cifras van en la misma moneda, la unidad sale una vez. */
function rango(desde: string, hasta: string, icono?: IconoMoneda): string {
  const unidad = / (div|ex|chaos)$/.exec(hasta)?.[0];
  const corto = unidad && desde.endsWith(unidad) ? esc(desde.slice(0, -unidad.length)) : conIcono(desde, icono);
  return `${corto} – ${conIcono(hasta, icono)}`;
}

const cupo = (nombre: string, n: number, max: number): string =>
  `<span class="plan-cupo-dato${n >= max ? ' is-lleno' : ''}">${nombre} <strong class="num">${n}/${max}</strong></span>`;

function formatearUno(n: number): string {
  return (Number.isFinite(n) ? n : 0).toFixed(1).replace('.', ',');
}

function ilvlDe(crafteo: EstadoCrafteo): number {
  return crafteo.item.nivelItem ?? crafteo.modsPob.nivelItem;
}

function claveGrupo(tipo: TipoAfijoPob, grupo: string): string {
  return `${tipo}:${grupo}`;
}

function parsearClaveGrupo(valor: string): { tipo: TipoAfijoPob; grupo: string } | null {
  const sep = valor.indexOf(':');
  if (sep <= 0) return null;
  const tipo = valor.slice(0, sep);
  const grupo = valor.slice(sep + 1);
  if ((tipo !== 'Prefix' && tipo !== 'Suffix') || !grupo) return null;
  return { tipo, grupo };
}

function opcionesTierHtml(crafteo: EstadoCrafteo, valorGrupo: string): string {
  const parsed = parsearClaveGrupo(valorGrupo);
  if (!parsed) return '';
  const tiers = tiersObjetivo(crafteo.modsPob.pool, parsed, ilvlDe(crafteo));
  return tiers
    .map((mod, idx) => {
      const t = idx + 1;
      const rango = formatearRangosDeModPob(mod);
      return `<option value="${t}">T${t}${rango ? ` (${esc(rango)})` : ''}</option>`;
    })
    .join('');
}

function etiquetaObjetivo(crafteo: EstadoCrafteo, o: ObjetivoPlan): string {
  const tiers = tiersObjetivo(crafteo.modsPob.pool, o, ilvlDe(crafteo));
  if (tiers.length > 0) return tiers[0].lineas.join(' / ');
  const cualquiera = crafteo.modsPob.pool.find((m) => m.grupo === o.grupo && m.tipo === o.tipo);
  return cualquiera ? cualquiera.lineas.join(' / ') : o.grupo;
}

function esResultadoOk(r: DatosPlan['resultado']): r is ResultadoPlan {
  return !!r && r !== 'calculando' && !('error' in r);
}

function pasoHtml(paso: PasoPlan, indice: number, totalObjetivos: number, formatear: (v: number) => string, icono?: IconoMoneda): string {
  const estadoTxt = textoEstado(paso.estado, totalObjetivos);
  const probHtml =
    !paso.reinicio && paso.probObjetivo > 0
      ? `<span class="plan-paso-prob num">${esc(formatearProbabilidad(paso.probObjetivo))}</span>`
      : '';
  const usosHtml = `<span class="num">×${esc(formatearUno(paso.usos))} de media</span>`;
  const costeHtml = `<span class="num">${conIcono(formatear(paso.coste), icono)} / uso</span>`;

  return `
    <li class="step-item${paso.reinicio ? ' is-reinicio' : ''}">
      <span class="step-num num">${indice + 1}</span>
      <div class="plan-paso-cuerpo">
        <div class="plan-paso-linea">
          <span class="plan-paso-estado">${esc(estadoTxt)}</span>
          <span class="plan-paso-flecha" aria-hidden="true">→</span>
          <strong class="plan-paso-accion">${imagenesMonedas(paso.monedas, icono)}${esc(paso.accion)}</strong>
        </div>
        <div class="plan-paso-meta">
          ${probHtml}
          ${usosHtml}
          ${costeHtml}
        </div>
      </div>
    </li>
  `;
}

function renderPanelIzquierdo(
  d: DatosPlan,
  objetivos: ObjetivoPlan[],
  planDeOtraBase: boolean,
  precioBaseEx: number,
): string {
  const elegidos = new Set(objetivos.map((o) => claveGrupo(o.tipo, o.grupo)));
  const disponibles = gruposDisponibles(d.crafteo, { incluirPresentes: true }).filter(
    (g) => !elegidos.has(claveGrupo(g.tipo, g.grupo)),
  );
  const nPref = objetivos.filter((o) => o.tipo === 'Prefix').length;
  const nSuf = objetivos.filter((o) => o.tipo === 'Suffix').length;
  const lleno = objetivos.length >= MAX_OBJETIVOS;
  const prefDesactivado = lleno || nPref >= MAX_POR_LADO;
  const sufDesactivado = lleno || nSuf >= MAX_POR_LADO;

  const prefijos = disponibles.filter((g) => g.tipo === 'Prefix');
  const sufijos = disponibles.filter((g) => g.tipo === 'Suffix');

  const esHabilitado = (g: GrupoCrafteo) => !(g.tipo === 'Prefix' ? prefDesactivado : sufDesactivado);
  const grupoInicial = disponibles.find(esHabilitado);
  const claveInicial = grupoInicial ? claveGrupo(grupoInicial.tipo, grupoInicial.grupo) : '';

  const renderGrupoOpciones = (lista: GrupoCrafteo[], desactivado: boolean) =>
    lista
      .map((g) => {
        const val = claveGrupo(g.tipo, g.grupo);
        const sel = !desactivado && val === claveInicial ? ' selected' : '';
        const dis = desactivado ? ' disabled' : '';
        return `<option value="${esc(val)}"${sel}${dis}>${esc(g.etiqueta)}</option>`;
      })
      .join('');

  const optgroupsHtml = [
    prefijos.length
      ? `<optgroup label="Prefijos"${prefDesactivado ? ' disabled' : ''}>${renderGrupoOpciones(prefijos, prefDesactivado)}</optgroup>`
      : '',
    sufijos.length
      ? `<optgroup label="Sufijos"${sufDesactivado ? ' disabled' : ''}>${renderGrupoOpciones(sufijos, sufDesactivado)}</optgroup>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  const tiersHtml = claveInicial ? opcionesTierHtml(d.crafteo, claveInicial) : '';
  const puedeAnadir = Boolean(grupoInicial && tiersHtml);
  const hayAlgoQueBorrar = objetivos.length > 0 || planDeOtraBase;

  const avisoBaseHtml = planDeOtraBase && d.plan
    ? `<div class="plan-aviso-base" role="status">El plan guardado es para ${esc(d.plan.base)}. Al añadir un mod se empezará un plan nuevo para esta base.</div>`
    : '';

  const listaObjetivosHtml = objetivos.length
    ? `<ul class="plan-objetivos">${objetivos
        .map((o, i) => {
          const tierTxt = o.tierMin <= 1 ? 'T1' : `T1–T${o.tierMin}`;
          const marcaTipo = o.tipo === 'Prefix' ? 'P' : 'S';
          const claseTipo = o.tipo === 'Prefix' ? 'prefix' : 'suffix';
          return `
            <li class="plan-objetivo-item">
              <span class="plan-objetivo-info">
                <span class="afijo ${claseTipo}">${marcaTipo}</span>
                <span class="tier-badge${o.tierMin <= 1 ? ' tier-1' : ''}">${esc(tierTxt)}</span>
                <span class="plan-objetivo-txt">${esc(etiquetaObjetivo(d.crafteo, o))}</span>
              </span>
              <button type="button" class="plan-quitar" data-plan="quitar" data-i="${i}" title="Quitar objetivo" aria-label="Quitar objetivo">✕</button>
            </li>
          `;
        })
        .join('')}</ul>`
    : '';

  let rutaHtml = '';
  const res = d.resultado;
  if (res === 'calculando') {
    rutaHtml = '<div class="plan-estado plan-calculando"><span class="trade-spinner" aria-hidden="true"></span><span>Calculando…</span></div>';
  } else if (res === null) {
    rutaHtml =
      objetivos.length === 0
        ? `<div class="plan-estado">Elige hasta ${MAX_OBJETIVOS} mods objetivo (máx. 3 prefijos y 3 sufijos) y su peor tier aceptable para calcular la ruta más económica.</div>`
        : '<div class="plan-estado">Ajusta los objetivos o el precio de la base para calcular la ruta.</div>';
  } else if ('error' in res) {
    rutaHtml = `<div class="plan-estado plan-error" role="alert">${esc(res.error)}</div>`;
  } else {
    const sigTxt = res.completo || res.siguiente ? textoSiguiente(res) : '';
    const claseSig = res.completo ? ' is-completo' : res.siguiente?.reinicio ? ' is-reinicio' : '';
    const sigHtml = sigTxt ? `<div class="plan-siguiente${claseSig}">${imagenesMonedas(res.siguiente?.monedas ?? [], d.icono)}${esc(sigTxt)}</div>` : '';
    const nObj = objetivos.length || d.plan?.objetivos.length || 0;
    const pasosHtml = res.pasos.length
      ? `<ol class="step-list">${res.pasos.map((p, i) => pasoHtml(p, i, nObj, d.formatear, d.icono)).join('')}</ol>`
      : '';
    rutaHtml = `${sigHtml}${pasosHtml}`;
  }

  return `
    <div class="panel plan-panel-izq">
      <div class="panel-title">
        <span>Planificador de ruta</span>
        <span class="panel-title-right">
          <span class="plan-cupo">${cupo('Mods', objetivos.length, MAX_OBJETIVOS)}${cupo('Prefijos', nPref, MAX_POR_LADO)}${cupo('Sufijos', nSuf, MAX_POR_LADO)}</span>
          <button type="button" class="plan-btn-borrar" data-plan="borrar"${hayAlgoQueBorrar ? '' : ' disabled'}>Borrar</button>
        </span>
      </div>

      ${avisoBaseHtml}

      <div class="plan-controles">
        <label class="plan-campo">
          <span>Mod objetivo</span>
          <select data-plan="grupo"${puedeAnadir ? '' : ' disabled'}>
            ${optgroupsHtml || '<option value="" disabled selected>Sin mods disponibles</option>'}
          </select>
        </label>
        <label class="plan-campo">
          <span>Peor tier</span>
          <select data-plan="tier"${puedeAnadir ? '' : ' disabled'}>
            ${tiersHtml}
          </select>
        </label>
        <button type="button" class="btn-primary" data-plan="anadir"${puedeAnadir ? '' : ' disabled'}>Añadir</button>
      </div>

      <div class="plan-base-fila">
        <label class="plan-campo-base">
          <span>Precio de otra base (ex)</span>
          <input type="number" min="0" step="any" data-plan="base" value="${esc(String(precioBaseEx))}">
        </label>
      </div>

      ${listaObjetivosHtml}
      ${rutaHtml}
    </div>
  `;
}

function renderCompraHtml(d: DatosPlan, objetivos: ObjetivoPlan[]): string {
  const { compra } = d;
  const botonDesactivado = compra.estado === 'buscando' || objetivos.length === 0;
  let detalle = '';

  if (compra.estado === 'buscando') {
    detalle = '<div class="plan-compra-estado c-muted"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando…</span></div>';
  } else if (compra.estado === 'error') {
    detalle = `<div class="plan-estado plan-error" role="alert">${esc(compra.mensaje)}</div>`;
  } else if (compra.estado === 'lista') {
    let precioHtml: string;
    if (compra.precio !== undefined) {
      const ofertasTxt = `${compra.total} ${compra.total === 1 ? 'oferta' : 'ofertas'}`;
      let difHtml = '';
      const res = d.resultado;
      if (esResultadoOk(res)) {
        const craftMasBarato = res.costeMedio < compra.precio;
        const dif = Math.abs(compra.precio - res.costeMedio);
        const difTxt = craftMasBarato
          ? `Ahorro de ~${d.formatear(dif)}`
          : res.costeMedio === compra.precio
            ? 'Mismo coste estimado'
            : `Craftear cuesta ~${d.formatear(dif)} más`;
        difHtml = `
          <div class="cost-row plan-fila-sec">
            <span class="c-muted">Diferencia</span>
            <strong class="${craftMasBarato ? 'c-good' : 'c-bad'} num">${conIcono(difTxt, d.icono)}</strong>
          </div>
        `;
      }
      precioHtml = `
        <div class="cost-row">
          <span class="c-muted num">${esc(ofertasTxt)}</span>
          <span class="cost-big num">${conIcono(d.formatear(compra.precio), d.icono)}</span>
        </div>
        ${difHtml}
      `;
    } else {
      precioHtml = '<div class="cost-row plan-fila-sec"><span class="c-muted">Sin ofertas</span></div>';
    }

    const enlaceHtml = compra.enlace
      ? `<div class="plan-compra-enlace"><a href="#" class="ninja-link" data-plan="enlace" data-url="${esc(compra.enlace)}">abrir en el trade</a></div>`
      : '';

    const avisoSinRec =
      compra.sinReconocer > 0
        ? `<div class="plan-aviso c-warn">${compra.sinReconocer === 1 ? '1 línea no se ha podido usar en la búsqueda' : `${compra.sinReconocer} líneas no se han podido usar en la búsqueda`}</div>`
        : '';

    detalle = `${precioHtml}${enlaceHtml}${avisoSinRec}`;
  }

  return `
    <div class="cost-row plan-compra-cab">
      <span class="c-muted">Comprarlo hecho</span>
      <button type="button" data-plan="comprar"${botonDesactivado ? ' disabled' : ''}>Buscar en el trade</button>
    </div>
    ${detalle}
  `;
}

function renderPanelDerecho(d: DatosPlan, objetivos: ObjetivoPlan[]): string {
  let cuerpoCoste = '';
  const avisos: string[] = [];
  const res = d.resultado;

  if (res === 'calculando') {
    cuerpoCoste = '<div class="plan-estado plan-calculando"><span class="trade-spinner" aria-hidden="true"></span><span>Calculando…</span></div>';
  } else if (res === null) {
    cuerpoCoste = `<div class="c-muted plan-vacio-der">${objetivos.length === 0 ? 'Añade objetivos para estimar el coste medio de crafteo.' : 'Sin cálculo disponible todavía.'}</div>`;
  } else if ('error' in res) {
    cuerpoCoste = `<div class="plan-estado plan-error" role="alert">${esc(res.error)}</div>`;
  } else {
    const r = res;
    const rangoHtml =
      r.p25 !== undefined && r.p75 !== undefined
        ? `<span class="plan-valor num">${rango(d.formatear(r.p25), d.formatear(r.p75), d.icono)}</span>`
        : '<span class="c-muted">sin rango: demasiado improbable</span>';

    const probBaseHtml =
      r.probSinReiniciar !== undefined
        ? `
          <div class="cost-row plan-fila-sec">
            <span class="c-muted">Acabar con la primera base</span>
            <span class="num">${esc(formatearProbabilidad(r.probSinReiniciar))}</span>
          </div>
        `
        : '';

    const basesExtraHtml =
      r.basesMedias !== undefined
        ? `
          <div class="cost-row plan-fila-sec">
            <span class="c-muted">Bases extra de media</span>
            <span class="num">${esc(formatearUno(r.basesMedias))}</span>
          </div>
        `
        : '';

    const consumoHtml = r.consumo.length
      ? `
        <div class="plan-consumo">
          <div class="plan-subtitulo">Consumo de currency</div>
          <ul class="plan-consumo-lista">
            ${r.consumo
              .map(
                (c) => `
                  <li class="plan-consumo-fila">
                    <span class="plan-consumo-ico">${imagenesMonedas([c.moneda], d.icono)}</span>
                    <span class="plan-consumo-moneda">${esc(c.moneda)}<span class="plan-consumo-usos num">×${esc(formatearUno(c.usos))} usos</span></span>
                    <span class="plan-consumo-precio num">${conIcono(d.formatear(c.coste), d.icono)}</span>
                  </li>
                `,
              )
              .join('')}
          </ul>
        </div>
      `
      : '';

    cuerpoCoste = `
      <div class="cost-row plan-coste-medio">
        <span class="c-muted">Coste medio <span class="tag tag-est">estimado</span></span>
        <span class="cost-big c-rare plan-valor num">${conIcono(d.formatear(r.costeMedio), d.icono)}</span>
      </div>
      <div class="cost-row plan-fila-sec">
        <span class="c-muted">Rango típico <small>P25–P75</small></span>
        ${rangoHtml}
      </div>
      ${probBaseHtml}
      ${basesExtraHtml}
      ${consumoHtml}
    `;

    if (r.sinPrecio.length > 0) {
      const lista = r.sinPrecio.slice(0, 4).map(esc).join(', ');
      const sufijo = r.sinPrecio.length > 4 ? '…' : '';
      avisos.push(`<div class="plan-aviso c-warn">Sin precio en poe.ninja: ${lista}${sufijo}</div>`);
    }
    if (r.aproximado) {
      avisos.push('<div class="plan-aviso c-warn">Con 5 o 6 mods las cifras son algo optimistas</div>');
    }
  }

  return `
    <div class="panel plan-panel-der">
      <div class="plan-der-arriba">
        <div class="panel-title plan-titulo"><span>¿Merece la pena?</span>${selectorUnidad(d.unidad)}</div>
        <div class="cost-compare-box">
          ${cuerpoCoste}
          <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
          ${renderCompraHtml(d, objetivos)}
        </div>
        ${avisos.join('')}
      </div>
      <div class="plan-pie c-muted">
        <div>${esc(NOTA_PLAN)}</div>
        <div>No se modela Omen of Whittling ni Omen of Light.</div>
      </div>
    </div>
  `;
}

/** Devuelve el HTML interior de #craft-planner-grid (los dos paneles del planificador). */
export function planHtml(d: DatosPlan): string {
  const planActivo = coincidePlan(d.plan, d.crafteo) ? d.plan : null;
  const planDeOtraBase = !planActivo && !!d.plan && d.plan.objetivos.length > 0;
  const objetivos = planActivo ? planActivo.objetivos : [];
  const precioBaseEx = planActivo ? planActivo.precioBaseEx : 1;

  return `${renderPanelIzquierdo(d, objetivos, planDeOtraBase, precioBaseEx)}${renderPanelDerecho(d, objetivos)}`;
}

// Registro único de escuchas por contenedor; si se vuelve a llamar, actualiza solo las acciones.
const conectados = new WeakMap<HTMLElement, AccionesPlan>();

function leerPrecioBase(input: HTMLInputElement | null, respaldo: number): number {
  if (!input) return respaldo;
  const texto = input.value.trim().replace(',', '.');
  if (!texto) return respaldo;
  const num = Number(texto);
  return Number.isFinite(num) && num >= 0 ? num : respaldo;
}

/** Conecta eventos delegados de clic y cambio una sola vez sobre el contenedor del planificador. */
export function conectarPlan(contenedor: HTMLElement, acciones: AccionesPlan): void {
  const yaConectado = conectados.has(contenedor);
  conectados.set(contenedor, acciones);
  if (yaConectado) return;

  contenedor.addEventListener('click', (e) => {
    const act = conectados.get(contenedor);
    if (!act) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-plan]');
    if (!target || !contenedor.contains(target)) return;

    const accion = target.dataset.plan;
    if (accion === 'enlace') {
      e.preventDefault();
      const url = target.dataset.url;
      if (url) act.abrirEnlace(url);
      return;
    }

    if (accion === 'borrar') {
      if ((target as HTMLButtonElement).disabled) return;
      act.cambiarPlan(null);
      return;
    }

    const d = act.datos();
    if (!d) return;

    if (accion === 'comprar') {
      if ((target as HTMLButtonElement).disabled) return;
      if (!coincidePlan(d.plan, d.crafteo) || d.compra.estado === 'buscando') return;
      act.comprarHecho();
      return;
    }

    if (accion === 'quitar') {
      const planActivo = coincidePlan(d.plan, d.crafteo) ? d.plan : null;
      if (!planActivo) return;
      const rawI = target.dataset.i;
      if (rawI === undefined || rawI === '') return;
      const idx = Number(rawI);
      if (!Number.isInteger(idx) || idx < 0 || idx >= planActivo.objetivos.length) return;
      const restantes = planActivo.objetivos.filter((_, i) => i !== idx);
      act.cambiarPlan(restantes.length ? { ...planActivo, objetivos: restantes } : null);
      return;
    }

    if (accion === 'anadir') {
      const selGrupo = contenedor.querySelector<HTMLSelectElement>('select[data-plan="grupo"]');
      const selTier = contenedor.querySelector<HTMLSelectElement>('select[data-plan="tier"]');
      const inputBase = contenedor.querySelector<HTMLInputElement>('input[data-plan="base"]');
      if (!selGrupo) return;
      const elegido = parsearClaveGrupo(selGrupo.value);
      if (!elegido) return;

      const planActivo = coincidePlan(d.plan, d.crafteo) ? d.plan : null;
      const actuales = planActivo ? planActivo.objetivos : [];
      if (actuales.length >= MAX_OBJETIVOS) return;
      if (actuales.some((o) => o.tipo === elegido.tipo && o.grupo === elegido.grupo)) return;
      if (actuales.filter((o) => o.tipo === elegido.tipo).length >= MAX_POR_LADO) return;

      const tierMin = Math.max(1, parseInt(selTier?.value ?? '1', 10) || 1);
      const precioBaseEx = leerPrecioBase(inputBase, planActivo ? planActivo.precioBaseEx : 1);

      act.cambiarPlan({
        base: d.crafteo.modsPob.base,
        clase: d.crafteo.item.clase,
        objetivos: [...actuales, { grupo: elegido.grupo, tipo: elegido.tipo, tierMin }],
        precioBaseEx,
      });
    }
  });

  contenedor.addEventListener('change', (e) => {
    const act = conectados.get(contenedor);
    if (!act) return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-plan]');
    if (!target || !contenedor.contains(target)) return;

    const d = act.datos();
    if (!d) return;

    const accion = target.dataset.plan;
    if (accion === 'unidad') {
      act.cambiarUnidad((target as HTMLSelectElement).value);
      return;
    }
    if (accion === 'grupo') {
      const selGrupo = target as HTMLSelectElement;
      const selTier = contenedor.querySelector<HTMLSelectElement>('select[data-plan="tier"]');
      if (selTier) {
        const html = opcionesTierHtml(d.crafteo, selGrupo.value);
        selTier.innerHTML = html;
        selTier.disabled = html.length === 0;
      }
      return;
    }

    if (accion === 'base') {
      const input = target as HTMLInputElement;
      const planActivo = coincidePlan(d.plan, d.crafteo) ? d.plan : null;
      const respaldo = planActivo ? planActivo.precioBaseEx : 1;
      const texto = input.value.trim().replace(',', '.');
      const num = texto ? Number(texto) : NaN;
      if (!Number.isFinite(num) || num < 0) {
        input.value = String(respaldo);
        return;
      }
      if (planActivo && num !== planActivo.precioBaseEx) {
        act.cambiarPlan({ ...planActivo, precioBaseEx: num });
      }
    }
  });
}
