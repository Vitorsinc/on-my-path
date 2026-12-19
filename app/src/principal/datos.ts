// Capa de datos reales para la ventana principal (Tauri):
// escucha "item-copiado", parsea y valora con poe.ninja, mantiene el historial en localStorage
// y obtiene las divisas reales de la liga configurada en el overlay.
import { listarBasesIncluidas, modsDeBase, versionDatos, type BasePob } from '../bases';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { aplicarModo, minimoSegunModo } from '../amplio';
import { analizarCrafteo, esCrafteable, type EstadoCrafteo, type RespuestaModsPob } from '../crafteo';
import { formatearCambio } from '../grafico';
import { iconoBase } from '../iconos-bases';
import { cargarIconos, type IconoDivisa, iconosCargados, urlIconoSegura } from '../iconos';
import { type Item, type Mod, parsearItem, type Rareza } from '../item';
import {
  esMapa,
  evaluarMapa,
  leerMapa,
  normalizarMapasPeligro,
  PATRONES_MAPA_DEFECTO,
  type EvaluacionMapa,
  type InfoMapa,
} from '../mapas';
import {
  esEquipableParaPob,
  resumirMejora,
  type BuildPob,
  type EstadoPob,
  type InfoBuildPob,
  type RespuestaBuildPob,
  type RespuestaDeltaPob,
  type ResumenHuecoMejora,
} from '../mejora';
import { alCambiarEquipado, compararBasica, huecosPosibles, leerEquipado } from '../equipado';
import { type Divisas, Ninja, redondear } from '../ninja';
import { resumirOfertas, type Valoracion, valorar } from '../precio';
import { formatearPropiedades, leerPropiedades, type LineaPropiedad, type Propiedades } from '../propiedades';
export { formatearPropiedades, type LineaPropiedad, type OpcionesFormatoPropiedades, type TipoLineaPropiedad } from '../propiedades';
import { peticion } from '../red';
import {
  CLAVE_HISTORICO_STASH,
  type EntradaHistoricoStash,
  leerListados,
  obtenerHistoricoLiga,
  registrarHistoricoLiga,
  valorar as valorarStash,
  type ValoracionStash,
} from '../stash';
import { type Filtro, parsearLimite, type ResultadoTrade, Trade } from '../trade';
import {
  actualizarIconoHistorial,
  actualizarPrecioHistorial,
  anadirAlHistorial,
  cargarHistorial,
  type EntradaHistorial,
  formatearHora,
  guardarHistorial,
} from './historial';
import {
  type AjustesTrade,
  type AjustesTradeEditable,
  type AlmacenamientoAjustes,
  crearFiltrosItem,
  type EstadoBusquedaTrade,
  guardarAjustesTrade,
  leerAjustesTrade,
} from './trade-vista';
export {
  type AjustesTrade,
  type AjustesTradeEditable,
  type AlmacenamientoAjustes,
  guardarAjustesTrade,
  leerAjustesTrade,
} from './trade-vista';

export const esTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export type RarezaCss = 'normal' | 'magic' | 'rare' | 'unique' | 'currency' | 'gem';

export interface ModVista {
  text: string;
  tier?: number;
  kind: 'P' | 'S' | 'I' | 'U' | 'E';
}

export interface ItemVistaReal {
  esReal: true;
  hora: string;
  nombre: string;
  base: string;
  clase: string;
  rareza: Rareza;
  rarityCss: RarezaCss;
  ilvl?: number;
  cantidad?: number;
  corrupto: boolean;
  sinIdentificar: boolean;
  props: string[];
  propiedades: Propiedades;
  lineasPropiedades: LineaPropiedad[];
  implicitos: string[];
  mods: ModVista[];
  ambientacion: string[];
  iconoUrl?: string;
  texto: string;
  estadoPrecio: 'cargando' | 'listo' | 'trade-raro' | 'sin-precio' | 'error';
  precioTexto: string;
  precioDetalle: string;
  precioTotal?: string;
  enlaceNinja?: string;
  variantes?: Array<{ etiqueta: string; precio: string }>;
  confianza: string;
  confCls: string;
}

export interface FilaDivisa {
  from: string;
  to: string;
  label: string;
  sub: string;
  delta: string;
  dir: 'good' | 'bad' | 'muted';
}

export interface TasasDivisasReales {
  liga: string;
  divAEx?: number;
  divAChaos?: number;
  filas: FilaDivisa[];
  actualizado: string;
}

export type EstadoMejoraReal =
  | { estado: 'sin-pob' }
  | { estado: 'sin-build' }
  | { estado: 'sin-item' }
  | { estado: 'no-equipable'; item: Item }
  | { estado: 'cargando'; item: Item; buildNombre: string }
  | { estado: 'error'; item: Item; buildNombre: string; mensaje: string }
  | { estado: 'listo'; item: Item; build: InfoBuildPob; buildNombre: string; huecos: ResumenHuecoMejora[] }
  /** Sin PoB2: comparación con las piezas guardadas con «Lo llevo puesto» (vacío si no hay ninguna). */
  | { estado: 'basica'; item: Item; huecos: ResumenHuecoMejora[] };

export type EstadoCrafteoReal =
  | { estado: 'sin-pob' }
  | { estado: 'sin-item' }
  | { estado: 'no-crafteable'; item: Item }
  | { estado: 'cargando'; item: Item }
  | { estado: 'error'; item: Item; mensaje: string }
  | { estado: 'listo'; item: Item; crafteo: EstadoCrafteo };

export interface EstadoStashReal {
  estado: 'reposo' | 'leyendo' | 'listo' | 'error';
  ligaTrade: string;
  cuentaPoe: string;
  progreso?: { leidos: number; total: number };
  totalListados?: number;
  leidos?: number;
  avisoLimite?: string;
  valoracion?: ValoracionStash;
  historico: EntradaHistoricoStash[];
  actualizado?: string;
  error?: string;
}

export interface EstadoMapaReal {
  item: Item | null;
  hora?: string;
  mapa: InfoMapa | null;
  evaluacion: EvaluacionMapa | null;
  mapasPeligro: string[];
}

export interface EstadoTradeReal {
  item: Item | null;
  itemTexto: string;
  ajustes: AjustesTrade;
  cargandoStats: boolean;
  filtros: Filtro[];
  busqueda: EstadoBusquedaTrade;
  enlaceWeb?: string;
  divisas?: Divisas;
}

export interface CallbacksPrincipal {
  alCambiarItem: (item: ItemVistaReal | null) => void;
  alCambiarHistorial: (lista: EntradaHistorial[]) => void;
  alCambiarDivisas: (tasas: TasasDivisasReales) => void;
  alCambiarLiga: (liga: string) => void;
  alCambiarEstadoPob?: (estado: EstadoPob, buildPob: string, infoBuild?: InfoBuildPob) => void;
  alCambiarMejora?: (mejora: EstadoMejoraReal) => void;
  alCambiarCrafteo?: (crafteo: EstadoCrafteoReal) => void;
  alCambiarStash?: (stash: EstadoStashReal) => void;
  alCambiarMapa?: (mapa: EstadoMapaReal) => void;
  alCambiarTrade?: (trade: EstadoTradeReal) => void;
}

