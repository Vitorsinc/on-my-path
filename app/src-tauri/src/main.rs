//! On my Path: overlay de precios para Path of Exile 2.
//!
//! Flujo: con el juego activo, el usuario pulsa Ctrl+C sobre un item. El juego copia el texto del item
//! al portapapeles; el núcleo ve que el portapapeles ha cambiado (sin leerlo), lo lee UNA vez y muestra
//! el panel; Esc o la ✕ lo cierran. Si el usuario configura otro atajo para analizar, cada pulsación envía al juego
//! un único Ctrl+C (como Awakened PoE Trade); es lo único que se le envía. Nunca se lee su memoria.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actualizar;
mod captura;
mod pob;
mod registro;
mod red;
mod sistema;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri_plugin_window_state::AppHandleExt;
use tauri::image::Image;
use tauri::menu::{IconMenuItem, Menu, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, Position, Size, WebviewWindow, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

const ANCHO: f64 = 540.0;

/// Ajustes que manda la interfaz al arrancar y cada vez que cambian.
struct Ajustes {
    /// Solo reaccionar al portapapeles cuando el juego es la ventana activa.
    solo_juego: AtomicBool,
    /// Si es false, el panel nunca toma el foco (el teclado sigue en el juego).
    tomar_foco: AtomicBool,
    /// Si es true, el panel no se oculta al alejar el ratón.
    fijado: AtomicBool,
}

#[derive(Default)]
struct EstadoPanel {
    visible: bool,
    /// Posición del cursor (físico) cuando se copió el item.
    ancla: (f64, f64),
    /// Lo más cerca (px) que ha estado el ratón del panel desde que se mostró.
    distancia_minima: f64,
    /// Posición manual por monitor: "{ancho}x{alto}@{x},{y}" -> desplazamiento (dx, dy) físico respecto al origen del monitor.
    posiciones: HashMap<String, (i32, i32)>,
    /// true si `posiciones` cambió en memoria y falta guardarlo en disco.
    posiciones_sucias: bool,
    /// true si el panel está en una posición manual en vez de la automática.
    en_posicion_manual: bool,
    /// Última posición física fijada por la propia app, para ignorar su `WindowEvent::Moved`.
    ultima_pos_app: Option<(i32, i32)>,
    /// Ancho físico extra de la ventana mientras se muestra la tarjeta lateral del objeto (0 = sin tarjeta).
    extra_px: i32,
    /// true si la tarjeta lateral queda a la izquierda del panel (la ventana crece hacia la izquierda).
    lateral_izq: bool,
}

/// Atajos globales editables en Ajustes. Ctrl+C no está aquí: es la copia del propio juego.
struct Atajos {
    /// Cierra el overlay; solo se registra mientras el panel está visible.
    cerrar: Option<Shortcut>,
    /// Abre la ventana principal (siempre registrado si está definido).
    principal: Option<Shortcut>,
    /// Vuelve a mostrar el último item del portapapeles (siempre registrado si está definido).
    ultimo: Option<Shortcut>,
    /// Copia y analiza el item bajo el ratón. None = el Ctrl+C del juego; si hay otro, sustituye a Ctrl+C. Solo se registra con el juego activo.
    analizar: Option<Shortcut>,
}

struct Estado {
    ajustes: Ajustes,
    atajos: Mutex<Atajos>,
    panel: Mutex<EstadoPanel>,
    /// true mientras nuestra propia llamada a `set_position` está en curso.
    moviendo_app: AtomicBool,
    /// Última vez que el atajo de analizar envió Ctrl+C al juego.
    copia_pedida: Mutex<Option<Instant>>,
    /// Atajo de captura (solo registrado con el juego activo) y momento de la última captura.
    captura: Mutex<(Option<Shortcut>, Option<Instant>)>,
}

#[derive(Serialize, Clone)]
struct ItemCopiado {
    texto: String,
    origen: &'static str,
    /// Si el ratón estaba sobre los huecos de equipo del inventario, en qué mitad ("izq" o "der").
    puesto: Option<&'static str>,
}

fn ventana(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("overlay")
}

fn hwnd(v: &WebviewWindow) -> Option<isize> {
    #[cfg(windows)]
    {
        v.hwnd().ok().map(|h| h.0 as isize)
    }
    #[cfg(not(windows))]
    {
        let _ = v;
        None
    }
}

fn clave_monitor(m: &Monitor) -> String {
    let tam = m.size();
    let pos = m.position();
    format!("{}x{}@{},{}", tam.width, tam.height, pos.x, pos.y)
}

fn ruta_posiciones(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("posicion-panel.json"))
}

