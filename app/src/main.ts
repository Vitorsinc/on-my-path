// Interfaz del overlay. Recibe el texto del item desde el núcleo (evento "item-copiado"),
// lo analiza, busca el precio y lo pinta con el estilo de los tooltips de PoE2.
import './estilo.css';
import './derivados.css';
import './propiedades.css';
import './mejora.css';
import { alCambiarEquipado, botonesEquipar, guardarSiPuesta, compararBasica, etiquetaBasica, guardarPieza, huecosPosibles, leerEquipado, modsComparadosHtml } from './equipado';
import './crafteo.css';
import './mapas.css';
import { FUENTES, guardarFuente, iniciarFuente, leerFuente, esFuente } from './fuentes';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ACCIONES_ATAJO, enviarAtajos, formatearAtajo, leerAtajos, teclaAnalizar } from './atajos';
import { aplicarModo, minimoSegunModo, type ModoPrecio } from './amplio';
import { type Item, parsearItem, valorMod } from './item';
import { aplicarArteRarezas, rarezaDeArte } from './arte';
import { formatearCambio, preciosDeSerie, svgSparkline, tendencia } from './grafico';
import { modsCoincidentes } from './comparar';
import {
  analizarCrafteo,
  esCrafteable,
  gruposDisponibles,
  resumenHuecosTexto,
  tituloTierEstimado,
  type EstadoCrafteo,
  type RespuestaModsPob,
} from './crafteo';
import { cargarIconos, iconosCargados, urlIconoSegura } from './iconos';
import { crearPlanOverlay } from './plan-overlay';
import { CLAVE_PLAN } from './planificador';
import {
  esMapa,
  etiquetaVeredictoMapa,
  evaluarMapa,
  formatearPropiedadesMapa,
  idsPeligroPorDefecto,
  leerMapa,
  normalizarMapasPeligro,
  PATRONES_MAPA_DEFECTO,
  patronesEvitables,
} from './mapas';
import {
  esEquipableParaPob,
  etiquetaVeredicto,
  mejorHueco,
  marcasEquipado,
  perdidosHtml,
  referenciaEquipado,
  formatearValorLinea,
  resumirMejora,
  type EstadoPob,
  type RespuestaDeltaPob,
  type ResumenHuecoMejora,
  faltanEnOfertaHtml,
  marcasContraItem,
} from './mejora';
import { abreviar, type Liga, Ninja, type PrecioNinja, redondear } from './ninja';
import { resumirOfertas, type Valoracion, valorar } from './precio';
import { formatearPropiedades, leerPropiedades } from './propiedades';
import { filtrosDerivados } from './pseudo';
import { filtrosPropiedades } from './filtros-propiedades';
import { peticion, type Peticion } from './red';
import { resumirSeleccion, textoSeleccion } from './seleccion';
import { type Filtro, haceCuanto, type LigaTrade, type Oferta, parsearLimite, rangoInvalido, type ResultadoTrade, Trade } from './trade';

interface Ajustes {
  ligaNinja: string;
  ligaTrade: string;
  opacidad: number;
  soloJuego: boolean;
  tomarFoco: boolean;
  fijado: boolean;
  fijadoMigrado?: boolean;
  /** No abrir el panel con copias de otras herramientas (p. ej. PoE Overlay II con Alt+E). */
  tolerancia: number;
  /** Opción `status` del trade2: ids verificados contra la API (un id desconocido da "Unknown status type"). */
  estado: EstadoTrade;
  mismaBase: boolean;
  /** Mínimos de los filtros: 'rapido' = sugeridos; 'amplio' = un 10 % más bajos (más ofertas). */
  modoPrecio: ModoPrecio;
  /** Divisa del precio en el trade ('' = Exalted Orb Equivalent) y antigüedad del anuncio ('' = cualquiera). */
  divisa: string;
  tiempo: string;
  /** Ruta de la build de Path of Building PoE2 usada en «¿Me mejora?» ('' = ninguna). */
  buildPob: string;
  /** Ids de mods de mapa marcados para evitar en Waystones y Tablets. */
  mapasPeligro: string[];
}

const POR_DEFECTO: Ajustes = {
  ligaNinja: '', ligaTrade: '', opacidad: 0.94, soloJuego: true, tomarFoco: false, fijado: true,
  tolerancia: 0.1, estado: 'online', mismaBase: false, modoPrecio: 'rapido', divisa: '', tiempo: '', buildPob: '',
  mapasPeligro: idsPeligroPorDefecto(),
};

type EstadoTrade = 'available' | 'securable' | 'onlineleague' | 'online' | 'any';
const ESTADOS_TRADE: Array<[EstadoTrade, string]> = [
  ['available', 'Compra inmediata y en persona'],
  ['securable', 'Compra inmediata'],
  ['onlineleague', 'En persona (conectado en la liga)'],
  ['online', 'En persona (conectado)'],
  ['any', 'Cualquiera'],
];
const ESTADOS_CORTOS: Record<EstadoTrade, string> = {
  available: 'Inmediata y en persona',
  securable: 'Compra inmediata',
  onlineleague: 'En persona (liga)',
  online: 'En persona',
  any: 'Cualquiera',
};
// Ids de /api/trade2/data/filters (trade_filters.price e indexed), comprobados 2026-12-19. [valor, corto, largo]
const DIVISAS_TRADE: Array<[string, string, string]> = [
  ['', 'Exalted equiv.', 'Exalted Orb Equivalent'],
  ['exalted_divine', 'Exalted o Divine', 'Exalted or Divine Orbs'],
  ['exalted', 'Exalted Orb', 'Exalted Orb'],
  ['chaos', 'Chaos Orb', 'Chaos Orb'],
  ['divine', 'Divine Orb', 'Divine Orb'],
  ['annul', 'Annulment', 'Orb of Annulment'],
  ['regal', 'Regal Orb', 'Regal Orb'],
  ['vaal', 'Vaal Orb', 'Vaal Orb'],
  ['alch', 'Alchemy', 'Orb of Alchemy'],
  ['aug', 'Augmentation', 'Orb of Augmentation'],
  ['transmute', 'Transmutation', 'Orb of Transmutation'],
  ['mirror', 'Mirror', 'Mirror of Kalandra'],
];
const TIEMPOS_TRADE: Array<[string, string, string]> = [
  ['', 'Cualquiera', 'Cualquiera'],
  ['1hour', '1 hora', '1 hora'],
  ['3hours', '3 horas', '3 horas'],
  ['12hours', '12 horas', '12 horas'],
  ['1day', '1 día', '1 día'],
  ['3days', '3 días', '3 días'],
  ['1week', '1 semana', '1 semana'],
  ['2weeks', '2 semanas', '2 semanas'],
  ['1month', '1 mes', '1 mes'],
  ['2months', '2 meses', '2 meses'],
];
const MODOS_PRECIO: Array<[ModoPrecio, string, string]> = [
  ['rapido', 'Rápido', 'Mínimos sugeridos: ofertas más parecidas a tu item'],
  ['amplio', 'Amplio (−10 %)', 'Baja un 10 % cada mínimo sugerido: más ofertas. No cambia los que escribiste a mano'],
];

const esTauri = '__TAURI_INTERNALS__' in window;
let http: Peticion = peticion;
const guardados = JSON.parse(localStorage.getItem('ajustes') ?? '{}') as Partial<Ajustes>;
// Desde la 0.2.2 el panel sale fijado por defecto. Quien venía de antes tiene guardado el «false» de entonces: se
// activa una vez y, a partir de ahí, se respeta lo que elija.
if (!guardados.fijadoMigrado) guardados.fijado = true;
let ajustes: Ajustes = { ...POR_DEFECTO, ...guardados, fijadoMigrado: true };
ajustes.mapasPeligro = normalizarMapasPeligro(ajustes.mapasPeligro);
let ninja: Ninja | undefined;
let trade: Trade | undefined;
let ligasNinja: Liga[] = [];
let ligasTrade: LigaTrade[] = [];

// Estado de lo que se está mostrando.
let item: Item | null = null;
let textoCrudo = '';
let valoracion: Valoracion | 'cargando' | { error: string } = 'cargando';
let filtros: Filtro[] = [];
let busqueda: ResultadoTrade | 'buscando' | { error: string } | null = null;
let seleccion = new Set<number>(); // filas marcadas de la lista de ofertas
let seleccionCopiada = false;
let whisperCopiado: number | null = null;
let vista: 'item' | 'ajustes' = 'item';
// Actualización: versión nueva disponible, progreso de la descarga o mensaje del último intento.
let actualizacion: { version?: string; progreso?: number; mensaje?: string } = {};
let verTexto = false;
let verAjustesMapa = false; // sección plegable «Mods de mapa a evitar» en Ajustes
let verDerivados = false; // sección plegable de mods derivados (pseudo)
let verPropiedades = false; // sección plegable de filtros de propiedades (DPS, defensas...)
type MenuTrade = 'divisa' | 'estado' | 'tiempo';
let menuAbierto: MenuTrade | null = null; // desplegable abierto en la barra del trade
let estadoPob: EstadoPob | null = null;
let mejora: ResumenHuecoMejora[] | 'cargando' | { error: string } | null = null;
let seqMejora = 0; // descarta respuestas de pob_delta de items anteriores
let huecosExpandidos = new Set<number>(); // columnas de «¿Me mejora?» con "ver N más" desplegado
let crafteo: EstadoCrafteo | 'cargando' | { error: string } | null = null;
let seqCrafteo = 0; // descarta respuestas de pob_mods de items anteriores
let verCrafteo = false; // sección plegable «▸ Crafteo» (cerrada por defecto)
let craftGrupo = '';
let craftTierMin = 1;

