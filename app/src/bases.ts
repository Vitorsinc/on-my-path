// Elegir una base en Crafteo sin copiar un item: clase del juego, texto equivalente a un item Normal y las
// bases, mods y esencias incluidos en la app (datos-bases.json, de herramientas/generar-bases.py).
import type { EsenciaPob, ModPob, RespuestaModsPob } from './crafteo';
import type { Item } from './item';

/** Base tal como la da PoB2 (orden «bases» del trabajador). */
export interface BasePob {
  nombre: string;
  tipo: string;
  subtipo?: string;
  /** Nivel de personaje que pide, para ordenar. */
  nivel?: number;
}

const CLASES: Record<string, string> = {
  Amulet: 'Amulets', Belt: 'Belts', 'Body Armour': 'Body Armours', Boots: 'Boots', Bow: 'Bows', Claw: 'Claws',
  Crossbow: 'Crossbows', Dagger: 'Daggers', Flail: 'Flails', Focus: 'Foci', Gloves: 'Gloves', Helmet: 'Helmets',
  'One Hand Axe': 'One Hand Axes', 'One Hand Mace': 'One Hand Maces', 'One Hand Sword': 'One Hand Swords',
  Quiver: 'Quivers', Ring: 'Rings', Sceptre: 'Sceptres', Shield: 'Shields', Spear: 'Spears', Staff: 'Staves',
  Talisman: 'Talismans', 'Two Hand Axe': 'Two Hand Axes', 'Two Hand Mace': 'Two Hand Maces',
  'Two Hand Sword': 'Two Hand Swords', Wand: 'Wands',
};

/** Clase del item en el juego, o undefined si la base no se puede craftear aquí. */
export function claseDeBase(b: Pick<BasePob, 'tipo' | 'subtipo'>): string | undefined {
  if (b.tipo === 'Staff' && b.subtipo === 'Warstaff') return 'Quarterstaves';
  if (b.tipo === 'Shield' && b.subtipo === 'Evasion') return 'Bucklers';
  return CLASES[b.tipo];
}

/** Lo que copiaría el juego de un item Normal de esa base. */
export function textoDeBase(clase: string, base: string, nivelItem: number): string {
  return `Item Class: ${clase}\nRarity: Normal\n${base}\n--------\nItem Level: ${nivelItem}\n`;
}

interface DatosBases {
  /** Versión y fecha de PoB2 de la que salieron los datos. */
  version: string;
  mods: ModPob[];
  pools: number[][];
  esencias: Array<Array<[nombre: string, nivel: number, mod: number]>>;
  bases: Array<BasePob & { tags: string[]; pool: number; esencias: number }>;
}

// Aparte del resto del código: son cientos de KB que solo hacen falta al elegir una base.
const datos = async (): Promise<DatosBases> => (await import('./datos-bases.json')).default as unknown as DatosBases;

export const versionDatos = async (): Promise<string> => (await datos()).version;

export async function listarBasesIncluidas(): Promise<BasePob[]> {
  return (await datos()).bases;
}

/** Lo mismo que respondería PoB2 para esa base, o undefined si no está incluida. */
export async function modsDeBase(item: Pick<Item, 'base' | 'nivelItem' | 'rareza'>): Promise<RespuestaModsPob | undefined> {
  const d = await datos();
  const b = d.bases.find((x) => x.nombre === item.base);
  if (!b) return undefined;
  const esencias: EsenciaPob[] = d.esencias[b.esencias].map(([nombre, nivel, mod]) => ({ nombre, nivel, mod: d.mods[mod] }));
  return {
    base: b.nombre, tipo: b.tipo, subtipo: b.subtipo, rareza: item.rareza, nivelItem: item.nivelItem ?? 82,
    tags: b.tags, pool: d.pools[b.pool].map((i) => d.mods[i]), esencias,
  };
}