fn cargar_posiciones(app: &AppHandle) -> HashMap<String, (i32, i32)> {
    let Some(ruta) = ruta_posiciones(app) else { return HashMap::new() };
    std::fs::read_to_string(ruta)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn guardar_posiciones(app: &AppHandle, mapa: &HashMap<String, (i32, i32)>) {
    let Some(ruta) = ruta_posiciones(app) else { return };
    if let Some(dir) = ruta.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_string_pretty(mapa) {
        let _ = std::fs::write(ruta, json);
    }
}

fn guardar_posiciones_si_cambiaron(app: &AppHandle) {
    let estado = app.state::<Arc<Estado>>();
    let copia = {
        let mut p = estado.panel.lock().unwrap();
        if !p.posiciones_sucias {
            return;
        }
        p.posiciones_sucias = false;
        p.posiciones.clone()
    };
    guardar_posiciones(app, &copia);
}

/// Mueve la ventana desde el propio programa evitando que `WindowEvent::Moved` lo trate como un arrastre del usuario.
fn mover_ventana(estado: &Estado, v: &WebviewWindow, x: i32, y: i32) {
    estado.panel.lock().unwrap().ultima_pos_app = Some((x, y));
    estado.moviendo_app.store(true, Ordering::SeqCst);
    let _ = v.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    estado.moviendo_app.store(false, Ordering::SeqCst);
}

/// Limita una posición (x, y) para que un rectángulo (w, h) quede dentro del monitor.
fn limitar_en_monitor(x: i32, y: i32, w: i32, h: i32, mx: i32, my: i32, mw: i32, mh: i32) -> (i32, i32) {
    let max_x = (mx + mw - w).max(mx);
    let max_y = (my + mh - h).max(my);
    (x.clamp(mx, max_x), y.clamp(my, max_y))
}

/// Distancia euclídea desde un punto (px, py) al rectángulo [x0, x1] × [y0, y1] (0 si está dentro).
fn distancia_a_rect(px: f64, py: f64, x0: f64, y0: f64, x1: f64, y1: f64) -> f64 {
    let dx = if px < x0 { x0 - px } else if px > x1 { px - x1 } else { 0.0 };
    let dy = if py < y0 { y0 - py } else if py > y1 { py - y1 } else { 0.0 };
    (dx * dx + dy * dy).sqrt()
}

/// Coloca el panel en la posición manual guardada para el monitor del cursor (si existe) o, en su
/// defecto, en la mitad de pantalla contraria al item dentro de la zona libre del HUD de PoE2:
/// deja libres la franja superior (8 %) y la inferior (22 %: orbes, frascos y barra de habilidades).
fn colocar(app: &AppHandle, v: &WebviewWindow, cursor: (f64, f64)) {
    let Ok(Some(monitor)) = app.monitor_from_point(cursor.0, cursor.1) else { return };
    let (mx, my) = (monitor.position().x, monitor.position().y);
    let (mw, mh) = (monitor.size().width as i32, monitor.size().height as i32);
    let Ok(tam) = v.outer_size() else { return };
    let estado = app.state::<Arc<Estado>>();
    let (extra, izq) = {
        let p = estado.panel.lock().unwrap();
        (p.extra_px, p.lateral_izq)
    };
    // Todos los cálculos son del panel; si hay tarjeta lateral a la izquierda, la ventana empieza `extra` px antes.
    let (w, h) = ((tam.width as i32 - extra).max(1), tam.height as i32);
    let desfase = if izq { extra } else { 0 };

    let clave = clave_monitor(&monitor);
    let manual = {
        let mut p = estado.panel.lock().unwrap();
        let pos = p.posiciones.get(&clave).copied();
        p.en_posicion_manual = pos.is_some();
        pos
    };

    let (x, y) = if let Some((dx, dy)) = manual {
        limitar_en_monitor(mx + dx, my + dy, w, h, mx, my, mw, mh)
    } else {
        let (mxf, myf) = (mx as f64, my as f64);
        let (mwf, mhf) = (mw as f64, mh as f64);
        let (wf, hf) = (w as f64, h as f64);
        let margen = mwf * 0.02;
        let x = if cursor.0 - mxf > mwf / 2.0 {
            mxf + mwf / 2.0 - wf - margen // item en el inventario: panel a la izquierda del centro
        } else {
            mxf + mwf / 2.0 + margen // item en el alijo o un vendedor: panel a la derecha del centro
        };
        let (arriba, abajo) = (myf + mhf * 0.08, myf + mhf * 0.78);
        let y = (cursor.1 - hf / 2.0).clamp(arriba, (abajo - hf).max(arriba));
        (x as i32, y as i32)
    };

    mover_ventana(estado.inner(), v, x - desfase, y);
}

/// Mitad de los huecos de equipo del inventario en la que está el cursor, si está sobre ellos. El inventario de
/// PoE2 ocupa la derecha de la ventana y escala con su alto: arriba los huecos de equipo y debajo la mochila.
fn lado_equipo(cursor: (f64, f64), (x, y, w, h): (i32, i32, i32, i32)) -> Option<&'static str> {
    let alto = h as f64;
    let desde_derecha = (x + w) as f64 - cursor.0;
    let desde_arriba = (cursor.1 - y as f64) / alto;
    if !(0.0..=alto * 0.61).contains(&desde_derecha) || !(0.10..=0.53).contains(&desde_arriba) {
        return None;
    }
    Some(if desde_derecha > alto * 0.305 { "izq" } else { "der" })
}

