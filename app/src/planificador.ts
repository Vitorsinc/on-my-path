// Planificador de crafteo: de una base (o de un item a medias) a los mods objetivo por la ruta de menor coste esperado.
//
// El item se resume en un estado pequeño: rareza, qué objetivos tiene ya, cuántos prefijos y sufijos sobrantes lleva
// y si ya está profanado (hueso de Abyss). Cada orbe, esencia, hueso u omen es una acción con su precio y sus
// resultados posibles. Se busca la política de menor coste esperado (proceso de decisión de Markov) y se simula
// para dar el rango típico y cuánta currency se gasta. Todo son estimaciones: GGG no publica los pesos reales.
import {
  afijosDistintos,
  esEsenciaDeRaro,
  type EsenciaPob,
  type EstadoCrafteo,
  type ModPob,
  type RespuestaModsPob,
  type TipoAfijoPob,
} from './crafteo';
import type { Item, Mod } from './item';

export interface ObjetivoPlan {
  grupo: string;
  tipo: TipoAfijoPob;
  /** Peor tier aceptable (1 = solo el mejor). */
  tierMin: number;
}

export interface EstadoPlan {
  rareza: 'Normal' | 'Magic' | 'Rare';
  /** Objetivos conseguidos, un bit por objetivo. */
  mascara: number;
  /** Objetivos que no pueden salir porque el item tiene su grupo en un tier peor (cuenta como sobrante). */
  bloqueados: number;
  prefijosSobrantes: number;
  sufijosSobrantes: number;
  profanado: boolean;
}

export interface PasoPlan {
  estado: EstadoPlan;
  /** Veces que se aplica este paso, de media, en un crafteo completo. */
  usos: number;
  accion: string;
  monedas: string[];
  /** Coste de una aplicación, en la divisa primaria. */
  coste: number;
  /** Probabilidad de acercarse: conseguir algún objetivo nuevo con esta aplicación. */
  probObjetivo: number;
  /** true si el paso es tirar el item y empezar con otra base. */
  reinicio: boolean;
}

export interface ResultadoPlan {
  costeMedio: number;
  /** El rango y las cifras de bases solo existen si la simulación ha podido completar suficientes crafteos. */
  p25?: number;
  p75?: number;
  /** Probabilidad de acabar con la primera base, sin empezar de nuevo. */
  probSinReiniciar?: number;
  basesMedias?: number;
  consumo: Array<{ moneda: string; usos: number; coste: number }>;
  pasos: PasoPlan[];
  /** Acción recomendada para el estado actual del item. */
  siguiente?: PasoPlan;
  /** true si el item ya cumple todos los objetivos. */
  completo: boolean;
  /** true con muchos objetivos: no se cuenta que un tier peor recién salido bloquee su mod (cifras algo optimistas). */
  aproximado: boolean;
  /** Monedas sin precio en poe.ninja, que no se han podido usar. */
  sinPrecio: string[];
}

export type FalloPlan = { error: string };

export const MAX_OBJETIVOS = 6;
/** Con más objetivos, seguir los bloqueos de cada uno multiplica los estados y el cálculo tarda medio minuto. */
const MAX_CON_BLOQUEOS = 4;
export const NOTA_PLAN =
  'Estimación: GGG no publica los pesos de los mods; se asume el mismo peso por mod. Los mods exclusivos de Abyss no se cuentan en los huesos.';

/** Hueso de Abyss que admite la clase del item (copia en inglés del juego). */
export function huesoDeClase(clase: string): 'Jawbone' | 'Rib' | 'Collarbone' | undefined {
  if (/^(Rings|Amulets|Belts)$/.test(clase)) return 'Collarbone';
  if (/^(Body Armours|Helmets|Gloves|Boots|Shields|Bucklers|Foci)$/.test(clase)) return 'Rib';
  if (/^(Bows|Crossbows|Wands|Staves|Quarterstaves|Sceptres|One Hand Maces|Two Hand Maces|Spears|Flails|Quivers|Talismans|One Hand Swords|Two Hand Swords|One Hand Axes|Two Hand Axes|Daggers|Claws)$/.test(clase)) return 'Jawbone';
  return undefined;
}

// ------------------------------------------------------------------ pesos

interface Pesos {
  /** Peso de los tiers aceptables de cada objetivo. */
  w: number[];
  /** Peso total del grupo de cada objetivo (aceptables o no). */
  grupo: number[];
  /** Peso de prefijos y sufijos que no son de ningún grupo objetivo, y cuántos grupos son. */
  pref: number;
  suf: number;
  gPref: number;
  gSuf: number;
}

function calcularPesos(pool: ModPob[], objetivos: ObjetivoPlan[], aceptados: Set<string>[], ilvl: number, minimo: number): Pesos {
  const p: Pesos = { w: objetivos.map(() => 0), grupo: objetivos.map(() => 0), pref: 0, suf: 0, gPref: 0, gSuf: 0 };
  const gp = new Set<string>();
  const gs = new Set<string>();
  for (const m of pool) {
    if (m.peso <= 0 || m.nivel > ilvl || m.nivel < minimo) continue;
    const i = objetivos.findIndex((o) => o.grupo === m.grupo && o.tipo === m.tipo);
    if (i >= 0) {
      p.grupo[i] += m.peso;
      if (aceptados[i].has(m.id)) p.w[i] += m.peso;
    } else if (m.tipo === 'Prefix') {
      p.pref += m.peso;
      gp.add(m.grupo);
    } else if (m.tipo === 'Suffix') {
      p.suf += m.peso;
      gs.add(m.grupo);
    }
  }
  p.gPref = gp.size;
  p.gSuf = gs.size;
  return p;
}