const app = document.getElementById('app')!;
aplicarArteRarezas();
// Fuente elegida en Ajustes (compartida con la ventana principal); si se cambia allí, se repinta aquí.
iniciarFuente(() => pintar());
let version = '0.2.0';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function guardar() {
  localStorage.setItem('ajustes', JSON.stringify(ajustes));
  document.documentElement.style.setProperty('--opacidad', String(ajustes.opacidad));
  // El panel nunca más alto que la pantalla (o 900 px): lo que sobre se desplaza dentro.
  document.documentElement.style.setProperty('--alto-max', `${Math.min(900, screen.availHeight - 24)}px`);
  if (esTauri) {
    void invoke('configurar', { soloJuego: ajustes.soloJuego, tomarFoco: ajustes.tomarFoco, fijado: ajustes.fijado });
  }
}

async function prepararLigas() {
  if (!ligasNinja.length) {
    try { ligasNinja = await Ninja.ligas(http); } catch (e) { console.warn(e); }
  }
  if (!ligasTrade.length) {
    try { ligasTrade = await Trade.ligas(http); } catch (e) { console.warn(e); }
  }
  if (!ajustes.ligaNinja && ligasNinja[0]) ajustes.ligaNinja = ligasNinja[0].name;
  if (!ajustes.ligaTrade) {
    const mismo = ligasTrade.find((l) => l.id === ajustes.ligaNinja || l.text === ajustes.ligaNinja);
    const normal = ligasTrade.find((l) => !/Hardcore|HC|SSF|Standard/i.test(l.id));
    ajustes.ligaTrade = (mismo ?? normal ?? ligasTrade[0])?.id ?? ajustes.ligaNinja;
  }
  guardar();
  if (!ninja || ninja.liga !== ajustes.ligaNinja) ninja = new Ninja(http, ajustes.ligaNinja);
  if (!trade || trade.liga !== ajustes.ligaTrade) trade = new Trade(http, ajustes.ligaTrade);
}

async function cargarEstadoPob() {
  if (!esTauri) return;
  try {
    estadoPob = await invoke<EstadoPob>('pob_estado');
  } catch {
    estadoPob = { instalado: false, builds: [] };
  }
}

/** Hay build de PoB2 elegida y PoB2 está instalado. Si no, se usa la comparación básica con el equipo guardado. */
function usaPob(): boolean {
  return esTauri && Boolean(ajustes.buildPob) && estadoPob?.instalado !== false;
}

/** Comparación básica (sin PoB2) con las piezas guardadas con «Lo llevo puesto». */
function mejoraBasica(actual: Item | null): ResumenHuecoMejora[] | null {
  return actual && huecosPosibles(actual).length ? compararBasica(actual, leerEquipado()) : null;
}

async function calcularMejora(actual: Item | null) {
  const mio = ++seqMejora;
  huecosExpandidos = new Set();
  if (!usaPob() || !esEquipableParaPob(actual)) {
    mejora = usaPob() ? null : mejoraBasica(actual);
    pintar();
    return;
  }
  mejora = 'cargando';
  try {
    const resp = await invoke<RespuestaDeltaPob>('pob_delta', { build: ajustes.buildPob, texto: actual!.texto });
    if (mio !== seqMejora || item !== actual) return;
    mejora = resumirMejora(resp);
  } catch (e) {
    if (mio !== seqMejora || item !== actual) return;
    mejora = { error: String(e) };
  }
  pintar();
}

const planOverlay = crearPlanOverlay(() => pintar(), async () => {
  await prepararLigas();
  await ninja!.cargarExchange();
  return ninja!;
});

async function cargarCrafteo(actual: Item | null) {
  const mio = ++seqCrafteo;
  if (!esTauri || !esCrafteable(actual)) {
    crafteo = null;
    return;
  }
  crafteo = 'cargando';
  try {
    const resp = await invoke<RespuestaModsPob>('pob_mods', { texto: actual!.texto });
    if (mio !== seqCrafteo || item !== actual) return;
    const estado = analizarCrafteo(actual!, resp);
    crafteo = estado;
    void planOverlay.actualizar(estado);
    const grupos = gruposDisponibles(estado);
    const primero = grupos[0];
    craftGrupo = primero?.grupo ?? '';
    craftTierMin = primero ? Math.min(2, primero.totalTiers) : 1;
    if (verCrafteo) void prepararLigas().then(() => ninja?.cargarExchange()).then(pintar);
  } catch (e) {
    if (mio !== seqCrafteo || item !== actual) return;
    crafteo = { error: String(e) };
  }
  pintar();
}

async function procesar(texto: string) {
  textoCrudo = texto;
  item = parsearItem(texto);
  vista = 'item';
  busqueda = null;
  seleccion = new Set();
  whisperCopiado = null;
  menuAbierto = null;
  filtros = [];
  valoracion = 'cargando';
  seqMejora++;
  huecosExpandidos = new Set();
  const debeMejora = usaPob() && esEquipableParaPob(item);
  mejora = debeMejora ? 'cargando' : usaPob() ? null : mejoraBasica(item);
  seqCrafteo++;
  verCrafteo = false;
  craftGrupo = '';
  craftTierMin = 1;
  const debeCrafteo = esTauri && esCrafteable(item);
  crafteo = debeCrafteo ? 'cargando' : null;
  void planOverlay.actualizar(null);
  pintar();
  if (!item) return;
  if (debeMejora) void calcularMejora(item);
  if (debeCrafteo) void cargarCrafteo(item);
  try {
    await prepararLigas();
    const actual = item;
    const v = await valorar(actual, ninja!);
    if (item !== actual) return; // llegó otro item mientras tanto
    valoracion = v;
    if (v.tipo === 'trade') {
      try {
        await trade!.cargarStats();
        filtros = crearFiltros(actual);
      } catch (e) {
        filtros = [];
        busqueda = { error: String(e) };
      }
    }
  } catch (e) {
    valoracion = { error: String(e) };
  }
  pintar();
}

async function buscarEnTrade() {
  if (!item || !trade || !ninja) return;
  busqueda = 'buscando';
  seleccion = new Set();
  whisperCopiado = null;
  menuAbierto = null;
  pintar();
  try {
    await Promise.all([ninja.cargarDivisas(), cargarIconos(http)]);
    busqueda = await trade.buscar(trade.consulta(item, filtros, ajustes));
  } catch (e) {
    busqueda = { error: String(e) };
  }
  pintar();
}

function abrir(url: string) {
  if (esTauri) void invoke('abrir_url', { url });
  else window.open(url, '_blank');
}

/** Filtros del item: mods emparejados + derivados y propiedades (desmarcados), con los mínimos del modo elegido. */
function crearFiltros(it: Item): Filtro[] {
  const lista = [
    ...trade!.filtros(it, ajustes.tolerancia),
    ...filtrosDerivados(it, ajustes.tolerancia),
    ...filtrosPropiedades(leerPropiedades(it.texto)),
  ];
  return aplicarModo(lista, ajustes.modoPrecio);
}

// ---------- Pintado ----------

function cabecera(): string {
  if (!item) {
    return `<div class="top" data-tauri-drag-region><h1>On my Path</h1><div class="sub">${
      textoCrudo ? 'El portapapeles no contiene un item de PoE2' : `Pasa el ratón por un item y pulsa ${esc(teclaAnalizar())}`
    }</div></div>`;
  }
  const clase = { Normal: 'normal', Magic: 'magic', Rare: 'rare', Unique: 'unique', Currency: 'currency', Gem: 'gem' }[item.rareza as string] ?? '';
  const rarezas: Record<string, string> = { Normal: 'Normal', Magic: 'Mágico', Rare: 'Raro', Unique: 'Único', Currency: 'Divisa', Gem: 'Gema' };
  const requerido = leerPropiedades(textoCrudo).nivelRequerido;
  const sub = [rarezas[item.rareza] ?? '', item.clase, item.nivelItem ? `iLvl ${item.nivelItem}` : '',
    requerido ? `Requiere nivel ${requerido}` : '', item.corrupto ? 'corrupto' : '']
    .filter(Boolean).join(' · ');
  const base = item.base && item.base !== item.nombre ? `<div class="base">${esc(item.base)}</div>` : '';
  const arte = rarezaDeArte(item.rareza);
  return `<div class="top ${clase} arte-${arte}" data-tauri-drag-region><div class="cab-banda"><h1>${esc(item.nombre || 'Item')}</h1>${base}</div><div class="sub-fila"><div class="fila-izq">${seccionCrafteo()}</div><div class="sub">${esc(sub)}</div><div class="fila-der">${etiquetaMejora()}</div></div></div>`;
}