fn mostrar(app: &AppHandle, texto: String, origen: &'static str) {
    let estado = app.state::<Arc<Estado>>();
    let Some(v) = ventana(app) else { return };
    let cursor = app.cursor_position().map(|p| (p.x, p.y)).unwrap_or_default();
    {
        let mut p = estado.panel.lock().unwrap();
        p.visible = true;
        p.ancla = cursor;
        p.distancia_minima = f64::INFINITY;
    }
    colocar(app, &v, cursor);
    if estado.ajustes.tomar_foco.load(Ordering::Relaxed) {
        let _ = v.show();
        let _ = v.set_focus();
    } else if let Some(h) = hwnd(&v) {
        sistema::mostrar_sin_foco(h);
    } else {
        let _ = v.show();
    }
    registrar_escape(app, true);
    // Solo al copiar con Ctrl+C dentro del juego: desde la bandeja o un atajo el ratón puede estar en cualquier sitio.
    let puesto = (origen == "ctrl+c").then(sistema::rect_juego_activo).flatten().and_then(|r| lado_equipo(cursor, r));
    let _ = app.emit("item-copiado", ItemCopiado { texto, origen, puesto });
}

/// El atajo de cerrar (Esc por defecto) cierra el panel aunque no tenga el foco. Solo se registra mientras
/// el panel está visible, para no quitarle la tecla al juego el resto del tiempo.
fn registrar_escape(app: &AppHandle, activo: bool) {
    let Some(esc) = app.state::<Arc<Estado>>().atajos.lock().unwrap().cerrar else { return };
    let gs = app.global_shortcut();
    if activo {
        if !gs.is_registered(esc) {
            let _ = gs.register(esc);
        }
    } else if gs.is_registered(esc) {
        let _ = gs.unregister(esc);
    }
}

/// "" = sin atajo. Formato de la interfaz: modificadores + código de tecla, p. ej. "Ctrl+Alt+KeyD", "Escape".
fn leer_atajo(texto: &str) -> Result<Option<Shortcut>, String> {
    let t = texto.trim();
    if t.is_empty() {
        return Ok(None);
    }
    t.parse::<Shortcut>().map(Some).map_err(|_| format!("Atajo no válido: {t}"))
}

/// Tiempo que se espera la copia del juego tras pulsar el atajo de analizar.
const ESPERA_COPIA: Duration = Duration::from_millis(1000);

/// El atajo de analizar solo existe mientras el juego es la ventana activa: fuera, la tecla es de los demás programas.
fn sincronizar_analizar(app: &AppHandle) {
    let Some(atajo) = app.state::<Arc<Estado>>().atajos.lock().unwrap().analizar else { return };
    let gs = app.global_shortcut();
    match (sistema::juego_activo(), gs.is_registered(atajo)) {
        (true, false) => {
            let _ = gs.register(atajo);
        }
        (false, true) => {
            let _ = gs.unregister(atajo);
        }
        _ => {}
    }
}

/// Como el de analizar: la tecla de captura solo es nuestra mientras el juego es la ventana activa.
fn sincronizar_captura(app: &AppHandle) {
    let Some(atajo) = app.state::<Arc<Estado>>().captura.lock().unwrap().0 else { return };
    let gs = app.global_shortcut();
    match (sistema::juego_activo(), gs.is_registered(atajo)) {
        (true, false) => {
            let _ = gs.register(atajo);
        }
        (false, true) => {
            let _ = gs.unregister(atajo);
        }
        _ => {}
    }
}

/// Una pulsación = una captura de la ventana del juego, con el overlay oculto para que no salga en la foto.
fn capturar(app: &AppHandle) {
    let Some(rect) = sistema::rect_juego_activo() else { return };
    {
        let estado = app.state::<Arc<Estado>>();
        let mut c = estado.captura.lock().unwrap();
        // Mantener la tecla pulsada no repite la captura.
        if c.1.is_some_and(|t| t.elapsed() < Duration::from_millis(600)) {
            return;
        }
        c.1 = Some(Instant::now());
    }
    ocultar_panel(app);
    let app = app.clone();
    thread::spawn(move || {
        // Un par de fotogramas para que Windows deje de dibujar el panel.
        thread::sleep(Duration::from_millis(150));
        match captura::guardar(&app, rect) {
            Ok(ruta) => {
                sistema::pitido();
                let _ = app.emit("captura-guardada", ruta.to_string_lossy().into_owned());
            }
            Err(e) => {
                let _ = app.emit("captura-error", e);
            }
        }
    });
}

#[tauri::command]
fn configurar_captura(app: AppHandle, atajo: String) -> Result<(), String> {
    let nuevo = leer_atajo(&atajo)?;
    let estado = app.state::<Arc<Estado>>();
    {
        let a = estado.atajos.lock().unwrap();
        if nuevo.is_some() && [a.cerrar, a.principal, a.ultimo, a.analizar].contains(&nuevo) {
            return Err("Dos acciones no pueden usar el mismo atajo".into());
        }
    }
    let anterior = std::mem::replace(&mut estado.captura.lock().unwrap().0, nuevo);
    if let Some(a) = anterior {
        let gs = app.global_shortcut();
        if gs.is_registered(a) {
            let _ = gs.unregister(a);
        }
    }
    sincronizar_captura(&app);
    Ok(())
}