/** Tiers de un grupo disponibles a este nivel, del mejor (T1) al peor. */
export function tiersObjetivo(pool: ModPob[], o: Pick<ObjetivoPlan, 'grupo' | 'tipo'>, ilvl: number): ModPob[] {
  const vistos = new Map<string, ModPob>();
  for (const m of pool) if (m.grupo === o.grupo && m.tipo === o.tipo && m.peso > 0 && m.nivel <= ilvl) vistos.set(m.id, m);
  return [...vistos.values()].sort((a, b) => b.nivel - a.nivel || b.id.localeCompare(a.id));
}

// ------------------------------------------------------------------ modelo

type Lado = 'Prefix' | 'Suffix' | undefined;
/** Resultado: pares [estado, probabilidad]. */
type Dist = Map<number, number>;

interface Accion {
  nombre: string;
  monedas: string[];
  coste: number;
  aplicar: (s: number) => Dist | undefined;
}

interface Opcion { a: number; coste: number; s: Int32Array; p: Float64Array; propio: number }

const N = 0, M = 1, R = 2;

interface Fijos { mascara: number; pref: number; suf: number; bloqueo: number }

class Modelo {
  readonly k: number;
  readonly lleno: number;
  readonly mascPref: number;
  readonly mascSuf: number;
  acciones: Accion[] = [];
  opciones = new Map<number, Opcion[]>();

  constructor(
    readonly objetivos: ObjetivoPlan[],
    /** Mods fracturados (no se pueden quitar): objetivos ya fijados y sobrantes fijos por lado. */
    readonly fijos: Fijos,
  ) {
    this.k = objetivos.length;
    this.lleno = (1 << this.k) - 1;
    this.mascPref = objetivos.reduce((a, o, i) => (o.tipo === 'Prefix' ? a | (1 << i) : a), 0);
    this.mascSuf = this.lleno & ~this.mascPref;
  }

  id(r: number, m: number, jp: number, js: number, d: number, b: number): number {
    const n = this.lleno + 1;
    return (((((r * n + m) * n + b) * 4 + jp) * 4 + js) << 1) | d;
  }

  leer(s: number): [number, number, number, number, number, number] {
    const n = this.lleno + 1;
    const d = s & 1;
    let x = s >> 1;
    const js = x % 4; x = (x - js) / 4;
    const jp = x % 4; x = (x - jp) / 4;
    const b = x % n; x = (x - b) / n;
    const m = x % n;
    return [(x - m) / n, m, jp, js, d, b];
  }

  /** Añade un mod al azar. Solo del lado indicado si hay omen; `tres` = elegir entre tres opciones. */
  anadir(s: number, pesos: Pesos, lado?: Lado, tres = false): Dist | undefined {
    const [r, m, jp, js, d, b] = this.leer(s);
    const max = r === R ? 3 : r === M ? 1 : 0;
    const hayP = bits(m & this.mascPref) + jp < max && lado !== 'Suffix';
    const hayS = bits(m & this.mascSuf) + js < max && lado !== 'Prefix';
    if (!hayP && !hayS) return undefined;
    // Cada sobrante ajeno ocupa un grupo: se descuenta el peso medio de un grupo de su lado.
    const ajenosP = jp - bits(b & this.mascPref), ajenosS = js - bits(b & this.mascSuf);
    const restoP = hayP ? Math.max(0, pesos.pref * (1 - (pesos.gPref ? ajenosP / pesos.gPref : 0))) : 0;
    const restoS = hayS ? Math.max(0, pesos.suf * (1 - (pesos.gSuf ? ajenosS / pesos.gSuf : 0))) : 0;
    const libres: Array<{ i: number; w: number; malo: number; pref: boolean }> = [];
    let totalP = restoP, totalS = restoS;
    for (let i = 0; i < this.k; i++) {
      if ((m | b) & (1 << i)) continue;
      const pref = (this.mascPref & (1 << i)) !== 0;
      if (pref ? !hayP : !hayS) continue;
      if (pref) totalP += pesos.grupo[i]; else totalS += pesos.grupo[i];
      libres.push({ i, w: pesos.w[i], malo: pesos.grupo[i] - pesos.w[i], pref });
    }
    const total = totalP + totalS;
    if (total <= 0) return undefined;
    const dist: Dist = new Map();
    for (const pref of [true, false]) {
      const tl = pref ? totalP : totalS;
      if (tl <= 0) continue;
      const pLado = tl / total;
      const sobrante = (b2: number) => (pref ? this.id(r, m, jp + 1, js, d, b2) : this.id(r, m, jp, js + 1, d, b2));
      const suyos = libres.filter((l) => l.pref === pref).sort((a, c) => a.w - c.w);
      let acum = 0;
      let resto = 1;
      for (const l of suyos) {
        if (l.w <= 0) continue;
        // Con tres opciones se elige el objetivo más raro de los que salgan.
        const f0 = acum / tl, f1 = (acum + l.w) / tl;
        const p = tres ? (1 - f0) ** 3 - (1 - f1) ** 3 : f1 - f0;
        acum += l.w;
        resto -= p;
        sumar(dist, this.id(r, m | (1 << l.i), jp, js, d, b), pLado * p);
      }
      // Un objetivo que sale en un tier peor bloquea su grupo. Con tres opciones se elige otro mod antes que ese.
      if (!tres && this.k <= MAX_CON_BLOQUEOS) {
        for (const l of suyos) {
          if (l.malo <= 0) continue;
          resto -= l.malo / tl;
          sumar(dist, sobrante(b | (1 << l.i)), (pLado * l.malo) / tl);
        }
      }
      if (resto > 1e-12) sumar(dist, sobrante(b), pLado * resto);
    }
    return dist;
  }

