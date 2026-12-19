import { describe, expect, it } from 'vitest';
import {
  analizarCrafteo,
  compilarLineaModPob,
  costeEsperado,
  emparejarMods,
  esCrafteable,
  evaluarCostes,
  formatearIntentos,
  formatearProbabilidad,
  formatearRangos,
  gruposDisponibles,
  huecosLibres,
  metodosVisiblesParaRareza,
  NOTA_ESTIMACION,
  probabilidades,
  resumenHuecosTexto,
  tituloTierEstimado,
  type ModPob,
  type RespuestaModsPob,
} from './crafteo';
import { parsearItem } from './item';
import { Ninja } from './ninja';
import type { Peticion } from './red';
import { ANILLO_AVANZADO, ANILLO_RARO, ESPANOL, EXALTED, MONTANTE_RARO, UNICO } from './test/ejemplos';
import pobAnilloRaw from './test/pob-mods-anillo.json';

const POB_ANILLO = pobAnilloRaw as unknown as RespuestaModsPob;

function anilloRaroNoCorrupto() {
  return parsearItem(ANILLO_RARO.replace(/\n--------\nCorrupted$/, ''))!;
}

describe('esCrafteable y compilación de líneas', () => {
  it('acepta Normal/Magic/Rare equipables y rechaza únicos, divisas e idiomas distintos al inglés', () => {
    expect(esCrafteable(parsearItem(ANILLO_RARO))).toBe(true);
    expect(esCrafteable(parsearItem(MONTANTE_RARO))).toBe(true);
    expect(esCrafteable(parsearItem(UNICO))).toBe(false);
    expect(esCrafteable(parsearItem(EXALTED))).toBe(false);
    expect(esCrafteable(parsearItem(ESPANOL))).toBe(false);
    expect(esCrafteable(null)).toBe(false);
  });

  it('compila rangos simples, dobles, decimales y números fijos con signo', () => {
    const p1 = compilarLineaModPob('+(40-59) to maximum Life');
    expect(p1.rangos).toEqual([{ min: 40, max: 59 }]);
    expect(p1.regex.test('+52 to maximum Life')).toBe(true);

    const p2 = compilarLineaModPob('Adds 1 to (2-3) Cold damage to Attacks');
    expect(p2.rangos).toEqual([{ min: 1, max: 1 }, { min: 2, max: 3 }]);
    expect(p2.regex.test('Adds 1 to 2 Cold Damage to Attacks')).toBe(true);

    const p3 = compilarLineaModPob('(2.1-3) Life Regeneration per second');
    expect(p3.rangos).toEqual([{ min: 2.1, max: 3 }]);
    expect(p3.regex.test('2.5 Life Regeneration per second')).toBe(true);
  });
});

