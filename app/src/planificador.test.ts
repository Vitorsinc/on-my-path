import { describe, expect, it } from 'vitest';
import type { EstadoCrafteo, ModPob, RespuestaModsPob } from './crafteo';
import { analizarCrafteo } from './crafteo';
import { estadoDeItem, huesoDeClase, itemObjetivo, planificar, textoEstado, type ObjetivoPlan, type ResultadoPlan } from './planificador';
import type { Item, Mod } from './item';
import anillo from './test/pob-mods-anillo.json';

const mod = (id: string, tipo: 'Prefix' | 'Suffix', grupo: string, nivel = 1, linea = `+(1-5) to ${id}`): ModPob => ({ id, tipo, grupo, afijo: id, nivel, peso: 1, lineas: [linea], tags: [] });
const item = (rareza: Item['rareza'], mods: Mod[] = [], clase = 'Jewels'): Item => ({ idioma: 'en', clase, rareza, nombre: 'X', base: 'Base', nivelItem: 80, corrupto: false, sinIdentificar: false, mods, texto: '' });
const estado = (it: Item, pool: ModPob[], esencias: RespuestaModsPob['esencias'] = []): EstadoCrafteo =>
  analizarCrafteo(it, { base: 'Base', tipo: 'Jewel', rareza: it.rareza, nivelItem: 80, tags: [], pool, esencias });
const ok = (r: ReturnType<typeof planificar>): ResultadoPlan => { if ('error' in r) throw new Error(r.error); return r; };
const solo = (precios: Record<string, number>) => (n: string) => precios[n];

// Dos prefijos y dos sufijos, cada uno de un grupo.
const POOL = [mod('A', 'Prefix', 'A'), mod('B', 'Prefix', 'B'), mod('C', 'Suffix', 'C'), mod('D', 'Suffix', 'D')];
const A: ObjetivoPlan = { grupo: 'A', tipo: 'Prefix', tierMin: 1 };
const C: ObjetivoPlan = { grupo: 'C', tipo: 'Suffix', tierMin: 1 };