/** Sección «Mapa» para Waystones y Precursor Tablets: veredicto, cifras y mods coloreados. */
function seccionMapa(): string {
  if (!item || !esMapa(item)) return '';
  const mapa = leerMapa(item);
  const ev = evaluarMapa(mapa, PATRONES_MAPA_DEFECTO, ajustes.mapasPeligro);
  const cifras = formatearPropiedadesMapa(mapa);
  const resumenPartes = [
    ev.peligros ? `${ev.peligros} ${ev.peligros === 1 ? 'peligro' : 'peligros'}` : '',
    ev.avisos ? `${ev.avisos} ${ev.avisos === 1 ? 'aviso' : 'avisos'}` : '',
    ev.buenos ? `${ev.buenos} ${ev.buenos === 1 ? 'bueno' : 'buenos'}` : '',
  ].filter(Boolean).join(' · ');
  const cifrasHtml = cifras.length
    ? `<div class="mapa-cifras">${cifras.map((c) => `<span class="mapa-cifra"><span class="mapa-cifra-etq">${esc(c.etiqueta)}</span><span class="mapa-cifra-val">${esc(c.valor)}</span></span>`).join('')}</div>`
    : '';
  const modsHtml = ev.mods.length
    ? `<div class="mapa-mods">${ev.mods.map((m) => {
      const tag = m.patrones[0] ? `<span class="mapa-tag">${esc(m.patrones[0].etiqueta)}</span>` : '';
      return `<div class="mapa-mod n-${m.nivel}"><span class="mapa-mod-txt">${esc(m.texto)}</span>${tag}</div>`;
    }).join('')}</div>`
    : `<div class="mapa-vacio">${item.sinIdentificar ? 'Sin identificar: identifica el mapa para ver sus mods.' : 'Sin mods de mapa.'}</div>`;
  return `<div class="sec mapa">
    <div class="mapa-cab">
      <div class="mapa-titulo">
        <h2>${mapa.tipo === 'tablet' ? 'Tablet' : 'Mapa'}</h2>
        ${resumenPartes ? `<span class="mapa-conteos">${esc(resumenPartes)}</span>` : ''}
      </div>
      <span class="mapa-veredicto v-${ev.veredicto}">${esc(etiquetaVeredictoMapa(ev.veredicto))}</span>
    </div>
    ${cifrasHtml}
    ${modsHtml}
  </div><div class="sep" aria-hidden="true"></div>`;
}

/** Bloque de propiedades y DPS del item copiado (sin rareza, ya visible en la cabecera). */
function propiedadesHtml(): string {
  if (!item) return '';
  const lineas = formatearPropiedades(leerPropiedades(textoCrudo), textoCrudo, { incluirRareza: false, incluirNiveles: false });
  if (!lineas.length) return '';
  const contenido = lineas
    .map((l, i) => {
      // «Rune Sockets» va pegado a las demás propiedades, sin separador propio (ocupaba demasiado alto).
      if (l.tipo === 'separador') return lineas[i - 1]?.etiqueta === 'Rune Sockets' ? '' : '<div class="sep" aria-hidden="true"></div>';
      if (l.tipo === 'secundario') {
        return `<div class="prop-linea secundario"><span class="prop-etq">${esc(l.etiqueta)}: </span><span class="prop-val">${esc(l.valor)}</span></div>`;
      }
      const valCls = l.tipo === 'mod' ? 'prop-val prop-mod' : 'prop-val';
      const extra = l.extra ? ` <span class="prop-extra">(${esc(l.extra)})</span>` : '';
      return `<div class="prop-linea"><span class="prop-etq">${esc(l.etiqueta)}: </span><span class="${valCls}">${esc(l.valor)}</span>${extra}</div>`;
    })
    .join('');
  return `<div class="props">${contenido}</div><div class="sep" aria-hidden="true"></div>`;
}

/** Sección «¿Me mejora?» (PoB2) entre las propiedades y el precio; solo si hay build elegida y el item es equipable. */
/**
 * «¿Me mejora?» como etiqueta en la esquina derecha de la cabecera (bajo el nombre). Al pasar el ratón se
 * despliega el detalle con un cuadro por hueco, uno encima de otro.
 */
function etiquetaMejora(): string {
  if (!usaPob()) return etiquetaMejoraBasica();
  if (!item || !ajustes.buildPob || !esEquipableParaPob(item) || mejora === null) return '';
  if (mejora === 'cargando') return `<div class="mejora-tag cargando" title="Calculando con PoB2…">PoB2…</div>`;
  if ('error' in mejora) return `<div class="mejora-tag v-error" title="${esc(mejora.error)}">PoB2 ✕</div>`;
  if (mejora.length === 0) return `<div class="mejora-tag v-igual" title="No encaja en ningún hueco de la build">—</div>`;
  const mejor = mejorHueco(mejora)!;
  const varios = mejora.length > 1 ? ` · ${mejora.length}` : '';
  return `<div class="mejora-tag v-${mejor.veredicto}" tabindex="0">${esc(etiquetaVeredicto(mejor.veredicto))}${varios}
    <div class="mejora-pop" role="tooltip">${detalleMejora()}</div></div>`;
}

/** Sin PoB2 y sin pieza guardada para ese hueco: se dice a la vista qué falta para poder comparar. */
function avisoSinEquipado(): string {
  if (usaPob() || !item || !Array.isArray(mejora) || mejora.length || !huecosPosibles(item).length) return '';
  return `<div class="sin-equipado"><div>Para comparar, analiza con <b>${esc(teclaAnalizar())}</b> la pieza que llevas puesta. Si esta es la que llevas:</div>
    ${botonesEquipar(item, leerEquipado())}</div>`;
}

/** Sin PoB2: cuántos mods suben y bajan frente a lo guardado, y los botones «Lo llevo puesto» al pasar el ratón. */
function etiquetaMejoraBasica(): string {
  if (!item || !Array.isArray(mejora)) return '';
  const actual = item;
  const mejor = mejorHueco(mejora);
  const cols = mejora.map((h) => `<div class="mejora-col">
      <div class="mejora-col-cab">
        <span class="mejora-hueco">${esc(h.hueco)}</span>
        <span class="mejora-badge v-${h.veredicto}">${esc(etiquetaBasica(h))}</span>
      </div>
      <div class="mejora-actual" title="${esc(h.actual)}">${esc(h.actual)}</div>
      ${h.basico?.mismo ? '' : `<div class="mejora-lineas">${h.lineas.map((l) =>
        `<div class="mejora-linea ${l.sentido}"><span class="mejora-etq">${esc(l.etiqueta)}</span><span class="mejora-val">${esc(formatearValorLinea(l))}</span></div>`).join('')}</div>
      ${modsComparadosHtml(actual, h.modsActual ?? [])}`}
    </div>`).join('');
  const texto = !mejor ? 'Comparar' : mejor.basico?.mismo ? 'Equipado' : mejor.basico && (mejor.basico.suben || mejor.basico.bajan)
    ? `${mejor.basico.suben ? `<span class="cmp-delta sube">+${mejor.basico.suben}</span>` : ''} ${mejor.basico.bajan ? `<span class="cmp-delta baja">−${mejor.basico.bajan}</span>` : ''}`
    : 'Mismos mods';
  const ayuda = mejor ? '' : '<div class="mejora-vacio">Copia lo que llevas puesto y guárdalo aquí: los demás items se compararán con ello.</div>';
  return `<div class="mejora-tag basica ${mejor ? `v-${mejor.veredicto}` : ''}" tabindex="0">${texto}
    <div class="mejora-pop"><div class="mejora-pop-tit">Comparado con tu equipo</div>${ayuda}
      ${cols ? `<div class="mejora-cols">${cols}</div>` : ''}${botonesEquipar(actual, leerEquipado())}
      <div class="mejora-vacio">Para ver el cambio en tu DPS y defensas, elige tu build de PoB2 en Ajustes.</div></div></div>`;
}

function detalleMejora(): string {
  if (!mejora || mejora === 'cargando' || 'error' in mejora) return '';
  const cols = mejora.map((h, idx) => {
    const expandido = huecosExpandidos.has(idx);
    const visibles = expandido ? h.lineas : h.lineas.slice(0, 6);
    const sobran = h.lineas.length - 6;
    const filas = visibles.length
      ? visibles.map((l) => `<div class="mejora-linea ${l.sentido}"><span class="mejora-etq">${esc(l.etiqueta)}</span><span class="mejora-val">${esc(formatearValorLinea(l))}</span></div>`).join('')
      : `<div class="mejora-vacio">Sin cambios apreciables</div>`;
    const botonMas = sobran > 0
      ? `<button type="button" class="mejora-mas" data-mejora-mas="${idx}">${expandido ? '▾ ver menos' : `▸ ver ${sobran} más`}</button>`
      : '';
    const actualHtml = h.actual ? `<div class="mejora-actual" title="${esc(h.actual)}">${esc(h.actual)}</div>` : '';
    return `<div class="mejora-col">
      <div class="mejora-col-cab">
        <span class="mejora-hueco">${esc(h.hueco)}</span>
        <span class="mejora-badge v-${h.veredicto}">${esc(etiquetaVeredicto(h.veredicto))}</span>
      </div>
      ${actualHtml}
      <div class="mejora-lineas">${filas}</div>
      ${botonMas}
    </div>`;
  }).join('');
  return `<div class="mejora-pop-tit">¿Me mejora? · PoB2</div><div class="mejora-cols">${cols}</div>`;
}

/** Sección plegable «▸ Crafteo» (cerrada por defecto) debajo de «¿Me mejora?». */
/** Crafteo: en el overlay solo un resumen y un botón que abre la ventana principal en la vista Crafteo. */
function seccionCrafteo(): string {
  if (!item || !esCrafteable(item) || crafteo === null) return '';
  const resumen = crafteo === 'cargando' ? 'Cargando…' : 'error' in crafteo ? 'No disponible' : resumenHuecosTexto(crafteo.huecos);
  // Etiqueta en la esquina izquierda de la cabecera, con el mismo estilo que la de «¿Me mejora?».
  return `<button type="button" class="crafteo-tag" data-accion="crafteo" title="Abrir el laboratorio de crafteo con este item · ${esc(resumen)}">Crafteo ›</button>`;
}

