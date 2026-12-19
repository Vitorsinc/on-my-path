# Datos del juego incluidos en la app

`src/datos-bases.json` lleva las bases, mods y esencias que usa «Elegir base» en Crafteo, para no depender de
PoB2 en el equipo de quien usa la app. Salen de Path of Building PoE2 (MIT; datos del juego © GGG).

## Actualizar tras un parche del juego

1. Actualiza Path of Building 2 (suele tardar algunos días en incluir lo nuevo).
2. En `app/`: `npm run datos:bases`. Muestra las bases nuevas y quitadas.
3. `npm test` y `npm run typecheck`.
4. Los usuarios reciben los datos con la siguiente versión de la app.

Una clase de objeto nueva hay que añadirla además en `src/bases.ts` y en `TIPOS` de `generar-bases.py`.

Otros datos incluidos que también cambian con los parches: `src/datos-iconos-bases.json` (iconos).