describe('emparejarMods con pob-mods-anillo.json real', () => {
  it('empareja los mods explícitos de ANILLO_RARO y calcula tiers y rangos para ilvl 75', () => {
    const item = parsearItem(ANILLO_RARO)!;
    const emp = emparejarMods(item, POB_ANILLO.pool);

    // ANILLO_RARO tiene 4 mods explícitos (el implícito Cold Resistance se ignora).
    expect(emp).toHaveLength(4);

    // +52 to maximum Life → IncreasedLife4 (40-59), T5 de 8
    const vida = emp[0];
    expect(vida.modPob?.id).toBe('IncreasedLife4');
    expect(vida.afijo).toBe('prefix');
    expect(vida.tier).toBe(5);
    expect(vida.tierEstimado).toBe(true);
    expect(vida.totalTiers).toBe(8);
    expect(vida.rangos).toEqual([{ min: 40, max: 59 }]);
    expect(tituloTierEstimado(vida)).toBe('Tier estimado: T5 de 8 · rango 40-59');

    // +15% to Fire Resistance → FireResist2 (11-15), T6 de 7 (FireResist8 es ilvl 82 > 75)
    const fuego = emp[1];
    expect(fuego.modPob?.id).toBe('FireResist2');
    expect(fuego.afijo).toBe('suffix');
    expect(fuego.tier).toBe(6);
    expect(fuego.totalTiers).toBe(7);
    expect(fuego.rangos).toEqual([{ min: 11, max: 15 }]);

    // Adds 3 to 7 Physical Damage to Attacks → AddedPhysicalDamage3 (2-4 to 5-8), T7 de 9
    const fis = emp[2];
    expect(fis.modPob?.id).toBe('AddedPhysicalDamage3');
    expect(fis.afijo).toBe('prefix');
    expect(fis.tier).toBe(7);
    expect(fis.totalTiers).toBe(9);
    expect(fis.rangos).toEqual([{ min: 2, max: 4 }, { min: 5, max: 8 }]);
    expect(formatearRangos(fis.rangos)).toBe('2-4 a 5-8');

    // 10% reduced Mana Cost of Skills no está en el pool de anillos
    expect(emp[3].modPob).toBeUndefined();
    expect(emp[3].tier).toBeUndefined();
  });

  it('respeta el tier de la copia avanzada (ANILLO_AVANZADO) manteniendo rangos y totalTiers', () => {
    const item = parsearItem(ANILLO_AVANZADO)!;
    const emp = emparejarMods(item, POB_ANILLO.pool);
    expect(emp).toHaveLength(2);

    // En ANILLO_AVANZADO, Vida viene con Tier: 7 y Fuego con Tier: 5
    expect(emp[0].modPob?.id).toBe('IncreasedLife4');
    expect(emp[0].tier).toBe(7);
    expect(emp[0].tierEstimado).toBe(false);
    expect(emp[0].totalTiers).toBe(8);

    expect(emp[1].modPob?.id).toBe('FireResist2');
    expect(emp[1].tier).toBe(5);
    expect(emp[1].tierEstimado).toBe(false);
    expect(emp[1].totalTiers).toBe(7);
  });

  it('reconoce mods híbridos de 2 líneas solo cuando ambas líneas están presentes y cuenta 1 solo afijo', () => {
    const anilloConHibrido = parsearItem(`Item Class: Rings
Rarity: Rare
Light Band
Sapphire Ring
--------
Item Level: 75
--------
+85 to maximum Life
15% increased Mana Regeneration Rate
10% increased Light Radius`)!;

    const emp = emparejarMods(anilloConHibrido, POB_ANILLO.pool);
    expect(emp).toHaveLength(3);
    expect(emp[0].modPob?.id).toBe('IncreasedLife6');
    expect(emp[1].modPob?.id).toBe('LightRadiusAndManaRegeneration2');
    expect(emp[2].modPob?.id).toBe('LightRadiusAndManaRegeneration2');
    expect(emp[1].hibridoId).toBeDefined();
    expect(emp[1].hibridoId).toBe(emp[2].hibridoId);
    expect(emp[1].tier).toBe(2);
    expect(emp[1].totalTiers).toBe(3);

    const h = huecosLibres(anilloConHibrido, emp);
    expect(h.prefijosOcupados).toBe(1);
    expect(h.sufijosOcupados).toBe(1); // el híbrido de 2 líneas ocupa 1 solo sufijo
    expect(resumenHuecosTexto(h)).toBe('Prefijos 1/3 · Sufijos 1/3');

    // Si falta la segunda línea, NO empareja el híbrido: empareja ManaRegeneration1
    const sinLightRadius = parsearItem(`Item Class: Rings
Rarity: Rare
Mana Band
Sapphire Ring
--------
Item Level: 75
--------
15% increased Mana Regeneration Rate`)!;
    const empSolo = emparejarMods(sinLightRadius, POB_ANILLO.pool);
    expect(empSolo[0].modPob?.id).toBe('ManaRegeneration1');
  });

  it('empareja mods con decimales (Life Regeneration y Life Leech)', () => {
    const anilloDec = parsearItem(`Item Class: Rings
Rarity: Rare
Vital Band
Sapphire Ring
--------
Item Level: 75
--------
7.4 Life Regeneration per second
Leech 6.5% of Physical Attack Damage as Life`)!;

    const emp = emparejarMods(anilloDec, POB_ANILLO.pool);
    expect(emp[0].modPob?.id).toBe('LifeRegeneration5');
    expect(emp[1].modPob?.id).toBe('LifeLeech2');
  });
});