  /** Quita un mod al azar (nunca los fracturados). */
  quitar(s: number, lado?: Lado): Dist | undefined {
    const [r, m, jp, js, d, b] = this.leer(s);
    const quitables: Array<[number, number]> = [];
    for (let i = 0; i < this.k; i++) {
      const bit = 1 << i;
      if (!(m & bit) || this.fijos.mascara & bit) continue;
      const pref = (this.mascPref & bit) !== 0;
      if (lado && (lado === 'Prefix') !== pref) continue;
      quitables.push([this.id(r, m & ~bit, jp, js, d, b), 1]);
    }
    for (const pref of [true, false]) {
      if (lado && (lado === 'Prefix') !== pref) continue;
      let n = pref ? jp - this.fijos.pref : js - this.fijos.suf;
      const menos = (b2: number) => (pref ? this.id(r, m, jp - 1, js, d, b2) : this.id(r, m, jp, js - 1, d, b2));
      const suLado = b & (pref ? this.mascPref : this.mascSuf) & ~this.fijos.bloqueo;
      for (let i = 0; i < this.k && n > 0; i++) {
        if (!(suLado & (1 << i))) continue;
        quitables.push([menos(b & ~(1 << i)), 1]);
        n--;
      }
      if (n > 0) quitables.push([menos(b), n]);
    }
    const total = quitables.reduce((a, [, x]) => a + x, 0);
    if (total === 0) return undefined;
    const dist: Dist = new Map();
    for (const [e, x] of quitables) sumar(dist, e, x / total);
    return dist;
  }

  conRareza(s: number, r: number): number {
    const [, m, jp, js, d, b] = this.leer(s);
    return this.id(r, m, jp, js, d, b);
  }

  /** Encadena: aplica `f` a cada resultado. Si en alguno no se puede, ese resultado se queda como está. */
  luego(dist: Dist | undefined, f: (s: number) => Dist | undefined): Dist | undefined {
    if (!dist) return undefined;
    const salida: Dist = new Map();
    for (const [s, p] of dist) {
      const sig = f(s);
      if (!sig) sumar(salida, s, p);
      else for (const [s2, p2] of sig) sumar(salida, s2, p * p2);
    }
    return salida;
  }

  opcionesDe(s: number): Opcion[] {
    let lista = this.opciones.get(s);
    if (lista) return lista;
    lista = [];
    const [, m] = this.leer(s);
    if (m !== this.lleno) {
      this.acciones.forEach((accion, a) => {
        const dist = accion.aplicar(s);
        if (!dist) return;
        const propio = dist.get(s) ?? 0;
        if (propio > 1 - 1e-9) return;
        const otros = [...dist].filter(([e]) => e !== s);
        lista!.push({
          a, coste: accion.coste, propio,
          s: Int32Array.from(otros.map(([e]) => e)),
          p: Float64Array.from(otros.map(([, p]) => p)),
        });
      });
    }
    this.opciones.set(s, lista);
    return lista;
  }

  alcanzables(inicio: number): number[] {
    const vistos = new Set([inicio]);
    const cola = [inicio];
    for (let i = 0; i < cola.length; i++) {
      for (const o of this.opcionesDe(cola[i])) for (const e of o.s) if (!vistos.has(e)) { vistos.add(e); cola.push(e); }
    }
    return cola;
  }
}

function bits(x: number): number {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
}

function sumar(d: Dist, s: number, p: number) {
  if (p > 0) d.set(s, (d.get(s) ?? 0) + p);
}

// ------------------------------------------------------------------ resolución

/** Los estados alcanzables y sus opciones en vectores planos: se recorren miles de veces. */
interface Grafo {
  estados: number[];
  pos: Map<number, number>;
  hecho: Uint8Array;
  /** Opciones del estado i: de opDe[i] a opDe[i + 1]. */
  opDe: Int32Array;
  coste: Float64Array;
  /** Probabilidad de salir del estado con esa opción. */
  sale: Float64Array;
  /** Resultados de la opción o: de resDe[o] a resDe[o + 1]. */
  resDe: Int32Array;
  resP: Float64Array;
  resI: Int32Array;
  /** Orden de recorrido: primero los estados más cerca del final. */
  orden: Int32Array;
}

function grafo(mod: Modelo, estados: number[]): Grafo {
  const pos = new Map(estados.map((s, i) => [s, i]));
  const conseguidos = estados.map((s) => mod.leer(s)[1]);
  const hecho = Uint8Array.from(conseguidos, (m) => (m === mod.lleno ? 1 : 0));
  const opDe = new Int32Array(estados.length + 1);
  const coste: number[] = [], sale: number[] = [], resDe: number[] = [0], resP: number[] = [], resI: number[] = [];
  estados.forEach((s, i) => {
    for (const o of mod.opcionesDe(s)) {
      coste.push(o.coste);
      sale.push(1 - o.propio);
      for (let j = 0; j < o.s.length; j++) { resP.push(o.p[j]); resI.push(pos.get(o.s[j])!); }
      resDe.push(resP.length);
    }
    opDe[i + 1] = coste.length;
  });
  const orden = Int32Array.from(estados.map((_, i) => i).sort((a, b) => bits(conseguidos[b]) - bits(conseguidos[a])));
  return {
    estados, pos, hecho, opDe, orden,
    coste: Float64Array.from(coste), sale: Float64Array.from(sale),
    resDe: Int32Array.from(resDe), resP: Float64Array.from(resP), resI: Int32Array.from(resI),
  };
}

/**
 * Coste mínimo desde cada estado si empezar de nuevo cuesta `reinicio`. Escribe la opción elegida en `pol`
 * (número de opción dentro del grafo, o -1 para empezar con otra base) y parte de los valores de `v`.
 */
