// Lo que comparten el overlay y la ventana principal para usar el planificador: precios, hilo de cálculo
// y el texto del «siguiente paso».
import { precioMoneda, type EstadoCrafteo } from './crafteo';
import { abreviar, redondear, type Ninja } from './ninja';
import { monedasDelPlan, planificar, type FalloPlan, type PeticionPlan, type PlanGuardado, type ResultadoPlan } from './planificador';

type Precios = Pick<Ninja, 'buscarExchange' | 'divisas'>;

/** El plan guardado es para este tipo de base. */
export function coincidePlan(plan: PlanGuardado | null, c: EstadoCrafteo): plan is PlanGuardado {
  return !!plan && plan.objetivos.length > 0 && plan.base === c.modsPob.base && plan.clase === c.item.clase;
}

export function peticionPlan(crafteo: EstadoCrafteo, plan: PlanGuardado, ninja: Precios): PeticionPlan {
  const precios: Record<string, number> = {};
  for (const nombre of monedasDelPlan(crafteo.modsPob, crafteo.item.clase)) {
    const precio = precioMoneda(nombre, ninja);
    if (precio !== undefined) precios[nombre] = precio;
  }
  // El precio de la base se guarda en exaltados: la divisa primaria cambia según la liga.
  const precioBase = ninja.divisas.aPrimaria(plan.precioBaseEx, 'exalted') ?? plan.precioBaseEx / 300;
  return { crafteo, objetivos: plan.objetivos, precios, precioBase };
}

/** Calculadora de un solo plan a la vez: pedir otro cancela el anterior, cuya promesa no llega a resolverse. */
export function crearCalculadora(): (p: PeticionPlan) => Promise<ResultadoPlan | FalloPlan> {
  let hilo: Worker | undefined;
  return (p) => {
    hilo?.terminate();
    if (typeof Worker === 'undefined') {
      return Promise.resolve(planificar(p.crafteo, p.objetivos, { precio: (n) => p.precios[n], precioBase: p.precioBase }));
    }
    const nuevo = (hilo = new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' }));
    return new Promise((resolver) => {
      const acabar = (r: ResultadoPlan | FalloPlan) => {
        nuevo.terminate();
        resolver(r);
      };
      nuevo.onmessage = (e: MessageEvent<ResultadoPlan | FalloPlan>) => acabar(e.data);
      nuevo.onerror = (e) => acabar({ error: `No se ha podido calcular el plan: ${e.message}` });
      nuevo.postMessage(p);
    });
  };
}

export type IconoMoneda = (nombre: string) => string | undefined;

export const iconoDeNinja = (ninja?: Pick<Ninja, 'icono'>): IconoMoneda => (nombre) =>
  ninja?.icono({ rareza: 'Currency', nombre, base: '' });

/** Imágenes de las monedas de una acción; las que no tienen icono se omiten (el nombre ya va escrito). */
export function imagenesMonedas(monedas: string[], icono?: IconoMoneda): string {
  return monedas
    .map((m) => {
      const url = icono?.(m);
      return url ? `<img class="moneda-ico" src="${url.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}" alt="" draggable="false">` : '';
    })
    .join('');
}

/** Precio en la moneda elegida (id de poe.ninja); '' o sin cambio conocido, la automática. */
export function formatearEn(divisas: Ninja['divisas'], unidad: string, valorPrimaria: number): string {
  const tasa = unidad ? divisas.tasas.get(unidad) : undefined;
  if (!tasa) return divisas.formatear(valorPrimaria);
  const v = valorPrimaria * tasa;
  // Por debajo de 1 (divines), dos cifras significativas: con dos decimales saldría «0».
  const cifra = v > 0 && v < 1 ? v.toLocaleString('es-ES', { maximumSignificantDigits: 2 }) : redondear(v);
  return `${cifra} ${abreviar(unidad)}`;
}

/** Una línea con qué hacer ahora con este item. */
export function textoSiguiente(r: ResultadoPlan | FalloPlan): string {
  if ('error' in r) return r.error;
  if (r.completo) return 'Objetivo conseguido';
  const s = r.siguiente!;
  if (s.reinicio) return 'Siguiente: empezar con otra base';
  const prob = s.probObjetivo >= 0.995 ? 'seguro' : s.probObjetivo > 0 ? `${Math.max(1, Math.round(s.probObjetivo * 100))} %` : '';
  return `Siguiente: ${s.accion}${prob ? ` (${prob})` : ''}`;
}
