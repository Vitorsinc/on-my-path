<div align="center">

<img src="docs/imagenes/banner.jpg" alt="On my Path — Overlay y panel para Path of Exile 2" width="100%" />

<br />
<br />

<a href="https://github.com/Vitorsinc/on-my-path/releases/latest">
  <img src="https://img.shields.io/github/v/release/Vitorsinc/on-my-path?include_prereleases&style=flat-square&label=Release&color=AF8A4B&labelColor=1A120B" alt="Última release" />
</a>
<a href="https://github.com/Vitorsinc/on-my-path/actions/workflows/windows.yml">
  <img src="https://img.shields.io/github/actions/workflow/status/Vitorsinc/on-my-path/windows.yml?style=flat-square&label=Build%20Windows&labelColor=1A120B" alt="Estado de compilación en Windows" />
</a>
<img src="https://img.shields.io/badge/Plataforma-Windows%2010%2F11-6E5532?style=flat-square&labelColor=1A120B" alt="Windows 10/11" />
<img src="https://img.shields.io/badge/Stack-Tauri%202%20%C2%B7%20Rust%20%C2%B7%20TypeScript-6E5532?style=flat-square&labelColor=1A120B" alt="Tauri 2, Rust y TypeScript" />
<a href="LICENSE">
  <img src="https://img.shields.io/badge/Licencia-GPL--3.0-AF8A4B?style=flat-square&labelColor=1A120B" alt="Licencia GPL-3.0" />
</a>

<br />
<br />

**Herramienta de escritorio todo-en-uno para _Path of Exile 2_ (Windows 10/11).**
<br />
Combina un **overlay rápido sobre el juego** con un **panel completo para segundo monitor**: tasación al instante, análisis real de mejoras con _Path of Building 2_, laboratorio de crafteo, chequeo de Waystones, seguimiento de sesión y valoración del stash.

<br />