function resolver(g: Grafo, reinicio: number, sinReinicio: number, v: Float64Array, pol: Int32Array): void {
  const fijo = g.pos.get(sinReinicio) ?? -1;
  for (let vuelta = 0; vuelta < 3000; vuelta++) {
    let cambio = 0;
    for (let k = 0; k < g.orden.length; k++) {
      const i = g.orden[k];
      if (g.hecho[i]) { v[i] = 0; continue; }
      let mejor = i === fijo ? Infinity : reinicio;
      let cual = -1;
      for (let o = g.opDe[i]; o < g.opDe[i + 1]; o++) {
        let c = g.coste[o];
        for (let j = g.resDe[o]; j < g.resDe[o + 1]; j++) c += g.resP[j] * v[g.resI[j]];
        c /= g.sale[o];
        if (c < mejor - 1e-12) { mejor = c; cual = o; }
      }
      if (mejor === Infinity) mejor = reinicio;
      const dif = Math.abs(mejor - v[i]) / Math.max(1e-9, mejor);
      if (dif > cambio) cambio = dif;
      v[i] = mejor;
      pol[i] = cual;
    }
    if (cambio < 1e-5) break;
  }
}

/** Para una política fija: coste hasta acabar o reiniciar (`c`) y probabilidad de reiniciar (`q`) de cada estado. */
function evaluar(g: Grafo, pol: Int32Array, c: Float64Array, q: Float64Array): void {
  for (let i = 0; i < pol.length; i++) if (g.hecho[i] || pol[i] < 0) { c[i] = 0; q[i] = g.hecho[i] ? 0 : 1; }
  for (let vuelta = 0; vuelta < 20000; vuelta++) {
    let cambio = 0;
    for (let k = 0; k < g.orden.length; k++) {
      const i = g.orden[k];
      const o = pol[i];
      if (g.hecho[i] || o < 0) continue;
      let nc = g.coste[o], nq = 0;
      for (let j = g.resDe[o]; j < g.resDe[o + 1]; j++) { nc += g.resP[j] * c[g.resI[j]]; nq += g.resP[j] * q[g.resI[j]]; }
      nc /= g.sale[o]; nq /= g.sale[o];
      const dif = Math.max(Math.abs(nc - c[i]) / Math.max(1e-9, nc), Math.abs(nq - q[i]));
      if (dif > cambio) cambio = dif;
      c[i] = nc; q[i] = nq;
    }
    if (cambio < 1e-7) break;
  }
}

/** Coste esperado desde una base nueva, contando que se puede tirar y empezar otra vez. */
function costeDesdeBase(mod: Modelo, base: number, precioBase: number): { coste: number; g: Grafo; pol: Int32Array } | undefined {
  const g = grafo(mod, mod.alcanzables(base));
  if (!g.hecho.includes(1)) return undefined;
  const i = g.pos.get(base)!;
  const n = g.estados.length;
  const v = new Float64Array(n), c = new Float64Array(n), q = new Float64Array(n);
  const pol = new Int32Array(n);
  // Iteración de políticas sobre el coste de reiniciar: cada política se evalúa exacta y se vuelve a optimizar.
  let total = SIN_RUTA;
  const elegida = new Int32Array(n);
  let hay = false;
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    resolver(g, total + precioBase, base, v, pol);
    evaluar(g, pol, c, q);
    if (q[i] > 1 - 1e-9) break;
    const nuevo = (c[i] + q[i] * precioBase) / (1 - q[i]);
    const mejora = total - nuevo;
    if (!hay || mejora > 0) { elegida.set(pol); hay = true; }
    total = Math.min(total, nuevo);
    if (mejora <= 1e-3 * total) break;
  }
  return hay ? { coste: total, g, pol: elegida } : undefined;
}

/** Política: la opción (número dentro del grafo) elegida en cada estado. */
interface Politica { g: Grafo; pol: Int32Array<ArrayBufferLike> }

/** Opción elegida para el estado, como índice en `opcionesDe`; -1 = empezar con otra base. */
function opcion({ g, pol }: Politica, s: number): number {
  const i = g.pos.get(s);
  return i === undefined || pol[i] < 0 ? -1 : pol[i] - g.opDe[i];
}

