# On my Path: instalar y probar en Windows

Versión de prueba: overlay con el precio de un item al copiarlo con **Ctrl+C** en Path of Exile 2.

## Antes de empezar, en el juego

- **Opciones > Gráficos > Modo de pantalla: Ventana sin bordes** (o pantalla completa en ventana). En pantalla completa exclusiva ningún overlay puede dibujarse encima.
- **Idioma del juego: inglés.** Esta versión solo entiende el texto que copia el cliente en inglés (los precios de poe.ninja y del trade están en inglés).

## Opción A: instalador de la última release (recomendada)

Descarga `OnMyPath_<versión>_x64-setup.exe` de https://github.com/Vitorsinc/on-my-path/releases/latest y ejecútalo. Se instala solo para tu usuario, sin permisos de administrador. Windows SmartScreen avisará de que el programa no está firmado: **Más información > Ejecutar de todas formas**.

Solo hace falta una vez: a partir de la 0.2 la app se actualiza sola (ver «Actualizaciones»).

## Opción A2: instalador de una compilación concreta

Cada cambio en el repositorio compila la app en un Windows de GitHub y guarda el instalador.

1. Abre https://github.com/Vitorsinc/on-my-path/actions/workflows/windows.yml
2. Entra en la última ejecución en verde de tu rama y baja hasta **Artifacts**.
3. Descarga **on-my-path-windows** (un .zip) y descomprímelo.
4. Ejecuta `On my Path_0.1.0_x64-setup.exe`. Se instala solo para tu usuario, sin permisos de administrador.
5. Windows SmartScreen avisará de que el programa no está firmado: **Más información > Ejecutar de todas formas**.

En el mismo .zip va `on-my-path.exe` suelto, por si prefieres no instalar nada: también funciona con doble clic.

## Opción B: compilar en tu PC

Requisitos (una sola vez):

1. **Visual Studio Build Tools 2022** con la carga de trabajo «Desarrollo para el escritorio con C++»: https://visualstudio.microsoft.com/es/visual-cpp-build-tools/
2. **Rust**: https://rustup.rs (acepta las opciones por defecto).
3. **Node.js 22 o superior**: https://nodejs.org
4. **WebView2**: ya viene con Windows 10/11 actualizados.

Después, en una terminal (PowerShell) dentro de la carpeta del repositorio:

```powershell
cd app
npm ci
npm run dev      # arranca la app en modo desarrollo (la primera vez tarda varios minutos)
npm run build    # o crea el instalador en app\src-tauri\target\release\bundle\nsis\
```

## Actualizaciones

Desde la versión 0.2, la app busca una versión nueva un minuto después de arrancar y luego cada media hora. Si la hay, el panel muestra «Hay una versión nueva» con un botón para instalarla: descarga el instalador, comprueba su firma y se reinicia ya actualizada. También se puede buscar a mano en ⚙ Ajustes > **Comprobar actualizaciones**.

Para publicar una versión nueva: sube el número de versión en `app/package.json`, `app/src-tauri/tauri.conf.json` y `app/src-tauri/Cargo.toml`, y en GitHub > Actions > **Windows** > **Run workflow** marca «Publicar una release». El flujo compila, firma el instalador con la clave guardada en los secretos del entorno `release` (`TAURI_SIGNING_PRIVATE_KEY` y `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) (hay que aprobar la ejecución cuando GitHub lo pida) y publica la release con `latest.json`, que es lo que lee la app.

## Cómo se usa

- Al arrancar no se ve ninguna ventana: aparece un icono en la bandeja del sistema (junto al reloj). Al pulsarlo se abre la ventana principal; con el botón derecho sale el menú, desde donde se cierra la app.
- Con el juego activo, pon el ratón sobre un item y pulsa **Ctrl+C**. El panel aparece en la mitad de pantalla contraria al item, sin tapar los orbes ni la barra de habilidades.
- **Esc** o la ✕ cierran el panel. Desde la bandeja, «Mostrar el último item» lo vuelve a abrir.
- El panel se queda abierto hasta que lo cierres con Esc o ✕, o copies otro item. Con el botón ⚲ puedes hacer que se oculte solo al apartar el ratón.
- **Ctrl+rueda** sobre el panel cambia la opacidad del fondo; también en ⚙ Ajustes.
- En ⚙ Ajustes se elige la liga. Por defecto se usa la liga actual que indica poe.ninja.

### De dónde sale cada precio

| Item | Fuente | Cuándo se consulta |
| --- | --- | --- |
| Currency, fragmentos, runas, esencias, núcleos de alma, gemas sin tallar, omens… | poe.ninja | Al copiar (datos en caché 15 min) |
| Únicos | poe.ninja, todas sus variantes | Al copiar (caché 15 min) |
| Raros, mágicos y bases | Trade oficial de GGG | Solo al pulsar **Buscar en el trade** |

Para los raros, el panel marca los mods explícitos con un mínimo un 10 % por debajo del valor del item (el margen se cambia en Ajustes). Puedes desmarcar mods o cambiar los mínimos antes de buscar. El precio estimado es la mediana de las 5 ofertas más baratas, y se indica desde cuánto empiezan.

## Qué comprobar en esta prueba

1. ¿El panel aparece encima del juego en ventana sin bordes?
2. ¿El juego conserva el foco (puedes seguir moviéndote y usando habilidades con el panel abierto)?
3. ¿Funcionan los clics en el panel (casillas, Buscar, ⚙) sin que el juego pierda el foco? Si no, activa en Ajustes «El panel toma el foco».
4. ¿Salen precios de currency, de un único y de un raro? ¿Coinciden más o menos con lo que ves en poe.ninja y en el trade?
5. Si algo no sale bien: ⚙ Ajustes > **Ver el texto copiado**, y pásame ese texto junto con lo que esperabas ver.

## Reglas que sigue

- Lee el portapapeles una sola vez por cada Ctrl+C (o atajo de analizar) que pulsas, y solo con el juego activo. Para saber que has copiado algo mira el contador de cambios del portapapeles de Windows, que no lee su contenido.
- Por defecto se analiza con el Ctrl+C del propio juego. Si eliges otra tecla (Ajustes > Atajos de teclado), solo funciona esa y cada pulsación envía al juego un único Ctrl+C. No le envía nada más ni lee su memoria.
- poe.ninja: User-Agent identificable y caché de 15 minutos, como pide su documentación.
- Trade: una búsqueda (2 peticiones) por pulsación del botón, respetando las cabeceras `X-Rate-Limit-*` y `Retry-After` de GGG.

## Limitaciones conocidas

- Solo cliente en inglés.
- Aún no hay comparación con lo equipado (PoB2), tiers de crafteo ni vista para el segundo monitor.
- Los mods que no se encuentran en el trade aparecen tachados y no se usan en la búsqueda.
- No se ha podido probar contra poe.ninja ni el trade reales desde el entorno de desarrollo: es lo primero que hay que confirmar en tu PC.
