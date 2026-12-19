// @ts-nocheck
import './principal.css';
import { FUENTES, guardarFuente, iniciarFuente, leerFuente, esFuente } from '../fuentes';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { version as versionPaquete } from '../../package.json';
import { listen } from '@tauri-apps/api/event';
import { iniciarBarraTitulo } from './barra-titulo';
import { aplicarArteRarezas, claseDeAscendencia, rarezaDeArte, urlArte } from '../arte';
import {
  esEsenciaDeRaro,
  evaluarCostes,
  formatearIntentos,
  formatearProbabilidad,
  formatearRangos,
  gruposDisponibles,
  metodosVisiblesParaRareza,
  NOTA_ESTIMACION,
  probabilidades,
  resumenHuecosTexto,
  tituloTierEstimado,
} from '../crafteo';
import { formatearCambio, svgSparkline } from '../grafico';
import { iconosCargados, urlIconoSegura } from '../iconos';
import { iconoBase } from '../iconos-bases';
import retratosClase from '../datos-retratos-clase.json';
import { actualizarBase, calcularBeneficio, CLAVE_BASE_SESION, formatearDuracion, leerBase, mapasDeSesion, resumirSesion } from '../sesion';
import { parsearItem } from '../item';
import {
  etiquetaVeredictoMapa,
  evaluarMapa,
  formatearPropiedadesMapa,
  idsPeligroPorDefecto,
  leerMapa,
  PATRONES_MAPA_DEFECTO,
  patronesEvitables,
} from '../mapas';
import { botonesEquipar, etiquetaBasica, guardarPieza, leerEquipado, modsComparadosHtml, nombrePieza } from '../equipado';
import { traducirHueco, etiquetaVeredicto, formatearValorLinea, marcasEquipado, mejorHueco, perdidosHtml, referenciaEquipado } from '../mejora';
import { abreviar, redondear } from '../ninja';
import { evaluarFavorito, guardarFavoritos, leerFavoritos, parsearObjetivo } from '../favoritos';
import { resumirOfertas } from '../precio';
import { textoSeleccion } from '../seleccion';
import { NOTA_STASH_PUBLICO, serieHistoricoStash } from '../stash';
import { WAYSTONE_PELIGROSO } from '../test/ejemplos';
import { haceCuanto, rangoInvalido } from '../trade';
import {
  esTauri,
  guardarMapasPeligroOverlay,
  iniciarDatosReales,
  leerMapasPeligroOverlay,
  nombreBuildDesdeRuta,
  rarezaACss,
} from './datos';
import { iniciarEditorAtajos } from './atajos-vista';
import { teclaAnalizar } from '../atajos';
import { renderFiltrosItemTrade, renderPanelFiltrosTrade, renderPanelResultadosTrade } from './trade-vista';
import { guardarPlan } from "../planificador";
import { crearSelectorBase } from './base-vista';
import { crearPlanPrincipal } from './plan-principal';

