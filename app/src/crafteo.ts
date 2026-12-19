// Lógica pura de Fase 3 «Tiers y crafteo»: emparejamiento de mods con el pool de PoB2,
// huecos de prefijos/sufijos, probabilidades estimadas y coste esperado con poe.ninja.
// Sin dependencias de Tauri.
import type { Item, Mod } from './item';
import { esEquipableParaPob } from './mejora';
import type { Ninja } from './ninja';

export type TipoAfijoPob = 'Prefix' | 'Suffix';

export interface ModPob {
  id: string;
  /** Opcional: algunas esencias de presentación en PoB2 (p. ej. EssenceDisplayAttributes) vienen sin tipo. */
  tipo?: TipoAfijoPob;
  grupo: string;
  afijo: string;
  /** Nivel de item mínimo requerido para que salga este tier. */
  nivel: number;
  peso: number;
  /** Texto con rangos (p. ej. "+(5-8) to Strength"); los híbridos tienen 2 líneas. */
  lineas: string[];
  tags: string[];
}

export interface EsenciaPob {
  nombre: string;
  nivel: number;
  mod: ModPob;
}

export interface RespuestaModsPob {
  base: string;
  tipo: string;
  subtipo?: string;
  rareza: string;
  nivelItem: number;
  tags: string[];
  pool: ModPob[];
  esencias: EsenciaPob[];
}

export interface RangoMod {
  min: number;
  max: number;
}

export interface ModEmparejado {
  mod: Mod;
  modPob?: ModPob;
  /** 1 = el mejor tier disponible a este nivel de item. Si viene de copia avanzada se respeta. */
  tier?: number;
  /** true si el tier se estimó desde el pool de PoB2; false si venía de la copia avanzada. */
  tierEstimado?: boolean;
  totalTiers?: number;
  rangos: RangoMod[];
  afijo?: 'prefix' | 'suffix';
  /** Identificador compartido entre las líneas de un mismo mod híbrido (cuenta como 1 solo afijo). */
  hibridoId?: number;
}

export interface HuecosAfijos {
  prefijosOcupados: number;
  prefijosLibres: number;
  maxPrefijos: number;
  sufijosOcupados: number;
  sufijosLibres: number;
  maxSufijos: number;
  /** Mods explícitos cuyo prefijo/sufijo no se ha podido clasificar. */
  sinClasificar: number;
}

export interface EstadoCrafteo {
  item: Item;
  modsPob: RespuestaModsPob;
  emparejados: ModEmparejado[];
  huecos: HuecosAfijos;
}

export interface ObjetivoCrafteo {
  grupo: string;
  /** Tier mínimo deseado (1 = el mejor; p. ej. 3 significa T1, T2 o T3). */
  tierMinimo: number;
  tipo?: TipoAfijoPob;
}

export type IdMetodoCrafteo = 'exalted' | 'chaos' | 'regal' | 'augmentation' | 'transmutation' | 'alchemy' | 'essence';

export interface ProbabilidadMetodo {
  metodo: IdMetodoCrafteo;
  nombre: string;
  /** Nombre del objeto en el Exchange de poe.ninja para consultar su precio. */
  monedaNinja: string;
  /** Probabilidad por intento en [0, 1]. */
  prob: number;
  /** true si el método se puede aplicar directamente sobre el item actual. */
  aplicable: boolean;
  /** Nombre de la esencia aplicable, si el método es una esencia. */
  esencia?: string;
  /** Tier que otorga esa esencia respecto al pool del item. */
  tierEsencia?: number;
  /** Motivo o matiz corto (p. ej. "Sin prefijos libres", "En base normal/mágica"). */
  nota?: string;
}

export interface CosteEsperado {
  intentos?: number;
  costePrimaria?: number;
}

export interface FilaCrafteo extends ProbabilidadMetodo {
  intentos?: number;
  costePrimaria?: number;
  costeTexto?: string;
}

export interface TierGrupo {
  tier: number;
  mod: ModPob;
  rangoTexto: string;
}

export interface GrupoCrafteo {
  grupo: string;
  tipo: TipoAfijoPob;
  /** Texto del mejor tier disponible (T1 a este ilvl). */
  etiqueta: string;
  tiers: TierGrupo[];
  totalTiers: number;
}

const CORRUPTAS = /^Essence of (Hysteria|Delirium|Horror|Insanity|the Abyss|the Breach)$/;

/** Las esencias Perfect y las corruptas se usan sobre un raro (quitan un mod); el resto convierten un mágico en raro. */
export function esEsenciaDeRaro(nombre: string): boolean {
  return nombre.startsWith('Perfect ') || CORRUPTAS.test(nombre);
}

export const NOTA_ESTIMACION =
  'Estimación: GGG no publica los pesos reales; se asume el mismo peso por mod';

const TIPOS_EXPLICITOS: ReadonlySet<Mod['tipo']> = new Set([
  'explicit',
  'fractured',
  'desecrated',
  'crafted',
]);

const TOKEN_NUM_O_RANGO = /\+?\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)|([+-]?\d+(?:\.\d+)?)/g;

interface PatronLinea {
  regex: RegExp;
  rangos: RangoMod[];
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function esTipoAfijo(tipo: unknown): tipo is TipoAfijoPob {
  return tipo === 'Prefix' || tipo === 'Suffix';
}

function aAfijoItem(tipo?: TipoAfijoPob): 'prefix' | 'suffix' | undefined {
  if (tipo === 'Prefix') return 'prefix';
  if (tipo === 'Suffix') return 'suffix';
  return undefined;
}

/** Convierte una línea de ModPob con rangos "(a-b)" o números fijos en una RegExp y sus rangos. */
export function compilarLineaModPob(linea: string): PatronLinea {
  const rangos: RangoMod[] = [];
  let patron = '';
  let ultimo = 0;

  TOKEN_NUM_O_RANGO.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_NUM_O_RANGO.exec(linea)) !== null) {
    if (m.index > ultimo) {
      patron += escaparRegex(linea.slice(ultimo, m.index)).replace(/\s+/g, '\\s+');
    }
    if (m[1] !== undefined && m[2] !== undefined) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      rangos.push({ min: Math.min(a, b), max: Math.max(a, b) });
    } else {
      const v = Number(m[3]);
      rangos.push({ min: v, max: v });
    }
    patron += '([+-]?\\d+(?:\\.\\d+)?)';
    ultimo = m.index + m[0].length;
  }

  if (ultimo < linea.length) {
    patron += escaparRegex(linea.slice(ultimo)).replace(/\s+/g, '\\s+');
  }

  return {
    regex: new RegExp(`^\\s*${patron.trim()}\\s*$`, 'i'),
    rangos,
  };
}