describe('huecosLibres', () => {
  it('calcula huecos en raros (3+3) y mágicos (1+1)', () => {
    const raro = anilloRaroNoCorrupto();
    const hRaro = huecosLibres(raro, emparejarMods(raro, POB_ANILLO.pool));
    expect(hRaro).toEqual({
      prefijosOcupados: 2,
      prefijosLibres: 1,
      maxPrefijos: 3,
      sufijosOcupados: 1,
      sufijosLibres: 2,
      maxSufijos: 3,
      sinClasificar: 1,
    });

    const magico = parsearItem(`Item Class: Rings
Rarity: Magic
Healthy Sapphire Ring
--------
Item Level: 75
--------
+25 to maximum Life`)!;
    const hMag = huecosLibres(magico, emparejarMods(magico, POB_ANILLO.pool));
    expect(hMag).toEqual({
      prefijosOcupados: 1,
      prefijosLibres: 0,
      maxPrefijos: 1,
      sufijosOcupados: 0,
      sufijosLibres: 1,
      maxSufijos: 1,
      sinClasificar: 0,
    });
  });
});

describe('probabilidades y costeEsperado', () => {
  const poolSintetico: ModPob[] = [
    { id: 'Life3', tipo: 'Prefix', grupo: 'IncreasedLife', afijo: 'Virile', nivel: 50, peso: 1, lineas: ['+(100-119) to maximum Life'], tags: ['life'] },
    { id: 'Life2', tipo: 'Prefix', grupo: 'IncreasedLife', afijo: 'Robust', nivel: 30, peso: 1, lineas: ['+(60-99) to maximum Life'], tags: ['life'] },
    { id: 'Life1', tipo: 'Prefix', grupo: 'IncreasedLife', afijo: 'Hale', nivel: 10, peso: 1, lineas: ['+(20-59) to maximum Life'], tags: ['life'] },
    { id: 'Mana2', tipo: 'Prefix', grupo: 'IncreasedMana', afijo: 'Blue', nivel: 40, peso: 1, lineas: ['+(60-79) to maximum Mana'], tags: ['mana'] },
    { id: 'Mana1', tipo: 'Prefix', grupo: 'IncreasedMana', afijo: 'Beryl', nivel: 10, peso: 1, lineas: ['+(20-59) to maximum Mana'], tags: ['mana'] },
    { id: 'Phys2', tipo: 'Prefix', grupo: 'PhysicalDamage', afijo: 'Honed', nivel: 40, peso: 1, lineas: ['Adds (4-6) to (8-11) Physical Damage to Attacks'], tags: ['physical'] },
    { id: 'Phys1', tipo: 'Prefix', grupo: 'PhysicalDamage', afijo: 'Glinting', nivel: 10, peso: 1, lineas: ['Adds (1-2) to (3-5) Physical Damage to Attacks'], tags: ['physical'] },
    { id: 'FireDmg1', tipo: 'Prefix', grupo: 'FireDamage', afijo: 'Heated', nivel: 40, peso: 1, lineas: ['Adds (10-12) to (18-20) Fire damage to Attacks'], tags: ['fire'] },
    { id: 'FireRes2', tipo: 'Suffix', grupo: 'FireResistance', afijo: 'of the Volcano', nivel: 50, peso: 1, lineas: ['+(31-35)% to Fire Resistance'], tags: ['fire'] },
    { id: 'FireRes1', tipo: 'Suffix', grupo: 'FireResistance', afijo: 'of the Drake', nivel: 20, peso: 1, lineas: ['+(16-20)% to Fire Resistance'], tags: ['fire'] },
    { id: 'ColdRes2', tipo: 'Suffix', grupo: 'ColdResistance', afijo: 'of the Yeti', nivel: 50, peso: 1, lineas: ['+(31-35)% to Cold Resistance'], tags: ['cold'] },
    { id: 'ColdRes1', tipo: 'Suffix', grupo: 'ColdResistance', afijo: 'of the Seal', nivel: 20, peso: 1, lineas: ['+(16-20)% to Cold Resistance'], tags: ['cold'] },
    { id: 'Str2', tipo: 'Suffix', grupo: 'Strength', afijo: 'of the Bear', nivel: 40, peso: 1, lineas: ['+(21-24) to Strength'], tags: ['attribute'] },
    { id: 'Str1', tipo: 'Suffix', grupo: 'Strength', afijo: 'of the Brute', nivel: 10, peso: 1, lineas: ['+(5-8) to Strength'], tags: ['attribute'] },
    { id: 'Dex1', tipo: 'Suffix', grupo: 'Dexterity', afijo: 'of the Lynx', nivel: 40, peso: 1, lineas: ['+(17-20) to Dexterity'], tags: ['attribute'] },
  ];

  const respuestaSintetica: RespuestaModsPob = {
    base: 'Sapphire Ring',
    tipo: 'Ring',
    rareza: 'RARE',
    nivelItem: 60,
    tags: ['ring'],
    pool: poolSintetico,
    esencias: [
      { nombre: 'Greater Essence of the Body', nivel: 60, mod: { ...poolSintetico[1], peso: 0 } },
    ],
  };

  it('calcula Exalted (0 sin hueco libre) y Chaos respetando mods fracturados', () => {
    const raroLlenoPrefijos = parsearItem(`Item Class: Rings
Rarity: Rare
Full Prefixes
Sapphire Ring
--------
Item Level: 60
--------
+65 to maximum Mana
Adds 5 to 10 Physical Damage to Attacks
Adds 11 to 19 Fire damage to Attacks (fractured)
+32% to Cold Resistance`)!;

    const estado = analizarCrafteo(raroLlenoPrefijos, respuestaSintetica);
    expect(estado.huecos.prefijosLibres).toBe(0);
    expect(estado.huecos.sufijosLibres).toBe(2);

    const res = probabilidades(estado, { grupo: 'IncreasedLife', tierMinimo: 2 });
    const exalted = res.find((r) => r.metodo === 'exalted')!;
    const chaos = res.find((r) => r.metodo === 'chaos')!;
    const essence = res.find((r) => r.metodo === 'essence')!;

    // Sin prefijos libres → Exalted es 0
    expect(exalted.prob).toBe(0);
    expect(exalted.aplicable).toBe(false);
    expect(exalted.nota).toBe('Sin prefijos libres');

    // 3 mods no fracturados (Mana, Phys, ColdRes). Quitar Mana o Phys abre prefijo (pObj=2, pTotal=5+5=10 → 0.2 cada uno); quitar ColdRes deja 0 prefijos libres → 0.
    // Total = (1/3)*0.2 + (1/3)*0.2 + (1/3)*0 = 0.4 / 3
    expect(chaos.prob).toBeCloseTo(0.4 / 3, 6);
    expect(chaos.aplicable).toBe(true);

    // Greater Essence of the Body otorga Life2 (T2 <= 2)
    expect(essence.esencia).toBe('Greater Essence of the Body');
    expect(essence.prob).toBe(1);
    expect(essence.aplicable).toBe(false); // item es raro, necesita base normal/mágica

    // Para un sufijo (FireResistance T1), solo hay sufijos libres → pesoObj=1 / pesoSuf=5 = 0.2
    const resSuf = probabilidades(estado, { grupo: 'FireResistance', tierMinimo: 1 });
    expect(resSuf.find((r) => r.metodo === 'exalted')!.prob).toBeCloseTo(1 / 5, 6);
  });

  it('calcula Augmentation, Regal y Esencia en items mágicos y normales', () => {
    const magico = parsearItem(`Item Class: Rings
Rarity: Magic
Cobalt Sapphire Ring
--------
Item Level: 60
--------
+65 to maximum Mana`)!;
    const estado = analizarCrafteo(magico, respuestaSintetica);

    // Ya tiene prefijo (Mana) → Augmentation para prefijo = 0, para sufijo > 0
    const resPref = probabilidades(estado, { grupo: 'IncreasedLife', tierMinimo: 2 });
    expect(resPref.find((r) => r.metodo === 'augmentation')!.prob).toBe(0);
    // Regal pasa a raro (ambos tipos libres): pesoPref elegible = 3+2+1=6, pesoSuf=7 → total 13, pesoObj=2
    expect(resPref.find((r) => r.metodo === 'regal')!.prob).toBeCloseTo(2 / 13, 6);
    // Esencia aplicable directamente sobre base mágica
    const esPref = resPref.find((r) => r.metodo === 'essence')!;
    expect(esPref.prob).toBe(1);
    expect(esPref.aplicable).toBe(true);

    // Augmentation para sufijo: solo sufijos libres → pesoObj=1 / pesoSuf=7
    const resSuf = probabilidades(estado, { grupo: 'FireResistance', tierMinimo: 1 });
    expect(resSuf.find((r) => r.metodo === 'augmentation')!.prob).toBeCloseTo(1 / 7, 6);
  });

  it('una esencia normal no vale sobre una base normal, y una Perfect solo sobre un raro', () => {
    const base = (rareza: string) => parsearItem(`Item Class: Rings\nRarity: ${rareza}\nSapphire Ring\n--------\nItem Level: 60`)!;
    const esencia = (item: NonNullable<ReturnType<typeof parsearItem>>, nombre: string) =>
      probabilidades(analizarCrafteo(item, { ...respuestaSintetica, esencias: [{ nombre, nivel: 60, mod: { ...poolSintetico[1], peso: 0 } }] }), { grupo: 'IncreasedLife', tierMinimo: 2 }).find((r) => r.metodo === 'essence')!;

    expect(esencia(base('Normal'), 'Greater Essence of the Body').aplicable).toBe(false);
    expect(esencia(base('Normal'), 'Perfect Essence of the Body').aplicable).toBe(false);
    expect(esencia(base('Rare'), 'Perfect Essence of the Body').aplicable).toBe(true);
    expect(esencia(base('Rare'), 'Essence of the Abyss').aplicable).toBe(true);
  });

  it('funciona de extremo a extremo con pob-mods-anillo.json y precios de Ninja', async () => {
    const item = anilloRaroNoCorrupto();
    const estado = analizarCrafteo(item, POB_ANILLO);
    const grupos = gruposDisponibles(estado);
    // IncreasedLife, FireResistance y PhysicalDamage ya están en el anillo → excluidos
    expect(grupos.some((g) => g.grupo === 'IncreasedLife')).toBe(false);
    expect(grupos.some((g) => g.grupo === 'FireResistance')).toBe(false);
    expect(grupos.some((g) => g.grupo === 'ColdResistance')).toBe(true);

    const coldRes = probabilidades(estado, { grupo: 'ColdResistance', tierMinimo: 2 });
    const exalted = coldRes.find((r) => r.metodo === 'exalted')!;
    const chaos = coldRes.find((r) => r.metodo === 'chaos')!;
    const essence = coldRes.find((r) => r.metodo === 'essence')!;

    expect(exalted.prob).toBeGreaterThan(0);
    expect(exalted.prob).toBeLessThan(0.1);
    expect(chaos.prob).toBeGreaterThan(0);
    // ColdResist6 es T2 a ilvl 75 → Greater Essence of Thawing
    expect(essence.esencia).toBe('Greater Essence of Thawing');
    expect(essence.prob).toBe(1);

    // Precios con Ninja (Exalted = 1/300 div, Chaos = 1/20 div, Greater Essence of Thawing = 0.05 div)
    const httpFalso: Peticion = async (_m, url) => {
      if (url.includes('type=Currency')) {
        return {
          estado: 200,
          cache: false,
          cuerpo: {
            core: { primary: 'divine', secondary: 'exalted', rates: { exalted: 300, chaos: 20 } },
            lines: [
              { name: 'Divine Orb', primaryValue: 1 },
              { name: 'Exalted Orb', primaryValue: 1 / 300 },
              { name: 'Chaos Orb', primaryValue: 0.05 },
            ],
          },
        };
      }
      if (url.includes('type=Essences')) {
        return {
          estado: 200,
          cache: false,
          cuerpo: {
            lines: [{ name: 'Greater Essence of Thawing', primaryValue: 0.05 }],
          },
        };
      }
      return { estado: 404, cache: false, cuerpo: null };
    };

    const ninja = new Ninja(httpFalso, 'Liga');
    await ninja.cargarExchange();

    const filas = evaluarCostes(coldRes, ninja);
    const filaEx = filas.find((f) => f.metodo === 'exalted')!;
    const filaEs = filas.find((f) => f.metodo === 'essence')!;
    expect(filaEx.intentos).toBeCloseTo(1 / exalted.prob, 6);
    expect(filaEx.costePrimaria).toBeCloseTo((1 / 300) / exalted.prob, 6);
    expect(filaEx.costeTexto).toBeTruthy();
    expect(filaEs.intentos).toBe(1);
    expect(filaEs.costeTexto).toBe('15 ex'); // 0.05 div * 300 ex/div = 15 ex

    // Sin Ninja (o sin precio): muestra solo intentos, sin coste
    const sinPrecio = evaluarCostes(coldRes);
    expect(sinPrecio.find((f) => f.metodo === 'exalted')!.intentos).toBeCloseTo(1 / exalted.prob, 6);
    expect(sinPrecio.find((f) => f.metodo === 'exalted')!.costeTexto).toBeUndefined();

    // Visibles para Rare: exalted, chaos y essence (porque hay esencia aplicable)
    const visibles = metodosVisiblesParaRareza(filas, 'Rare');
    expect(visibles.map((v) => v.metodo)).toEqual(['exalted', 'chaos', 'essence']);
  });

  it('devuelve prob 0 en items corruptos y formatea coste, probabilidad e intentos', () => {
    const corrupto = parsearItem(ANILLO_RARO)!;
    const estado = analizarCrafteo(corrupto, POB_ANILLO);
    const res = probabilidades(estado, { grupo: 'ColdResistance', tierMinimo: 2 });
    expect(res.every((r) => r.prob === 0 && !r.aplicable)).toBe(true);

    expect(costeEsperado(0.25, 0.5)).toEqual({ intentos: 4, costePrimaria: 2 });
    expect(costeEsperado(0.25)).toEqual({ intentos: 4 });
    expect(costeEsperado(0, 1)).toEqual({});

    expect(formatearProbabilidad(0)).toBe('0 %');
    expect(formatearProbabilidad(1)).toBe('100 %');
    expect(formatearProbabilidad(0.0234)).toBe('2,34 %');
    expect(formatearProbabilidad(0.156)).toBe('15,6 %');
    expect(formatearIntentos(1)).toBe('1');
    expect(formatearIntentos(42.73)).toBe('42,7');
    expect(formatearIntentos(undefined)).toBe('—');
    expect(NOTA_ESTIMACION).toContain('GGG no publica los pesos reales');
  });
});