#[tauri::command]
fn abrir_capturas(app: AppHandle) -> Result<(), String> {
    std::process::Command::new("explorer").arg(captura::carpeta(&app)?).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Una pulsación del usuario = un Ctrl+C al juego. El panel lo abre `vigilar_portapapeles` al llegar la copia.
fn pedir_copia(app: &AppHandle) {
    if !sistema::juego_activo() {
        return;
    }
    let estado = app.state::<Arc<Estado>>();
    let mut pedida = estado.copia_pedida.lock().unwrap();
    // Mantener la tecla pulsada no repite la copia.
    if pedida.is_some_and(|t| t.elapsed() < Duration::from_millis(300)) {
        return;
    }
    *pedida = Some(Instant::now());
    sistema::enviar_copia();
}

/// Cambia los atajos globales. Si alguno no se puede registrar (lo usa otro programa), no cambia nada.
#[tauri::command]
fn configurar_atajos(app: AppHandle, cerrar: String, principal: String, ultimo: String, analizar: Option<String>) -> Result<(), String> {
    let r = cambiar_atajos(&app, &cerrar, &principal, &ultimo, analizar.as_deref().unwrap_or_default());
    sincronizar_analizar(&app);
    r
}

fn cambiar_atajos(app: &AppHandle, cerrar: &str, principal: &str, ultimo: &str, analizar: &str) -> Result<(), String> {
    let nuevos = Atajos {
        cerrar: leer_atajo(cerrar)?,
        principal: leer_atajo(principal)?,
        ultimo: leer_atajo(ultimo)?,
        analizar: leer_atajo(analizar)?,
    };
    // Con la C, el Ctrl+C que enviamos al juego volvería a disparar el propio atajo.
    if nuevos.analizar.is_some_and(|a| a.key == Code::KeyC) {
        return Err("El atajo de analizar no puede usar la tecla C".into());
    }
    let lista: Vec<Shortcut> = [nuevos.cerrar, nuevos.principal, nuevos.ultimo, nuevos.analizar].into_iter().flatten().collect();
    for (i, a) in lista.iter().enumerate() {
        if lista[i + 1..].contains(a) {
            return Err("Dos acciones no pueden usar el mismo atajo".into());
        }
        if matches!(a.key, Code::KeyC) && a.mods == tauri_plugin_global_shortcut::Modifiers::CONTROL {
            return Err("Ctrl+C es la copia del juego: no se puede usar como atajo".into());
        }
    }
    let estado = app.state::<Arc<Estado>>();
    let visible = estado.panel.lock().unwrap().visible;
    let gs = app.global_shortcut();
    let mut actuales = estado.atajos.lock().unwrap();
    // Quita los atajos actuales y registra los nuevos; si falla, vuelve a los anteriores.
    let anteriores: Vec<Shortcut> = [if visible { actuales.cerrar } else { None }, actuales.principal, actuales.ultimo, actuales.analizar].into_iter().flatten().collect();
    for a in &anteriores {
        let _ = gs.unregister(*a);
    }
    let a_registrar: Vec<Shortcut> = [if visible { nuevos.cerrar } else { None }, nuevos.principal, nuevos.ultimo, nuevos.analizar].into_iter().flatten().collect();
    for (i, a) in a_registrar.iter().enumerate() {
        if let Err(e) = gs.register(*a) {
            for hecho in &a_registrar[..i] {
                let _ = gs.unregister(*hecho);
            }
            for a in &anteriores {
                let _ = gs.register(*a);
            }
            return Err(format!("No se pudo usar {}: puede que otro programa ya lo use ({e})", a.into_string()));
        }
    }
    *actuales = nuevos;
    Ok(())
}

fn ocultar_panel(app: &AppHandle) {
    let estado = app.state::<Arc<Estado>>();
    if let Some(v) = ventana(app) {
        quitar_lateral(estado.inner(), &v);
    }
    estado.panel.lock().unwrap().visible = false;
    guardar_posiciones_si_cambiaron(app);
    registrar_escape(app, false);
    if let Some(v) = ventana(app) {
        let _ = v.hide();
        if let Some(h) = hwnd(&v) {
            sistema::ocultar(h);
        }
    }
}

/// Vigila el número de secuencia del portapapeles. Solo lee el portapapeles cuando ha cambiado y el
/// juego está activo, es decir, una lectura por cada copia del usuario (Ctrl+C o su atajo de analizar).
fn vigilar_portapapeles(app: AppHandle) {
    thread::spawn(move || {
        let mut ultima = sistema::secuencia_portapapeles();
        let mut en_juego = false;
        loop {
            thread::sleep(Duration::from_millis(100));
            if sistema::juego_activo() != en_juego {
                en_juego = !en_juego;
                let app2 = app.clone();
                let _ = app.run_on_main_thread(move || {
                    sincronizar_analizar(&app2);
                    sincronizar_captura(&app2);
                });
            }
            let actual = sistema::secuencia_portapapeles();
            if actual == ultima {
                continue;
            }
            ultima = actual;
            let estado = app.state::<Arc<Estado>>();
            let pedida = estado.copia_pedida.lock().unwrap().is_some_and(|t| t.elapsed() < ESPERA_COPIA);
            // Con un atajo propio solo vale ese: un Ctrl+C a mano ya no abre el panel.
            if !pedida && estado.atajos.lock().unwrap().analizar.is_some() {
                continue;
            }
            if estado.ajustes.solo_juego.load(Ordering::Relaxed) && !sistema::juego_activo() {
                continue;
            }
            // Copia hecha por otra herramienta mientras mantienes su atajo (PoE Overlay II: Alt+E…).
            if !pedida && sistema::otra_tecla_pulsada() {
                continue;
            }
            let Ok(texto) = app.clipboard().read_text() else { continue };
            // El texto de un item siempre empieza por dos líneas "Clave: valor" y tiene separadores.
            if !parece_item(&texto) {
                continue;
            }
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || mostrar(&app2, texto, "ctrl+c"));
        }
    });
}