export interface ControladorPrincipal {
  obtenerHistorial: () => EntradaHistorial[];
  seleccionarEntradaHistorial: (indice: number) => void;
  revalorarActual: () => Promise<void>;
  abrirUrl: (url: string) => void;
  obtenerIcono: (item: Pick<Item, 'rareza' | 'nombre' | 'base'> & { icono?: string }) => string | undefined;
  obtenerNinja: () => Ninja | undefined;
  asegurarPreciosCrafteo: () => Promise<void>;
  /** Vacía Crafteo (el item sigue en el resto de vistas). */
  limpiarCrafteo: () => void;
  /** Bases incluidas en la app, para el selector de Crafteo. */
  listarBases: () => Promise<BasePob[]>;
  versionBases: () => Promise<string>;
  /** Trabaja en Crafteo con una base elegida a mano (texto de item Normal) en vez de con el item copiado. */
  usarBase: (texto: string) => void;
  seleccionarBuildPob: (ruta: string) => Promise<void>;
  recargarEstadoPob: () => Promise<EstadoPob>;
  guardarCuentaPoe: (cuenta: string) => void;
  actualizarStash: (cuentaOverride?: string) => Promise<void>;
  guardarMapasPeligro: (ids: string[]) => void;
  actualizarAjusteTrade: (parcial: Partial<AjustesTradeEditable>) => void;
  alternarFiltroTrade: (indice: number, activo: boolean) => void;
  actualizarMinFiltroTrade: (indice: number, valorTexto: string) => Filtro | undefined;
  actualizarMaxFiltroTrade: (indice: number, valorTexto: string) => Filtro | undefined;
  buscarEnTrade: () => Promise<void>;
  buscarHistorialEnTrade: (indice: number) => Promise<void>;
  buscarHecho: (objetivo: Item) => Promise<{ precio?: number; total: number; enlace: string; sinReconocer: number }>;
}

const RAREZA_CSS: Record<Rareza, RarezaCss> = {
  Normal: 'normal',
  Magic: 'magic',
  Rare: 'rare',
  Unique: 'unique',
  Currency: 'currency',
  Gem: 'gem',
  Otra: 'normal',
};

const RAREZA_ES: Record<Rareza, string> = {
  Normal: 'Normal',
  Magic: 'Mágico',
  Rare: 'Raro',
  Unique: 'Único',
  Currency: 'Divisa',
  Gem: 'Gema',
  Otra: 'Objeto',
};

export function rarezaACss(r: Rareza): RarezaCss {
  return RAREZA_CSS[r] ?? 'normal';
}

function storageAjustesPorDefecto(): AlmacenamientoAjustes | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined;
}

/** Lee la liga guardada por el overlay en localStorage ("ajustes"). */
export function leerLigaOverlay(storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto()): string {
  if (!storage) return '';
  try {
    const raw = storage.getItem('ajustes');
    if (!raw) return '';
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return '';
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.ligaNinja === 'string' && rec.ligaNinja.trim()) return rec.ligaNinja.trim();
    if (typeof rec.ligaTrade === 'string' && rec.ligaTrade.trim()) return rec.ligaTrade.trim();
    return '';
  } catch {
    return '';
  }
}

/** Lee la liga del trade oficial guardada en localStorage ("ajustes").ligaTrade (con respaldo en ligaNinja). */
export function leerLigaTradeOverlay(storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto()): string {
  if (!storage) return '';
  try {
    const raw = storage.getItem('ajustes');
    if (!raw) return '';
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return '';
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.ligaTrade === 'string' && rec.ligaTrade.trim()) return rec.ligaTrade.trim();
    if (typeof rec.ligaNinja === 'string' && rec.ligaNinja.trim()) return rec.ligaNinja.trim();
    return '';
  } catch {
    return '';
  }
}

/** Lee la cuenta de PoE2 ("Nombre#1234") guardada en localStorage ("ajustes").cuentaPoe. */
export function leerCuentaPoeOverlay(storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto()): string {
  if (!storage) return '';
  try {
    const raw = storage.getItem('ajustes');
    if (!raw) return '';
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return '';
    const rec = parsed as Record<string, unknown>;
    return typeof rec.cuentaPoe === 'string' ? rec.cuentaPoe : '';
  } catch {
    return '';
  }
}

/** Guarda solo la clave `cuentaPoe` dentro del objeto JSON de localStorage ("ajustes"). */
export function guardarCuentaPoeOverlay(
  cuenta: string,
  storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto(),
): void {
  if (!storage) return;
  try {
    const raw = storage.getItem('ajustes');
    let obj: Record<string, unknown> = {};
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    }
    obj.cuentaPoe = cuenta.trim();
    storage.setItem('ajustes', JSON.stringify(obj));
  } catch {
    // Ignorar errores de cuota o JSON en localStorage.
  }
}

/** Lee la ruta de build de PoB2 guardada en localStorage ("ajustes").buildPob. */
export function leerBuildPobOverlay(): string {
  try {
    const raw = localStorage.getItem('ajustes');
    if (!raw) return '';
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return '';
    const rec = parsed as Record<string, unknown>;
    return typeof rec.buildPob === 'string' ? rec.buildPob : '';
  } catch {
    return '';
  }
}

/** Guarda solo la clave `buildPob` dentro del objeto JSON de localStorage ("ajustes"). */
export function guardarBuildPobOverlay(ruta: string): void {
  try {
    const raw = localStorage.getItem('ajustes');
    let obj: Record<string, unknown> = {};
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    }
    obj.buildPob = ruta;
    localStorage.setItem('ajustes', JSON.stringify(obj));
  } catch {
    // Ignorar errores de cuota o JSON en localStorage.
  }
}

/** Lee los ids de mods de mapa a evitar guardados en localStorage ("ajustes").mapasPeligro. */
export function leerMapasPeligroOverlay(
  storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto(),
): string[] {
  if (!storage) return normalizarMapasPeligro(undefined);
  try {
    const raw = storage.getItem('ajustes');
    if (!raw) return normalizarMapasPeligro(undefined);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return normalizarMapasPeligro(undefined);
    return normalizarMapasPeligro((parsed as Record<string, unknown>).mapasPeligro);
  } catch {
    return normalizarMapasPeligro(undefined);
  }
}

/** Guarda solo la clave `mapasPeligro` dentro del objeto JSON de localStorage ("ajustes"). */
export function guardarMapasPeligroOverlay(
  ids: readonly string[],
  storage: AlmacenamientoAjustes | undefined = storageAjustesPorDefecto(),
): void {
  if (!storage) return;
  try {
    const raw = storage.getItem('ajustes');
    let obj: Record<string, unknown> = {};
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    }
    obj.mapasPeligro = normalizarMapasPeligro(ids);
    storage.setItem('ajustes', JSON.stringify(obj));
  } catch {
    // Ignorar errores de cuota o JSON en localStorage.
  }
}

export function nombreBuildDesdeRuta(ruta: string, builds?: BuildPob[]): string {
  if (!ruta) return '';
  const encontrada = builds?.find((b) => b.ruta === ruta);
  if (encontrada) return encontrada.nombre;
  return ruta.split(/[/\\]/).pop()?.replace(/\.xml$/i, '') ?? ruta;
}

export function abrirUrlExterna(url: string): void {
  if (!url) return;
  if (esTauri) {
    void invoke('abrir_url', { url });
  } else {
    window.open(url, '_blank');
  }
}

const normTexto = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const ES_META_FINAL = /^(Corrupted|Unidentified|Mirrored|Split|Unmodifiable|Sanctified|Foil Unique|Note:|Sockets:|Place into|Right click|Shift click|Can only be|Can be|Travel to)/i;

const PARECE_MOD_SIN_NUMERO = /\b(cannot be (frozen|ignited|shocked|chilled|poisoned|bleeding|blinded|stunned|slowed|evaded|cursed|pinned|electrocuted|maimed|hindered)|can't be evaded|immune to|grants skill|supported by|socketed (gems|skills)|energy shield|maximum life|maximum mana|elemental resistance|chaos resistance|fire resistance|cold resistance|lightning resistance|attack speed|cast speed|movement speed|critical strike|critical hit|flasks? can be|physical damage|elemental damage|chaos damage|fire damage|cold damage|lightning damage|damage can (ignite|chill|freeze|shock|poison|bleed)|deal no |hits? (always|cannot|can't)|instead of mana|instead of life|increased |reduced |more damage|less damage|gain .* on kill|recover .* on kill|leech|ailments?|projectiles? (pierce|fork|chain|split|return))\b/i;

