import { describe, expect, it, vi } from 'vitest';
import { analizarCrafteo, type RespuestaModsPob } from '../crafteo';
import type { Item } from '../item';
import { Divisas } from '../ninja';
import { CLAVE_PLAN, type PlanGuardado } from '../planificador';
import anillo from '../test/pob-mods-anillo.json';
import { crearPlanPrincipal } from './plan-principal';

const resp = anillo as unknown as RespuestaModsPob;
const item: Item = { idioma: 'en', clase: 'Rings', rareza: 'Normal', nombre: resp.base, base: resp.base, nivelItem: 82, corrupto: false, sinIdentificar: false, mods: [], texto: 'anillo' };
const crafteo = analizarCrafteo(item, resp);
const plan: PlanGuardado = { base: resp.base, clase: 'Rings', objetivos: [{ grupo: 'FireResistance', tipo: 'Suffix', tierMin: 3 }], precioBaseEx: 3 };

function montar() {
  const escuchas: Record<string, (e: unknown) => void> = {};
  const contenedor = {
    innerHTML: '', hidden: false, contains: () => true, querySelector: () => null,
    addEventListener: (tipo: string, f: (e: unknown) => void) => { escuchas[tipo] = f; },
  };
  const guardado = new Map([[CLAVE_PLAN, JSON.stringify(plan)]]);
  const divisas = new Divisas();
  divisas.tasas.set('exalted', 300);
  const buscarHecho = vi.fn(async () => ({ precio: 1, total: 7, enlace: 'https://x', sinReconocer: 0 }));
  const vista = crearPlanPrincipal(contenedor as never, {
    ninja: async () => ({ divisas, buscarExchange: () => ({ valor: 0.001 }), icono: () => 'https://web.poecdn.com/x.png' }) as never,
    buscarHecho,
    abrirEnlace: () => {},
    alCambiar: () => {},
    storage: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v), removeItem: (k) => void guardado.delete(k) },
  });
  const pulsar = (accion: string) => escuchas.click({ target: { closest: () => ({ dataset: { plan: accion } }) }, preventDefault() {} });
  const elegir = (accion: string, value: string) => escuchas.change({ target: { closest: () => ({ dataset: { plan: accion }, value }) } });
  return { vista, contenedor, buscarHecho, pulsar, elegir, guardado };
}

describe('plan-principal', () => {
  it('calcula el siguiente paso del item y busca una sola vez por pulsación', async () => {
    const { vista, contenedor, buscarHecho, pulsar } = montar();
    vista.mostrar(crafteo);
    await vi.waitFor(() => expect(vista.siguiente()).toMatch(/^Siguiente: /));
    expect(vista.imagenSiguiente()).toContain('<img class="moneda-ico"');
    expect(buscarHecho).not.toHaveBeenCalled();
    pulsar('comprar');
    pulsar('comprar'); // mientras busca no se repite
    await vi.waitFor(() => expect(contenedor.innerHTML).toContain('7 ofertas'));
    expect(buscarHecho).toHaveBeenCalledTimes(1);
  });

  it('recuerda la moneda elegida y pasa los precios y el consumo a ella', async () => {
    const { vista, contenedor, guardado, elegir } = montar();
    vista.mostrar(crafteo);
    await vi.waitFor(() => expect(contenedor.innerHTML).toContain('plan-consumo'));
    elegir('unidad', 'exalted');
    expect(guardado.get('onmypath.plan.moneda')).toBe('exalted');
    expect(contenedor.innerHTML).toContain('alt="ex"');
    expect(contenedor.innerHTML).not.toMatch(/alt="(div|chaos)"/);
  });

  it('al borrar el plan desaparece el siguiente paso, y sin item se oculta', async () => {
    const { vista, contenedor, pulsar, guardado } = montar();
    vista.mostrar(crafteo);
    pulsar('borrar');
    expect(guardado.has(CLAVE_PLAN)).toBe(false);
    expect(vista.siguiente()).toBe('');
    expect(vista.imagenSiguiente()).toBe('');
    vista.mostrar(null);
    expect(contenedor.hidden).toBe(true);
  });
});