fn parece_item(texto: &str) -> bool {
    let mut lineas = texto.trim_start_matches('\u{feff}').lines();
    let clave_valor = |l: Option<&str>| l.is_some_and(|l| l.contains(": ") && l.len() < 80);
    clave_valor(lineas.next()) && clave_valor(lineas.next()) && texto.contains("--------")
}

/// Margen (px físicos) que puede alejarse el ratón del item o del panel antes de ocultarlo.
const MARGEN_RATON: f64 = 220.0;

/// El panel sale en la otra mitad de la pantalla: para llegar a él hay que alejarse del item. Por eso no basta con
/// estar lejos del item; además el ratón tiene que haberse apartado del panel desde lo más cerca que estuvo.
fn raton_lejos(distancia_item: f64, distancia_panel: f64, minima_panel: f64) -> bool {
    distancia_item > MARGEN_RATON && distancia_panel > minima_panel + MARGEN_RATON
}

/// Si el panel no está fijado, lo oculta cuando el ratón se aleja del item sin ir hacia el panel, o al salir de él.
fn vigilar_raton(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(80));
        let estado = app.state::<Arc<Estado>>();
        let (visible, ancla) = {
            let p = estado.panel.lock().unwrap();
            (p.visible, p.ancla)
        };
        if !visible || estado.ajustes.fijado.load(Ordering::Relaxed) || estado.ajustes.tomar_foco.load(Ordering::Relaxed) {
            continue;
        }
        let (Ok(c), Some(v)) = (app.cursor_position(), ventana(&app)) else { continue };
        let (Ok(pos), Ok(tam)) = (v.outer_position(), v.outer_size()) else { continue };
        let (x0, y0) = (pos.x as f64, pos.y as f64);
        let (x1, y1) = ((pos.x + tam.width as i32) as f64, (pos.y + tam.height as i32) as f64);
        let distancia = distancia_a_rect(c.x, c.y, x0, y0, x1, y1);
        let minima = {
            let mut p = estado.panel.lock().unwrap();
            p.distancia_minima = p.distancia_minima.min(distancia);
            p.distancia_minima
        };
        let distancia_ancla = ((c.x - ancla.0).powi(2) + (c.y - ancla.1).powi(2)).sqrt();
        if raton_lejos(distancia_ancla, distancia, minima) {
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || ocultar_panel(&app2));
        }
    });
}

#[tauri::command]
fn ocultar(app: AppHandle) {
    ocultar_panel(&app);
}

#[tauri::command]
fn configurar(app: AppHandle, solo_juego: bool, tomar_foco: bool, fijado: bool) {
    let estado = app.state::<Arc<Estado>>();
    let a = &estado.ajustes;
    a.solo_juego.store(solo_juego, Ordering::Relaxed);
    a.fijado.store(fijado, Ordering::Relaxed);
    a.tomar_foco.store(tomar_foco, Ordering::Relaxed);
    if let Some(h) = ventana(&app).as_ref().and_then(hwnd) {
        sistema::no_activar(h, !tomar_foco);
    }
}

/// Quita el ancho extra de la tarjeta lateral y devuelve la ventana a su posición y tamaño normales.
fn quitar_lateral(estado: &Estado, v: &WebviewWindow) {
    let (extra, izq) = {
        let mut p = estado.panel.lock().unwrap();
        let r = (p.extra_px, p.lateral_izq);
        p.extra_px = 0;
        r
    };
    if extra == 0 {
        return;
    }
    let (Ok(pos), Ok(tam)) = (v.outer_position(), v.outer_size()) else { return };
    let alto = tam.height as f64 / v.scale_factor().unwrap_or(1.0);
    let _ = v.set_size(Size::Logical(LogicalSize::new(ANCHO, alto)));
    if izq {
        mover_ventana(estado, v, pos.x + extra, pos.y);
    }
}

/// La interfaz pide ensanchar la ventana `extra` px lógicos para enseñar la tarjeta del objeto junto al panel
/// (0 la quita). El panel no se mueve: la ventana crece hacia el lado con más sitio en pantalla.
/// Devuelve true si la tarjeta queda a la izquierda del panel.
#[tauri::command]
fn ajustar_ancho(app: AppHandle, extra: f64) -> bool {
    let Some(v) = ventana(&app) else { return false };
    let estado = app.state::<Arc<Estado>>();
    if extra <= 0.0 {
        quitar_lateral(estado.inner(), &v);
        return estado.panel.lock().unwrap().lateral_izq;
    }
    let (Ok(pos), Ok(tam)) = (v.outer_position(), v.outer_size()) else { return false };
    let escala = v.scale_factor().unwrap_or(1.0);
    let (extra_px_ant, izq_ant) = {
        let p = estado.panel.lock().unwrap();
        (p.extra_px, p.lateral_izq)
    };
    let extra_px = (extra.clamp(0.0, 800.0) * escala).round() as i32;
    if extra_px == extra_px_ant {
        return izq_ant;
    }
    let panel_x = pos.x + if izq_ant { extra_px_ant } else { 0 };
    let panel_w = tam.width as i32 - extra_px_ant;
    let izq = match v.current_monitor() {
        Ok(Some(m)) => (panel_x + panel_w / 2) > m.position().x + m.size().width as i32 / 2,
        _ => izq_ant,
    };
    {
        let mut p = estado.panel.lock().unwrap();
        p.extra_px = extra_px;
        p.lateral_izq = izq;
    }
    let alto = tam.height as f64 / escala;
    let _ = v.set_size(Size::Logical(LogicalSize::new(ANCHO + extra, alto)));
    mover_ventana(estado.inner(), &v, if izq { panel_x - extra_px } else { panel_x }, pos.y);
    izq
}

