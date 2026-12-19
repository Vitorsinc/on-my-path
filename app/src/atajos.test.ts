import { describe, expect, it } from 'vitest';
import { comboDeEvento, formatearAtajo, leerAtajos, validarAtajos } from './atajos';

const ev = (code: string, m: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
  ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...m });

describe('atajos', () => {
  it('convierte un keydown en el formato del núcleo', () => {
    expect(comboDeEvento(ev('KeyD', { ctrlKey: true, altKey: true }))).toBe('Ctrl+Alt+KeyD');
    expect(comboDeEvento(ev('Escape'))).toBe('Escape');
    expect(comboDeEvento(ev('ShiftLeft', { shiftKey: true }))).toBeUndefined();
  });
  it('formatea para la interfaz', () => {
    expect(formatearAtajo('Ctrl+Alt+KeyD')).toBe('Ctrl+Alt+D');
    expect(formatearAtajo('Escape')).toBe('Esc');
    expect(formatearAtajo('Shift+Digit3')).toBe('Shift+3');
    expect(formatearAtajo('')).toBe('Sin atajo');
  });
  it('valida duplicados y Ctrl+C', () => {
    expect(validarAtajos({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Escape', atajoUltimo: '', atajoCaptura: '' })).toMatch(/mismo/);
    expect(validarAtajos({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Ctrl+KeyC', atajoUltimo: '', atajoCaptura: '' })).toMatch(/Ctrl\+C/);
    expect(validarAtajos({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Alt+KeyD', atajoUltimo: '', atajoCaptura: '' })).toBeUndefined();
  });
  it('el atajo de analizar no admite otra C ni teclas sueltas', () => {
    const con = (atajoAnalizar: string) => validarAtajos({ atajoAnalizar, atajoCerrar: 'Escape', atajoPrincipal: '', atajoUltimo: '', atajoCaptura: '' });
    expect(con('Ctrl+Alt+KeyC')).toMatch(/tecla C/);
    expect(con('KeyD')).toMatch(/tecla de función/);
    expect(con('Shift+KeyD')).toMatch(/tecla de función/);
    expect(con('Escape')).toBeDefined();
    for (const ok of ['Ctrl+KeyC', 'Alt+KeyD', 'Ctrl+KeyD', 'F5', 'Shift+F5']) expect(con(ok)).toBeUndefined();
  });
  it('lee con valores por defecto', () => {
    expect(leerAtajos({})).toEqual({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: '', atajoUltimo: '', atajoCaptura: 'F8' });
    // F8 ya ocupado por el usuario: la captura se queda sin tecla en vez de quitársela.
    expect(leerAtajos({ atajoUltimo: 'F8' }).atajoCaptura).toBe('');
    expect(leerAtajos({ atajoAnalizar: '' }).atajoAnalizar).toBe('Ctrl+KeyC');
    expect(leerAtajos({ atajoPrincipal: 'Alt+KeyD' }).atajoPrincipal).toBe('Alt+KeyD');
  });
});