/** Gráfico de 7 días con el cambio coloreado y mín/máx en el tooltip. Vacío si poe.ninja no trae serie. */
function tendenciaHtml(p: PrecioNinja): string {
  const s = p.serie;
  if (!s) return '';
  const fmt = (v: number) => ninja!.divisas.formatear(v);
  const precios = preciosDeSerie(s, p.valor);
  const rango = precios.length ? ` · mín ${fmt(Math.min(...precios))} · máx ${fmt(Math.max(...precios))}` : '';
  const etiqueta = `Últimos 7 días: ${formatearCambio(s.cambio)}${rango}`;
  const flecha = ({ sube: '▲', baja: '▼', igual: '■' })[tendencia(s.cambio)];
  return `<div class="tendencia ${tendencia(s.cambio)}" title="${esc(etiqueta)}">${svgSparkline(s, etiqueta)}
    <span class="cambio">${flecha} ${formatearCambio(s.cambio)}</span><span class="ventana">7 días</span></div>`;
}

function seccionPrecio(): string {
  if (!item) return '';
  const fmt = (v: number) => ninja!.divisas.formatear(v);
  if (valoracion === 'cargando') return `<div class="sec"><div class="cargando">Buscando precio…</div></div>`;
  if ('error' in valoracion) return `<div class="sec"><div class="error">${esc(valoracion.error)}</div></div>`;
  const v = valoracion;
  switch (v.tipo) {
    case 'sin-precio':
      return `<div class="sec"><h2>Precio</h2><div class="nota">${esc(v.motivo)}</div></div>`;
    case 'exchange':
      return `<div class="sec"><h2>Precio · poe.ninja</h2>
        <div class="precio"><b>${fmt(v.precio.valor)}</b><span class="rango">cada uno</span></div>
        ${tendenciaHtml(v.precio)}
        ${v.total ? `<div class="nota">Pila de ${item.cantidad?.toLocaleString('es-ES')}: <i>${fmt(v.total)}</i></div>` : ''}
        <div class="nota">${esc(v.precio.tipo)} · <a data-url="${esc(v.precio.enlace)}">ver en poe.ninja</a></div>
        <div class="acciones"><button data-accion="a-trade">Ver ofertas en el trade</button></div></div>`;
    case 'unico': {
      const [p, ...otras] = v.variantes;
      const filas = otras.slice(0, 4).map((o) => `<tr><td class="dim">${esc(o.variante ?? o.base ?? 'otra variante')}</td><td class="r">${fmt(o.valor)}</td></tr>`).join('');
      return `<div class="sec"><h2>Precio · poe.ninja</h2>
        <div class="precio"><b>${fmt(p.valor)}</b></div>
        ${tendenciaHtml(p)}
        <div class="nota">${esc(p.variante ?? 'variante más habitual')} · ${p.ofertas ?? '?'} ofertas · <a data-url="${esc(p.enlace)}">ver en poe.ninja</a></div>
        ${filas ? `<table style="margin-top:6px">${filas}</table>` : ''}
        <div class="acciones"><button data-accion="a-trade">Comparar en el trade</button></div></div>`;
    }
    case 'trade':
      return seccionTrade();
  }
}

/** Campos mínimo y máximo de un filtro; vacío = sin límite. */
function limitesHtml(f: Filtro, i: number): string {
  const mal = rangoInvalido(f) ? ' invalido' : '';
  const aviso = mal ? ' title="El mínimo supera al máximo: se intercambian al buscar"' : '';
  const editado = f.editado ? ' editado' : '';
  const tEditado = f.editado ? ' title="Editado a mano: el modo Rápido/Amplio no lo cambia"' : '';
  return `<span class="limites"${aviso}><input class="min${mal}${editado}"${tEditado} data-min="${i}" placeholder="mín" inputmode="decimal" value="${f.min ?? ''}"><span class="sep">–</span><input class="min max${mal}" data-max="${i}" placeholder="máx" inputmode="decimal" value="${f.max ?? ''}"></span>`;
}

/** Fila de un filtro (mod del item o derivado) con su casilla y sus límites. */
function filaFiltro(f: Filtro, i: number): string {
  const emp = !f.derivado && !f.propiedad && crafteo && typeof crafteo === 'object' && 'emparejados' in crafteo
    ? crafteo.emparejados.find((e) => e.mod === f.mod)
    : undefined;
  const afijoTipo = f.mod.afijo ?? emp?.afijo;
  const afijoTitulo = afijoTipo
    ? `${afijoTipo === 'prefix' ? 'Prefijo' : 'Sufijo'}${f.mod.afijo ? '' : ' estimado'}`
    : '';
  // Marca P/S (prefijo/sufijo) junto a la caja del tier, a la izquierda.
  const afijo = afijoTipo
    ? `<span class="afijo ${afijoTipo}" title="${esc(afijoTitulo)}">${afijoTipo === 'prefix' ? 'P' : 'S'}</span>`
    : '';
  const tierVal = f.mod.tier ?? emp?.tier;
  const tierTitulo = emp && tierVal !== undefined ? tituloTierEstimado(emp) : '';
  const tier = tierVal !== undefined
    ? `<span class="tier ${tierVal === 1 ? 't1' : ''}"${tierTitulo ? ` title="${esc(tierTitulo)}"` : ''}>T${tierVal}</span>`
    : '';
  const sigma = f.derivado ? `<span class="sigma" title="${f.derivado === 'info' ? 'Calculado (solo información)' : 'Mod derivado: total calculado'}">${f.derivado === 'contador' ? '#' : 'Σ'}</span>` : '';
  const filtrable = Boolean(f.statId || f.propiedad);
  const clase = `mod ${f.mod.tipo} ${f.propiedad ? 'propiedad' : f.derivado ? `derivado ${f.derivado}` : f.statId ? '' : 'sin-stat'}`;
  const limites = filtrable && (f.min !== undefined || f.max !== undefined || valorMod(f.mod) !== undefined) ? limitesHtml(f, i) : '';
  // Comparación con lo equipado (PoB2), solo en mods del item (no en propiedades ni derivados).
  const cmp = f.propiedad || f.derivado ? { antes: '', despues: '' } : marcasEquipado(f.mod.texto, referenciaEquipado(Array.isArray(mejora) ? mejora : null), item?.mods.map((m) => m.texto));
  return `<tr><td><label class="fila"><input type="checkbox" data-filtro="${i}" ${f.activo ? 'checked' : ''} ${filtrable ? '' : 'disabled'}>
    <span>${cmp.antes}${afijo}${tier}${sigma}<span class="${clase}" title="${esc(f.statTexto ?? 'No encontrado en el trade')}">${esc(f.mod.texto)}</span>${cmp.despues}</span></label></td>
    <td class="r">${limites}</td></tr>`;
}

/** Selector Rápido / Amplio (radio): cambia los mínimos sugeridos de las filas no editadas a mano. */
function selectorModo(): string {
  if (!filtros.some((f) => f.minBase !== undefined)) return '';
  return `<div class="modo-precio" role="radiogroup" aria-label="Mínimos de la búsqueda">${MODOS_PRECIO.map(([m, t, ayuda]) =>
    `<label title="${esc(ayuda)}"><input type="radio" name="modo-precio" data-modo="${m}" ${ajustes.modoPrecio === m ? 'checked' : ''}>${esc(t)}</label>`).join('')}</div>`;
}

/** Un desplegable propio de la barra del trade: botón con la opción elegida y, si está abierto, su menú. */
/** Iconos de divisa (trade2 /data/static) para una opción del desplegable Divisa. '' = equivalente en Exalted. */
function iconosDivisa(v: string): string {
  const ids = v === '' ? ['exalted'] : v === 'exalted_divine' ? ['exalted', 'divine'] : [v];
  return ids.map((id) => urlIconoSegura(iconosCargados().get(id)?.url))
    .map((u) => (u ? `<img class="desp-ico" src="${esc(u)}" alt="" draggable="false">` : '')).join('');
}

function desplegable(id: MenuTrade, etiqueta: string, opciones: Array<[string, string, string]>, actual: string,
  icono?: (v: string) => string): string {
  const abierto = menuAbierto === id;
  const elegida = opciones.find(([v]) => v === actual) ?? opciones[0];
  const ops = opciones.map(([v, corto, largo]) => {
    const sel = v === elegida[0];
    return `<button type="button" class="desp-op${sel ? ' activo' : ''}" role="option" aria-selected="${sel}" title="${esc(largo)}" data-opcion="${id}" data-valor="${esc(v)}">
      <span class="desp-op-txt">${icono ? icono(v) : ''}<span>${esc(corto)}</span></span>
    </button>`;
  }).join('');
  return `<div class="desp">
    <span class="desp-etq">${esc(etiqueta)}</span>
    <button type="button" class="desp-btn desp-${id}${abierto ? ' abierto' : ''}" data-menu="${id}"
      aria-haspopup="listbox" aria-expanded="${abierto}" title="${esc(etiqueta)}: ${esc(elegida[2])}">
      ${icono ? icono(elegida[0]) : ''}<span class="desp-txt">${esc(elegida[1])}</span><span class="desp-chev" aria-hidden="true">${abierto ? '˄' : '˅'}</span>
    </button>
    ${abierto ? `<div class="desp-menu menu-${id}" role="listbox" aria-label="${esc(etiqueta)}">${ops}</div>` : ''}
  </div>`;
}

/** Barra compacta de desplegables propios encima de «Buscar» (estilo PoE Overlay II). */
function barraTrade(): string {
  const estados = ESTADOS_TRADE.map(([v, t]): [string, string, string] => [v, ESTADOS_CORTOS[v], t]);
  const partes = [
    desplegable('divisa', 'Divisa', DIVISAS_TRADE, ajustes.divisa, iconosDivisa),
    desplegable('estado', 'Ofertas', estados, ajustes.estado),
    desplegable('tiempo', 'Listado', TIEMPOS_TRADE, ajustes.tiempo),
  ];
  return `<div class="barra-trade">
    <div class="barra-desplegables">${partes.join('')}</div>
  </div>`;
}

