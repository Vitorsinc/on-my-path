"""Genera src/datos-bases.json (bases, mods y esencias) con los datos de Path of Building 2.

Solo lo ejecuta quien mantiene la app, tras cada parche del juego: la app usa el JSON incluido y no
necesita PoB2 para elegir una base. Requiere PoB2 instalado y `cargo build` en src-tauri.

    npm run datos:bases

Dice qué bases entran y salen respecto al JSON anterior; la versión de PoB2 queda dentro del JSON.
"""
import json
import os
import pathlib
import re
import subprocess

APP = pathlib.Path(__file__).resolve().parent.parent
EXE = APP / 'src-tauri' / 'target' / 'debug' / 'on-my-path.exe'

# Los mismos tipos que sabe traducir src/bases.ts.
TIPOS = {
    'Amulet', 'Belt', 'Body Armour', 'Boots', 'Bow', 'Claw', 'Crossbow', 'Dagger', 'Flail', 'Focus', 'Gloves',
    'Helmet', 'One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Quiver', 'Ring', 'Sceptre', 'Shield', 'Spear',
    'Staff', 'Talisman', 'Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword', 'Wand',
}


def pedir(peticiones):
    entrada = ''.join(json.dumps(p) + '\n' for p in peticiones)
    salida = subprocess.run([str(EXE), '--pob-trabajador'], input=entrada.encode(), capture_output=True, timeout=300).stdout
    return [json.loads(l[6:]) for l in salida.decode('utf-8', 'replace').splitlines() if l.startswith('@@OMP ')]


def version_pob():
    registro = pathlib.Path(os.environ['APPDATA']) / 'Path of Building Community (PoE2)' / 'changelog.txt'
    primera = registro.read_text(encoding='utf-8', errors='replace').splitlines()[0]
    m = re.match(r'VERSION\[([^\]]+)\]\[([^\]]+)\]', primera)
    return f'{m[1]} ({m[2]})' if m else 'desconocida'


def main():
    bases = {}
    for b in pedir([{'cmd': 'bases'}])[0]['bases']:
        if b['tipo'] in TIPOS:
            bases.setdefault(b['nombre'], b)
    nombres = sorted(bases)
    textos = [f'Item Class: x\nRarity: Normal\n{n}\n--------\nItem Level: 100\n' for n in nombres]
    respuestas = pedir([{'cmd': 'mods', 'texto': t} for t in textos])
    assert len(respuestas) == len(nombres), (len(respuestas), len(nombres))

    # Los mods y las listas se repiten entre bases: se guardan una vez y cada base apunta por índice.
    def indice(tabla, valor):
        clave = json.dumps(valor, sort_keys=True, ensure_ascii=False)
        return tabla.setdefault(clave, len(tabla))

    mods, pools, listas_esencias, salida = {}, {}, {}, []
    for nombre, r in zip(nombres, respuestas):
        if 'error' in r or r.get('base') != nombre or not r['pool']:
            continue
        pool = [indice(mods, m) for m in sorted(r['pool'], key=lambda m: m['id'])]
        esencias = [[e['nombre'], e['nivel'], indice(mods, e['mod'])] for e in sorted(r['esencias'], key=lambda e: e['nombre'])]
        b = bases[nombre]
        salida.append({
            'nombre': nombre, 'tipo': b['tipo'], **({'subtipo': b['subtipo']} if b.get('subtipo') else {}),
            'nivel': b['nivel'], 'tags': sorted(r['tags']),
            'pool': indice(pools, pool), 'esencias': indice(listas_esencias, esencias),
        })

    datos = {
        'version': version_pob(),
        'mods': [json.loads(k) for k in mods],
        'pools': [json.loads(k) for k in pools],
        'esencias': [json.loads(k) for k in listas_esencias],
        'bases': salida,
    }
    destino = APP / 'src' / 'datos-bases.json'
    antes = {b['nombre'] for b in json.loads(destino.read_text(encoding='utf-8'))['bases']} if destino.exists() else set()
    destino.write_text(json.dumps(datos, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(salida), 'bases,', len(datos['mods']), 'mods,', destino.stat().st_size // 1024, 'KB;',
          'descartadas', len(nombres) - len(salida))
    ahora = {b['nombre'] for b in salida}
    print('PoB2', datos['version'])
    for titulo, lista in (('Nuevas', ahora - antes), ('Quitadas', antes - ahora)):
        print(f'{titulo}: {len(lista)}', ', '.join(sorted(lista)[:40]))


if __name__ == '__main__':
    main()