interface CoincidenciaLinea {
  valores: number[];
  rangos: RangoMod[];
  enRango: boolean;
  distancia: number;
}

function evaluarLinea(textoMod: string, patron: PatronLinea): CoincidenciaLinea | null {
  const match = patron.regex.exec(textoMod.trim());
  if (!match) return null;
  const valores = match.slice(1).map((v) => Number(v));
  if (valores.length !== patron.rangos.length || valores.some((v) => !Number.isFinite(v))) {
    return null;
  }
  let enRango = true;
  let distancia = 0;
  for (let i = 0; i < valores.length; i++) {
    const v = valores[i];
    const r = patron.rangos[i];
    if (v < r.min - 1e-6) {
      enRango = false;
      distancia += r.min - v;
    } else if (v > r.max + 1e-6) {
      enRango = false;
      distancia += v - r.max;
    }
  }
  return { valores, rangos: patron.rangos, enRango, distancia };
}

function valorMaximoDeMod(mod: ModPob): number {
  let max = -Infinity;
  for (const l of mod.lineas) {
    const p = compilarLineaModPob(l);
    for (const r of p.rangos) {
      if (r.max > max) max = r.max;
    }
  }
  return Number.isFinite(max) ? max : 0;
}

/** Ordena los tiers de un mismo grupo+tipo de mejor (T1) a peor (TN): nivel descendente. */
function ordenarTiersGrupo(mods: ModPob[]): ModPob[] {
  const unicos = new Map<string, ModPob>();
  for (const m of mods) {
    if (!unicos.has(m.id)) unicos.set(m.id, m);
  }
  return [...unicos.values()].sort((a, b) => {
    if (b.nivel !== a.nivel) return b.nivel - a.nivel;
    const vDiff = valorMaximoDeMod(b) - valorMaximoDeMod(a);
    if (Math.abs(vDiff) > 1e-6) return vDiff;
    return b.id.localeCompare(a.id);
  });
}

function tiersDelGrupo(
  pool: ModPob[],
  grupo: string,
  tipo: TipoAfijoPob | undefined,
  nivelItem: number,
  incluirId?: string,
  soloConPeso = false,
): ModPob[] {
  const filtrados = pool.filter(
    (m) =>
      m.grupo === grupo &&
      (tipo === undefined || m.tipo === tipo) &&
      (!soloConPeso || m.peso > 0) &&
      (m.nivel <= nivelItem || m.id === incluirId),
  );
  return ordenarTiersGrupo(filtrados);
}

/** True si el item es equipable y de rareza Normal, Magic o Rare (admitido por `pob_mods`). */
export function esCrafteable(
  item: Pick<Item, 'idioma' | 'rareza' | 'clase'> | null | undefined,
): boolean {
  if (!item || !esEquipableParaPob(item)) return false;
  return item.rareza === 'Normal' || item.rareza === 'Magic' || item.rareza === 'Rare';
}

interface CandidatoUnico {
  modPob: ModPob;
  coinc: CoincidenciaLinea;
  afijoCoincide: boolean;
  dentroNivel: boolean;
}

function compararCandidatos(
  a: { enRango: boolean; afijoCoincide: boolean; dentroNivel: boolean; distancia: number; peso: number; nivel: number; id: string },
  b: { enRango: boolean; afijoCoincide: boolean; dentroNivel: boolean; distancia: number; peso: number; nivel: number; id: string },
): number {
  if (a.afijoCoincide !== b.afijoCoincide) return a.afijoCoincide ? -1 : 1;
  if (a.enRango !== b.enRango) return a.enRango ? -1 : 1;
  if (a.dentroNivel !== b.dentroNivel) return a.dentroNivel ? -1 : 1;
  if (Math.abs(a.distancia - b.distancia) > 1e-6) return a.distancia - b.distancia;
  if ((a.peso > 0) !== (b.peso > 0)) return a.peso > 0 ? -1 : 1;
  if (b.nivel !== a.nivel) return b.nivel - a.nivel;
  return a.id.localeCompare(b.id);
}

/**
 * Empareja cada mod explícito (incluyendo fracturados/desecrated/crafted) del item contra el `pool` de PoB2.
 * Soporta mods híbridos de 2 líneas, rangos con signo y decimales, y respeta el `tier` de la copia avanzada.
 */