function seccionTrade(): string {
  if (!item) return '';
  const propias = filtros.map((f, i) => (f.derivado || f.propiedad ? '' : filaFiltro(f, i))).join('');
  const derivados = filtros.map((f, i) => (f.derivado ? filaFiltro(f, i) : '')).join('');
  const filasProp = filtros.map((f, i) => (f.propiedad ? filaFiltro(f, i) : '')).join('');
  const nProp = filtros.filter((f) => f.propiedad).length;
  const nPropActivas = filtros.filter((f) => f.propiedad && f.activo).length;
  const plegableProp = nProp
    ? `<button type="button" class="plegar" data-accion="propiedades" aria-expanded="${verPropiedades}">${verPropiedades ? '▾ Ocultar propiedades' : `▸ Filtrar por ${nProp} propiedades`}${nPropActivas ? ` · ${nPropActivas} activa${nPropActivas > 1 ? 's' : ''}` : ''}</button>
       ${verPropiedades ? `<table class="propiedades">${filasProp}</table>` : ''}`
    : '';
  const nDerivados = filtros.filter((f) => f.derivado).length;
  const nActivos = filtros.filter((f) => f.derivado && f.activo).length;
  const plegable = nDerivados
    ? `<button type="button" class="plegar" data-accion="derivados" aria-expanded="${verDerivados}">${verDerivados ? '▾ Ocultar mods derivados' : `▸ Mostrar ${nDerivados} mods derivados`}${nActivos ? ` · ${nActivos} activo${nActivos > 1 ? 's' : ''}` : ''}</button>
       ${verDerivados ? `<table class="derivados">${derivados}</table>` : ''}`
    : '';
  const filas = propias;

  let resultado = '';
  if (busqueda === 'buscando') resultado = `<div class="cargando">Buscando en el trade…</div>`;
  else if (busqueda && 'error' in busqueda) resultado = `<div class="error">${esc(busqueda.error)}</div>`;
  else if (busqueda) {
    const r = resumirOfertas(busqueda.ofertas, ninja!.divisas);
    const fmt = (v: number) => ninja!.divisas.formatear(v);
    const resumen = r.estimado !== undefined
      ? `<div class="resumen-trade">
           <span class="precio-mini"><b>${fmt(r.estimado)}</b><span class="rango">desde ${fmt(r.minimo!)}</span></span>
           <span class="nota-mini">${busqueda.total.toLocaleString('es-ES')} ofertas · <a data-url="${esc(busqueda.enlace)}">abrir trade</a></span>
         </div>`
      : `<div class="nota">${busqueda.total ? 'Hay ofertas pero sin precio convertible.' : (ajustes.modoPrecio === 'amplio' ? 'No hay ofertas parecidas: prueba con menos mods o mínimos más bajos.' : 'No hay ofertas parecidas: prueba el modo Amplio o con menos mods.')} <a data-url="${esc(busqueda.enlace)}">abrir en el trade</a></div>`;
    resultado = `${resumen}${listaOfertas(busqueda.ofertas)}`;
  }

  return `<div class="sec">
    ${plegableProp}
    ${filas ? `<table>${filas}</table>` : `<div class="nota">Sin mods para filtrar: se buscará por tipo de objeto.</div>`}
    ${perdidosHtml(item.mods.map((m) => m.texto), referenciaEquipado(Array.isArray(mejora) ? mejora : null))}
    ${item.fracturado ? '<div class="marca-fracturado">Fractured Item</div>' : ''}
    ${plegable}
    ${barraTrade()}
    ${selectorModo()}
    <div class="acciones"><button data-accion="buscar" ${busqueda === 'buscando' ? 'disabled' : ''}>Buscar</button></div>
    ${resultado ? `<div style="margin-top:8px">${resultado}</div>` : ''}</div>`;
}

function claseDivisa(divisa: string): string {
  if (divisa === 'divine' || divisa === 'exalted' || divisa === 'chaos' || divisa === 'mirror') return `div-${divisa}`;
  return '';
}

const OJO = '<svg viewBox="0 0 24 14" width="16" height="10" aria-hidden="true"><path d="M1 7C4 2.5 8 1 12 1s8 1.5 11 6c-3 4.500-7 6-11 6S4 11.500 1 7Z" fill="none" stroke="currentColor" stroke-width="1.500"/><circle cx="12" cy="7" r="3.200" fill="currentColor"/></svg>';

/** Cantidad + icono de la divisa (con el nombre en el tooltip); si no hay icono, cantidad + texto. */
function precioHtml(o: Oferta): string {
  const info = iconosCargados().get(o.divisa);
  const nombre = info?.texto ?? ninja?.divisas.nombres.get(o.divisa) ?? o.divisa;
  const url = urlIconoSegura(info?.url);
  const cuerpo = url
    ? `${esc(redondear(o.cantidad))}<img class="moneda" src="${esc(url)}" alt="${esc(abreviar(o.divisa))}" draggable="false">`
    : `${esc(redondear(o.cantidad))} ${esc(abreviar(o.divisa))}`;
  return `<span class="oferta-precio ${claseDivisa(o.divisa)}" title="${esc(`${redondear(o.cantidad)} × ${nombre}`)}">${cuerpo}</span>`;
}

/** Barra sobre la lista cuando hay filas marcadas: cuántas, mediana y rango, y botones de copiar/limpiar. */
function barraSeleccion(ofertas: Oferta[]): string {
  if (!seleccion.size || !ninja) return '';
  const r = resumirSeleccion(ofertas, seleccion, ninja.divisas);
  const fmt = (v: number) => ninja!.divisas.formatear(v);
  const precios = r.mediana !== undefined
    ? `<span>mediana <b>${fmt(r.mediana)}</b></span><span class="dim">${fmt(r.minimo!)}${r.maximo !== r.minimo ? ` – ${fmt(r.maximo!)}` : ''}</span>`
    : '<span class="dim">sin precio convertible</span>';
  return `<div class="barra-seleccion"><span><b>${r.cantidad}</b> ${r.cantidad === 1 ? 'seleccionada' : 'seleccionadas'}</span>${precios}
    <span class="acc"><button type="button" data-accion="copiar-seleccion">${seleccionCopiada ? '✓ Copiado' : 'Copiar'}</button>
    <button type="button" data-accion="limpiar-seleccion">Limpiar</button></span></div>`;
}

// ---------- Tarjeta lateral del objeto (ojo) ----------
// La ventana se ensancha (Rust: ajustar_ancho) y la tarjeta se coloca junto al panel, para comparar lado a lado.

const ANCHO_LATERAL = 340;
let tarjeta: HTMLElement | null = null;
let ojoActual: number | null = null;
let pedido = 0; // descarta respuestas de ajustar_ancho que llegan tarde

function ocultarTooltip() {
  ojoActual = null;
  const hubo = tarjeta !== null;
  tarjeta?.remove();
  tarjeta = null;
  document.body.classList.remove('lat-izq', 'lat-der');
  if (hubo && esTauri) {
    pedido++;
    void invoke('ajustar_ancho', { extra: 0 });
  }
}

function mostrarTooltip(idx: number) {
  const o = busqueda && typeof busqueda === 'object' && 'ofertas' in busqueda ? busqueda.ofertas[idx] : undefined;
  if (!o || ojoActual === idx) return;
  ojoActual = idx;
  const n = o.nImplicitos ?? 0;
  const mods = o.mods ?? [];
  const buscados = filtros.filter((f) => f.activo && !f.derivado && !f.propiedad).map((f) => f.mod.texto);
  const coinc = modsCoincidentes(mods, buscados);
  // Diferencias con el item del price check: verde si la oferta tiene más, rojo si tiene menos.
  const misMods = item?.mods.map((m) => m.texto) ?? [];
  const marcas = marcasContraItem(mods, misMods);
  const linea = (m: string, i: number) => `<div class="mod ${i < n ? 'implicit' : ''} ${coinc[i] ? 'coincide' : ''}">${esc(m)}${marcas[i]}</div>`;
  const implicitos = mods.slice(0, n).map((m, i) => linea(m, i)).join('');
  const explicitos = mods.slice(n).map((m, i) => linea(m, i + n)).join('');
  const icono = urlIconoSegura(o.icono);
  const datos = [o.baseItem && o.baseItem !== o.nombreItem ? esc(o.baseItem) : '', o.ilvl ? `iLvl ${o.ilvl}` : '', o.corrupto ? 'Corrupto' : '', o.sinIdentificar ? 'Sin identificar' : '']
    .filter(Boolean).join(' · ');
  const aciertos = coinc.filter(Boolean).length;
  const el = tarjeta ?? document.createElement('div');
  el.className = 'tip-item';
  el.innerHTML = `<div class="tip-cab">${icono ? `<img src="${esc(icono)}" alt="" draggable="false">` : ''}
    <div><div class="tip-nombre">${esc(o.nombreItem ?? o.baseItem ?? 'Item')}</div>${datos ? `<div class="tip-datos">${datos}</div>` : ''}</div></div>
    ${implicitos}${implicitos && explicitos ? '<div class="tip-sep"></div>' : ''}${explicitos}
    ${!implicitos && !explicitos ? '<div class="dim">Sin mods</div>' : ''}
    ${faltanEnOfertaHtml(mods, misMods)}
    ${buscados.length ? `<div class="tip-pie">${aciertos} de ${buscados.length} mods buscados</div>` : ''}`;
  if (!tarjeta) { document.body.appendChild(el); tarjeta = el; }
  if (!esTauri) { document.body.classList.add('lat-der'); return; }
  const mio = ++pedido;
  void invoke<boolean>('ajustar_ancho', { extra: ANCHO_LATERAL }).then((izq) => {
    if (mio !== pedido || ojoActual !== idx) return;
    document.body.classList.remove('lat-izq', 'lat-der');
    document.body.classList.add(izq ? 'lat-izq' : 'lat-der');
  });
}