function limpiarLineaAmb(s: string): string {
  return s
    .replace(/<[^>]+>\{([^}]*)\}/g, '$1')
    .replace(/^["“”']+|["“”']+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function pareceModConocido(linea: string): boolean {
  if (/\d/.test(linea)) return true;
  if (/\s*\((implicit|enchant|rune|fractured|desecrated|crafted)\)$/i.test(linea)) return true;
  if (/^[+-]/.test(linea)) return true;
  if (linea.includes(': ')) return true;
  return PARECE_MOD_SIN_NUMERO.test(linea);
}

/** Busca el icono de una divisa en el mapa de /api/trade2/data/static (iconos.ts) por id o nombre. */
export function iconoDivisaStatic(
  mapa: Map<string, IconoDivisa>,
  item: Pick<Item, 'rareza' | 'nombre' | 'base'>,
): string | undefined {
  if (item.rareza !== 'Currency' || mapa.size === 0) return undefined;
  const nombreNorm = item.nombre ? normTexto(item.nombre) : '';
  const baseNorm = item.base ? normTexto(item.base) : '';
  const directo = (nombreNorm ? mapa.get(nombreNorm) : undefined) ?? (baseNorm ? mapa.get(baseNorm) : undefined);
  if (directo) return urlIconoSegura(directo.url);
  for (const entrada of mapa.values()) {
    const t = normTexto(entrada.texto);
    if ((nombreNorm && t === nombreNorm) || (baseNorm && t === baseNorm)) {
      return urlIconoSegura(entrada.url);
    }
  }
  return undefined;
}

/** Resuelve el icono de un item en orden: poe.ninja -> iconos.ts (si es divisa) -> mapa estático opcional. */
export function resolverIconoItem(
  item: Pick<Item, 'rareza' | 'nombre' | 'base'>,
  ninja?: Pick<Ninja, 'icono'>,
  mapaIconos: Map<string, IconoDivisa> = iconosCargados(),
  iconosPrototipo?: Record<string, string>,
): string | undefined {
  const deNinja = ninja?.icono(item);
  if (deNinja) return deNinja;
  const deDivisa = iconoDivisaStatic(mapaIconos, item);
  if (deDivisa) return deDivisa;
  if (iconosPrototipo) {
    if (item.nombre && iconosPrototipo[item.nombre]) return iconosPrototipo[item.nombre];
    if (item.base && iconosPrototipo[item.base]) return iconosPrototipo[item.base];
  }
  // Raros, mágicos y normales: icono de su base (los únicos tienen arte propio, no el de la base).
  if (item.rareza === 'Rare' || item.rareza === 'Magic' || item.rareza === 'Normal') return iconoBase(item.base, item.nombre);
  return undefined;
}

/**
 * Separa el texto de ambientación (flavourText) de los mods de un único:
 * 1) Si `ambientacionNinja` (de poe.ninja) coincide con una sección o líneas del item, se usa esa coincidencia.
 * 2) Si no hay dato de poe.ninja, detecta la última sección real del único cuando no contiene mods conocidos.
 */
export function extraerAmbientacion(
  item: Item,
  ambientacionNinja?: string,
): { ambientacion: string[]; mods: Mod[] } {
  if (item.rareza !== 'Unique') return { ambientacion: [], mods: item.mods };

  const texto = item.texto.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '').trim();
  const secciones = texto
    .split('\n--------')
    .map((s) => s.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((s) => s.length > 0);
  const idxNivel = secciones.findIndex((sec, i) => i > 0 && sec.some((l) => l.startsWith('Item Level:')));
  const posteriores = idxNivel >= 0 ? secciones.slice(idxNivel + 1) : secciones.slice(1);

  let ambientacion: string[] = [];
  const lineasExcluir = new Set<string>();

  if (ambientacionNinja && ambientacionNinja.trim()) {
    const ambCompleta = limpiarLineaAmb(ambientacionNinja);
    const ambLineas = new Set(
      ambientacionNinja
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(limpiarLineaAmb)
        .filter(Boolean),
    );

    for (let i = posteriores.length - 1; i >= 0; i--) {
      const sec = posteriores[i];
      if (sec.every((l) => ES_META_FINAL.test(l))) continue;
      const secUnida = limpiarLineaAmb(sec.join(' '));
      const coincideSeccion =
        (Boolean(ambCompleta) && secUnida === ambCompleta) ||
        (sec.length > 0 && sec.every((l) => ambLineas.has(limpiarLineaAmb(l))));
      if (coincideSeccion) {
        ambientacion = sec.slice();
        for (const l of sec) lineasExcluir.add(limpiarLineaAmb(l));
        break;
      }
    }

    const encontradaEnSeccion = ambientacion.length > 0;
    for (const m of item.mods) {
      const normM = limpiarLineaAmb(m.texto);
      if (!normM) continue;
      if (normM === ambCompleta || ambLineas.has(normM)) {
        lineasExcluir.add(normM);
        if (!encontradaEnSeccion) ambientacion.push(m.texto);
      }
    }
  }

  if (ambientacion.length === 0) {
    for (let i = posteriores.length - 1; i >= 0; i--) {
      const sec = posteriores[i];
      if (sec.every((l) => ES_META_FINAL.test(l))) continue;
      const tieneCabeceraAvanzada = sec.some((l) => /^\{.*\}$/.test(l));
      const entreComillas = /^["“]/.test(sec[0]);
      const sonMods = tieneCabeceraAvanzada || (!entreComillas && sec.some((l) => pareceModConocido(l)));
      if (!sonMods) {
        ambientacion = sec.slice();
        for (const l of sec) lineasExcluir.add(limpiarLineaAmb(l));
      }
      break;
    }
  }

  const mods = lineasExcluir.size
    ? item.mods.filter((m) => !lineasExcluir.has(limpiarLineaAmb(m.texto)))
    : item.mods;
  return { ambientacion, mods };
}

export function construirItemVista(
  item: Item,
  hora: string,
  estadoPrecio: ItemVistaReal['estadoPrecio'],
  precioTexto: string,
  precioDetalle: string,
  extra: Partial<Pick<ItemVistaReal, 'precioTotal' | 'enlaceNinja' | 'variantes' | 'confianza' | 'confCls' | 'iconoUrl'>> & {
    ambientacionNinja?: string;
  } = {},
): ItemVistaReal {
  const props: string[] = [];
  const cabecera = [RAREZA_ES[item.rareza], item.clase].filter(Boolean).join(' · ');
  if (cabecera) props.push(cabecera);
  const detalles: string[] = [];
  if (item.nivelItem !== undefined) detalles.push(`Nivel de objeto: ${item.nivelItem}`);
  if (item.cantidad !== undefined && item.cantidad > 1) detalles.push(`Cantidad: ${item.cantidad.toLocaleString('es-ES')}`);
  if (item.corrupto) detalles.push('Corrupto');
  if (item.sinIdentificar) detalles.push('Sin identificar');
  if (detalles.length) props.push(detalles.join(' · '));

  const propiedades = leerPropiedades(item.texto);
  const lineasPropiedades = formatearPropiedades(propiedades, item.texto);
  const { ambientacion, mods: modsReales } = extraerAmbientacion(item, extra.ambientacionNinja);
  const implicitos: string[] = [];
  const mods: ModVista[] = [];
  for (const m of modsReales) {
    if (m.tipo === 'implicit' || m.tipo === 'enchant' || m.tipo === 'rune') {
      implicitos.push(m.texto);
    } else {
      const kind: ModVista['kind'] =
        m.afijo === 'prefix' ? 'P' : m.afijo === 'suffix' ? 'S' : item.rareza === 'Unique' ? 'U' : 'E';
      mods.push({ text: m.texto, tier: m.tier, kind });
    }
  }

  return {
    esReal: true,
    hora,
    nombre: item.nombre || item.base || 'Item',
    base: item.base || item.clase || '',
    clase: item.clase,
    rareza: item.rareza,
    rarityCss: rarezaACss(item.rareza),
    ilvl: item.nivelItem,
    cantidad: item.cantidad,
    corrupto: item.corrupto,
    sinIdentificar: item.sinIdentificar,
    props,
    propiedades,
    lineasPropiedades,
    implicitos,
    mods,
    ambientacion,
    iconoUrl: extra.iconoUrl,
    texto: item.texto,
    estadoPrecio,
    precioTexto,
    precioDetalle,
    precioTotal: extra.precioTotal,
    enlaceNinja: extra.enlaceNinja,
    variantes: extra.variantes,
    confianza: extra.confianza ?? 'poe.ninja',
    confCls: extra.confCls ?? 'tag',
  };
}

function resumirValoracion(item: Item, v: Valoracion, ninja: Ninja): {
  estadoPrecio: ItemVistaReal['estadoPrecio'];
  precioTexto: string;
  precioDetalle: string;
  precioGuardar?: string;
  precioTotal?: string;
  enlaceNinja?: string;
  variantes?: Array<{ etiqueta: string; precio: string }>;
  confianza: string;
  confCls: string;
} {
  const fmt = (val: number) => ninja.divisas.formatear(val);
  switch (v.tipo) {
    case 'exchange': {
      const precio = fmt(v.precio.valor);
      return {
        estadoPrecio: 'listo',
        precioTexto: precio,
        precioDetalle: `${v.precio.tipo} · poe.ninja`,
        precioGuardar: precio,
        precioTotal: v.total && item.cantidad ? `Pila de ${item.cantidad.toLocaleString('es-ES')}: ${fmt(v.total)}` : undefined,
        enlaceNinja: v.precio.enlace,
        confianza: 'poe.ninja',
        confCls: 'tag tag-good',
      };
    }
    case 'unico': {
      const [principal, ...otras] = v.variantes;
      const precio = fmt(principal.valor);
      return {
        estadoPrecio: 'listo',
        precioTexto: precio,
        precioDetalle: `${principal.variante ?? 'variante más habitual'} · ${principal.ofertas ?? '?'} ofertas · poe.ninja`,
        precioGuardar: precio,
        enlaceNinja: principal.enlace,
        variantes: otras.slice(0, 4).map((o) => ({
          etiqueta: o.variante ?? o.base ?? 'Otra variante',
          precio: fmt(o.valor),
        })),
        confianza: 'poe.ninja',
        confCls: 'tag tag-good',
      };
    }
    case 'trade': {
      const texto = item.rareza === 'Rare'
        ? 'Sin consultar en el trade'
        : 'Precio en el trade oficial';
      return {
        estadoPrecio: 'trade-raro',
        precioTexto: texto,
        precioDetalle: 'Pulsa «Buscar» para consultar ofertas comparables en el trade oficial.',
        confianza: 'Trade oficial',
        confCls: 'tag tag-warn',
      };
    }
    case 'sin-precio':
      return {
        estadoPrecio: 'sin-precio',
        precioTexto: 'Sin precio',
        precioDetalle: v.motivo,
        confianza: 'Sin datos',
        confCls: 'tag',
      };
  }
}

function extraerCambio(ninja: Ninja, nombre: string): { delta: string; dir: 'good' | 'bad' | 'muted' } {
  const serie = ninja.buscarExchange(nombre)?.serie;
  if (!serie) return { delta: '—', dir: 'muted' };
  const dir = serie.cambio > 0.05 ? 'good' : serie.cambio < -0.05 ? 'bad' : 'muted';
  return { delta: formatearCambio(serie.cambio), dir };
}

function construirTasasDivisas(ninja: Ninja): TasasDivisasReales {
  const tasas = ninja.divisas.tasas;
  let divAEx: number | undefined;
  let divAChaos: number | undefined;

  if (ninja.divisas.primaria === 'divine') {
    divAEx = tasas.get('exalted');
    divAChaos = tasas.get('chaos');
  } else {
    const divTasa = tasas.get('divine');
    const exTasa = tasas.get('exalted');
    const chTasa = tasas.get('chaos');
    if (divTasa && exTasa) divAEx = exTasa / divTasa;
    if (divTasa && chTasa) divAChaos = chTasa / divTasa;
  }

  if (!divAEx) {
    const ex = ninja.buscarExchange('Exalted Orb');
    if (ex && ex.valor > 0 && ninja.divisas.primaria === 'divine') divAEx = 1 / ex.valor;
  }
  if (!divAChaos) {
    const ch = ninja.buscarExchange('Chaos Orb');
    if (ch && ch.valor > 0 && ninja.divisas.primaria === 'divine') divAChaos = 1 / ch.valor;
  }

  const filas: FilaDivisa[] = [];
  if (divAEx && Number.isFinite(divAEx)) {
    const c = extraerCambio(ninja, 'Exalted Orb');
    filas.push({
      from: 'Divine Orb',
      to: 'Exalted Orb',
      label: `1 div = ${redondear(divAEx)} ex`,
      sub: 'Exalted Orb',
      delta: c.delta,
      dir: c.dir,
    });
  }
  if (divAChaos && Number.isFinite(divAChaos)) {
    const c = extraerCambio(ninja, 'Chaos Orb');
    filas.push({
      from: 'Divine Orb',
      to: 'Chaos Orb',
      label: `1 div = ${redondear(divAChaos)} chaos`,
      sub: 'Chaos Orb',
      delta: c.delta,
      dir: c.dir,
    });
  }
  const mirror = ninja.buscarExchange('Mirror of Kalandra');
  if (mirror && mirror.valor > 0 && ninja.divisas.primaria === 'divine') {
    const c = extraerCambio(ninja, 'Mirror of Kalandra');
    filas.push({
      from: 'Mirror of Kalandra',
      to: 'Divine Orb',
      label: `1 mirror = ${redondear(mirror.valor)} div`,
      sub: 'Referencia liga',
      delta: c.delta,
      dir: c.dir,
    });
  }

  return {
    liga: ninja.liga,
    divAEx,
    divAChaos,
    filas,
    actualizado: `poe.ninja · ${formatearHora()}`,
  };
}

/**
 * Inicializa la conexión real con Tauri (eventos, poe.ninja y persistencia de historial).
 * No debe llamarse fuera de Tauri (`esTauri === false`).
 */
export async function iniciarDatosReales(cb: CallbacksPrincipal): Promise<ControladorPrincipal> {
  let liga = leerLigaOverlay();
  let ligaTrade = leerLigaTradeOverlay() || liga;
  let cuentaPoe = leerCuentaPoeOverlay();
  let mapasPeligro = leerMapasPeligroOverlay();
  let ninja: Ninja | undefined;
  let historial = cargarHistorial();
  let itemActual: { item: Item; hora: string } | null = null;
  let ultimoMapa: { item: Item; hora: string } | null = null;
  let secuencia = 0;

  let estadoPob: EstadoPob = { instalado: false, builds: [] };
  let estadoPobCargado = false;
  let buildPob = leerBuildPobOverlay();
  let infoBuild: InfoBuildPob | undefined;
  let seqMejora = 0;
  let seqCrafteo = 0;
  /** Item quitado de Crafteo con «Limpiar»: no se recalcula hasta copiar otro. */
  let crafteoLimpiado: unknown = null;
  /** Base elegida a mano; manda en Crafteo hasta que se copia otro item. */
  let baseElegida: Item | null = null;
  let crafteoActual: EstadoCrafteoReal = { estado: 'sin-item' };
  let estadoStash: EstadoStashReal = {
    estado: 'reposo',
    ligaTrade,
    cuentaPoe,
    historico: obtenerHistoricoLiga(ligaTrade),
  };

  let ajustesTrade: AjustesTrade = leerAjustesTrade();
  let trade: Trade | undefined;
  let filtrosTrade: Filtro[] = [];
  let cargandoStatsTrade = false;
  let busquedaTrade: EstadoBusquedaTrade = null;
  let seqTrade = 0;
  let seqBusquedaTrade = 0;
  let promesaStatsActual: Promise<void> | null = null;

  function calcularEnlaceWebTrade(): string | undefined {
    if (!itemActual || !trade) return undefined;
    try {
      return trade.enlaceWeb(trade.consulta(itemActual.item, filtrosTrade, ajustesTrade));
    } catch {
      return undefined;
    }
  }

  function notificarTrade(): void {
    cb.alCambiarTrade?.({
      item: itemActual?.item ?? null,
      itemTexto: itemActual?.item.texto ?? '',
      ajustes: { ...ajustesTrade },
      cargandoStats: cargandoStatsTrade,
      filtros: filtrosTrade,
      busqueda: busquedaTrade,
      enlaceWeb: calcularEnlaceWebTrade(),
      divisas: ninja?.divisas,
    });
  }

  async function asegurarTrade(): Promise<Trade> {
    const guardada = leerLigaTradeOverlay();
    if (guardada && guardada !== ligaTrade) {
      ligaTrade = guardada;
      ajustesTrade = { ...ajustesTrade, ligaTrade };
    }
    let ligaElegida = ajustesTrade.ligaTrade || ligaTrade || liga;
    if (!ligaElegida) {
      try {
        const ligasT = await Trade.ligas(peticion);
        const mismo = ligasT.find((l) => l.id === liga || l.text === liga);
        const normal = ligasT.find((l) => !/Hardcore|HC|SSF|Standard/i.test(l.id));
        ligaElegida = (mismo ?? normal ?? ligasT[0])?.id ?? liga ?? 'Standard';
      } catch {
        ligaElegida = liga || 'Standard';
      }
      ligaTrade = ligaElegida;
      ajustesTrade = { ...ajustesTrade, ligaTrade: ligaElegida };
    }
    if (!trade || trade.liga !== ligaElegida) {
      trade = new Trade(peticion, ligaElegida);
    }
    return trade;
  }

  function prepararFiltrosTrade(item: Item): Promise<void> {
    const mio = ++seqTrade;
    seqBusquedaTrade++;
    filtrosTrade = [];
    busquedaTrade = null;
    cargandoStatsTrade = true;
    notificarTrade();
    const tarea = (async () => {
      try {
        const t = await asegurarTrade();
        await t.cargarStats();
        if (mio !== seqTrade || itemActual?.item.texto !== item.texto) return;
        filtrosTrade = crearFiltrosItem(t, item, ajustesTrade);
        cargandoStatsTrade = false;
        notificarTrade();
      } catch (e) {
        if (mio !== seqTrade || itemActual?.item.texto !== item.texto) return;
        filtrosTrade = [];
        cargandoStatsTrade = false;
        if (busquedaTrade !== 'buscando') {
          busquedaTrade = { error: String(e) };
        }
        notificarTrade();
      }
    })();
    promesaStatsActual = tarea;
    return tarea;
  }

  function actualizarAjusteTrade(parcial: Partial<AjustesTradeEditable>): void {
    guardarAjustesTrade(parcial);
    const modoAnterior = ajustesTrade.modoPrecio;
    const leido = leerAjustesTrade();
    ajustesTrade = {
      ...leido,
      ligaTrade: leido.ligaTrade || ajustesTrade.ligaTrade,
    };
    if (parcial.modoPrecio && ajustesTrade.modoPrecio !== modoAnterior) {
      aplicarModo(filtrosTrade, ajustesTrade.modoPrecio);
    }
    notificarTrade();
  }

  function alternarFiltroTrade(indice: number, activo: boolean): void {
    const f = filtrosTrade[indice];
    if (!f) return;
    f.activo = activo;
    notificarTrade();
  }

  function actualizarMinFiltroTrade(indice: number, valorTexto: string): Filtro | undefined {
    const f = filtrosTrade[indice];
    if (!f) return undefined;
    f.min = parsearLimite(valorTexto);
    f.editado = f.min !== minimoSegunModo(f, ajustesTrade.modoPrecio);
    return f;
  }

  function actualizarMaxFiltroTrade(indice: number, valorTexto: string): Filtro | undefined {
    const f = filtrosTrade[indice];
    if (!f) return undefined;
    f.max = parsearLimite(valorTexto);
    return f;
  }

  async function buscarEnTrade(): Promise<void> {
    if (!itemActual) return;
    if (busquedaTrade === 'buscando') return;
    const objetivo = itemActual.item;
    const mio = ++seqBusquedaTrade;
    busquedaTrade = 'buscando';
    notificarTrade();
    try {
      if (promesaStatsActual) {
        await promesaStatsActual;
      }
      if (mio !== seqBusquedaTrade || itemActual?.item.texto !== objetivo.texto) return;
      const [n, t] = await Promise.all([asegurarNinja(), asegurarTrade()]);
      await Promise.all([n.cargarDivisas(), cargarIconos(peticion), t.cargarStats()]);
      if (mio !== seqBusquedaTrade || itemActual?.item.texto !== objetivo.texto) return;
      if (filtrosTrade.length === 0 && (objetivo.mods.length > 0 || cargandoStatsTrade)) {
        filtrosTrade = crearFiltrosItem(t, objetivo, ajustesTrade);
        cargandoStatsTrade = false;
      }
      const res: ResultadoTrade = await t.buscar(t.consulta(objetivo, filtrosTrade, ajustesTrade));
      if (mio !== seqBusquedaTrade || itemActual?.item.texto !== objetivo.texto) return;
      busquedaTrade = res;
      const resumen = resumirOfertas(res.ofertas, n.divisas);
      if (
        resumen.estimado !== undefined &&
        (objetivo.rareza === 'Rare' || objetivo.rareza === 'Magic' || objetivo.rareza === 'Normal')
      ) {
        const precioFmt = n.divisas.formatear(resumen.estimado);
        historial = actualizarPrecioHistorial(historial, objetivo.texto, precioFmt);
        guardarHistorial(historial);
        cb.alCambiarHistorial(historial);
      }
      notificarTrade();
    } catch (e) {
      if (mio !== seqBusquedaTrade || itemActual?.item.texto !== objetivo.texto) return;
      busquedaTrade = { error: String(e) };
      notificarTrade();
    }
  }

  /** Cuánto cuesta comprar hecho el objetivo del planificador: una sola búsqueda por pulsación. */
  async function buscarHecho(objetivo: Item): Promise<{ precio?: number; total: number; enlace: string; sinReconocer: number }> {
    const [n, t] = await Promise.all([asegurarNinja(), asegurarTrade()]);
    await Promise.all([n.cargarDivisas(), t.cargarStats()]);
    // Sin tolerancia: los mínimos son ya la peor tirada que el plan da por buena.
    const filtros = crearFiltrosItem(t, objetivo, { tolerancia: 0, modoPrecio: 'rapido' });
    const res = await t.buscar(t.consulta(objetivo, filtros, { ...ajustesTrade, mismaBase: true }));
    return {
      precio: resumirOfertas(res.ofertas, n.divisas).estimado,
      total: res.total,
      enlace: res.enlace,
      sinReconocer: filtros.filter((f) => !f.propiedad && f.mod.tipo === 'explicit' && !f.statId).length,
    };
  }

  async function buscarHistorialEnTrade(indice: number): Promise<void> {
    const entrada = historial[indice];
    if (!entrada) return;
    seleccionarEntradaHistorial(indice);
    await buscarEnTrade();
  }

  function notificarStash(estado: EstadoStashReal): void {
    estadoStash = estado;
    cb.alCambiarStash?.(estado);
  }

  function notificarMapa(): void {
    if (!ultimoMapa) {
      cb.alCambiarMapa?.({
        item: null,
        mapa: null,
        evaluacion: null,
        mapasPeligro: [...mapasPeligro],
      });
      return;
    }
    const mapa = leerMapa(ultimoMapa.item);
    const evaluacion = evaluarMapa(mapa, PATRONES_MAPA_DEFECTO, mapasPeligro);
    cb.alCambiarMapa?.({
      item: ultimoMapa.item,
      hora: ultimoMapa.hora,
      mapa,
      evaluacion,
      mapasPeligro: [...mapasPeligro],
    });
  }

  function guardarMapasPeligro(ids: string[]): void {
    const normalizados = normalizarMapasPeligro(ids);
    guardarMapasPeligroOverlay(normalizados);
    mapasPeligro = normalizados;
    notificarMapa();
  }

  function buscarUltimoMapaEnHistorial(): { item: Item; hora: string } | null {
    for (const entrada of historial) {
      const parsed = parsearItem(entrada.texto);
      if (parsed && esMapa(parsed)) return { item: parsed, hora: entrada.hora };
    }
    return null;
  }

  function guardarCuentaPoe(cuenta: string): void {
    const limpia = cuenta.trim();
    guardarCuentaPoeOverlay(limpia);
    cuentaPoe = limpia;
    notificarStash({ ...estadoStash, cuentaPoe });
  }

  async function actualizarStash(cuentaOverride?: string): Promise<void> {
    if (estadoStash.estado === 'leyendo') return;
    if (cuentaOverride !== undefined) {
      const limpia = cuentaOverride.trim();
      guardarCuentaPoeOverlay(limpia);
      cuentaPoe = limpia;
    }
    const ligaActual = leerLigaTradeOverlay() || ligaTrade || liga;
    if (ligaActual) ligaTrade = ligaActual;

    if (!cuentaPoe) {
      notificarStash({
        ...estadoStash,
        estado: 'error',
        ligaTrade,
        cuentaPoe,
        progreso: undefined,
        historico: obtenerHistoricoLiga(ligaTrade),
        error: 'Introduce tu cuenta de Path of Exile 2 (Nombre#1234).',
      });
      return;
    }

    notificarStash({
      ...estadoStash,
      estado: 'leyendo',
      ligaTrade,
      cuentaPoe,
      progreso: { leidos: 0, total: 0 },
      error: undefined,
    });

    try {
      const n = await asegurarNinja();
      await n.cargarDivisas();
      if (!ligaTrade) {
        const ligasT = await Trade.ligas(peticion);
        ligaTrade = ligasT[0]?.id || n.liga || 'Standard';
      }

      const res = await leerListados(peticion, ligaTrade, cuentaPoe, (leidos, total) => {
        notificarStash({
          ...estadoStash,
          estado: 'leyendo',
          ligaTrade,
          cuentaPoe,
          progreso: { leidos, total },
          error: undefined,
        });
      });

      const valoracion = valorarStash(res.items, n.divisas);
      const historico = registrarHistoricoLiga(ligaTrade, valoracion.total);
      notificarStash({
        estado: 'listo',
        ligaTrade,
        cuentaPoe,
        totalListados: res.total,
        leidos: res.leidos,
        avisoLimite: res.aviso,
        valoracion,
        historico,
        actualizado: formatearHora(),
      });
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      notificarStash({
        ...estadoStash,
        estado: 'error',
        ligaTrade,
        cuentaPoe,
        progreso: undefined,
        historico: obtenerHistoricoLiga(ligaTrade),
        error: mensaje,
      });
    }
  }

  function notificarMejora(estado: EstadoMejoraReal): void {
    cb.alCambiarMejora?.(estado);
  }

  function notificarCrafteo(estado: EstadoCrafteoReal): void {
    crafteoActual = estado;
    cb.alCambiarCrafteo?.(estado);
  }

  async function asegurarPreciosCrafteo(): Promise<void> {
    try {
      const n = await asegurarNinja();
      await n.cargarExchange();
      if (crafteoActual.estado === 'listo') {
        cb.alCambiarCrafteo?.(crafteoActual);
      }
    } catch {
      // Silencioso: sin precios de exchange, Crafteo muestra igualmente intentos esperados.
    }
  }

  function limpiarCrafteo(): void {
    seqCrafteo++;
    crafteoLimpiado = itemActual;
    baseElegida = null;
    notificarCrafteo({ estado: 'sin-item' });
  }

  function usarBase(texto: string): void {
    const item = parsearItem(texto);
    if (!item) return;
    baseElegida = item;
    void calcularCrafteoActual();
  }

  async function calcularCrafteoActual(): Promise<void> {
    const mio = ++seqCrafteo;
    // Base elegida a mano: con los datos incluidos, sin PoB2.
    if (baseElegida) {
      const it = baseElegida;
      const mods = await modsDeBase(it);
      if (mio !== seqCrafteo) return;
      if (!mods) {
        notificarCrafteo({ estado: 'error', item: it, mensaje: 'Esa base no está en los datos de la app.' });
        return;
      }
      notificarCrafteo({ estado: 'listo', item: it, crafteo: analizarCrafteo(it, mods) });
      void asegurarPreciosCrafteo();
      return;
    }
    if (estadoPobCargado && !estadoPob.instalado) {
      notificarCrafteo({ estado: 'sin-pob' });
      return;
    }
    if (!itemActual || itemActual === crafteoLimpiado) {
      notificarCrafteo({ estado: 'sin-item' });
      return;
    }
    const it = itemActual.item;
    if (!esCrafteable(it)) {
      notificarCrafteo({ estado: 'no-crafteable', item: it });
      return;
    }
    notificarCrafteo({ estado: 'cargando', item: it });
    try {
      const resp = await invoke<RespuestaModsPob>('pob_mods', { texto: it.texto });
      if (mio !== seqCrafteo) return;
      const estado = analizarCrafteo(it, resp);
      notificarCrafteo({ estado: 'listo', item: it, crafteo: estado });
      void asegurarPreciosCrafteo();
    } catch (e) {
      if (mio !== seqCrafteo) return;
      notificarCrafteo({ estado: 'error', item: it, mensaje: String(e) });
    }
  }

  async function calcularMejoraActual(): Promise<void> {
    const mio = ++seqMejora;
    // Sin PoB2 instalado o sin build elegida: comparación básica con el equipo guardado a mano.
    if (!buildPob || (estadoPobCargado && !estadoPob.instalado)) {
      if (!itemActual) {
        notificarMejora({ estado: 'sin-item' });
        return;
      }
      const it = itemActual.item;
      if (!esEquipableParaPob(it)) {
        notificarMejora({ estado: 'no-equipable', item: it });
        return;
      }
      if (huecosPosibles(it).length) {
        notificarMejora({ estado: 'basica', item: it, huecos: compararBasica(it, leerEquipado()) });
        return;
      }
    }
    if (estadoPobCargado && !estadoPob.instalado) {
      notificarMejora({ estado: 'sin-pob' });
      return;
    }
    if (!buildPob) {
      notificarMejora({ estado: 'sin-build' });
      return;
    }
    if (!itemActual) {
      notificarMejora({ estado: 'sin-item' });
      return;
    }
    const it = itemActual.item;
    if (!esEquipableParaPob(it)) {
      notificarMejora({ estado: 'no-equipable', item: it });
      return;
    }
    const buildNombre = infoBuild?.nombre || nombreBuildDesdeRuta(buildPob, estadoPob.builds);
    notificarMejora({ estado: 'cargando', item: it, buildNombre });
    try {
      const resp = await invoke<RespuestaDeltaPob>('pob_delta', { build: buildPob, texto: it.texto });
      if (mio !== seqMejora) return;
      infoBuild = resp.build;
      cb.alCambiarEstadoPob?.(estadoPob, buildPob, infoBuild);
      notificarMejora({
        estado: 'listo',
        item: it,
        build: resp.build,
        buildNombre: resp.build.nombre || buildNombre,
        huecos: resumirMejora(resp),
      });
    } catch (e) {
      if (mio !== seqMejora) return;
      notificarMejora({ estado: 'error', item: it, buildNombre, mensaje: String(e) });
    }
  }

  async function recargarEstadoPob(): Promise<EstadoPob> {
    try {
      estadoPob = await invoke<EstadoPob>('pob_estado');
    } catch {
      estadoPob = { instalado: false, builds: [] };
    }
    estadoPobCargado = true;
    cb.alCambiarEstadoPob?.(estadoPob, buildPob, infoBuild);
    void calcularMejoraActual();
    void calcularCrafteoActual();
    return estadoPob;
  }

  async function seleccionarBuildPob(ruta: string): Promise<void> {
    guardarBuildPobOverlay(ruta);
    buildPob = ruta;
    infoBuild = undefined;
    cb.alCambiarEstadoPob?.(estadoPob, buildPob, infoBuild);
    if (ruta && itemActual && esEquipableParaPob(itemActual.item)) {
      void calcularMejoraActual();
      return;
    }
    void calcularMejoraActual();
    if (ruta && estadoPob.instalado) {
      try {
        const res = await invoke<RespuestaBuildPob>('pob_build', { build: ruta });
        if (buildPob === ruta) {
          infoBuild = res.build;
          cb.alCambiarEstadoPob?.(estadoPob, buildPob, infoBuild);
        }
      } catch {
        // Silencioso: si falla la build, el error saldrá al evaluar el próximo item.
      }
    }
  }

  async function asegurarNinja(): Promise<Ninja> {
    const ligaGuardada = leerLigaOverlay();
    if (ligaGuardada && ligaGuardada !== liga) {
      liga = ligaGuardada;
      ninja = undefined;
      cb.alCambiarLiga(liga);
    }
    if (!liga) {
      const ligas = await Ninja.ligas(peticion);
      liga = ligas[0]?.name ?? 'Standard';
      cb.alCambiarLiga(liga);
      if (!ligaTrade) {
        ligaTrade = liga;
        notificarStash({
          ...estadoStash,
          ligaTrade,
          historico: obtenerHistoricoLiga(ligaTrade),
        });
      }
    }
    if (!ninja || ninja.liga !== liga) {
      ninja = new Ninja(peticion, liga);
    }
    return ninja;
  }

  async function refrescarDivisas(): Promise<void> {
    try {
      const n = await asegurarNinja();
      await n.cargarDivisas();
      cb.alCambiarDivisas(construirTasasDivisas(n));
      if (historial.length > 0) cb.alCambiarHistorial(historial);
      notificarTrade();
    } catch (e) {
      console.warn('No se pudieron cargar las divisas de poe.ninja:', e);
    }
  }

  async function valorarYNotificar(item: Item, hora: string): Promise<void> {
    const mio = ++secuencia;
    itemActual = { item, hora };
    baseElegida = null;
    const iconoInicial = resolverIconoItem(item, ninja, iconosCargados());
    cb.alCambiarItem(
      construirItemVista(item, hora, 'cargando', 'Buscando precio…', 'Consultando poe.ninja…', {
        iconoUrl: iconoInicial,
        ambientacionNinja: ninja?.ambientacion(item),
      }),
    );
    try {
      const n = await asegurarNinja();
      const v = await valorar(item, n);
      if (item.rareza === 'Currency' && !n.icono(item)) {
        await cargarIconos(peticion);
      }
      if (mio !== secuencia) return;
      const r = resumirValoracion(item, v, n);
      const iconoUrl = resolverIconoItem(item, n, iconosCargados());
      let historialCambiado = false;
      if (r.precioGuardar) {
        historial = actualizarPrecioHistorial(historial, item.texto, r.precioGuardar);
        historialCambiado = true;
      }
      if (iconoUrl) {
        historial = actualizarIconoHistorial(historial, item.texto, iconoUrl);
        historialCambiado = true;
      }
      if (historialCambiado) {
        guardarHistorial(historial);
        cb.alCambiarHistorial(historial);
      }
      cb.alCambiarItem(
        construirItemVista(item, hora, r.estadoPrecio, r.precioTexto, r.precioDetalle, {
          precioTotal: r.precioTotal,
          enlaceNinja: r.enlaceNinja,
          variantes: r.variantes,
          confianza: r.confianza,
          confCls: r.confCls,
          iconoUrl,
          ambientacionNinja: n.ambientacion(item),
        }),
      );
    } catch (e) {
      if (mio !== secuencia) return;
      cb.alCambiarItem(
        construirItemVista(item, hora, 'error', 'Error al valorar', String(e), {
          confianza: 'Error',
          confCls: 'tag tag-bad',
          iconoUrl: resolverIconoItem(item, ninja, iconosCargados()),
          ambientacionNinja: ninja?.ambientacion(item),
        }),
      );
    }
  }

  function procesarItemCopiado(texto: string): void {
    const item = parsearItem(texto);
    if (!item) return;
    const hora = formatearHora();
    const iconoInicial = resolverIconoItem(item, ninja, iconosCargados());
    const entrada: EntradaHistorial = {
      hora,
      nombre: item.nombre || item.base || 'Item',
      base: item.base || item.clase || '',
      rareza: item.rareza,
      nivelItem: item.nivelItem,
      texto: item.texto,
      ...(iconoInicial ? { icono: iconoInicial } : {}),
    };
    historial = anadirAlHistorial(historial, entrada);
    guardarHistorial(historial);
    cb.alCambiarHistorial(historial);
    if (esMapa(item)) {
      ultimoMapa = { item, hora };
      notificarMapa();
    }
    void valorarYNotificar(item, hora);
    void prepararFiltrosTrade(item);
    if (estadoPobCargado) {
      void calcularMejoraActual();
      void calcularCrafteoActual();
    }
  }

  async function enriquecerDesdeHistorial(item: Item, entrada: EntradaHistorial, mio: number): Promise<void> {
    try {
      const n = await asegurarNinja();
      if (item.rareza === 'Unique') {
        await n.cargarUnicos();
      } else if (item.rareza === 'Currency' || item.rareza === 'Gem' || item.rareza === 'Otra' || item.rareza === 'Normal') {
        await n.cargarExchange();
        if (item.rareza === 'Currency' && !n.icono(item)) await cargarIconos(peticion);
      } else {
        return;
      }
      if (mio !== secuencia) return;
      const iconoUrl = resolverIconoItem(item, n, iconosCargados()) ?? entrada.icono;
      const ambNinja = n.ambientacion(item);
      if (iconoUrl && iconoUrl !== entrada.icono) {
        historial = actualizarIconoHistorial(historial, item.texto, iconoUrl);
        guardarHistorial(historial);
        cb.alCambiarHistorial(historial);
      }
      if (iconoUrl || ambNinja) {
        cb.alCambiarItem(
          construirItemVista(item, entrada.hora, 'listo', entrada.precio ?? '—', 'Último precio guardado en el historial · poe.ninja', {
            confianza: 'Historial',
            confCls: 'tag tag-good',
            iconoUrl,
            ambientacionNinja: ambNinja,
          }),
        );
      }
    } catch {
      // Silencioso: la vista ya muestra los datos guardados en el historial.
    }
  }

  function seleccionarEntradaHistorial(indice: number): void {
    const entrada = historial[indice];
    if (!entrada) return;
    const item = parsearItem(entrada.texto);
    if (!item) return;
    const mio = ++secuencia;
    itemActual = { item, hora: entrada.hora };
    baseElegida = null;
    if (esMapa(item)) {
      ultimoMapa = { item, hora: entrada.hora };
      notificarMapa();
    }
    const iconoUrl = resolverIconoItem(item, ninja, iconosCargados()) ?? entrada.icono;
    const ambNinja = ninja?.ambientacion(item);
    if (entrada.precio) {
      const detalleHist =
        item.rareza === 'Rare' || item.rareza === 'Magic'
          ? 'Último precio consultado en el trade oficial'
          : 'Último precio guardado en el historial · poe.ninja';
      cb.alCambiarItem(
        construirItemVista(item, entrada.hora, 'listo', entrada.precio, detalleHist, {
          confianza: 'Historial',
          confCls: 'tag tag-good',
          iconoUrl,
          ambientacionNinja: ambNinja,
        }),
      );
      if ((!iconoUrl || (item.rareza === 'Unique' && !ambNinja)) && item.rareza !== 'Rare' && item.rareza !== 'Magic') {
        void enriquecerDesdeHistorial(item, entrada, mio);
      }
    } else if (item.rareza === 'Rare') {
      cb.alCambiarItem(
        construirItemVista(
          item,
          entrada.hora,
          'trade-raro',
          'Sin consultar en el trade',
          'Pulsa «Buscar» para consultar ofertas comparables en el trade oficial.',
          { confianza: 'Trade oficial', confCls: 'tag tag-warn', iconoUrl },
        ),
      );
    } else {
      void valorarYNotificar(item, entrada.hora);
    }
    void prepararFiltrosTrade(item);
    if (estadoPobCargado) {
      void calcularMejoraActual();
      void calcularCrafteoActual();
    }
  }

  // Emitir estado inicial (liga, historial, histórico de stash local, último mapa y último item si existe).
  if (liga) cb.alCambiarLiga(liga);
  cb.alCambiarHistorial(historial);
  cb.alCambiarStash?.(estadoStash);
  ultimoMapa = buscarUltimoMapaEnHistorial();
  notificarMapa();
  if (historial.length > 0) {
    seleccionarEntradaHistorial(0);
  } else {
    cb.alCambiarItem(null);
    notificarTrade();
  }

  // Escuchar cambios de ajustes del overlay en otra ventana (mismo origen localStorage).
  alCambiarEquipado(() => {
    if (!buildPob || !estadoPob.instalado) void calcularMejoraActual();
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key === CLAVE_HISTORICO_STASH) {
      notificarStash({
        ...estadoStash,
        historico: obtenerHistoricoLiga(ligaTrade),
      });
      return;
    }
    if (ev.key !== 'ajustes') return;
    const nuevaLiga = leerLigaOverlay();
    if (nuevaLiga && nuevaLiga !== liga) {
      liga = nuevaLiga;
      ninja = undefined;
      cb.alCambiarLiga(liga);
      void refrescarDivisas();
    }
    const nuevaLigaTrade = leerLigaTradeOverlay();
    const nuevaCuenta = leerCuentaPoeOverlay();
    if ((nuevaLigaTrade && nuevaLigaTrade !== ligaTrade) || nuevaCuenta !== cuentaPoe) {
      const cambioLigaTrade = Boolean(nuevaLigaTrade && nuevaLigaTrade !== ligaTrade);
      if (cambioLigaTrade) ligaTrade = nuevaLigaTrade;
      cuentaPoe = nuevaCuenta;
      notificarStash({
        ...estadoStash,
        estado: cambioLigaTrade && estadoStash.estado !== 'leyendo' ? 'reposo' : estadoStash.estado,
        ligaTrade,
        cuentaPoe,
        ...(cambioLigaTrade ? { valoracion: undefined, avisoLimite: undefined, error: undefined } : {}),
        historico: obtenerHistoricoLiga(ligaTrade),
      });
    }
    const nuevaBuild = leerBuildPobOverlay();
    if (nuevaBuild !== buildPob) {
      buildPob = nuevaBuild;
      infoBuild = undefined;
      cb.alCambiarEstadoPob?.(estadoPob, buildPob, infoBuild);
      void calcularMejoraActual();
    }
    const nuevosMapas = leerMapasPeligroOverlay();
    if (nuevosMapas.join('|') !== mapasPeligro.join('|')) {
      mapasPeligro = nuevosMapas;
      notificarMapa();
    }
    const leidoTrade = leerAjustesTrade();
    const nuevosTrade: AjustesTrade = {
      ...leidoTrade,
      ligaTrade: leidoTrade.ligaTrade || ligaTrade || ajustesTrade.ligaTrade,
    };
    const cambioLigaT = nuevosTrade.ligaTrade !== ajustesTrade.ligaTrade;
    const cambioTol = nuevosTrade.tolerancia !== ajustesTrade.tolerancia;
    const cambioModo = nuevosTrade.modoPrecio !== ajustesTrade.modoPrecio;
    const cambioOtros =
      nuevosTrade.estado !== ajustesTrade.estado ||
      nuevosTrade.divisa !== ajustesTrade.divisa ||
      nuevosTrade.tiempo !== ajustesTrade.tiempo ||
      nuevosTrade.mismaBase !== ajustesTrade.mismaBase;
    if (cambioLigaT || cambioTol || cambioModo || cambioOtros) {
      ajustesTrade = nuevosTrade;
      if (cambioLigaT) {
        trade = undefined;
        if (itemActual && busquedaTrade !== 'buscando') {
          void prepararFiltrosTrade(itemActual.item);
          return;
        }
      }
      if (cambioTol && itemActual && trade && !cargandoStatsTrade) {
        filtrosTrade = crearFiltrosItem(trade, itemActual.item, ajustesTrade);
      } else if (cambioModo) {
        aplicarModo(filtrosTrade, ajustesTrade.modoPrecio);
      }
      notificarTrade();
    }
  });

  // Escuchar items copiados emitidos por el núcleo Rust.
  await listen<{ texto: string; origen: string }>('item-copiado', (ev) => {
    procesarItemCopiado(ev.payload.texto);
  });

  // Cargar divisas reales, iconos estáticos de divisas y estado de PoB2 en segundo plano.
  void refrescarDivisas();
  void cargarIconos(peticion).then(() => notificarTrade());
  void recargarEstadoPob();

  return {
    obtenerHistorial: () => historial,
    seleccionarEntradaHistorial,
    revalorarActual: async () => {
      if (itemActual) {
        await valorarYNotificar(itemActual.item, itemActual.hora);
      }
    },
    abrirUrl: abrirUrlExterna,
    obtenerIcono: (item) => resolverIconoItem(item, ninja, iconosCargados()) ?? item.icono,
    obtenerNinja: () => ninja,
    limpiarCrafteo,
    listarBases: listarBasesIncluidas,
    versionBases: versionDatos,
    usarBase,
    asegurarPreciosCrafteo,
    seleccionarBuildPob,
    recargarEstadoPob,
    guardarCuentaPoe,
    actualizarStash,
    guardarMapasPeligro,
    actualizarAjusteTrade,
    alternarFiltroTrade,
    actualizarMinFiltroTrade,
    actualizarMaxFiltroTrade,
    buscarEnTrade,
    buscarHistorialEnTrade,
    buscarHecho,
  };
}