/// La interfaz pide el alto que necesita, para que la ventana no tape el juego con zonas transparentes.
#[tauri::command]
fn ajustar_alto(app: AppHandle, alto: f64) {
    let Some(v) = ventana(&app) else { return };
    let extra_logico = app.state::<Arc<Estado>>().panel.lock().unwrap().extra_px as f64 / v.scale_factor().unwrap_or(1.0);
    let _ = v.set_size(Size::Logical(LogicalSize::new(ANCHO + extra_logico, alto.clamp(80.0, 900.0))));
    let estado = app.state::<Arc<Estado>>();
    let (visible, ancla, manual) = {
        let p = estado.panel.lock().unwrap();
        (p.visible, p.ancla, p.en_posicion_manual)
    };
    if !visible {
        return;
    }
    if manual {
        let (Ok(pos), Ok(tam)) = (v.outer_position(), v.outer_size()) else { return };
        let Ok(Some(monitor)) = v.current_monitor() else { return };
        let my = monitor.position().y;
        let limite_abajo = my + monitor.size().height as i32;
        if pos.y + tam.height as i32 > limite_abajo {
            let nuevo_y = (limite_abajo - tam.height as i32).max(my);
            mover_ventana(estado.inner(), &v, pos.x, nuevo_y);
        }
    } else {
        colocar(&app, &v, ancla);
    }
}

/// Alto de la ventana con un desplegable abierto, que puede sobresalir por debajo del panel. A diferencia de
/// `ajustar_alto`, no mueve la ventana. Devuelve el alto concedido: nunca pasa del borde inferior de la pantalla.
#[tauri::command]
fn ajustar_menu(app: AppHandle, alto: f64) -> f64 {
    let Some(v) = ventana(&app) else { return alto };
    let escala = v.scale_factor().unwrap_or(1.0);
    let (Ok(pos), Ok(tam)) = (v.outer_position(), v.outer_size()) else { return alto };
    let maximo = match v.current_monitor() {
        Ok(Some(m)) => (m.position().y + m.size().height as i32 - pos.y) as f64 / escala,
        _ => alto,
    };
    let alto = alto.min(maximo).max(80.0);
    let _ = v.set_size(Size::Logical(LogicalSize::new(tam.width as f64 / escala, alto)));
    alto
}

#[tauri::command]
fn restablecer_posicion(app: AppHandle) {
    let Some(v) = ventana(&app) else { return };
    let estado = app.state::<Arc<Estado>>();
    let ancla = estado.panel.lock().unwrap().ancla;
    let monitor = v
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| app.monitor_from_point(ancla.0, ancla.1).ok().flatten());
    if let Some(m) = monitor {
        let clave = clave_monitor(&m);
        let copia = {
            let mut p = estado.panel.lock().unwrap();
            p.posiciones.remove(&clave);
            p.posiciones_sucias = false;
            p.posiciones.clone()
        };
        guardar_posiciones(&app, &copia);
    }
    colocar(&app, &v, ancla);
}

/// Qué se recuerda de la ventana principal: todo salvo la visibilidad (arranca oculta en la bandeja) y la barra
/// de título (la pinta la propia app; un estado guardado por una versión anterior devolvería la de Windows).
fn estado_ventana() -> tauri_plugin_window_state::StateFlags {
    tauri_plugin_window_state::StateFlags::all()
        - tauri_plugin_window_state::StateFlags::VISIBLE
        - tauri_plugin_window_state::StateFlags::DECORATIONS
}

fn mostrar_principal(app: &AppHandle) {
    if let Some(v) = app.get_webview_window("principal") {
        let _ = v.unminimize();
        let _ = v.show();
        let _ = v.set_focus();
    }
}

/// Sin un item en el portapapeles no se muestra el overlay vacío: se abre la ventana principal.
fn mostrar_o_principal(app: &AppHandle, texto: String, origen: &'static str) {
    if parece_item(&texto) {
        mostrar(app, texto, origen);
    } else {
        mostrar_principal(app);
    }
}

/// Menú del icono de la bandeja. Las entradas «vista-…» abren la ventana principal en esa vista (evento `ir-a`).
fn menu_bandeja(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let entrada = |id: &str, texto: &str, png: &[u8]| {
        IconMenuItem::with_id(app, id, texto, true, Some(Image::from_bytes(png)?), None::<&str>)
    };
    let separador = || PredefinedMenuItem::separator(app);
    Menu::with_items(
        app,
        &[
            &entrada("principal", "Abrir On my Path", include_bytes!("../icons/menu/abrir.png"))?,
            &entrada("mostrar", "Mostrar el último item", include_bytes!("../icons/menu/ultimo.png"))?,
            &separador()?,
            &entrada("vista-precio", "Precio", include_bytes!("../icons/menu/precio.png"))?,
            &entrada("vista-crafteo", "Crafteo", include_bytes!("../icons/menu/crafteo.png"))?,
            &entrada("vista-stash", "Stash", include_bytes!("../icons/menu/stash.png"))?,
            &entrada("vista-mapas", "Mapas", include_bytes!("../icons/menu/mapas.png"))?,
            &separador()?,
            &entrada("vista-ajustes", "Ajustes", include_bytes!("../icons/menu/ajustes.png"))?,
            &entrada("salir", "Salir", include_bytes!("../icons/menu/salir.png"))?,
        ],
    )
}

