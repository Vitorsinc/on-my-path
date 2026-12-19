import { describe, expect, it } from 'vitest';
import { claseDeBase, listarBasesIncluidas, modsDeBase, textoDeBase, versionDatos } from './bases';
import { analizarCrafteo, esCrafteable } from './crafteo';
import { parsearItem } from './item';

describe('bases', () => {
  it('traduce el tipo de PoB2 a la clase que escribe el juego', () => {
    expect(claseDeBase({ tipo: 'Ring' })).toBe('Rings');
    expect(claseDeBase({ tipo: 'Staff', subtipo: 'Warstaff' })).toBe('Quarterstaves');
    expect(claseDeBase({ tipo: 'Staff' })).toBe('Staves');
    expect(claseDeBase({ tipo: 'Shield', subtipo: 'Evasion' })).toBe('Bucklers');
    expect(claseDeBase({ tipo: 'Shield', subtipo: 'Armour' })).toBe('Shields');
    expect(claseDeBase({ tipo: 'Jewel' })).toBeUndefined();
  });

  it('construye un item normal que Crafteo acepta', () => {
    const item = parsearItem(textoDeBase('Rings', 'Sapphire Ring', 82))!;
    expect(item).toMatchObject({ clase: 'Rings', rareza: 'Normal', base: 'Sapphire Ring', nivelItem: 82 });
    expect(esCrafteable(item)).toBe(true);
  });
});

describe('datos incluidos en la app', () => {
  it('lista las bases sin PoB2', async () => {
    expect(await versionDatos()).toMatch(/^\d+\.\d+/);
    const bases = await listarBasesIncluidas();
    expect(bases.length).toBeGreaterThan(1000);
    expect(bases.find((b) => b.nombre === 'Sapphire Ring')).toMatchObject({ tipo: 'Ring' });
  });

  it('da los mods y esencias de una base elegida', async () => {
    const item = parsearItem(textoDeBase('Rings', 'Sapphire Ring', 82))!;
    const mods = (await modsDeBase(item))!;
    expect(mods).toMatchObject({ base: 'Sapphire Ring', tipo: 'Ring', nivelItem: 82 });
    expect(mods.pool.some((m) => m.grupo === 'IncreasedLife')).toBe(true);
    expect(mods.esencias.length).toBeGreaterThan(0);
    expect(analizarCrafteo(item, mods).huecos).toBeDefined();
    expect(await modsDeBase({ ...item, base: 'No existe' })).toBeUndefined();
  });
});
