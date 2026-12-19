//! Llamadas a Windows: número de secuencia del portapapeles, ventana activa, mostrar el overlay sin
//! quitarle el foco al juego y abrir enlaces en el navegador. En otros sistemas hay versiones vacías
//! para que el proyecto compile (la app solo se distribuye para Windows).

#[cfg(windows)]
mod imp {
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, ClientToScreen, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, ReleaseDC, SelectObject, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, SRCCOPY,
    };
    use windows_sys::Win32::System::Diagnostics::Debug::MessageBeep;
    use windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC,
    };
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClientRect, GetForegroundWindow, GetWindowLongPtrW, GetWindowTextW, SetWindowLongPtrW, SetWindowPos, ShowWindow,
        GWL_EXSTYLE, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE,
        SW_SHOWNORMAL, WS_EX_NOACTIVATE,
    };

    /// true si hay pulsada alguna tecla que delate una copia hecha por otra herramienta (p. ej. PoE Overlay II copia
    /// el item mientras mantienes Alt+E). Solo consulta el estado del teclado; no envía nada al juego.
    pub fn otra_tecla_pulsada() -> bool {
        // SAFETY: GetAsyncKeyState solo lee el estado de una tecla virtual.
        let pulsada = |vk: i32| (unsafe { GetAsyncKeyState(vk) } as u16) & 0x8000 != 0;
        let con_alt = pulsada(0x12);
        (0x08..=0xFE).any(|vk| super::tecla_ajena(vk, con_alt) && pulsada(vk))
    }

    fn tecla(vk: u16, soltar: bool) -> INPUT {
        // SAFETY: MapVirtualKeyW solo traduce un código de tecla.
        let scan = unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) } as u16;
        let ki = KEYBDINPUT { wVk: vk, wScan: scan, dwFlags: if soltar { KEYEVENTF_KEYUP } else { 0 }, time: 0, dwExtraInfo: 0 };
        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki } }
    }

    /// Envía UN Ctrl+C a la ventana activa (quien llama comprueba que es el juego). Se tienen en cuenta los
    /// modificadores que el usuario mantiene por su atajo: Ctrl no se repite ni se suelta, Shift se suelta porque
    /// cambiaría la copia, y con Alt el juego hace su copia avanzada, que la app también entiende.
    pub fn enviar_copia() {
        const SHIFTS: [u16; 2] = [0xA0, 0xA1];
        const CTRL: u16 = 0x11;
        const C: u16 = 0x43;
        // SAFETY: GetAsyncKeyState solo lee el estado de una tecla virtual.
        let pulsada = |vk: u16| (unsafe { GetAsyncKeyState(vk as i32) } as u16) & 0x8000 != 0;
        let mut teclas: Vec<INPUT> = SHIFTS.into_iter().filter(|vk| pulsada(*vk)).map(|vk| tecla(vk, true)).collect();
        let con_ctrl = pulsada(CTRL);
        if !con_ctrl {
            teclas.push(tecla(CTRL, false));
        }
        teclas.push(tecla(C, false));
        teclas.push(tecla(C, true));
        if !con_ctrl {
            teclas.push(tecla(CTRL, true));
        }
        // SAFETY: puntero y longitud corresponden al vector, que vive durante la llamada.
        unsafe {
            SendInput(teclas.len() as u32, teclas.as_ptr(), std::mem::size_of::<INPUT>() as i32);
        }
    }

    /// Cambia cada vez que algún programa escribe en el portapapeles. Leerlo no lee el portapapeles.
    /// Aviso sonoro del sistema: confirma la captura sin tapar el juego con una ventana.
    pub fn pitido() {
        unsafe { MessageBeep(0x40) };
    }

    /// Copia una zona de la pantalla en píxeles RGB (3 bytes por píxel, de arriba abajo).
    pub fn capturar(x: i32, y: i32, ancho: i32, alto: i32) -> Option<Vec<u8>> {
        if ancho <= 0 || alto <= 0 || ancho > 16384 || alto > 16384 {
            return None;
        }
        let mut bgra = vec![0u8; ancho as usize * alto as usize * 4];
        let lineas = unsafe {
            let pantalla = GetDC(std::ptr::null_mut());
            if pantalla.is_null() {
                return None;
            }
            let memoria = CreateCompatibleDC(pantalla);
            let mapa = CreateCompatibleBitmap(pantalla, ancho, alto);
            let anterior = SelectObject(memoria, mapa);
            let copiado = BitBlt(memoria, 0, 0, ancho, alto, pantalla, x, y, SRCCOPY) != 0;
            // GetDIBits exige que el mapa de bits no esté seleccionado.
            SelectObject(memoria, anterior);
            let mut info: BITMAPINFO = std::mem::zeroed();
            info.bmiHeader = BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: ancho,
                biHeight: -alto, // negativo: la primera fila es la de arriba
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..std::mem::zeroed()
            };
            let lineas = if copiado {
                GetDIBits(memoria, mapa, 0, alto as u32, bgra.as_mut_ptr().cast(), &mut info, DIB_RGB_COLORS)
            } else {
                0
            };
            DeleteObject(mapa);
            DeleteDC(memoria);
            ReleaseDC(std::ptr::null_mut(), pantalla);
            lineas
        };
        (lineas == alto).then(|| bgra.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0]]).collect())
    }

    pub fn secuencia_portapapeles() -> u32 {
        unsafe { GetClipboardSequenceNumber() }
    }

    /// Título de la ventana que tiene el foco (el juego se llama "Path of Exile 2").
    pub fn titulo_ventana_activa() -> String {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return String::new();
            }
            let mut buf = [0u16; 256];
            let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            String::from_utf16_lossy(&buf[..n.max(0) as usize])
        }
    }

    /// Zona de juego (x, y, ancho, alto en px físicos) de la ventana activa.
    pub fn rect_ventana_activa() -> Option<(i32, i32, i32, i32)> {
        unsafe {
            let hwnd = GetForegroundWindow();
            let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let mut p = POINT { x: 0, y: 0 };
            if hwnd.is_null() || GetClientRect(hwnd, &mut r) == 0 || ClientToScreen(hwnd, &mut p) == 0 {
                return None;
            }
            (r.right > 0 && r.bottom > 0).then_some((p.x, p.y, r.right, r.bottom))
        }
    }

    /// Marca la ventana para que nunca se active: los clics funcionan pero el teclado sigue en el juego.
    pub fn no_activar(hwnd: isize, activo: bool) {
        unsafe {
            let h = hwnd as HWND;
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
            let nuevo = if activo { ex | WS_EX_NOACTIVATE as isize } else { ex & !(WS_EX_NOACTIVATE as isize) };
            SetWindowLongPtrW(h, GWL_EXSTYLE, nuevo);
        }
    }

    /// Muestra la ventana encima de todo sin quitarle el foco al juego.
    pub fn mostrar_sin_foco(hwnd: isize) {
        unsafe {
            let h = hwnd as HWND;
            ShowWindow(h, SW_SHOWNOACTIVATE);
            SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    }

    /// Oculta la ventana. Hace falta porque `mostrar_sin_foco` la muestra por fuera de Tauri, que sigue
    /// creyéndola oculta y entonces ignora su propio `hide()`.
    pub fn ocultar(hwnd: isize) {
        unsafe {
            ShowWindow(hwnd as HWND, SW_HIDE);
        }
    }

    pub fn abrir_en_navegador(url: &str) {
        let ancho: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();
        let verbo: Vec<u16> = "open".encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            ShellExecuteW(std::ptr::null_mut(), verbo.as_ptr(), ancho.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL);
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn enviar_copia() {}
    pub fn otra_tecla_pulsada() -> bool {
        false
    }
    pub fn secuencia_portapapeles() -> u32 {
        0
    }
    pub fn titulo_ventana_activa() -> String {
        String::new()
    }
    pub fn rect_ventana_activa() -> Option<(i32, i32, i32, i32)> {
        None
    }
    pub fn no_activar(_hwnd: isize, _activo: bool) {}
    pub fn mostrar_sin_foco(_hwnd: isize) {}
    pub fn ocultar(_hwnd: isize) {}
    pub fn abrir_en_navegador(url: &str) {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
    pub fn pitido() {}
    pub fn capturar(_x: i32, _y: i32, _ancho: i32, _alto: i32) -> Option<Vec<u8>> {
        None
    }
}

pub use imp::*;

/// Teclas que no forman parte de un Ctrl+C hecho a mano: todas menos los modificadores, la C y WASD, que se mantienen
/// para moverse. Con Alt, WASD sí cuentan: es el atajo de otra herramienta (Alt+D…).
#[cfg_attr(not(windows), allow(dead_code))]
fn tecla_ajena(vk: i32, con_alt: bool) -> bool {
    const PERMITIDAS: [i32; 13] = [0x10, 0x11, 0x12, 0x14, 0x43, 0x5B, 0x5C, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5];
    const WASD: [i32; 4] = [0x57, 0x41, 0x53, 0x44];
    !PERMITIDAS.contains(&vk) && (con_alt || !WASD.contains(&vk))
}

/// true si la ventana activa es el juego.
pub fn juego_activo() -> bool {
    let t = titulo_ventana_activa();
    t == "Path of Exile 2" || t.starts_with("Path of Exile")
}

/// Zona de juego si el juego es la ventana activa.
pub fn rect_juego_activo() -> Option<(i32, i32, i32, i32)> {
    if juego_activo() {
        rect_ventana_activa()
    } else {
        None
    }
}

#[cfg(test)]
mod pruebas {
    use super::tecla_ajena;

    #[test]
    fn moverse_con_wasd_no_parece_otra_herramienta() {
        for vk in [0x57, 0x41, 0x53, 0x44] {
            assert!(!tecla_ajena(vk, false));
            assert!(tecla_ajena(vk, true));
        }
        assert!(!tecla_ajena(0x43, false) && !tecla_ajena(0x11, false));
        assert!(tecla_ajena(0x45, false)); // E
    }
}