export function emparejarMods(item: Item, pool: ModPob[]): ModEmparejado[] {
  const explicitos = item.mods.filter((m) => TIPOS_EXPLICITOS.has(m.tipo));
  const nivelItem = item.nivelItem ?? Infinity;
  const resultado: Array<ModEmparejado | undefined> = new Array(explicitos.length);
  const usados = new Set<number>();

  const patronesCache = new Map<string, PatronLinea[]>();
  const obtenerPatrones = (mp: ModPob): PatronLinea[] => {
    let p = patronesCache.get(mp.id);
    if (!p) {
      p = mp.lineas.map((l) => compilarLineaModPob(l));
      patronesCache.set(mp.id, p);
    }
    return p;
  };

  const construirResultado = (
    mod: Mod,
    modPob: ModPob,
    rangos: RangoMod[],
    hibridoId?: number,
  ): ModEmparejado => {
    const tipo = esTipoAfijo(modPob.tipo) ? modPob.tipo : undefined;
    const listaTiers = tiersDelGrupo(pool, modPob.grupo, tipo, nivelItem, modPob.id);
    const idxTier = listaTiers.findIndex((m) => m.id === modPob.id);
    const tierCalculado = idxTier >= 0 ? idxTier + 1 : undefined;
    const totalTiers = listaTiers.length > 0 ? listaTiers.length : undefined;
    const tierAvanzado = mod.tier;
    const tier = tierAvanzado ?? tierCalculado;
    const tierEstimado = tier !== undefined ? tierAvanzado === undefined : undefined;
    const afijo = mod.afijo ?? aAfijoItem(tipo);
    return {
      mod,
      modPob,
      ...(tier !== undefined ? { tier, tierEstimado } : {}),
      ...(totalTiers !== undefined ? { totalTiers } : {}),
      rangos,
      ...(afijo ? { afijo } : {}),
      ...(hibridoId !== undefined ? { hibridoId } : {}),
    };
  };

  // 1) Mods híbridos (2 o más líneas): necesitan que todas sus líneas existan en el item.
  const hibridos = pool.filter((m) => m.lineas.length >= 2);
  let siguienteHibridoId = 1;

  interface CandidatoHibrido {
    modPob: ModPob;
    indices: number[];
    coincs: CoincidenciaLinea[];
    enRango: boolean;
    afijoCoincide: boolean;
    dentroNivel: boolean;
    distancia: number;
  }

  // Agrupamos intentos por cada par/tupla de índices sin usar hasta que no queden híbridos posibles.
  const hibridosPorGrupo = new Map<string, ModPob[]>();
  for (const h of hibridos) {
    const clave = `${h.tipo ?? ''}:${h.grupo}`;
    const lista = hibridosPorGrupo.get(clave) ?? [];
    lista.push(h);
    hibridosPorGrupo.set(clave, lista);
  }

  for (const listaGrupo of hibridosPorGrupo.values()) {
    const candidatos: CandidatoHibrido[] = [];
    for (const mp of listaGrupo) {
      const patrones = obtenerPatrones(mp);
      const opcionesPorLinea: Array<Array<{ idx: number; coinc: CoincidenciaLinea }>> = [];
      let posible = true;
      for (const pat of patrones) {
        const encajes: Array<{ idx: number; coinc: CoincidenciaLinea }> = [];
        for (let i = 0; i < explicitos.length; i++) {
          if (usados.has(i)) continue;
          const coinc = evaluarLinea(explicitos[i].texto, pat);
          if (coinc) encajes.push({ idx: i, coinc });
        }
        if (encajes.length === 0) {
          posible = false;
          break;
        }
        opcionesPorLinea.push(encajes);
      }
      if (!posible) continue;

      // Buscar combinación de índices distintos (para 2-3 líneas es diminuto).
      const elegir = (
        pos: number,
        actualIdx: number[],
        actualCoinc: CoincidenciaLinea[],
      ): void => {
        if (pos === opcionesPorLinea.length) {
          const tiposItem = new Set(actualIdx.map((idx) => explicitos[idx].tipo));
          if (tiposItem.size > 1) return;
          const afijosItem = actualIdx.map((idx) => explicitos[idx].afijo).filter(Boolean);
          const afijoMp = aAfijoItem(mp.tipo);
          const afijoCoincide =
            afijosItem.length === 0 || (afijoMp !== undefined && afijosItem.every((a) => a === afijoMp));
          const enRango = actualCoinc.every((c) => c.enRango);
          const distancia = actualCoinc.reduce((s, c) => s + c.distancia, 0);
          candidatos.push({
            modPob: mp,
            indices: actualIdx.slice(),
            coincs: actualCoinc.slice(),
            enRango,
            afijoCoincide,
            dentroNivel: mp.nivel <= nivelItem,
            distancia,
          });
          return;
        }
        for (const op of opcionesPorLinea[pos]) {
          if (actualIdx.includes(op.idx)) continue;
          actualIdx.push(op.idx);
          actualCoinc.push(op.coinc);
          elegir(pos + 1, actualIdx, actualCoinc);
          actualIdx.pop();
          actualCoinc.pop();
        }
      };
      elegir(0, [], []);
    }

    if (candidatos.length === 0) continue;
    candidatos.sort((a, b) =>
      compararCandidatos(
        { ...a, peso: a.modPob.peso, nivel: a.modPob.nivel, id: a.modPob.id },
        { ...b, peso: b.modPob.peso, nivel: b.modPob.nivel, id: b.modPob.id },
      ),
    );
    const elegido = candidatos[0];
    if (elegido.indices.some((i) => usados.has(i))) continue;
    const hId = siguienteHibridoId++;
    const tierAvanzadoGrupo = elegido.indices
      .map((i) => explicitos[i].tier)
      .find((t) => t !== undefined);
    const afijoAvanzadoGrupo = elegido.indices
      .map((i) => explicitos[i].afijo)
      .find((a) => a !== undefined);
    for (let k = 0; k < elegido.indices.length; k++) {
      const idx = elegido.indices[k];
      usados.add(idx);
      const modBase = explicitos[idx];
      const modConHeredado: Mod =
        tierAvanzadoGrupo !== undefined || afijoAvanzadoGrupo !== undefined
          ? {
              ...modBase,
              tier: modBase.tier ?? tierAvanzadoGrupo,
              afijo: modBase.afijo ?? afijoAvanzadoGrupo,
            }
          : modBase;
      const emp = construirResultado(modConHeredado, elegido.modPob, elegido.coincs[k].rangos, hId);
      // Conservamos la referencia exacta `mod: explicitos[idx]` para lookups por identidad.
      emp.mod = modBase;
      resultado[idx] = emp;
    }
  }

  // 2) Mods simples (1 línea).
  const simples = pool.filter((m) => m.lineas.length === 1);
  for (let i = 0; i < explicitos.length; i++) {
    if (usados.has(i)) continue;
    const mod = explicitos[i];
    const candidatos: CandidatoUnico[] = [];
    for (const mp of simples) {
      const pat = obtenerPatrones(mp)[0];
      const coinc = evaluarLinea(mod.texto, pat);
      if (!coinc) continue;
      const afijoMp = aAfijoItem(mp.tipo);
      const afijoCoincide = mod.afijo === undefined || afijoMp === mod.afijo;
      candidatos.push({
        modPob: mp,
        coinc,
        afijoCoincide,
        dentroNivel: mp.nivel <= nivelItem,
      });
    }

    if (candidatos.length === 0) {
      resultado[i] = {
        mod,
        ...(mod.tier !== undefined ? { tier: mod.tier, tierEstimado: false } : {}),
        rangos: [],
        ...(mod.afijo ? { afijo: mod.afijo } : {}),
      };
      continue;
    }

    candidatos.sort((a, b) =>
      compararCandidatos(
        {
          enRango: a.coinc.enRango,
          afijoCoincide: a.afijoCoincide,
          dentroNivel: a.dentroNivel,
          distancia: a.coinc.distancia,
          peso: a.modPob.peso,
          nivel: a.modPob.nivel,
          id: a.modPob.id,
        },
        {
          enRango: b.coinc.enRango,
          afijoCoincide: b.afijoCoincide,
          dentroNivel: b.dentroNivel,
          distancia: b.coinc.distancia,
          peso: b.modPob.peso,
          nivel: b.modPob.nivel,
          id: b.modPob.id,
        },
      ),
    );
    const mejor = candidatos[0];
    resultado[i] = construirResultado(mod, mejor.modPob, mejor.coinc.rangos);
  }

  return resultado.filter((r): r is ModEmparejado => r !== undefined);
}