[Características](#características-principales) ·
[Capturas](#capturas-de-la-interfaz) ·
[Instalación](#instalación-rápida) ·
[Cómo se usa](#cómo-se-usa) ·
[Reglas de GGG](#reglas-de-ggg-y-privacidad) ·
[Desarrollo](#arquitectura-y-desarrollo)

</div>

---

## ¿Qué es On my Path?

Al jugar a _Path of Exile 2_, valorar objetos raros, saber si una pieza mejora de verdad tu build, decidir si merece la pena craftearla o revisar los mods peligrosos de un Waystone suele obligar a saltar entre varias aplicaciones y pestañas del navegador.

**On my Path** reúne todo ese flujo en una sola aplicación nativa, ligera y 100 % local, diseñada con una estética sobria fiel al propio juego y cumpliendo de forma estricta la política de herramientas de terceros de Grinding Gear Games:

- **Sin robarte el foco ni tapar el combate:** el overlay aparece en el lado opuesto al cursor al pulsar `Ctrl+C` sobre un objeto y se cierra con `Esc`; si lo prefieres, también puede ocultarse solo al apartar el ratón.
- **Dos vistas sincronizadas:** el overlay compacto encima del juego y una ventana principal para tu segundo monitor (o para consultar entre mapas) que recuerda su posición, tamaño y pantalla.
- **Todo en local y sin telemetría:** tus datos, historial, favoritos y ajustes permanecen en tu PC.

---

## Características principales

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Tasación y búsqueda en el trade oficial</h3>
      <ul>
        <li><strong>Precios instantáneos (poe.ninja):</strong> currency, fragmentos, runas, esencias, omens, núcleos de alma, gemas y únicos (todas sus variantes) con caché local de 15 min y gráfico de tendencia de 7 días.</li>
        <li><strong>Raros, mágicos y bases:</strong> filtros editables con rangos <code>mín – máx</code>, marca <strong>P/S</strong> y <strong>tier</strong> (exacto con <code>Ctrl+Alt+C</code> o estimado desde PoB2), propiedades y mods derivados (<em>pseudo</em>).</li>
        <li><strong>Cálculo de armas y defensas:</strong> DPS físico, elemental, caos y proyección de <strong>DPS a Q20</strong>, además de armadura, evasión, escudo de energía, bloqueo y espíritu.</li>
        <li><strong>Control fino del mercado:</strong> modos <strong>Rápido / Amplio (−10 %)</strong>, selector de divisa, estado del vendedor y antigüedad, comparación mod a mod contra tu item, copia de whisper (<code>✉</code>) y enlace directo al trade.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>«¿Me mejora?» con Path of Building 2</h3>
      <ul>
        <li><strong>Simulación real sin abrir PoB2:</strong> ejecuta tu build local de <em>Path of Building Community (PoE2)</em> en segundo plano (dependencia opcional) sin modificar tu configuración de PoB.</li>
        <li><strong>Delta por cada hueco compatible:</strong> evalúa el cambio exacto en <strong>DPS efectivo</strong>, <strong>EHP</strong>, vida, escudo de energía, armadura, evasión, resistencias y velocidad de movimiento.</li>
        <li><strong>Comparativa estilo Diablo IV:</strong> diferencias por mod junto a cada línea (<code>+8</code> en verde / <code>−4%</code> en rojo) tanto en el overlay como en la ventana principal.</li>
        <li><strong>«Pierdes de lo equipado»:</strong> aviso destacado en rojo con los mods que tiene tu pieza actual y desaparecerían al cambiarla.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Tiers y laboratorio de crafteo</h3>
      <ul>
        <li><strong>Desglose de afijos:</strong> identifica prefijos/sufijos, huecos libres (<code>3/3</code> en raros, <code>1/1</code> en mágicos) y tiers alcanzables para el <code>iLvl</code> de la base.</li>
        <li><strong>Probabilidad y coste esperado:</strong> estima probabilidades por intento, intentos medios y coste con Exalted, Chaos (respetando mods fracturados), Regal, Augmentation, Transmutation, Alchemy y Esencias usando precios de poe.ninja.</li>
        <li><strong>Acceso directo desde el overlay:</strong> salta en un clic al laboratorio de crafteo de la ventana principal para analizar la pieza en detalle.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Chequeo de Waystones, sesión y mapas</h3>
      <ul>
        <li><strong>Alerta inmediata en mapas y Tablets:</strong> al copiar un Waystone o Precursor Tablet, evalúa peligros configurables (menos resistencias máximas, penetración, menos recuperación, maldiciones, daño extra, críticos…) con veredicto <strong>Evitar / Precaución / OK</strong>.</li>
        <li><strong>Registro real de sesión:</strong> lee el final de <code>Client.txt</code> para mostrar tu zona actual, reparto de tiempo (mapas, escondite, ciudad), mapas por hora, tiempo medio y muertes.</li>
        <li><strong>Beneficio estimado:</strong> cruza tu sesión con el histórico de Patrimonio para estimar beneficio neto y ritmo por hora.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Stash, mercado y alertas</h3>
      <ul>
        <li><strong>Valoración de patrimonio:</strong> calcula el valor de tus pestañas públicas del trade oficial respetando los límites de peticiones (en serie, lotes de 10) y guarda la evolución diaria por liga. <em>(Lectura por capturas: próximamente.)</em></li>
        <li><strong>Favoritos con precio objetivo:</strong> sigue divisas o únicos de poe.ninja y recibe un aviso cuando alcancen tu precio meta.</li>
        <li><strong>Pulso del mercado:</strong> mayores subidas y bajadas reales de los últimos 7 días y tipos de cambio actualizados.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Comodidad y personalización</h3>
      <ul>
        <li><strong>Atajos globales editables:</strong> configura tus teclas para analizar un item, cerrar el overlay, abrir el panel principal o reabrir el último item.</li>
        <li><strong>Tipografía y aspecto:</strong> elige entre <strong>Exo 2</strong> (por defecto), Alegreya, Inter, Source Sans 3 o Segoe UI; opacidad ajustable con <code>Ctrl+rueda</code> y marcos de rareza y retratos de clase incluidos.</li>
        <li><strong>Convive con otras herramientas:</strong> ignora las copias generadas por otros overlays.</li>
        <li><strong>Actualizaciones firmadas:</strong> aviso automático y actualización en un clic desde la v0.2.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Capturas de la interfaz

### Overlay sobre el juego

Se abre junto al objeto al pulsar `Ctrl+C`, sin interrumpir el movimiento ni el combate:

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/overlay-precio.png" alt="Overlay de tasación de objeto raro en On my Path" width="100%" />
      <br />
      <sub><strong>Tasación de raros:</strong> filtros P/S con tiers, mods derivados, desplegables de divisa/ofertas/listado, modos Rápido/Amplio y ofertas del trade con whisper (<code>✉</code>) e inspector (<code>👁</code>).</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/overlay-mapa.png" alt="Overlay de chequeo de seguridad de Waystone en On my Path" width="100%" />
      <br />
      <sub><strong>Chequeo de Waystones y Tablets:</strong> veredicto inmediato (<em>Evitar / Precaución / OK</em>), cifras de pack size, rareza y revives, y mods resaltados por nivel de riesgo.</sub>
    </td>
  </tr>
</table>

### Panel de escritorio (segundo monitor)

<div align="center">
  <img src="docs/imagenes/panel-inicio.png" alt="Vista Inicio de la ventana principal de On my Path" width="100%" />
  <sub><strong>Inicio:</strong> identidad y zona actual del personaje, último item analizado con veredicto PoB2 y crafteo, resumen de sesión, patrimonio, mapas y divisas.</sub>
</div>

<br />

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/panel-precio.png" alt="Vista Precio en la ventana principal" width="100%" />
      <br />
      <sub><strong>Precio:</strong> vista ampliada de tasación, filtros editables y comparativa de ofertas del trade oficial.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/panel-mejora.png" alt="Vista ¿Me mejora? con Path of Building 2" width="100%" />
      <br />
      <sub><strong>¿Me mejora? (PoB2):</strong> simulación local frente a cada hueco equipado con deltas de DPS, vida, defensas y resistencias.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/panel-crafteo.png" alt="Vista Laboratorio de Crafteo" width="100%" />
      <br />
      <sub><strong>Crafteo:</strong> desglose de prefijos y sufijos, tiers alcanzables a ese <code>iLvl</code> y coste esperado por método.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/imagenes/panel-mapas.png" alt="Vista Mapas y chequeo de mods a evitar" width="100%" />
      <br />
      <sub><strong>Mapas:</strong> selector sincronizado de mods a evitar, último Waystone revisado y rendimiento de la sesión.</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>Ver captura de Patrimonio y Stash</strong></summary>
<br />
<div align="center">
  <img src="docs/imagenes/panel-stash.png" alt="Vista de Patrimonio y Stash en On my Path" width="100%" />
  <sub><strong>Stash:</strong> evolución diaria del patrimonio y desglose por pestañas. Actualmente disponible mediante pestañas públicas del trade oficial; lectura directa por capturas próximamente.</sub>
</div>
</details>

> _Nota: las capturas se han tomado sobre la interfaz real de la aplicación en modo vista previa con datos de ejemplo para mostrar todas las secciones pobladas._

---

## Instalación rápida

### Requisitos previos

- **Sistema operativo:** Windows 10 u 11 (64 bits).
- **Configuración de Path of Exile 2:**
  - **Modo de pantalla:** _Ventana sin bordes_ (_Windowed Fullscreen_). En pantalla completa exclusiva Windows no permite dibujar overlays encima.
  - **Idioma del cliente:** **Inglés** _(necesario para interpretar el texto copiado y consultar poe.ninja y el trade oficial)_.
- **Opcional:** [Path of Building Community (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) instalado en tu PC para activar **«¿Me mejora?»** y la estimación de tiers/crafteo. Sin él, la app compara los mods con lo que marques como equipado.

### Descargar e instalar (recomendado)

1. Descarga el último instalador `OnMyPath_<versión>_x64-setup.exe` desde [**GitHub Releases**](https://github.com/Vitorsinc/on-my-path/releases/latest).
2. Ejecútalo. Se instala únicamente para tu usuario (sin permisos de administrador).
3. Si aparece el aviso de Windows SmartScreen porque el ejecutable aún no cuenta con certificado comercial: pulsa **Más información → Ejecutar de todas formas**.
4. A partir de la **v0.2**, la aplicación comprueba actualizaciones firmadas automáticamente y permite instalarlas con un clic.

Para compilaciones de prueba desde Actions o instrucciones detalladas de solución de problemas, consulta la guía completa en [**docs/instalacion.md**](docs/instalacion.md).

---

## Cómo se usa

Al iniciar **On my Path**, la aplicación queda en segundo plano con un icono de brújula en la **bandeja del sistema** (junto al reloj), que abre la ventana principal al pulsarlo; con el botón derecho puedes reabrir el último item, ir directo a Precio, Crafteo, Stash, Mapas o Ajustes, o salir.

### Controles y atajos por defecto

| Acción | Atajo | Notas |
| --- | --- | --- |
| Analizar item / Waystone | `Ctrl + C` | Con el ratón sobre el objeto en PoE2 |
| Analizar con tiers y prefijos/sufijos exactos | `Ctrl + Alt + C` | Copia avanzada del juego |
| Cerrar el overlay | `Esc` o botón `✕` | Personalizable en Ajustes |
| Fijar / soltar el overlay | Botón `⚲` | Fijado por defecto; suelto, se oculta al apartar el ratón |
| Ajustar opacidad del fondo | `Ctrl + rueda` | Sobre el overlay o desde Ajustes |
| Abrir ventana principal | Botón `▣` o bandeja | También configurable con atajo global |

### De dónde salen los datos

| Tipo de dato | Fuente | Cuándo se consulta |
| --- | --- | --- |
| Divisas, fragmentos, runas, esencias, omens, gemas y únicos | **poe.ninja** (PoE2) | Al copiar (caché local de 15 min) |
| Raros, mágicos y bases | **Trade oficial de GGG** (`/api/trade2`) | Solo al pulsar **Buscar** manualmente |
| Comparación «¿Me mejora?» y pool de crafteo | **Path of Building 2** local | En segundo plano en tu PC (sin red) |
| Zona actual y registro de sesión / mapas | `logs/Client.txt` local | Solo lectura local del final del archivo |
| Valor del stash (pestañas públicas) | **Trade oficial de GGG** | Solo al pulsar **Actualizar** manualmente |

---

## Reglas de GGG y privacidad

On my Path está diseñado desde la primera línea de código para cumplir estrictamente las normas de Grinding Gear Games:

- **Una acción manual = una lectura:** solo lee el portapapeles cuando tú pulsas `Ctrl+C` o tu atajo de analizar (con el juego activo). Nunca hace polling continuo del contenido del portapapeles.
- **Sin automatización en el juego:** ni macros ni clics. Por defecto se analiza con el `Ctrl+C` del propio juego; si eliges otra tecla, cada pulsación envía al juego un único `Ctrl+C`, igual que otras herramientas de precios; si no, no le envía nada.
- **Sin intrusión:** no lee la memoria del proceso del juego ni modifica ninguno de sus archivos.
- **Respeto a las APIs:** cumple de forma estricta las cabeceras `X-Rate-Limit-*` y `Retry-After` del trade oficial, usa caché local de 15 minutos en poe.ninja y envía un `User-Agent` identificable.
- **Privacidad total:** sin cuentas propias, sin analíticas y sin telemetría.

> **Aviso legal:** _On my Path es un proyecto independiente de código abierto y no está afiliado, respaldado ni patrocinado por Grinding Gear Games de ninguna manera. Path of Exile y sus activos son marcas registradas de Grinding Gear Games._

---

## Arquitectura y desarrollo

La aplicación está construida con **Tauri 2** combinando un núcleo nativo ligero en **Rust** con lógica de juego e interfaz modular en **TypeScript**.

### Estructura del repositorio

```text
on-my-path/
├── app/
│   ├── src-tauri/src/        # Núcleo Rust: overlay, portapapeles, atajos, red con caché/límites, PoB2, Client.txt, updater
│   ├── src/                  # Lógica de PoE2 (parser, trade, PoB2 delta, crafteo, mapas, stash) e interfaz overlay
│   ├── src/principal/        # Vistas y estado de la ventana principal (segundo monitor)
│   ├── icono/                # Icono vectorial original de la aplicación (SVG)
│   ├── index.html            # Entrada del overlay
│   └── principal.html        # Entrada de la ventana principal
├── docs/                     # Guías de instalación, plan de fases e imágenes
├── spikes/                   # Pruebas de viabilidad técnica iniciales (fase 0)
└── .github/workflows/        # Compilación, tests y publicación firmada para Windows
```

### Compilar y ejecutar en local

Requisitos: **Visual Studio Build Tools 2022** (C++), **Rust** (`rustup`), **Node.js 22+** y **WebView2** (incluido en Windows 10/11).

```powershell
cd app
npm ci
npm run typecheck   # Comprobación de tipos TypeScript
npm test            # Suite de tests unitarios (Vitest)
npm run dev         # Arranca la app Tauri en modo desarrollo
npm run web:dev     # Vista previa web en navegador (overlay en / y panel en /principal.html)
npm run build       # Genera el instalador NSIS en app/src-tauri/target/release/bundle/nsis/
```

Más detalles de planificación y arquitectura en [**docs/plan.md**](docs/plan.md) y notas de publicación en [**docs/release.md**](docs/release.md).

---

## Licencia y créditos

Distribuido bajo licencia **GNU General Public License v3.0 (GPL-3.0)**. Consulta el archivo [LICENSE](LICENSE) para más detalles. Las imágenes de `app/src/arte-poe/` (marcos de rareza e ilustraciones de clase) son arte de _Path of Exile 2_, © Grinding Gear Games, y no están cubiertas por esa licencia.

Gracias a los proyectos de la comunidad que hacen posible el ecosistema de Path of Exile 2: **Path of Building Community (PoE2)**, **poe.ninja** y **RePoE**.