(function () {
  // Fuente de la interfaz (compartida con el overlay).
  iniciarFuente((id) => {
    const sel = document.getElementById("setting-font");
    if (sel) sel.value = id;
  });
  const selFuente = document.getElementById("setting-font");
  if (selFuente) {
    selFuente.innerHTML = FUENTES.map((f) => `<option value="${f.id}">${f.nombre}</option>`).join("");
    selFuente.value = leerFuente();
    selFuente.addEventListener("change", () => {
      if (esFuente(selFuente.value)) guardarFuente(selFuente.value);
    });
  }
  "use strict";

  /* =======================================================================
     ICONOS REALES DE PATH OF EXILE 2 (CDN GGG y poe.ninja)
     ======================================================================= */
  const ICONOS = {
    "Hinekora's Lock": "https://assets.poe.ninja/poe2/items/stackablecurrency/hinekoraslock.webp",
    "Cryptic Key": "https://assets.poe.ninja/poe2/items/stackablecurrency/strongboxskeletonkey.webp",
    "Omen of Putrefaction": "https://assets.poe.ninja/poe2/items/omen/omenonabyssveilallandcorrupt.webp",
    "Omen of Dextral Crystallisation": "https://assets.poe.ninja/poe2/items/omen/omenonperfectessencesuffix.webp",
    "Perfect Essence of Battle": "https://assets.poe.ninja/poe2/items/stackablecurrency/attackessenceperfect.webp",
    "Ingenuity": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQmVsdHMvVW5pcXVlcy9XaWRvd21ha2VyIiwidyI6MiwiaCI6MSwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/394f71de07/Widowmaker.png",
    "Vaal Mitts": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQXJtb3Vycy9HbG92ZXMvQmFzZXR5cGVzL0dsb3Zlc1N0cjA1IiwidyI6MiwiaCI6Miwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/30e916dc14/GlovesStr05.png",
    "Sekhema Sandals": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQXJtb3Vycy9Cb290cy9CYXNldHlwZXMvQm9vdHNJbnQwNiIsInciOjIsImgiOjIsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/0fe23f857a/BootsInt06.png",
    "Amethyst Ring": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvUmluZ3MvQmFzZXR5cGVzL0FtZXRoeXN0UmluZyIsInciOjEsImgiOjEsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/352427171d/AmethystRing.png",
    "Prismatic Ring": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvUmluZ3MvQmFzZXR5cGVzL1ByaXNtYXRpY1JpbmciLCJ3IjoxLCJoIjoxLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/a9bd534c46/PrismaticRing.png",
    "Utility Belt": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQmVsdHMvQmFzZXR5cGVzL0JlbHQxMCIsInciOjIsImgiOjEsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/d95952e174/Belt10.png",
    "Dualstring Bow": "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvV2VhcG9ucy9Ud29IYW5kV2VhcG9ucy9Cb3dzL0Jhc2V0eXBlcy9Cb3cwNiIsInciOjIsImgiOjQsInNjYWxlIjoxLCJyZWFsbSI6InBvZTIifV0/b0a606586d/Bow06.png",
    "Exalted Orb": "https://assets.poe.ninja/poe2/items/stackablecurrency/currencyaddmodtorare.webp",
    "Chaos Orb": "https://assets.poe.ninja/poe2/items/stackablecurrency/currencyrerollrare.webp",
    "Divine Orb": "https://assets.poe.ninja/poe2/items/stackablecurrency/currencymodvalues.webp",
    "Orb of Annulment": "https://assets.poe.ninja/poe2/items/stackablecurrency/annullorb.webp",
    "Mirror of Kalandra": "https://assets.poe.ninja/poe2/items/stackablecurrency/currencyduplicate.webp",
    "Greater Essence of Haste": "https://assets.poe.ninja/poe2/items/stackablecurrency/greaterspeedessence.webp",
    "Omen of Dextral Erasure": "https://assets.poe.ninja/poe2/items/omen/voodooomens3dark.webp",
    "Omen of Whittling": "https://assets.poe.ninja/poe2/items/omen/voodooomens1dark.webp"
  };

  let DIV_TO_EX = 277.5;

  const DIVISA_NOMBRE = {
    div: "Divine Orb",
    divine: "Divine Orb",
    ex: "Exalted Orb",
    exalt: "Exalted Orb",
    chaos: "Chaos Orb",
    annul: "Orb of Annulment",
    mirror: "Mirror of Kalandra"
  };

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Fallback de imágenes rotas compatible con CSP estricta (sin atributos onerror inline).
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains("moneda")) {
      img.replaceWith(document.createTextNode(` ${img.alt}`));
      return;
    }
    if (img.classList.contains("curr-ico")) {
      const s = document.createElement("span");
      s.className = "curr-ico-empty";
      s.style.width = `${img.width || 17}px`;
      s.style.height = `${img.height || 17}px`;
      s.setAttribute("aria-hidden", "true");
      img.replaceWith(s);
    } else if (img.parentElement && img.parentElement.classList.contains("item-slot")) {
      img.parentElement.classList.add("is-empty");
      if (img.dataset.emptyTitle) {
        img.parentElement.title = img.dataset.emptyTitle;
        img.parentElement.setAttribute("aria-label", img.dataset.emptyTitle);
      }
      img.remove();
    }
  }, true);

  const TITULO_ICONO_TRADE = "Icono disponible al buscar en el trade";

  function urlIconoPermitida(url) {
    return typeof url === "string" && (
      url.startsWith("https://web.poecdn.com/") ||
      url.startsWith("https://assets.poe.ninja/") ||
      url.startsWith("https://cdn.poe2db.tw/") ||
      url.startsWith("data:image/")
    ) ? url : undefined;
  }

  function esRarezaSinIconoBase(rareza) {
    return rareza === "Rare" || rareza === "Magic" || rareza === "Normal";
  }

  function iconoItemReal(item, tamano = 32) {
    if (!item) {
      return `<span class="item-slot is-empty" style="width:${tamano}px;height:${tamano}px"></span>`;
    }
    const nombre = item.nombre || item.name || "";
    const base = item.base || "";
    const url = urlIconoPermitida(
      item.iconoUrl ||
      controladorReal?.obtenerIcono(item) ||
      item.icono ||
      (nombre && ICONOS[nombre]) ||
      (base && ICONOS[base]) ||
      (esRarezaSinIconoBase(item.rareza) ? iconoBase(base, nombre) : undefined)
    );
    const tituloVacio = esRarezaSinIconoBase(item.rareza)
      ? TITULO_ICONO_TRADE
      : (nombre || base || "Item");
    if (!url) {
      const safeTitle = escHtml(tituloVacio);
      return `<span class="item-slot is-empty" style="width:${tamano}px;height:${tamano}px" title="${safeTitle}" aria-label="${safeTitle}"></span>`;
    }
    const imgSize = Math.max(12, tamano - 8);
    const safeAlt = escHtml(nombre || base || "Item");
    const safeEmpty = escHtml(tituloVacio);
    return `<span class="item-slot" style="width:${tamano}px;height:${tamano}px"><img src="${escHtml(url)}" alt="${safeAlt}" data-empty-title="${safeEmpty}" loading="lazy" width="${imgSize}" height="${imgSize}"></span>`;
  }

  function renderCabeceraItem(nombre, base, ilvl, rarityCss, arte, incluirIlvl = false, usarH2 = false) {
    const dosLineas = arte === "rare" || arte === "unique" || arte === "magic" || arte === "foil";
    const tag = usarH2 ? "h2" : "div";
    const baseVisible = base && base !== nombre ? base : "";
    const subTexto = incluirIlvl
      ? [baseVisible, ilvl ? `ilvl ${ilvl}` : ""].filter(Boolean).join(" · ")
      : baseVisible;

    if (dosLineas) {
      const subHtml = subTexto ? `<div class="item-base">${escHtml(subTexto)}</div>` : "";
      return `
        <div class="item-header rarity-${escHtml(rarityCss)}">
          <${tag} class="item-name">${escHtml(nombre)}</${tag}>
          ${subHtml}
        </div>
      `;
    }

    const subHtml = subTexto ? `<div class="item-header-sub">${escHtml(subTexto)}</div>` : "";
    return `
      <div class="item-header rarity-${escHtml(rarityCss)}">
        <${tag} class="item-name">${escHtml(nombre)}</${tag}>
      </div>
      ${subHtml}
    `;
  }

  function renderPropiedadesReal(item) {
    const lineas = item.lineasPropiedades;
    if (lineas && lineas.length) {
      const contenido = lineas
        .map((l) => {
          if (l.tipo === "separador") {
            return '<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>';
          }
          if (l.tipo === "secundario") {
            return `<div class="item-prop-line is-secondary"><span class="prop-label">${escHtml(l.etiqueta)}: </span><span class="prop-val num">${escHtml(l.valor)}</span></div>`;
          }
          const valCls = l.tipo === "mod" ? "prop-val is-mod num" : "prop-val num";
          const extra = l.extra ? ` <span class="prop-extra">(${escHtml(l.extra)})</span>` : "";
          return `<div class="item-prop-line"><span class="prop-label">${escHtml(l.etiqueta)}: </span><span class="${valCls}">${escHtml(l.valor)}</span>${extra}</div>`;
        })
        .join("");
      return `<div class="item-props-block">${contenido}</div>`;
    }
    if (item.props && item.props.length) {
      return `<div class="item-props">${item.props.map((p) => `<div>${escHtml(p)}</div>`).join("")}</div>`;
    }
    return "";
  }

  function renderEstadoFinalReal(item) {
    const estados = [];
    if (item.sinIdentificar) estados.push("Unidentified");
    if (item.corrupto) estados.push("Corrupted");
    if (!estados.length) return "";
    return `<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>` +
      estados.map((e) => `<div class="item-status-flag c-bad">${e}</div>`).join("");
  }

  // Flechas ▲/▼ frente al item equipado: solo si «¿Me mejora?» ya calculó este mismo item.
  function referenciaEquipadoReal(item) {
    if (!esTauri || !item || (realMejora?.estado !== "listo" && realMejora?.estado !== "basica")) return undefined;
    if (realMejora.item !== item && realMejora.item?.texto !== item.texto) return undefined;
    return referenciaEquipado(realMejora.huecos);
  }

  function renderModsYAmbientacionReal(item, sinModsTexto, mostrarKind = false, conPerdidos = true) {
    const tieneMods = Boolean(item.mods && item.mods.length);
    const tieneAmb = Boolean(item.ambientacion && item.ambientacion.length);
    const emparejadosItem = esTauri && realCrafteo?.estado === "listo" && realCrafteo.item.texto === item.texto
      ? realCrafteo.crafteo.emparejados
      : null;
    let html = "";
    if (tieneMods) {
      const modsHtml = item.mods
        .map((m, idx) => {
          const emp = emparejadosItem
            ? (emparejadosItem[idx]?.mod.texto === m.text ? emparejadosItem[idx] : emparejadosItem.find((e) => e.mod.texto === m.text))
            : null;
          const tierVal = m.tier ?? emp?.tier;
          const kindVal = (m.kind === "P" || m.kind === "S")
            ? m.kind
            : (emp?.afijo === "prefix" ? "P" : emp?.afijo === "suffix" ? "S" : m.kind);
          const tierCls = tierVal === 1 ? "tier-badge tier-1" : tierVal >= 6 ? "tier-badge tier-low" : "tier-badge";
          const estCls = !m.tier && emp?.tier !== undefined ? " is-est" : "";
          const tierTitle = emp && tierVal !== undefined ? tituloTierEstimado(emp) : "";
          const kindHtml = mostrarKind && (kindVal === "P" || kindVal === "S")
            ? `<span class="affix-kind" title="${kindVal === "P" ? "Prefijo" : "Sufijo"}${m.kind === kindVal ? "" : " estimado"}">${kindVal}</span>`
            : "";
          const badge = tierVal !== undefined
            ? `<span class="${tierCls}${estCls}"${tierTitle ? ` title="${escHtml(tierTitle)}"` : ""}>T${tierVal}</span>`
            : "";
          const cmp = marcasEquipado(m.text, referenciaEquipadoReal(item), item.mods.map((x) => x.text));
          return `<li class="mod-row"><span>${cmp.antes}${escHtml(m.text)}${cmp.despues}</span><span class="mod-meta">${kindHtml}${badge}</span></li>`;
        })
        .join("");
      html += `<ul class="mod-list">${modsHtml}</ul>`;
      if (conPerdidos) html += perdidosHtml([...(item.implicitos || []), ...item.mods.map((m) => m.text)], referenciaEquipadoReal(item));
    } else if (!tieneAmb) {
      html += `<ul class="mod-list"><li class="c-muted" style="font-size: var(--fs-sm); text-align: center;">${escHtml(sinModsTexto)}</li></ul>`;
    }
    if (tieneAmb) {
      if (tieneMods) {
        html += '<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>';
      }
      html += `<div class="item-flavour">${item.ambientacion.map((l) => `<div>${escHtml(l)}</div>`).join("")}</div>`;
    }
    return html;
  }

  function icono(nombre, tamano = 32) {
    const safe = escHtml(nombre);
    const url = ICONOS[nombre];
    if (!url) {
      return `<span class="item-slot is-empty" style="width:${tamano}px;height:${tamano}px" title="${safe}" aria-label="${safe}"></span>`;
    }
    const imgSize = Math.max(12, tamano - 8);
    return `<span class="item-slot" style="width:${tamano}px;height:${tamano}px"><img src="${url}" alt="${safe}" loading="lazy" width="${imgSize}" height="${imgSize}"></span>`;
  }

  function iconoDivisa(unidad, tamano = 17) {
    const key = DIVISA_NOMBRE[unidad] || unidad;
    const safe = escHtml(key);
    const url = ICONOS[key];
    if (!url) {
      return `<span class="curr-ico-empty" style="width:${tamano}px;height:${tamano}px" title="${safe}" aria-hidden="true"></span>`;
    }
    return `<img class="curr-ico" src="${url}" alt="${safe}" title="${safe}" loading="lazy" width="${tamano}" height="${tamano}">`;
  }

  function itemIconName(item) {
    if (!item) return "";
    const n = item.name || item.nombre || "";
    const b = item.base || "";
    if (ICONOS[n]) return n;
    if (ICONOS[b]) return b;
    return n || b;
  }

  function precioConIcono(texto, tamano = 17) {
    const str = escHtml(texto);
    if (/\bdiv(ine)?(\/h|\/mapa)?\b/i.test(str)) {
      return `<span class="price-inline"><span>${str}</span>${iconoDivisa("div", tamano)}</span>`;
    }
    if (/\bex(alt(ados)?)?(\/h)?\b/i.test(str)) {
      return `<span class="price-inline"><span>${str}</span>${iconoDivisa("ex", tamano)}</span>`;
    }
    if (/\bchaos\b/i.test(str)) {
      return `<span class="price-inline"><span>${str}</span>${iconoDivisa("chaos", tamano)}</span>`;
    }
    return str;
  }

  function hydrateStaticCurrencyIcons() {
    document.querySelectorAll("[data-currency-text]").forEach((el) => {
      el.innerHTML = precioConIcono(el.dataset.currencyText, 17);
    });
  }

  function hydratePresetIcons() {
    document.querySelectorAll("[data-preset-icon]").forEach((btn) => {
      const iconKey = btn.dataset.presetIcon;
      const label = btn.textContent.trim();
      btn.innerHTML = `${icono(iconKey, 24)}<span>${escHtml(label)}</span>`;
    });
    const craftIconEl = document.getElementById("craft-item-icon");
    if (craftIconEl) {
      craftIconEl.innerHTML = icono("Vaal Mitts", 48);
    }
  }

  /* =======================================================================
     DATOS DE EJEMPLO (INICIO Y VISTAS AÚN NO CONECTADAS)
     ======================================================================= */
  let DIVISAS_TASAS = [
    { from: "Divine Orb", to: "Exalted Orb", label: "1 div = 277,5 ex", sub: "Exalted Orb", delta: "+4,2%", dir: "good" },
    { from: "Divine Orb", to: "Chaos Orb", label: "1 div = 19,2 chaos", sub: "Chaos Orb", delta: "-1,8%", dir: "bad" },
    { from: "Mirror of Kalandra", to: "Divine Orb", label: "1 mirror = 1.303 div", sub: "Referencia liga", delta: "-6,4%", dir: "bad" }
  ];

  const MERCADO_SUBIDAS = [
    { name: "Mirror of Kalandra", icon: "Mirror of Kalandra", rarity: "currency", valueDiv: 1303, change7d: "+716,8%" },
    { name: "Hinekora's Lock", icon: "Hinekora's Lock", rarity: "currency", valueDiv: 322.7, change7d: "+587,1%" },
    { name: "Cryptic Key", icon: "Cryptic Key", rarity: "currency", valueDiv: 0.333, change7d: "+539,4%" }
  ];

  const MERCADO_BAJADAS = [
    { name: "Omen of Putrefaction", icon: "Omen of Putrefaction", rarity: "currency", valueDiv: 0.114, change7d: "-74,6%" },
    { name: "Omen of Dextral Crystallisation", icon: "Omen of Dextral Crystallisation", rarity: "currency", valueDiv: 0.338, change7d: "-69,3%" },
    { name: "Perfect Essence of Battle", icon: "Perfect Essence of Battle", rarity: "currency", valueDiv: 0.242, change7d: "-60,4%" }
  ];

  const FAVORITOS = [
    { name: "Omen of Whittling", icon: "Omen of Whittling", rarity: "currency", current: "0,92 div", target: "≤ 1,0 div", hit: true, status: "Por debajo del objetivo" },
    { name: "Ingenuity", icon: "Ingenuity", rarity: "unique", current: "19,8 div", target: "≤ 18,0 div", hit: false, status: "A +1,8 div del objetivo" },
    { name: "Greater Essence of Haste", icon: "Greater Essence of Haste", rarity: "currency", current: "18 ex", target: "≤ 20 ex", hit: true, status: "Por debajo del objetivo" }
  ];

  const SAMPLE_ITEMS = [
    {
      id: "doom_grip",
      time: "19:38",
      name: "Doom Grip",
      base: "Vaal Mitts",
      rarity: "rare",
      ilvl: 79,
      props: [
        "Guantes · Calidad: +20%",
        "Escudo de Energía: 68",
        "Requiere Nivel 65, 58 Int · ilvl 79"
      ],
      implicit: null,
      mods: [
        { text: "+54 al Escudo de Energía máximo", tier: 1, kind: "P" },
        { text: "+82 a la Vida máxima", tier: 2, kind: "P" },
        { text: "Añade 12 a 21 de Daño Físico a los Ataques", tier: 3, kind: "P" },
        { text: "+12% de Velocidad de Ataque", tier: 2, kind: "S" },
        { text: "+41% a la Resistencia al Rayo", tier: 2, kind: "S" },
        { text: "+19% a la Resistencia al Frío", tier: 7, kind: "S" }
      ],
      price: "1,8 – 2,4 div",
      confidence: "Media",
      confCls: "tag tag-warn",
      verdict: "Lateral",
      verdictNote: "+3,1% DPS · +88 ES · -410 Evasión",
      craftHint: "3/3 P · 3/3 S · T7 Frío objetivo de Whittling",
      comparePreset: "gloves_sidegrade"
    },
    {
      id: "sol_band",
      time: "19:31",
      name: "Sol Band",
      base: "Amethyst Ring",
      rarity: "rare",
      ilvl: 81,
      props: [
        "Anillo · Requiere Nivel 64 · ilvl 81"
      ],
      implicit: "+23% a la Resistencia al Caos",
      mods: [
        { text: "+74 a la Vida máxima", tier: 1, kind: "P" },
        { text: "Añade 18 a 34 de Daño de Rayo a los Ataques", tier: 1, kind: "P" },
        { text: "+52 al Maná máximo", tier: 3, kind: "P" },
        { text: "+145 a la Puntuación de Evasión", tier: 2, kind: "S" },
        { text: "+38% a la Resistencia al Frío", tier: 2, kind: "S" },
        { text: "+24% a la Resistencia al Fuego", tier: 5, kind: "S" }
      ],
      price: "3,4 – 4,2 div",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "Mejora",
      verdictNote: "+8,4% DPS · +64 Vida · cap Caos 75%",
      craftHint: "3/3 P · 3/3 S · base lista para equipar",
      comparePreset: "ring_upgrade"
    },
    {
      id: "whispering_edge",
      time: "19:22",
      name: "Whispering Edge",
      base: "Dualstring Bow",
      rarity: "rare",
      ilvl: 82,
      props: [
        "Arco · Calidad: +20%",
        "Daño Físico: 142–296 · DPS: 368",
        "Dispara 1 flecha adicional · ilvl 82"
      ],
      implicit: "Los ataques de arco disparan 1 flecha adicional",
      mods: [
        { text: "156% de Daño Físico aumentado", tier: 2, kind: "P" },
        { text: "Añade 24 a 45 de Daño Físico", tier: 2, kind: "P" },
        { text: "+21% de Velocidad de Ataque", tier: 1, kind: "S" },
        { text: "+3,8% a la Probabilidad de Golpe Crítico", tier: 2, kind: "S" },
        { text: "+28 a la Destreza", tier: 4, kind: "S" }
      ],
      price: "6,5 – 7,8 div",
      confidence: "Media",
      confCls: "tag tag-warn",
      verdict: "Mejora",
      verdictNote: "+14,2% DPS · 1 prefijo libre para Exalted",
      craftHint: "2/3 P · 3/3 S · admite 1 Exalted Orb seguro",
      comparePreset: null
    },
    {
      id: "dread_treads",
      time: "19:08",
      name: "Dread Treads",
      base: "Sekhema Sandals",
      rarity: "rare",
      ilvl: 77,
      props: [
        "Botas · Escudo de Energía: 54",
        "Requiere Nivel 62 · ilvl 77"
      ],
      implicit: null,
      mods: [
        { text: "+20% de Velocidad de Movimiento", tier: 4, kind: "P" },
        { text: "+48 a la Vida máxima", tier: 5, kind: "P" },
        { text: "+31% a la Resistencia al Fuego", tier: 3, kind: "S" },
        { text: "+19% a la Resistencia al Rayo", tier: 6, kind: "S" }
      ],
      price: "35 – 45 ex",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "Empeora",
      verdictNote: "-10% Vel. Mov. · -62 Vida · -1.180 Evasión",
      craftHint: "2/3 P · 2/3 S · no compensa invertir currency",
      comparePreset: "boots_downgrade"
    },
    {
      id: "mire_loop",
      time: "18:54",
      name: "Mire Loop",
      base: "Prismatic Ring",
      rarity: "rare",
      ilvl: 80,
      props: [
        "Anillo · Requiere Nivel 60 · ilvl 80"
      ],
      implicit: "+10% a todas las Resistencias Elementales",
      mods: [
        { text: "+28% de Daño Elemental con Ataques", tier: 2, kind: "P" },
        { text: "+44 al Escudo de Energía máximo", tier: 2, kind: "P" },
        { text: "+32 a la Inteligencia", tier: 2, kind: "S" },
        { text: "+16% de Rareza de Objetos encontrados", tier: 3, kind: "S" }
      ],
      price: "1,1 – 1,5 div",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "Incierto",
      verdictNote: "+4,6% DPS · -42 Vida · Res. Rayo bajo cap",
      craftHint: "2/3 P · 2/3 S · 2 huecos abiertos",
      comparePreset: "ring_uncertain"
    },
    {
      id: "ingenuity",
      time: "18:40",
      name: "Ingenuity",
      base: "Utility Belt",
      rarity: "unique",
      ilvl: 82,
      props: [
        "Cinturón · Requiere Nivel 56 · ilvl 82"
      ],
      implicit: "El 20% de la recuperación de Frascos se aplica al instante",
      mods: [
        { text: "+68% de bonificación ganada de los Anillos equipados", tier: 1, kind: "U" }
      ],
      price: "18,5 – 21,0 div",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "Mejora",
      verdictNote: "+19,4% DPS al potenciar ambos anillos",
      craftHint: "Único · Divine Orb re-rollea rango 40–80%",
      comparePreset: null
    },
    {
      id: "lightning_arrow",
      time: "18:27",
      name: "Lightning Arrow (Niv. 20 · 20%)",
      base: "Gema de habilidad",
      rarity: "gem",
      ilvl: 80,
      props: [
        "Gema · Nivel 20 · Calidad +20% · 5 huecos"
      ],
      implicit: null,
      mods: [
        { text: "Dispara un rayo encadenado a 3 objetivos cercanos", tier: 1, kind: "G" }
      ],
      price: "2,6 – 3,0 div",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "Lateral",
      verdictNote: "Mismo nivel y calidad que tu gema equipada",
      craftHint: "Gema · solo corruptible con Vaal Orb",
      comparePreset: null
    },
    {
      id: "omen_whittling",
      time: "18:15",
      name: "Omen of Whittling",
      base: "Presagio de Ritual",
      rarity: "currency",
      ilvl: 80,
      props: [
        "Currency / Omen · Se consume al usar Chaos Orb"
      ],
      implicit: null,
      mods: [
        { text: "Tu próximo Chaos Orb elimina el modificador de menor nivel", tier: 1, kind: "C" }
      ],
      price: "0,9 – 1,0 div",
      confidence: "Alta",
      confCls: "tag tag-good",
      verdict: "—",
      verdictNote: "Consumible de crafteo (no equipable)",
      craftHint: "Ideal sobre Doom Grip para quitar T7 Frío",
      comparePreset: null
    }
  ];

  const TRADE_LISTINGS = [
    { price: "1,8 div", seller: "Vex_Wraeclast", online: true, age: "hace 8 min", mods: ["ES 52", "Vida 78", "Vel. Atq 11%", "Res. Rayo 38%"], needsCold: false },
    { price: "2,0 div", seller: "Kaelen_PoE2", online: true, age: "hace 19 min", mods: ["ES 56", "Vida 81", "Fís 11–19", "Vel. Atq 12%", "Res. Rayo 36%"], needsCold: false },
    { price: "2,0 div", seller: "MorvathTrade", online: false, age: "hace 42 min", mods: ["ES 51", "Vida 84", "Vel. Atq 10%", "Res. Rayo 40%"], needsCold: false },
    { price: "2,2 div", seller: "SeraDeadeye", online: true, age: "hace 1 h", mods: ["ES 55", "Vida 80", "Fís 12–20", "Vel. Atq 12%", "Res. Rayo 39%", "Res. Frío 18%"], needsCold: true },
    { price: "2,3 div", seller: "Nox_Sanctum", online: true, age: "hace 2 h", mods: ["ES 58", "Vida 76", "Fís 10–19", "Vel. Atq 13%", "Res. Rayo 41%"], needsCold: false },
    { price: "2,4 div", seller: "TalanCraft", online: true, age: "hace 3 h", mods: ["ES 54", "Vida 83", "Fís 13–21", "Vel. Atq 11%", "Res. Rayo 42%", "Res. Frío 22%"], needsCold: true },
    { price: "2,5 div", seller: "Aurelia_ES", online: true, age: "hace 5 h", mods: ["ES 60", "Vida 79", "Fís 12–22", "Vel. Atq 12%", "Res. Rayo 40%", "Res. Frío 27%"], needsCold: true }
  ];

  const COMPARE_PRESETS = {
    ring_upgrade: {
      icon: "Amethyst Ring",
      verdict: "Mejora",
      verdictClass: "v-mejora",
      headline: "Sol Band / Amethyst Ring — sustituye al Anillo derecho",
      summary: "Aumenta el DPS efectivo en +8,4%, suma +64 de vida y cierra la resistencia al caos sin perder el cap de fuego ni rayo.",
      columns: [
        {
          title: "vs Anillo izquierdo",
          equipped: "Dread Coil · Ruby Ring",
          equippedBase: "Ruby Ring",
          recommended: false,
          rows: [
            { stat: "DPS", delta: "+1,2% (+2.040)", dir: "good" },
            { stat: "Vida", delta: "-18 (2.342)", dir: "bad" },
            { stat: "ES", delta: "0 (1.120)", dir: "flat" },
            { stat: "Maná", delta: "-12 (688)", dir: "bad" },
            { stat: "Res. Fuego", delta: "-32% (62% bajo cap)", dir: "bad" },
            { stat: "Res. Frío", delta: "+12% (75% cap)", dir: "good" },
            { stat: "Res. Rayo", delta: "0% (75% cap)", dir: "flat" },
            { stat: "Res. Caos", delta: "+23% (75% cap)", dir: "good" },
            { stat: "Armadura", delta: "-110 (1.420)", dir: "bad" },
            { stat: "Evasión", delta: "+40 (14.280)", dir: "good" }
          ]
        },
        {
          title: "vs Anillo derecho",
          equipped: "Bramble Eye · Topaz Ring",
          equippedBase: "Topaz Ring",
          recommended: true,
          rows: [
            { stat: "DPS", delta: "+8,4% (+14.280)", dir: "good" },
            { stat: "Vida", delta: "+64 (2.424)", dir: "good" },
            { stat: "ES", delta: "+22 (1.142)", dir: "good" },
            { stat: "Maná", delta: "+38 (738)", dir: "good" },
            { stat: "Res. Fuego", delta: "+14% (75% cap)", dir: "good" },
            { stat: "Res. Frío", delta: "+28% (75% cap)", dir: "good" },
            { stat: "Res. Rayo", delta: "-18% (75% cap)", dir: "flat" },
            { stat: "Res. Caos", delta: "+23% (75% cap)", dir: "good" },
            { stat: "Armadura", delta: "0 (1.530)", dir: "flat" },
            { stat: "Evasión", delta: "+145 (14.385)", dir: "good" }
          ]
        }
      ]
    },
    gloves_sidegrade: {
      icon: "Vaal Mitts",
      verdict: "Lateral",
      verdictClass: "v-lateral",
      headline: "Doom Grip / Vaal Mitts — intercambio equilibrado",
      summary: "Gana +3,1% de DPS y +88 de ES, pero reduce tu evasión y baja 11% la resistencia al frío (aún en cap).",
      columns: [
        {
          title: "vs Guantes equipados",
          equipped: "Gale Knuckle · Siphoning Mitts",
          equippedBase: "Siphoning Mitts",
          recommended: false,
          rows: [
            { stat: "DPS", delta: "+3,1% (+5.270)", dir: "good" },
            { stat: "Vida", delta: "+14 (2.374)", dir: "good" },
            { stat: "ES", delta: "+88 (1.208)", dir: "good" },
            { stat: "Maná", delta: "-24 (676)", dir: "bad" },
            { stat: "Res. Fuego", delta: "0% (75% cap)", dir: "flat" },
            { stat: "Res. Frío", delta: "-11% (75% cap)", dir: "bad" },
            { stat: "Res. Rayo", delta: "+19% (75% cap)", dir: "good" },
            { stat: "Res. Caos", delta: "0% (52%)", dir: "flat" },
            { stat: "Armadura", delta: "0 (1.530)", dir: "flat" },
            { stat: "Evasión", delta: "-410 (13.830)", dir: "bad" }
          ]
        }
      ]
    },
    boots_downgrade: {
      icon: "Sekhema Sandals",
      verdict: "Empeora",
      verdictClass: "v-empeora",
      headline: "Dread Treads / Sekhema Sandals — pérdida clara de supervivencia",
      summary: "Pierdes 10% de velocidad de movimiento, -62 de vida y -1.180 de evasión sin aporte ofensivo.",
      columns: [
        {
          title: "vs Botas equipadas",
          equipped: "Storm Stride · Hunting Shoes",
          equippedBase: "Hunting Shoes",
          recommended: false,
          rows: [
            { stat: "DPS", delta: "-1,8% (-3.060)", dir: "bad" },
            { stat: "Vida", delta: "-62 (2.298)", dir: "bad" },
            { stat: "ES", delta: "+54 (1.174)", dir: "good" },
            { stat: "Maná", delta: "0 (700)", dir: "flat" },
            { stat: "Res. Fuego", delta: "+6% (75% cap)", dir: "good" },
            { stat: "Res. Frío", delta: "-26% (64% bajo cap)", dir: "bad" },
            { stat: "Res. Rayo", delta: "-14% (75% cap)", dir: "bad" },
            { stat: "Res. Caos", delta: "-19% (33%)", dir: "bad" },
            { stat: "Armadura", delta: "0 (1.530)", dir: "flat" },
            { stat: "Evasión", delta: "-1.180 (13.060)", dir: "bad" }
          ]
        }
      ]
    },
    ring_uncertain: {
      icon: "Prismatic Ring",
      verdict: "Incierto",
      verdictClass: "v-incierto",
      headline: "Mire Loop / Prismatic Ring — depende de reajustar resistencias",
      summary: "Sube el DPS +4,6% y añade rareza de loot, pero quita vida plana y deja el atributo Destreza justo al límite del arco.",
      columns: [
        {
          title: "vs Anillo izquierdo",
          equipped: "Dread Coil · Ruby Ring",
          equippedBase: "Ruby Ring",
          recommended: false,
          rows: [
            { stat: "DPS", delta: "+2,1% (+3.570)", dir: "good" },
            { stat: "Vida", delta: "-58 (2.302)", dir: "bad" },
            { stat: "ES", delta: "+66 (1.186)", dir: "good" },
            { stat: "Maná", delta: "+16 (716)", dir: "good" },
            { stat: "Res. Fuego", delta: "-24% (70% bajo cap)", dir: "bad" },
            { stat: "Res. Frío", delta: "+10% (75% cap)", dir: "good" },
            { stat: "Res. Rayo", delta: "+10% (75% cap)", dir: "good" },
            { stat: "Res. Caos", delta: "0% (52%)", dir: "flat" },
            { stat: "Armadura", delta: "-110 (1.420)", dir: "bad" },
            { stat: "Evasión", delta: "-85 (14.155)", dir: "bad" }
          ]
        },
        {
          title: "vs Anillo derecho",
          equipped: "Bramble Eye · Topaz Ring",
          equippedBase: "Topaz Ring",
          recommended: true,
          rows: [
            { stat: "DPS", delta: "+4,6% (+7.820)", dir: "good" },
            { stat: "Vida", delta: "-42 (2.318)", dir: "bad" },
            { stat: "ES", delta: "+66 (1.186)", dir: "good" },
            { stat: "Maná", delta: "+22 (722)", dir: "good" },
            { stat: "Res. Fuego", delta: "+10% (75% cap)", dir: "good" },
            { stat: "Res. Frío", delta: "+10% (75% cap)", dir: "good" },
            { stat: "Res. Rayo", delta: "-22% (72% bajo cap)", dir: "bad" },
            { stat: "Res. Caos", delta: "0% (52%)", dir: "flat" },
            { stat: "Armadura", delta: "0 (1.530)", dir: "flat" },
            { stat: "Evasión", delta: "-30 (14.210)", dir: "bad" }
          ]
        }
      ]
    }
  };

  const STASH_HISTORY = [
    { day: 1, val: 6.2 },
    { day: 2, val: 14.8 },
    { day: 3, val: 24.0 },
    { day: 4, val: 38.5 },
    { day: 5, val: 51.2 },
    { day: 6, val: 64.0 },
    { day: 7, val: 79.4 },
    { day: 8, val: 92.1 },
    { day: 9, val: 108.6 },
    { day: 10, val: 124.0 },
    { day: 11, val: 141.8 },
    { day: 12, val: 156.2 },
    { day: 13, val: 170.3 },
    { day: 14, val: 184.5 }
  ];

  const STASH_TABS = [
    { id: "currency", name: "Currency", type: "Currency", value: 74.2, delta: "+6,4 div", captured: "hace 11 min" },
    { id: "venta", name: "Venta — Raros", type: "Premium (comercio)", value: 38.5, delta: "+3,1 div", captured: "hace 18 min" },
    { id: "mapas", name: "Waystones y Tablets", type: "Mapas", value: 24.8, delta: "+1,8 div", captured: "hace 25 min" },
    { id: "esencias", name: "Esencias y Omens", type: "Esencia / Ritual", value: 19.4, delta: "+1,2 div", captured: "hace 41 min" },
    { id: "breach", name: "Brecha y Delirium", type: "Fragmentos", value: 16.1, delta: "+2,1 div", captured: "hace 1 h" },
    { id: "dump", name: "Quad — Dump", type: "Quad", value: 11.5, delta: "-0,4 div", captured: "hace 2 h" }
  ];

  const MAPS_LOG = [
    { map: "Savannah", tier: "T16", tablet: "Breach", time: "4m 18s", deaths: 0, loot: 1.48, net: 1.24 },
    { map: "Steppe", tier: "T15", tablet: "Irradiated", time: "3m 54s", deaths: 0, loot: 0.96, net: 0.78 },
    { map: "Blooming Field", tier: "T16", tablet: "Breach", time: "5m 02s", deaths: 1, loot: 1.82, net: 1.54 },
    { map: "Sandspit", tier: "T15", tablet: "Delirium", time: "4m 36s", deaths: 0, loot: 0.74, net: 0.56 },
    { map: "Crypt", tier: "T15", tablet: "Ritual", time: "5m 14s", deaths: 0, loot: 0.52, net: 0.34 },
    { map: "Willow", tier: "T16", tablet: "Breach", time: "4m 44s", deaths: 0, loot: 1.35, net: 1.11 },
    { map: "Ravine", tier: "T15", tablet: "Irradiated", time: "4m 05s", deaths: 1, loot: 0.14, net: -0.08 },
    { map: "Rustbowl", tier: "T16", tablet: "Delirium", time: "4m 51s", deaths: 0, loot: 1.09, net: 0.85 }
  ];

  /* =======================================================================
     ESTADO DE LA APLICACIÓN
     ======================================================================= */
  let activeView = "inicio";
  let currentItemIndex = 0;
  let selectedStashId = "currency";
  let craftOpenAffix = false;
  let tradeUsedRequests = 12;
  let toastTimer = null;

  // Estado real (usado cuando esTauri === true)
  let controladorReal = null;
  let realCurrentItem = null;
  let realHistory = [];
  let selectedRealHistoryIndex = 0;
  let realEstadoPob = null;
  let realBuildPob = "";
  let realInfoBuild = null;
  let realMejora = null;
  let realCrafteo = null;
  let realCraftGrupo = "";
  let realCraftTierMin = 1;
  let realCraftUltimoTexto = "";
  let planPrincipal = null;
  let selectorBase = null;
  let basesPedidas = false;
  let realStash = null;
  let selectedRealStashTab = "";
  let realMapa = null;
  let mapasPeligroActual = leerMapasPeligroOverlay();
  const demoWaystoneItem = parsearItem(WAYSTONE_PELIGROSO);
  let realTrade = null;
  let realTradeMenuAbierto = null;
  let realTradeVerDerivados = false;
  let realTradeVerPropiedades = false;
  let realTradeSeleccion = new Set();
  let realTradeSeleccionCopiada = false;
  let realTradeWhisperCopiado = null;
  let realTradeUltimoTexto = "";

  /* =======================================================================
     UTILIDADES
     ======================================================================= */
  function showToast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("is-open");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-open"), 2400);
  }

  function verdictTagClass(v) {
    if (v === "Mejora") return "tag tag-good";
    if (v === "Empeora") return "tag tag-bad";
    if (v === "Incierto") return "tag tag-warn";
    return "tag";
  }

  function rarityColorClass(r) {
    return "c-" + (r || "normal");
  }

  function fmtComma(num, decimals = 1) {
    return num.toFixed(decimals).replace(".", ",");
  }

  function fmtIntDots(num) {
    return String(Math.round(num)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function syncTradeRateUi() {
    const txt = `${tradeUsedRequests}/20 peticiones`;
    const topEl = document.getElementById("trade-rate");
    if (topEl) topEl.textContent = txt;
  }

  /* =======================================================================
     NAVEGACIÓN ENTRE VISTAS
     ======================================================================= */
  const navButtons = document.querySelectorAll(".nav-btn[data-view]");
  const viewSections = document.querySelectorAll(".view-section");
  const workspaceEl = document.getElementById("workspace");

  // El overlay pide abrir una vista (p. ej. «Crafteo ›»): escribe 'onmypath.irA' en localStorage.
  const irA = (valor: string | null) => {
    if (!valor) return;
    try {
      const { vista, t } = JSON.parse(valor);
      // Al abrir la ventana desde cero solo vale una petición reciente (no una antigua que quedó guardada).
      if (typeof t === "number" && Date.now() - t > 10_000) return;
      if (typeof vista === "string" && document.getElementById(`view-${vista}`)) switchView(vista);
    } catch {
      /* valor no válido: se ignora */
    }
  };
  window.addEventListener("storage", (ev) => {
    if (ev.key === "onmypath.irA") irA(ev.newValue);
  });
  irA(localStorage.getItem("onmypath.irA"));

  function switchView(viewName) {
    activeView = viewName;
    navButtons.forEach((btn) => {
      const isMatch = btn.dataset.view === viewName;
      if (isMatch) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });
    viewSections.forEach((sec) => {
      sec.classList.toggle("is-visible", sec.id === "view-" + viewName);
    });
    // Sin panel derecho en ninguna vista: el item ya se ve en Precio, ¿Me mejora? y Crafteo.
    workspaceEl.classList.add("hide-inspector");
    document.getElementById("main-stage").scrollTop = 0;
    if (esTauri && viewName === "precio") {
      renderPriceReal(realCurrentItem);
      renderTradeReal();
    }
    if (esTauri && viewName === "crafteo") {
      void controladorReal?.asegurarPreciosCrafteo();
      renderCrafteoReal();
    }
    if (esTauri && viewName === "stash") {
      renderStashReal();
    }
    if (viewName === "mapas") {
      renderChequeoMapa();
      renderAjustesMapas();
    }
    if (viewName === "ajustes") {
      renderAjustesMapas();
    }
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  /* =======================================================================
     RENDERIZADO DE ITEM REAL (INICIO, PANEL DERECHO, PRECIO Y ¿ME MEJORA?)
     ======================================================================= */
  function verdictClassReal(v) {
    if (v === "mejora") return "v-mejora";
    if (v === "empeora") return "v-empeora";
    if (v === "mixto") return "v-mixto";
    return "v-igual";
  }

  function verdictTagClassReal(v) {
    if (v === "mejora") return "tag tag-good";
    if (v === "empeora") return "tag tag-bad";
    if (v === "mixto") return "tag tag-warn";
    return "tag";
  }

  function veredictoMapaTagCls(v) {
    if (v === "evitar") return "tag tag-bad";
    if (v === "precaucion") return "tag tag-warn";
    if (v === "ok") return "tag tag-good";
    return "tag";
  }

  function mapaDeItemActual(item) {
    if (!item || !realMapa || !realMapa.item || !realMapa.mapa || !realMapa.evaluacion) return null;
    return realMapa.item.texto === item.texto ? realMapa : null;
  }

  function formatearDespuesLinea(l) {
    if (l.clave === "EffectiveMovementSpeedMod") {
      const sign = l.despues > 0 ? "+" : l.despues < 0 ? "−" : "";
      const dec = Math.abs(l.despues - Math.round(l.despues)) > 0.05 ? 1 : 0;
      return `${sign}${Math.abs(l.despues).toFixed(dec).replace(".", ",")} %`;
    }
    if (l.unidad === "%") {
      return `${Math.round(l.despues)} %`;
    }
    if (l.clave === "DPS" && Math.abs(l.despues) < 1000) {
      return l.despues.toFixed(1).replace(".", ",");
    }
    return fmtIntDots(l.despues);
  }

  function resumenMejoraCorto(mejora) {
    if (!mejora) {
      return { tagTexto: "—", tagCls: "tag", detalleHtml: '<div class="c-muted">Comprobando Path of Building 2…</div>' };
    }
    switch (mejora.estado) {
      case "sin-pob":
        return {
          tagTexto: "Sin PoB2",
          tagCls: "tag",
          detalleHtml: '<div class="c-muted">Instala Path of Building PoE2 para usar ¿Me mejora?.</div>',
        };
      case "sin-build":
        return {
          tagTexto: "Sin build",
          tagCls: "tag",
          detalleHtml: '<div class="c-muted">Elige una build de PoB2 en Ajustes para comparar.</div>',
        };
      case "basica": {
        const mejor = mejorHueco(mejora.huecos);
        if (!mejor) {
          return {
            tagTexto: "Sin comparar",
            tagCls: "tag",
            detalleHtml: '<div class="c-muted">Copia lo que llevas puesto y pulsa «Lo llevo puesto» para comparar con ello.</div>',
          };
        }
        return {
          tagTexto: etiquetaBasica(mejor),
          tagCls: mejor.basico?.mismo ? "tag" : verdictTagClassReal(mejor.veredicto),
          detalleHtml: `<div class="c-muted">Comparado con ${escHtml(mejor.actual || "")} (${escHtml(mejor.hueco)})</div>`,
        };
      }
      case "sin-item":
        return { tagTexto: "—", tagCls: "tag", detalleHtml: '<div class="c-muted">Copia un item equipable con ' + teclaAnalizar() + '.</div>' };
      case "no-equipable":
        return {
          tagTexto: "No equipable",
          tagCls: "tag",
          detalleHtml: '<div class="c-muted">No aplicable a divisas, gemas, mapas ni tablets.</div>',
        };
      case "cargando":
        return {
          tagTexto: "Calculando…",
          tagCls: "tag",
          detalleHtml: '<div class="trade-loading-state" style="font-size: var(--fs-sm);"><span class="trade-spinner" aria-hidden="true"></span><span>Calculando con PoB2…</span></div>',
        };
      case "error":
        return {
          tagTexto: "Error",
          tagCls: "tag",
          detalleHtml: `<div class="mejora-error-txt">${escHtml(mejora.mensaje)}</div>`,
        };
      case "listo": {
        const best = mejorHueco(mejora.huecos);
        if (!best) {
          return {
            tagTexto: "Sin hueco",
            tagCls: "tag",
            detalleHtml: '<div class="c-muted">No encaja en ningún hueco de la build.</div>',
          };
        }
        const prefijo = mejora.huecos.length > 1 ? `<span class="c-muted">${escHtml(best.hueco)}:</span> ` : "";
        const lineasHtml = best.lineas.length
          ? `<div class="home-mejora-lineas num">${prefijo}${best.lineas.slice(0, 3).map((l) => {
              const cls = l.sentido === "mejor" ? "c-good" : "c-bad";
              return `<span class="home-mejora-item"><span class="c-muted">${escHtml(l.etiqueta)}</span> <strong class="${cls}">${escHtml(formatearValorLinea(l))}</strong></span>`;
            }).join("")}</div>`
          : `<div class="c-muted">${prefijo}Sin cambios apreciables respecto a tu equipo.</div>`;
        return {
          tagTexto: etiquetaVeredicto(best.veredicto),
          tagCls: verdictTagClassReal(best.veredicto),
          detalleHtml: lineasHtml,
        };
      }
    }
  }

  function resumenCrafteoCorto(estado) {
    if (!estado) {
      return { tagTexto: "—", tagCls: "tag", detalleHtml: '<div class="c-muted">Comprobando Path of Building 2…</div>' };
    }
    switch (estado.estado) {
      case "sin-pob":
        return {
          tagTexto: "Sin PoB2",
          tagCls: "tag",
          detalleHtml: '<div class="c-muted">Instala Path of Building PoE2 para ver tiers y probabilidades de crafteo.</div>',
        };
      case "sin-item":
        return { tagTexto: "—", tagCls: "tag", detalleHtml: '<div class="c-muted">Copia un item equipable con ' + teclaAnalizar() + '.</div>' };
      case "no-crafteable":
        return {
          tagTexto: "No aplicable",
          tagCls: "tag",
          detalleHtml: '<div class="c-muted">Solo aplicable a items normales, mágicos o raros equipables.</div>',
        };
      case "cargando":
        return {
          tagTexto: "Analizando…",
          tagCls: "tag",
          detalleHtml: '<div class="trade-loading-state" style="font-size: var(--fs-sm);"><span class="trade-spinner" aria-hidden="true"></span><span>Leyendo pool de mods en PoB2…</span></div>',
        };
      case "error":
        return {
          tagTexto: "Error",
          tagCls: "tag",
          detalleHtml: `<div class="mejora-error-txt">${escHtml(estado.mensaje)}</div>`,
        };
      case "listo": {
        const c = estado.crafteo;
        const h = c.huecos;
        if (estado.item.corrupto) {
          return {
            tagTexto: "Corrupto",
            tagCls: "tag tag-bad",
            detalleHtml: `<div class="c-muted">${escHtml(resumenHuecosTexto(h))} · No admite crafteo.</div>`,
          };
        }
        const libres = h.prefijosLibres + h.sufijosLibres;
        const tagTexto = resumenHuecosTexto(h);
        const tagCls = libres > 0 ? "tag tag-good" : "tag";
        const partes = [];
        if (estado.item.rareza === "Normal") {
          partes.push("Base normal lista para esencia o transmutación");
        } else if (libres === 0) {
          partes.push("Sin huecos libres (requiere Chaos Orb)");
        } else {
          const detLibres = [];
          if (h.prefijosLibres > 0) detLibres.push(`${h.prefijosLibres} ${h.prefijosLibres === 1 ? "prefijo libre" : "prefijos libres"}`);
          if (h.sufijosLibres > 0) detLibres.push(`${h.sufijosLibres} ${h.sufijosLibres === 1 ? "sufijo libre" : "sufijos libres"}`);
          partes.push(detLibres.join(" · "));
        }
        const buenos = c.emparejados.filter((e) => e.tier !== undefined && e.tier <= 2).length;
        if (buenos > 0) partes.push(`${buenos} ${buenos === 1 ? "mod T1–T2" : "mods T1–T2"}`);
        return {
          tagTexto,
          tagCls,
          detalleHtml: `<div class="c-muted">${escHtml(partes.join(" · "))}</div>`,
        };
      }
    }
  }

  function resumenTradeActualParaItem(item) {
    if (
      !esTauri ||
      !item ||
      !realTrade ||
      realTrade.itemTexto !== item.texto ||
      !realTrade.busqueda ||
      typeof realTrade.busqueda !== "object" ||
      !("ofertas" in realTrade.busqueda) ||
      !realTrade.divisas
    ) {
      return null;
    }
    return {
      busqueda: realTrade.busqueda,
      resumen: resumirOfertas(realTrade.busqueda.ofertas, realTrade.divisas),
      divisas: realTrade.divisas,
    };
  }

  function estaBuscandoTrade() {
    return Boolean(esTauri && realTrade && realTrade.busqueda === "buscando");
  }

  function cerrarMenuTradeReal() {
    if (!realTradeMenuAbierto) return;
    realTradeMenuAbierto = null;
    const panel = document.getElementById("price-filters-panel");
    if (!panel) return;
    const btn = panel.querySelector(".desp-btn.abierto");
    if (btn) {
      btn.classList.remove("abierto");
      btn.setAttribute("aria-expanded", "false");
      const chev = btn.querySelector(".desp-chev");
      if (chev) chev.textContent = "˅";
    }
    panel.querySelector(".desp-menu")?.remove();
  }

  function marcarLimitesTradeDom(inputEl, filtro) {
    if (!inputEl || !filtro) return;
    const mal = rangoInvalido(filtro);
    const wrap = inputEl.closest(".limites");
    if (!wrap) return;
    wrap.querySelectorAll("input").forEach((x) => x.classList.toggle("invalido", mal));
    if (mal) {
      wrap.setAttribute("title", "El mínimo supera al máximo: se intercambian al buscar");
    } else {
      wrap.removeAttribute("title");
    }
  }

  /** Hay filtros del trade para el item que muestra la tarjeta de Precio (se pintan dentro de ella). */
  function filtrosTradeEnItem(item) {
    return Boolean(esTauri && item && realTrade?.item && realTrade.itemTexto === item.texto);
  }

  function opcionesFiltrosTrade() {
    const st = realTrade;
    const crafteoListo =
      realCrafteo?.estado === "listo" && st?.item && realCrafteo.item.texto === st.item.texto
        ? realCrafteo.crafteo
        : undefined;
    return {
      item: st?.item ?? null,
      filtros: st?.filtros ?? [],
      ajustes: st?.ajustes,
      cargandoStats: st?.cargandoStats ?? false,
      busqueda: st?.busqueda ?? null,
      menuAbierto: realTradeMenuAbierto,
      verDerivados: realTradeVerDerivados,
      verPropiedades: realTradeVerPropiedades,
      enlaceWeb: st?.enlaceWeb,
      crafteo: crafteoListo,
      equipado: referenciaEquipadoReal(st?.item),
    };
  }

  function renderTradeReal() {
    if (!esTauri) return;
    const filtersPanel = document.getElementById("price-filters-panel");
    const listingsPanel = document.getElementById("price-listings-panel");
    if (!filtersPanel || !listingsPanel) return;
    const enItem = filtrosTradeEnItem(realCurrentItem);
    // Con los filtros marcados en el propio item, el panel (divisa, ofertas, buscar) va arriba a la derecha:
    // primero se configura y se busca, debajo sale la estimación y abajo los anuncios.
    const destino = enItem ? document.getElementById("price-right-col") : document.getElementById("price-filters-home");
    if (destino && filtersPanel.parentElement !== destino) {
      if (enItem) destino.prepend(filtersPanel);
      else destino.after(filtersPanel);
    }
    // Los botones Buscar / Abrir de la estimación repiten los del panel: fuera mientras el panel está al lado.
    const accionesHero = document.getElementById("price-hero-acciones");
    if (accionesHero) accionesHero.style.display = enItem ? "none" : "flex";
    const filtrosItem = document.getElementById("price-item-filters");
    if (enItem && filtrosItem) filtrosItem.innerHTML = renderFiltrosItemTrade(opcionesFiltrosTrade());

    const st = realTrade || {
      item: null,
      itemTexto: "",
      ajustes: {
        ligaTrade: "",
        estado: "online",
        divisa: "",
        tiempo: "",
        modoPrecio: "rapido",
        tolerancia: 0.1,
        mismaBase: false,
      },
      cargandoStats: false,
      filtros: [],
      busqueda: null,
    };
    const crafteoListo =
      realCrafteo?.estado === "listo" && st.item && realCrafteo.item.texto === st.item.texto
        ? realCrafteo.crafteo
        : undefined;

    filtersPanel.innerHTML = renderPanelFiltrosTrade({
      item: st.item,
      filtros: st.filtros,
      ajustes: st.ajustes,
      cargandoStats: st.cargandoStats,
      busqueda: st.busqueda,
      menuAbierto: realTradeMenuAbierto,
      verDerivados: realTradeVerDerivados,
      verPropiedades: realTradeVerPropiedades,
      enlaceWeb: st.enlaceWeb,
      crafteo: crafteoListo,
      equipado: referenciaEquipadoReal(st.item),
      filtrosEnItem: enItem,
    });

    listingsPanel.innerHTML = renderPanelResultadosTrade({
      item: st.item,
      filtros: st.filtros,
      ajustes: st.ajustes,
      busqueda: st.busqueda,
      divisas: st.divisas || controladorReal?.obtenerNinja()?.divisas,
      seleccion: realTradeSeleccion,
      seleccionCopiada: realTradeSeleccionCopiada,
      whisperCopiado: realTradeWhisperCopiado,
    });
  }

  function renderRealPriceInline(item, tamano = 18) {
    if (item.estadoPrecio === "cargando") {
      return '<span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando precio…</span></span>';
    }
    if (item.estadoPrecio === "listo") {
      return precioConIcono(item.precioTexto, tamano);
    }
    if (item.estadoPrecio === "trade-raro") {
      if (estaBuscandoTrade() && realTrade?.itemTexto === item.texto) {
        return '<span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando en el trade…</span></span>';
      }
      const tradeRes = resumenTradeActualParaItem(item);
      if (tradeRes && tradeRes.resumen.estimado !== undefined) {
        return precioConIcono(tradeRes.divisas.formatear(tradeRes.resumen.estimado), tamano);
      }
      return `<span class="price-trade-notice">${escHtml(item.precioTexto)}</span>`;
    }
    return `<span class="c-muted" style="font-family: var(--font-body); font-variant: normal; font-size: var(--fs-md); font-weight: 500;">${escHtml(item.precioTexto)}</span>`;
  }

  function renderHomeLastItemReal(item) {
    const box = document.getElementById("home-last-item");
    if (!box) return;

    if (!item) {
      delete box.dataset.arte;
      box.innerHTML = `
        <div class="home-card-body">
          <div class="empty-item-box">
            <div style="color: var(--text-strong); font-weight: 600; margin-bottom: 4px;">Aún no has copiado ningún item</div>
            <div>Pasa el ratón por un objeto en Path of Exile 2 y pulsa <span class="kbd">${teclaAnalizar()}</span> para verlo aquí y valorar su precio.</div>
          </div>
          <div class="home-btn-row">
            <button type="button" class="btn-primary" id="home-btn-view-price">Ver precio</button>
            <button type="button" id="home-btn-search-trade" disabled title="Copia un item para buscar en el trade">Buscar</button>
          </div>
        </div>
      `;
      document.getElementById("home-btn-view-price").addEventListener("click", () => switchView("precio"));
      return;
    }

    const arte = rarezaDeArte(item.rareza);
    box.dataset.arte = arte;
    const headerHtml = renderCabeceraItem(item.nombre, item.base, item.ilvl, item.rarityCss, arte, true, false);
    const iconHtml = iconoItemReal(item, 64);
    const modsPreview = item.mods.length
      ? item.mods.slice(0, 3).map((m) => `<div class="c-mod" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escHtml(m.text)}</div>`).join("")
      : item.ambientacion && item.ambientacion.length
        ? `<div class="item-flavour" style="text-align: left; padding: 0;">${escHtml(item.ambientacion.join(" "))}</div>`
        : '<div class="c-muted">Sin mods equipables detectados.</div>';
    const linkHtml = item.enlaceNinja
      ? `<a class="ninja-link" id="home-ninja-link">Ver en poe.ninja</a>`
      : "";
    const mejoraResumen = resumenMejoraCorto(realMejora);
    const craftResumen = resumenCrafteoCorto(realCrafteo);
    const mapaActual = mapaDeItemActual(item);
    const buscando = estaBuscandoTrade();
    const mapaResumenHtml = mapaActual
      ? (() => {
          const ev = mapaActual.evaluacion;
          const partes = [
            ev.peligros ? `${ev.peligros} ${ev.peligros === 1 ? "peligro" : "peligros"}` : "",
            ev.avisos ? `${ev.avisos} ${ev.avisos === 1 ? "aviso" : "avisos"}` : "",
            ev.buenos ? `${ev.buenos} ${ev.buenos === 1 ? "bueno" : "buenos"}` : "",
          ].filter(Boolean).join(" · ") || "Sin mods destacados";
          return `
            <div class="home-diff-row">
              <span class="c-muted">Chequeo de mapa</span>
              <span class="${veredictoMapaTagCls(ev.veredicto)}">${escHtml(etiquetaVeredictoMapa(ev.veredicto))}</span>
            </div>
            <div class="c-muted num">${escHtml(partes)}</div>
            <div class="poe-sep" style="margin: 2px 0;" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
          `;
        })()
      : "";

    box.innerHTML = `
      ${headerHtml}
      <div class="home-card-body">
        <div>
          <div class="home-item-preview">
            ${iconHtml}
            <div style="min-width: 0; flex: 1;">
              <div class="home-item-price num">${renderRealPriceInline(item, 18)}</div>
              ${item.precioTotal ? `<div class="c-currency num" style="font-size: var(--fs-sm); margin-top: 2px;">${escHtml(item.precioTotal)}</div>` : ""}
              <div style="margin-top: 4px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="${escHtml(item.confCls)}">${escHtml(item.confianza)}</span>
                ${linkHtml}
              </div>
            </div>
          </div>
          <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
        </div>

        <div class="home-diff-box">
          ${mapaResumenHtml}
          <div class="home-diff-row">
            <span class="c-muted">¿Me mejora? (PoB2)</span>
            <span class="${escHtml(mejoraResumen.tagCls)}">${escHtml(mejoraResumen.tagTexto)}</span>
          </div>
          ${mejoraResumen.detalleHtml}
          <div class="poe-sep" style="margin: 2px 0;" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
          <div class="home-diff-row">
            <span class="c-muted">Crafteo</span>
            <span class="${escHtml(craftResumen.tagCls)}">${escHtml(craftResumen.tagTexto)}</span>
          </div>
          ${craftResumen.detalleHtml}
          ${planPrincipal?.siguiente() ? `<div class="c-mod">${planPrincipal.imagenSiguiente()}${escHtml(planPrincipal.siguiente())}</div>` : ""}
          <div class="poe-sep" style="margin: 2px 0;" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
          ${modsPreview}
        </div>

        <div class="home-btn-row">
          <button type="button" class="btn-primary" id="home-btn-view-price">Ver precio</button>
          <button type="button" id="home-btn-search-trade" ${buscando ? "disabled" : ""}>${buscando ? "Buscando…" : "Buscar"}</button>
          ${mapaActual
            ? '<button type="button" id="home-btn-view-mapas">Ver en Mapas</button>'
            : '<button type="button" id="home-btn-view-mejora">¿Me mejora?</button><button type="button" id="home-btn-view-crafteo">Crafteo</button>'}
        </div>
      </div>
    `;

    document.getElementById("home-btn-view-price").addEventListener("click", () => {
      renderPriceReal(realCurrentItem);
      renderTradeReal();
      switchView("precio");
    });

    document.getElementById("home-btn-search-trade")?.addEventListener("click", () => {
      renderPriceReal(realCurrentItem);
      renderTradeReal();
      switchView("precio");
      void controladorReal?.buscarEnTrade();
    });

    document.getElementById("home-btn-view-mapas")?.addEventListener("click", () => {
      renderChequeoMapa();
      renderAjustesMapas();
      switchView("mapas");
    });

    document.getElementById("home-btn-view-mejora")?.addEventListener("click", () => {
      renderMejoraReal();
      switchView("mejora");
    });

    document.getElementById("home-btn-view-crafteo")?.addEventListener("click", () => {
      renderCrafteoReal();
      switchView("crafteo");
    });

    const ninjaLink = document.getElementById("home-ninja-link");
    if (ninjaLink && item.enlaceNinja) {
      ninjaLink.addEventListener("click", () => controladorReal?.abrirUrl(item.enlaceNinja));
    }
  }

  function renderRightRailReal(item) {
    const priceEl = document.getElementById("rail-price");
    const verdictEl = document.getElementById("rail-verdict");
    const cardEl = document.getElementById("rail-item-card");

    if (!item) {
      delete cardEl.dataset.arte;
      priceEl.textContent = "—";
      verdictEl.textContent = "—";
      verdictEl.className = "tag";
      cardEl.innerHTML = `<div class="empty-item-box">Aún no has copiado ningún item.<br>Pulsa <span class="kbd">${teclaAnalizar()}</span> sobre un item en PoE2.</div>`;
      renderHomeLastItemReal(null);
      return;
    }

    priceEl.innerHTML = renderRealPriceInline(item, 16);
    const mapaActual = mapaDeItemActual(item);
    if (mapaActual) {
      verdictEl.textContent = `Mapa: ${etiquetaVeredictoMapa(mapaActual.evaluacion.veredicto)}`;
      verdictEl.className = veredictoMapaTagCls(mapaActual.evaluacion.veredicto);
    } else {
      const mejoraResumen = resumenMejoraCorto(realMejora);
      verdictEl.textContent = mejoraResumen.tagTexto;
      verdictEl.className = mejoraResumen.tagCls;
    }

    const propsHtml = renderPropiedadesReal(item);
    const propsSep = propsHtml ? '<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>' : "";

    const implicitHtml = item.implicitos.length
      ? `${item.implicitos.map((imp) => `<div class="c-mod" style="font-size: var(--fs-sm); text-align: center;">${escHtml(imp)}</div>`).join("")}
         <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>`
      : "";

    const bodyModsHtml = renderModsYAmbientacionReal(item, "Sin mods", false, false);
    const statusHtml = renderEstadoFinalReal(item);
    const arte = rarezaDeArte(item.rareza);

    cardEl.dataset.arte = arte;
    cardEl.innerHTML = `
      ${renderCabeceraItem(item.nombre, item.base, item.ilvl, item.rarityCss, arte, false, false)}
      <div class="item-body">
        <div class="item-icon-row">${iconoItemReal(item, 48)}</div>
        ${propsHtml}
        ${propsSep}
        ${implicitHtml}
        ${bodyModsHtml}
        ${statusHtml}
      </div>
    `;

    renderHomeLastItemReal(item);
  }

  // Sin PoB2: con qué pieza guardada se compara y los botones para guardar esta.
  function comparacionBasicaPrecioHtml(item) {
    const m = realMejora;
    if (!esTauri || m?.estado !== "basica" || m.item.texto !== item.texto) return "";
    const mejor = mejorHueco(m.huecos);
    const con = !mejor
      ? "Guarda aquí lo que llevas puesto para comparar con ello los demás items."
      : mejor.basico?.mismo ? "Esta es la pieza que llevas puesta." : `Comparado con ${mejor.actual} (${mejor.hueco})`;
    return `<div class="equipar-bloque"><div class="c-muted">${escHtml(con)}</div>${botonesEquipar(m.item, leerEquipado())}</div>`;
  }

  // «Lo llevo puesto» y quitar una pieza guardada (tarjeta de Precio y vista ¿Me mejora?).
  document.addEventListener("click", (e) => {
    if (!esTauri || !(e.target instanceof Element)) return;
    const hueco = e.target.closest("[data-equipar]")?.getAttribute("data-equipar");
    if (hueco && realMejora?.item) {
      guardarPieza(hueco, realMejora.item.texto);
      showToast(`Guardado en ${traducirHueco(hueco)}: ${nombrePieza(realMejora.item.texto)}`);
      return;
    }
    const quitar = e.target.closest("[data-quitar-pieza]")?.getAttribute("data-quitar-pieza");
    if (quitar) {
      guardarPieza(quitar, null);
      renderEquipoGuardado();
    }
  });

  function renderEquipoGuardado() {
    const panel = document.getElementById("equipo-guardado");
    if (!panel) return;
    const conPob = Boolean(realBuildPob) && realEstadoPob?.instalado !== false;
    panel.hidden = conPob;
    const nota = document.getElementById("mejora-pob-note");
    if (nota) nota.style.display = conPob ? "" : "none";
    // La escala Mejora/Empeora es del veredicto de PoB2: en la comparación básica no aplica.
    const escala = document.getElementById("verdict-scale");
    if (escala) escala.style.display = conPob ? "" : "none";
    const sub = document.getElementById("mejora-view-sub");
    if (sub) {
      sub.textContent = conPob
        ? "Simulación local con Path of Building 2 · Comparativa contra equipo actual"
        : "Comparación básica con tu equipo guardado · Elige una build de PoB2 en Ajustes para ver el cambio en tu DPS y defensas";
    }
    if (conPob) return;
    const piezas = Object.entries(leerEquipado()).sort((a, b) => traducirHueco(a[0]).localeCompare(traducirHueco(b[0])));
    panel.innerHTML = `<div class="panel-title"><span>Tu equipo guardado</span><span class="panel-title-right">${realMejora?.estado === "basica" ? botonesEquipar(realMejora.item, leerEquipado()) : ""}</span></div>${piezas.length
      ? piezas.map(([h, texto]) => `<div class="home-list-row"><div class="home-list-main"><span class="c-muted" style="min-width: 92px;">${escHtml(traducirHueco(h))}</span><span>${escHtml(nombrePieza(texto))}</span></div>
          <button type="button" class="btn-link" data-quitar-pieza="${escHtml(h)}" title="Quitar" aria-label="Quitar ${escHtml(traducirHueco(h))}">✕</button></div>`).join("")
      : '<div class="c-muted">Aún no has guardado nada. Pulsa ' + teclaAnalizar() + ' en el juego sobre cada pieza que llevas y luego «Lo llevo puesto».</div>'}`;
  }

  function renderPriceReal(item) {
    const card = document.querySelector("#view-precio .item-card");
    const confBadge = document.getElementById("price-conf-badge");
    const rangeVal = document.getElementById("price-range-val");
    const exaltVal = document.getElementById("price-exalt-val");
    const sideMetrics = document.getElementById("price-side-metrics");
    const explainEl = document.getElementById("price-conf-explain");
    const stratWrap = document.getElementById("price-strategies-wrap");
    const variantsWrap = document.getElementById("price-variants-wrap");
    const btnOpen = document.getElementById("btn-open-trade");
    const btnOpenLabel = document.getElementById("btn-open-trade-label");
    const btnRefresh = document.getElementById("btn-refresh-price");

    if (stratWrap) stratWrap.style.display = "none";
    if (sideMetrics) sideMetrics.style.display = "none";
    if (btnRefresh) btnRefresh.textContent = "Volver a valorar";

    if (!item) {
      if (card) {
        delete card.dataset.arte;
        card.innerHTML = `<div class="empty-item-box" style="padding: 36px 16px;">Aún no has copiado ningún item.<br>Pulsa <span class="kbd">${teclaAnalizar()}</span> sobre un item en PoE2 para valorarlo.</div>`;
      }
      confBadge.textContent = "Sin item";
      confBadge.className = "tag";
      rangeVal.textContent = "—";
      exaltVal.textContent = "Copia un item con " + teclaAnalizar() + " para consultar su precio en poe.ninja.";
      explainEl.innerHTML = `<span><strong>Estado:</strong> esperando item copiado desde el juego.</span><span class="c-muted">Solo lectura</span>`;
      variantsWrap.style.display = "none";
      variantsWrap.innerHTML = "";
      btnOpen.disabled = true;
      btnOpen.title = "Copia un item para buscar en el trade";
      btnOpenLabel.textContent = "Buscar";
      return;
    }

    const propsHtml = renderPropiedadesReal(item);
    const propsSep = propsHtml ? '<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>' : "";

    const implicitHtml = item.implicitos.length
      ? `${item.implicitos.map((imp) => `<div class="c-mod" style="font-size: var(--fs-md); text-align: center;">${escHtml(imp)}</div>`).join("")}
         <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>`
      : "";

    // Como en el overlay: si el trade tiene este item, sus mods son los propios filtros (casilla + mín/máx).
    const filtrosEnItem = filtrosTradeEnItem(item);
    const bodyModsHtml = filtrosEnItem
      ? `<div class="item-filtros" id="price-item-filters">${renderFiltrosItemTrade(opcionesFiltrosTrade())}</div>${
          item.ambientacion?.length ? `<div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div><div class="item-flavour">${item.ambientacion.map((l) => `<div>${escHtml(l)}</div>`).join("")}</div>` : ""}`
      : renderModsYAmbientacionReal(item, "Sin mods equipables", true);
    const statusHtml = renderEstadoFinalReal(item);
    const arte = rarezaDeArte(item.rareza);

    if (card) {
      card.dataset.arte = arte;
      card.innerHTML = `
        ${renderCabeceraItem(item.nombre, item.base, item.ilvl, item.rarityCss, arte, false, true)}
        <div class="item-body">
          <div class="item-icon-row">${iconoItemReal(item, 64)}</div>
          ${propsHtml}
          ${propsSep}
          ${filtrosEnItem ? "" : implicitHtml}
          ${bodyModsHtml}
          ${statusHtml}
          ${comparacionBasicaPrecioHtml(item)}
        </div>
      `;
    }

    const tradeRes = resumenTradeActualParaItem(item);
    const buscando = estaBuscandoTrade() && realTrade?.itemTexto === item.texto;
    const tradeError =
      realTrade?.itemTexto === item.texto &&
      realTrade.busqueda &&
      typeof realTrade.busqueda === "object" &&
      "error" in realTrade.busqueda
        ? realTrade.busqueda.error
        : null;

    if (item.estadoPrecio === "trade-raro" || (!item.enlaceNinja && (buscando || tradeRes || tradeError))) {
      if (buscando) {
        confBadge.textContent = "Buscando…";
        confBadge.className = "tag";
        rangeVal.innerHTML = '<span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando en el trade…</span></span>';
        exaltVal.textContent = "Consultando ofertas en el trade oficial…";
        explainEl.innerHTML = `<span><strong>Fuente:</strong> Trade oficial</span><span class="c-muted num">Copiado a las ${escHtml(item.hora)}</span>`;
        btnOpen.disabled = true;
        btnOpen.title = "Buscando en el trade…";
        btnOpenLabel.textContent = "Buscando…";
      } else if (tradeRes) {
        const { busqueda, resumen, divisas } = tradeRes;
        const fmt = (v) => divisas.formatear(v);
        if (resumen.estimado !== undefined) {
          const maxVal = resumen.valores[resumen.valores.length - 1];
          rangeVal.innerHTML = precioConIcono(fmt(resumen.estimado), 18);
          exaltVal.textContent =
            maxVal !== undefined && maxVal !== resumen.minimo
              ? `desde ${fmt(resumen.minimo)} · rango ${fmt(resumen.minimo)} – ${fmt(maxVal)}`
              : `desde ${fmt(resumen.minimo)}`;
          if (sideMetrics) sideMetrics.style.display = "block";
          const medEl = document.getElementById("price-median-val");
          const cntEl = document.getElementById("price-count-val");
          if (medEl) medEl.innerHTML = precioConIcono(fmt(resumen.estimado), 16);
          if (cntEl) cntEl.textContent = busqueda.total.toLocaleString("es-ES");
          const confMap = {
            alta: ["Confianza: Alta", "tag tag-good"],
            media: ["Confianza: Media", "tag tag-warn"],
            baja: ["Confianza: Baja", "tag tag-bad"],
          };
          const [cTxt, cCls] = confMap[resumen.confianza] || ["Trade oficial", "tag"];
          confBadge.textContent = cTxt;
          confBadge.className = cCls;
        } else {
          rangeVal.innerHTML = '<span class="c-muted" style="font-family: var(--font-body); font-variant: normal; font-size: var(--fs-md);">Sin ofertas comparables</span>';
          exaltVal.textContent = busqueda.total
            ? "Hay ofertas pero sin precio convertible."
            : realTrade?.ajustes?.modoPrecio === "amplio"
              ? "No hay ofertas parecidas: prueba con menos mods o mínimos más bajos."
              : "No hay ofertas parecidas: prueba el modo Amplio o con menos mods.";
          confBadge.textContent = `${busqueda.total.toLocaleString("es-ES")} ofertas`;
          confBadge.className = "tag";
        }
        explainEl.innerHTML = `<span><strong>Fuente:</strong> Trade oficial (${busqueda.total.toLocaleString("es-ES")} ofertas)</span><span class="c-muted num">Copiado a las ${escHtml(item.hora)}</span>`;
        btnOpen.disabled = false;
        btnOpen.title = "Abrir resultados en pathofexile.com/trade2";
        btnOpenLabel.textContent = "Abrir en el trade";
      } else if (tradeError) {
        confBadge.textContent = "Error";
        confBadge.className = "tag tag-bad";
        rangeVal.innerHTML = '<span class="c-bad" style="font-family: var(--font-body); font-variant: normal; font-size: var(--fs-md); font-weight: 600;">Error al buscar</span>';
        exaltVal.textContent = tradeError;
        explainEl.innerHTML = `<span><strong>Fuente:</strong> Trade oficial</span><span class="c-muted num">Copiado a las ${escHtml(item.hora)}</span>`;
        btnOpen.disabled = false;
        btnOpen.title = "Volver a buscar en el trade oficial";
        btnOpenLabel.textContent = "Buscar";
      } else {
        confBadge.textContent = item.confianza;
        confBadge.className = item.confCls;
        rangeVal.innerHTML = renderRealPriceInline(item, 18);
        exaltVal.textContent = item.precioTotal || item.precioDetalle;
        explainEl.innerHTML = `<span><strong>Fuente:</strong> ${escHtml(item.precioDetalle)}</span><span class="c-muted num">Copiado a las ${escHtml(item.hora)}</span>`;
        btnOpen.disabled = false;
        btnOpen.title = "Buscar ofertas en el trade oficial";
        btnOpenLabel.textContent = "Buscar";
      }
      variantsWrap.style.display = "none";
      variantsWrap.innerHTML = "";
      return;
    }

    confBadge.textContent = item.confianza;
    confBadge.className = item.confCls;
    rangeVal.innerHTML = renderRealPriceInline(item, 18);
    exaltVal.textContent = item.precioTotal || item.precioDetalle;
    explainEl.innerHTML = `<span><strong>Fuente:</strong> ${escHtml(item.precioDetalle)}</span><span class="c-muted num">Copiado a las ${escHtml(item.hora)}</span>`;

    if (item.variantes && item.variantes.length) {
      variantsWrap.style.display = "block";
      variantsWrap.innerHTML = `
        <div class="panel-title" style="margin-bottom: 6px;"><span>Otras variantes en poe.ninja</span></div>
        <table class="poe-table">
          <tbody>
            ${item.variantes.map((v) => `<tr><td class="c-muted">${escHtml(v.etiqueta)}</td><td class="ta-r num c-rare">${precioConIcono(v.precio, 15)}</td></tr>`).join("")}
          </tbody>
        </table>
      `;
    } else {
      variantsWrap.style.display = "none";
      variantsWrap.innerHTML = "";
    }

    if (item.enlaceNinja) {
      btnOpen.disabled = false;
      btnOpen.title = "Abrir en poe.ninja";
      btnOpenLabel.textContent = "Ver en poe.ninja";
    } else {
      btnOpen.disabled = buscando;
      btnOpen.title = buscando ? "Buscando en el trade…" : "Buscar ofertas en el trade oficial";
      btnOpenLabel.textContent = buscando ? "Buscando…" : "Buscar";
    }
  }

  /* =======================================================================
     VISTA 0: INICIO (RESUMEN DE UN VISTAZO)
     ======================================================================= */
  function renderHomeLastItem(item) {
    const box = document.getElementById("home-last-item");
    if (!box) return;
    const arte = rarezaDeArte(item.rarity);
    box.dataset.arte = arte;
    const headerHtml = renderCabeceraItem(item.name, item.base, item.ilvl, item.rarity, arte, true, false);
    const iconHtml = icono(itemIconName(item), 64);
    const priceHtml = precioConIcono(item.price, 18);
    const confText = item.confidence || "Media";
    const confCls = item.confCls || "tag tag-warn";

    box.innerHTML = `
      ${headerHtml}
      <div class="home-card-body">
        <div>
          <div class="home-item-preview">
            ${iconHtml}
            <div style="min-width: 0; flex: 1;">
              <div class="home-item-price num">${priceHtml}</div>
              <div style="margin-top: 4px;"><span class="${confCls}">Confianza: ${escHtml(confText)}</span></div>
            </div>
          </div>
          <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
        </div>

        <div class="home-diff-box">
          <div class="home-diff-row">
            <span class="c-muted">¿Me mejora? (PoB2)</span>
            <span class="${verdictTagClass(item.verdict)}">${escHtml(item.verdict)}</span>
          </div>
          <div style="color: var(--text-main);">${escHtml(item.verdictNote || "Simulación local lista con tu build activa.")}</div>
          <div class="c-muted">Crafteo: ${escHtml(item.craftHint || "Abre Crafteo para ver afijos y ruta.")}</div>
        </div>

        <div class="home-btn-row">
          <button type="button" class="btn-primary" id="home-btn-view-price">Ver precio</button>
          <button type="button" id="home-btn-search-trade">Buscar</button>
        </div>
      </div>
    `;

    document.getElementById("home-btn-view-price").addEventListener("click", () => {
      renderPriceItemCard(SAMPLE_ITEMS[currentItemIndex]);
      switchView("precio");
    });

    document.getElementById("home-btn-search-trade").addEventListener("click", () => {
      searchHistoryItemInTrade(currentItemIndex);
    });
  }

  function renderHomeMiniChart() {
    const recent = STASH_HISTORY.slice(-7);
    const xStart = 18, xEnd = 302, yTop = 12, yBottom = 80;
    const minVal = 80, maxVal = 195;
    const stepX = (xEnd - xStart) / (recent.length - 1);

    const coords = recent.map((pt, i) => ({
      day: pt.day,
      val: pt.val,
      x: xStart + i * stepX,
      y: yBottom - ((pt.val - minVal) / (maxVal - minVal)) * (yBottom - yTop)
    }));

    const polyStr = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaStr = `M ${coords[0].x.toFixed(1)},${yBottom} L ` +
      coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ") +
      ` L ${coords[coords.length - 1].x.toFixed(1)},${yBottom} Z`;

    document.getElementById("home-chart-line").setAttribute("points", polyStr);
    document.getElementById("home-chart-area").setAttribute("d", areaStr);

    const pointsG = document.getElementById("home-chart-points");
    const labelsG = document.getElementById("home-chart-labels");
    const readout = document.getElementById("home-chart-readout");
    pointsG.innerHTML = "";
    labelsG.innerHTML = "";

    coords.forEach((p, idx) => {
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", p.x.toFixed(1));
      c.setAttribute("cy", p.y.toFixed(1));
      c.setAttribute("r", idx === coords.length - 1 ? "4" : "3");
      c.setAttribute("fill", idx === coords.length - 1 ? "#FFFF77" : "#1A130C");
      c.setAttribute("stroke", "#C8A86B");
      c.setAttribute("stroke-width", "1.5");
      c.style.cursor = "pointer";
      c.addEventListener("mouseenter", () => {
        readout.textContent = `Día ${p.day} · ${fmtComma(p.val)} div`;
      });
      pointsG.appendChild(c);

      const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
      txt.setAttribute("x", p.x.toFixed(1));
      txt.setAttribute("y", "97");
      txt.textContent = "D" + p.day;
      labelsG.appendChild(txt);
    });
  }

  function renderHomeMaps() {
    const tbody = document.getElementById("home-maps-body");
    if (!tbody) return;
    tbody.innerHTML = MAPS_LOG.slice(0, 3)
      .map((m) => {
        const netSign = m.net >= 0 ? "+" : "";
        const netCls = m.net >= 0 ? "c-good" : "c-bad";
        return `
          <tr>
            <td><span class="item-cell">${icono(m.map, 28)}<strong style="color: var(--text-strong);">${escHtml(m.map)}</strong></span></td>
            <td><span class="tag">${escHtml(m.tier)}</span></td>
            <td class="c-muted">${escHtml(m.tablet)}</td>
            <td class="ta-r num">${escHtml(m.time)}</td>
            <td class="ta-c num ${m.deaths > 0 ? "c-bad" : "c-muted"}">${m.deaths}</td>
            <td class="ta-r num ${netCls}" style="font-weight: 600;">${precioConIcono(`${netSign}${fmtComma(m.net, 2)} div`, 16)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function renderHomeRates() {
    const container = document.getElementById("home-rates-list");
    if (!container) return;
    if (!DIVISAS_TASAS.length) {
      container.innerHTML = '<div class="empty-item-box">Sin datos de divisas disponibles.</div>';
      return;
    }
    container.innerHTML = DIVISAS_TASAS.map((r) => {
      const dirCls = r.dir === "good" ? "c-good" : r.dir === "bad" ? "c-bad" : "c-muted";
      return `
        <div class="home-list-row">
          <div class="home-list-main">
            <span class="icon-combo">
              ${icono(r.from, 32)}
              <span class="icon-combo-plus">→</span>
              ${icono(r.to, 32)}
            </span>
            <div style="min-width: 0;">
              <div class="home-list-name num">${escHtml(r.label)}</div>
              <div class="c-muted">${escHtml(r.sub)}</div>
            </div>
          </div>
          <div class="home-list-right num ${dirCls}" style="font-weight: 600;">
            ${escHtml(r.delta)}
            <div class="c-muted" style="font-weight: 400;">7 d</div>
          </div>
        </div>
      `;
    }).join("");
  }

  // Mayores subidas/bajadas reales: cambio de 7 días de poe.ninja (exchange y únicos ya descargados).
  let moversCargando = false;
  async function renderHomeMoversReal() {
    const n = controladorReal?.obtenerNinja();
    if (!n || moversCargando) return;
    moversCargando = true;
    try {
      await Promise.all([n.cargarExchange(), n.cargarUnicos()]);
    } catch {
      /* se pinta con lo que haya */
    }
    moversCargando = false;
    const { subidas, bajadas } = n.mayoresCambios(5);
    const fila = (p, cls) => {
      const url = urlIconoSegura(p.icono);
      const ico = url
        ? `<span class="item-slot" style="width:32px;height:32px"><img src="${escHtml(url)}" alt="" loading="lazy" width="26" height="26"></span>`
        : `<span class="item-slot is-empty" style="width:32px;height:32px"></span>`;
      const nombre = p.enlace
        ? `<a class="home-list-name" data-url="${escHtml(p.enlace)}" title="Ver en poe.ninja" style="cursor:pointer">${escHtml(p.nombre)}</a>`
        : `<div class="home-list-name">${escHtml(p.nombre)}</div>`;
      return `<div class="home-list-row">
          <div class="home-list-main">${ico}
            <div style="min-width: 0;">${nombre}
              <div class="c-muted num">${precioConIcono(formatearEnPrimaria(p.valor), 16)}${p.variante ? ` · ${escHtml(p.variante)}` : ""}</div>
            </div>
          </div>
          <div class="home-list-right num ${cls}" style="font-weight: 700;">${escHtml(formatearCambio(p.serie.cambio))}</div>
        </div>`;
    };
    const vacio = '<div class="c-muted" style="font-size: var(--fs-sm); padding: 8px 0;">Sin datos suficientes en poe.ninja.</div>';
    const up = document.getElementById("home-movers-up");
    const down = document.getElementById("home-movers-down");
    if (up) up.innerHTML = subidas.map((p) => fila(p, "c-good")).join("") || vacio;
    if (down) down.innerHTML = bajadas.map((p) => fila(p, "c-bad")).join("") || vacio;
    document.getElementById("movers-up-demo-tag")?.remove();
    document.getElementById("movers-down-demo-tag")?.remove();
    for (const id of ["movers-up-source", "movers-down-source"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = `poe.ninja · liga ${n.liga} · cambio de 7 días (mín. ${formatearEnPrimaria(0.05)} y 10 ofertas)`;
    }
  }

  for (const id of ["home-movers-up", "home-movers-down"]) {
    document.getElementById(id)?.addEventListener("click", (e) => {
      const a = e.target instanceof Element ? e.target.closest("[data-url]") : null;
      if (a) controladorReal?.abrirUrl(a.getAttribute("data-url"));
    });
  }

  document.getElementById("home-fav-list")?.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const quitar = e.target.closest("[data-fav-quitar]");
    if (quitar) {
      const lista = leerFavoritos();
      lista.splice(Number(quitar.getAttribute("data-fav-quitar")), 1);
      guardarFavoritos(lista);
      renderHomeFavoritesReal();
      return;
    }
    const a = e.target.closest("[data-url]");
    if (a) controladorReal?.abrirUrl(a.getAttribute("data-url"));
  });

  function renderHomeMovers() {
    const renderList = (elId, items, dirCls) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.innerHTML = items.map((m) => `
        <div class="home-list-row">
          <div class="home-list-main">
            ${icono(m.icon, 32)}
            <div style="min-width: 0;">
              <div class="home-list-name ${rarityColorClass(m.rarity)}">${escHtml(m.name)}</div>
              <div class="c-muted num">${precioConIcono(`${fmtComma(m.valueDiv, m.valueDiv >= 100 ? 0 : 2)} div`, 16)}</div>
            </div>
          </div>
          <div class="home-list-right num ${dirCls}" style="font-weight: 700;">${escHtml(m.change7d)}</div>
        </div>
      `).join("");
    };
    renderList("home-movers-up", MERCADO_SUBIDAS, "c-good");
    renderList("home-movers-down", MERCADO_BAJADAS, "c-bad");
  }

  /* Favoritos reales (Tauri): guardados en local y comparados con los precios de poe.ninja ya descargados. */
  let favAvisados = new Set();
  function renderHomeFavoritesReal() {
    const container = document.getElementById("home-fav-list");
    if (!container) return;
    document.getElementById("fav-demo-tag")?.remove();
    const n = controladorReal?.obtenerNinja();
    const lista = leerFavoritos();
    // Sugerencias del formulario: todo lo que poe.ninja conoce en la liga.
    const sug = document.getElementById("fav-sugerencias");
    if (n && sug && sug.dataset.cargado !== "1") {
      const nombres = n.nombresConocidos();
      if (nombres.length) {
        sug.innerHTML = nombres.map((x) => `<option value="${escHtml(x)}"></option>`).join("");
        sug.dataset.cargado = "1";
      }
    }
    if (!lista.length) {
      container.innerHTML = `<div class="c-muted" style="padding: 8px 0;">Sin favoritos. Pulsa «+ Añadir favorito» para vigilar el precio de una currency o un único.</div>`;
      return;
    }
    container.innerHTML = lista.map((f, i) => {
      const est = n ? evaluarFavorito(f, n) : { favorito: f, alcanzado: false };
      const objetivoTxt = `≤ ${redondear(f.cantidad)} ${abreviar(f.divisa)}`;
      let estado = "Sin precio en poe.ninja";
      if (est.actual !== undefined && est.objetivo !== undefined) {
        estado = est.alcanzado ? "En el objetivo" : `A +${formatearEnPrimaria(est.actual - est.objetivo)}`;
      } else if (!n) estado = "Cargando precios…";
      const url = urlIconoSegura(est.precio?.icono);
      const ico = url
        ? `<span class="item-slot" style="width:32px;height:32px"><img src="${escHtml(url)}" alt="" loading="lazy" width="26" height="26"></span>`
        : icono(f.nombre, 32);
      const nombre = est.precio?.enlace
        ? `<a class="home-list-name" data-url="${escHtml(est.precio.enlace)}" title="Ver en poe.ninja" style="cursor:pointer">${escHtml(f.nombre)}</a>`
        : `<div class="home-list-name">${escHtml(f.nombre)}</div>`;
      const actual = est.actual !== undefined ? precioConIcono(formatearEnPrimaria(est.actual), 15) : "—";
      return `<div class="home-list-row ${est.alcanzado ? "is-hit" : ""}">
          <div class="home-list-main">${ico}
            <div style="min-width: 0;">${nombre}
              <div class="c-muted num">Actual ${actual} · Obj. ${escHtml(objetivoTxt)}</div>
            </div>
          </div>
          <div class="home-list-right">
            <span class="tag ${est.alcanzado ? "tag-good" : ""}">${escHtml(estado)}</span>
            <button type="button" class="btn-link" data-fav-quitar="${i}" title="Quitar favorito" aria-label="Quitar ${escHtml(f.nombre)}">✕</button>
          </div>
        </div>`;
    }).join("");
    // Aviso discreto (toast) la primera vez que un favorito llega al objetivo.
    if (n) {
      for (const f of lista) {
        const k = `${f.nombre}|${f.cantidad}|${f.divisa}`;
        const est = evaluarFavorito(f, n);
        if (est.alcanzado && !favAvisados.has(k)) {
          favAvisados.add(k);
          showToast(`${f.nombre} está en tu precio objetivo`);
        } else if (!est.alcanzado) favAvisados.delete(k);
      }
    }
  }

  function renderHomeFavorites() {
    if (esTauri) { renderHomeFavoritesReal(); return; }
    const container = document.getElementById("home-fav-list");
    if (!container) return;
    container.innerHTML = FAVORITOS.map((f) => `
      <div class="home-list-row ${f.hit ? "is-hit" : ""}">
        <div class="home-list-main">
          ${icono(f.icon, 32)}
          <div style="min-width: 0;">
            <div class="home-list-name ${rarityColorClass(f.rarity)}">${escHtml(f.name)}</div>
            <div class="c-muted num">Actual ${precioConIcono(f.current, 15)} · Obj. ${escHtml(f.target)}</div>
          </div>
        </div>
        <div class="home-list-right">
          <span class="tag ${f.hit ? "tag-good" : ""}">${escHtml(f.status)}</span>
        </div>
      </div>
    `).join("");
  }

  document.getElementById("btn-add-fav").addEventListener("click", () => {
    const form = document.getElementById("fav-add-form");
    const isOpen = form.classList.toggle("is-open");
    if (isOpen) {
      document.getElementById("fav-target-input").focus();
    }
  });

  document.getElementById("fav-add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const itemName = document.getElementById("fav-item-select").value.trim();
    const targetRaw = document.getElementById("fav-target-input").value.trim() || "1,0 div";
    if (esTauri) {
      const obj = parsearObjetivo(targetRaw);
      if (!itemName) { showToast("Escribe el nombre del item"); return; }
      if (!obj) { showToast("Precio no válido: usa por ejemplo 0,6 div o 25 ex"); return; }
      const lista = leerFavoritos().filter((f) => f.nombre.toLowerCase() !== itemName.toLowerCase());
      lista.unshift({ nombre: itemName, ...obj });
      guardarFavoritos(lista.slice(0, 12));
      renderHomeFavoritesReal();
      document.getElementById("fav-add-form").classList.remove("is-open");
      document.getElementById("fav-item-select").value = "";
      showToast("Favorito añadido: " + itemName + " (≤ " + targetRaw + ")");
      return;
    }
    const refPrices = {
      "Omen of Dextral Erasure": { cur: "0,68 div", rarity: "currency" },
      "Orb of Annulment": { cur: "22 ex", rarity: "currency" },
      "Dualstring Bow": { cur: "2,1 div", rarity: "rare" },
      "Mirror of Kalandra": { cur: "685 div", rarity: "currency" }
    };
    const ref = refPrices[itemName] || { cur: "1,0 div", rarity: "currency" };
    FAVORITOS.unshift({
      name: itemName,
      icon: itemName,
      rarity: ref.rarity,
      current: ref.cur,
      target: "≤ " + targetRaw,
      hit: false,
      status: "Vigilando precio"
    });
    if (FAVORITOS.length > 4) FAVORITOS.pop();
    renderHomeFavorites();
    document.getElementById("fav-add-form").classList.remove("is-open");
    showToast("Favorito añadido: " + itemName + " (≤ " + targetRaw + ")");
  });

  /* -----------------------------------------------------------------------
     Estado en el pie de la app: PoB2, límite del trade, versión y actualizaciones.
     ----------------------------------------------------------------------- */
  let actualizacionDisponible = null; // { version, actual, notas } | null
  let estadoActualizacion = "comprobando"; // "comprobando" | "comprobada" | "error"
  let ultimaComprobacion = ""; // hora de la última comprobación correcta
  let descargaActualizacion = null; // % descargado mientras se instala
  let avisoPospuesto = ""; // versión para la que se ha pulsado «Más tarde» en esta sesión
  let versionApp = `v${versionPaquete}`;
  function pill(id, nivel, html) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    el.innerHTML = `<span class="status-dot ${nivel === "ok" ? "dot-ok" : nivel === "mal" ? "dot-bad" : "dot-warn"}" aria-hidden="true"></span><span>${html}</span>`;
  }
  function renderAvisosPob() {
    if (!esTauri) return;
    const est = realEstadoPob;
    if (!est) return pill("footer-pob", "warn", "PoB2: comprobando…");
    if (!est.instalado) return pill("footer-pob", "warn", "Sin PoB2 · comparación básica con lo equipado");
    const build = realInfoBuild?.nombre || nombreBuildDesdeRuta(realBuildPob, est.builds);
    const ver = est.version ? ` ${escHtml(est.version)}` : "";
    pill("footer-pob", build ? "ok" : "warn", build
      ? `<strong>PoB2${ver}</strong> · build ${escHtml(build)}`
      : `<strong>PoB2${ver}</strong> · sin build (elígela en Ajustes)`);
  }
  async function renderAvisoTrade() {
    if (!esTauri || document.hidden) return;
    try {
      const l = await invoke("trade_limites");
      if (l.bloqueado > 0) {
        pill("footer-trade", "mal", `Trade: <strong class="num">en pausa ${l.bloqueado} s</strong> por el límite de GGG`);
      } else if (l.restantes == null) {
        document.getElementById("footer-trade").hidden = true; // nada que contar hasta la primera búsqueda
      } else {
        const nivel = l.restantes === 0 ? "mal" : l.restantes <= Math.ceil(l.maximo / 4) ? "warn" : "ok";
        pill("footer-trade", nivel, `Trade: <strong class="num">${l.restantes}/${l.maximo}</strong> búsquedas libres`);
      }
    } catch {
      /* sin núcleo: se deja como esté */
    }
  }
  function renderAvisoActualizacion() {
    const nueva = actualizacionDisponible?.version;
    const descargando = descargaActualizacion !== null;
    const progreso = descargando ? `Descargando ${escHtml(nueva)}… ${descargaActualizacion} %` : "";

    const alDia = esTauri && !nueva && estadoActualizacion === "comprobada" ? " · al día" : "";
    document.getElementById("footer-version").innerHTML = `On my Path <strong>${escHtml(versionApp)}</strong>${
      descargando ? ` · ${progreso}`
        : nueva ? ` · <button type="button" class="btn-link" id="footer-update">${escHtml(nueva)} disponible</button>`
          : alDia}`;

    const estado = document.getElementById("ajustes-update-estado");
    if (!esTauri) estado.textContent = `Versión ${versionApp} · vista previa web`;
    else if (descargando) estado.innerHTML = progreso;
    else if (nueva) estado.innerHTML = `Tienes la ${escHtml(versionApp)} · <strong class="c-rare">${escHtml(nueva)} disponible</strong>`;
    else if (estadoActualizacion === "comprobando") estado.textContent = `Versión ${versionApp} · comprobando…`;
    else if (estadoActualizacion === "error") estado.textContent = `Versión ${versionApp} · no se pudo comprobar, revisa la conexión`;
    else estado.textContent = `Versión ${versionApp} · al día (comprobado a las ${ultimaComprobacion})`;

    if (esTauri) {
      const btn = document.getElementById("btn-ajustes-update");
      btn.textContent = nueva ? "Descargar e instalar" : "Comprobar actualizaciones";
      btn.disabled = descargando || (!nueva && estadoActualizacion === "comprobando");
    }

    const aviso = document.getElementById("aviso-actualizacion");
    aviso.hidden = !nueva || (!descargando && avisoPospuesto === nueva);
    document.getElementById("aviso-actualizacion-texto").innerHTML = descargando
      ? `${progreso}<br><span class="c-muted">La app se reiniciará sola al terminar.</span>`
      : `Hay una versión nueva: <strong>On my Path ${escHtml(nueva)}</strong><br><span class="c-muted">Tienes la ${escHtml(versionApp)}.</span>`;
    document.getElementById("aviso-actualizacion-botones").hidden = descargando;
  }
  async function comprobarActualizacionPrincipal(manual) {
    estadoActualizacion = "comprobando";
    renderAvisoActualizacion();
    try {
      actualizacionDisponible = await invoke("comprobar_actualizacion");
      estadoActualizacion = "comprobada";
      ultimaComprobacion = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
      if (manual) {
        avisoPospuesto = "";
        if (!actualizacionDisponible) showToast("Tienes la última versión.");
      }
    } catch (e) {
      estadoActualizacion = "error";
      if (manual) showToast(`No se pudo comprobar: ${String(e)}`);
    }
    renderAvisoActualizacion();
  }
  async function instalarActualizacionPrincipal() {
    if (!actualizacionDisponible || descargaActualizacion !== null) return;
    descargaActualizacion = 0;
    renderAvisoActualizacion();
    try {
      await invoke("instalar_actualizacion"); // la app se reinicia sola al terminar
    } catch (e) {
      descargaActualizacion = null;
      renderAvisoActualizacion();
      showToast(`No se pudo instalar: ${String(e)}`);
    }
  }
  if (esTauri) {
    document.getElementById("footer-demo")?.remove();
    void getVersion().then((v) => { versionApp = `v${v}`; renderAvisoActualizacion(); });
    // El núcleo busca una versión nueva cada media hora y avisa con este evento.
    void listen("actualizacion-disponible", (ev) => {
      actualizacionDisponible = ev.payload;
      estadoActualizacion = "comprobada";
      renderAvisoActualizacion();
    });
    // Menú del icono de la bandeja: abre la ventana en una vista concreta.
    void listen("ir-a", (ev) => {
      if (document.getElementById(`view-${ev.payload}`)) switchView(ev.payload);
    });
    void listen("actualizacion-progreso", (ev) => {
      if (!actualizacionDisponible) return;
      descargaActualizacion = ev.payload;
      renderAvisoActualizacion();
    });
    void comprobarActualizacionPrincipal(false);
    renderAvisosPob();
    void renderAvisoTrade();
    setInterval(() => void renderAvisoTrade(), 3000);
  }

  document.getElementById("btn-ajustes-update").addEventListener("click", () => {
    if (!esTauri) return showToast("Solo disponible en la aplicación de escritorio.");
    if (actualizacionDisponible) void instalarActualizacionPrincipal();
    else void comprobarActualizacionPrincipal(true);
  });
  // «X disponible» del pie: vuelve a sacar el aviso aunque se hubiera pulsado «Más tarde».
  document.getElementById("footer-version").addEventListener("click", (e) => {
    if (!e.target.closest("#footer-update")) return;
    avisoPospuesto = "";
    renderAvisoActualizacion();
  });
  document.getElementById("btn-aviso-instalar").addEventListener("click", () => void instalarActualizacionPrincipal());
  document.getElementById("btn-aviso-luego").addEventListener("click", () => {
    avisoPospuesto = actualizacionDisponible?.version ?? "";
    renderAvisoActualizacion();
  });
  renderAvisoActualizacion();

  /* =======================================================================
     PANEL DERECHO: ÚLTIMO ITEM COPIADO (MODO DEMO)
     ======================================================================= */
  function renderRightRail(item) {
    document.getElementById("rail-price").innerHTML = precioConIcono(item.price, 16);

    const verdictEl = document.getElementById("rail-verdict");
    verdictEl.textContent = item.verdict;
    verdictEl.className = verdictTagClass(item.verdict);

    const implicitHtml = item.implicit
      ? `<div class="c-mod" style="font-size: var(--fs-sm); text-align: center;">${escHtml(item.implicit)}</div>
         <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>`
      : "";

    const modsHtml = item.mods
      .map((m) => {
        const tierCls = m.tier === 1 ? "tier-badge tier-1" : m.tier >= 6 ? "tier-badge tier-low" : "tier-badge";
        const badge = m.kind === "P" || m.kind === "S"
          ? `<span class="${tierCls}">T${m.tier}</span>`
          : "";
        return `<li class="mod-row"><span>${escHtml(m.text)}</span><span class="mod-meta">${badge}</span></li>`;
      })
      .join("");

    const arte = rarezaDeArte(item.rarity);
    const railCard = document.getElementById("rail-item-card");
    railCard.dataset.arte = arte;
    railCard.innerHTML = `
      ${renderCabeceraItem(item.name, item.base, item.ilvl, item.rarity, arte, false, false)}
      <div class="item-body">
        <div class="item-top-row">
          ${icono(itemIconName(item), 48)}
          <div class="item-props">${item.props.map((p) => `<div>${escHtml(p)}</div>`).join("")}</div>
        </div>
        <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
        ${implicitHtml}
        <ul class="mod-list">${modsHtml}</ul>
      </div>
    `;

    renderHomeLastItem(item);
  }

  document.getElementById("btn-sim-ctrlc").addEventListener("click", () => {
    if (esTauri) return;
    currentItemIndex = (currentItemIndex + 1) % SAMPLE_ITEMS.length;
    const item = SAMPLE_ITEMS[currentItemIndex];
    renderRightRail(item);
    renderPriceItemCard(item);
    showToast("Ctrl+C simulado: " + item.name + " (" + item.base + ")");
  });

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.jump;
      if (esTauri) {
        if (target === "precio") renderPriceReal(realCurrentItem);
        if (target === "mejora") renderMejoraReal();
        if (target === "crafteo") renderCrafteoReal();
        switchView(target);
        return;
      }
      const item = SAMPLE_ITEMS[currentItemIndex];
      if (target === "mejora" && item.comparePreset) {
        renderCompare(item.comparePreset);
      }
      if (target === "precio") {
        renderPriceItemCard(item);
      }
      switchView(target);
    });
  });

  /* =======================================================================
     VISTA 1: PRECIO (FILTROS INTERACTIVOS Y ANUNCIOS - MODO DEMO)
     ======================================================================= */
  function renderPriceView() {
    const chips = Array.from(document.querySelectorAll("#price-filter-chips .chip"));
    const activeKeys = chips.filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.dataset.filter);
    const relaxedNames = [];
    const labelMap = {
      es: "escudo de energía",
      life: "vida máxima",
      phys: "daño físico",
      as: "velocidad de ataque",
      lres: "resistencia al rayo",
      cres: "resistencia al frío",
      ilvl: "nivel de objeto"
    };
    chips.forEach((c) => {
      const pressed = c.getAttribute("aria-pressed") === "true";
      c.classList.toggle("is-relaxed", !pressed);
      if (!pressed) relaxedNames.push(labelMap[c.dataset.filter]);
    });

    const strictness = activeKeys.length;
    const coldActive = activeKeys.includes("cres");
    let minDiv = 1.8, maxDiv = 2.4, count = 23, conf = "Media", confCls = "tag tag-warn";

    if (strictness >= 7) {
      minDiv = 2.1; maxDiv = 2.7; count = 7; conf = "Baja"; confCls = "tag tag-bad";
    } else if (strictness === 6 && !coldActive) {
      minDiv = 1.8; maxDiv = 2.4; count = 23; conf = "Media"; confCls = "tag tag-warn";
    } else if (strictness >= 4) {
      minDiv = 1.5; maxDiv = 2.1; count = 41; conf = "Alta"; confCls = "tag tag-good";
    } else {
      minDiv = 1.0; maxDiv = 1.7; count = 86; conf = "Alta"; confCls = "tag tag-good";
    }

    const median = (minDiv + maxDiv) / 2;
    const listPrice = Math.round((median + 0.1) * 10) / 10;
    const waitPrice = Math.round((maxDiv + 0.1) * 10) / 10;

    if (!esTauri) {
      document.getElementById("price-range-val").innerHTML = precioConIcono(`${fmtComma(minDiv)} – ${fmtComma(maxDiv)} divine`, 18);
      document.getElementById("price-exalt-val").innerHTML = precioConIcono(`≈ ${fmtIntDots(minDiv * DIV_TO_EX)} – ${fmtIntDots(maxDiv * DIV_TO_EX)} exaltados`, 16);
      document.getElementById("price-median-val").innerHTML = precioConIcono(`${fmtComma(median)} div`, 16);
      document.getElementById("price-count-val").textContent = String(count);

      const confBadge = document.getElementById("price-conf-badge");
      confBadge.textContent = "Confianza: " + conf;
      confBadge.className = confCls;

      const relaxedText = relaxedNames.length === 0
        ? "sin filtros relajados (búsqueda exacta)"
        : `se relajó ${relaxedNames.length} ${relaxedNames.length === 1 ? "filtro" : "filtros"}: ${relaxedNames.join(", ")}`;
      document.getElementById("price-conf-explain").innerHTML =
        `<span><strong>Motivo:</strong> ${count} anuncios comparables; ${relaxedText}.</span><span class="c-muted">Actualizado hace 12 s</span>`;

      document.getElementById("strat-fast").innerHTML = precioConIcono(`${fmtComma(minDiv)} div`, 16);
      document.getElementById("strat-list").innerHTML = precioConIcono(`${fmtComma(listPrice)} div`, 16);
      document.getElementById("strat-wait").innerHTML = precioConIcono(`${fmtComma(waitPrice)} div`, 16);

      const activeStrat = document.querySelector(".strategy-btn.is-active")?.dataset.strategy || "listar";
      updateStrategyHeading(activeStrat);
    }

    const rows = coldActive ? TRADE_LISTINGS.filter((l) => l.needsCold) : TRADE_LISTINGS;
    document.getElementById("trade-listings-body").innerHTML = rows
      .map((l) => `
        <tr>
          <td class="c-rare num" style="font-weight: 600;">${precioConIcono(l.price, 16)}</td>
          <td>
            <span class="status-dot ${l.online ? "dot-ok" : "dot-muted"}" style="display: inline-block; margin-right: 6px;"></span>
            <span>${escHtml(l.seller)}</span>
            <span class="c-muted" style="margin-left: 4px;">${l.online ? "online" : "AFK"}</span>
          </td>
          <td class="c-muted">${escHtml(l.age)}</td>
          <td>${l.mods.map((m) => `<span class="tag" style="margin: 1px 3px 1px 0; color: var(--mod-color);">${escHtml(m)}</span>`).join("")}</td>
        </tr>
      `)
      .join("");
  }

  function updateStrategyHeading(strategy) {
    const fast = document.getElementById("strat-fast").textContent.trim();
    const list = document.getElementById("strat-list").textContent.trim();
    const wait = document.getElementById("strat-wait").textContent.trim();
    const map = {
      vender: { h: `Recomendación: Vender ya a ${precioConIcono(fast, 16)}`, d: "Prioriza liquidez inmediata por debajo de la mediana" },
      listar: { h: `Recomendación: Listar a ${precioConIcono(list, 16)}`, d: "Equilibrio entre liquidez y margen de beneficio" },
      esperar: { h: `Recomendación: Esperar a ${precioConIcono(wait, 16)}`, d: "Para jugadores sin prisa; menor rotación" }
    };
    document.getElementById("price-rec-heading").innerHTML = map[strategy].h;
    document.getElementById("price-rec-detail").textContent = map[strategy].d;
  }

  document.querySelectorAll("#price-filter-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const next = chip.getAttribute("aria-pressed") !== "true";
      chip.setAttribute("aria-pressed", String(next));
      renderPriceView();
    });
  });

  document.querySelectorAll(".strategy-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".strategy-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      updateStrategyHeading(btn.dataset.strategy);
    });
  });

  document.getElementById("btn-open-trade").addEventListener("click", () => {
    if (esTauri) {
      if (!realCurrentItem) return;
      if (realCurrentItem.enlaceNinja) {
        controladorReal?.abrirUrl(realCurrentItem.enlaceNinja);
        return;
      }
      const b = realTrade && realTrade.itemTexto === realCurrentItem.texto ? realTrade.busqueda : null;
      if (b && typeof b === "object" && "enlace" in b && b.enlace) {
        controladorReal?.abrirUrl(b.enlace);
        return;
      }
      void controladorReal?.buscarEnTrade();
      return;
    }
    showToast("En el programa real abre pathofexile.com/trade2 con los filtros activos.");
  });

  document.getElementById("btn-refresh-price").addEventListener("click", () => {
    if (esTauri) {
      void controladorReal?.revalorarActual();
      return;
    }
    tradeUsedRequests = tradeUsedRequests >= 20 ? 1 : tradeUsedRequests + 1;
    syncTradeRateUi();
    showToast("Consulta refrescada (simulado · " + tradeUsedRequests + "/20 peticiones).");
  });

  /* =======================================================================
     VISTA 2: ¿ME MEJORA?
     ======================================================================= */
  function renderCompare(presetKey) {
    const data = COMPARE_PRESETS[presetKey] || COMPARE_PRESETS.ring_upgrade;

    document.querySelectorAll("[data-compare-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.comparePreset === presetKey);
    });

    const iconWrap = document.getElementById("verdict-item-icon");
    if (iconWrap) {
      iconWrap.innerHTML = icono(data.icon || "", 64);
    }

    const badge = document.getElementById("verdict-badge");
    badge.textContent = data.verdict;
    badge.className = "verdict-word " + data.verdictClass;

    document.getElementById("verdict-headline").textContent = data.headline;
    document.getElementById("verdict-summary").textContent = data.summary;

    document.querySelectorAll(".verdict-pip").forEach((pip) => {
      pip.classList.toggle("is-current", pip.dataset.vlevel === data.verdict);
    });

    const grid = document.getElementById("compare-columns");
    grid.classList.toggle("single-col", data.columns.length === 1);

    grid.innerHTML = data.columns
      .map((col) => {
        const rowsHtml = col.rows
          .map((r) => {
            const cls = r.dir === "good" ? "c-good" : r.dir === "bad" ? "c-bad" : "c-muted";
            return `
              <tr>
                <td>${escHtml(r.stat)}</td>
                <td class="ta-r num ${cls}" style="font-weight: 600;">${escHtml(r.delta)}</td>
              </tr>
            `;
          })
          .join("");

        const eqChip = `<span class="compare-equipped-head">${icono(col.equippedBase || col.equipped, 28)}<span>${escHtml(col.equipped)}</span></span>`;

        return `
          <div class="panel compare-card ${col.recommended ? "is-recommended" : ""}">
            <div class="panel-title">
              <span>${escHtml(col.title)}</span>
              ${col.recommended ? '<span class="tag tag-good">Conviene sustituir</span>' : `<span class="c-muted" style="font-family: var(--font-body); font-variant: normal; font-size: var(--fs-sm);">${eqChip}</span>`}
            </div>
            ${col.recommended ? `<div class="c-muted" style="font-size: var(--fs-sm); margin: -4px 0 8px 0;">Equipado: ${eqChip}</div>` : ""}
            <table class="poe-table">
              <thead>
                <tr>
                  <th>Estadística</th>
                  <th class="ta-r">Cambio estimado</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `;
      })
      .join("");
  }

  function renderMejoraReal() {
    if (!esTauri) return;

    const iconWrap = document.getElementById("verdict-item-icon");
    const badge = document.getElementById("verdict-badge");
    const headline = document.getElementById("verdict-headline");
    const summary = document.getElementById("verdict-summary");
    const grid = document.getElementById("compare-columns");
    const buildNote = document.getElementById("pob-build-note");
    const buildMeta = document.getElementById("pob-build-meta");

    const setPips = (activo) => {
      document.querySelectorAll("#verdict-scale .verdict-pip").forEach((pip) => {
        pip.classList.toggle("is-current", Boolean(activo) && pip.dataset.vlevel === activo);
      });
    };

    const nombreBuildActivo =
      realInfoBuild?.nombre ||
      nombreBuildDesdeRuta(realBuildPob, realEstadoPob?.builds) ||
      "Ninguna";
    if (buildNote) buildNote.textContent = nombreBuildActivo;
    if (buildMeta) {
      const partesMeta = [
        realInfoBuild?.ascendencia || realInfoBuild?.clase || "",
        realInfoBuild?.nivel ? `Nivel ${realInfoBuild.nivel}` : "",
      ].filter(Boolean);
      buildMeta.textContent = partesMeta.length ? `${partesMeta.join(" · ")} · Path of Building PoE2` : "Path of Building PoE2 (local)";
    }

    renderEquipoGuardado();
    const m = realMejora;
    if (!m || m.estado === "sin-pob") {
      if (iconWrap) iconWrap.innerHTML = iconoItemReal(null, 64);
      badge.textContent = m ? "Sin PoB2" : "Cargando…";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = m ? "Path of Building PoE2 no detectado" : "Comprobando instalación de PoB2…";
      summary.textContent = m
        ? "Instala Path of Building PoE2 para usar ¿Me mejora?."
        : "Leyendo la lista de builds locales.";
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box">${escHtml(summary.textContent)}</div>`;
      return;
    }

    if (m.estado === "sin-build") {
      if (iconWrap) iconWrap.innerHTML = iconoItemReal(realCurrentItem, 64);
      badge.textContent = "Sin build";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = "Elige una build de Path of Building 2";
      summary.textContent = "Selecciona tu build activa en Ajustes para comparar automáticamente cada item que copies con " + teclaAnalizar() + ".";
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box">
        <div style="margin-bottom: 10px;">No hay ninguna build de PoB2 seleccionada.</div>
        <button type="button" class="btn-primary" id="mejora-btn-ir-ajustes">Elegir build en Ajustes</button>
      </div>`;
      document.getElementById("mejora-btn-ir-ajustes")?.addEventListener("click", () => switchView("ajustes"));
      return;
    }

    if (m.estado === "sin-item") {
      if (iconWrap) iconWrap.innerHTML = iconoItemReal(null, 64);
      badge.textContent = "Sin item";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = "Aún no has copiado ningún item";
      summary.textContent = "Pasa el ratón por un objeto equipable en Path of Exile 2 y pulsa " + teclaAnalizar() + " para compararlo con lo que llevas.";
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box">Pulsa <span class="kbd">${teclaAnalizar()}</span> sobre un arma, armadura o accesorio en PoE2.</div>`;
      return;
    }

    const tituloItem = m.item.base && m.item.base !== m.item.nombre
      ? `${m.item.nombre} / ${m.item.base}`
      : (m.item.nombre || m.item.base || "Item");
    if (iconWrap) iconWrap.innerHTML = iconoItemReal(realCurrentItem || m.item, 64);

    if (m.estado === "no-equipable") {
      badge.textContent = "No equipable";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = tituloItem;
      summary.textContent = "Solo se comparan objetos equipables (armas, armaduras, anillos, amuletos, cinturones). No aplica a divisas, gemas, mapas, waystones ni tablets.";
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box">Este objeto no se puede equipar.</div>`;
      return;
    }

    if (m.estado === "cargando") {
      badge.textContent = "Calculando…";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = tituloItem;
      summary.textContent = `Calculando con PoB2 sobre «${m.buildNombre}»…`;
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box"><span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Calculando con PoB2…</span></span></div>`;
      return;
    }

    if (m.estado === "error") {
      badge.textContent = "Error";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = tituloItem;
      summary.textContent = m.mensaje;
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box mejora-error-txt">${escHtml(m.mensaje)}</div>`;
      return;
    }

    if (m.estado === "basica") {
      const mejor = mejorHueco(m.huecos);
      badge.textContent = mejor ? etiquetaBasica(mejor) : "Sin comparar";
      badge.className = "verdict-word " + (mejor && !mejor.basico?.mismo ? verdictClassReal(mejor.veredicto) : "v-igual");
      setPips(null);
      headline.textContent = tituloItem;
      summary.textContent = mejor
        ? "Mods que suben y bajan frente a lo que llevas. No calcula el DPS ni las defensas de tu personaje."
        : "Copia en el juego lo que llevas puesto y guárdalo: los demás items se compararán con ello.";
      grid.classList.toggle("single-col", m.huecos.length < 2);
      grid.innerHTML = m.huecos.map((h) => `
          <div class="panel compare-card">
            <div class="panel-title"><span>vs ${escHtml(h.hueco)}</span><span class="${h.basico?.mismo ? "tag" : verdictTagClassReal(h.veredicto)}">${escHtml(etiquetaBasica(h))}</span></div>
            <div class="c-muted" style="font-size: var(--fs-sm); margin: -4px 0 8px 0;">Equipado: ${escHtml(h.actual || "")}</div>
            ${h.lineas.length ? `<table class="poe-table"><thead><tr><th>Del item</th><th class="ta-r">Cambio</th></tr></thead><tbody>${h.lineas.map((l) =>
              `<tr><td>${escHtml(l.etiqueta)}</td><td class="ta-r num ${l.sentido === "mejor" ? "c-good" : "c-bad"}" style="font-weight: 600;">${escHtml(formatearValorLinea(l))}</td></tr>`).join("")}</tbody></table>` : ""}
            <div class="basica-mods">${modsComparadosHtml(m.item, h.modsActual || [])}</div>
          </div>`).join("");
      return;
    }

    // Estado: 'listo'
    const huecos = m.huecos;
    if (!huecos.length) {
      badge.textContent = "Sin hueco";
      badge.className = "verdict-word v-igual";
      setPips(null);
      headline.textContent = tituloItem;
      summary.textContent = "PoB2 no ha encontrado ningún hueco principal donde equipar este item.";
      grid.classList.add("single-col");
      grid.innerHTML = `<div class="panel empty-item-box">No encaja en ningún hueco principal de la build.</div>`;
      return;
    }

    const best = mejorHueco(huecos);
    const etiquetaGlobal = etiquetaVeredicto(best.veredicto);
    badge.textContent = etiquetaGlobal;
    badge.className = "verdict-word " + verdictClassReal(best.veredicto);
    setPips(etiquetaGlobal);

    const sufijoHueco = huecos.length > 1 && best.veredicto === "mejora" ? ` — conviene en ${best.hueco}` : "";
    headline.textContent = `${tituloItem}${sufijoHueco}`;
    summary.textContent = best.lineas.length
      ? best.lineas.slice(0, 4).map((l) => `${l.etiqueta} ${formatearValorLinea(l)}`).join(" · ")
      : "Sin cambios apreciables respecto a tu equipo actual.";

    grid.classList.toggle("single-col", huecos.length === 1);
    grid.innerHTML = huecos
      .map((h) => {
        const recomendado = huecos.length > 1 && h === best && h.veredicto === "mejora";
        const rowsHtml = h.lineas.length
          ? h.lineas
              .map((l) => {
                const cls = l.sentido === "mejor" ? "c-good" : "c-bad";
                return `
                  <tr>
                    <td>${escHtml(l.etiqueta)}</td>
                    <td class="ta-r num ${cls}" style="font-weight: 600;">${escHtml(formatearValorLinea(l))}</td>
                    <td class="ta-r num c-muted">${escHtml(formatearDespuesLinea(l))}</td>
                  </tr>
                `;
              })
              .join("")
          : '<tr><td colspan="3" class="ta-c c-muted" style="padding: 14px;">Sin cambios apreciables</td></tr>';

        const actualSub = h.actual
          ? `<div class="c-muted" style="font-size: var(--fs-sm); margin: -4px 0 8px 0;">Equipado: ${escHtml(h.actual)}</div>`
          : "";

        return `
          <div class="panel compare-card ${recomendado ? "is-recommended" : ""}">
            <div class="panel-title">
              <span>vs ${escHtml(h.hueco)}</span>
              <span class="${verdictTagClassReal(h.veredicto)}">${escHtml(etiquetaVeredicto(h.veredicto))}</span>
            </div>
            ${actualSub}
            <table class="poe-table">
              <thead>
                <tr>
                  <th>Estadística</th>
                  <th class="ta-r">Cambio</th>
                  <th class="ta-r">Después</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        `;
      })
      .join("");
  }

  function renderAjustesPobReal() {
    if (!esTauri) return;
    const select = document.getElementById("setting-pob-build");
    const statusEl = document.getElementById("setting-pob-status");
    const builds = realEstadoPob?.builds ?? [];

    if (statusEl) {
      if (!realEstadoPob) {
        statusEl.textContent = "Comprobando instalación de PoB2…";
      } else if (!realEstadoPob.instalado) {
        statusEl.textContent = "PoB2 no detectado (es opcional): los items se comparan con tu equipo guardado";
      } else {
        const n = builds.length;
        statusEl.textContent = `Path of Building PoE2 detectado · ${n} ${n === 1 ? "build" : "builds"}`;
      }
    }

    if (select) {
      const faltaActual = Boolean(realBuildPob) && !builds.some((b) => b.ruta === realBuildPob);
      const opts = [
        `<option value="">Ninguna</option>`,
        ...(faltaActual ? [`<option value="${escHtml(realBuildPob)}">${escHtml(nombreBuildDesdeRuta(realBuildPob))}</option>`] : []),
        ...builds.map((b) => `<option value="${escHtml(b.ruta)}">${escHtml(b.nombre)}</option>`),
      ];
      select.innerHTML = opts.join("");
      select.value = realBuildPob || "";
    }

    const nombreVisible = realInfoBuild?.nombre || nombreBuildDesdeRuta(realBuildPob, builds) || "Ninguna";
    const pobNote = document.getElementById("pob-build-note");
    if (pobNote) pobNote.textContent = nombreVisible;
    document.querySelectorAll("[data-bind-pob-build]").forEach((el) => {
      el.textContent = nombreVisible;
    });

    if (realInfoBuild?.ascendencia || realInfoBuild?.clase) {
      aplicarFondoClase(realInfoBuild.ascendencia || realInfoBuild.clase);
    }
  }

  // Cabecera de Inicio con datos reales: cuenta (Patrimonio) y clase/nivel de la build activa de PoB2.
  // La zona necesitaría leer Client.txt, que aún no se hace: se oculta en lugar de inventarla.
  function renderCharBannerReal() {
    if (!esTauri) return;
    document.getElementById("char-demo-tag")?.remove();
    const cuenta = String(realStash?.cuentaPoe || "").trim();
    const nombre = cuenta.replace(/#\d+$/, "") || "Exiliado";
    const titulo = document.getElementById("heading-inicio");
    if (titulo) titulo.textContent = nombre;
    const iniciales = document.getElementById("char-initials");
    if (iniciales) iniciales.textContent = nombre.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "?";
    void aplicarRetratoClase(realInfoBuild?.ascendencia || realInfoBuild?.clase || "");
    const claseTag = document.getElementById("char-class-tag");
    if (claseTag) {
      const clase = realInfoBuild?.ascendencia || realInfoBuild?.clase || "";
      const nivel = realInfoBuild?.nivel ? `Nivel ${realInfoBuild.nivel}` : "";
      const texto = [clase, nivel].filter(Boolean).join(" · ");
      claseTag.textContent = texto;
      claseTag.hidden = !texto;
    }
    const fuente = document.getElementById("char-source");
    if (fuente) {
      fuente.innerHTML = cuenta
        ? `Cuenta: <strong>${escHtml(cuenta)}</strong>`
        : `Cuenta: <strong>sin indicar</strong> (ponla en Patrimonio)`;
    }
  }

  // Avatar: retrato de la ascendencia (o de la clase) recortado de la lámina background-<clase>.webp.
  // Coordenadas sacadas de TreeData/1_0/tree.lua → src/datos-retratos-clase.json [lámina, x, y, lado, ancho, alto, caraX, caraY].
  let retratoActual = "";
  function aplicarRetratoClase(nombre) {
    const emblema = document.querySelector(".char-emblem");
    if (!emblema || nombre === retratoActual) return;
    retratoActual = nombre;
    const celda = retratosClase[nombre];
    const quitar = () => {
      emblema.classList.remove("con-retrato");
      emblema.style.removeProperty("background-image");
      emblema.removeAttribute("title");
    };
    if (!celda) return quitar();
    const [lamina, x, y, lado, ancho, alto, caraX = 0.48, caraY = 0.29] = celda;
    const url = urlArte(`background-${lamina}`);
    if (!url) return quitar();
    emblema.classList.add("con-retrato");
    // Encuadre tipo retrato: un 18 % del lado centrado en la cara (posición medida a mano en cada ilustración),
    // algo desplazado hacia abajo para que entren también los hombros.
    const px = emblema.clientWidth || 64;
    const zoom = 0.18;
    const k = px / (lado * zoom);
    const ox = x + lado * (caraX - zoom / 2);
    const oy = y + lado * (caraY - zoom * 0.4);
    emblema.style.backgroundImage = `url("${url}")`;
    emblema.style.backgroundSize = `${ancho * k}px ${alto * k}px`;
    emblema.style.backgroundPosition = `${-ox * k}px ${-oy * k}px`;
    emblema.title = nombre;
  }

  // «Sesión de hoy» real: tiempos desde Client.txt (desde la última apertura del juego) y beneficio estimado
  // como la diferencia de Patrimonio desde la primera lectura hecha durante la sesión.
  let sesionRust = null;
  function lecturaPatrimonioActual() {
    const hist = realStash?.historico ?? [];
    const ultima = hist[hist.length - 1];
    return realStash?.estado === "listo" && ultima ? ultima : null;
  }
  function fijarBaseSesion() {
    const inicio = sesionRust?.sesion?.inicio;
    const lectura = lecturaPatrimonioActual();
    if (!inicio || !lectura || !realStash?.ligaTrade) return;
    // Solo vale una lectura hecha después de abrir el juego.
    const inicioMs = new Date(inicio.replace(/\//g, "-").replace(" ", "T")).getTime();
    if (Date.parse(lectura.fecha) < inicioMs) return;
    const base = leerBase(localStorage);
    const nueva = actualizarBase(base, inicio, realStash.ligaTrade, lectura.total, lectura.fecha);
    if (nueva !== base) localStorage.setItem(CLAVE_BASE_SESION, JSON.stringify(nueva));
  }
  function renderSesionReal() {
    if (!esTauri) return;
    const $ = (id) => document.getElementById(id);
    $("home-session-demo-tag")?.remove();
    const resumen = sesionRust ? resumirSesion(sesionRust) : null;
    const nota = $("home-session-note");
    if (!resumen) {
      $("home-session-duration").textContent = "—";
      $("home-session-maps-share").hidden = true;
      $("home-session-bar").innerHTML = "";
      $("home-session-legend").innerHTML = "";
      $("home-session-profit").textContent = "—";
      $("home-session-rate").textContent = "—";
      if (nota) {
        nota.hidden = false;
        nota.textContent = sesionRust?.archivo ? "Aún no hay actividad en el registro del juego." : "No se encontró logs/Client.txt de Path of Exile 2.";
      }
      return;
    }
    $("home-session-title").textContent = resumen.enCurso ? "Sesión actual" : "Última sesión";
    const hInicio = new Date(resumen.inicioMs).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    $("home-session-label").textContent = `Duración · desde las ${hInicio}`;
    $("home-session-duration").textContent = formatearDuracion(resumen.totalS);
    const total = Math.max(1, resumen.totalS);
    const pct = (s) => Math.round((s / total) * 100);
    const share = $("home-session-maps-share");
    share.hidden = false;
    share.textContent = `${pct(resumen.porTipo.mapas)} % en mapas`;
    const tramos = [
      ["seg-maps", "Mapas", resumen.porTipo.mapas],
      ["seg-hideout", "Escondite", resumen.porTipo.escondite],
      ["seg-town", "Ciudad", resumen.porTipo.ciudad],
      ["seg-campaign", "Campaña y otros", resumen.porTipo.campana + resumen.porTipo.otros],
    ].filter(([, , seg], i) => i < 3 || seg >= 60);
    const bar = $("home-session-bar");
    bar.innerHTML = tramos
      .map(([cls, nombre, seg]) => `<span class="${cls}" style="width: ${(seg / total) * 100}%;" title="${nombre}: ${formatearDuracion(seg)} (${pct(seg)}%)"></span>`)
      .join("");
    bar.setAttribute("aria-label", "Distribución de tiempo: " + tramos.map(([, n, seg]) => `${pct(seg)}% ${n.toLowerCase()}`).join(", "));
    $("home-session-legend").innerHTML = tramos
      .map(([cls, nombre, seg]) => `<div class="legend-item">
        <div class="legend-head"><span class="legend-swatch ${cls}"></span><span>${nombre}</span></div>
        <div class="num" style="color: var(--text-strong); font-weight: 600;">${formatearDuracion(seg)}</div>
        <div class="c-muted num">${pct(seg)} %</div></div>`)
      .join("");

    const lectura = lecturaPatrimonioActual();
    const ben = calcularBeneficio(
      leerBase(localStorage),
      sesionRust.sesion.inicio,
      realStash?.ligaTrade || "",
      lectura?.total,
      lectura ? Date.parse(lectura.fecha) : Date.now(),
    );
    const profitEl = $("home-session-profit");
    const rateEl = $("home-session-rate");
    profitEl.removeAttribute("data-currency-text");
    rateEl.removeAttribute("data-currency-text");
    const signo = (v) => (v > 0 ? "+" : v < 0 ? "−" : "");
    if (ben.valor === null) {
      profitEl.textContent = "—";
      rateEl.textContent = "—";
    } else {
      profitEl.innerHTML = precioConIcono(`${signo(ben.valor)}${formatearEnPrimaria(Math.abs(ben.valor))}`);
      profitEl.className = `num ${ben.valor >= 0 ? "c-rare" : "c-bad"}`;
      rateEl.innerHTML = ben.porHora === null ? "—" : precioConIcono(`${signo(ben.porHora)}${formatearEnPrimaria(Math.abs(ben.porHora))}/h`);
    }
    if (nota) {
      nota.hidden = false;
      const muertes = resumen.muertes ? ` · ${resumen.muertes} ${resumen.muertes === 1 ? "muerte" : "muertes"}` : "";
      const base = ben.valor === null
        ? "Beneficio: pulsa «Actualizar» en Patrimonio al empezar y otra vez después; se compara el valor de tus pestañas públicas."
        : "Beneficio estimado: diferencia de Patrimonio (pestañas públicas) desde la primera lectura de esta sesión.";
      nota.textContent = `${resumen.mapas} ${resumen.mapas === 1 ? "mapa" : "mapas"}${muertes} · ${base}`;
    }
  }
  // «Mapas de la sesión» real: mapas distintos desde Client.txt; el beneficio medio solo si hay
  // beneficio de Patrimonio en esta sesión (no se sabe qué deja cada mapa por separado).
  function renderMapasSesionReal() {
    if (!esTauri) return;
    document.getElementById("home-maps-demo-tag")?.remove();
    const kpis = document.getElementById("home-map-kpis");
    const body = document.getElementById("home-maps-body");
    if (!kpis || !body) return;
    const resumen = sesionRust ? resumirSesion(sesionRust) : null;
    const mapas = sesionRust ? mapasDeSesion(sesionRust) : [];
    const n = mapas.length;
    const tEnMapas = mapas.reduce((a, m) => a + m.segundos, 0);
    const horas = resumen ? resumen.totalS / 3600 : 0;
    const muertes = mapas.reduce((a, m) => a + m.muertes, 0);
    const lectura = lecturaPatrimonioActual();
    const ben = resumen ? calcularBeneficio(leerBase(localStorage), sesionRust.sesion.inicio, realStash?.ligaTrade || "", lectura?.total, lectura ? Date.parse(lectura.fecha) : Date.now()) : { valor: null };
    const mmss = (seg) => `${Math.floor(seg / 60)}m ${String(Math.round(seg % 60)).padStart(2, "0")}s`;
    const celda = (label, valor, cls = "") => `<div class="home-kpi-cell"><div class="kpi-label">${label}</div><div class="home-kpi-val num ${cls}">${valor}</div></div>`;
    kpis.innerHTML = [
      celda("Completados", String(n)),
      celda("Mapas / hora", horas >= 0.1 ? fmtComma(n / horas, 1) : "—"),
      celda("Tiempo medio", n ? mmss(tEnMapas / n) : "—"),
      celda("Muertes", String(muertes), muertes ? "c-bad" : ""),
      celda("Benef. medio", ben.valor !== null && n ? precioConIcono(`${ben.valor >= 0 ? "+" : "−"}${formatearEnPrimaria(Math.abs(ben.valor) / n)}`) : "—", ben.valor !== null && ben.valor < 0 ? "c-bad" : "c-good"),
    ].join("");
    const thTier = document.getElementById("home-maps-th-tier");
    if (thTier) thTier.textContent = "Nivel";
    document.getElementById("home-maps-th-tablet")?.remove();
    const ultimos = mapas.slice(-3).reverse();
    body.innerHTML = ultimos.length
      ? ultimos.map((m) => `<tr>
          <td>${escHtml(m.nombre)}</td>
          <td class="num">${m.nivel}</td>
          <td class="ta-r num">${mmss(m.segundos)}</td>
          <td class="ta-c num ${m.muertes ? "c-bad" : ""}">${m.muertes}</td>
          <td class="ta-r c-muted">—</td>
        </tr>`).join("")
      : `<tr><td colspan="5" class="ta-c c-muted" style="padding: 12px;">${sesionRust?.archivo ? "Aún no has entrado en ningún mapa en esta sesión." : "No se encontró logs/Client.txt."}</td></tr>`;
  }

  async function refrescarSesion() {
    if (document.hidden) return;
    try {
      sesionRust = await invoke("sesion_actual");
    } catch {
      sesionRust = null;
    }
    fijarBaseSesion();
    renderSesionReal();
    renderMapasSesionReal();
    renderVistaMapasReal();
  }
  if (esTauri) {
    void refrescarSesion();
    setInterval(() => void refrescarSesion(), 60_000);
    document.addEventListener("visibilitychange", () => void refrescarSesion());
  }

  // Zona actual desde logs/Client.txt (solo lectura del final del registro, en Rust). Se consulta cada 5 s
  // mientras la ventana está visible; el texto sale en el idioma del juego.
  function tipoZona(area) {
    const a = String(area || "").toLowerCase();
    if (a.startsWith("hideout")) return "Escondite";
    if (a.includes("town")) return "Ciudad";
    if (a.startsWith("map")) return "Mapa";
    return "";
  }
  async function refrescarZona() {
    const tag = document.getElementById("char-zone-tag");
    if (!tag || document.hidden) return;
    try {
      const res = await invoke("zona_actual");
      const z = res?.zona;
      if (!z) {
        tag.hidden = false;
        tag.className = "tag tag-est";
        tag.textContent = res?.archivo ? "Zona: sin datos aún" : "Zona: Client.txt no encontrado";
        tag.title = res?.archivo || "Busca en las carpetas de instalación de PoE2 (Steam y cliente independiente)";
        return;
      }
      const tipo = tipoZona(z.area);
      const nivel = z.nivel && tipo !== "Escondite" && tipo !== "Ciudad" ? ` · Nv ${z.nivel}` : "";
      tag.hidden = false;
      tag.className = tipo === "Escondite" || tipo === "Ciudad" ? "tag tag-good" : "tag";
      tag.innerHTML = `<span class="status-dot ${tipo === "Escondite" || tipo === "Ciudad" ? "dot-ok" : "dot-warn"}" aria-hidden="true"></span>Zona: ${escHtml(z.nombre)}${escHtml(nivel)}`;
      tag.title = `${tipo ? tipo + " · " : ""}desde ${z.hora} (Client.txt)`;
    } catch {
      tag.hidden = true;
    }
  }
  if (esTauri) {
    void refrescarZona();
    setInterval(() => void refrescarZona(), 5000);
    document.addEventListener("visibilitychange", () => void refrescarZona());
  }

  document.querySelectorAll("[data-compare-preset]").forEach((btn) => {
    btn.addEventListener("click", () => renderCompare(btn.dataset.comparePreset));
  });

  /* =======================================================================
     VISTA 3: CRAFTEO
     ======================================================================= */
  function renderCraftCurrency() {
    if (esTauri) return; // en la app, Crafteo lo pintan renderCrafteoReal y el planificador
    const preCount = document.getElementById("craft-pre-count");
    const sufCount = document.getElementById("craft-suf-count");
    const sufPips = document.getElementById("craft-suf-pips");
    const note = document.getElementById("craft-affix-note");
    const t7Row = document.getElementById("craft-t7-row");
    const toggleBtn = document.getElementById("btn-toggle-open-affix");

    preCount.textContent = "3/3";
    if (craftOpenAffix) {
      sufCount.textContent = "2/3";
      sufPips.innerHTML = '<span class="slot-pip is-filled"></span><span class="slot-pip is-filled"></span><span class="slot-pip"></span>';
      note.textContent = "Simulación con 1 sufijo libre (2/3): puedes aplicar Exalted Orb directamente sin arriesgar mods existentes.";
      t7Row.style.opacity = "0.4";
      toggleBtn.textContent = "Volver a estado actual (3/3)";
    } else {
      sufCount.textContent = "3/3";
      sufPips.innerHTML = '<span class="slot-pip is-filled"></span><span class="slot-pip is-filled"></span><span class="slot-pip is-filled"></span>';
      note.textContent = "Item completo (3/3): sin huecos libres para Exalted Orb. Requiere abrir hueco o usar Omen of Whittling + Chaos.";
      t7Row.style.opacity = "1";
      toggleBtn.textContent = "Simular 1 sufijo libre (3/3 → 2/3)";
    }

    const rows = [
      {
        icons: ["Exalted Orb"],
        name: "Exalted Orb",
        effect: craftOpenAffix ? "Añade 1 sufijo aleatorio al hueco libre" : "Bloqueado (3/3 afijos llenos · requiere hueco libre)",
        prob: craftOpenAffix ? '21,5% resistencia T1–T3 <span class="tag tag-est">estimado</span>' : '— <span class="c-muted">(0% en 3/3)</span>',
        risk: craftOpenAffix ? '<span class="c-good">Ninguno</span>' : '<span class="c-muted">No aplicable</span>',
        cost: "1 ex"
      },
      {
        icons: ["Chaos Orb"],
        name: "Chaos Orb",
        effect: "Elimina 1 mod aleatorio y añade 1 mod nuevo",
        prob: '9,4% mejorar sufijo <span class="tag tag-est">estimado</span>',
        risk: '<span class="c-bad">Alto (83% borrar T1–T3)</span>',
        cost: "4 ex"
      },
      {
        icons: ["Greater Essence of Haste"],
        name: "Greater Essence of Haste",
        effect: "Sobre base mágica: garantiza Velocidad de Ataque al subir a raro",
        prob: '100% Vel. Atq · 24% buen prefijo <span class="tag tag-est">estimado</span>',
        risk: '<span class="c-good">Bajo (requiere base nueva)</span>',
        cost: "18 ex"
      },
      {
        icons: ["Omen of Whittling", "Chaos Orb"],
        name: "Omen of Whittling + Chaos",
        effect: "Elimina siempre el mod de menor nivel (T7 Res. Frío) y añade otro",
        prob: '31,0% sufijo útil T1–T3 <span class="tag tag-est">estimado</span>',
        risk: '<span class="c-good">Muy bajo (protege T1–T3)</span>',
        cost: "0,93 div"
      },
      {
        icons: ["Omen of Dextral Erasure", "Orb of Annulment"],
        name: "Omen of Dextral Erasure + Annul",
        effect: "Elimina únicamente 1 sufijo aleatorio (1/3 quitar T7)",
        prob: '33,3% abrir hueco seguro',
        risk: '<span class="c-bad">Alto (66,7% borrar Vel. Atq o Rayo)</span>',
        cost: "0,68 div"
      }
    ];

    document.getElementById("craft-currency-body").innerHTML = rows
      .map((r) => {
        const iconsHtml = r.icons.map((ic) => icono(ic, 32)).join('<span class="icon-combo-plus">+</span>');
        return `
          <tr>
            <td class="c-currency" style="font-weight: 600;">
              <span class="item-cell">
                <span class="icon-combo">${iconsHtml}</span>
                <span>${escHtml(r.name)}</span>
              </span>
            </td>
            <td>${escHtml(r.effect)}</td>
            <td class="num">${r.prob}</td>
            <td>${r.risk}</td>
            <td class="ta-r num" style="color: var(--text-strong);">${precioConIcono(r.cost, 16)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function renderCraftPlanner() {
    if (esTauri) return; // en la app, Crafteo lo pintan renderCrafteoReal y el planificador
    const goals = Array.from(document.querySelectorAll("#craft-goal-chips .chip[aria-pressed='true']")).map((c) => c.dataset.goal);
    const count = Math.max(1, goals.length);

    const costTable = {
      1: { exp: 0.6, low: 0.3, high: 1.0, buy: 1.2 },
      2: { exp: 1.4, low: 0.9, high: 2.2, buy: 2.0 },
      3: { exp: 2.4, low: 1.6, high: 3.5, buy: 3.1 },
      4: { exp: 4.8, low: 3.1, high: 7.4, buy: 3.9 }
    };
    const c = costTable[count];
    const diff = c.buy - c.exp;

    document.getElementById("craft-expected-cost").innerHTML = precioConIcono(`${fmtComma(c.exp)} div`, 18);
    document.getElementById("craft-cost-range").innerHTML = precioConIcono(`${fmtComma(c.low)} – ${fmtComma(c.high)} div`, 16);
    document.getElementById("craft-buy-cost").innerHTML = precioConIcono(`${fmtComma(c.buy)} div`, 18);

    const deltaEl = document.getElementById("craft-delta-cost");
    if (diff >= 0) {
      deltaEl.innerHTML = precioConIcono(`Ahorro de ~${fmtComma(diff)} div`, 16);
      deltaEl.className = "c-good num";
      document.getElementById("craft-verdict-note").textContent =
        "Con los objetivos elegidos compensa craftear paso a paso. Pesos de afijos marcados como «estimado».";
    } else {
      deltaEl.innerHTML = precioConIcono(`Más caro por ~${fmtComma(Math.abs(diff))} div`, 16);
      deltaEl.className = "c-bad num";
      document.getElementById("craft-verdict-note").textContent =
        "Con 4 mods estrictos la varianza dispara el coste: sale mejor comprarlo hecho por ~3,9 div en el trade.";
    }

    const steps = [
      "Parte de una base mágica Vaal Mitts ilvl 79+ con T1–T2 Escudo de Energía (Transmutation + Augmentation).",
      "Aplica Greater Essence of Haste → sube a raro garantizando Velocidad de Ataque sin perder el prefijo.",
      "Si sale un afijo de bajo tier (T6–T8) usa Omen of Whittling + Chaos Orb; si sale buen roll, rellena con Exalted Orb (hasta 2 veces).",
      count >= 4
        ? "Para forzar un 4.º mod (Vida T1–T2) sería necesario encadenar Omen of Sinistral Erasure; valora parar y vender el resultado intermedio."
        : "Detente en cuanto consigas 1 resistencia T2+ útil o vende la pieza intermedia por 1,5–2,0 div para recuperar inversión."
    ];

    document.getElementById("craft-steps-list").innerHTML = steps
      .map((s, idx) => `<li class="step-item"><span class="step-num">${idx + 1}</span><span>${escHtml(s)}</span></li>`)
      .join("");
  }

  document.getElementById("btn-toggle-open-affix").addEventListener("click", () => {
    if (esTauri) return;
    craftOpenAffix = !craftOpenAffix;
    renderCraftCurrency();
  });

  function renderPipsCraft(ocupados, max) {
    if (max <= 0) return '<span class="c-muted">—</span>';
    let html = "";
    for (let i = 0; i < max; i++) {
      html += `<span class="slot-pip${i < ocupados ? " is-filled" : ""}"></span>`;
    }
    return html;
  }

  function iconoMonedaCraft(nombre, tamano = 28) {
    if (!nombre) return "";
    const url = urlIconoPermitida(
      controladorReal?.obtenerIcono({ rareza: "Currency", nombre, base: nombre }) || ICONOS[nombre]
    );
    if (!url) {
      return `<span class="item-slot is-empty" style="width:${tamano}px;height:${tamano}px" title="${escHtml(nombre)}"></span>`;
    }
    const imgSize = Math.max(12, tamano - 8);
    return `<span class="item-slot" style="width:${tamano}px;height:${tamano}px"><img src="${escHtml(url)}" alt="${escHtml(nombre)}" loading="lazy" width="${imgSize}" height="${imgSize}"></span>`;
  }

  function efectoMetodoCraft(f) {
    if (f.nota && f.prob <= 0) return f.nota;
    switch (f.metodo) {
      case "exalted":
        return "Añade 1 modificador aleatorio a un hueco libre";
      case "chaos":
        return "Quita 1 mod explícito no fracturado al azar y añade 1 nuevo";
      case "regal":
        return "Convierte el item mágico en raro y añade 1 modificador";
      case "augmentation":
        return "Añade 1 modificador al hueco libre del item mágico";
      case "transmutation":
        return "Convierte la base normal en mágica con 1 modificador";
      case "alchemy":
        return "Convierte la base normal en rara con 4 modificadores";
      case "essence":
        return f.aplicable
          ? `Garantiza el mod objetivo (T${f.tierEsencia ?? 1}) sobre este item${esEsenciaDeRaro(f.nombre) ? " y quita otro al azar" : ""}`
          : `Garantiza T${f.tierEsencia ?? 1} sobre un item ${esEsenciaDeRaro(f.nombre) ? "raro" : "mágico"}`;
      default:
        return "";
    }
  }

  function renderCrafteoReal() {
    if (!esTauri) return;

    if (!basesPedidas && selectorBase && controladorReal) {
      basesPedidas = true;
      Promise.all([controladorReal.listarBases(), controladorReal.versionBases()]).then(([bases, version]) => selectorBase.cargar(bases, version)).catch((e) => {
        basesPedidas = false;
        console.warn("No se pudieron cargar las bases:", e);
      });
    }

    const limpiar = document.getElementById("btn-limpiar-crafteo");
    if (limpiar) limpiar.hidden = !realCrafteo || realCrafteo.estado === "sin-item" || realCrafteo.estado === "sin-pob";

    const iconEl = document.getElementById("craft-item-icon");
    const titleEl = document.getElementById("craft-item-title");
    const noteEl = document.getElementById("craft-affix-note");
    const preCount = document.getElementById("craft-pre-count");
    const prePips = document.getElementById("craft-pre-pips");
    const sufCount = document.getElementById("craft-suf-count");
    const sufPips = document.getElementById("craft-suf-pips");
    const modsTitle = document.getElementById("craft-mods-title");
    const modsSub = document.getElementById("craft-mods-sub");
    const modsBody = document.getElementById("craft-mods-body");
    const currTitle = document.getElementById("craft-currency-title");
    const currTag = document.getElementById("craft-currency-est-tag");
    const controlsEl = document.getElementById("craft-real-controls");
    const currHead = document.getElementById("craft-currency-head");
    const currBody = document.getElementById("craft-currency-body");
    const estNoteEl = document.getElementById("craft-real-est-note");

    if (currHead) {
      currHead.innerHTML = `
        <tr>
          <th>Método</th>
          <th>Efecto</th>
          <th class="ta-r">Prob. por intento</th>
          <th class="ta-r">Intentos esperados</th>
          <th class="ta-r">Coste esperado</th>
        </tr>
      `;
    }
    if (currTag) currTag.textContent = "Estimado (mismo peso por mod)";
    if (estNoteEl) {
      estNoteEl.style.display = "block";
      estNoteEl.textContent = NOTA_ESTIMACION;
    }

    const est = realCrafteo;
    const ponerEstadoSimple = (titulo, nota, cuerpoMods, cuerpoCurr, itemRef = null) => {
      if (iconEl) iconEl.innerHTML = iconoItemReal(itemRef, 48);
      if (titleEl) {
        titleEl.style.color = "var(--text-strong)";
        titleEl.textContent = titulo;
      }
      if (noteEl) noteEl.textContent = nota;
      if (preCount) preCount.textContent = "—";
      if (prePips) prePips.innerHTML = "";
      if (sufCount) sufCount.textContent = "—";
      if (sufPips) sufPips.innerHTML = "";
      if (modsTitle) modsTitle.textContent = "Mods actuales";
      if (modsSub) modsSub.textContent = "";
      if (modsBody) modsBody.innerHTML = `<tr><td colspan="5" class="ta-c c-muted" style="padding: 16px;">${cuerpoMods}</td></tr>`;
      if (controlsEl) {
        controlsEl.style.display = "none";
        controlsEl.innerHTML = "";
      }
      if (currTitle) currTitle.textContent = "Probabilidades por método";
      if (currBody) currBody.innerHTML = `<tr><td colspan="5" class="ta-c c-muted" style="padding: 16px;">${cuerpoCurr}</td></tr>`;
    };

    if (!est || est.estado === "sin-pob") {
      const msg = est
        ? "Para un item copiado instala Path of Building PoE2; o elige una base arriba."
        : "Comprobando instalación de Path of Building PoE2…";
      ponerEstadoSimple(
        est ? "Path of Building PoE2 no detectado" : "Cargando…",
        msg,
        escHtml(msg),
        escHtml(msg),
      );
      return;
    }

    if (est.estado === "sin-item") {
      ponerEstadoSimple(
        "Aún no has copiado ningún item",
        "Pasa el ratón por un objeto Normal, Mágico o Raro en Path of Exile 2 y pulsa " + teclaAnalizar() + ". También puedes elegir una base arriba.",
        'Pulsa <span class="kbd">' + teclaAnalizar() + '</span> sobre un item equipable en PoE2.',
        "Copia un item para simular probabilidades de crafteo.",
      );
      return;
    }

    const it = est.item;
    const tituloItem = it.base && it.base !== it.nombre ? `${it.nombre} — ${it.base}` : (it.nombre || it.base || "Item");
    const itemVisual = realCurrentItem?.texto === it.texto ? realCurrentItem : it;

    if (est.estado === "no-crafteable") {
      ponerEstadoSimple(
        tituloItem,
        "El laboratorio de crafteo solo aplica a items equipables de rareza Normal, Mágico o Raro.",
        "Los únicos, divisas, gemas, mapas y tablets no tienen pool de afijos crafteables.",
        "No aplicable a este tipo de objeto.",
        itemVisual,
      );
      return;
    }

    if (est.estado === "cargando") {
      const sp = '<span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Consultando pool de mods en PoB2…</span></span>';
      ponerEstadoSimple(tituloItem, "Leyendo pool de afijos y esencias aplicables…", sp, sp, itemVisual);
      return;
    }

    if (est.estado === "error") {
      ponerEstadoSimple(
        tituloItem,
        est.mensaje,
        `<span class="mejora-error-txt">${escHtml(est.mensaje)}</span>`,
        `<span class="mejora-error-txt">${escHtml(est.mensaje)}</span>`,
        itemVisual,
      );
      return;
    }

    // Estado: 'listo'
    const c = est.crafteo;
    const h = c.huecos;
    const ilvl = it.nivelItem ?? c.modsPob.nivelItem;
    const rarityVar = it.rareza === "Rare" ? "var(--rarity-rare)" : it.rareza === "Magic" ? "var(--rarity-magic)" : "var(--rarity-normal)";

    if (iconEl) iconEl.innerHTML = iconoItemReal(itemVisual, 48);
    if (titleEl) {
      titleEl.style.color = rarityVar;
      const meta = [c.modsPob.tipo, ilvl ? `ilvl ${ilvl}` : "", it.corrupto ? "Corrupto" : ""].filter(Boolean).join(" · ");
      titleEl.innerHTML = `${escHtml(tituloItem)} <span class="c-muted" style="font-family: var(--font-body); font-variant: normal;">(${escHtml(meta)})</span>`;
    }

    if (noteEl) {
      if (it.corrupto) {
        noteEl.textContent = "Item corrupto: no admite orbs ni esencias.";
      } else if (it.rareza === "Normal") {
        noteEl.textContent = "Base normal: admite Esencia directa, Transmutation o Alchemy.";
      } else if (it.rareza === "Magic") {
        const libres = h.prefijosLibres + h.sufijosLibres;
        noteEl.textContent = libres > 0
          ? "Item mágico con hueco libre: admite Orb of Augmentation, Regal Orb o Esencia."
          : "Item mágico completo (1/1 P · 1/1 S): admite Regal Orb o Esencia para subir a raro.";
      } else if (h.prefijosLibres === 0 && h.sufijosLibres === 0) {
        noteEl.textContent = "Item raro completo (3/3 P · 3/3 S): sin huecos para Exalted Orb; requiere Chaos Orb o abrir hueco.";
      } else {
        const partes = [];
        if (h.prefijosLibres > 0) partes.push(`${h.prefijosLibres} ${h.prefijosLibres === 1 ? "prefijo libre" : "prefijos libres"}`);
        if (h.sufijosLibres > 0) partes.push(`${h.sufijosLibres} ${h.sufijosLibres === 1 ? "sufijo libre" : "sufijos libres"}`);
        noteEl.textContent = `Huecos disponibles para Exalted Orb: ${partes.join(" y ")}.`;
      }
    }

    if (preCount) preCount.textContent = `${h.prefijosOcupados}/${h.maxPrefijos}`;
    if (prePips) prePips.innerHTML = renderPipsCraft(h.prefijosOcupados, h.maxPrefijos);
    if (sufCount) sufCount.textContent = `${h.sufijosOcupados}/${h.maxSufijos}`;
    if (sufPips) sufPips.innerHTML = renderPipsCraft(h.sufijosOcupados, h.maxSufijos);

    if (modsTitle) modsTitle.textContent = ilvl ? `Mods actuales y techo de ilvl ${ilvl}` : "Mods actuales";
    if (modsSub) {
      const tieneAvanzado = c.emparejados.some((e) => e.tierEstimado === false);
      modsSub.textContent = tieneAvanzado
        ? "Tiers de copia avanzada (Ctrl+Alt+C) combinados con rangos de PoB2"
        : "Tiers estimados a partir de los rangos de PoB2 (copia con Ctrl+Alt+C para ver el tier exacto del juego)";
    }

    if (modsBody) {
      if (c.emparejados.length === 0) {
        modsBody.innerHTML = '<tr><td colspan="5" class="ta-c c-muted" style="padding: 14px;">Este item no tiene modificadores explícitos.</td></tr>';
      } else {
        modsBody.innerHTML = c.emparejados
          .map((e) => {
            const tipoTxt = e.afijo === "prefix" ? "Prefijo" : e.afijo === "suffix" ? "Sufijo" : "—";
            const fractTag = e.mod.tipo === "fractured" ? ' <span class="tag tag-warn">Fracturado</span>' : "";
            const tierCls = e.tier === 1 ? "tier-badge tier-1" : (e.totalTiers && e.tier >= Math.max(5, e.totalTiers - 1)) ? "tier-badge tier-low" : "tier-badge";
            const estCls = e.tierEstimado ? " is-est" : "";
            const title = tituloTierEstimado(e);
            const tierHtml = e.tier !== undefined
              ? `<span class="${tierCls}${estCls}"${title ? ` title="${escHtml(title)}"` : ""}>T${e.tier}</span>`
              : '<span class="c-muted">—</span>';
            const rangoTxt = formatearRangos(e.rangos) || "—";
            const posiblesHtml = e.totalTiers
              ? `T1–T${e.totalTiers}${e.tier === 1 ? ' <span class="c-good">(máximo)</span>' : ""}`
              : '<span class="c-muted">No encontrado en el pool</span>';
            return `
              <tr>
                <td class="c-muted">${tipoTxt}</td>
                <td class="c-mod">${escHtml(e.mod.texto)}${fractTag}</td>
                <td>${tierHtml}</td>
                <td class="num">${escHtml(rangoTxt)}</td>
                <td class="c-muted">${posiblesHtml}</td>
              </tr>
            `;
          })
          .join("");
      }
    }

    const grupos = gruposDisponibles(c);
    if (currTitle) currTitle.textContent = "Probabilidad y coste esperado por método";

    if (grupos.length === 0) {
      if (controlsEl) {
        controlsEl.style.display = "none";
        controlsEl.innerHTML = "";
      }
      if (currBody) {
        currBody.innerHTML = '<tr><td colspan="5" class="ta-c c-muted" style="padding: 14px;">No hay mods disponibles en el pool para este item.</td></tr>';
      }
      return;
    }

    const elegido = grupos.find((g) => g.grupo === realCraftGrupo) ?? grupos[0];
    realCraftGrupo = elegido.grupo;
    const tierMin = Math.min(Math.max(1, realCraftTierMin), elegido.totalTiers);
    realCraftTierMin = tierMin;

    if (controlsEl) {
      const prefijos = grupos.filter((g) => g.tipo === "Prefix");
      const sufijos = grupos.filter((g) => g.tipo === "Suffix");
      const optsGrupo = [
        prefijos.length
          ? `<optgroup label="Prefijos">${prefijos.map((g) => `<option value="${escHtml(g.grupo)}" ${g.grupo === elegido.grupo ? "selected" : ""}>${escHtml(g.etiqueta)}</option>`).join("")}</optgroup>`
          : "",
        sufijos.length
          ? `<optgroup label="Sufijos">${sufijos.map((g) => `<option value="${escHtml(g.grupo)}" ${g.grupo === elegido.grupo ? "selected" : ""}>${escHtml(g.etiqueta)}</option>`).join("")}</optgroup>`
          : "",
      ].join("");
      const optsTier = elegido.tiers
        .map((t) => {
          const label = t.tier === 1
            ? `T1${t.rangoTexto ? ` (${t.rangoTexto})` : ""}`
            : `T1–T${t.tier}${t.rangoTexto ? ` (${t.rangoTexto})` : ""}`;
          return `<option value="${t.tier}" ${t.tier === tierMin ? "selected" : ""}>${escHtml(label)}</option>`;
        })
        .join("");

      controlsEl.style.display = "grid";
      controlsEl.innerHTML = `
        <label class="craft-control-field">
          <span>Mod objetivo</span>
          <select id="craft-real-grupo">${optsGrupo}</select>
        </label>
        <label class="craft-control-field">
          <span>Tier mínimo</span>
          <select id="craft-real-tier">${optsTier}</select>
        </label>
      `;

      document.getElementById("craft-real-grupo")?.addEventListener("change", (ev) => {
        realCraftGrupo = ev.target.value;
        const g = grupos.find((x) => x.grupo === realCraftGrupo);
        if (g) realCraftTierMin = Math.min(realCraftTierMin, g.totalTiers);
        renderCrafteoReal();
      });
      document.getElementById("craft-real-tier")?.addEventListener("change", (ev) => {
        realCraftTierMin = Math.max(1, Number(ev.target.value) || 1);
        renderCrafteoReal();
      });
    }

    if (currBody) {
      if (it.corrupto) {
        currBody.innerHTML = '<tr><td colspan="5" class="ta-c c-bad" style="padding: 14px;">Item corrupto: no admite crafteo.</td></tr>';
        return;
      }
      const probs = probabilidades(c, { grupo: elegido.grupo, tierMinimo: tierMin, tipo: elegido.tipo });
      const filas = metodosVisiblesParaRareza(evaluarCostes(probs, controladorReal?.obtenerNinja()), it.rareza);
      if (filas.length === 0) {
        currBody.innerHTML = '<tr><td colspan="5" class="ta-c c-muted" style="padding: 14px;">No hay esencia directa para este mod en una base normal; usa Orb of Transmutation o Orb of Alchemy.</td></tr>';
        return;
      }
      currBody.innerHTML = filas
        .map((f) => {
          const costeHtml = f.costeTexto
            ? precioConIcono(f.costeTexto, 16)
            : '<span class="c-muted">—</span>';
          const probCls = f.prob > 0 ? "c-mod" : "c-muted";
          const rowStyle = f.prob <= 0 ? ' style="opacity: 0.62;"' : "";
          return `
            <tr${rowStyle}>
              <td class="c-currency" style="font-weight: 600;">
                <span class="item-cell">
                  ${iconoMonedaCraft(f.monedaNinja, 28)}
                  <span>${escHtml(f.nombre)}</span>
                </span>
              </td>
              <td class="c-muted">${escHtml(efectoMetodoCraft(f))}</td>
              <td class="ta-r num ${probCls}" style="font-weight: 600;">${escHtml(formatearProbabilidad(f.prob))}</td>
              <td class="ta-r num">${escHtml(formatearIntentos(f.intentos))}</td>
              <td class="ta-r num" style="color: var(--text-strong);">${costeHtml}</td>
            </tr>
          `;
        })
        .join("");
    }
  }

  document.querySelectorAll("#craft-goal-chips .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const pressed = chip.getAttribute("aria-pressed") === "true";
      const activeCount = document.querySelectorAll("#craft-goal-chips .chip[aria-pressed='true']").length;
      if (pressed && activeCount <= 1) return;
      chip.setAttribute("aria-pressed", String(!pressed));
      renderCraftPlanner();
    });
  });

  /* =======================================================================
     VISTA 4: STASH (GRÁFICO SVG INLINE Y CAPTURA F8)
     ======================================================================= */
  function renderStashChart() {
    const xStart = 60, xEnd = 735, yTop = 20, yBottom = 170, maxVal = 200;
    const stepX = (xEnd - xStart) / (STASH_HISTORY.length - 1);

    const coords = STASH_HISTORY.map((pt, i) => ({
      day: pt.day,
      val: pt.val,
      delta: i === 0 ? pt.val : pt.val - STASH_HISTORY[i - 1].val,
      x: xStart + i * stepX,
      y: yBottom - (pt.val / maxVal) * (yBottom - yTop)
    }));

    const polyStr = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaStr = `M ${coords[0].x.toFixed(1)},${yBottom} L ` +
      coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ") +
      ` L ${coords[coords.length - 1].x.toFixed(1)},${yBottom} Z`;

    document.getElementById("chart-line").setAttribute("points", polyStr);
    document.getElementById("chart-area").setAttribute("d", areaStr);

    const pointsG = document.getElementById("chart-points");
    const labelsG = document.getElementById("chart-xlabels");
    pointsG.innerHTML = "";
    labelsG.innerHTML = "";

    const readout = document.getElementById("chart-hover-readout");

    coords.forEach((p, idx) => {
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", p.x.toFixed(1));
      circle.setAttribute("cy", p.y.toFixed(1));
      circle.setAttribute("r", idx === coords.length - 1 ? "4.5" : "3.5");
      circle.setAttribute("fill", idx === coords.length - 1 ? "#FFFF77" : "#1A130C");
      circle.setAttribute("stroke", "#C8A86B");
      circle.setAttribute("stroke-width", "1.6");
      circle.style.cursor = "pointer";
      circle.addEventListener("mouseenter", () => {
        readout.textContent = `Día ${p.day} · ${fmtComma(p.val)} div (+${fmtComma(p.delta)} div)`;
      });
      pointsG.appendChild(circle);

      if (p.day === 1 || p.day % 2 === 0 || p.day === 14) {
        const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
        txt.setAttribute("x", p.x.toFixed(1));
        txt.setAttribute("y", "189");
        txt.textContent = "D" + p.day;
        labelsG.appendChild(txt);
      }
    });
  }

  function renderStashTabs() {
    document.getElementById("stash-tabs-body").innerHTML = STASH_TABS.map((t) => {
      const isNeg = t.delta.startsWith("-");
      return `
        <tr class="${t.id === selectedStashId ? "is-selected" : ""}" data-stash-id="${t.id}" style="cursor: pointer;">
          <td style="color: var(--text-strong); font-weight: 600;">${escHtml(t.name)}</td>
          <td class="c-muted">${escHtml(t.type)}</td>
          <td class="ta-r c-rare num" style="font-weight: 600;">${precioConIcono(`${fmtComma(t.value)} div`, 16)}</td>
          <td class="ta-r num ${isNeg ? "c-bad" : "c-good"}">${precioConIcono(t.delta, 16)}</td>
          <td class="ta-r c-muted">${escHtml(t.captured)}</td>
        </tr>
      `;
    }).join("");

    document.querySelectorAll("#stash-tabs-body tr").forEach((row) => {
      row.addEventListener("click", () => {
        selectedStashId = row.dataset.stashId;
        renderStashTabs();
      });
    });
  }

  function triggerStashCapture() {
    if (esTauri) return;
    const tab = STASH_TABS.find((t) => t.id === selectedStashId) || STASH_TABS[0];
    tab.captured = "hace unos segundos";
    renderStashTabs();
    showToast(`Pestaña «${tab.name}» (datos de ejemplo).`);
  }

  document.getElementById("btn-capture-stash").addEventListener("click", triggerStashCapture);

  function formatearFechaCortaStash(iso) {
    if (!iso || typeof iso !== "string") return "";
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    return `${m[3]}/${m[2]}`;
  }

  function formatearFechaLargaStash(iso) {
    if (!iso || typeof iso !== "string") return "";
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function divisaPrimariaActual() {
    return controladorReal?.obtenerNinja()?.divisas?.primaria || realStash?.valoracion?.divisaPrimaria || "divine";
  }

  function formatearEnPrimaria(valor) {
    const prim = divisaPrimariaActual();
    return `${redondear(valor)} ${abreviar(prim)}`;
  }

  function iconoMonedaTrade(divisaId, tamano = 16) {
    const mapa = iconosCargados();
    const entrada = mapa.get(divisaId);
    const url = urlIconoSegura(entrada?.url);
    if (url) {
      const alt = escHtml(entrada?.texto || divisaId);
      return `<img class="curr-ico" src="${escHtml(url)}" alt="${alt}" title="${alt}" loading="lazy" width="${tamano}" height="${tamano}">`;
    }
    if (DIVISA_NOMBRE[divisaId] || ICONOS[divisaId]) {
      return iconoDivisa(divisaId, tamano);
    }
    return "";
  }

  function precioListadoHtml(precio, tamano = 16) {
    const texto = `${redondear(precio.cantidad)} ${abreviar(precio.divisa)}`;
    const ico = iconoMonedaTrade(precio.divisa, tamano);
    if (ico) {
      return `<span class="price-inline"><span>${escHtml(texto)}</span>${ico}</span>`;
    }
    return escHtml(texto);
  }

  function iconoListadoStash(item, tamano = 32) {
    const url = urlIconoPermitida(item.icono) ||
      (item.nombre && ICONOS[item.nombre]) ||
      (item.base && ICONOS[item.base]);
    const alt = escHtml(item.nombre || item.base || "Item");
    if (!url) {
      return `<span class="item-slot is-empty" style="width:${tamano}px;height:${tamano}px" title="${alt}" aria-label="${alt}"></span>`;
    }
    const imgSize = Math.max(12, tamano - 8);
    return `<span class="item-slot" style="width:${tamano}px;height:${tamano}px"><img src="${escHtml(url)}" alt="${alt}" data-empty-title="${alt}" loading="lazy" width="${imgSize}" height="${imgSize}"></span>`;
  }

  function renderHomeWealthReal() {
    if (!esTauri) return;
    const totalEl = document.getElementById("home-wealth-total");
    const deltaEl = document.getElementById("home-wealth-delta");
    const subEl = document.getElementById("home-wealth-sub");
    const chartBox = document.getElementById("home-wealth-chart-box");
    if (!totalEl || !deltaEl || !subEl || !chartBox) return;

    const historico = realStash?.historico ?? [];
    const ligaTrade = realStash?.ligaTrade || "";

    if (historico.length === 0) {
      totalEl.textContent = "—";
      deltaEl.className = "tag";
      deltaEl.textContent = "Sin lecturas";
      subEl.textContent = ligaTrade
        ? `Pestañas públicas (${ligaTrade}) · Pulsa «Actualizar» en Stash.`
        : "Abre Stash y pulsa «Actualizar» para valorar tus pestañas públicas.";
      chartBox.innerHTML = '<div class="empty-item-box" style="padding: 16px 8px;">El gráfico aparecerá tras tu primera actualización en Stash.</div>';
      return;
    }

    const ultimo = historico[historico.length - 1];
    totalEl.innerHTML = precioConIcono(formatearEnPrimaria(ultimo.total), 18);

    if (historico.length >= 2) {
      const anterior = historico[historico.length - 2];
      const diff = ultimo.total - anterior.total;
      const pct = anterior.total > 0 ? (diff / anterior.total) * 100 : null;
      const signo = diff > 0.005 ? "+" : diff < -0.005 ? "−" : "";
      const cls = diff > 0.005 ? "tag tag-good num" : diff < -0.005 ? "tag tag-bad num" : "tag num";
      const diffTxt = `${signo}${formatearEnPrimaria(Math.abs(diff))}`;
      const pctTxt = pct !== null ? ` (${formatearCambio(pct)})` : "";
      deltaEl.className = cls;
      deltaEl.innerHTML = precioConIcono(`${diffTxt}${pctTxt}`, 15);
    } else {
      deltaEl.className = "tag num";
      deltaEl.textContent = "1 día registrado";
    }

    const partesSub = [`Última lectura: ${formatearFechaLargaStash(ultimo.fecha)}`];
    if (ligaTrade) partesSub.push(ligaTrade);
    if (realStash?.valoracion) {
      const nTabs = realStash.valoracion.pestañas.length;
      partesSub.push(`${nTabs} ${nTabs === 1 ? "pestaña" : "pestañas"}`);
    }
    subEl.textContent = partesSub.join(" · ");

    const serie = serieHistoricoStash(historico);
    const prim = abreviar(divisaPrimariaActual());
    const etiqueta = `${historico.length} ${historico.length === 1 ? "día" : "días"} · ${redondear(ultimo.total)} ${prim}`;
    const spark = serie ? svgSparkline(serie, etiqueta, 320, 76) : "";
    const readout = historico.length >= 2
      ? `Histórico (${historico.length} días): ${redondear(historico[0].total)} → ${redondear(ultimo.total)} ${prim}`
      : `Registro del ${formatearFechaCortaStash(ultimo.fecha)}: ${redondear(ultimo.total)} ${prim}`;

    chartBox.innerHTML = `
      <div class="home-wealth-spark">${spark}</div>
      <div class="c-muted num" style="font-size: var(--fs-sm); text-align: right;">${escHtml(readout)}</div>
    `;
  }

  function renderStashReal() {
    if (!esTauri) return;
    const subView = document.getElementById("stash-view-sub");
    const totalEl = document.getElementById("stash-real-total");
    const secEl = document.getElementById("stash-real-secondary");
    const countEl = document.getElementById("stash-real-count");
    const statusEl = document.getElementById("stash-real-status");
    const inputEl = document.getElementById("stash-account-input");
    const btnEl = document.getElementById("btn-refresh-stash");
    const alertsEl = document.getElementById("stash-real-alerts");
    const fixedNoteEl = document.getElementById("stash-fixed-note");
    const chartReadoutEl = document.getElementById("stash-real-chart-readout");
    const sparkEl = document.getElementById("stash-real-spark");
    const datesEl = document.getElementById("stash-real-chart-dates");
    const tabsSubEl = document.getElementById("stash-real-tabs-sub");
    const tabsBodyEl = document.getElementById("stash-real-tabs-body");
    const itemsTitleEl = document.getElementById("stash-real-items-title");
    const itemsSubEl = document.getElementById("stash-real-items-sub");
    const itemsBodyEl = document.getElementById("stash-real-items-body");

    if (fixedNoteEl) fixedNoteEl.textContent = NOTA_STASH_PUBLICO;

    const st = realStash || {
      estado: "reposo",
      ligaTrade: "",
      cuentaPoe: "",
      historico: [],
    };
    const ligaTrade = st.ligaTrade || "Sin liga";
    if (subView) {
      subView.textContent = `Pestañas públicas del trade oficial · Liga ${ligaTrade}`;
    }

    if (inputEl && document.activeElement !== inputEl && inputEl.value !== (st.cuentaPoe || "")) {
      inputEl.value = st.cuentaPoe || "";
    }

    const leyendo = st.estado === "leyendo";
    if (btnEl) {
      btnEl.disabled = leyendo;
      if (leyendo) {
        const l = st.progreso?.leidos ?? 0;
        const t = st.progreso?.total ?? 0;
        const label = t > 0 ? `Leyendo ${l}/${t}…` : "Buscando listados…";
        btnEl.innerHTML = `<span class="trade-spinner" aria-hidden="true"></span><span>${escHtml(label)}</span>`;
      } else {
        btnEl.textContent = "Actualizar";
      }
    }
    if (inputEl) inputEl.disabled = leyendo;

    const divisas = controladorReal?.obtenerNinja()?.divisas;
    const historico = st.historico || [];
    const val = st.valoracion;
    const totalMostrar = val
      ? val.total
      : (historico.length > 0 ? historico[historico.length - 1].total : null);

    if (totalEl) {
      totalEl.innerHTML = totalMostrar !== null
        ? precioConIcono(formatearEnPrimaria(totalMostrar), 18)
        : "—";
    }

    if (secEl) {
      const tasaSec = divisas?.tasas?.get(divisas.secundaria);
      if (totalMostrar !== null && tasaSec && tasaSec > 0 && divisas.secundaria !== divisas.primaria) {
        secEl.innerHTML = precioConIcono(`≈ ${redondear(totalMostrar * tasaSec)} ${abreviar(divisas.secundaria)}`, 16);
      } else {
        secEl.textContent = "";
      }
    }

    if (countEl) {
      if (leyendo) {
        const l = st.progreso?.leidos ?? 0;
        const t = st.progreso?.total ?? 0;
        countEl.className = "tag tag-warn num";
        countEl.textContent = t > 0 ? `Leyendo ${l}/${t}…` : "Consultando trade…";
      } else if (val) {
        const nItems = val.items.length;
        const nTabs = val.pestañas.length;
        countEl.className = "tag tag-good num";
        countEl.textContent = `${nItems} ${nItems === 1 ? "item" : "items"} · ${nTabs} ${nTabs === 1 ? "pestaña" : "pestañas"}`;
      } else if (historico.length > 0) {
        countEl.className = "tag num";
        countEl.textContent = `Último histórico (${formatearFechaCortaStash(historico[historico.length - 1].fecha)})`;
      } else {
        countEl.className = "tag";
        countEl.textContent = "Sin lectura";
      }
    }

    if (statusEl) {
      if (leyendo) {
        const l = st.progreso?.leidos ?? 0;
        const t = st.progreso?.total ?? 0;
        statusEl.textContent = t > 0
          ? `Leyendo listados públicos en lotes de 10 (${l}/${t}) respetando los límites de GGG…`
          : `Consultando listados públicos de ${st.cuentaPoe} en ${ligaTrade}…`;
      } else if (val && st.actualizado) {
        const extraSinVal = val.sinValorar > 0
          ? ` · ${val.sinValorar} sin tasa de cambio conocida`
          : "";
        statusEl.textContent = `Actualizado a las ${st.actualizado} · ${st.cuentaPoe}${extraSinVal}`;
      } else if (historico.length > 0) {
        const ult = historico[historico.length - 1];
        statusEl.textContent = `Mostrando último total guardado (${formatearFechaLargaStash(ult.fecha)}). Pulsa «Actualizar» para ver el desglose por pestaña.`;
      } else {
        statusEl.textContent = "Introduce tu cuenta (Nombre#1234) y pulsa «Actualizar». No se realizan consultas automáticas.";
      }
    }

    if (alertsEl) {
      const avisos = [];
      if (st.error) {
        avisos.push(`<div class="stash-alert is-error">${escHtml(st.error)}</div>`);
      }
      if (st.avisoLimite) {
        avisos.push(`<div class="stash-alert is-warn">${escHtml(st.avisoLimite)}</div>`);
      }
      if (avisos.length > 0) {
        alertsEl.hidden = false;
        alertsEl.innerHTML = avisos.join("");
      } else {
        alertsEl.hidden = true;
        alertsEl.innerHTML = "";
      }
    }

    // Gráfico del histórico con grafico.ts (svgSparkline)
    if (sparkEl && chartReadoutEl && datesEl) {
      const serie = serieHistoricoStash(historico);
      if (!serie) {
        chartReadoutEl.textContent = "Sin histórico en esta liga";
        sparkEl.innerHTML = '<div class="empty-item-box">Pulsa «Actualizar» para registrar el primer punto del histórico.</div>';
        datesEl.innerHTML = "";
      } else {
        const primero = historico[0];
        const ultimo = historico[historico.length - 1];
        const primAbr = abreviar(divisaPrimariaActual());
        const cambioTxt = historico.length >= 2 ? ` (${formatearCambio(serie.cambio)})` : "";
        chartReadoutEl.textContent = historico.length >= 2
          ? `${historico.length} días · ${redondear(primero.total)} → ${redondear(ultimo.total)} ${primAbr}${cambioTxt}`
          : `${formatearFechaLargaStash(ultimo.fecha)} · ${redondear(ultimo.total)} ${primAbr}`;
        sparkEl.innerHTML = svgSparkline(serie, chartReadoutEl.textContent, 720, 112);

        if (historico.length === 1) {
          datesEl.innerHTML = `<span>${escHtml(formatearFechaCortaStash(ultimo.fecha))}</span><span>${escHtml(redondear(ultimo.total))} ${escHtml(primAbr)}</span>`;
        } else {
          const medio = historico.length >= 3 ? historico[Math.floor(historico.length / 2)] : null;
          datesEl.innerHTML = [
            `<span>${escHtml(formatearFechaCortaStash(primero.fecha))}</span>`,
            medio ? `<span>${escHtml(formatearFechaCortaStash(medio.fecha))}</span>` : "",
            `<span>${escHtml(formatearFechaCortaStash(ultimo.fecha))}</span>`,
          ].join("");
        }
      }
    }

    // Tabla por pestaña y lista de items de la pestaña seleccionada
    if (!tabsBodyEl || !itemsBodyEl) return;

    if (!val) {
      if (tabsSubEl) tabsSubEl.textContent = "Pulsa «Actualizar» para leer tus pestañas";
      tabsBodyEl.innerHTML = '<tr><td colspan="3" class="ta-c c-muted" style="padding: 18px;">Aún no has actualizado tu stash en esta sesión.</td></tr>';
      if (itemsTitleEl) itemsTitleEl.textContent = "Items de la pestaña";
      if (itemsSubEl) itemsSubEl.textContent = "";
      itemsBodyEl.innerHTML = '<tr><td colspan="3" class="ta-c c-muted" style="padding: 18px;">Aquí aparecerán los items de la pestaña seleccionada.</td></tr>';
      return;
    }

    if (val.pestañas.length === 0) {
      if (tabsSubEl) tabsSubEl.textContent = "0 listados con precio";
      tabsBodyEl.innerHTML = `<tr><td colspan="3" class="ta-c c-muted" style="padding: 18px;">No se encontraron items con precio en pestañas públicas para «${escHtml(st.cuentaPoe)}» en ${escHtml(ligaTrade)}.</td></tr>`;
      if (itemsTitleEl) itemsTitleEl.textContent = "Items de la pestaña";
      if (itemsSubEl) itemsSubEl.textContent = "";
      itemsBodyEl.innerHTML = '<tr><td colspan="3" class="ta-c c-muted" style="padding: 18px;">Sin items que mostrar.</td></tr>';
      return;
    }

    if (!val.pestañas.some((p) => p.nombre === selectedRealStashTab)) {
      selectedRealStashTab = val.pestañas[0].nombre;
    }

    if (tabsSubEl) {
      tabsSubEl.textContent = `${val.pestañas.length} ${val.pestañas.length === 1 ? "pestaña" : "pestañas"} · ordenadas por valor`;
    }

    tabsBodyEl.innerHTML = val.pestañas
      .map((p, idx) => {
        const activa = p.nombre === selectedRealStashTab;
        const valorHtml = p.valor > 0
          ? precioConIcono(formatearEnPrimaria(p.valor), 16)
          : '<span class="c-muted">—</span>';
        return `
          <tr class="${activa ? "is-selected" : ""}" data-real-stash-idx="${idx}" style="cursor: pointer;">
            <td style="color: var(--text-strong); font-weight: 600;">${escHtml(p.nombre)}</td>
            <td class="ta-r num c-muted">${p.items.length}</td>
            <td class="ta-r num c-rare" style="font-weight: 600;">${valorHtml}</td>
          </tr>
        `;
      })
      .join("");

    tabsBodyEl.querySelectorAll("tr[data-real-stash-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = Number(row.dataset.realStashIdx);
        const tab = val.pestañas[idx];
        if (tab) {
          selectedRealStashTab = tab.nombre;
          renderStashReal();
        }
      });
    });

    const pestanaActiva = val.pestañas.find((p) => p.nombre === selectedRealStashTab) || val.pestañas[0];
    if (itemsTitleEl) itemsTitleEl.textContent = `Pestaña: ${pestanaActiva.nombre}`;
    if (itemsSubEl) {
      const n = pestanaActiva.items.length;
      itemsSubEl.textContent = `${n} ${n === 1 ? "item" : "items"} · ${formatearEnPrimaria(pestanaActiva.valor)}`;
    }

    itemsBodyEl.innerHTML = pestanaActiva.items
      .map((it) => {
        const rCls = it.rareza ? rarityColorClass(it.rareza) : "";
        const baseVisible = it.base && it.base !== it.nombre
          ? `<div class="stash-item-base">${escHtml(it.base)}</div>`
          : "";
        const edad = it.indexado ? haceCuanto(it.indexado) : "";
        const edadTexto = edad === "ahora" ? "ahora" : `hace ${edad}`;
        const subPrecio = it.cantidad > 1 && it.valorPrimaria !== undefined
          ? `<div class="stash-item-base num">Total: ${escHtml(formatearEnPrimaria(it.valorPrimaria))}</div>`
          : (edad && edad !== "—" ? `<div class="stash-item-base num">${escHtml(edadTexto)}</div>` : "");
        return `
          <tr>
            <td>
              <span class="item-cell">
                ${iconoListadoStash(it, 32)}
                <span style="min-width: 0;">
                  <div class="stash-item-name ${rCls}">${escHtml(it.nombre)}</div>
                  ${baseVisible}
                </span>
              </span>
            </td>
            <td class="ta-r num">${it.cantidad}</td>
            <td class="ta-r num c-rare" style="font-weight: 600;">
              ${precioListadoHtml(it.precio, 16)}
              ${subPrecio}
            </td>
          </tr>
        `;
      })
      .join("");
  }

  document.getElementById("stash-account-input")?.addEventListener("change", (e) => {
    if (!esTauri) return;
    controladorReal?.guardarCuentaPoe(e.target.value);
  });

  document.getElementById("stash-account-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!esTauri) return;
    const input = document.getElementById("stash-account-input");
    void controladorReal?.actualizarStash(input ? input.value : undefined);
  });

  /* =======================================================================
     VISTA 5: MAPAS (CHEQUEO REAL DE WAYSTONES / TABLETS + REGISTRO DE EJEMPLO)
     ======================================================================= */
  function actualizarMapasPeligroUi(nuevosIds) {
    mapasPeligroActual = nuevosIds;
    if (esTauri && controladorReal) {
      controladorReal.guardarMapasPeligro(nuevosIds);
    } else {
      guardarMapasPeligroOverlay(nuevosIds);
      renderChequeoMapa();
      renderAjustesMapas();
    }
  }

  function renderChecklistMapas(containerId, countId) {
    const container = document.getElementById(containerId);
    const countEl = document.getElementById(countId);
    if (!container) return;
    const lista = patronesEvitables();
    const activos = new Set(mapasPeligroActual);
    if (countEl) countEl.textContent = `${activos.size}/${lista.length} activos`;

    container.innerHTML = lista
      .map((p) => {
        const checked = activos.has(p.id);
        return `
          <label class="mapas-evitar-item${checked ? " is-checked" : ""}">
            <span class="mapas-evitar-izq">
              <input type="checkbox" data-mapa-peligro-id="${escHtml(p.id)}" ${checked ? "checked" : ""}>
              <span>${escHtml(p.etiqueta)}</span>
            </span>
            <span class="mapas-evitar-cat">${escHtml(p.categoria)}</span>
          </label>
        `;
      })
      .join("");

    container.querySelectorAll("input[data-mapa-peligro-id]").forEach((input) => {
      input.addEventListener("change", (e) => {
        const id = e.target.dataset.mapaPeligroId;
        const set = new Set(mapasPeligroActual);
        if (e.target.checked) set.add(id);
        else set.delete(id);
        actualizarMapasPeligroUi([...set]);
      });
    });
  }

  function renderAjustesMapas() {
    renderChecklistMapas("mapas-evitar-list", "mapas-evitar-count");
    renderChecklistMapas("ajustes-mapas-list", "ajustes-mapas-count");
  }

  function renderChequeoMapa() {
    const bodyEl = document.getElementById("mapas-check-body");
    const verdictEl = document.getElementById("mapas-check-verdict");
    const titleEl = document.getElementById("mapas-check-title");
    if (!bodyEl || !verdictEl) return;

    let itemMapa = null;
    let horaMapa = "";
    let infoMapa = null;
    let evMapa = null;

    if (esTauri) {
      if (realMapa && realMapa.item && realMapa.mapa && realMapa.evaluacion) {
        itemMapa = realMapa.item;
        horaMapa = realMapa.hora || "";
        infoMapa = realMapa.mapa;
        evMapa = realMapa.evaluacion;
      }
    } else if (demoWaystoneItem) {
      itemMapa = demoWaystoneItem;
      infoMapa = leerMapa(demoWaystoneItem);
      evMapa = evaluarMapa(infoMapa, PATRONES_MAPA_DEFECTO, mapasPeligroActual);
    }

    if (!itemMapa || !infoMapa || !evMapa) {
      if (titleEl) titleEl.textContent = "Último waystone / tablet copiado";
      verdictEl.textContent = "Sin mapa";
      verdictEl.className = "tag";
      bodyEl.innerHTML = `
        <div class="empty-item-box" style="padding: 20px 14px;">
          <div style="color: var(--text-strong); font-weight: 600; margin-bottom: 4px;">Aún no has copiado ningún waystone ni tablet</div>
          <div>Pasa el ratón por un Waystone o Precursor Tablet en Path of Exile 2 y pulsa <span class="kbd">${teclaAnalizar()}</span> para evaluar sus mods aquí y en el overlay.</div>
        </div>
      `;
      return;
    }

    if (titleEl) {
      titleEl.textContent = infoMapa.tipo === "tablet" ? "Último tablet copiado" : "Último waystone copiado";
    }
    verdictEl.textContent = etiquetaVeredictoMapa(evMapa.veredicto);
    verdictEl.className = veredictoMapaTagCls(evMapa.veredicto);

    const rCss = rarezaACss(itemMapa.rareza);
    const baseVisible = itemMapa.base && itemMapa.base !== itemMapa.nombre ? itemMapa.base : "";
    const resumenPartes = [
      evMapa.peligros ? `${evMapa.peligros} ${evMapa.peligros === 1 ? "peligro" : "peligros"}` : "",
      evMapa.avisos ? `${evMapa.avisos} ${evMapa.avisos === 1 ? "aviso" : "avisos"}` : "",
      evMapa.buenos ? `${evMapa.buenos} ${evMapa.buenos === 1 ? "bueno" : "buenos"}` : "",
    ].filter(Boolean).join(" · ") || "Sin mods destacados";
    const metaExtras = [
      resumenPartes,
      itemMapa.corrupto ? "Corrupto" : "",
      itemMapa.sinIdentificar ? "Sin identificar" : "",
      horaMapa ? `Copiado a las ${horaMapa}` : "",
    ].filter(Boolean).join(" · ");

    const cifras = formatearPropiedadesMapa(infoMapa);
    const cifrasHtml = cifras.length
      ? `<div class="mapas-cifras-row num">${cifras.map((c) =>
          `<span class="mapas-cifra-pill"><span class="c-muted">${escHtml(c.etiqueta)}</span><strong>${escHtml(c.valor)}</strong></span>`
        ).join("")}</div>`
      : "";

    const modsHtml = evMapa.mods.length
      ? `<div class="mapas-mods-list">${evMapa.mods.map((m) => {
          const tag = m.patrones[0] ? `<span class="mapas-mod-tag">${escHtml(m.patrones[0].etiqueta)}</span>` : "";
          return `<div class="mapas-mod-item is-${m.nivel}"><span>${escHtml(m.texto)}</span>${tag}</div>`;
        }).join("")}</div>`
      : `<div class="empty-item-box" style="padding: 12px;">${itemMapa.sinIdentificar ? "Mapa sin identificar: identifícalo para revisar sus mods." : "Sin mods de mapa."}</div>`;

    bodyEl.innerHTML = `
      <div class="mapas-check-head">
        <div>
          <div class="mapas-check-name ${rarityColorClass(rCss)}">${escHtml(itemMapa.nombre || itemMapa.base || "Waystone")}</div>
          ${baseVisible ? `<div class="mapas-check-base">${escHtml(baseVisible)}</div>` : ""}
        </div>
        <div class="mapas-check-meta num">${escHtml(metaExtras)}</div>
      </div>
      ${cifrasHtml}
      ${modsHtml}
    `;
  }

  document.getElementById("btn-reset-mapas-vista")?.addEventListener("click", () => {
    actualizarMapasPeligroUi(idsPeligroPorDefecto());
    showToast("Mods de mapa a evitar restablecidos por defecto.");
  });

  document.getElementById("btn-reset-mapas-ajustes")?.addEventListener("click", () => {
    actualizarMapasPeligroUi(idsPeligroPorDefecto());
    showToast("Mods de mapa a evitar restablecidos por defecto.");
  });

  /* Vista Mapas con datos reales: Client.txt (mapas, tiempos, muertes) + Patrimonio (beneficio). */
  let filtroMapasReal = "all";
  function renderVistaMapasReal() {
    if (!esTauri) return;
    for (const id of ["mapas-demo-tag", "mapas-tabla-demo-tag"]) document.getElementById(id)?.remove();
    const resumen = sesionRust ? resumirSesion(sesionRust) : null;
    const mapas = sesionRust ? mapasDeSesion(sesionRust) : [];
    const lectura = lecturaPatrimonioActual();
    const ben = resumen
      ? calcularBeneficio(leerBase(localStorage), sesionRust.sesion.inicio, realStash?.ligaTrade || "", lectura?.total, lectura ? Date.parse(lectura.fecha) : Date.now())
      : { valor: null };
    const horas = resumen ? resumen.totalS / 3600 : 0;
    const mmss = (seg) => `${Math.floor(seg / 60)}m ${String(Math.round(seg % 60)).padStart(2, "0")}s`;
    const signo = (v) => `${v >= 0 ? "+" : "−"}${formatearEnPrimaria(Math.abs(v))}`;
    const fuente = document.getElementById("mapas-fuente");
    if (fuente) fuente.textContent = sesionRust?.archivo ? "Client.txt + Patrimonio" : "No se encontró logs/Client.txt";

    const kpis = document.getElementById("mapas-kpis");
    if (kpis) {
      const panel = (label, valor, cls, sub, estilo = "") =>
        `<div class="panel"><div class="kpi-label">${label}</div><div class="kpi-val num ${cls}" style="${estilo}">${valor}</div><div class="c-muted num" style="font-size: var(--fs-sm);">${sub}</div></div>`;
      const sinBen = "Fija «Mi cuenta» en Patrimonio para medirlo";
      const porHora = ben.valor !== null && horas >= 0.1 ? ben.valor / horas : null;
      const rapido = mapas.filter((m) => m.segundos >= 30).sort((a, b) => a.segundos - b.segundos)[0];
      kpis.innerHTML = [
        panel("Beneficio por hora", porHora !== null ? precioConIcono(`${signo(porHora)}/h`) : "—", porHora !== null && porHora < 0 ? "c-bad" : "c-good",
          porHora !== null ? `${mapas.length} mapas · ${fmtComma(horas, 1)} h de sesión` : sinBen),
        panel("Beneficio de la sesión", ben.valor !== null ? precioConIcono(signo(ben.valor)) : "—", ben.valor !== null && ben.valor < 0 ? "c-bad" : "c-rare",
          resumen ? `${formatearDuracion(resumen.totalS)} · ${resumen.muertes} muerte${resumen.muertes === 1 ? "" : "s"}${resumen.enCurso ? " · en curso" : ""}` : "Sin sesión en el registro"),
        panel("Mapa más rápido", rapido ? escHtml(rapido.nombre) : "—", "c-good",
          rapido ? `${mmss(rapido.segundos)} · nivel ${rapido.nivel}${rapido.muertes ? ` · ${rapido.muertes} muerte${rapido.muertes === 1 ? "" : "s"}` : ""}` : "Aún sin mapas en esta sesión",
          "font-size: var(--fs-md); margin-top: 8px;"),
      ].join("");
    }

    // En lugar de Tablets (el registro no las recoge), reparto del tiempo de la sesión por tipo de zona.
    const titulo = document.getElementById("mapas-reparto-titulo");
    if (titulo) titulo.textContent = "En qué se fue el tiempo de la sesión";
    const der = document.getElementById("mapas-reparto-derecha");
    if (der) der.innerHTML = `<span class="c-muted" style="font-family: var(--font-body); font-variant: normal; font-size: var(--fs-sm);">Según las zonas de Client.txt</span>`;
    const reparto = document.getElementById("mapas-reparto");
    if (reparto) {
      const tipos = [["mapas", "Mapas"], ["escondite", "Escondite"], ["ciudad", "Ciudades"], ["campana", "Campaña"], ["otros", "Otros"]];
      const total = resumen ? Math.max(1, resumen.totalS) : 1;
      const filas = resumen ? tipos.filter(([k]) => (resumen.porTipo[k] ?? 0) > 0) : [];
      const mayor = filas.length ? filas.reduce((a, b) => (resumen.porTipo[b[0]] > resumen.porTipo[a[0]] ? b : a))[0] : "";
      reparto.innerHTML = filas.length
        ? filas.map(([k, nombre]) => {
            const s = resumen.porTipo[k];
            return `<div class="tablet-card ${k === mayor ? "is-best" : ""}">
                <strong style="color: var(--text-strong);">${nombre}</strong>
                <div class="num" style="margin-top: 4px; font-weight: 600;">${escHtml(formatearDuracion(s))}</div>
                <div class="c-muted num">${Math.round((s / total) * 100)} % de la sesión</div>
              </div>`;
          }).join("")
        : `<div class="c-muted" style="padding: 8px 0;">Sin actividad registrada en esta sesión.</div>`;
    }

    const head = document.getElementById("maps-table-head");
    if (head) head.innerHTML = `<tr><th>Mapa</th><th>Nivel</th><th>Entrada</th><th class="ta-r">Tiempo</th><th class="ta-c">Muertes</th></tr>`;
    const filtros = document.getElementById("mapas-filtros");
    if (filtros) {
      const conMuertes = mapas.filter((m) => m.muertes > 0).length;
      const boton = (k, txt) => `<button type="button" class="${filtroMapasReal === k ? "is-active" : ""}" data-map-filter="${k}">${txt}</button>`;
      filtros.innerHTML = boton("all", `Todos (${mapas.length})`) + boton("limpios", `Sin muertes (${mapas.length - conMuertes})`) + boton("muertes", `Con muertes (${conMuertes})`);
    }
    const lista = mapas
      .filter((m) => (filtroMapasReal === "limpios" ? m.muertes === 0 : filtroMapasReal === "muertes" ? m.muertes > 0 : true))
      .reverse();
    const body = document.getElementById("maps-table-body");
    if (body) {
      body.innerHTML = lista.length
        ? lista.map((m) => `<tr>
            <td><strong style="color: var(--text-strong);">${escHtml(m.nombre)}</strong></td>
            <td><span class="tag num">${m.nivel}</span></td>
            <td class="c-muted num">${new Date(m.inicioMs).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</td>
            <td class="ta-r num">${mmss(m.segundos)}</td>
            <td class="ta-c num ${m.muertes ? "c-bad" : "c-muted"}">${m.muertes}</td>
          </tr>`).join("")
        : `<tr><td colspan="5" class="ta-c c-muted" style="padding: 12px;">${sesionRust?.archivo ? "Aún no has entrado en ningún mapa en esta sesión." : "No se encontró logs/Client.txt."}</td></tr>`;
    }
  }

  document.getElementById("mapas-filtros")?.addEventListener("click", (e) => {
    if (!esTauri || !(e.target instanceof Element)) return;
    const b = e.target.closest("[data-map-filter]");
    if (!b) return;
    filtroMapasReal = b.getAttribute("data-map-filter");
    renderVistaMapasReal();
  });

  function renderMaps(filterMode) {
    if (esTauri) { renderVistaMapasReal(); return; }
    const list = MAPS_LOG.filter((m) => {
      if (filterMode === "t16") return m.tier === "T16";
      if (filterMode === "breach") return m.tablet === "Breach";
      return true;
    });

    document.getElementById("maps-table-body").innerHTML = list
      .map((m) => {
        const netSign = m.net >= 0 ? "+" : "";
        const netCls = m.net >= 0 ? "c-good" : "c-bad";
        return `
          <tr>
            <td><span class="item-cell">${icono(m.map, 28)}<strong style="color: var(--text-strong);">${escHtml(m.map)}</strong></span></td>
            <td><span class="tag">${escHtml(m.tier)}</span></td>
            <td class="c-muted">${escHtml(m.tablet)}</td>
            <td class="ta-r num">${escHtml(m.time)}</td>
            <td class="ta-c num ${m.deaths > 0 ? "c-bad" : "c-muted"}">${m.deaths}</td>
            <td class="ta-r num c-currency">${precioConIcono(`${fmtComma(m.loot, 2)} div`, 16)}</td>
            <td class="ta-r num ${netCls}" style="font-weight: 600;">${precioConIcono(`${netSign}${fmtComma(m.net, 2)} div`, 16)}</td>
          </tr>
        `;
      })
      .join("");
  }

  document.querySelectorAll("[data-map-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (esTauri) return;
      document.querySelectorAll("[data-map-filter]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      renderMaps(btn.dataset.mapFilter);
    });
  });

  /* =======================================================================
     VISTA 6: HISTORIAL
     ======================================================================= */
  let historyVerdictFilter = "all";
  let historyTradeTimer = null;

  const HISTORY_TRADE_RESULTS = {
    doom_grip: {
      min: 2.0, max: 2.6, unit: "div", count: 19, conf: "Media", confCls: "tag tag-warn",
      reason: "19 anuncios comparables; se relajó 1 filtro: resistencia al frío."
    },
    sol_band: {
      min: 3.7, max: 4.5, unit: "div", count: 16, conf: "Alta", confCls: "tag tag-good",
      reason: "16 anuncios comparables con Vida T1, Daño de Rayo T1 y Res. Caos implícita."
    },
    whispering_edge: {
      min: 6.1, max: 7.3, unit: "div", count: 11, conf: "Media", confCls: "tag tag-warn",
      reason: "11 arcos Dualstring comparables (~350+ DPS, Vel. Ataque T1 y Crítico)."
    },
    dread_treads: {
      min: 30, max: 40, unit: "ex", count: 54, conf: "Alta", confCls: "tag tag-good",
      reason: "54 botas comparables con 20% Vel. Movimiento y doble resistencia."
    },
    mire_loop: {
      min: 1.1, max: 1.5, unit: "div", count: 28, conf: "Alta", confCls: "tag tag-good",
      reason: "28 anillos prismáticos comparables con Daño Elemental T2 y ES T2."
    },
    ingenuity: {
      min: 19.2, max: 22.0, unit: "div", count: 14, conf: "Alta", confCls: "tag tag-good",
      reason: "14 anuncios de Ingenuity con bonificación de anillos entre 66% y 70%."
    },
    lightning_arrow: {
      min: 2.6, max: 3.0, unit: "div", count: 37, conf: "Alta", confCls: "tag tag-good",
      reason: "37 gemas Lightning Arrow nivel 20, calidad 20% y 5 huecos."
    },
    omen_whittling: {
      min: 1.0, max: 1.1, unit: "div", count: 62, conf: "Alta", confCls: "tag tag-good",
      reason: "62 ofertas activas de Omen of Whittling en la liga actual."
    }
  };

  function renderPriceItemCard(item) {
    const card = document.querySelector("#view-precio .item-card");
    if (!card) return;
    const implicitHtml = item.implicit
      ? `<div class="c-mod" style="font-size: var(--fs-md); text-align: center;">${escHtml(item.implicit)}</div>
         <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>`
      : "";
    const modsHtml = item.mods
      .map((m) => {
        const tierCls = m.tier === 1 ? "tier-badge tier-1" : m.tier >= 6 ? "tier-badge tier-low" : "tier-badge";
        const meta = m.kind === "P" || m.kind === "S"
          ? `<span class="affix-kind" title="${m.kind === "P" ? "Prefijo" : "Sufijo"}">${m.kind}</span><span class="${tierCls}">T${m.tier}</span>`
          : "";
        return `<li class="mod-row"><span>${escHtml(m.text)}</span><span class="mod-meta">${meta}</span></li>`;
      })
      .join("");

    const arte = rarezaDeArte(item.rarity);
    card.dataset.arte = arte;
    card.innerHTML = `
      ${renderCabeceraItem(item.name, item.base, item.ilvl, item.rarity, arte, false, true)}
      <div class="item-body">
        <div class="item-top-row">
          ${icono(itemIconName(item), 64)}
          <div class="item-props">${item.props.map((p) => `<div>${escHtml(p)}</div>`).join("")}</div>
        </div>
        <div class="poe-sep" aria-hidden="true"><span class="poe-sep-diamond"></span></div>
        ${implicitHtml}
        <ul class="mod-list">${modsHtml}</ul>
      </div>
    `;
  }

  function buildSimulatedListings(item, res) {
    const sellers = [
      { seller: "Vex_Wraeclast", online: true, age: "hace 4 min", frac: 0 },
      { seller: "Kaelen_PoE2", online: true, age: "hace 16 min", frac: 0.25 },
      { seller: "SeraDeadeye", online: true, age: "hace 38 min", frac: 0.5 },
      { seller: "Nox_Sanctum", online: false, age: "hace 1 h", frac: 0.75 },
      { seller: "TalanCraft", online: true, age: "hace 2 h", frac: 1 }
    ];
    const modTags = item.mods.slice(0, 4).map((m) => (m.text.length > 34 ? m.text.slice(0, 33) + "…" : m.text));
    return sellers.map((s) => {
      const val = res.min + (res.max - res.min) * s.frac;
      const priceStr = res.unit === "div" ? `${fmtComma(val)} div` : `${Math.round(val)} ex`;
      return `
        <tr>
          <td class="c-rare num" style="font-weight: 600;">${precioConIcono(priceStr, 16)}</td>
          <td>
            <span class="status-dot ${s.online ? "dot-ok" : "dot-muted"}" style="display: inline-block; margin-right: 6px;"></span>
            <span>${escHtml(s.seller)}</span>
            <span class="c-muted" style="margin-left: 4px;">${s.online ? "online" : "AFK"}</span>
          </td>
          <td class="c-muted">${escHtml(s.age)}</td>
          <td>${modTags.map((t) => `<span class="tag" style="margin: 1px 3px 1px 0; color: var(--mod-color);">${escHtml(t)}</span>`).join("")}</td>
        </tr>
      `;
    }).join("");
  }

  function searchHistoryItemInTrade(idx) {
    const item = SAMPLE_ITEMS[idx];
    if (!item) return;

    clearTimeout(historyTradeTimer);
    currentItemIndex = idx;
    renderRightRail(item);
    renderHistory();
    renderPriceItemCard(item);
    switchView("precio");

    tradeUsedRequests = tradeUsedRequests >= 20 ? 1 : tradeUsedRequests + 1;
    syncTradeRateUi();

    const confBadge = document.getElementById("price-conf-badge");
    confBadge.textContent = "Consultando…";
    confBadge.className = "tag";

    document.getElementById("price-range-val").innerHTML =
      '<span class="trade-loading-state"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando en el trade…</span></span>';
    document.getElementById("price-exalt-val").textContent = "Consultando anuncios comparables…";
    document.getElementById("price-median-val").textContent = "—";
    document.getElementById("price-count-val").textContent = "—";
    document.getElementById("price-conf-explain").innerHTML =
      '<span class="trade-loading-state" style="font-size: var(--fs-sm);"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando en el trade…</span></span><span class="c-muted">1 petición</span>';
    document.getElementById("strat-fast").textContent = "—";
    document.getElementById("strat-list").textContent = "—";
    document.getElementById("strat-wait").textContent = "—";
    document.getElementById("price-rec-heading").textContent = "Recomendación: calculando…";
    document.getElementById("price-rec-detail").textContent = "Esperando respuesta del mercado";
    document.getElementById("trade-listings-body").innerHTML =
      '<tr><td colspan="4" class="ta-c c-muted" style="padding: 18px;"><span class="trade-loading-state" style="font-size: var(--fs-sm);"><span class="trade-spinner" aria-hidden="true"></span><span>Buscando en el trade…</span></span></td></tr>';

    historyTradeTimer = setTimeout(() => {
      const res = HISTORY_TRADE_RESULTS[item.id] || {
        min: 1.5, max: 2.0, unit: "div", count: 15, conf: "Media", confCls: "tag tag-warn",
        reason: "15 anuncios comparables en la liga actual."
      };
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");

      const newCompact = res.unit === "div"
        ? `${fmtComma(res.min)} – ${fmtComma(res.max)} div`
        : `${Math.round(res.min)} – ${Math.round(res.max)} ex`;
      const priceChanged = newCompact !== item.price;
      const prevNoteHtml = priceChanged
        ? `<span class="price-prev-note">Antes: ${escHtml(item.price)}</span>`
        : "";

      let rangeText, exaltText, medianText, fastText, listText, waitText;
      if (res.unit === "div") {
        const median = (res.min + res.max) / 2;
        const listPrice = Math.round((median + 0.1) * 10) / 10;
        const waitPrice = Math.round((res.max + 0.1) * 10) / 10;
        rangeText = `${fmtComma(res.min)} – ${fmtComma(res.max)} divine`;
        exaltText = `≈ ${fmtIntDots(res.min * DIV_TO_EX)} – ${fmtIntDots(res.max * DIV_TO_EX)} exaltados`;
        medianText = `${fmtComma(median)} div`;
        fastText = `${fmtComma(res.min)} div`;
        listText = `${fmtComma(listPrice)} div`;
        waitText = `${fmtComma(waitPrice)} div`;
      } else {
        const median = Math.round((res.min + res.max) / 2);
        const listPrice = median + 2;
        const waitPrice = Math.round(res.max) + 3;
        rangeText = `${Math.round(res.min)} – ${Math.round(res.max)} exaltados`;
        exaltText = `≈ ${fmtComma(res.min / DIV_TO_EX, 2)} – ${fmtComma(res.max / DIV_TO_EX, 2)} divine`;
        medianText = `${median} ex`;
        fastText = `${Math.round(res.min)} ex`;
        listText = `${listPrice} ex`;
        waitText = `${waitPrice} ex`;
      }

      document.getElementById("price-range-val").innerHTML = precioConIcono(rangeText, 18);
      document.getElementById("price-exalt-val").innerHTML = `${precioConIcono(exaltText, 16)}${prevNoteHtml}`;
      document.getElementById("price-median-val").innerHTML = precioConIcono(medianText, 16);
      document.getElementById("price-count-val").textContent = String(res.count);

      confBadge.textContent = "Confianza: " + res.conf;
      confBadge.className = res.confCls;

      document.getElementById("price-conf-explain").innerHTML =
        `<span><strong>Motivo:</strong> ${escHtml(res.reason)}</span><span class="c-muted num">Actualizado ahora (${hh}:${mm})</span>`;

      document.getElementById("strat-fast").innerHTML = precioConIcono(fastText, 16);
      document.getElementById("strat-list").innerHTML = precioConIcono(listText, 16);
      document.getElementById("strat-wait").innerHTML = precioConIcono(waitText, 16);

      const activeStrat = document.querySelector(".strategy-btn.is-active")?.dataset.strategy || "listar";
      updateStrategyHeading(activeStrat);

      document.getElementById("trade-listings-body").innerHTML = buildSimulatedListings(item, res);
    }, 750);
  }

  function renderRealHistory() {
    const tbody = document.getElementById("history-table-body");
    if (!tbody) return;

    if (realHistory.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="ta-c c-muted" style="padding: 24px;">Aún no has copiado ningún item</td></tr>';
      return;
    }

    const q = document.getElementById("history-search").value.trim().toLowerCase();
    const filtered = realHistory
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (historyVerdictFilter !== "all") return false;
        if (!q) return true;
        const haystack = `${entry.nombre} ${entry.base} ${entry.texto}`.toLowerCase();
        return haystack.includes(q);
      });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="ta-c c-muted" style="padding: 18px;">No hay coincidencias en el historial.</td></tr>';
      return;
    }

    const buscando = estaBuscandoTrade();
    tbody.innerHTML = filtered
      .map(({ entry, idx }) => {
        const isActive = idx === selectedRealHistoryIndex;
        const rCss = rarezaACss(entry.rareza);
        const baseMeta = [entry.base || "—", entry.nivelItem ? `ilvl ${entry.nivelItem}` : ""].filter(Boolean).join(" · ");
        const priceHtml = entry.precio ? precioConIcono(entry.precio, 16) : '<span class="c-muted">—</span>';
        return `
          <tr class="${isActive ? "is-selected" : ""}" data-real-hist-idx="${idx}" style="cursor: pointer;">
            <td class="num c-muted">${escHtml(entry.hora)}</td>
            <td>
              <span class="item-cell">
                ${iconoItemReal(entry, 32)}
                <span class="${rarityColorClass(rCss)}" style="font-family: var(--font-display); font-variant: small-caps; font-weight: 600;">${escHtml(entry.nombre)}</span>
              </span>
            </td>
            <td class="c-muted">${escHtml(baseMeta)}</td>
            <td class="ta-r num c-rare">${priceHtml}</td>
            <td class="ta-c"><span class="tag">—</span></td>
            <td class="ta-r">
              <button type="button" class="btn-trade-row" data-real-trade-idx="${idx}" ${buscando ? "disabled" : ""} title="Buscar en el trade" aria-label="Buscar ${escHtml(entry.nombre)} en el trade">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="6.5"/>
                  <path d="M15.5 15.5L20 20"/>
                </svg>
                <span>Buscar trade</span>
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("tr[data-real-hist-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = Number(row.dataset.realHistIdx);
        selectedRealHistoryIndex = idx;
        controladorReal?.seleccionarEntradaHistorial(idx);
        renderRealHistory();
      });
    });

    tbody.querySelectorAll("button[data-real-trade-idx]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.realTradeIdx);
        if (!Number.isFinite(idx)) return;
        selectedRealHistoryIndex = idx;
        renderRealHistory();
        switchView("precio");
        void controladorReal?.buscarHistorialEnTrade(idx);
      });
    });
  }

  function renderHistory() {
    if (esTauri) {
      renderRealHistory();
      return;
    }

    const q = document.getElementById("history-search").value.trim().toLowerCase();
    const filtered = SAMPLE_ITEMS.filter((item) => {
      if (historyVerdictFilter !== "all" && item.verdict !== historyVerdictFilter) return false;
      if (!q) return true;
      const haystack = (item.name + " " + item.base + " " + item.mods.map((m) => m.text).join(" ")).toLowerCase();
      return haystack.includes(q);
    });

    const tbody = document.getElementById("history-table-body");
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="ta-c c-muted" style="padding: 18px;">No hay coincidencias en el historial de ejemplo.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const isActive = SAMPLE_ITEMS[currentItemIndex].id === item.id;
        const safeName = escHtml(item.name);
        return `
          <tr class="${isActive ? "is-selected" : ""}" data-item-id="${item.id}" style="cursor: pointer;">
            <td class="num c-muted">${escHtml(item.time)}</td>
            <td>
              <span class="item-cell">
                ${icono(itemIconName(item), 32)}
                <span class="${rarityColorClass(item.rarity)}" style="font-family: var(--font-display); font-variant: small-caps; font-weight: 600;">${safeName}</span>
              </span>
            </td>
            <td class="c-muted">${escHtml(item.base)} · ilvl ${item.ilvl}</td>
            <td class="ta-r num c-rare">${precioConIcono(item.price, 16)}</td>
            <td class="ta-c"><span class="${verdictTagClass(item.verdict)}">${escHtml(item.verdict)}</span></td>
            <td class="ta-r">
              <button type="button" class="btn-trade-row" data-trade-search="${item.id}" aria-label="Buscar ${safeName} en el trade" title="Buscar en el trade">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="6.5"/>
                  <path d="M15.5 15.5L20 20"/>
                </svg>
                <span>Buscar trade</span>
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("tr[data-item-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = SAMPLE_ITEMS.findIndex((i) => i.id === row.dataset.itemId);
        if (idx >= 0) {
          currentItemIndex = idx;
          renderRightRail(SAMPLE_ITEMS[idx]);
          renderHistory();
          showToast("Item cargado en el panel derecho: " + SAMPLE_ITEMS[idx].name);
        }
      });
    });

    tbody.querySelectorAll("button[data-trade-search]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = SAMPLE_ITEMS.findIndex((i) => i.id === btn.dataset.tradeSearch);
        if (idx >= 0) {
          searchHistoryItemInTrade(idx);
        }
      });
    });
  }

  document.getElementById("history-search").addEventListener("input", renderHistory);
  document.querySelectorAll("[data-hist-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-hist-filter]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      historyVerdictFilter = btn.dataset.histFilter;
      renderHistory();
    });
  });

  /* =======================================================================
     VISTA 7: AJUSTES Y SINCRONIZACIÓN DE LIGA / BUILD
     ======================================================================= */
  function asegurarOpcionSelect(selectEl, valor) {
    if (!selectEl || !valor) return;
    const existe = Array.from(selectEl.options).some((o) => o.value === valor);
    if (!existe) {
      const opt = document.createElement("option");
      opt.value = valor;
      opt.textContent = valor;
      selectEl.prepend(opt);
    }
    selectEl.value = valor;
  }

  function syncLeague(value) {
    if (!value) return;
    asegurarOpcionSelect(document.getElementById("topbar-league"), value);
    asegurarOpcionSelect(document.getElementById("setting-league"), value);
    document.querySelectorAll("[data-bind-league]").forEach((el) => {
      el.textContent = value;
    });
  }

  document.getElementById("topbar-league").addEventListener("change", (e) => {
    if (esTauri) return;
    syncLeague(e.target.value);
    showToast("Liga cambiada a " + e.target.value);
  });

  document.getElementById("setting-league").addEventListener("change", (e) => {
    if (esTauri) return;
    syncLeague(e.target.value);
    showToast("Liga cambiada a " + e.target.value);
  });

  const opacitySlider = document.getElementById("setting-opacity");
  const pintarOpacidad = (val) => {
    document.getElementById("setting-opacity-val").textContent = val + " %";
    document.getElementById("preview-op-text").textContent = val + " %";
    document.getElementById("overlay-preview").style.backgroundColor = `rgba(20, 15, 10, ${(val / 100).toFixed(2)})`;
  };
  // Opacidad real del overlay: se guarda en sus ajustes («ajustes».opacidad, 0,4–1) y el overlay la aplica al momento.
  const leerAjustesOverlay = () => {
    try { return JSON.parse(localStorage.getItem("ajustes") || "{}") || {}; } catch { return {}; }
  };
  if (esTauri) {
    const op = Number(leerAjustesOverlay().opacidad);
    const val = Math.round((Number.isFinite(op) && op > 0 ? op : 0.94) * 100);
    opacitySlider.min = "40";
    opacitySlider.value = String(val);
    pintarOpacidad(val);
  }
  opacitySlider.addEventListener("input", () => {
    const val = Number(opacitySlider.value);
    pintarOpacidad(val);
    if (esTauri) {
      const a = leerAjustesOverlay();
      a.opacidad = Math.round(val) / 100;
      localStorage.setItem("ajustes", JSON.stringify(a));
    }
  });

  function aplicarFondoClase(ascendencia) {
    const banner = document.querySelector(".char-banner");
    if (!banner) return;
    const clase = claseDeAscendencia(ascendencia);
    const url = clase ? urlArte(`background-${clase}`) : null;
    if (url) banner.style.setProperty("--bg-clase", `url("${url}")`);
    else banner.style.removeProperty("--bg-clase");
    banner.classList.toggle("con-arte-clase", !!url);
  }

  function iniciarArte() {
    aplicarArteRarezas();
    document.documentElement.style.setProperty("--bg-principal", `url("${urlArte("background")}")`);
    document.documentElement.classList.add("con-fondo");
    // En Tauri, si la clase real ya se conoce, la ha puesto antes el pintado de la cabecera.
    if (!document.querySelector(".char-banner.con-arte-clase")) aplicarFondoClase("Deadeye");
  }

  document.getElementById("setting-pob-build").addEventListener("change", (e) => {
    if (esTauri) {
      const ruta = e.target.value;
      void controladorReal?.seleccionarBuildPob(ruta);
      const nombre = nombreBuildDesdeRuta(ruta, realEstadoPob?.builds) || "Ninguna";
      showToast(ruta ? `Build de PoB2: ${nombre}` : "Build de PoB2 desactivada.");
      return;
    }
    document.getElementById("pob-build-note").textContent = e.target.value;
    document.querySelectorAll("[data-bind-pob-build]").forEach((el) => {
      el.textContent = e.target.value;
    });
    const palabras = String(e.target.value).replace(/\(.*$/, "").trim().split(/\s+/);
    const detectada = palabras.find((p) => claseDeAscendencia(p)) || "Deadeye";
    aplicarFondoClase(detectada);
    showToast("Build activa de PoB2 actualizada.");
  });

  document.getElementById("btn-rescan-pob").addEventListener("click", () => {
    if (esTauri) {
      void controladorReal?.recargarEstadoPob().then((est) => {
        if (!est.instalado) {
          showToast("No se encontró Path of Building PoE2 instalado.");
        } else {
          const n = est.builds.length;
          showToast(`PoB2 detectado: ${n} ${n === 1 ? "build encontrada" : "builds encontradas"}.`);
        }
      });
      return;
    }
    showToast("Integración con Path of Building 2 prevista en una fase posterior.");
  });

  // Atajo F8 solo en vista previa web
  window.addEventListener("keydown", (e) => {
    if (!esTauri && e.key === "F8") {
      e.preventDefault();
      triggerStashCapture();
    }
  });

  /* =======================================================================
     INICIALIZACIÓN
     ======================================================================= */
  hydrateStaticCurrencyIcons();
  hydratePresetIcons();
  renderHomeMiniChart();
  renderHomeMaps();
  renderHomeRates();
  renderHomeMovers();
  renderHomeFavorites();
  renderPriceView();
  renderCompare("ring_upgrade");
  renderCraftCurrency();
  renderCraftPlanner();
  renderStashChart();
  renderStashTabs();
  renderMaps("all");
  syncTradeRateUi();

  const ajustesAtajosPanel = document.getElementById("ajustes-atajos-panel");
  if (ajustesAtajosPanel) {
    iniciarEditorAtajos({
      panelEl: ajustesAtajosPanel,
      sidebarEl: document.getElementById("sidebar-shortcuts"),
      invocar: esTauri ? invoke : undefined,
      alAvisar: showToast,
    });
  }

  iniciarArte();

  if (esTauri) {
    iniciarBarraTitulo();
    // Modo real en Tauri: liga de solo lectura desde el overlay, historial real, eventos y divisas reales.
    const topLeague = document.getElementById("topbar-league");
    const setLeague = document.getElementById("setting-league");
    if (topLeague) {
      topLeague.disabled = true;
      topLeague.title = "La liga se configura desde los ajustes del overlay";
    }
    if (setLeague) {
      setLeague.disabled = true;
      setLeague.title = "La liga se configura desde los ajustes del overlay";
    }

    const simBtn = document.getElementById("btn-sim-ctrlc");
    if (simBtn) simBtn.style.display = "none";

    document.getElementById("btn-abrir-capturas")?.addEventListener("click", () => {
      void invoke("abrir_capturas").catch((e) => showToast(String(e)));
    });
    void listen("captura-guardada", () => showToast("Captura guardada"));
    void listen("captura-error", (ev) => showToast(`No se pudo capturar: ${ev.payload}`));

    // Quitar etiquetas «Datos de ejemplo» y controles de ejemplo donde ya hay datos reales de PoB2 y Stash.
    document.getElementById("mejora-demo-tag")?.remove();
    document.getElementById("mejora-preset-bar")?.remove();
    document.getElementById("ajustes-pob-demo-tag")?.remove();
    document.getElementById("crafteo-demo-tag")?.remove();
    document.getElementById("stash-demo-tag")?.remove();
    document.getElementById("home-wealth-demo-tag")?.remove();
    document.getElementById("mapas-demo-header-tag")?.remove();
    document.getElementById("mapas-check-demo-tag")?.remove();
    const stashDemoWrap = document.getElementById("stash-demo-wrap");
    if (stashDemoWrap) stashDemoWrap.hidden = true;
    const stashRealWrap = document.getElementById("stash-real-wrap");
    if (stashRealWrap) stashRealWrap.hidden = false;
    const btnToggleAffix = document.getElementById("btn-toggle-open-affix");
    if (btnToggleAffix) btnToggleAffix.style.display = "none";
    document.getElementById("btn-limpiar-crafteo")?.addEventListener("click", () => {
      guardarPlan(null);
      realCraftUltimoTexto = "";
      controladorReal?.limpiarCrafteo();
    });
    const huecoBase = document.getElementById("craft-base");
    if (huecoBase) selectorBase = crearSelectorBase(huecoBase, (texto) => controladorReal?.usarBase(texto));
    // El planificador real sustituye al de ejemplo y queda oculto hasta que haya un item crafteable.
    const plannerGrid = document.getElementById("craft-planner-grid");
    if (plannerGrid) {
      plannerGrid.hidden = true;
      planPrincipal = crearPlanPrincipal(plannerGrid, {
        ninja: async () => {
          await controladorReal?.asegurarPreciosCrafteo();
          return controladorReal?.obtenerNinja();
        },
        buscarHecho: (objetivo) => controladorReal.buscarHecho(objetivo),
        abrirEnlace: (url) => void controladorReal?.abrirUrl(url),
        alCambiar: () => renderRightRailReal(realCurrentItem),
      });
    }
    const craftSub = document.getElementById("crafteo-view-sub");
    if (craftSub) craftSub.textContent = "Tiers estimados y probabilidades locales con Path of Building 2 · Precios de poe.ninja";

    const scaleEl = document.getElementById("verdict-scale");
    if (scaleEl) {
      scaleEl.innerHTML = ["Mejora", "Mixto", "Igual", "Empeora"]
        .map((v) => `<span class="verdict-pip" data-vlevel="${v}">${v}</span>`)
        .join("");
    }

    const ratesStatus = document.getElementById("home-rates-status");
    if (ratesStatus) ratesStatus.textContent = "poe.ninja · cargando…";

    renderCharBannerReal();
    renderRightRailReal(null);
    renderPriceReal(null);
    renderTradeReal();
    renderRealHistory();
    renderAjustesPobReal();
    renderMejoraReal();
    renderCrafteoReal();
    renderHomeWealthReal();
    renderStashReal();
    renderChequeoMapa();
    renderAjustesMapas();

    // Delegación de eventos del trade oficial en la vista Precio (solo Tauri).
    // Los mismos manejadores sirven para el panel de búsqueda y para los filtros dentro de la tarjeta del item.
    const panelesFiltros = [document.getElementById("price-filters-panel"), document.querySelector("#view-precio .item-card")];
    const priceFiltersPanel = {
      addEventListener: (tipo, fn) => panelesFiltros.forEach((el) => el?.addEventListener(tipo, fn)),
    };
    const priceListingsPanel = document.getElementById("price-listings-panel");

    priceFiltersPanel?.addEventListener("click", (e) => {
      const el = e.target;
      if (!(el instanceof Element)) return;
      const menuBtn = el.closest("[data-trade-menu]");
      if (menuBtn) {
        e.stopPropagation();
        const id = menuBtn.getAttribute("data-trade-menu");
        realTradeMenuAbierto = realTradeMenuAbierto === id ? null : id;
        renderTradeReal();
        return;
      }
      const opcion = el.closest("[data-trade-opcion]");
      if (opcion) {
        e.stopPropagation();
        const cual = opcion.getAttribute("data-trade-opcion");
        const valor = opcion.getAttribute("data-trade-valor") ?? "";
        realTradeMenuAbierto = null;
        if (cual === "divisa" || cual === "estado" || cual === "tiempo") {
          controladorReal?.actualizarAjusteTrade({ [cual]: valor });
        }
        return;
      }
      if (realTradeMenuAbierto && !el.closest(".barra-trade")) {
        cerrarMenuTradeReal();
      }
      const urlEl = el.closest("[data-trade-url]");
      if (urlEl) {
        const url = urlEl.getAttribute("data-trade-url");
        if (url) controladorReal?.abrirUrl(url);
        return;
      }
      const accion = el.closest("[data-trade-accion]")?.getAttribute("data-trade-accion");
      if (accion === "propiedades") {
        realTradeVerPropiedades = !realTradeVerPropiedades;
        renderTradeReal();
      } else if (accion === "derivados") {
        realTradeVerDerivados = !realTradeVerDerivados;
        renderTradeReal();
      } else if (accion === "buscar") {
        realTradeMenuAbierto = null;
        realTradeSeleccion = new Set();
        realTradeSeleccionCopiada = false;
        realTradeWhisperCopiado = null;
        void controladorReal?.buscarEnTrade();
      }
    });

    priceFiltersPanel?.addEventListener("change", (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement)) return;
      if (el.dataset.tradeModo === "rapido" || el.dataset.tradeModo === "amplio") {
        controladorReal?.actualizarAjusteTrade({ modoPrecio: el.dataset.tradeModo });
        return;
      }
      if (el.dataset.tradeFiltro !== undefined) {
        controladorReal?.alternarFiltroTrade(Number(el.dataset.tradeFiltro), el.checked);
        return;
      }
      if (el.dataset.tradeMin !== undefined) {
        const f = controladorReal?.actualizarMinFiltroTrade(Number(el.dataset.tradeMin), el.value);
        if (f) {
          el.classList.toggle("editado", Boolean(f.editado));
          marcarLimitesTradeDom(el, f);
        }
        return;
      }
      if (el.dataset.tradeMax !== undefined) {
        const f = controladorReal?.actualizarMaxFiltroTrade(Number(el.dataset.tradeMax), el.value);
        if (f) marcarLimitesTradeDom(el, f);
      }
    });

    priceFiltersPanel?.addEventListener("input", (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement)) return;
      if (el.dataset.tradeMin !== undefined) {
        const f = controladorReal?.actualizarMinFiltroTrade(Number(el.dataset.tradeMin), el.value);
        if (f) {
          el.classList.toggle("editado", Boolean(f.editado));
          marcarLimitesTradeDom(el, f);
        }
        return;
      }
      if (el.dataset.tradeMax !== undefined) {
        const f = controladorReal?.actualizarMaxFiltroTrade(Number(el.dataset.tradeMax), el.value);
        if (f) marcarLimitesTradeDom(el, f);
      }
    });

    priceListingsPanel?.addEventListener("click", (e) => {
      const el = e.target;
      if (!(el instanceof Element)) return;
      const urlEl = el.closest("[data-trade-url]");
      if (urlEl) {
        e.stopPropagation();
        const url = urlEl.getAttribute("data-trade-url");
        if (url) controladorReal?.abrirUrl(url);
        return;
      }
      const whisperEl = el.closest("[data-trade-whisper]");
      if (whisperEl) {
        e.stopPropagation();
        const idx = Number(whisperEl.getAttribute("data-trade-whisper"));
        const ofertas =
          realTrade?.busqueda && typeof realTrade.busqueda === "object" && "ofertas" in realTrade.busqueda
            ? realTrade.busqueda.ofertas
            : null;
        const w = ofertas?.[idx]?.whisper;
        if (w && navigator.clipboard) {
          void navigator.clipboard.writeText(w).then(() => {
            realTradeWhisperCopiado = idx;
            renderTradeReal();
            showToast("Whisper copiado al portapapeles");
            setTimeout(() => {
              if (realTradeWhisperCopiado === idx) {
                realTradeWhisperCopiado = null;
                renderTradeReal();
              }
            }, 1500);
          });
        }
        return;
      }
      const accion = el.closest("[data-trade-accion]")?.getAttribute("data-trade-accion");
      if (accion === "limpiar-seleccion") {
        realTradeSeleccion = new Set();
        realTradeSeleccionCopiada = false;
        renderTradeReal();
        return;
      }
      if (accion === "copiar-seleccion") {
        const ofertas =
          realTrade?.busqueda && typeof realTrade.busqueda === "object" && "ofertas" in realTrade.busqueda
            ? realTrade.busqueda.ofertas
            : null;
        const divisas = realTrade?.divisas || controladorReal?.obtenerNinja()?.divisas;
        if (!ofertas || !divisas || !navigator.clipboard) return;
        const texto = textoSeleccion(ofertas, realTradeSeleccion, divisas);
        if (!texto) return;
        void navigator.clipboard.writeText(texto).then(() => {
          realTradeSeleccionCopiada = true;
          renderTradeReal();
          showToast("Selección copiada al portapapeles");
          setTimeout(() => {
            if (realTradeSeleccionCopiada) {
              realTradeSeleccionCopiada = false;
              renderTradeReal();
            }
          }, 1500);
        });
        return;
      }
      const ofertaEl = el.closest("[data-trade-oferta]");
      if (ofertaEl) {
        const idx = Number(ofertaEl.getAttribute("data-trade-oferta"));
        if (realTradeSeleccion.has(idx)) realTradeSeleccion.delete(idx);
        else realTradeSeleccion.add(idx);
        realTradeSeleccionCopiada = false;
        renderTradeReal();
      }
    });

    document.addEventListener("click", (e) => {
      if (realTradeMenuAbierto && !(e.target instanceof Element && e.target.closest(".barra-trade"))) {
        cerrarMenuTradeReal();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && realTradeMenuAbierto) {
        cerrarMenuTradeReal();
      }
    });

    void iniciarDatosReales({
      alCambiarLiga(liga) {
        syncLeague(liga);
      },
      alCambiarItem(item) {
        realCurrentItem = item;
        renderRightRailReal(item);
        renderPriceReal(item);
      },
      alCambiarEstadoPob(estado, buildPob, infoBuild) {
        realEstadoPob = estado;
        realBuildPob = buildPob;
        realInfoBuild = infoBuild || null;
        renderCharBannerReal();
        renderAvisosPob();
        renderAjustesPobReal();
        renderMejoraReal();
      },
      alCambiarMejora(mejora) {
        realMejora = mejora;
        renderMejoraReal();
        renderRightRailReal(realCurrentItem);
        if (mejora.estado === "basica") renderPriceReal(realCurrentItem);
      },
      alCambiarCrafteo(crafteo) {
        realCrafteo = crafteo;
        planPrincipal?.mostrar(crafteo.estado === "listo" ? crafteo.crafteo : null);
        if (crafteo.estado === "listo" && crafteo.item.texto !== realCraftUltimoTexto) {
          realCraftUltimoTexto = crafteo.item.texto;
          const grupos = gruposDisponibles(crafteo.crafteo);
          const primero = grupos[0];
          realCraftGrupo = primero?.grupo ?? "";
          realCraftTierMin = primero ? Math.min(2, primero.totalTiers) : 1;
        }
        renderCrafteoReal();
        renderRightRailReal(realCurrentItem);
        renderPriceReal(realCurrentItem);
        renderTradeReal();
      },
      alCambiarTrade(estado) {
        const cambioItem = estado.itemTexto !== realTradeUltimoTexto;
        realTrade = estado;
        if (cambioItem) {
          realTradeUltimoTexto = estado.itemTexto;
          realTradeMenuAbierto = null;
          realTradeVerDerivados = false;
          realTradeVerPropiedades = false;
          realTradeSeleccion = new Set();
          realTradeSeleccionCopiada = false;
          realTradeWhisperCopiado = null;
        } else if (estado.busqueda === "buscando" || estado.busqueda === null) {
          realTradeSeleccion = new Set();
          realTradeSeleccionCopiada = false;
          realTradeWhisperCopiado = null;
        }
        renderTradeReal();
        renderPriceReal(realCurrentItem);
        renderRightRailReal(realCurrentItem);
        renderRealHistory();
      },
      alCambiarStash(stash) {
        realStash = stash;
        fijarBaseSesion();
        renderSesionReal();
        renderCharBannerReal();
        renderHomeWealthReal();
        renderStashReal();
      },
      alCambiarMapa(estado) {
        realMapa = estado;
        mapasPeligroActual = estado.mapasPeligro;
        renderChequeoMapa();
        renderAjustesMapas();
        if (realCurrentItem) renderRightRailReal(realCurrentItem);
      },
      alCambiarHistorial(lista) {
        realHistory = lista;
        if (selectedRealHistoryIndex >= lista.length) selectedRealHistoryIndex = 0;
        renderRealHistory();
      },
      alCambiarDivisas(tasas) {
        if (tasas.liga) syncLeague(tasas.liga);
        if (tasas.divAEx) {
          DIV_TO_EX = tasas.divAEx;
          const rateSummary = document.getElementById("price-rate-summary");
          if (rateSummary) {
            rateSummary.innerHTML = `${precioConIcono("1 div", 15)} = ${precioConIcono(`${fmtComma(tasas.divAEx, 1)} ex`, 15)}`;
          }
        }
        if (tasas.filas.length) {
          DIVISAS_TASAS = tasas.filas;
          renderHomeRates();
        }
        const rs = document.getElementById("home-rates-status");
        if (rs) rs.textContent = tasas.actualizado;
        const topNinja = document.getElementById("topbar-ninja-status");
        if (topNinja) topNinja.innerHTML = `poe.ninja <strong>${escHtml(tasas.actualizado.replace(/^poe\.ninja\s*·\s*/, ""))}</strong>`;
        if (realCrafteo?.estado === "listo") renderCrafteoReal();
        renderHomeWealthReal();
        renderStashReal();
        void renderHomeMoversReal().then(() => renderHomeFavoritesReal());
      }
    }).then((ctrl) => {
      controladorReal = ctrl;
    }).catch((err) => {
      console.error("Error al iniciar datos reales:", err);
      const rs = document.getElementById("home-rates-status");
      if (rs) rs.textContent = "poe.ninja · sin conexión";
    });
  } else {
    // Modo vista previa web (npm run web:dev abriendo /principal.html): solo datos de ejemplo.
    renderPriceItemCard(SAMPLE_ITEMS[0]);
    renderRightRail(SAMPLE_ITEMS[0]);
    renderHistory();
    renderChequeoMapa();
    renderAjustesMapas();
  }
})();