/** Agrupa los mods emparejados en afijos distintos (un mod híbrido de 2 líneas cuenta como 1 afijo). */
export function afijosDistintos(emparejados: ModEmparejado[]): ModEmparejado[] {
  const vistosHibridos = new Set<number>();
  const salida: ModEmparejado[] = [];
  for (const e of emparejados) {
    if (e.hibridoId !== undefined) {
      if (vistosHibridos.has(e.hibridoId)) continue;
      vistosHibridos.add(e.hibridoId);
    }
    salida.push(e);
  }
  return salida;
}

/** Calcula prefijos y sufijos ocupados/libres (máx. 3+3 en raros, 1+1 en mágicos). */
export function huecosLibres(item: Pick<Item, 'rareza'>, emparejados: ModEmparejado[]): HuecosAfijos {
  const maxPrefijos = item.rareza === 'Rare' ? 3 : item.rareza === 'Magic' ? 1 : 0;
  const maxSufijos = item.rareza === 'Rare' ? 3 : item.rareza === 'Magic' ? 1 : 0;

  let prefijosOcupados = 0;
  let sufijosOcupados = 0;
  let sinClasificar = 0;

  for (const e of afijosDistintos(emparejados)) {
    if (e.afijo === 'prefix') prefijosOcupados++;
    else if (e.afijo === 'suffix') sufijosOcupados++;
    else sinClasificar++;
  }

  const totalMax = maxPrefijos + maxSufijos;
  const totalOcupados = prefijosOcupados + sufijosOcupados + sinClasificar;
  const totalLibres = Math.max(0, totalMax - totalOcupados);

  return {
    prefijosOcupados,
    prefijosLibres: Math.min(Math.max(0, maxPrefijos - prefijosOcupados), totalLibres),
    maxPrefijos,
    sufijosOcupados,
    sufijosLibres: Math.min(Math.max(0, maxSufijos - sufijosOcupados), totalLibres),
    maxSufijos,
    sinClasificar,
  };
}

/** Construye el estado completo de crafteo a partir del item parseado y la respuesta de `pob_mods`. */
export function analizarCrafteo(item: Item, modsPob: RespuestaModsPob): EstadoCrafteo {
  const emparejados = emparejarMods(item, modsPob.pool);
  const huecos = huecosLibres(item, emparejados);
  return { item, modsPob, emparejados, huecos };
}

function probAnadir(
  pesoObj: number,
  tipoObj: TipoAfijoPob,
  pesoPref: number,
  pesoSuf: number,
  hayHuecoPref: boolean,
  hayHuecoSuf: boolean,
): number {
  if (pesoObj <= 0) return 0;
  if (tipoObj === 'Prefix' && !hayHuecoPref) return 0;
  if (tipoObj === 'Suffix' && !hayHuecoSuf) return 0;
  const pesoTipo = tipoObj === 'Prefix' ? pesoPref : pesoSuf;
  if (pesoTipo <= 0) return 0;
  const pesoDisp = (hayHuecoPref ? pesoPref : 0) + (hayHuecoSuf ? pesoSuf : 0);
  if (pesoDisp <= 0) return 0;
  // (pesoObj / pesoTipo) * (pesoTipo / pesoDisp)
  return (pesoObj / pesoTipo) * (pesoTipo / pesoDisp);
}

function buscarEsenciaObjetivo(
  estado: EstadoCrafteo,
  objetivo: ObjetivoCrafteo,
  tipoObj: TipoAfijoPob | undefined,
  tiersObjetivo: ModPob[],
): { esencia: EsenciaPob; tierEsencia: number } | undefined {
  const candidatas: Array<{ esencia: EsenciaPob; tierEsencia: number }> = [];
  for (const es of estado.modsPob.esencias) {
    if (!es.mod || es.mod.grupo !== objetivo.grupo) continue;
    if (tipoObj && es.mod.tipo && es.mod.tipo !== tipoObj) continue;

    let tierEsencia: number;
    const idx = tiersObjetivo.findIndex((m) => m.id === es.mod.id);
    if (idx >= 0) {
      tierEsencia = idx + 1;
    } else if (tiersObjetivo.length === 0) {
      // Mod exclusivo de esencia (no aparece en el pool normal)
      tierEsencia = 1;
    } else if (es.mod.nivel >= tiersObjetivo[0].nivel) {
      // La esencia otorga un tier igual o mejor que el T1 natural a este ilvl
      tierEsencia = 1;
    } else {
      // Buscar dónde caería por nivel entre los tiers disponibles
      const mayores = tiersObjetivo.filter((m) => m.nivel > es.mod.nivel).length;
      tierEsencia = mayores + 1;
    }

    if (tierEsencia <= objetivo.tierMinimo) {
      candidatas.push({ esencia: es, tierEsencia });
    }
  }

  if (candidatas.length === 0) return undefined;
  // Primero las que se pueden usar con la rareza actual del item.
  const deRaro = estado.item.rareza === 'Rare';
  const sirve = (c: (typeof candidatas)[number]) => Number(esEsenciaDeRaro(c.esencia.nombre) === deRaro);
  // Elegimos la esencia más económica (tier más cercano al mínimo pedido, es decir menor nivel de esencia).
  candidatas.sort((a, b) => {
    if (sirve(a) !== sirve(b)) return sirve(b) - sirve(a);
    if (b.tierEsencia !== a.tierEsencia) return b.tierEsencia - a.tierEsencia;
    if (a.esencia.nivel !== b.esencia.nivel) return a.esencia.nivel - b.esencia.nivel;
    return a.esencia.nombre.localeCompare(b.esencia.nombre);
  });
  return candidatas[0];
}