#[tauri::command]
fn abrir_principal(app: AppHandle) {
    mostrar_principal(&app);
}

#[tauri::command]
fn abrir_url(url: String) -> Result<(), String> {
    let permitida = ["https://www.pathofexile.com/trade2/", "https://poe.ninja/poe2/"];
    if !permitida.iter().any(|p| url.starts_with(p)) {
        return Err("URL no permitida".into());
    }
    sistema::abrir_en_navegador(&url);
    Ok(())
}

fn main() {
    // Proceso hijo de «¿Me mejora?»: ejecuta PoB2 sin interfaz y no abre ninguna ventana.
    if std::env::args().nth(1).as_deref() == Some(pob::ARG_TRABAJADOR) {
        pob::ejecutar_trabajador();
        return;
    }
    let estado = Arc::new(Estado {
        ajustes: Ajustes {
            solo_juego: AtomicBool::new(true),
            tomar_foco: AtomicBool::new(false),
            fijado: AtomicBool::new(true),
        },
        atajos: Mutex::new(Atajos { cerrar: Some(Shortcut::new(None, Code::Escape)), principal: None, ultimo: None, analizar: None }),
        panel: Mutex::default(),
        moviendo_app: AtomicBool::new(false),
        copia_pedida: Mutex::new(None),
        captura: Mutex::new((None, None)),
    });

    tauri::Builder::default()
        // Una sola copia: si se abre otra, se cierra y trae al frente la ventana principal de la que ya corre
        // (dos copias sacaban dos overlays con cada Ctrl+C). Tiene que ser el primer plugin.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| mostrar_principal(app)))
        .plugin(tauri_plugin_clipboard_manager::init())
        // Recuerda posición, tamaño, monitor y maximizado de la ventana principal entre arranques.
        // El overlay tiene su propio sistema de posición por monitor (posicion-panel.json).
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&["overlay"])
                .with_state_flags(estado_ventana())
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let (cerrar, principal, ultimo, analizar) = {
                        let a = app.state::<Arc<Estado>>();
                        let a = a.atajos.lock().unwrap();
                        (a.cerrar, a.principal, a.ultimo, a.analizar)
                    };
                    let captura = app.state::<Arc<Estado>>().captura.lock().unwrap().0;
                    if Some(*shortcut) == captura {
                        capturar(app);
                    } else if Some(*shortcut) == cerrar {
                        ocultar_panel(app);
                    } else if Some(*shortcut) == principal {
                        mostrar_principal(app);
                    } else if Some(*shortcut) == analizar {
                        pedir_copia(app);
                    } else if Some(*shortcut) == ultimo {
                        // Una lectura del portapapeles por pulsación del usuario, como «Mostrar el último item».
                        let texto = app.clipboard().read_text().unwrap_or_default();
                        mostrar_o_principal(app, texto, "atajo");
                    }
                })
                .build(),
        )
        .manage(estado)
        .manage(red::Red::new())
        .manage(pob::Pob::default())
        .setup(move |app| {

            let cargadas = cargar_posiciones(app.handle());
            app.state::<Arc<Estado>>().panel.lock().unwrap().posiciones = cargadas;

            if let Some(v) = ventana(app.handle()) {
                if let Some(h) = hwnd(&v) {
                    sistema::no_activar(h, true);
                }
                let app_ev = app.handle().clone();
                let v_ev = v.clone();
                v.on_window_event(move |event| {
                    if let WindowEvent::Moved(pos) = event {
                        let estado = app_ev.state::<Arc<Estado>>();
                        if estado.moviendo_app.load(Ordering::SeqCst) {
                            return;
                        }
                        {
                            let mut p = estado.panel.lock().unwrap();
                            if !p.visible || p.ultima_pos_app == Some((pos.x, pos.y)) {
                                return;
                            }
                            p.ultima_pos_app = None;
                        }
                        if let Ok(Some(monitor)) = v_ev.current_monitor() {
                            let clave = clave_monitor(&monitor);
                            let dx = pos.x - monitor.position().x;
                            let dy = pos.y - monitor.position().y;
                            let mut p = estado.panel.lock().unwrap();
                            p.en_posicion_manual = true;
                            if p.posiciones.get(&clave) != Some(&(dx, dy)) {
                                p.posiciones.insert(clave, (dx, dy));
                                p.posiciones_sucias = true;
                            }
                        }
                    }
                });
            }

            if let Some(p) = app.get_webview_window("principal") {
                let p_ev = p.clone();
                p.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        // Guarda dónde estaba antes de ocultarla (si la app se cierra de golpe, no se pierde).
                        let _ = p_ev.app_handle().save_window_state(estado_ventana());
                        let _ = p_ev.hide();
                    }
                });
            }

            let menu = menu_bandeja(app.handle())?;
            let mut bandeja = TrayIconBuilder::with_id("bandeja")
                .tooltip("On my Path")
                .menu(&menu)
                // Clic izquierdo: abre la app. El menú sale con el derecho.
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|icono, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        mostrar_principal(icono.app_handle());
                    }
                })
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "mostrar" => {
                        let texto = app.clipboard().read_text().unwrap_or_default();
                        mostrar_o_principal(app, texto, "bandeja");
                    }
                    "principal" => mostrar_principal(app),
                    "salir" => {
                        guardar_posiciones_si_cambiaron(app);
                        app.exit(0);
                    }
                    id => {
                        if let Some(vista) = id.strip_prefix("vista-") {
                            mostrar_principal(app);
                            let _ = app.emit_to("principal", "ir-a", vista);
                        }
                    }
                });
            if let Some(icono) = app.default_window_icon() {
                bandeja = bandeja.icon(icono.clone());
            }
            bandeja.build(app)?;

            vigilar_portapapeles(app.handle().clone());
            vigilar_raton(app.handle().clone());
            actualizar::vigilar(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            red::http_json,
            red::trade_limites,
            pob::pob_estado,
            pob::pob_build,
            pob::pob_delta,
            pob::pob_mods,
            registro::zona_actual,
            registro::sesion_actual,
            ocultar,
            configurar,
            ajustar_alto,
            ajustar_menu,
            configurar_atajos,
            configurar_captura,
            abrir_capturas,
            ajustar_ancho,
            restablecer_posicion,
            abrir_principal,
            abrir_url,
            actualizar::comprobar_actualizacion,
            actualizar::instalar_actualizacion
        ])
        .run(tauri::generate_context!())
        .expect("error al arrancar On my Path");
}