/** Generador reproducible: el mismo plan da siempre las mismas cifras. */
function aleatorio(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ acciones del juego

interface Contexto {
  mods: RespuestaModsPob;
  clase: string;
  ilvl: number;
  objetivos: ObjetivoPlan[];
  aceptados: Set<string>[];
  /** Precio de una moneda en la divisa primaria, o undefined si no se conoce. */
  precio: (nombre: string) => number | undefined;
}

function crearAcciones(mod: Modelo, ctx: Contexto): string[] {
  const sinPrecio = new Set<string>();
  const cachePesos = new Map<number, Pesos>();
  const pesos = (minimo: number) => {
    let p = cachePesos.get(minimo);
    if (!p) cachePesos.set(minimo, (p = calcularPesos(ctx.mods.pool, ctx.objetivos, ctx.aceptados, ctx.ilvl, minimo)));
    return p;
  };
  const poner = (nombre: string, monedas: string[], aplicar: Accion['aplicar']) => {
    let coste = 0;
    for (const m of monedas) {
      const c = ctx.precio(m);
      if (c === undefined) { sinPrecio.add(m); return; }
      coste += c;
    }
    mod.acciones.push({ nombre, monedas, coste, aplicar });
  };
  const si = (rareza: number, f: (s: number) => Dist | undefined) => (s: number) => (mod.leer(s)[0] === rareza ? f(s) : undefined);
  const LADOS = [['Sinistral', 'Prefix'], ['Dextral', 'Suffix']] as const;

  // Nivel mínimo de mod de las versiones Greater y Perfect.
  const bajos: Array<[string, number]> = [['', 0], ['Greater ', 44], ['Perfect ', 70]];
  const altos: Array<[string, number]> = [['', 0], ['Greater ', 35], ['Perfect ', 50]];

  for (const [v, min] of bajos) {
    if (min > ctx.ilvl) continue;
    poner(`${v}Orb of Transmutation`, [`${v}Orb of Transmutation`], si(N, (s) => mod.anadir(mod.conRareza(s, M), pesos(min))));
    poner(`${v}Orb of Augmentation`, [`${v}Orb of Augmentation`], si(M, (s) => mod.anadir(s, pesos(min))));
  }
  poner('Orb of Alchemy', ['Orb of Alchemy'], si(N, (s) => {
    let d: Dist | undefined = new Map([[mod.conRareza(s, R), 1]]);
    for (let i = 0; i < 4; i++) d = mod.luego(d, (e) => mod.anadir(e, pesos(0)));
    return d;
  }));

  for (const [v, min] of altos) {
    if (min > ctx.ilvl) continue;
    const ex = `${v}Exalted Orb`, ch = `${v}Chaos Orb`, p = pesos(min);
    poner(`${v}Regal Orb`, [`${v}Regal Orb`], si(M, (s) => mod.anadir(mod.conRareza(s, R), p)));
    poner(ex, [ex], si(R, (s) => mod.anadir(s, p)));
    poner(`${ex} + Omen of Greater Exaltation`, [ex, 'Omen of Greater Exaltation'], si(R, (s) => mod.luego(mod.anadir(s, p), (e) => mod.anadir(e, p))));
    poner(ch, [ch], si(R, (s) => mod.luego(mod.quitar(s), (e) => mod.anadir(e, p))));
    for (const [o, lado] of LADOS) {
      poner(`${ex} + Omen of ${o} Exaltation`, [ex, `Omen of ${o} Exaltation`], si(R, (s) => mod.anadir(s, p, lado)));
      poner(`${ch} + Omen of ${o} Erasure`, [ch, `Omen of ${o} Erasure`], si(R, (s) => mod.luego(mod.quitar(s, lado), (e) => mod.anadir(e, p))));
    }
  }

  // Annulment también funciona sobre mágicos; con un omen, solo quita de un lado.
  poner('Orb of Annulment', ['Orb of Annulment'], (s) => (mod.leer(s)[0] === N ? undefined : mod.quitar(s)));
  for (const [o, lado] of LADOS) {
    poner(`Orb of Annulment + Omen of ${o} Annulment`, ['Orb of Annulment', `Omen of ${o} Annulment`], si(R, (s) => mod.quitar(s, lado)));
  }

  // Esencias que dan un objetivo en un tier aceptable: la más barata de cada clase.
  ctx.objetivos.forEach((obj, i) => {
    const tiers = tiersObjetivo(ctx.mods.pool, obj, ctx.ilvl);
    const peor = tiers[Math.min(obj.tierMin, tiers.length) - 1];
    const validas = ctx.mods.esencias.filter((e) => daObjetivo(e, obj, peor));
    const barata = (lista: EsenciaPob[]) => {
      const conPrecio = lista.filter((e) => { const c = ctx.precio(e.nombre); if (c === undefined) sinPrecio.add(e.nombre); return c !== undefined; });
      return conPrecio.sort((a, b) => ctx.precio(a.nombre)! - ctx.precio(b.nombre)!)[0];
    };
    const garantizar = (s: number): Dist | undefined => {
      const [r, m, jp, js, d, b] = mod.leer(s);
      if ((m | b) & (1 << i)) return undefined;
      const ocupados = obj.tipo === 'Prefix' ? bits(m & mod.mascPref) + jp : bits(m & mod.mascSuf) + js;
      return ocupados < 3 ? new Map([[mod.id(r, m | (1 << i), jp, js, d, b), 1]]) : undefined;
    };
    const deMagico = barata(validas.filter((e) => !esEsenciaDeRaro(e.nombre)));
    if (deMagico) poner(deMagico.nombre, [deMagico.nombre], si(M, (s) => garantizar(mod.conRareza(s, R))));
    const deRaro = barata(validas.filter((e) => esEsenciaDeRaro(e.nombre)));
    if (deRaro) {
      // Necesita hueco de su tipo después de quitar: si su lado está lleno, hace falta el omen de ese lado.
      const usar = (s: number, lado?: Lado) => {
        const [, m, , , , b] = mod.leer(s);
        if ((m | b) & (1 << i)) return undefined;
        const quitado = mod.quitar(s, lado);
        if (!quitado || [...quitado.keys()].some((e) => !garantizar(e))) return undefined;
        return mod.luego(quitado, garantizar);
      };
      poner(deRaro.nombre, [deRaro.nombre], si(R, (s) => usar(s)));
      for (const [o, lado] of LADOS) {
        poner(`${deRaro.nombre} + Omen of ${o} Crystallisation`, [deRaro.nombre, `Omen of ${o} Crystallisation`], si(R, (s) => usar(s, lado)));
      }
    }
  });

  // Huesos de Abyss: añaden un mod a elegir entre tres, una sola vez por item. Con el item lleno, antes quitan uno.
  const hueso = huesoDeClase(ctx.clase);
  if (hueso) {
    const tipos: Array<[string, number]> = [...(ctx.ilvl <= 64 ? [['Gnawed', 0] as [string, number]] : []), ['Preserved', 0], ['Ancient', 40]];
    for (const [t, min] of tipos) {
      const nombre = `${t} ${hueso}`;
      const profanar = (s: number, lado?: Lado): Dist | undefined => {
        const [r, m, jp, js, d] = mod.leer(s);
        if (d) return undefined;
        const lleno = bits(m) + jp + js >= 6;
        const marcar = (e: number) => { const [, m2, jp2, js2, , b2] = mod.leer(e); return mod.id(r, m2, jp2, js2, 1, b2); };
        const base: Dist | undefined = lleno ? mod.quitar(s, lado) : new Map([[s, 1]]);
        if (!base) return undefined;
        const salida: Dist = new Map();
        for (const [e, p] of base) {
          const sig = mod.anadir(e, pesos(min), lado, true);
          if (!sig) return undefined;
          for (const [e2, p2] of sig) sumar(salida, marcar(e2), p * p2);
        }
        return salida;
      };
      poner(nombre, [nombre], si(R, (s) => profanar(s)));
      for (const [o, lado] of LADOS) {
        poner(`${nombre} + Omen of ${o} Necromancy`, [nombre, `Omen of ${o} Necromancy`], si(R, (s) => profanar(s, lado)));
      }
    }
  }
  return [...sinPrecio];
}

function daObjetivo(e: EsenciaPob, o: ObjetivoPlan, peor?: ModPob): boolean {
  return e.mod.grupo === o.grupo && (!e.mod.tipo || e.mod.tipo === o.tipo) && (!peor || e.mod.id === peor.id || e.mod.nivel >= peor.nivel);
}

// ------------------------------------------------------------------ entrada pública

const SIN_RUTA = 1e12;
/** Tope de tiradas simuladas en total: con objetivos casi imposibles la simulación no puede colgar la app. */
const MAX_TIRADAS = 3_000_000;

/** Todo lo que el plan puede llegar a gastar en este item: para pedir sus precios antes de calcular. */
export function monedasDelPlan(mods: RespuestaModsPob, clase: string): string[] {
  const orbes = ['Orb of Transmutation', 'Orb of Augmentation', 'Regal Orb', 'Exalted Orb', 'Chaos Orb']
    .flatMap((o) => [o, `Greater ${o}`, `Perfect ${o}`]);
  const omens = ['Sinistral', 'Dextral'].flatMap((l) => ['Exaltation', 'Annulment', 'Erasure', 'Crystallisation', 'Necromancy'].map((x) => `Omen of ${l} ${x}`));
  const hueso = huesoDeClase(clase);
  const huesos = hueso ? ['Gnawed', 'Preserved', 'Ancient'].map((t) => `${t} ${hueso}`) : [];
  return [...orbes, 'Orb of Alchemy', 'Orb of Annulment', 'Omen of Greater Exaltation', ...omens, ...huesos, ...new Set(mods.esencias.map((e) => e.nombre))];
}

/** Estado del item respecto a los objetivos, con lo que lleva fracturado aparte. */
export function estadoDeItem(c: EstadoCrafteo, objetivos: ObjetivoPlan[]): { estado: EstadoPlan; fijos: Fijos } {
  const estado: EstadoPlan = {
    rareza: c.item.rareza === 'Rare' ? 'Rare' : c.item.rareza === 'Magic' ? 'Magic' : 'Normal',
    mascara: 0, bloqueados: 0, prefijosSobrantes: 0, sufijosSobrantes: 0, profanado: false,
  };
  const fijos = { mascara: 0, pref: 0, suf: 0, bloqueo: 0 };
  const ilvl = c.item.nivelItem ?? c.modsPob.nivelItem;
  const sinLado: boolean[] = [];
  for (const e of afijosDistintos(c.emparejados)) {
    const fijo = e.mod.tipo === 'fractured';
    if (e.mod.tipo === 'desecrated') estado.profanado = true;
    const i = objetivos.findIndex((o) => {
      if (e.modPob?.grupo !== o.grupo || e.modPob.tipo !== o.tipo) return false;
      const tiers = tiersObjetivo(c.modsPob.pool, o, ilvl);
      const peor = tiers[Math.min(o.tierMin, tiers.length) - 1];
      return !peor || e.modPob.nivel >= peor.nivel;
    });
    if (i >= 0 && !(estado.mascara & (1 << i))) {
      estado.mascara |= 1 << i;
      if (fijo) fijos.mascara |= 1 << i;
      continue;
    }
    const g = objetivos.findIndex((o) => e.modPob?.grupo === o.grupo && e.modPob.tipo === o.tipo);
    if (g >= 0 && !(estado.mascara & (1 << g))) {
      estado.bloqueados |= 1 << g;
      if (fijo) fijos.bloqueo |= 1 << g;
    }
    if (e.afijo === 'prefix') {
      estado.prefijosSobrantes++;
      if (fijo) fijos.pref++;
    } else if (e.afijo === 'suffix') {
      estado.sufijosSobrantes++;
      if (fijo) fijos.suf++;
    } else sinLado.push(fijo);
  }
  // Mods que no se reconocen: ocupan hueco en el lado con más sitio.
  const del = (t: TipoAfijoPob) => objetivos.filter((o, i) => o.tipo === t && estado.mascara & (1 << i)).length;
  for (const fijo of sinLado) {
    if (del('Prefix') + estado.prefijosSobrantes <= del('Suffix') + estado.sufijosSobrantes) {
      estado.prefijosSobrantes++; if (fijo) fijos.pref++;
    } else { estado.sufijosSobrantes++; if (fijo) fijos.suf++; }
  }
  const tope = estado.rareza === 'Rare' ? 3 : 1;
  estado.prefijosSobrantes = Math.min(estado.prefijosSobrantes, Math.max(0, tope - del('Prefix')));
  estado.sufijosSobrantes = Math.min(estado.sufijosSobrantes, Math.max(0, tope - del('Suffix')));
  return { estado, fijos };
}

/** Lo que se le pasa al hilo de cálculo: igual que `planificar`, con los precios ya resueltos. */
export interface PeticionPlan {
  crafteo: EstadoCrafteo;
  objetivos: ObjetivoPlan[];
  precios: Record<string, number>;
  precioBase: number;
}

export interface OpcionesPlan {
  precio: (nombre: string) => number | undefined;
  /** Precio de otra base igual, en la divisa primaria. */
  precioBase: number;
  simulaciones?: number;
}

export function planificar(c: EstadoCrafteo, objetivos: ObjetivoPlan[], op: OpcionesPlan): ResultadoPlan | FalloPlan {
  if (c.item.corrupto) return { error: 'El item está corrupto: no admite crafteo.' };
  if (objetivos.length === 0) return { error: 'Añade al menos un mod objetivo.' };
  if (objetivos.length > MAX_OBJETIVOS) return { error: `Máximo ${MAX_OBJETIVOS} mods objetivo.` };
  if (new Set(objetivos.map((o) => `${o.tipo}:${o.grupo}`)).size < objetivos.length) return { error: 'Hay un mod objetivo repetido.' };
  if (objetivos.filter((o) => o.tipo === 'Prefix').length > 3 || objetivos.filter((o) => o.tipo === 'Suffix').length > 3) {
    return { error: 'Un item raro admite como máximo 3 prefijos y 3 sufijos.' };
  }
  const ilvl = c.item.nivelItem ?? c.modsPob.nivelItem;
  const aceptados: Set<string>[] = [];
  for (const o of objetivos) {
    const tiers = tiersObjetivo(c.modsPob.pool, o, ilvl);
    if (!tiers.length) return { error: 'Alguno de los mods no puede salir en esta base con su nivel de item.' };
    aceptados.push(new Set(tiers.slice(0, Math.max(1, o.tierMin)).map((m) => m.id)));
  }
  const ctx: Contexto = { mods: c.modsPob, clase: c.item.clase, ilvl, objetivos, aceptados, precio: op.precio };
  const { estado, fijos } = estadoDeItem(c, objetivos);

  // Desde una base nueva (sin mods fracturados).
  const nuevo = new Modelo(objetivos, { mascara: 0, pref: 0, suf: 0, bloqueo: 0 });
  const sinPrecio = crearAcciones(nuevo, ctx);
  const base = nuevo.id(N, 0, 0, 0, 0, 0);
  const desdeBase = costeDesdeBase(nuevo, base, op.precioBase);

  // Desde el item tal como está: tirarlo cuesta otra base más todo el crafteo desde cero.
  const actual = new Modelo(objetivos, fijos);
  crearAcciones(actual, ctx);
  const inicio = actual.id(estado.rareza === 'Rare' ? R : estado.rareza === 'Magic' ? M : N, estado.mascara, estado.prefijosSobrantes, estado.sufijosSobrantes, estado.profanado ? 1 : 0, estado.bloqueados);
  const completo = estado.mascara === actual.lleno;
  const g = grafo(actual, actual.alcanzables(inicio));
  if (!desdeBase && !g.hecho.includes(1)) {
    return { error: sinPrecio.length > 20 ? 'Faltan los precios de poe.ninja: espera a que carguen y prueba otra vez.' : 'No hay ninguna ruta que consiga todos esos mods.' };
  }
  const reinicio = desdeBase ? desdeBase.coste + op.precioBase : SIN_RUTA;
  const v = new Float64Array(g.estados.length).fill(desdeBase ? 0 : SIN_RUTA);
  const polActual = new Int32Array(g.estados.length);
  resolver(g, reinicio, desdeBase && inicio !== base ? -1 : inicio, v, polActual);
  const costeMedio = completo ? 0 : v[g.pos.get(inicio)!];
  if (costeMedio >= SIN_RUTA / 100) return { error: 'No hay ninguna ruta razonable para conseguir todos esos mods.' };

  // Simulación: rango típico, consumo y pasos más usados. El coste medio sale del cálculo exacto, no de aquí.
  const azar = aleatorio(20261219);
  const n = op.simulaciones ?? 2000;
  const totales: number[] = [];
  const consumo = new Map<string, number>();
  const visitas = new Map<string, { m: Modelo; s: number; o: number; n: number }>();
  const sinFijos = !fijos.mascara && !fijos.pref && !fijos.suf;
  let bases = 0, sinReiniciar = 0, presupuesto = MAX_TIRADAS;
  while (totales.length < n && presupuesto > 0) {
    let m = actual, s = inicio, pol: Politica = { g, pol: polActual }, coste = 0, reinicios = 0;
    const gasto: string[][] = [];
    for (; presupuesto > 0 && m.leer(s)[1] !== m.lleno; presupuesto--) {
      const o = opcion(pol, s);
      // Sin mods fracturados, el mismo estado es el mismo paso en el item actual y en una base nueva.
      const clave = `${sinFijos || m === nuevo ? '' : 'a'}|${s}|${o}`;
      const visita = visitas.get(clave) ?? { m, s, o, n: 0 };
      visita.n++;
      visitas.set(clave, visita);
      if (o < 0) {
        if (!desdeBase) break;
        coste += op.precioBase; reinicios++;
        m = nuevo; s = base; pol = desdeBase;
        continue;
      }
      const opc = m.opcionesDe(s)[o];
      coste += opc.coste;
      gasto.push(m.acciones[opc.a].monedas);
      let x = azar() - opc.propio;
      if (x < 0) continue;
      let j = 0;
      while (j < opc.p.length - 1 && (x -= opc.p[j]) >= 0) j++;
      s = opc.s[j];
    }
    if (m.leer(s)[1] !== m.lleno) break; // presupuesto agotado a medias: ese crafteo no cuenta
    totales.push(coste);
    for (const monedas of gasto) for (const mon of monedas) consumo.set(mon, (consumo.get(mon) ?? 0) + 1);
    bases += reinicios;
    if (!reinicios) sinReiniciar++;
  }
  totales.sort((a, b) => a - b);
  const hechos = totales.length;

  const describir = (m: Modelo, s: number, o: number, usos: number): PasoPlan => {
    const [r, mascara, jp, js, d, b] = m.leer(s);
    const e: EstadoPlan = { rareza: r === R ? 'Rare' : r === M ? 'Magic' : 'Normal', mascara, bloqueados: b, prefijosSobrantes: jp, sufijosSobrantes: js, profanado: d === 1 };
    if (o < 0) return { estado: e, usos, accion: 'Empezar con otra base', monedas: [], coste: op.precioBase, probObjetivo: 0, reinicio: true };
    const opc = m.opcionesDe(s)[o];
    const a = m.acciones[opc.a];
    let prob = 0;
    opc.s.forEach((x, j) => { if (bits(m.leer(x)[1]) > bits(mascara)) prob += opc.p[j]; });
    return { estado: e, usos, accion: a.nombre, monedas: a.monedas, coste: a.coste, probObjetivo: prob, reinicio: false };
  };
  // Se juntan los estados que se leen igual (solo cambia qué grupo está bloqueado) y se muestran los más usados.
  const juntos = new Map<string, PasoPlan>();
  for (const x of visitas.values()) {
    const p = describir(x.m, x.s, x.o, x.n / Math.max(1, hechos));
    const e = p.estado;
    const clave = `${e.rareza}|${e.mascara}|${e.prefijosSobrantes}|${e.sufijosSobrantes}|${e.profanado}|${p.accion}`;
    const previo = juntos.get(clave);
    if (!previo) juntos.set(clave, p);
    else {
      previo.probObjetivo = (previo.probObjetivo * previo.usos + p.probObjetivo * p.usos) / (previo.usos + p.usos);
      previo.usos += p.usos;
    }
  }
  const pasos = [...juntos.values()]
    .sort((a, b) => b.usos - a.usos)
    .slice(0, 8)
    .sort((a, b) => RANGO[a.estado.rareza] - RANGO[b.estado.rareza] || bits(a.estado.mascara) - bits(b.estado.mascara) || b.usos - a.usos);

  const fiable = hechos >= Math.min(n, 100);
  return {
    costeMedio,
    ...(fiable
      ? {
          p25: totales[Math.floor(hechos * 0.25)],
          p75: totales[Math.floor(hechos * 0.75)],
          probSinReiniciar: sinReiniciar / hechos,
          basesMedias: bases / hechos,
        }
      : {}),
    consumo: fiable ? [...consumo].map(([moneda, usos]) => ({ moneda, usos: usos / hechos, coste: (usos / hechos) * (op.precio(moneda) ?? 0) })).sort((a, b) => b.coste - a.coste) : [],
    pasos,
    ...(completo ? {} : { siguiente: describir(actual, inicio, opcion({ g, pol: polActual }, inicio), 1) }),
    completo,
    aproximado: objetivos.length > MAX_CON_BLOQUEOS,
    sinPrecio,
  };
}

const RANGO = { Normal: 0, Magic: 1, Rare: 2 } as const;

/** Texto del estado: «Raro con 2 de 3 objetivos y 1 prefijo sobrante». */
export function textoEstado(e: EstadoPlan, total: number): string {
  const r = e.rareza === 'Rare' ? 'Raro' : e.rareza === 'Magic' ? 'Mágico' : 'Base normal';
  if (e.rareza === 'Normal') return r;
  const sobra = [
    e.prefijosSobrantes ? `${e.prefijosSobrantes} ${e.prefijosSobrantes === 1 ? 'prefijo' : 'prefijos'}` : '',
    e.sufijosSobrantes ? `${e.sufijosSobrantes} ${e.sufijosSobrantes === 1 ? 'sufijo' : 'sufijos'}` : '',
  ].filter(Boolean).join(' y ');
  return `${r} con ${bits(e.mascara)} de ${total} objetivos${sobra ? ` y de sobra ${sobra}` : ''}`;
}

/** Item ficticio con los objetivos en su peor tirada aceptable, para buscar en el trade cuánto cuesta hecho. */
export function itemObjetivo(item: Item, mods: RespuestaModsPob, objetivos: ObjetivoPlan[]): Item {
  const ilvl = item.nivelItem ?? mods.nivelItem;
  const lista: Mod[] = [];
  for (const o of objetivos) {
    const tiers = tiersObjetivo(mods.pool, o, ilvl);
    const peor = tiers[Math.min(o.tierMin, tiers.length) - 1];
    for (const linea of peor?.lineas ?? []) {
      const texto = linea.replace(/\((-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\)/g, '$1');
      lista.push({ texto, tipo: 'explicit', valores: (texto.match(/\d+(?:\.\d+)?/g) ?? []).map(Number), afijo: o.tipo === 'Prefix' ? 'prefix' : 'suffix' });
    }
  }
  return { ...item, base: mods.base, rareza: 'Rare', corrupto: false, mods: lista, texto: '' };
}

// ------------------------------------------------------------------ plan guardado (compartido por overlay y ventana principal)

export interface PlanGuardado {
  base: string;
  clase: string;
  objetivos: ObjetivoPlan[];
  /** Precio de otra base, en exaltados. */
  precioBaseEx: number;
}

export const CLAVE_PLAN = 'onmypath.plan';

export function leerPlan(storage: Pick<Storage, 'getItem'> = localStorage): PlanGuardado | null {
  try {
    const p = JSON.parse(storage.getItem(CLAVE_PLAN) ?? 'null') as PlanGuardado | null;
    if (!p || typeof p.base !== 'string' || !Array.isArray(p.objetivos)) return null;
    const objetivos = p.objetivos.filter((o) => o && typeof o.grupo === 'string' && (o.tipo === 'Prefix' || o.tipo === 'Suffix') && o.tierMin >= 1).slice(0, MAX_OBJETIVOS);
    return { base: p.base, clase: String(p.clase ?? ''), objetivos, precioBaseEx: Number.isFinite(p.precioBaseEx) && p.precioBaseEx >= 0 ? p.precioBaseEx : 1 };
  } catch {
    return null;
  }
}

export function guardarPlan(p: PlanGuardado | null, storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  if (p && p.objetivos.length) storage.setItem(CLAVE_PLAN, JSON.stringify(p));
  else storage.removeItem(CLAVE_PLAN);
}