/**
 * Calcula las probabilidades por intento para Exalted Orb, Chaos Orb, Regal Orb,
 * Orb of Augmentation y Esencia (si hay alguna aplicable).
 */
export function probabilidades(
  estado: EstadoCrafteo,
  objetivo: ObjetivoCrafteo,
): ProbabilidadMetodo[] {
  const { item, modsPob, emparejados, huecos } = estado;
  const nivelItem = item.nivelItem ?? modsPob.nivelItem ?? Infinity;
  const tierMinimo = Math.max(1, Math.floor(objetivo.tierMinimo));

  const poolElegibleBase = modsPob.pool.filter(
    (m) => m.peso > 0 && m.nivel <= nivelItem && esTipoAfijo(m.tipo),
  );

  // Determinar tipo del grupo objetivo (Prefix/Suffix).
  const tipoObj: TipoAfijoPob | undefined =
    objetivo.tipo ??
    poolElegibleBase.find((m) => m.grupo === objetivo.grupo)?.tipo ??
    modsPob.esencias.find((e) => e.mod.grupo === objetivo.grupo && esTipoAfijo(e.mod.tipo))?.mod.tipo;

  const tiersObjetivo = tipoObj
    ? tiersDelGrupo(modsPob.pool, objetivo.grupo, tipoObj, nivelItem, undefined, true)
    : [];
  const idsObjetivoValidos = new Set(tiersObjetivo.slice(0, tierMinimo).map((m) => m.id));
  const pesoObjetivoTotal = tiersObjetivo
    .slice(0, tierMinimo)
    .reduce((acc, m) => acc + m.peso, 0);

  const gruposPresentes = new Set<string>();
  for (const e of emparejados) {
    if (e.modPob?.grupo) gruposPresentes.add(e.modPob.grupo);
  }
  const yaPresente = gruposPresentes.has(objetivo.grupo);

  // Pesos elegibles excluyendo grupos ya presentes en el item.
  let pesoPref = 0;
  let pesoSuf = 0;
  const pesoPorGrupo = new Map<string, { pref: number; suf: number }>();
  for (const m of poolElegibleBase) {
    const g = pesoPorGrupo.get(m.grupo) ?? { pref: 0, suf: 0 };
    if (m.tipo === 'Prefix') g.pref += m.peso;
    else if (m.tipo === 'Suffix') g.suf += m.peso;
    pesoPorGrupo.set(m.grupo, g);

    if (!gruposPresentes.has(m.grupo)) {
      if (m.tipo === 'Prefix') pesoPref += m.peso;
      else if (m.tipo === 'Suffix') pesoSuf += m.peso;
    }
  }

  const pesoObjActual = yaPresente
    ? 0
    : poolElegibleBase
        .filter((m) => idsObjetivoValidos.has(m.id) && !gruposPresentes.has(m.grupo))
        .reduce((acc, m) => acc + m.peso, 0);

  const corrupto = item.corrupto;
  const resultados: ProbabilidadMetodo[] = [];

  // 1) Exalted Orb (raro con hueco libre del tipo objetivo)
  if (corrupto) {
    resultados.push({
      metodo: 'exalted',
      nombre: 'Exalted Orb',
      monedaNinja: 'Exalted Orb',
      prob: 0,
      aplicable: false,
      nota: 'Item corrupto',
    });
  } else if (item.rareza !== 'Rare') {
    resultados.push({
      metodo: 'exalted',
      nombre: 'Exalted Orb',
      monedaNinja: 'Exalted Orb',
      prob: 0,
      aplicable: false,
      nota: 'Solo en items raros',
    });
  } else if (yaPresente) {
    resultados.push({
      metodo: 'exalted',
      nombre: 'Exalted Orb',
      monedaNinja: 'Exalted Orb',
      prob: 0,
      aplicable: false,
      nota: 'El item ya tiene este mod',
    });
  } else if (!tipoObj || pesoObjActual <= 0) {
    resultados.push({
      metodo: 'exalted',
      nombre: 'Exalted Orb',
      monedaNinja: 'Exalted Orb',
      prob: 0,
      aplicable: false,
      nota: 'No disponible a este nivel',
    });
  } else {
    const hayPref = huecos.prefijosLibres > 0;
    const haySuf = huecos.sufijosLibres > 0;
    const tieneHuecoTipo = tipoObj === 'Prefix' ? hayPref : haySuf;
    const prob = probAnadir(pesoObjActual, tipoObj, pesoPref, pesoSuf, hayPref, haySuf);
    resultados.push({
      metodo: 'exalted',
      nombre: 'Exalted Orb',
      monedaNinja: 'Exalted Orb',
      prob,
      aplicable: tieneHuecoTipo && prob > 0,
      ...(!tieneHuecoTipo
        ? { nota: tipoObj === 'Prefix' ? 'Sin prefijos libres' : 'Sin sufijos libres' }
        : {}),
    });
  }

  // 2) Chaos Orb (raro: quita 1 mod explícito no fracturado al azar y añade 1)
  if (corrupto) {
    resultados.push({
      metodo: 'chaos',
      nombre: 'Chaos Orb',
      monedaNinja: 'Chaos Orb',
      prob: 0,
      aplicable: false,
      nota: 'Item corrupto',
    });
  } else if (item.rareza !== 'Rare') {
    resultados.push({
      metodo: 'chaos',
      nombre: 'Chaos Orb',
      monedaNinja: 'Chaos Orb',
      prob: 0,
      aplicable: false,
      nota: 'Solo en items raros',
    });
  } else if (!tipoObj || pesoObjetivoTotal <= 0) {
    resultados.push({
      metodo: 'chaos',
      nombre: 'Chaos Orb',
      monedaNinja: 'Chaos Orb',
      prob: 0,
      aplicable: false,
      nota: 'No disponible a este nivel',
    });
  } else {
    const removibles = afijosDistintos(emparejados).filter((e) => e.mod.tipo !== 'fractured');
    if (removibles.length === 0) {
      resultados.push({
        metodo: 'chaos',
        nombre: 'Chaos Orb',
        monedaNinja: 'Chaos Orb',
        prob: 0,
        aplicable: false,
        nota: 'Sin mods sustituibles',
      });
    } else {
      let probChaos = 0;
      const pesoCadaUno = 1 / removibles.length;
      for (const rem of removibles) {
        const quitaObjetivo = rem.modPob?.grupo === objetivo.grupo;
        if (yaPresente && !quitaObjetivo) continue;

        const extra = rem.modPob?.grupo ? pesoPorGrupo.get(rem.modPob.grupo) : undefined;
        const pPref = pesoPref + (extra?.pref ?? 0);
        const pSuf = pesoSuf + (extra?.suf ?? 0);
        const pObj = quitaObjetivo ? pesoObjetivoTotal : pesoObjActual;

        if (rem.afijo === 'prefix') {
          const hayPref = true; // al quitar un prefijo siempre queda hueco de prefijo
          const haySuf = huecos.sufijosLibres > 0;
          probChaos += pesoCadaUno * probAnadir(pObj, tipoObj, pPref, pSuf, hayPref, haySuf);
        } else if (rem.afijo === 'suffix') {
          const hayPref = huecos.prefijosLibres > 0;
          const haySuf = true; // al quitar un sufijo siempre queda hueco de sufijo
          probChaos += pesoCadaUno * probAnadir(pObj, tipoObj, pPref, pSuf, hayPref, haySuf);
        } else {
          // Mod sin clasificar: ponderamos según huecos ocupables restantes de prefijo vs sufijo.
          const posPref = Math.max(0, huecos.maxPrefijos - huecos.prefijosOcupados);
          const posSuf = Math.max(0, huecos.maxSufijos - huecos.sufijosOcupados);
          const sumaPos = posPref + posSuf;
          const fracPref = sumaPos > 0 ? posPref / sumaPos : 0.5;
          const fracSuf = 1 - fracPref;
          const pSiPref = probAnadir(pObj, tipoObj, pPref, pSuf, true, huecos.sufijosLibres > 0);
          const pSiSuf = probAnadir(pObj, tipoObj, pPref, pSuf, huecos.prefijosLibres > 0, true);
          probChaos += pesoCadaUno * (fracPref * pSiPref + fracSuf * pSiSuf);
        }
      }
      resultados.push({
        metodo: 'chaos',
        nombre: 'Chaos Orb',
        monedaNinja: 'Chaos Orb',
        prob: probChaos,
        aplicable: probChaos > 0,
        ...(yaPresente && probChaos === 0 ? { nota: 'El mod actual es fracturado' } : {}),
      });
    }
  }

  // 3) Regal Orb (mágico → raro, añade 1 mod con hueco en ambos tipos)
  if (corrupto) {
    resultados.push({
      metodo: 'regal',
      nombre: 'Regal Orb',
      monedaNinja: 'Regal Orb',
      prob: 0,
      aplicable: false,
      nota: 'Item corrupto',
    });
  } else if (item.rareza !== 'Magic') {
    resultados.push({
      metodo: 'regal',
      nombre: 'Regal Orb',
      monedaNinja: 'Regal Orb',
      prob: 0,
      aplicable: false,
      nota: 'Solo en items mágicos',
    });
  } else if (yaPresente) {
    resultados.push({
      metodo: 'regal',
      nombre: 'Regal Orb',
      monedaNinja: 'Regal Orb',
      prob: 0,
      aplicable: false,
      nota: 'El item ya tiene este mod',
    });
  } else if (!tipoObj || pesoObjActual <= 0) {
    resultados.push({
      metodo: 'regal',
      nombre: 'Regal Orb',
      monedaNinja: 'Regal Orb',
      prob: 0,
      aplicable: false,
      nota: 'No disponible a este nivel',
    });
  } else {
    const prob = probAnadir(pesoObjActual, tipoObj, pesoPref, pesoSuf, true, true);
    resultados.push({
      metodo: 'regal',
      nombre: 'Regal Orb',
      monedaNinja: 'Regal Orb',
      prob,
      aplicable: prob > 0,
    });
  }

  // 4) Orb of Augmentation (mágico con hueco libre del tipo objetivo)
  if (corrupto) {
    resultados.push({
      metodo: 'augmentation',
      nombre: 'Orb of Augmentation',
      monedaNinja: 'Orb of Augmentation',
      prob: 0,
      aplicable: false,
      nota: 'Item corrupto',
    });
  } else if (item.rareza !== 'Magic') {
    resultados.push({
      metodo: 'augmentation',
      nombre: 'Orb of Augmentation',
      monedaNinja: 'Orb of Augmentation',
      prob: 0,
      aplicable: false,
      nota: 'Solo en items mágicos',
    });
  } else if (yaPresente) {
    resultados.push({
      metodo: 'augmentation',
      nombre: 'Orb of Augmentation',
      monedaNinja: 'Orb of Augmentation',
      prob: 0,
      aplicable: false,
      nota: 'El item ya tiene este mod',
    });
  } else if (!tipoObj || pesoObjActual <= 0) {
    resultados.push({
      metodo: 'augmentation',
      nombre: 'Orb of Augmentation',
      monedaNinja: 'Orb of Augmentation',
      prob: 0,
      aplicable: false,
      nota: 'No disponible a este nivel',
    });
  } else {
    const hayPref = huecos.prefijosLibres > 0;
    const haySuf = huecos.sufijosLibres > 0;
    const tieneHuecoTipo = tipoObj === 'Prefix' ? hayPref : haySuf;
    const prob = probAnadir(pesoObjActual, tipoObj, pesoPref, pesoSuf, hayPref, haySuf);
    resultados.push({
      metodo: 'augmentation',
      nombre: 'Orb of Augmentation',
      monedaNinja: 'Orb of Augmentation',
      prob,
      aplicable: tieneHuecoTipo && prob > 0,
      ...(!tieneHuecoTipo
        ? { nota: tipoObj === 'Prefix' ? 'Ya tiene prefijo' : 'Ya tiene sufijo' }
        : {}),
    });
  }

  // 5) Esencia (si alguna esencia aplicable da ese grupo con tier <= tierMinimo)
  const esenciaEnc = buscarEsenciaObjetivo(estado, { ...objetivo, tierMinimo }, tipoObj, tiersObjetivo);
  if (esenciaEnc) {
    const deRaro = esEsenciaDeRaro(esenciaEnc.esencia.nombre);
    const baseApta = item.rareza === (deRaro ? 'Rare' : 'Magic');
    if (corrupto) {
      resultados.push({
        metodo: 'essence',
        nombre: esenciaEnc.esencia.nombre,
        monedaNinja: esenciaEnc.esencia.nombre,
        prob: 0,
        aplicable: false,
        esencia: esenciaEnc.esencia.nombre,
        tierEsencia: esenciaEnc.tierEsencia,
        nota: 'Item corrupto',
      });
    } else if (baseApta && yaPresente) {
      resultados.push({
        metodo: 'essence',
        nombre: esenciaEnc.esencia.nombre,
        monedaNinja: esenciaEnc.esencia.nombre,
        prob: 0,
        aplicable: false,
        esencia: esenciaEnc.esencia.nombre,
        tierEsencia: esenciaEnc.tierEsencia,
        nota: 'El item ya tiene este mod',
      });
    } else {
      resultados.push({
        metodo: 'essence',
        nombre: esenciaEnc.esencia.nombre,
        monedaNinja: esenciaEnc.esencia.nombre,
        prob: 1,
        aplicable: baseApta,
        esencia: esenciaEnc.esencia.nombre,
        tierEsencia: esenciaEnc.tierEsencia,
        nota: baseApta
          ? `Garantiza T${esenciaEnc.tierEsencia}${deRaro ? ' y quita otro mod al azar' : ''}`
          : `T${esenciaEnc.tierEsencia} sobre un item ${deRaro ? 'raro' : 'mágico'}`,
      });
    }
  } else {
    resultados.push({
      metodo: 'essence',
      nombre: 'Esencia',
      monedaNinja: '',
      prob: 0,
      aplicable: false,
      nota: 'Sin esencia aplicable',
    });
  }

  // 5) Transmutation y Alchemy (bases normales). Transmutation: mágico con 1 mod. Alchemy: raro con 4 mods;
  // se aproxima como 4 extracciones independientes (prob. de que alguna sea el objetivo), sin repetir grupo.
  const baseNormal = item.rareza === 'Normal' && !corrupto;
  const pUno = baseNormal && tipoObj && pesoObjActual > 0 ? probAnadir(pesoObjActual, tipoObj, pesoPref, pesoSuf, true, true) : 0;
  const notaNormal = corrupto ? 'Item corrupto' : item.rareza !== 'Normal' ? 'Solo en items normales' : pUno <= 0 ? 'No disponible a este nivel' : undefined;
  resultados.push({
    metodo: 'transmutation', nombre: 'Orb of Transmutation', monedaNinja: 'Orb of Transmutation',
    prob: pUno, aplicable: pUno > 0, ...(notaNormal ? { nota: notaNormal } : { nota: 'Mágico con 1 mod' }),
  });
  const pAlq = pUno > 0 ? 1 - (1 - pUno) ** 4 : 0;
  resultados.push({
    metodo: 'alchemy', nombre: 'Orb of Alchemy', monedaNinja: 'Orb of Alchemy',
    prob: pAlq, aplicable: pAlq > 0, ...(notaNormal ? { nota: notaNormal } : { nota: 'Raro con 4 mods' }),
  });

  return resultados;
}

