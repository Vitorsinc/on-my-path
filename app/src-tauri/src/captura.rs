//! Captura de la ventana del juego: una por cada pulsación del atajo, guardada como PNG en el equipo.
//! No se envía ninguna tecla al juego ni se lee su memoria: es una foto de lo que se ve en pantalla.

use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

/// Capturas que se conservan; las más viejas se borran.
const MAXIMO: usize = 40;

pub fn carpeta(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("capturas");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Captura el rectángulo (x, y, ancho, alto) de la pantalla y lo guarda en la carpeta de capturas.
pub fn guardar(app: &AppHandle, (x, y, ancho, alto): (i32, i32, i32, i32)) -> Result<PathBuf, String> {
    let rgb = crate::sistema::capturar(x, y, ancho, alto).ok_or("No se pudo capturar la pantalla")?;
    let dir = carpeta(app)?;
    let ahora = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
    let ruta = dir.join(format!("captura-{ahora}.png"));
    escribir_png(&ruta, &rgb, ancho as u32, alto as u32)?;
    podar(&dir);
    Ok(ruta)
}

fn escribir_png(ruta: &Path, rgb: &[u8], ancho: u32, alto: u32) -> Result<(), String> {
    let fichero = BufWriter::new(fs::File::create(ruta).map_err(|e| e.to_string())?);
    let mut codificador = png::Encoder::new(fichero, ancho, alto);
    codificador.set_color(png::ColorType::Rgb);
    codificador.set_depth(png::BitDepth::Eight);
    codificador
        .write_header()
        .and_then(|mut w| w.write_image_data(rgb))
        .map_err(|e| e.to_string())
}

/// Borra las capturas más viejas. Solo toca los ficheros que crea esta app (captura-*.png).
fn podar(dir: &Path) {
    let Ok(entradas) = fs::read_dir(dir) else { return };
    let mut nuestras: Vec<PathBuf> = entradas
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("captura-") && n.ends_with(".png")))
        .collect();
    // El nombre lleva el instante, así que el orden alfabético es el cronológico.
    nuestras.sort();
    for vieja in nuestras.iter().rev().skip(MAXIMO) {
        let _ = fs::remove_file(vieja);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escribe_un_png_y_poda_solo_las_capturas() {
        let dir = std::env::temp_dir().join(format!("omp-captura-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("otro.txt"), "no se toca").unwrap();
        for i in 0..MAXIMO + 3 {
            escribir_png(&dir.join(format!("captura-{i:04}.png")), &[255, 0, 0, 0, 255, 0], 2, 1).unwrap();
        }
        podar(&dir);
        assert!(dir.join("otro.txt").exists());
        assert!(!dir.join("captura-0002.png").exists());
        assert!(dir.join("captura-0003.png").exists());
        assert!(fs::read(dir.join("captura-0003.png")).unwrap().starts_with(b"\x89PNG"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
