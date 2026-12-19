// Atajos de teclado globales editables en Ajustes. Se guardan en localStorage 'ajustes' (atajoAnalizar, atajoCerrar,
// atajoPrincipal, atajoUltimo, atajoCaptura) con el formato que entiende el núcleo: modificadores + código de tecla
// (KeyboardEvent.code), p. ej. "Ctrl+Alt+KeyD" o "Escape". "" = sin atajo.
// Analizar usa por defecto Ctrl+C, la copia del propio juego. Si el usuario elige otra tecla, solo vale esa: con el
// juego activo, cada pulsación le envía un Ctrl+C (así lo hacen las demás apps de precios).

export type AccionAtajo = 'atajoAnalizar' | 'atajoCerrar' | 'atajoPrincipal' | 'atajoUltimo' | 'atajoCaptura';

export const ACCIONES_ATAJO: Array<{ clave: AccionAtajo; etiqueta: string; ayuda: string }> = [
  { clave: 'atajoAnalizar', etiqueta: 'Analizar item', ayuda: 'Con el ratón sobre el item, dentro del juego' },
  { clave: 'atajoCerrar', etiqueta: 'Cerrar overlay', ayuda: 'Solo está activo mientras el overlay se ve' },
  { clave: 'atajoPrincipal', etiqueta: 'Abrir la ventana principal', ayuda: 'Global: funciona también dentro del juego' },
  { clave: 'atajoUltimo', etiqueta: 'Mostrar el último item', ayuda: 'Vuelve a abrir el overlay con el item copiado' },
  { clave: 'atajoCaptura', etiqueta: 'Capturar la pantalla del juego', ayuda: 'Una captura por pulsación, solo con el juego activo. Se guarda en tu equipo' },
];

/** Copia del propio juego: el atajo de analizar por defecto. */
export const COPIA_JUEGO = 'Ctrl+KeyC';

export const ATAJOS_POR_DEFECTO: Record<AccionAtajo, string> = {
  atajoAnalizar: COPIA_JUEGO,
  atajoCerrar: 'Escape',
  atajoPrincipal: '',
  atajoUltimo: '',
  atajoCaptura: 'F8',
};

const MODIFICADORES = new Set(['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight']);

/** Combinación de un keydown en el formato del núcleo, o undefined si solo se pulsó un modificador. */
export function comboDeEvento(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): string | undefined {
  if (!e.code || MODIFICADORES.has(e.code)) return undefined;
  const partes: string[] = [];
  if (e.ctrlKey) partes.push('Ctrl');
  if (e.altKey) partes.push('Alt');
  if (e.shiftKey) partes.push('Shift');
  if (e.metaKey) partes.push('Super');
  partes.push(e.code);
  return partes.join('+');
}

/** Texto legible: "Ctrl+Alt+KeyD" → "Ctrl+Alt+D", "Digit1" → "1", "Escape" → "Esc". */
export function formatearAtajo(combo: string): string {
  if (!combo) return 'Sin atajo';
  return combo
    .split('+')
    .map((p) => p.replace(/^Key([A-Z])$/, '$1').replace(/^Digit(\d)$/, '$1').replace(/^Numpad(\d)$/, 'Num $1').replace(/^Escape$/, 'Esc'))
    .join('+');
}

/** Valida en la interfaz lo que el núcleo también rechaza. Devuelve el error o undefined. */
export function validarAtajos(atajos: Record<AccionAtajo, string>): string | undefined {
  const usados = Object.values(atajos).filter(Boolean);
  if (Object.entries(atajos).some(([k, v]) => k !== 'atajoAnalizar' && v === COPIA_JUEGO)) return 'Ctrl+C es la copia del juego: solo sirve para analizar';
  const analizar = atajos.atajoAnalizar;
  if (analizar !== COPIA_JUEGO && /(^|\+)KeyC$/.test(analizar)) return 'Con la tecla C, el atajo de analizar solo puede ser Ctrl+C';
  if (analizar && !/^(.*\+)?F\d+$/.test(analizar) && !/(Ctrl|Alt|Super)\+/.test(analizar)) {
    return 'Usa una tecla de función (F1…F12) o una combinación con Ctrl o Alt: una tecla suelta te impediría escribir en el juego';
  }
  if (new Set(usados).size !== usados.length) return 'Dos acciones no pueden usar el mismo atajo';
  return undefined;
}

/** Lee los atajos de un objeto de ajustes (con los valores por defecto si faltan). */
export function leerAtajos(ajustes: Partial<Record<AccionAtajo, unknown>>): Record<AccionAtajo, string> {
  const r = { ...ATAJOS_POR_DEFECTO };
  for (const { clave } of ACCIONES_ATAJO) if (typeof ajustes[clave] === 'string') r[clave] = ajustes[clave] as string;
  if (!r.atajoAnalizar) r.atajoAnalizar = COPIA_JUEGO;
  // Quien ya usaba F8 para otra cosa antes de existir la captura conserva su atajo.
  if (typeof ajustes.atajoCaptura !== 'string' && Object.entries(r).some(([k, v]) => k !== 'atajoCaptura' && v === r.atajoCaptura)) r.atajoCaptura = '';
  return r;
}

/** Tecla con la que se analiza un item, para los textos de ayuda: "Ctrl+C" o la que haya elegido el usuario. */
export function teclaAnalizar(): string {
  try {
    return formatearAtajo(leerAtajos(JSON.parse(localStorage.getItem('ajustes') ?? '{}') ?? {}).atajoAnalizar);
  } catch {
    return 'Ctrl+C';
  }
}

/** Envía los atajos al núcleo ("" en analizar = la copia del juego, que no hay que registrar). Rechaza con el mensaje del núcleo si alguno no se puede registrar. */
export async function enviarAtajos(invocar: (cmd: string, args: Record<string, unknown>) => Promise<unknown>, a: Record<AccionAtajo, string>) {
  await invocar('configurar_atajos', { cerrar: a.atajoCerrar, principal: a.atajoPrincipal, ultimo: a.atajoUltimo, analizar: a.atajoAnalizar === COPIA_JUEGO ? '' : a.atajoAnalizar });
  await invocar('configurar_captura', { atajo: a.atajoCaptura });
}
