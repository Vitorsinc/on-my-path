import { describe, expect, it, vi } from 'vitest';
import { ATAJOS_POR_DEFECTO } from '../atajos';
import {
  type AlmacenamientoAtajos,
  aplicarAtajos,
  guardarAtajosGuardados,
  leerAtajosGuardados,
  renderAtajosRapidos,
  renderPanelAtajos,
} from './atajos-vista';

function crearStorage(inicial: Record<string, string> = {}): AlmacenamientoAtajos & { datos: Map<string, string> } {
  const datos = new Map<string, string>(Object.entries(inicial));
  return {
    datos,
    getItem(clave: string) {
      return datos.get(clave) ?? null;
    },
    setItem(clave: string, valor: string) {
      datos.set(clave, valor);
    },
  };
}

describe('atajos-vista: almacenamiento en localStorage.ajustes', () => {
  it('lee valores por defecto cuando faltan o el JSON no es válido', () => {
    expect(leerAtajosGuardados(crearStorage())).toEqual(ATAJOS_POR_DEFECTO);
    expect(leerAtajosGuardados(crearStorage({ ajustes: '{roto' }))).toEqual(ATAJOS_POR_DEFECTO);
    expect(leerAtajosGuardados(crearStorage({ ajustes: JSON.stringify({ atajoPrincipal: 'Alt+KeyP' }) }))).toEqual({
      atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape',
      atajoPrincipal: 'Alt+KeyP',
      atajoUltimo: '', atajoCaptura: 'F8',
    });
  });

  it('guarda solo atajoCerrar, atajoPrincipal y atajoUltimo sin alterar el resto de ajustes', () => {
    const storage = crearStorage({
      ajustes: JSON.stringify({
        ligaNinja: 'Conquerors of Wraeclast',
        opacidad: 0.94,
        buildPob: 'builds/Deadeye.xml',
        mapasPeligro: ['ele-pen'],
      }),
    });

    guardarAtajosGuardados(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: '', atajoPrincipal: 'Ctrl+Alt+KeyO', atajoUltimo: 'Alt+KeyU', atajoCaptura: 'F8' },
      storage,
    );

    expect(JSON.parse(storage.datos.get('ajustes')!)).toEqual({
      ligaNinja: 'Conquerors of Wraeclast',
      opacidad: 0.94,
      buildPob: 'builds/Deadeye.xml',
      mapasPeligro: ['ele-pen'],
      atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: '',
      atajoPrincipal: 'Ctrl+Alt+KeyO',
      atajoUltimo: 'Alt+KeyU', atajoCaptura: 'F8',
    });
  });
});

describe('atajos-vista: aplicarAtajos (Tauri y modo web)', () => {
  it('valida, invoca configurar_atajos y guarda si el núcleo acepta', async () => {
    const storage = crearStorage({ ajustes: JSON.stringify({ ligaTrade: 'Standard' }) });
    const invocar = vi.fn(async () => undefined);

    const res = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Alt+KeyP', atajoUltimo: 'Alt+KeyU', atajoCaptura: 'F8' },
      invocar,
      storage,
    );

    expect(res).toEqual({
      ok: true,
      atajos: { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Alt+KeyP', atajoUltimo: 'Alt+KeyU', atajoCaptura: 'F8' },
    });
    expect(invocar).toHaveBeenCalledTimes(2);
    expect(invocar).toHaveBeenCalledWith('configurar_captura', { atajo: 'F8' });
    expect(invocar).toHaveBeenCalledWith('configurar_atajos', {
      analizar: '',
      cerrar: 'Escape',
      principal: 'Alt+KeyP',
      ultimo: 'Alt+KeyU',
    });
    expect(JSON.parse(storage.datos.get('ajustes')!)).toMatchObject({
      ligaTrade: 'Standard',
      atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape',
      atajoPrincipal: 'Alt+KeyP',
      atajoUltimo: 'Alt+KeyU', atajoCaptura: 'F8',
    });
  });

  it('rechaza Ctrl+C y duplicados sin llamar al núcleo ni guardar', async () => {
    const inicial = JSON.stringify({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: '', atajoUltimo: '', atajoCaptura: 'F8' });
    const storage = crearStorage({ ajustes: inicial });
    const invocar = vi.fn(async () => undefined);

    const resCtrlC = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Ctrl+KeyC', atajoUltimo: '', atajoCaptura: 'F8' },
      invocar,
      storage,
    );
    expect(resCtrlC.ok).toBe(false);
    if (!resCtrlC.ok) expect(resCtrlC.error).toMatch(/Ctrl\+C/);

    const resDup = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Escape', atajoUltimo: '', atajoCaptura: 'F8' },
      invocar,
      storage,
    );
    expect(resDup.ok).toBe(false);
    if (!resDup.ok) expect(resDup.error).toMatch(/mismo/);

    expect(invocar).not.toHaveBeenCalled();
    expect(storage.datos.get('ajustes')).toBe(inicial);
  });

  it('no guarda y devuelve el mensaje si el núcleo rechaza el atajo', async () => {
    const inicial = JSON.stringify({ atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: '', atajoUltimo: '', atajoCaptura: 'F8' });
    const storage = crearStorage({ ajustes: inicial });
    const invocar = vi.fn(async () => {
      throw 'No se pudo usar Alt+KeyP: puede que otro programa ya lo use';
    });

    const res = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Alt+KeyP', atajoUltimo: '', atajoCaptura: 'F8' },
      invocar,
      storage,
    );

    expect(res).toEqual({
      ok: false,
      error: 'No se pudo usar Alt+KeyP: puede que otro programa ya lo use',
    });
    expect(storage.datos.get('ajustes')).toBe(inicial);
  });

  it('funciona en modo web sin llamar al núcleo, manteniendo validación y guardado', async () => {
    const storage = crearStorage();

    const ok = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: '', atajoPrincipal: 'Escape', atajoUltimo: 'Ctrl+Alt+KeyD', atajoCaptura: 'F8' },
      undefined,
      storage,
    );
    expect(ok.ok).toBe(true);
    expect(leerAtajosGuardados(storage)).toEqual({
      atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: '',
      atajoPrincipal: 'Escape',
      atajoUltimo: 'Ctrl+Alt+KeyD', atajoCaptura: 'F8',
    });

    const fail = await aplicarAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: 'Escape', atajoUltimo: '', atajoCaptura: 'F8' },
      undefined,
      storage,
    );
    expect(fail.ok).toBe(false);
    expect(leerAtajosGuardados(storage)).toEqual({
      atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: '',
      atajoPrincipal: 'Escape',
      atajoUltimo: 'Ctrl+Alt+KeyD', atajoCaptura: 'F8',
    });
  });
});

