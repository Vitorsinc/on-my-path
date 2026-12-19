import { describe, expect, it } from 'vitest';
import { analizarCrafteo, type RespuestaModsPob } from './crafteo';
import type { Item } from './item';
import { Divisas } from './ninja';
import { coincidePlan, crearCalculadora, formatearEn, peticionPlan, textoSiguiente } from './plan-calculo';
import type { PlanGuardado } from './planificador';
import anillo from './test/pob-mods-anillo.json';

const resp = anillo as unknown as RespuestaModsPob;
const item: Item = { idioma: 'en', clase: 'Rings', rareza: 'Normal', nombre: resp.base, base: resp.base, nivelItem: 82, corrupto: false, sinIdentificar: false, mods: [], texto: '' };
const crafteo = analizarCrafteo(item, resp);
const plan: PlanGuardado = { base: resp.base, clase: 'Rings', objetivos: [{ grupo: 'FireResistance', tipo: 'Suffix', tierMin: 3 }], precioBaseEx: 3 };
const divisas = new Divisas();
divisas.tasas.set('exalted', 300);
const ninja = { divisas, buscarExchange: (n: string) => (n === 'Orb of Transmutation' ? { valor: 0.001 } : undefined) } as never;

describe('plan-calculo', () => {
  it('el plan solo vale para su base', () => {
    expect(coincidePlan(plan, crafteo)).toBe(true);
    expect(coincidePlan({ ...plan, base: 'Otra' }, crafteo)).toBe(false);
    expect(coincidePlan(null, crafteo)).toBe(false);
  });

  it('pasa el precio de la base a la divisa primaria y calcula el siguiente paso', async () => {
    const p = peticionPlan(crafteo, plan, ninja);
    expect(p.precioBase).toBeCloseTo(0.01, 8);
    expect(p.precios).toEqual({ 'Orb of Transmutation': 0.001, 'Exalted Orb': 1 / 300 });
    const r = await crearCalculadora()(p);
    expect(textoSiguiente(r)).toMatch(/^Siguiente: Orb of Transmutation \(\d+ %\)$/);
  });
});

describe('formatearEn', () => {
  const divisas = new Divisas();
  divisas.tasas.set('exalted', 300);
  divisas.tasas.set('chaos', 20);

  it('convierte a la moneda elegida sin dejar en 0 los importes pequeños', () => {
    expect(formatearEn(divisas, 'exalted', 2)).toBe('600 ex');
    expect(formatearEn(divisas, 'chaos', 0.5)).toBe('10 chaos');
    expect(formatearEn(divisas, 'divine', 0.0012)).toBe('0,0012 div');
  });

  it('en automático, o sin cambio conocido, usa la de siempre', () => {
    expect(formatearEn(divisas, '', 2)).toBe('2 div');
    expect(formatearEn(new Divisas(), 'chaos', 2)).toBe('2 div');
  });
});
