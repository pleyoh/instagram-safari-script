# Instagram limpio

Userscript para la web móvil de Instagram en Safari (iPhone), con la app [Userscripts](https://github.com/quoid/userscripts).

- Quita Reels, Explorar, anuncios, sugerencias y avisos para abrir la app.
- El inicio muestra solo a la gente que sigues.
- Añade una sección «Listas» con quién no te sigue de vuelta y quién te ha dejado de seguir.

El script solo lee: hace peticiones `GET` a `www.instagram.com` con tu sesión. No sigue, no deja de seguir, no da «me gusta» ni escribe nada. Los datos se guardan solo en el iPhone, dentro de Userscripts.

Probado en iPhone con Safari 27 y Userscripts 1.8.6, con Instagram en inglés y menos de 1.000 seguidores y seguidos.

## Qué hace

### Filtros

- **Inicio:** siempre el feed «Following», solo con las cuentas que sigues. «Home» y `instagram.com/` llevan ahí.
- **Anuncios:** oculta las publicaciones «Sponsored» o «Ad» y las que tienen señales de anuncio. Las colaboraciones pagadas («Paid partnership») de cuentas que sigues se ven, salvo que actives su ajuste.
- **Sugerencias:** oculta las publicaciones de cuentas que no sigues, los bloques «Suggested…» y todo lo que va después de «You're all caught up».
- **Reels:** oculta la pestaña Reels y lleva `/reels/` al feed de seguidos. En un reel suelto o enviado por DM, se ve ese reel pero no los sugeridos que vienen detrás. Los reels de cuentas que sigues se ven en el feed, salvo que actives su ajuste.
- **Explorar:** queda solo el campo de búsqueda con sus resultados (cuentas, etiquetas y lugares), sin la cuadrícula.
- **Avisos de la app:** oculta «Use the app» y «Open in app», y cierra el diálogo «Add Instagram to your Home screen». También cierra «Turn on Notifications» y «Save your login info».

Mensajes, perfil, historias, actividad, crear publicación e Insights funcionan como siempre.

### Listas

Una capa dentro de Instagram con tres pestañas:

- **No me siguen:** cuentas que sigues y que no te siguen. Cada una lleva una casilla para marcarla como revisada; las revisadas bajan a un bloque «Revisadas (N)» al final, y el número de la pestaña cuenta solo las que no lo están.
- **Me han dejado de seguir:** cuentas que te seguían en la actualización anterior y ya no, agrupadas por la fecha en que se detectó.
- **Ajustes:** los interruptores de los filtros, las copias de seguridad y la depuración.

## Instalación

1. Pon tu cuenta de Instagram en inglés, en la configuración de idioma de la app o de la web. Los filtros buscan los textos de la interfaz en inglés; si está en otro idioma, «Listas» lo avisa arriba.
2. Instala Userscripts desde la App Store y ábrela una vez.
3. Activa la extensión en Ajustes → Apps → Safari → Extensiones → Userscripts (en versiones antiguas de iOS, Ajustes → Safari → Extensiones). Permítela en `www.instagram.com` con «Permitir siempre».
4. Abre en Safari <https://raw.githubusercontent.com/pleyoh/instagram-plus-vanilla/main/instagram-limpio.user.js>, abre Userscripts desde el menú de extensiones de Safari y acepta la instalación.
5. Crea el icono de la pantalla de inicio: abre <https://www.instagram.com/?variant=following> en Safari → Compartir → Añadir a pantalla de inicio, y **desactiva «Abrir como app web»**. Con esa opción activada, Safari no ejecuta las extensiones y el script no funciona.
6. (Opcional) Crea un segundo icono que abre directamente «Listas», de la misma forma, con <https://www.instagram.com/?variant=following#listas>.

### Actualizar

Userscripts compara la versión instalada con la de `instagram-limpio.meta.js` en este repositorio y descarga la nueva. Si no llega sola, repite el paso 4: reinstalar desde la misma URL conserva los datos.

Antes de instalar desde una URL distinta (por ejemplo, otra copia del script), exporta una copia de seguridad.

## Uso

### Abrir «Listas»

- Con el icono de lista que aparece junto al engranaje, arriba en tu perfil.
- Con una URL que acabe en `#listas` (el icono del paso 6 de la instalación).

La barra inferior de Instagram sigue visible: tocar un icono cierra «Listas» y te lleva a esa sección. «Cerrar» o el botón de volver de Safari la cierran. Si abres una cuenta desde «Listas», al volver atrás vuelves a «Listas».

### Cuándo se actualizan las listas

Solo al abrir «Listas» o con «Actualizar ahora». Nunca en segundo plano.

- **Al abrir «Listas»:**
  - si el último intento fue hace menos de 1 hora, no se pide nada;
  - si no hay ninguna descarga completa, o la última tiene más de 72 horas (se puede cambiar en Ajustes), se descargan las dos listas enteras;
  - si no, se hace una comprobación rápida: tus contadores y la primera página de seguidores, completada con la lista guardada. Los seguidos solo se descargan si ha cambiado su número.
- **«Actualizar ahora»:** descarga completa, como mucho una vez por hora. El botón muestra cuánto falta.
- **Duración:** unos 5 segundos por cada 12 cuentas. Con 500 seguidores y 90 seguidos, la descarga completa tarda unos 4 o 5 minutos. Durante la descarga, «Listas» muestra el progreso y el tiempo estimado.
- **Durante la descarga**, mantén la pantalla encendida. Si Safari pasa a segundo plano, la descarga sigue al volver, salvo que hayan pasado más de 10 minutos.
- **Si algo falla**, los datos anteriores no cambian y «Listas» muestra el motivo en «Último intento: …».

### Me han dejado de seguir

Tras cada actualización, cada cuenta que falta en tus seguidores se comprueba una a una, hasta 20 por actualización:

- sin etiqueta: sigue existiendo y ya no te sigue;
- «Cuenta no disponible»: no se encuentra. Puede estar desactivada o borrada, o haberte bloqueado;
- «Sin confirmar»: había más de 20 y no se ha comprobado.

También aparecen las cuentas que hayas eliminado tú de tus seguidores. La primera actualización solo guarda las listas; las bajas se ven a partir de la siguiente.

Si dejas de seguir a alguien desde «No me siguen», seguirá en la lista hasta la próxima actualización.

### Copias de seguridad

En Ajustes → Copia de seguridad:

- **Exportar copia:** abre el menú de compartir (por ejemplo, «Guardar en Archivos»). Si no está disponible, la copia va al portapapeles.
- **Importar copia:** sustituye las listas, el historial, las cuentas revisadas y los ajustes por los del archivo.
- **Borrar datos:** borra las listas, el historial y las cuentas revisadas. Los ajustes se conservan.

Los datos solo están en este iPhone: exporta una copia de vez en cuando.

## Ajustes

| Ajuste | Por defecto |
|---|---|
| Ocultar anuncios | Sí |
| Ocultar colaboraciones pagadas | No |
| Ocultar sugerencias | Sí |
| Ocultar la pestaña de Reels | Sí |
| Llevar /reels/ al feed de seguidos | Sí |
| Cortar los reels sugeridos tras un reel suelto o de DM | Sí |
| Ocultar los reels del feed | No |
| Ocultar Explorar (la búsqueda sigue) | Sí |
| Ocultar los avisos para abrir la app | Sí |
| Horas entre descargas completas automáticas | 72 |
| Modo depuración | No |

El inicio en «Following» y el cierre de «Turn on Notifications» y «Save your login info» no tienen ajuste: están siempre activos.

## Riesgos

- **Lectura automática de las listas.** Usa tu sesión, y las condiciones de Instagram prohíben el acceso automatizado. Ha habido cierres de sesión forzados con herramientas parecidas (septiembre de 2026). El script lo reduce:
  - solo hace peticiones `GET`, con pausas de 1,5 a 4 segundos entre ellas y de 20 a 40 segundos cada 15;
  - solo lee al abrir «Listas» o con «Actualizar ahora», y cada una como mucho una vez por hora;
  - ante cualquier señal de Instagram (error 401, 403 o 429, una página de verificación o de inicio de sesión, «please wait»), para y no vuelve a actualizar solo durante 24 horas.

  Si Instagram te avisa o cierra la sesión, deja de abrir «Listas» unos días.
- **Datos solo en el iPhone.** Si borras Userscripts o pierdes el iPhone, se pierden. Exporta copias.
- **Cambios en la web de Instagram.** Cuando Instagram cambie su web, algunas reglas dejarán de funcionar y habrá que ajustarlas (ver «Mantenimiento»).
- **Userscripts.** Tiene un fallo conocido en iOS que vacía su carpeta de scripts (mitigado en la versión 1.8.4). Si desaparece el script, reinstálalo e importa tu copia.

## Problemas frecuentes

- **Los filtros no ocultan nada, o «Listas» dice que Instagram no está en inglés.** Pon tu cuenta en inglés (paso 1 de la instalación) y recarga.
- **El script no hace nada.** Comprueba que Userscripts está activada y permitida en `www.instagram.com`. Si entras desde un icono de la pantalla de inicio, créalo de nuevo con «Abrir como app web» desactivado.
- **No veo el icono de «Listas» en mi perfil.** Solo sale en tu propio perfil, junto al engranaje. Si no está, recarga la página.
- **«Último intento: no terminó (la página se recargó o se cerró a mitad)».** La página se recargó durante la descarga. Vuelve a intentarlo cuando «Actualizar ahora» lo permita, con la pantalla encendida.
- **«Instagram frenó la última lectura».** No habrá actualizaciones automáticas hasta la hora que indica. Puedes usar «Actualizar ahora», pero Instagram puede volver a frenarla; es mejor esperar.
- **«Los datos guardados son de otra cuenta».** Has iniciado sesión con otra cuenta. Vuelve a la tuya, o borra los datos desde «Listas» si quieres empezar con la nueva.
- **Algo de lo que se ocultaba vuelve a aparecer.** Instagram ha cambiado su web. Activa «Modo depuración», reproduce el problema y pulsa «Copiar diagnóstico» (ver «Mantenimiento»).

## Mantenimiento

### Depuración

Con «Modo depuración» activado sale un botón «IGL» en el borde derecho. Abre un panel con las últimas 200 líneas del registro:

- qué regla ha ocultado cada cosa (`oculto [regla] …`);
- los cambios de ruta;
- las peticiones de «Listas», con su estado y duración;
- los errores.

«Copiar diagnóstico» copia el registro sin nombres de usuario, ids ni valores de parámetros de las URL, para poder compartirlo.

### Actualizar las reglas

Todo está en `instagram-limpio.user.js`. Cuando algo deja de funcionar, normalmente basta con tocar una de estas partes:

- `LABELS`: los textos de la interfaz de Instagram en inglés y los `aria-label` de los iconos.
- `SEL`: los selectores (por `href`, `aria-label` y `role`).
- `RULES`: una entrada por filtro, con un comentario que dice qué oculta y por qué. Cada regla tiene un `id` (el que sale en el registro), un `setting` (el ajuste que la activa), unas `routes` (dónde actúa) y una `action`: `redirect`, `css`, `hide`, `lock` (bloquea el scroll) o `click` (pulsa un botón).

Usa `href`, `aria-label`, `role` y textos visibles. No uses nunca las clases de Instagram: están ofuscadas y cambian con cada despliegue.

### Publicar una versión

1. Sube `@version` en la cabecera de `instagram-limpio.user.js`.
2. Copia la cabecera a `instagram-limpio.meta.js`, que debe ser idéntica:

   ```sh
   sed -n '1,/==\/UserScript==/p' instagram-limpio.user.js > instagram-limpio.meta.js
   ```

3. Anota el cambio en `CHANGELOG.md`.
4. Sube los cambios a la rama `main`.

### Probar en el iPhone antes de publicar

Sirve la carpeta desde el ordenador, con el iPhone en la misma wifi. El servidor tiene que declarar `charset=utf-8`; si no, Safari estropea los acentos:

```sh
python -c "import http.server as h; h.SimpleHTTPRequestHandler.extensions_map['.js'] = 'text/javascript; charset=utf-8'; h.test(HandlerClass=h.SimpleHTTPRequestHandler, port=8000, bind='0.0.0.0')"
```

Abre `http://<ip-del-ordenador>:8000/instagram-limpio.user.js` en Safari e instálalo con Userscripts. Windows puede pedir permiso en el cortafuegos.

En el ordenador, el script funciona con Violentmonkey y la emulación de iPhone de las herramientas de desarrollo. Sin las funciones `GM.*`, guarda los datos en `localStorage`.
