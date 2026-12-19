// El «siguiente paso» del plan guardado, en el overlay: se calcula al copiar un item de la base del plan.
import type { EstadoCrafteo } from './crafteo';
import type { Ninja } from './ninja';
import { coincidePlan, crearCalculadora, iconoDeNinja, imagenesMonedas, peticionPlan, textoSiguiente } from './plan-calculo';
import { leerPlan } from './planificador';
import './plan-overlay.css';

export function crearPlanOverlay(repintar: () => void, cargarNinja: () => Promise<Ninja>) {
  const calcular = crearCalculadora();
  let texto = '';
  let imagenes = '';
  let seq = 0;
  return {
    async actualizar(crafteo: EstadoCrafteo | null): Promise<void> {
      const mio = ++seq;
      const plan = leerPlan();
      texto = '';
      imagenes = '';
      if (!crafteo || !coincidePlan(plan, crafteo)) return repintar();
      texto = 'Calculando el plan…';
      repintar();
      try {
        const ninja = await cargarNinja();
        if (mio !== seq) return;
        const r = await calcular(peticionPlan(crafteo, plan, ninja));
        if (mio !== seq) return;
        texto = textoSiguiente(r);
        if (!('error' in r)) imagenes = imagenesMonedas(r.siguiente?.monedas ?? [], iconoDeNinja(ninja));
      } catch (e) {
        if (mio !== seq) return;
        texto = `Plan: ${String(e)}`;
      }
      repintar();
    },
    html(): string {
      return texto ? `<div class="sec plan-siguiente" title="Del plan de crafteo de la ventana principal">${imagenes}${texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}</div>` : '';
    },
  };
}