/** Calcula intentos esperados (1/prob) y coste esperado (precio / prob) en la divisa primaria. */
export function costeEsperado(prob: number, precioUnidadEnPrimaria?: number): CosteEsperado {
  if (!Number.isFinite(prob) || prob <= 0) return {};
  const intentos = 1 / prob;
  if (
    precioUnidadEnPrimaria !== undefined &&
    Number.isFinite(precioUnidadEnPrimaria) &&
    precioUnidadEnPrimaria >= 0
  ) {
    return { intentos, costePrimaria: precioUnidadEnPrimaria / prob };
  }
  return { intentos };
}

const FALLBACK_ID_DIVISA: Readonly<Record<string, string>> = {
  'Divine Orb': 'divine',
  'Exalted Orb': 'exalted',
  'Chaos Orb': 'chaos',
};

/** Precio de una moneda, esencia u omen en poe.ninja, en la divisa primaria. */
export function precioMoneda(nombre: string, ninja?: Pick<Ninja, 'buscarExchange' | 'divisas'>): number | undefined {
  if (!ninja || !nombre) return undefined;
  const precio = ninja.buscarExchange(nombre)?.valor;
  if (precio !== undefined) return precio;
  const idFallback = FALLBACK_ID_DIVISA[nombre];
  return idFallback ? ninja.divisas.aPrimaria(1, idFallback) : undefined;
}

