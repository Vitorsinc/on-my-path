import { describe, expect, it } from 'vitest';
import { analizarCrafteo, type EstadoCrafteo, type ModPob, type RespuestaModsPob } from '../crafteo';
import type { Item } from '../item';
import { MAX_OBJETIVOS, NOTA_PLAN, type PlanGuardado, type ResultadoPlan } from '../planificador';
import { planHtml, type Compra, type DatosPlan } from './plan-vista';

function mod(
  id: string,
  tipo: 'Prefix' | 'Suffix',
  grupo: string,
  nivel: number,
  linea: string,
): ModPob {
  return { id, tipo, grupo, afijo: grupo, nivel, peso: 1, lineas: [linea], tags: ['ring'] };
}

function crearCrafteo(base = 'Sapphire Ring', clase = 'Rings'): EstadoCrafteo {
  const pool: ModPob[] = [
    // IncreasedLife empieza por +(20-29) para quedar el primero alfabéticamente en Prefijos.
    mod('Life1', 'Prefix', 'IncreasedLife', 75, '+(20-29) to maximum Life'),
    mod('Life2', 'Prefix', 'IncreasedLife', 60, '+(15-19) to maximum Life'),
    mod('Life3', 'Prefix', 'IncreasedLife', 40, '+(10-14) to maximum Life'),
    mod('Mana1', 'Prefix', 'IncreasedMana', 70, '+(60-69) to maximum Mana'),
    mod('ES1', 'Prefix', 'EnergyShield', 68, '+(80-89) to maximum Energy Shield'),
    mod('Phys1', 'Prefix', 'PhysicalDamage', 72, 'Adds (8-12) to (16-22) Physical Damage to Attacks'),
    mod('Cold1', 'Suffix', 'ColdResistance', 74, '+(36-41)% to Cold Resistance'),
    mod('Fire1', 'Suffix', 'FireResistance', 74, '+(36-41)% to Fire Resistance'),
    mod('Fire2', 'Suffix', 'FireResistance', 50, '+(30-35)% to Fire Resistance'),
    mod('Light1', 'Suffix', 'LightningResistance', 74, '+(36-41)% to Lightning Resistance'),
    mod('Cast1', 'Suffix', 'CastSpeed', 70, '+(10-12)% increased Cast Speed'),
  ];
  const item: Item = {
    idioma: 'en',
    clase,
    rareza: 'Rare',
    nombre: 'Doom Loop',
    base,
    nivelItem: 80,
    corrupto: false,
    sinIdentificar: false,
    mods: [
      { texto: '+25 to maximum Life', tipo: 'explicit', valores: [25], afijo: 'prefix' },
    ],
    texto: '',
  };
  const modsPob: RespuestaModsPob = {
    base,
    tipo: 'Ring',
    rareza: 'Rare',
    nivelItem: 80,
    tags: ['ring'],
    pool,
    esencias: [],
  };
  return analizarCrafteo(item, modsPob);
}

const formatear = (v: number) => `${v.toFixed(1).replace('.', ',')} div`;

function datosBase(parcial: Partial<DatosPlan> = {}): DatosPlan {
  return {
    crafteo: crearCrafteo(),
    plan: null,
    resultado: null,
    formatear,
    compra: { estado: 'libre' },
    ...parcial,
  };
}