describe('atajos-vista: renderizado del panel y barra lateral', () => {
  it('renderiza la fila fija, las acciones editables, el modo captura y los errores en rojo', () => {
    const html = renderPanelAtajos(
      { atajoAnalizar: 'Ctrl+KeyC', atajoCerrar: 'Escape', atajoPrincipal: '', atajoUltimo: 'Ctrl+Alt+KeyU', atajoCaptura: 'F8' },
      {
        capturando: 'atajoPrincipal',
        errores: { atajoUltimo: 'No se pudo usar Ctrl+Alt+U', atajoCaptura: 'F8' },
      },
    );

    expect(html).toContain('Atajos de teclado');
    expect(html).toContain('Restablecer');
    expect(html).toContain('Ctrl+C');
    expect(html).toContain('Analizar item');
    expect(html).toContain('data-atajo-limpiar="atajoAnalizar" disabled');
    expect(html).toContain('Cerrar overlay');
    expect(html).toContain('Abrir la ventana principal');
    expect(html).toContain('Mostrar el último item');
    expect(html).toContain('Pulsa la combinación…');
    expect(html).toContain('is-capturing');
    expect(html).toContain('Ctrl+Alt+U');
    expect(html).toContain('has-error');
    expect(html).toContain('No se pudo usar Ctrl+Alt+U');
    expect(html).toContain('data-atajo-limpiar="atajoPrincipal" disabled');
  });

  it('renderiza la barra lateral con solo los atajos configurados', () => {
    const porDefecto = renderAtajosRapidos(ATAJOS_POR_DEFECTO);
    expect(porDefecto).toContain('Atajos rápidos');
    expect(porDefecto).toContain('<span class="kbd">Ctrl+C</span> Analizar item');
    expect(porDefecto).toContain('<span class="kbd">Esc</span> Cerrar overlay');
    expect(porDefecto).not.toContain('Abrir la ventana principal');
    expect(porDefecto).not.toContain('Mostrar el último item');

    const personalizados = renderAtajosRapidos({
      atajoAnalizar: 'Alt+KeyD', atajoCerrar: '',
      atajoPrincipal: 'Alt+KeyP',
      atajoUltimo: 'Ctrl+Shift+Digit1', atajoCaptura: 'F8',
    });
    expect(personalizados).toContain('<span class="kbd">Alt+D</span> Analizar item');
    expect(personalizados).not.toContain('Cerrar overlay');
    expect(personalizados).toContain('<span class="kbd">Alt+P</span> Abrir la ventana principal');
    expect(personalizados).toContain('<span class="kbd">Ctrl+Shift+1</span> Mostrar el último item');
  });
});