function listaOfertas(ofertas: Oferta[]): string {
  if (!ofertas.length) return '';
  const filas = ofertas.map((o, i) => {
    const sel = seleccion.has(i);
    const pila = o.cantidadPila ? `<span class="tag pila">×${o.cantidadPila}</span>` : '';
    const badges = [
      o.ilvl ? `<span class="ilvl">i${o.ilvl}</span>` : '',
      o.corrupto ? `<span class="tag corrupto" title="Corrupto">C</span>` : '',
      o.sinIdentificar ? `<span class="tag sin-id" title="Sin identificar">?</span>` : '',
    ].filter(Boolean).join(' ');
    const estado = o.estado ?? 'online';
    const estadoTitulo = { online: 'Conectado', afk: 'AFK', dnd: 'No molestar', offline: 'Desconectado' }[estado];
    // Los mods se ven con el ojo (tarjeta al pasar el ratón); la fila ya no se despliega.
    const whisper = o.whisper
      ? `<span class="whisper" data-whisper="${i}" title="${whisperCopiado === i ? 'Whisper copiado' : 'Copiar whisper'}">${whisperCopiado === i ? '✓' : '✉'}</span>`
      : '';

    return `<tr class="oferta-fila click ${sel ? 'seleccionada' : ''}" data-oferta="${i}" aria-selected="${sel}">
      <td class="col-precio">${precioHtml(o)}${pila}</td>
      <td class="col-info">${badges || '<span class="dim">—</span>'}</td>
      <td class="col-hace r">${esc(haceCuanto(o.hace))}</td>
      <td class="col-vendedor" title="${esc(o.vendedor ?? '')}"><span class="punto ${estado}" title="${estadoTitulo}"></span><span class="vendedor-txt">${esc(o.vendedor ?? '—')}</span></td>
      <td class="col-ojo">${whisper}<span class="ojo" data-ojo="${i}" title="Ver el objeto">${OJO}</span></td>
    </tr>`;
  }).join('');

  return `${barraSeleccion(ofertas)}<div class="resultados">
    <table class="tabla-ofertas">
      <thead><tr><th>Precio</th><th>Item</th><th class="r">Hace</th><th>Vendedor</th><th class="col-ojo"></th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </div>`;
}