/** Resuelve el precio de cada método y calcula el coste esperado. */
export function evaluarCostes(
  metodos: ProbabilidadMetodo[],
  ninja?: Pick<Ninja, 'buscarExchange' | 'divisas'>,
): FilaCrafteo[] {
  return metodos.map((m) => {
    const precio = precioMoneda(m.monedaNinja, ninja);
    const { intentos, costePrimaria } = costeEsperado(m.prob, precio);
    const costeTexto =
      costePrimaria !== undefined && ninja ? ninja.divisas.formatear(costePrimaria) : undefined;
    return {
      ...m,
      ...(intentos !== undefined ? { intentos } : {}),
      ...(costePrimaria !== undefined ? { costePrimaria } : {}),
      ...(costeTexto !== undefined ? { costeTexto } : {}),
    };
  });
}

/** Lista los grupos posibles del pool para el selector de objetivo, agrupables en Prefijos/Sufijos. */
export function gruposDisponibles(
  estado: EstadoCrafteo,
  opciones: { incluirPresentes?: boolean } = {},
): GrupoCrafteo[] {
  const nivelItem = estado.item.nivelItem ?? estado.modsPob.nivelItem ?? Infinity;
  const presentes = new Set<string>();
  if (!opciones.incluirPresentes) {
    for (const e of estado.emparejados) {
      if (e.modPob?.grupo) presentes.add(e.modPob.grupo);
    }
  }

  const porClave = new Map<string, { grupo: string; tipo: TipoAfijoPob; mods: ModPob[] }>();
  for (const m of estado.modsPob.pool) {
    if (m.peso <= 0 || m.nivel > nivelItem || !esTipoAfijo(m.tipo)) continue;
    if (presentes.has(m.grupo)) continue;
    const clave = `${m.tipo}:${m.grupo}`;
    const entrada = porClave.get(clave) ?? { grupo: m.grupo, tipo: m.tipo, mods: [] };
    entrada.mods.push(m);
    porClave.set(clave, entrada);
  }

  const salida: GrupoCrafteo[] = [];
  for (const { grupo, tipo, mods } of porClave.values()) {
    const ordenados = ordenarTiersGrupo(mods);
    if (ordenados.length === 0) continue;
    const tiers: TierGrupo[] = ordenados.map((mod, i) => ({
      tier: i + 1,
      mod,
      rangoTexto: formatearRangosDeModPob(mod),
    }));
    salida.push({
      grupo,
      tipo,
      etiqueta: ordenados[0].lineas.join(' / '),
      tiers,
      totalTiers: ordenados.length,
    });
  }

  salida.sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === 'Prefix' ? -1 : 1;
    return a.etiqueta.localeCompare(b.etiqueta, 'en');
  });
  return salida;
}