describe('planificador', () => {
  it('coincide con la cuenta a mano: transmutar hasta que salga, tirando la base', () => {
    // P(A) = 1/4 por intento; cada intento cuesta 1 y cada base nueva 2: 4 intentos + 3 bases = 10.
    const r = ok(planificar(estado(item('Normal'), POOL), [A], { precio: solo({ 'Orb of Transmutation': 1 }), precioBase: 2, simulaciones: 20000 }));
    expect(r.costeMedio).toBeGreaterThan(9.7);
    expect(r.costeMedio).toBeLessThan(10.3);
    expect(r.probSinReiniciar).toBeCloseTo(0.25, 1);
    expect(r.basesMedias).toBeCloseTo(3, 0);
  });

  it('usa Augmentation si el hueco que queda puede dar el objetivo', () => {
    // Transmutation: 1/4 A. Si sale un sufijo (1/2), Augmentation da A la mitad de las veces: 1/4 + 1/4 = 1/2.
    const r = ok(planificar(estado(item('Normal'), POOL), [A], { precio: solo({ 'Orb of Transmutation': 1, 'Orb of Augmentation': 0.1 }), precioBase: 2, simulaciones: 20000 }));
    // Por base: 1 + 0,5·0,1 = 1,05; éxito 1/2 → (1,05 + 0,5·2) / 0,5 = 4,1.
    expect(r.costeMedio).toBeGreaterThan(3.95);
    expect(r.costeMedio).toBeLessThan(4.25);
    expect(r.pasos.some((p) => p.accion === 'Orb of Augmentation')).toBe(true);
  });

  it('prefiere la esencia que garantiza el mod cuando sale más barata', () => {
    const esencias = [{ nombre: 'Greater Essence of A', nivel: 1, mod: { ...POOL[0], peso: 0 } }];
    const precio = solo({ 'Orb of Transmutation': 1, 'Greater Essence of A': 0.5 });
    const r = ok(planificar(estado(item('Normal'), POOL, esencias), [A], { precio, precioBase: 2 }));
    expect(r.costeMedio).toBeLessThan(1.6);
    expect(r.consumo.map((c) => c.moneda)).toContain('Greater Essence of A');
    expect(r.basesMedias).toBe(0);
  });

  it('una esencia Perfect no se usa sobre un mágico', () => {
    const esencias = [{ nombre: 'Perfect Essence of A', nivel: 1, mod: { ...POOL[0], peso: 0 } }];
    const r = ok(planificar(estado(item('Normal'), POOL, esencias), [A], { precio: solo({ 'Orb of Transmutation': 1, 'Perfect Essence of A': 0.01 }), precioBase: 2 }));
    expect(r.consumo.map((c) => c.moneda)).toEqual(['Orb of Transmutation']);
  });

  it('los orbes Perfect dejan fuera los mods de nivel bajo', () => {
    const pool = [mod('A1', 'Prefix', 'A', 75), mod('A2', 'Prefix', 'A', 1), mod('B', 'Prefix', 'B', 1), mod('C', 'Suffix', 'C', 1)];
    const r = ok(planificar(estado(item('Normal'), pool), [A], { precio: solo({ 'Orb of Transmutation': 1, 'Perfect Orb of Transmutation': 2 }), precioBase: 1 }));
    expect(r.costeMedio).toBeCloseTo(2, 5);
    expect(r.siguiente?.accion).toBe('Perfect Orb of Transmutation');
    expect(r.siguiente?.probObjetivo).toBe(1);
  });

  it('el omen de un lado solo añade de ese lado', () => {
    const it = item('Rare', [{ texto: '+3 to A', tipo: 'explicit', valores: [3] }]);
    const r = ok(planificar(estado(it, POOL), [A, C], { precio: solo({ 'Exalted Orb': 1, 'Omen of Dextral Exaltation': 0.1 }), precioBase: 100 }));
    expect(r.siguiente?.accion).toBe('Exalted Orb + Omen of Dextral Exaltation');
    expect(r.siguiente?.probObjetivo).toBeCloseTo(0.5, 6);
  });

  it('con un hueso se elige entre tres opciones y no se puede repetir', () => {
    const it = item('Rare', [{ texto: '+3 to A', tipo: 'explicit', valores: [3] }], 'Rings');
    const precios = { 'Preserved Collarbone': 1, 'Omen of Dextral Necromancy': 0.01, 'Exalted Orb': 50 };
    const r = ok(planificar(estado(it, POOL), [A, C], { precio: solo(precios), precioBase: 1000 }));
    expect(r.siguiente?.accion).toBe('Preserved Collarbone + Omen of Dextral Necromancy');
    expect(r.siguiente?.probObjetivo).toBeCloseTo(1 - 0.5 ** 3, 6);
    const profanado = { ...it, mods: [...it.mods, { texto: '+3 to D', tipo: 'desecrated' as const, valores: [3] }] };
    const r2 = ok(planificar(estado(profanado, POOL), [A, C], { precio: solo(precios), precioBase: 1000 }));
    expect(r2.siguiente?.accion).toBe('Exalted Orb');
  });

  it('nunca quita un mod fracturado', () => {
    const it = item('Rare', [{ texto: '+3 to B', tipo: 'fractured', valores: [3] }, { texto: '+3 to D', tipo: 'explicit', valores: [3] }]);
    const { estado: e, fijos } = estadoDeItem(estado(it, POOL), [A]);
    expect(e).toMatchObject({ prefijosSobrantes: 1, sufijosSobrantes: 1 });
    expect(fijos).toEqual({ mascara: 0, pref: 1, suf: 0, bloqueo: 0 });
    const r = ok(planificar(estado(it, POOL), [A], { precio: solo({ 'Chaos Orb': 1 }), precioBase: 0 }));
    expect(r.completo).toBe(false);
  });

  it('un objetivo en un tier peor bloquea su grupo: primero hay que quitarlo', () => {
    const pool = [mod('A1', 'Prefix', 'A', 75, '+(10-20) to A'), mod('A2', 'Prefix', 'A', 1, '+(1-5) to A'), mod('C', 'Suffix', 'C')];
    const it = item('Rare', [{ texto: '+3 to A', tipo: 'explicit', valores: [3] }]);
    expect(estadoDeItem(estado(it, pool), [A]).estado).toMatchObject({ bloqueados: 1, mascara: 0, prefijosSobrantes: 1 });
    const r = ok(planificar(estado(it, pool), [A], { precio: solo({ 'Exalted Orb': 1, 'Orb of Annulment': 1 }), precioBase: 1000 }));
    expect(r.siguiente?.accion).toBe('Orb of Annulment');
  });

  it('al quitar el sobrante bloqueado se libera el grupo', () => {
    const pool = [mod('A1', 'Prefix', 'A', 75, '+(10-20) to A'), mod('A2', 'Prefix', 'A', 1, '+(1-5) to A')];
    // Transmutation: 1/2 A1 (hecho) y 1/2 A2 (bloqueo). Annulment (0,1) libera y Augmentation (0,1) repite la tirada.
    // Coste desde base: c = 1 + 0,5·x, x = 0,1 + y, y = 0,1 + 0,5·x → x = 0,4, c = 1,2.
    const precios = { 'Orb of Transmutation': 1, 'Orb of Augmentation': 0.1, 'Orb of Annulment': 0.1 };
    const r = ok(planificar(estado(item('Normal'), pool), [A], { precio: solo(precios), precioBase: 100 }));
    expect(r.costeMedio).toBeCloseTo(1.2, 4);
  });

  it('no se cuelga con objetivos casi imposibles', () => {
    const pool = [mod('A', 'Prefix', 'A'), { ...mod('Z', 'Prefix', 'Z'), peso: 1e6 }];
    const t0 = performance.now();
    const r = ok(planificar(estado(item('Normal'), pool), [A], { precio: solo({ 'Orb of Transmutation': 1 }), precioBase: 1 }));
    expect(r.costeMedio).toBeGreaterThan(5e5);
    expect(r.p25).toBeUndefined();
    expect(performance.now() - t0).toBeLessThan(5000);
  });

  it('reconoce el item terminado y los errores', () => {
    const it = item('Rare', [{ texto: '+3 to A', tipo: 'explicit', valores: [3] }]);
    const r = ok(planificar(estado(it, POOL), [A], { precio: solo({ 'Orb of Transmutation': 1 }), precioBase: 1 }));
    expect(r.completo).toBe(true);
    expect(r.costeMedio).toBe(0);
    expect(planificar(estado(it, POOL), [], { precio: solo({}), precioBase: 1 })).toHaveProperty('error');
    expect(planificar(estado({ ...it, corrupto: true }, POOL), [A], { precio: solo({}), precioBase: 1 })).toHaveProperty('error');
    expect(planificar(estado(item('Normal'), POOL), [A], { precio: solo({}), precioBase: 1 })).toHaveProperty('error');
  });

  it('resuelve tres objetivos con el pool real de un anillo en poco tiempo', () => {
    const resp = anillo as unknown as RespuestaModsPob;
    const it: Item = { ...item('Normal', [], 'Rings'), nivelItem: 82 };
    const e = analizarCrafteo(it, resp);
    const objetivos: ObjetivoPlan[] = [
      { grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 3 },
      { grupo: 'FireResistance', tipo: 'Suffix', tierMin: 3 },
      { grupo: 'ColdResistance', tipo: 'Suffix', tierMin: 3 },
    ];
    const precios: Record<string, number> = {
      'Orb of Transmutation': 0.001, 'Greater Orb of Transmutation': 0.0034, 'Perfect Orb of Transmutation': 0.092,
      'Orb of Augmentation': 0.0009, 'Greater Orb of Augmentation': 0.0024, 'Perfect Orb of Augmentation': 0.19,
      'Regal Orb': 0.0039, 'Greater Regal Orb': 0.0084, 'Perfect Regal Orb': 0.1245, 'Orb of Alchemy': 0.0051,
      'Exalted Orb': 0.00375, 'Greater Exalted Orb': 0.0468, 'Perfect Exalted Orb': 1.8, 'Chaos Orb': 0.052, 'Greater Chaos Orb': 0.15,
      'Orb of Annulment': 0.27, 'Omen of Sinistral Exaltation': 0.043, 'Omen of Dextral Exaltation': 0.046, 'Omen of Greater Exaltation': 0.028,
      'Omen of Sinistral Annulment': 3.8, 'Omen of Dextral Annulment': 4.9, 'Preserved Collarbone': 0.2, 'Ancient Collarbone': 1.76,
      'Omen of Sinistral Necromancy': 0.3, 'Omen of Dextral Necromancy': 0.09, 'Greater Essence of Insulation': 0.012, 'Greater Essence of Thawing': 0.0126,
      'Greater Essence of the Body': 0.0026, 'Perfect Essence of the Body': 0.0038,
    };
    const t0 = performance.now();
    const r = ok(planificar(e, objetivos, { precio: solo(precios), precioBase: 0.004 }));
    const ms = performance.now() - t0;
    console.log(`plan: ${r.costeMedio.toFixed(3)} div, ${ms.toFixed(0)} ms`, r.pasos.map((p) => `${textoEstado(p.estado, 3)} → ${p.accion} ×${p.usos.toFixed(1)} (${(p.probObjetivo * 100).toFixed(0)} %)`));
    expect(r.costeMedio).toBeGreaterThan(0);
    expect(r.costeMedio).toBeLessThan(20);
    expect(ms).toBeLessThan(5000);
  });

  it('arma el item para buscarlo hecho en el trade con la peor tirada aceptable', () => {
    const resp = anillo as unknown as RespuestaModsPob;
    const it: Item = { ...item('Normal', [], 'Rings'), nivelItem: 82 };
    const o = itemObjetivo(it, resp, [{ grupo: 'FireResistance', tipo: 'Suffix', tierMin: 2 }]);
    expect(o.rareza).toBe('Rare');
    expect(o.mods[0].texto).toMatch(/^\+\d+% to Fire Resistance$/);
  });

  it('cada clase tiene su hueso', () => {
    expect(huesoDeClase('Rings')).toBe('Collarbone');
    expect(huesoDeClase('Gloves')).toBe('Rib');
    expect(huesoDeClase('Quivers')).toBe('Jawbone');
    expect(huesoDeClase('Jewels')).toBeUndefined();
  });
});
