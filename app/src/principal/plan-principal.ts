// Planificador de la ventana principal: guarda el plan, calcula al cambiar de item y busca cuánto cuesta hecho.
import type { EstadoCrafteo } from '../crafteo';
import type { Item } from '../item';
import { redondear, type Ninja } from '../ninja';
import { coincidePlan, crearCalculadora, formatearEn, iconoDeNinja, imagenesMonedas, peticionPlan, textoSiguiente } from '../plan-calculo';
import { CLAVE_PLAN, guardarPlan, itemObjetivo, leerPlan } from '../planificador';
import { conectarPlan, planHtml, type DatosPlan } from './plan-vista';

export interface DependenciasPlan {
  /** Precios de poe.ninja ya cargados. */
  ninja: () => Promise<Ninja | undefined>;
  buscarHecho: (objetivo: Item) => Promise<{ precio?: number; total: number; enlace: string; sinReconocer: number }>;
  abrirEnlace: (url: string) => void;
  /** Cambió el «siguiente paso»: para repintar Inicio. */
  alCambiar: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

const CLAVE_UNIDAD = 'onmypath.plan.moneda';

export function crearPlanPrincipal(contenedor: HTMLElement, dep: DependenciasPlan) {
  const storage = dep.storage ?? localStorage;
  const calcular = crearCalculadora();
  let crafteo: EstadoCrafteo | null = null;
  let resultado: DatosPlan['resultado'] = null;
  let compra: DatosPlan['compra'] = { estado: 'libre' };
  let ninja: Ninja | undefined;
  let clave: string | undefined;
  let seq = 0;

  const datos = (): DatosPlan | null =>
    crafteo && {
      crafteo,
      plan: leerPlan(storage),
      resultado,
      compra,
      icono: iconoDeNinja(ninja),
      unidad: storage.getItem(CLAVE_UNIDAD) ?? '',
      formatear: (v) => (ninja ? formatearEn(ninja.divisas, storage.getItem(CLAVE_UNIDAD) ?? '', v) : redondear(v)),
    };

  function pintar() {
    const d = datos();
    contenedor.hidden = !d || d.crafteo.item.corrupto;
    contenedor.innerHTML = d && !contenedor.hidden ? planHtml(d) : '';
  }

  async function recalcular() {
    const mio = ++seq;
    const plan = leerPlan(storage);
    const activo = crafteo && coincidePlan(plan, crafteo);
    resultado = activo ? 'calculando' : null;
    pintar();
    dep.alCambiar();
    if (!activo) return;
    try {
      ninja = await dep.ninja();
      if (mio !== seq) return;
      if (!ninja) throw new Error('Sin precios de poe.ninja: prueba otra vez en unos segundos.');
      const r = await calcular(peticionPlan(crafteo!, plan!, ninja));
      if (mio !== seq) return;
      resultado = r;
    } catch (e) {
      if (mio !== seq) return;
      resultado = { error: e instanceof Error ? e.message : String(e) };
    }
    pintar();
    dep.alCambiar();
  }

  async function comprarHecho() {
    const plan = leerPlan(storage);
    if (!crafteo || !coincidePlan(plan, crafteo) || compra.estado === 'buscando') return;
    const busqueda: DatosPlan['compra'] = (compra = { estado: 'buscando' });
    pintar();
    let fin: DatosPlan['compra'];
    try {
      fin = { estado: 'lista', ...(await dep.buscarHecho(itemObjetivo(crafteo.item, crafteo.modsPob, plan.objetivos))) };
    } catch (e) {
      fin = { estado: 'error', mensaje: e instanceof Error ? e.message : String(e) };
    }
    if (compra !== busqueda) return; // cambió el item o el plan mientras buscaba
    compra = fin;
    pintar();
  }

  conectarPlan(contenedor, {
    datos,
    cambiarPlan: (plan) => {
      guardarPlan(plan, storage);
      compra = { estado: 'libre' };
      void recalcular();
    },
    cambiarUnidad: (unidad) => {
      storage.setItem(CLAVE_UNIDAD, unidad);
      pintar();
    },
    comprarHecho: () => void comprarHecho(),
    abrirEnlace: dep.abrirEnlace,
  });

  return {
    /** Item nuevo (o ninguno). El mismo item repetido no recalcula ni pierde lo elegido en los desplegables. */
    mostrar(nuevo: EstadoCrafteo | null): void {
      const nueva = nuevo ? `${nuevo.item.texto}|${storage.getItem(CLAVE_PLAN) ?? ''}` : '';
      if (nueva === clave) return;
      clave = nueva;
      crafteo = nuevo;
      compra = { estado: 'libre' };
      void recalcular();
    },
    /** Qué hacer ahora con el item mostrado, o '' si no hay plan para él. */
    siguiente(): string {
      return resultado && resultado !== 'calculando' ? textoSiguiente(resultado) : '';
    },
    /** HTML con la imagen de la currency de ese paso, o ''. */
    imagenSiguiente(): string {
      if (!resultado || resultado === 'calculando' || 'error' in resultado) return '';
      return imagenesMonedas(resultado.siguiente?.monedas ?? [], iconoDeNinja(ninja));
    },
  };
}