function resultadoEjemplo(parcial: Partial<ResultadoPlan> = {}): ResultadoPlan {
  return {
    costeMedio: 2.5,
    p25: 1.4,
    p75: 3.8,
    probSinReiniciar: 0.45,
    basesMedias: 1.2,
    consumo: [
      { moneda: 'Exalted Orb', usos: 14.3, coste: 1.8 },
      { moneda: 'Chaos Orb', usos: 2.0, coste: 0.7 },
    ],
    pasos: [
      {
        estado: {
          rareza: 'Rare',
          mascara: 1,
          bloqueados: 0,
          prefijosSobrantes: 0,
          sufijosSobrantes: 1,
          profanado: false,
        },
        usos: 3.4,
        accion: 'Exalted Orb',
        monedas: ['Exalted Orb'],
        coste: 0.2,
        probObjetivo: 0.125,
        reinicio: false,
      },
      {
        estado: {
          rareza: 'Magic',
          mascara: 1,
          bloqueados: 0,
          prefijosSobrantes: 0,
          sufijosSobrantes: 0,
          profanado: false,
        },
        usos: 1.0,
        accion: 'Orb of Annulment',
        monedas: ['Orb of Annulment'],
        coste: 0.1,
        probObjetivo: 0,
        reinicio: false,
      },
      {
        estado: {
          rareza: 'Rare',
          mascara: 0,
          bloqueados: 0,
          prefijosSobrantes: 3,
          sufijosSobrantes: 3,
          profanado: false,
        },
        usos: 1.2,
        accion: 'Empezar con otra base',
        monedas: [],
        coste: 0.5,
        probObjetivo: 0.2,
        reinicio: true,
      },
    ],
    siguiente: {
      estado: {
        rareza: 'Rare',
        mascara: 1,
        bloqueados: 0,
        prefijosSobrantes: 0,
        sufijosSobrantes: 1,
        profanado: false,
      },
      usos: 1,
      accion: 'Exalted Orb',
      monedas: ['Exalted Orb'],
      coste: 0.2,
      probObjetivo: 0.125,
      reinicio: false,
    },
    completo: false,
    aproximado: false,
    sinPrecio: [],
    ...parcial,
  };
}