#[cfg(test)]
mod tests {
    #[test]
    fn reconoce_texto_de_item() {
        assert!(super::parece_item("Item Class: Rings\nRarity: Rare\nX\nY\n--------\nItem Level: 1"));
        assert!(super::parece_item("Clase de objeto: Anillos\r\nRareza: Raro\r\n--------"));
        assert!(!super::parece_item("hola\nmundo"));
    }

    #[test]
    fn el_raton_puede_llegar_al_panel_sin_que_se_oculte() {
        // Item en x=1700 y panel hasta x=900: se recorre el hueco de 800 px acercándose al panel.
        let mut minima = f64::INFINITY;
        for x in (900..=1700).rev().step_by(40) {
            let panel = (x - 900) as f64;
            minima = minima.min(panel);
            assert!(!super::raton_lejos((1700 - x) as f64, panel, minima), "se oculta en x={x}");
        }
        // Dentro del panel no se oculta; al salir y apartarse, sí.
        assert!(!super::raton_lejos(900.0, 0.0, 0.0));
        assert!(!super::raton_lejos(900.0, 200.0, 0.0));
        assert!(super::raton_lejos(900.0, 230.0, 0.0));
        // Alejarse del item en dirección contraria al panel lo oculta.
        assert!(super::raton_lejos(230.0, 1030.0, 800.0));
    }

    #[test]
    fn reconoce_los_huecos_de_equipo() {
        let r = (0, 0, 1920, 1080);
        assert_eq!(super::lado_equipo((1350.0, 250.0), r), Some("izq")); // arma
        assert_eq!(super::lado_equipo((1830.0, 250.0), r), Some("der")); // mano izquierda
        assert_eq!(super::lado_equipo((1600.0, 700.0), r), None); // mochila
        assert_eq!(super::lado_equipo((400.0, 300.0), r), None); // alijo
        assert_eq!(super::lado_equipo((1920.0 + 2560.0 - 800.0, 330.0), (1920, 0, 2560, 1440)), Some("izq"));
    }

    #[test]
    fn limita_panel_dentro_del_monitor() {
        assert_eq!(super::limitar_en_monitor(2000, 900, 460, 300, 0, 0, 1920, 1080), (1460, 780));
        assert_eq!(super::limitar_en_monitor(-2000, -50, 460, 300, -1920, 0, 1920, 1080), (-1920, 0));
    }

    #[test]
    fn calcula_distancia_al_panel() {
        assert_eq!(super::distancia_a_rect(150.0, 150.0, 100.0, 100.0, 200.0, 200.0), 0.0);
        assert_eq!(super::distancia_a_rect(250.0, 150.0, 100.0, 100.0, 200.0, 200.0), 50.0);
        assert_eq!(super::distancia_a_rect(203.0, 204.0, 100.0, 100.0, 200.0, 200.0), 5.0);
    }
}

#[cfg(test)]
mod pruebas_atajos {
    use super::*;

    #[test]
    fn lee_los_atajos_que_manda_la_interfaz() {
        assert_eq!(leer_atajo("").unwrap(), None);
        assert_eq!(leer_atajo("Escape").unwrap(), Some(Shortcut::new(None, Code::Escape)));
        let a = leer_atajo("Ctrl+Alt+KeyD").unwrap().unwrap();
        assert_eq!(a.key, Code::KeyD);
        assert!(leer_atajo("Shift+F2").unwrap().is_some());
        assert!(leer_atajo("Ctrl+Nada").is_err());
    }
}
