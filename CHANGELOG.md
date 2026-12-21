# Registro de cambios

## 0.3.6 — 21/12/2026

- «Listas» se abre con un icono junto al engranaje de tu perfil. La pestaña Reels ya no se convierte en «Listas» y desaparece el botón flotante.
- La pestaña Reels se oculta con su hueco: los 4 iconos que quedan se reparten el ancho de la barra.
- Con «Listas» abierta, la barra inferior se ve y se puede usar; tocar un icono cierra «Listas».
- El botón de volver de Safari cierra «Listas» y, después de abrir una cuenta desde ella, vuelve a ella.
- Actualización automática desde GitHub (`@updateURL` y `@downloadURL`).

## 0.3.5 — 21/12/2026

- «No me siguen»: casilla para marcar cuentas como revisadas. Bajan a un bloque «Revisadas (N)» al final y el número de la pestaña no las cuenta. Entran en las copias de seguridad.

## 0.3.4 — 21/12/2026

- Fotos de perfil en las listas. Se guarda su URL y se renueva con cada descarga; si ha caducado, se ven las iniciales.

## 0.3.3 — 21/12/2026

- «Actualizar ahora» vuelve a esperar 1 hora entre intentos.

## 0.3.2 — 21/12/2026

- Versión de prueba: «Actualizar ahora» esperaba solo 1 minuto entre intentos, para repetir una descarga cortada. Se deshizo en la 0.3.3.

## 0.3.1 — 21/12/2026

- Si la página se recarga a mitad de una descarga, «Listas» lo indica en «Último intento» en vez de quedarse en «Todavía no hay datos».

## 0.3.0 — 20/12/2026

- Sección «Listas» dentro de Instagram, con las pestañas «No me siguen», «Me han dejado de seguir» y «Ajustes», y un buscador.
- Lectura de las listas solo con peticiones `GET`, con pausas, al abrir «Listas»: comprobación rápida o descarga completa cada 72 horas, y «Actualizar ahora» como mucho una vez por hora.
- Confirmación de hasta 20 bajas por actualización.
- Ante cualquier señal de Instagram, la lectura para y no vuelve a actualizar sola durante 24 horas.
- Ajustes de los filtros, horas entre descargas completas, modo depuración (desactivado por defecto) y copias de seguridad (exportar, importar y borrar).

## 0.2.2 — 20/12/2026

- Reels enviados por DM: se bloquea el scroll del visor en vez de ocultar los sugeridos, que el visor seguía pidiendo sin parar.
- Tras un cambio de página, lo oculto no vuelve a mostrarse durante 2 segundos. Evita que la cuadrícula de Explorar se vea un instante al salir de la búsqueda.

## 0.2.1 — 20/12/2026

- Reels enviados por DM: se ve el reel del DM, pero no los sugeridos que vienen detrás.

## 0.2.0 — 20/12/2026

- Filtros: inicio en «Following», sin anuncios, sin sugerencias, sin pestaña Reels, `/reels/` lleva al feed de seguidos, sin reels sugeridos tras un reel suelto, Explorar solo con la búsqueda y sin avisos para abrir la app.
- Cierre automático de los diálogos «Add Instagram to your Home screen», «Turn on Notifications» y «Save your login info».
- Panel de depuración con el registro y «Copiar diagnóstico».

## 0.1.0 — 20/12/2026

- Script de reconocimiento: comprobaciones de la sesión, de la política de seguridad de contenidos (CSP) y de la navegación de Instagram, para preparar los filtros.