describe('planHtml: estructura inicial y selectores', () => {
  it('devuelve los dos paneles con selectores de grupo/tier, base y notas al pie', () => {
    const html = planHtml(datosBase());

    expect(html.match(/<div class="panel /g)).toHaveLength(2);
    expect(html).not.toContain('id="craft-planner-grid"');
    expect(html).toContain('Planificador de ruta');
    expect(html).toContain('¿Merece la pena?');
    expect(html).toContain('<select data-plan="grupo"');
    expect(html).toContain('<optgroup label="Prefijos"');
    expect(html).toContain('<optgroup label="Sufijos"');
    // Incluye mods ya presentes en el item (incluirPresentes: true).
    expect(html).toContain('value="Prefix:IncreasedLife"');
    expect(html).toContain('value="Suffix:FireResistance"');
    expect(html).toContain('<select data-plan="tier"');
    expect(html).toContain('T1 (20-29)');
    expect(html).toContain('T2 (15-19)');
    expect(html).toContain('T3 (10-14)');
    expect(html).toContain('data-plan="anadir"');
    expect(html).toContain('data-plan="borrar"');
    expect(html).toContain('data-plan="base"');
    expect(html).toContain('value="1"');
    expect(html).toContain('data-plan="comprar" disabled');
    expect(html).toContain('Elige hasta');
    expect(html).toContain(NOTA_PLAN);
    expect(html).toContain('No se modela Omen of Whittling ni Omen of Light');
  });

  it('avisa si el plan guardado es para otra base y no muestra sus objetivos como activos', () => {
    const planOtraBase: PlanGuardado = {
      base: 'Ruby Ring',
      clase: 'Rings',
      objetivos: [{ grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 }],
      precioBaseEx: 10,
    };
    const html = planHtml(datosBase({ plan: planOtraBase }));

    expect(html).toContain('El plan guardado es para Ruby Ring');
    expect(html).not.toContain('data-plan="quitar"');
    expect(html).toContain('data-plan="comprar" disabled');
    expect(html).toContain('value="1"');
  });
});

describe('planHtml: objetivos, límites y exclusión', () => {
  it('muestra objetivos elegidos con T1 o T1–Tn, excluye ya elegidos y limita 3 prefijos/sufijos', () => {
    const plan: PlanGuardado = {
      base: 'Sapphire Ring',
      clase: 'Rings',
      objetivos: [
        { grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 },
        { grupo: 'IncreasedMana', tipo: 'Prefix', tierMin: 2 },
        { grupo: 'PhysicalDamage', tipo: 'Prefix', tierMin: 1 },
        { grupo: 'FireResistance', tipo: 'Suffix', tierMin: 2 },
      ],
      precioBaseEx: 4,
    };
    const html = planHtml(datosBase({ plan }));

    expect(html).toContain('T1</span>');
    expect(html).toContain('T1–T2</span>');
    expect(html).toContain('data-plan="quitar" data-i="0"');
    expect(html).toContain('data-plan="quitar" data-i="3"');
    expect(html).toContain('value="4"');

    // Los ya elegidos no aparecen en el selector de grupo.
    expect(html).not.toContain('value="Prefix:IncreasedLife"');
    expect(html).not.toContain('value="Suffix:FireResistance"');
    // Con 3 prefijos llenos, el prefijo restante queda desactivado y los sufijos activos.
    expect(html).toContain('<optgroup label="Prefijos" disabled>');
    expect(html).toMatch(/<option value="Prefix:EnergyShield"[^>]*disabled/);
    expect(html).toContain('<optgroup label="Sufijos">');
    expect(html).toMatch(/<option value="Suffix:CastSpeed" selected>/);
  });

  it('desactiva añadir cuando se alcanza MAX_OBJETIVOS', () => {
    const plan: PlanGuardado = {
      base: 'Sapphire Ring',
      clase: 'Rings',
      objetivos: [
        { grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 },
        { grupo: 'IncreasedMana', tipo: 'Prefix', tierMin: 1 },
        { grupo: 'PhysicalDamage', tipo: 'Prefix', tierMin: 1 },
        { grupo: 'FireResistance', tipo: 'Suffix', tierMin: 1 },
        { grupo: 'ColdResistance', tipo: 'Suffix', tierMin: 1 },
        { grupo: 'LightningResistance', tipo: 'Suffix', tierMin: 1 },
      ],
      precioBaseEx: 2,
    };
    const html = planHtml(datosBase({ plan }));

    expect(plan.objetivos).toHaveLength(MAX_OBJETIVOS);
    expect(html).toContain('data-plan="anadir" disabled');
    expect(html).toContain('<select data-plan="grupo" disabled>');
    expect(html).toContain('<select data-plan="tier" disabled>');
  });
});

describe('planHtml: estados, ruta, métricas y avisos', () => {
  const planActivo: PlanGuardado = {
    base: 'Sapphire Ring',
    clase: 'Rings',
    objetivos: [
      { grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 },
      { grupo: 'FireResistance', tipo: 'Suffix', tierMin: 2 },
    ],
    precioBaseEx: 1,
  };

  it('muestra Calculando… y errores de FalloPlan', () => {
    const calc = planHtml(datosBase({ plan: planActivo, resultado: 'calculando' }));
    expect(calc).toContain('Calculando…');

    const err = planHtml(datosBase({ plan: planActivo, resultado: { error: 'No hay ruta posible' } }));
    expect(err).toContain('No hay ruta posible');
  });

  it('renderiza siguiente paso, ruta con probabilidades/usos/coste, estadísticas, consumo y avisos', () => {
    const res = resultadoEjemplo({
      aproximado: true,
      sinPrecio: ['Moneda 1', 'Moneda 2', 'Moneda 3', 'Moneda 4', 'Moneda 5'],
    });
    const html = planHtml(datosBase({ plan: planActivo, resultado: res }));

    expect(html).toContain('Siguiente: Exalted Orb (13 %)');
    expect(html).toContain('<ol class="step-list">');
    expect(html).toContain('Raro con 1 de 2 objetivos y de sobra 1 sufijo');
    expect(html).toContain('12,5 %');
    expect(html).toContain('×3,4 de media');
    expect(html).toContain('0,2 div / uso');
    // Un paso con probabilidad 0 o reinicio no muestra porcentaje.
    const bloqueAnul = html.slice(html.indexOf('Orb of Annulment'), html.indexOf('Empezar con otra base'));
    expect(bloqueAnul).not.toContain('plan-paso-prob');
    expect(bloqueAnul).toContain('×1,0 de media');

    const bloqueReinicio = html.slice(html.indexOf('Empezar con otra base'));
    expect(bloqueReinicio.slice(0, 260)).not.toContain('plan-paso-prob');
    expect(bloqueReinicio).toContain('×1,2 de media');

    // Panel derecho
    expect(html).toContain('tag-est">estimado</span>');
    expect(html).toContain('2,5 div');
    expect(html).toContain('1,4 – 3,8 div');
    expect(html).toContain('45,0 %');
    expect(html).toContain('1,2');
    expect(html).toContain('Exalted Orb');
    expect(html).toContain('×14,3');
    expect(html).toContain('1,8 div');
    expect(html).toContain('Moneda 1, Moneda 2, Moneda 3, Moneda 4…');
    expect(html).not.toContain('Moneda 5');
    expect(html).toContain('Con 5 o 6 mods las cifras son algo optimistas');
  });

  it('muestra aviso de rango cuando p25 o p75 no existen', () => {
    const res = resultadoEjemplo({ p25: undefined, p75: undefined, probSinReiniciar: undefined, basesMedias: undefined });
    const html = planHtml(datosBase({ plan: planActivo, resultado: res }));

    expect(html).toContain('sin rango: demasiado improbable');
    expect(html).not.toContain('Acabar con la primera base');
    expect(html).not.toContain('Bases extra de media');
  });
});

describe('planHtml: imagen de la currency', () => {
  const paso = { estado: { rareza: 'Normal', mascara: 0, prefijosSobrantes: 0, sufijosSobrantes: 0, profanado: false, bloqueados: 0 } as never,
    usos: 1, accion: 'Orb of Transmutation', monedas: ['Orb of Transmutation'], coste: 1, probObjetivo: 0.5, reinicio: false };
  const plan: PlanGuardado = { base: 'Sapphire Ring', clase: 'Rings', objetivos: [{ tipo: 'Prefix', grupo: 'Life', tierMin: 1 }], precioBaseEx: 1 };
  const resultado = resultadoEjemplo({ siguiente: paso, pasos: [paso], consumo: [{ moneda: 'Orb of Transmutation', usos: 2, coste: 1 }] });
  const icono = (m: string) => (m === 'Orb of Transmutation' ? 'https://web.poecdn.com/t.png' : undefined);

  it('la pone en el siguiente paso, en la ruta y en el consumo', () => {
    const html = planHtml(datosBase({ plan, resultado, icono }));
    expect(html.match(/<img class="moneda-ico" src="https:\/\/web\.poecdn\.com\/t\.png"/g)).toHaveLength(3);
  });

  it('cambia la unidad de cada precio por la imagen de su orbe', () => {
    const chaos = (m: string) => (m === 'Chaos Orb' ? 'https://web.poecdn.com/c.png' : undefined);
    const html = planHtml(datosBase({ plan, resultado, icono: chaos, formatear: (v) => `${v} chaos` }));
    expect(html).toContain('<img class="moneda moneda-ico" src="https://web.poecdn.com/c.png" alt="chaos"');
    expect(html).not.toMatch(/\d chaos/);
  });

  it('deja elegir la moneda de los precios', () => {
    const html = planHtml(datosBase({ plan, resultado, unidad: 'divine' }));
    expect(html).toContain('data-plan="unidad"');
    expect(html).toContain('<option value="divine" selected>Divine</option>');
  });

  it('sin icono conocido deja solo el nombre', () => {
    expect(planHtml(datosBase({ plan, resultado }))).not.toContain('<img');
  });
});

describe('planHtml: comprarlo hecho y escapado HTML', () => {
  const planActivo: PlanGuardado = {
    base: 'Sapphire Ring',
    clase: 'Rings',
    objetivos: [{ grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 }],
    precioBaseEx: 1,
  };

  it('gestiona buscando, error, sin ofertas y comparativa c-good / c-bad con sinReconocer', () => {
    const buscando = planHtml(datosBase({ plan: planActivo, resultado: resultadoEjemplo(), compra: { estado: 'buscando' } }));
    expect(buscando).toContain('data-plan="comprar" disabled');
    expect(buscando).toContain('Buscando…');

    const error = planHtml(datosBase({ plan: planActivo, resultado: resultadoEjemplo(), compra: { estado: 'error', mensaje: 'Límite superado' } }));
    expect(error).toContain('Límite superado');

    const barato: Compra = {
      estado: 'lista',
      precio: 4.0,
      total: 12,
      enlace: 'https://www.pathofexile.com/trade2/search/poe2/Test/abc',
      sinReconocer: 2,
    };
    const htmlBarato = planHtml(datosBase({ plan: planActivo, resultado: resultadoEjemplo({ costeMedio: 2.5 }), compra: barato }));
    expect(htmlBarato).toContain('4,0 div');
    expect(htmlBarato).toContain('12 ofertas');
    expect(htmlBarato).toContain('data-plan="enlace" data-url="https://www.pathofexile.com/trade2/search/poe2/Test/abc"');
    expect(htmlBarato).toContain('abrir en el trade');
    expect(htmlBarato).toContain('class="c-good num"');
    expect(htmlBarato).toContain('2 líneas no se han podido usar en la búsqueda');

    const caro: Compra = {
      estado: 'lista',
      precio: 1.5,
      total: 3,
      enlace: 'https://www.pathofexile.com/trade2/search/poe2/Test/def',
      sinReconocer: 0,
    };
    const htmlCaro = planHtml(datosBase({ plan: planActivo, resultado: resultadoEjemplo({ costeMedio: 2.5 }), compra: caro }));
    expect(htmlCaro).toContain('class="c-bad num"');
    expect(htmlCaro).not.toContain('no se han podido usar');

    const sinOfertas: Compra = {
      estado: 'lista',
      total: 0,
      enlace: 'https://www.pathofexile.com/trade2/search/poe2/Test/vacio',
      sinReconocer: 0,
    };
    const htmlVacio = planHtml(datosBase({ plan: planActivo, resultado: resultadoEjemplo(), compra: sinOfertas }));
    expect(htmlVacio).toContain('Sin ofertas');
    expect(htmlVacio).not.toContain('Diferencia');
  });

  it('escapa todo texto dinámico en base, mods, errores, acciones y enlaces', () => {
    const crafteo = crearCrafteo();
    crafteo.modsPob.pool.push(
      mod('Xss1', 'Prefix', 'Grupo<img src=x>', 75, '+10 to <script>alert(1)</script>'),
    );
    const planOtraBase: PlanGuardado = {
      base: '<b onmouseover="x">Base</b>',
      clase: 'Rings',
      objetivos: [{ grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 }],
      precioBaseEx: 1,
    };
    const htmlBase = planHtml(
      datosBase({
        crafteo,
        plan: planOtraBase,
        resultado: { error: 'Error <script>malo()</script>' },
        compra: { estado: 'error', mensaje: '<img onerror=1>' },
      }),
    );

    expect(htmlBase).not.toContain('<script>');
    expect(htmlBase).not.toContain('<b onmouseover');
    expect(htmlBase).not.toContain('<img ');
    expect(htmlBase).toContain('&#60;script&#62;alert(1)&#60;/script&#62;');
    expect(htmlBase).toContain('El plan guardado es para &#60;b onmouseover=&#34;x&#34;&#62;Base&#60;/b&#62;');
    expect(htmlBase).toContain('&#60;script&#62;malo()&#60;/script&#62;');
    expect(htmlBase).toContain('&#60;img onerror=1&#62;');

    const res = resultadoEjemplo({
      sinPrecio: ['<Omen> & "Orb"'],
      consumo: [{ moneda: 'Orb <x>', usos: 1, coste: 1 }],
    });
    res.pasos[0].accion = 'Acción <b>raro</b>';
    res.siguiente!.accion = 'Acción <b>raro</b>';
    const htmlRes = planHtml(
      datosBase({
        plan: { base: 'Sapphire Ring', clase: 'Rings', objetivos: [{ grupo: 'IncreasedLife', tipo: 'Prefix', tierMin: 1 }], precioBaseEx: 1 },
        resultado: res,
        compra: { estado: 'lista', precio: 2, total: 1, enlace: 'https://x.test/?a=1&b="2"', sinReconocer: 0 },
      }),
    );

    expect(htmlRes).not.toContain('<b>raro</b>');
    expect(htmlRes).not.toContain('<Omen>');
    expect(htmlRes).not.toContain('Orb <x>');
    expect(htmlRes).toContain('&#60;Omen&#62; &#38; &#34;Orb&#34;');
    expect(htmlRes).toContain('https://x.test/?a=1&#38;b=&#34;2&#34;');
  });
});