function seccionAjustes(): string {
  const opcionesNinja = ligasNinja.map((l) => `<option value="${esc(l.name)}" ${l.name === ajustes.ligaNinja ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
  const opcionesTrade = ligasTrade.map((l) => `<option value="${esc(l.id)}" ${l.id === ajustes.ligaTrade ? 'selected' : ''}>${esc(l.text ?? l.id)}</option>`).join('');
  const buildsPob = estadoPob?.builds ?? [];
  const faltaBuildActual = Boolean(ajustes.buildPob) && !buildsPob.some((b) => b.ruta === ajustes.buildPob);
  const nombreFallback = ajustes.buildPob.split(/[/\\]/).pop()?.replace(/\.xml$/i, '') ?? ajustes.buildPob;
  const opcionesPob = [
    `<option value="" ${!ajustes.buildPob ? 'selected' : ''}>Ninguna</option>`,
    ...(faltaBuildActual ? [`<option value="${esc(ajustes.buildPob)}" selected>${esc(nombreFallback)}</option>`] : []),
    ...buildsPob.map((b) => `<option value="${esc(b.ruta)}" ${b.ruta === ajustes.buildPob ? 'selected' : ''}>${esc(b.nombre)}</option>`),
  ].join('');
  const notaPob = estadoPob && !estadoPob.instalado
    ? `<div class="nota mejora-nota">PoB2 no detectado (es opcional): los items se comparan con lo que guardes con «Lo llevo puesto»</div>`
    : '';
  const check = (k: keyof Ajustes, txt: string) => `<label>${txt}<input type="checkbox" data-ajuste="${k}" ${ajustes[k] ? 'checked' : ''}></label>`;
  const patronesMapa = patronesEvitables();
  const activosMapa = new Set(ajustes.mapasPeligro);
  const listaMapasHtml = verAjustesMapa
    ? `<div class="mapa-checks-wrap"><div class="mapa-checks">${patronesMapa.map((p) =>
      `<label class="mapa-check"><span class="mapa-check-izq"><input type="checkbox" data-mapa-peligro="${esc(p.id)}" ${activosMapa.has(p.id) ? 'checked' : ''}><span>${esc(p.etiqueta)}</span></span><span class="mapa-check-cat">${esc(p.categoria)}</span></label>`,
    ).join('')}</div><div class="mapa-checks-pie"><span>Los marcados muestran «Evitar»</span><button type="button" data-accion="reset-mapas-peligro">Por defecto</button></div></div>`
    : '';
  const plegableMapas = `<div class="ajustes-mapas"><button type="button" class="mapa-plegar" data-accion="ajustes-mapas" aria-expanded="${verAjustesMapa}"><span>${verAjustesMapa ? '▾' : '▸'} Mods de mapa a evitar</span><span class="mapa-plegar-num">${activosMapa.size}/${patronesMapa.length}</span></button>${listaMapasHtml}</div>`;
  return `<div class="top" data-tauri-drag-region><h1>Ajustes</h1><div class="sub">On my Path ${esc(version)} · versión de prueba</div></div>
    <div class="sec ajustes">
      <label>Liga (poe.ninja)<select data-ajuste="ligaNinja">${opcionesNinja || `<option>${esc(ajustes.ligaNinja || 'sin conexión')}</option>`}</select></label>
      <label>Liga (trade)<select data-ajuste="ligaTrade">${opcionesTrade || `<option>${esc(ajustes.ligaTrade || 'sin conexión')}</option>`}</select></label>
      <label>Build de PoB2<select data-ajuste="buildPob">${opcionesPob}</select></label>
      ${notaPob}
      ${plegableMapas}
      <label>Ofertas del trade<select data-ajuste="estado">
        ${ESTADOS_TRADE.map(([v, t]) => `<option value="${v}" ${ajustes.estado === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Margen de los mods<select data-ajuste="tolerancia">
        ${[0, 0.05, 0.1, 0.2, 0.3].map((t) => `<option value="${t}" ${t === ajustes.tolerancia ? 'selected' : ''}>−${t * 100} %</option>`).join('')}</select></label>
      <label>Fuente<select data-fuente-sel>
        ${FUENTES.map((f) => `<option value="${f.id}" ${leerFuente() === f.id ? 'selected' : ''}>${f.nombre}</option>`).join('')}</select></label>
      <label>Opacidad del fondo <input type="range" min="0.4" max="1" step="0.02" value="${ajustes.opacidad}" data-ajuste="opacidad"></label>
      ${check('soloJuego', 'Solo con el juego activo')}
      ${check('mismaBase', 'Buscar raros con la misma base')}
      ${check('fijado', 'Mantener el panel abierto al mover el ratón')}
      ${check('tomarFoco', 'El panel toma el foco (si los clics no funcionan)')}
      <div class="nota">Arrastra el panel por la cabecera para moverlo; se recuerda por monitor</div>
      <div class="acciones"><button data-accion="restablecer-posicion">Restablecer posición del panel</button></div>
      ${atajosHtml()}
      <div class="acciones"><button data-accion="buscar-actualizacion">Buscar actualizaciones</button></div>
      <div class="acciones"><button data-accion="ver-texto">${verTexto ? 'Ocultar' : 'Ver'} el texto copiado</button><button data-accion="volver">Volver</button></div>
      ${verTexto ? `<pre class="crudo">${esc(textoCrudo || '(vacío)')}</pre>` : ''}
    </div>`;
}

function avisoActualizacion(): string {
  const a = actualizacion;
  if (a.progreso !== undefined) return `<div class="aviso">Descargando la versión ${esc(a.version)}… ${a.progreso} %</div>`;
  if (a.version) return `<div class="aviso">Hay una versión nueva: <b>${esc(a.version)}</b> <button data-accion="actualizar">Instalar</button></div>`;
  if (a.mensaje && vista === 'ajustes') return `<div class="aviso">${esc(a.mensaje)}</div>`;
  return '';
}

async function comprobarActualizacion() {
  if (!esTauri) return;
  actualizacion = { mensaje: 'Buscando actualizaciones…' };
  pintar();
  try {
    const d = await invoke<{ version: string } | null>('comprobar_actualizacion');
    actualizacion = d ? { version: d.version } : { mensaje: 'Tienes la última versión.' };
  } catch (e) {
    actualizacion = { mensaje: `No se pudo comprobar: ${String(e)}` };
  }
  pintar();
}

async function instalarActualizacion() {
  actualizacion = { ...actualizacion, progreso: 0 };
  pintar();
  try {
    await invoke('instalar_actualizacion'); // la app se reinicia sola al terminar
  } catch (e) {
    actualizacion = { mensaje: `No se pudo actualizar: ${String(e)}` };
    pintar();
  }
}

/** Atajos en Ajustes del overlay: solo se muestran; se editan en la ventana principal (allí hay foco de teclado). */
function atajosHtml(): string {
  const a = leerAtajos(ajustes as unknown as Record<string, unknown>);
  const filas = ACCIONES_ATAJO.map(({ clave, etiqueta }) =>
    `<div class="fila-atajo"><span class="kbd">${esc(formatearAtajo(a[clave]))}</span> ${esc(etiqueta)}</div>`).join('');
  return `<div class="atajos-ov"><div class="nota">Atajos de teclado</div>${filas}
    <div class="acciones"><button data-accion="principal">Editar en la ventana principal</button></div></div>`;
}

function pintar() {
  ocultarTooltip();
  // Sin item copiado (p. ej. tras recargar la página con el panel abierto) no se enseña el panel vacío.
  if (vista !== 'ajustes' && !item && !textoCrudo) { void invoke('ocultar').catch(() => {}); }
  // La cabecera va fuera de la zona con scroll: así su fondo llega a los bordes (el hueco reservado para
  // la barra de desplazamiento solo afecta al cuerpo).
  const cab = vista === 'ajustes' ? '' : `<div class="ov-cab">${cabecera()}</div>`;
  const cuerpo = vista === 'ajustes' ? seccionAjustes() : `${avisoSinEquipado()}${planOverlay.html()}${seccionMapa()}${propiedadesHtml()}${seccionPrecio()}`;
  app.innerHTML = `<div class="ov">${cab}<div class="ov-cuerpo">${cuerpo}</div>${avisoActualizacion()}
    <div class="foot"><span>${esc(teclaAnalizar())} sobre un item · ${esc(formatearAtajo(leerAtajos(ajustes as unknown as Record<string, unknown>).atajoCerrar))} cierra</span>
      <span class="iconos">
        <button data-accion="principal" title="Abrir la ventana principal">▣</button>
        <button data-accion="fijar" class="${ajustes.fijado ? 'on' : ''}" title="${ajustes.fijado ? 'Fijado: no se oculta al mover el ratón' : 'Sin fijar: se oculta al apartar el ratón'}">⚲</button>
        <button data-accion="ajustes" title="Ajustes">⚙</button>
        <button data-accion="cerrar" title="Ocultar">✕</button>
      </span></div></div>`;
  colocarMenu();
}

/** Repinta sin perder la posición de desplazamiento del cuerpo (abrir o elegir en un desplegable). */
function pintarSinMover() {
  const antes = app.querySelector('.ov-cuerpo')?.scrollTop ?? 0;
  pintar();
  const cuerpo = app.querySelector('.ov-cuerpo');
  if (cuerpo) cuerpo.scrollTop = antes;
  colocarMenu();
}

let ventanaCrecida = false; // la ventana sobresale por debajo del panel para que quepa un menú

/**
 * Coloca el menú abierto justo debajo de su botón, flotando: el panel no cambia de alto. Si el menú pasa del borde del
 * panel, la ventana (transparente) crece hacia abajo mientras está abierto, sin moverse, y vuelve a su alto al cerrarlo.
 */
function colocarMenu() {
  const menu = app.querySelector<HTMLElement>('.desp-menu');
  const btn = app.querySelector<HTMLElement>('.desp-btn.abierto');
  const altoPanel = Math.ceil(app.getBoundingClientRect().height) + 2;
  if (!menu || !btn) {
    if (ventanaCrecida && esTauri) void invoke('ajustar_menu', { alto: altoPanel });
    ventanaCrecida = false;
    return;
  }
  const b = btn.getBoundingClientRect();
  const arriba = b.bottom + 2;
  menu.style.left = `${b.left}px`;
  menu.style.width = `${b.width}px`;
  menu.style.top = `${arriba}px`;
  if (!esTauri) return;
  const necesario = Math.ceil(arriba + Math.min(236, menu.scrollHeight + 2) + 10);
  ventanaCrecida = true;
  // El núcleo devuelve el alto que ha podido dar (hasta el borde de la pantalla): si falta sitio, el menú se desplaza.
  void invoke<number>('ajustar_menu', { alto: Math.max(altoPanel, necesario) }).then((alto) => {
    if (menu.isConnected) menu.style.maxHeight = `${Math.max(60, Math.min(236, alto - arriba - 6))}px`;
  });
}

// ---------- Eventos ----------

/** Cierra el desplegable abierto en la barra del trade sin repintar todo el panel (no roba foco ni pierde clics). */
function cerrarMenu() {
  if (!menuAbierto) return;
  menuAbierto = null;
  const btn = app.querySelector<HTMLButtonElement>('.desp-btn.abierto');
  if (btn) {
    btn.classList.remove('abierto');
    btn.setAttribute('aria-expanded', 'false');
    const chev = btn.querySelector('.desp-chev');
    if (chev) chev.textContent = '˅';
  }
  app.querySelector('.desp-menu')?.remove();
  colocarMenu();
}

app.addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  const menu = el.closest('[data-menu]')?.getAttribute('data-menu') as MenuTrade | null | undefined;
  if (menu) {
    e.stopPropagation();
    menuAbierto = menuAbierto === menu ? null : menu;
    return pintarSinMover();
  }
  const opcion = el.closest<HTMLElement>('[data-opcion]');
  if (opcion) {
    e.stopPropagation();
    const valor = opcion.dataset.valor ?? '';
    const cual = opcion.dataset.opcion as MenuTrade;
    menuAbierto = null;
    if (cual === 'divisa' && DIVISAS_TRADE.some(([v]) => v === valor)) ajustes.divisa = valor;
    else if (cual === 'tiempo' && TIEMPOS_TRADE.some(([v]) => v === valor)) ajustes.tiempo = valor;
    else if (cual === 'estado' && valor in ESTADOS_CORTOS) ajustes.estado = valor as EstadoTrade;
    guardar();
    return pintarSinMover();
  }
  if (menuAbierto && !el.closest('.barra-trade')) cerrarMenu();
  const mejoraMas = el.closest('[data-mejora-mas]')?.getAttribute('data-mejora-mas');
  if (mejoraMas !== null && mejoraMas !== undefined) {
    const idx = Number(mejoraMas);
    if (huecosExpandidos.has(idx)) huecosExpandidos.delete(idx); else huecosExpandidos.add(idx);
    return pintar();
  }
  const hueco = el.closest('[data-equipar]')?.getAttribute('data-equipar');
  if (hueco && item) return guardarPieza(hueco, item.texto);
  const url = el.closest('[data-url]')?.getAttribute('data-url');
  if (url) return abrir(url);
  const whisperIdx = el.closest('[data-whisper]')?.getAttribute('data-whisper');
  if (whisperIdx !== null && whisperIdx !== undefined) {
    const idx = Number(whisperIdx);
    const w = busqueda && typeof busqueda === 'object' && 'ofertas' in busqueda ? busqueda.ofertas[idx]?.whisper : undefined;
    if (w && navigator.clipboard) {
      void navigator.clipboard.writeText(w).then(() => {
        whisperCopiado = idx;
        pintar();
        setTimeout(() => { if (whisperCopiado === idx) { whisperCopiado = null; pintar(); } }, 1500);
      });
    }
    return;
  }
  const ofertaIdx = el.closest('[data-oferta]')?.getAttribute('data-oferta');
  if (ofertaIdx !== null && ofertaIdx !== undefined) {
    const idx = Number(ofertaIdx);
    // Clic: marca/desmarca la fila (selección múltiple). Los mods se ven con el ojo.
    if (seleccion.has(idx)) seleccion.delete(idx); else seleccion.add(idx);
    seleccionCopiada = false;
    return pintar();
  }
  switch (el.closest('[data-accion]')?.getAttribute('data-accion')) {
    case 'buscar': return void buscarEnTrade();
    case 'derivados': verDerivados = !verDerivados; return pintar();
    case 'propiedades': verPropiedades = !verPropiedades; return pintar();
    case 'ajustes-mapas': verAjustesMapa = !verAjustesMapa; return pintar();
    case 'reset-mapas-peligro': ajustes.mapasPeligro = idsPeligroPorDefecto(); guardar(); return pintar();
    case 'limpiar-seleccion': seleccion = new Set(); seleccionCopiada = false; return pintar();
    case 'copiar-seleccion': {
      if (!ninja || !busqueda || typeof busqueda !== 'object' || !('ofertas' in busqueda) || !navigator.clipboard) return;
      const texto = textoSeleccion(busqueda.ofertas, seleccion, ninja.divisas);
      void navigator.clipboard.writeText(texto).then(() => {
        seleccionCopiada = true;
        pintar();
        setTimeout(() => { if (seleccionCopiada) { seleccionCopiada = false; pintar(); } }, 1500);
      });
      return;
    }
    case 'a-trade':
      valoracion = { tipo: 'trade' };
      busqueda = null;
      seleccion = new Set();
      whisperCopiado = null;
      void trade?.cargarStats().then(() => { filtros = item ? crearFiltros(item) : []; pintar(); });
      return pintar();
    case 'ajustes':
      vista = vista === 'ajustes' ? 'item' : 'ajustes';
      void Promise.all([prepararLigas(), cargarEstadoPob()]).then(pintar);
      return pintar();
    case 'volver': vista = 'item'; return pintar();
    case 'actualizar': return void instalarActualizacion();
    case 'buscar-actualizacion': return void comprobarActualizacion();
    case 'restablecer-posicion': if (esTauri) void invoke('restablecer_posicion'); return;
    case 'ver-texto': verTexto = !verTexto; return pintar();
    case 'principal': if (esTauri) void invoke('abrir_principal'); return;
    case 'crafteo':
      // La ventana principal escucha esta clave (evento storage) y cambia a la vista Crafteo con el item actual.
      localStorage.setItem('onmypath.irA', JSON.stringify({ vista: 'crafteo', t: Date.now() }));
      if (esTauri) void invoke('abrir_principal');
      return;
    case 'fijar': ajustes.fijado = !ajustes.fijado; guardar(); return pintar();
    case 'cerrar': if (esTauri) void invoke('ocultar'); return;
  }
});

// Ojo: al pasar el ratón enseña el objeto. Delegado en #app porque la lista se repinta entera.
app.addEventListener('mouseover', (e) => {
  const ojo = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-ojo]') : null;
  if (ojo) mostrarTooltip(Number(ojo.dataset.ojo));
});
app.addEventListener('mouseout', (e) => {
  const ojo = e.target instanceof Element ? e.target.closest('[data-ojo]') : null;
  if (ojo && !(e.relatedTarget instanceof Node && ojo.contains(e.relatedTarget))) ocultarTooltip();
});
app.addEventListener('mouseleave', ocultarTooltip);
// Si un icono no carga, se vuelve al texto de la divisa.
app.addEventListener('error', (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.classList.contains('moneda')) img.replaceWith(document.createTextNode(` ${img.alt}`));
}, true);