/** Filtra los métodos relevantes según la rareza del item para no saturar la tabla en la interfaz. */
export function metodosVisiblesParaRareza(
  filas: FilaCrafteo[],
  rareza: Item['rareza'],
): FilaCrafteo[] {
  return filas.filter((f) => {
    if (f.metodo === 'essence') return Boolean(f.esencia);
    if (rareza === 'Rare') return f.metodo === 'exalted' || f.metodo === 'chaos';
    if (rareza === 'Magic') return f.metodo === 'augmentation' || f.metodo === 'regal';
    if (rareza === 'Normal') return f.metodo === 'transmutation' || f.metodo === 'alchemy';
    return false;
  });
}

/** Formatea una lista de rangos numéricos (p. ej. `[{min: 20, max: 29}]` → `"20-29"`). */
export function formatearRangos(rangos: RangoMod[]): string {
  if (rangos.length === 0) return '';
  return rangos
    .map((r) => (Math.abs(r.min - r.max) < 1e-6 ? String(r.min) : `${r.min}-${r.max}`))
    .join(' a ');
}

export function formatearRangosDeModPob(mod: ModPob): string {
  const todos: RangoMod[] = [];
  for (const l of mod.lineas) {
    todos.push(...compilarLineaModPob(l).rangos);
  }
  return formatearRangos(todos);
}

/** Tooltip en español para la etiqueta `T#` de un mod emparejado. */
export function tituloTierEstimado(emp: ModEmparejado): string {
  if (emp.tier === undefined) return '';
  const prefijo = emp.tierEstimado ? 'Tier estimado' : 'Tier';
  const base = emp.totalTiers ? `${prefijo}: T${emp.tier} de ${emp.totalTiers}` : `${prefijo}: T${emp.tier}`;
  const rango = formatearRangos(emp.rangos);
  return rango ? `${base} · rango ${rango}` : base;
}

/** Texto compacto de prefijos/sufijos ocupados: «Prefijos 2/3 · Sufijos 1/3». */
export function resumenHuecosTexto(h: HuecosAfijos): string {
  return `Prefijos ${h.prefijosOcupados}/${h.maxPrefijos} · Sufijos ${h.sufijosOcupados}/${h.maxSufijos}`;
}

/** Formatea una probabilidad en [0, 1] como porcentaje en español (coma decimal). */
export function formatearProbabilidad(prob: number): string {
  if (!Number.isFinite(prob) || prob <= 0) return '0 %';
  if (prob >= 1) return '100 %';
  const pct = prob * 100;
  if (pct < 0.01) return '<0,01 %';
  const dec = pct >= 10 ? 1 : 2;
  return `${pct.toFixed(dec).replace('.', ',')} %`;
}

/** Formatea el número esperado de intentos en español. */
export function formatearIntentos(intentos?: number): string {
  if (intentos === undefined || !Number.isFinite(intentos) || intentos <= 0) return '—';
  if (Math.abs(intentos - 1) < 1e-6) return '1';
  if (intentos >= 100) return Math.round(intentos).toLocaleString('es-ES');
  const d = Math.abs(intentos - Math.round(intentos)) < 0.05 ? 0 : 1;
  return intentos.toFixed(d).replace('.', ',');
}