// Arrastre desde cualquier elemento hijo de la cabecera (el atributo nativo solo actúa sobre el nodo exacto).
app.addEventListener('mousedown', (e) => {
  if (!esTauri || e.button !== 0) return;
  const el = e.target instanceof Element ? e.target : null;
  if (!el || !el.closest('[data-tauri-drag-region]')) return;
  if (el.closest('button, a, input, select, summary, .mejora-tag')) return;
  if (!el.hasAttribute('data-tauri-drag-region')) {
    void getCurrentWindow().startDragging();
  }
});

/** Marca en rojo los dos campos de la fila si el mínimo supera al máximo (sin repintar, para no perder el foco). */
function marcarLimites(el: HTMLInputElement, f: Filtro) {
  const mal = rangoInvalido(f);
  el.closest('.limites')?.querySelectorAll('input').forEach((x) => x.classList.toggle('invalido', mal));
  el.closest('.limites')?.toggleAttribute('title', mal);
}

app.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.hasAttribute('data-fuente-sel')) {
    if (esFuente(el.value)) guardarFuente(el.value);
    return;
  }
  if (el.dataset.craft === 'grupo') {
    craftGrupo = el.value;
    if (crafteo && typeof crafteo === 'object' && 'emparejados' in crafteo) {
      const g = gruposDisponibles(crafteo).find((x) => x.grupo === craftGrupo);
      craftTierMin = g ? Math.min(craftTierMin, g.totalTiers) : 1;
    }
    return pintar();
  }
  if (el.dataset.craft === 'tier') {
    craftTierMin = Math.max(1, Number(el.value) || 1);
    return pintar();
  }
  if (el.dataset.mapaPeligro) {
    const id = el.dataset.mapaPeligro;
    const set = new Set(ajustes.mapasPeligro);
    if (el.checked) set.add(id); else set.delete(id);
    ajustes.mapasPeligro = [...set];
    guardar();
    return pintar();
  }
  if (el.dataset.modo === 'rapido' || el.dataset.modo === 'amplio') {
    ajustes.modoPrecio = el.dataset.modo;
    guardar();
    aplicarModo(filtros, ajustes.modoPrecio);
    return pintar();
  }
  if (el.dataset.filtro) filtros[Number(el.dataset.filtro)].activo = el.checked;
  if (el.dataset.min) {
    const f = filtros[Number(el.dataset.min)];
    f.min = parsearLimite(el.value);
    // A mano: el selector Rápido/Amplio ya no lo toca (salvo que coincida con lo que pondría el modo).
    f.editado = f.min !== minimoSegunModo(f, ajustes.modoPrecio);
    el.classList.toggle('editado', f.editado);
    marcarLimites(el, filtros[Number(el.dataset.min)]);
  }
  if (el.dataset.max) {
    filtros[Number(el.dataset.max)].max = parsearLimite(el.value);
    marcarLimites(el, filtros[Number(el.dataset.max)]);
  }
  const k = el.dataset.ajuste as keyof Ajustes | undefined;
  if (!k) return;
  const valor = el.type === 'checkbox' ? el.checked : ['opacidad', 'tolerancia'].includes(k) ? Number(el.value) : el.value;
  (ajustes as unknown as Record<string, unknown>)[k] = valor;
  if (k === 'ligaNinja' || k === 'ligaTrade') { ninja = undefined; trade = undefined; void prepararLigas(); }
  if (k === 'buildPob') {
    if (item && esEquipableParaPob(item)) void calcularMejora(item);
    else {
      seqMejora++;
      mejora = null;
      if (esTauri && ajustes.buildPob) void invoke('pob_build', { build: ajustes.buildPob }).catch(() => {});
    }
  }
  guardar();
});

app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.ajuste === 'opacidad') document.documentElement.style.setProperty('--opacidad', el.value);
});

// Ctrl+rueda cambia la opacidad (funciona aunque el panel no tenga el foco).
app.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  ajustes.opacidad = Math.min(1, Math.max(0.4, Math.round((ajustes.opacidad + (e.deltaY < 0 ? 0.04 : -0.04)) * 100) / 100));
  guardar();
}, { passive: false });

// El menú flotante sigue a su botón al desplazar el cuerpo, y se cierra si el botón deja de verse.
app.addEventListener('scroll', (e) => {
  const cuerpo = e.target as HTMLElement;
  const btn = app.querySelector('.desp-btn.abierto');
  if (!btn || !cuerpo.classList.contains('ov-cuerpo')) return;
  const b = btn.getBoundingClientRect();
  const c = cuerpo.getBoundingClientRect();
  if (b.top < c.top || b.bottom > c.bottom + 1) cerrarMenu(); else colocarMenu();
}, true);

document.addEventListener('click', (e) => {
  if (menuAbierto && !(e.target instanceof Element && e.target.closest('.barra-trade'))) cerrarMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (menuAbierto) { cerrarMenu(); return; }
  if (esTauri) void invoke('ocultar');
});
window.addEventListener('blur', () => { if (esTauri && ajustes.tomarFoco && !ajustes.fijado) void invoke('ocultar'); });

// La ventana mide lo mismo que el panel: así no hay zonas transparentes que capturen clics del juego.
new ResizeObserver(() => {
  if (esTauri) void invoke('ajustar_alto', { alto: Math.ceil(app.getBoundingClientRect().height) + 2 });
  if (menuAbierto) colocarMenu();
}).observe(app);

// Pieza guardada o quitada (aquí o en la ventana principal): se repite la comparación básica.
alCambiarEquipado(() => { if (item && !usaPob()) void calcularMejora(item); });

async function arrancar() {
  guardar();
  pintar();
  if (esTauri) {
    void cargarEstadoPob();
    // Iconos de divisa para el desplegable (también se usan en los precios): una sola petición, en caché 6 h.
    void cargarIconos(http).then(() => { if (item) pintar(); });
    // Atajos globales guardados (Esc por defecto): el núcleo arranca con Esc y aquí se aplican los del usuario.
    void enviarAtajos(invoke, leerAtajos(ajustes as unknown as Record<string, unknown>)).catch(() => {});
    // Precalienta PoB2 (~3 s la primera vez) para que el primer item no espere.
    if (ajustes.buildPob) void invoke('pob_build', { build: ajustes.buildPob }).catch(() => {});
    window.addEventListener('storage', (ev) => {
      // Plan cambiado en la ventana principal: se recalcula para el item que se esté mirando.
      if (ev.key === CLAVE_PLAN) void planOverlay.actualizar(crafteo && typeof crafteo === 'object' && 'emparejados' in crafteo ? crafteo : null);
      if (ev.key !== 'ajustes') return;
      try {
        const nuevos = JSON.parse(ev.newValue ?? '{}') as Partial<Ajustes>;
        let repintar = false;
        // Opacidad cambiada desde los Ajustes de la ventana principal.
        if (typeof nuevos.opacidad === 'number' && nuevos.opacidad !== ajustes.opacidad) {
          ajustes.opacidad = Math.min(1, Math.max(0.4, nuevos.opacidad));
          document.documentElement.style.setProperty('--opacidad', String(ajustes.opacidad));
          repintar = vista === 'ajustes';
        }
        // Atajos cambiados en la ventana principal: sin copiarlos aquí, el próximo guardar() los perdería.
        Object.assign(ajustes, leerAtajos(nuevos as Record<string, unknown>));
        if (vista === 'ajustes') repintar = true;
        const nuevaBuild = typeof nuevos.buildPob === 'string' ? nuevos.buildPob : '';
        if (nuevaBuild !== ajustes.buildPob) {
          ajustes.buildPob = nuevaBuild;
          if (item && esEquipableParaPob(item)) void calcularMejora(item);
          else mejora = null;
          repintar = true;
        }
        const nuevosMapas = normalizarMapasPeligro(nuevos.mapasPeligro);
        if (nuevosMapas.join('|') !== ajustes.mapasPeligro.join('|')) {
          ajustes.mapasPeligro = nuevosMapas;
          repintar = true;
        }
        if (repintar) pintar();
      } catch { /* ignorar JSON inválido */ }
    });
    await listen<{ texto: string; origen: string; puesto?: 'izq' | 'der' | null }>('item-copiado', (e) => {
      void procesar(e.payload.texto);
      guardarSiPuesta(item, e.payload.puesto);
    });
    await listen<{ version: string }>('actualizacion-disponible', (e) => {
      // Se repite cada media hora: si ya se avisó de esa versión o se está descargando, no se repinta nada.
      if (actualizacion.progreso !== undefined || actualizacion.version === e.payload.version) return;
      actualizacion = { version: e.payload.version };
      pintar();
    });
    await listen<number>('actualizacion-progreso', (e) => { actualizacion = { ...actualizacion, progreso: e.payload }; pintar(); });
    version = await getVersion();
  } else {
    // Vista previa en el navegador (npm run web:dev): datos de ejemplo, sin red.
    const demo = await import('./demo');
    http = demo.httpDemo;
    void cargarIconos(http).then(() => { if (item) pintar(); });
    void procesar(demo.itemDemo(new URLSearchParams(location.search).get('item')));
  }
}
void arrancar();
