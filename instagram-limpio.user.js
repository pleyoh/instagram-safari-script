// ==UserScript==
// @name         Instagram limpio
// @namespace    https://github.com/pleyoh/instagram-plus-vanilla
// @version      0.3.6
// @updateURL    https://raw.githubusercontent.com/pleyoh/instagram-plus-vanilla/main/instagram-limpio.meta.js
// @downloadURL  https://raw.githubusercontent.com/pleyoh/instagram-plus-vanilla/main/instagram-limpio.user.js
// @description  Sin Reels, sin Explorar, sin anuncios, inicio de seguidos y listas de seguidores.
// @match        https://www.instagram.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.setClipboard
// ==/UserScript==

// Fase 1: filtros (PLAN.md, sección 7). Fase 2: sección «Listas» (PLAN.md, sección 8, con los cambios de NOTES.md,
// «Afecta al plan»).
(() => {
  'use strict';

  // Estado en el instante de arranque (F7): se toma antes que nada.
  const START = {
    t: performance.now(),
    readyState: document.readyState,
    paints: performance.getEntriesByType('paint').map((e) => `${e.name} ${Math.round(e.startTime)} ms`),
  };

  // --- 1. DEFAULTS y ajustes ---

  const DEFAULTS = {
    logLines: 200,
    maxLabelLength: 60, // un texto más largo no es una etiqueta (pies de foto, comentarios)
    hiddenStreakLog: 10, // F3: se registra cada 10 publicaciones ocultas seguidas
    statsEveryMs: 5000, // cada cuánto se resume la duración de las pasadas
    slowPassMs: 50, // una pasada más lenta se registra sola
    redirectGuardMs: 5000, // dos recargas por redirección en menos de esto se tratan como un bucle
    routeGraceMs: 2000, // tras cambiar la URL, Instagram sigue mostrando la vista anterior un rato: no se destapa nada
    // Sincronización de «Listas» (PLAN.md, sección 8; NOTES.md, «Afecta al plan», 1 a 4).
    sync: {
      attemptGapMs: 60 * 60e3, // 1 h como mínimo entre intentos
      pageSize: 12, // el de la web (NOTES.md, punto 6)
      pauseMs: [1500, 4000], // entre peticiones
      longPauseMs: [20e3, 40e3],
      longPauseEvery: 15, // peticiones
      timeoutMs: 30e3,
      maxRetries: 2, // de una petición cortada por el segundo plano
      maxInterruptionMs: 10 * 60e3, // más tiempo en segundo plano descarta la sincronización
      lockMs: 24 * 60 * 60e3, // bloqueo de las automáticas tras una parada inmediata
      maxAccounts: 10000, // por lista
      integrityMargin: 0.03, // solo seguidores (NOTES.md, «Afecta al plan», 4)
      maxConfirmations: 20,
      maxEvents: 1000,
      secondsPerPage: 5, // media medida con este ritmo (NOTES.md, «Afecta al plan», 2)
      appIdFallback: '936619743392459', // el bueno se lee del HTML (NOTES.md, puntos 6 y 7)
      asbdId: '359341', // no está en el HTML ni se puede leer desde content (NOTES.md, «Afecta al plan», 1)
    },
    settings: {
      hideAds: true, // F2
      hidePaidPartnership: false, // F2
      hideSuggestions: true, // F3
      hideReelsTab: true, // F4
      redirectReels: true, // F4
      cutSuggestedReels: true, // F4: reel suelto y reel de DM
      hideFeedReels: false, // F4
      hideExplore: true, // F5
      hideAppPrompts: true, // F8
      fullSyncHours: 72, // descarga completa automática (NOTES.md, «Afecta al plan», 2)
      debug: false,
    },
  };
  const settings = { ...DEFAULTS.settings };

  // --- 2. LABELS: textos de la interfaz de Instagram en inglés ---

  const LABELS = {
    ad: ['Sponsored', 'Ad'],
    paidPartnership: 'Paid partnership',
    suggested: ['Suggested for you', 'Suggested posts', 'Suggested reels'],
    follow: ['Follow', 'Follow back'],
    caughtUp: "You're all caught up",
    openApp: ['Use the app', 'Open in app'],
    // Diálogos: [texto que los identifica, botón que se pulsa].
    addToHome: ['Add Instagram to your Home screen', 'Cancel'],
    notifications: ['Turn on Notifications', 'Not Now'],
    saveLogin: ['Save your login info', 'Not now'],
    // aria-label de los iconos.
    reelsIcon: 'Reels',
    homeIcon: 'Home',
  };

  // --- 3. STRINGS: interfaz propia ---

  const STRINGS = {
    toggle: 'IGL',
    analyze: 'Analizar vídeos',
    copy: 'Copiar diagnóstico',
    close: 'Cerrar',
    listas: 'Listas',
    tabs: { notBack: 'No me siguen', unfollowed: 'Me han dejado de seguir', settings: 'Ajustes' },
    search: 'Buscar @usuario o nombre',
    refresh: 'Actualizar ahora',
    refreshIn: (min) => `Actualizar ahora (en ${min} min)`,
    updated: (ago, followers, following) => `Actualizado ${ago} · ${followers} seguidores · ${following} seguidos`,
    noData: 'Todavía no hay datos.',
    loading: 'Cargando…',
    lastError: (text) => `Último intento: ${text}`,
    locked: (when) => `Instagram frenó la última lectura: no habrá actualizaciones automáticas hasta el ${when}.`,
    lockedManual: 'Si actualizas ahora, Instagram puede volver a frenarla.',
    lang: 'Instagram no está en inglés: los filtros que dependen de textos no funcionarán.',
    noSession: 'No hay sesión iniciada en Instagram.',
    otherAccount: 'Los datos guardados son de otra cuenta. No se actualizan para no mezclarlos; puedes borrarlos.',
    loadError: (text) => `No se han podido leer los datos guardados: ${text}`,
    keepAwake: 'Mantén la pantalla encendida.',
    eta: (min) => `Tiempo estimado: ~${min} min`,
    pause: (s) => `Pausa: ${s} s`,
    starting: 'Empezando…',
    readingCounts: 'Leyendo tus contadores…',
    progress: (label, n, total) => `${label} ${n} de ~${total}…`,
    confirming: (i, n) => `Confirmando bajas ${i} de ${n}…`,
    followers: 'Seguidores',
    following: 'Seguidos',
    verified: 'Verificada',
    private: 'Privada',
    notBackEmpty: 'Todas las cuentas que sigues te siguen.',
    reviewed: (n) => `Revisadas (${n})`,
    markReviewed: 'Revisada',
    noResults: 'Sin resultados.',
    firstSync: 'A partir de la próxima actualización verás quién te deja de seguir.',
    unfollowedNote:
      'Puede incluir cuentas desactivadas, borradas, que te han bloqueado o que has eliminado tú de tus seguidores. ' +
      'La confirmación marca como «Cuenta no disponible» las que ya no se encuentran, pero no puede saber el motivo.',
    between: (a, b) => `Entre el ${a} y el ${b}`,
    status: { unavailable: 'Cuenta no disponible', unconfirmed: 'Sin confirmar' },
    filters: 'Filtros',
    settingLabels: {
      hideAds: 'Ocultar anuncios',
      hidePaidPartnership: 'Ocultar colaboraciones pagadas',
      hideSuggestions: 'Ocultar sugerencias',
      hideReelsTab: 'Ocultar la pestaña de Reels',
      redirectReels: 'Llevar /reels/ al feed de seguidos',
      cutSuggestedReels: 'Cortar los reels sugeridos tras un reel suelto o de DM',
      hideFeedReels: 'Ocultar los reels del feed',
      hideExplore: 'Ocultar Explorar (la búsqueda sigue)',
      hideAppPrompts: 'Ocultar los avisos para abrir la app',
    },
    fullSyncHours: 'Horas entre descargas completas automáticas',
    debugTitle: 'Depuración',
    debug: 'Modo depuración',
    backup: 'Copia de seguridad',
    export: 'Exportar copia',
    import: 'Importar copia',
    wipe: 'Borrar datos',
    confirmWipe: '¿Borrar las listas y el historial guardados? Los ajustes se conservan.',
    exported: 'Copia copiada al portapapeles.',
    imported: 'Copia importada.',
    importError: (text) => `No se ha podido importar: ${text}`,
    invalidBackup: 'el archivo no es una copia válida',
    wiped: 'Datos borrados.',
    errNetwork: 'Error de red. Los datos anteriores no cambian.',
    errServer: (status) => `Instagram ha fallado (HTTP ${status}). Los datos anteriores no cambian.`,
    errUnexpected: (detail) => `Respuesta inesperada de Instagram (${detail}). Los datos anteriores no cambian.`,
    errCounts: 'No se han podido leer tus contadores del perfil. Si has cambiado de @, abre tu perfil y vuelve a probar.',
    errUsername: 'No se encuentra tu @. Abre tu perfil y vuelve a probar.',
    errIntegrity: (detail) => `Faltan cuentas en la lista de seguidores (${detail}); no se guarda nada.`,
    errTooMany: 'Una lista pasa de 10.000 cuentas: se cancela.',
    errInterrupted: 'Safari estuvo más de 10 minutos en segundo plano: se descarta la sincronización.',
    errCut: 'no terminó (la página se recargó o se cerró a mitad). Los datos anteriores no cambian.',
    stop: (detail) => `Instagram ha frenado la lectura (${detail}).`,
    stopHtml: 'ha respondido con una página en vez de datos; también puede ser que la cabecera X-ASBD-ID haya caducado',
  };

  const SEL = {
    post: 'article',
    postLink: 'a[href*="/p/"], a[href*="/reel/"]',
    reelLink: 'a[href*="/reel/"]',
    reelItem: '[data-reel-type]',
    adLink: 'a[href*="l.instagram.com/"], a[href*="l.facebook.com/"]',
    buttons: 'button, [role="button"]',
    dialog: '[role="dialog"]',
    search: 'input[type="search"]',
    nav: `svg[aria-label="${LABELS.homeIcon}"]`,
    reelsTab: `a[href^="/reels/"]:has(svg[aria-label="${LABELS.reelsIcon}"])`,
    settingsLink: 'header a[href^="/accounts/settings/"]', // engranaje de la cabecera: solo está en mi perfil
  };

  const ROUTES = {
    home: /^\/$/,
    reels: /^\/reels(\/|$)/,
    explore: /^\/explore\/?$/,
    reel: /^\/reel\/[^/]+\/?$/,
    direct: /^\/direct\//,
  };

  // Icono de «Listas»: tres líneas con viñeta.
  const LISTAS_PATH = 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01';

  // --- 4. RULES ---
  // action: 'redirect' (router), 'css' (CSS propio en el estilo base), 'hide' (marca data-igl-hidden), 'lock' (marca
  // data-igl-lock: sin scroll) o 'click' (pulsa un botón).
  // routes: sobre location.pathname; sin routes, en todas. setting: ajuste que la activa; sin él, siempre activa.
  // Si varias reglas 'hide' coinciden en un elemento, cuenta la primera de la lista.
  const RULES = [
    // F1. El icono abre /?variant=following; esto cubre «/» sin variant y «For you» (la flecha de la cabecera lleva a variant=home).
    {
      id: 'home-following',
      desc: 'Inicio sin variant o «For you» → feed de seguidos',
      routes: ROUTES.home,
      action: 'redirect',
      test: (url) => ['', 'home'].includes(url.searchParams.get('variant') ?? ''),
    },
    // F4. El visor de /reels/ encadena reels sugeridos (NOTES.md, punto 5).
    {
      id: 'reels-redirect',
      desc: '/reels/ y subrutas → feed de seguidos',
      setting: 'redirectReels',
      routes: ROUTES.reels,
      action: 'redirect',
      test: () => true,
    },
    // F4. Se reconoce por href y aria-label, así que va en el estilo base y no parpadea.
    {
      id: 'reels-tab',
      desc: 'Pestaña Reels',
      setting: 'hideReelsTab',
      action: 'css',
      css: `${SEL.reelsTab}{display:none!important}`,
    },
    // F4. Sin su hueco, los iconos que quedan se reparten el ancho (NOTES.md, «Afecta al plan», 12).
    {
      id: 'reels-tab-slot',
      desc: 'Hueco de la pestaña Reels en la barra',
      setting: 'hideReelsTab',
      action: 'hide',
      find: findReelsTabSlot,
    },
    // F3. Lo que sigue es contenido sugerido. Ocultarlo de una vez, con el indicador de carga, hace que el feed deje de pedir páginas.
    {
      id: 'caught-up',
      desc: "Todo lo que sigue a «You're all caught up»",
      setting: 'hideSuggestions',
      routes: ROUTES.home,
      action: 'hide',
      find: findAfterCaughtUp,
    },
    // F3. Carruseles «Suggested …» (de cuentas o de publicaciones) que no están dentro de un article.
    {
      id: 'suggested-block',
      desc: 'Bloque «Suggested …» del feed',
      setting: 'hideSuggestions',
      routes: ROUTES.home,
      action: 'hide',
      find: findSuggestedBlocks,
    },
    // F2. Etiqueta de los anuncios. Sin comprobar: no ha salido ninguno (NOTES.md, punto 4).
    {
      id: 'ad',
      desc: 'Publicación «Sponsored» o «Ad»',
      setting: 'hideAds',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => LABELS.ad.some((t) => p.texts.has(t))),
    },
    // F2. Señal secundaria: Instagram no enlaza URL externas en las publicaciones; los anuncios sí (botón de llamada a la acción).
    {
      id: 'ad-link',
      desc: 'Publicación con enlace de redirección publicitaria',
      setting: 'hideAds',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => p.adLink),
    },
    // F3. Publicación sugerida suelta, con su etiqueta.
    {
      id: 'suggested-post',
      desc: 'Publicación «Suggested …»',
      setting: 'hideSuggestions',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => LABELS.suggested.some((t) => p.texts.has(t))),
    },
    // F3. Cuenta que no sigo: la publicación lleva un botón «Follow» junto al nombre (NOTES.md, punto 4).
    {
      id: 'not-following',
      desc: 'Publicación de una cuenta que no sigo',
      setting: 'hideSuggestions',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => LABELS.follow.some((t) => p.buttons.has(t))),
    },
    // F2. Señal secundaria: todas las publicaciones llevan <time>; un anuncio pone «Sponsored» en su lugar (NOTES.md, punto 4).
    // Los article sin enlaces son marcadores de carga y no cuentan.
    {
      id: 'ad-no-time',
      desc: 'Publicación sin fecha (<time>)',
      setting: 'hideAds',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => p.hasLinks && !p.hasTime),
    },
    // F2. Colaboración pagada de una cuenta que sigo: se ve salvo que se active el ajuste.
    {
      id: 'paid-partnership',
      desc: 'Publicación «Paid partnership»',
      setting: 'hidePaidPartnership',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => [...p.texts].some((t) => t.startsWith(LABELS.paidPartnership))),
    },
    // F4. Reels de cuentas que sigo dentro del feed (desactivado por defecto).
    {
      id: 'feed-reel',
      desc: 'Reel en el feed',
      setting: 'hideFeedReels',
      routes: ROUTES.home,
      action: 'hide',
      find: postRule((p) => p.isReel),
    },
    // F5. En /explore/ solo queda el buscador. tags/ y locations/ son resultados de búsqueda y no se tocan.
    {
      id: 'explore-grid',
      desc: 'Cuadrícula de Explorar',
      setting: 'hideExplore',
      routes: ROUTES.explore,
      action: 'hide',
      find: findExploreGrid,
    },
    // F4. /reel/{código}/ muestra un solo vídeo más un enlace a otro reel (NOTES.md, punto 5): ese enlace es la sugerencia.
    {
      id: 'reel-suggested',
      desc: 'Enlace a otro reel desde un reel suelto',
      setting: 'cutSuggestedReels',
      routes: ROUTES.reel,
      action: 'hide',
      find: findOtherReelLinks,
    },
    // F4 (NOTES.md, «Afecta al plan», 8). Un reel de DM se abre en un visor con scroll-snap que encadena sugeridos;
    // el reel del DM va primero y ocupa todo el visor (NOTES.md, punto 5). Se bloquea el scroll en vez de ocultar los
    // sugeridos: ocultos no ocupan sitio y el visor pide más sin parar (0.2.1).
    {
      id: 'dm-suggested-reels',
      desc: 'Visor de reels de DM sin scroll',
      setting: 'cutSuggestedReels',
      routes: ROUTES.direct,
      action: 'lock',
      find: findDmReelViewer,
    },
    // F8. Franja fija «Use the app» encima de la barra inferior. No bloquea el scroll: basta con ocultarla.
    {
      id: 'app-banner',
      desc: 'Franja «Use the app»',
      setting: 'hideAppPrompts',
      action: 'hide',
      find: findAppBanners,
    },
    // F8. Diálogo que bloquea el scroll: ocultarlo no basta. Se pulsa «Cancel» e Instagram lo recuerda (NOTES.md, «Afecta al plan», 5).
    {
      id: 'add-to-home',
      desc: 'Diálogo «Add Instagram to your Home screen?»',
      setting: 'hideAppPrompts',
      action: 'click',
      find: () => dialogButton(LABELS.addToHome),
    },
    // Fuera de F8, decidido en NOTES.md («Afecta al plan», 6): bloquea el scroll; se pulsa «Not Now».
    {
      id: 'notifications',
      desc: 'Diálogo «Turn on Notifications»',
      action: 'click',
      find: () => dialogButton(LABELS.notifications),
    },
    // Igual que el anterior.
    {
      id: 'save-login',
      desc: 'Diálogo «Save your login info?»',
      action: 'click',
      find: () => dialogButton(LABELS.saveLogin),
    },
  ];

  // --- Utilidades ---

  const hasGM = typeof GM !== 'undefined';

  const clean = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();

  const isActive = (rule, path) => (!rule.setting || settings[rule.setting]) && (!rule.routes || rule.routes.test(path));

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function once(fn) {
    let done = false;
    let value;
    return () => {
      if (!done) {
        done = true;
        value = fn();
      }
      return value;
    };
  }

  // Texto normalizado si es corto (posible etiqueta); si no, ''.
  function shortText(raw) {
    if (raw.length > DEFAULTS.maxLabelLength * 2) return '';
    const text = clean(raw);
    return text.length <= DEFAULTS.maxLabelLength ? text : '';
  }

  // --- 5. Estilo base ---
  // Un bloque por regla: si uno no es válido, no invalida los demás.

  const ATTR = { hide: 'data-igl-hidden', lock: 'data-igl-lock', listas: 'data-igl-listas' };

  function baseCss() {
    return [
      `[${ATTR.hide}]{display:none!important}`,
      `[${ATTR.lock}]{overflow:hidden!important}`,
      // Con «Listas» abierta, el fondo no se desplaza (PLAN.md, sección 8, «Acceso»).
      `html[${ATTR.listas}],html[${ATTR.listas}] body{overflow:hidden!important}`,
      ...RULES.filter((r) => r.action === 'css' && isActive(r, '')).map((r) => r.css),
    ].join('\n');
  }

  // --- 6. Router ---

  let lastHref = '';
  let routeChangedAt = 0;

  function followingUrl(from) {
    const url = new URL('/', location.origin);
    const hl = from.searchParams.get('hl'); // ?hl=en, para probar en inglés (NOTES.md, «Métodos»)
    if (hl) url.searchParams.set('hl', hl);
    url.searchParams.set('variant', 'following');
    url.hash = from.hash; // lo necesita #listas
    return url.href;
  }

  function redirectRule(url) {
    if (url.origin !== location.origin) return null;
    return RULES.find((r) => r.action === 'redirect' && isActive(r, url.pathname) && r.test(url)) ?? null;
  }

  // Carga real o cambio de ruta que no viene de un clic: recarga con location.replace, sin ensuciar el historial.
  function checkRoute() {
    if (location.href === lastHref) return false;
    lastHref = location.href;
    // Barra de Instagram con la capa abierta, o volver a #listas desde otra ruta (ahí no hay hashchange).
    if (location.hash === LISTAS_HASH) openLists();
    else closeLists();
    routeChangedAt = performance.now();
    setTimeout(schedule, DEFAULTS.routeGraceMs); // al acabar la espera, se destapa lo que ya no toca
    streakLogged = 0;
    log(`ruta: ${location.pathname}${location.search}`);
    const rule = redirectRule(new URL(location.href));
    if (!rule) return false;
    const last = Number(sessionStorage.getItem('igl-redirect-at')) || 0;
    if (Date.now() - last < DEFAULTS.redirectGuardMs) {
      log(`[${rule.id}] redirección omitida: hubo otra hace menos de ${DEFAULTS.redirectGuardMs / 1000} s`);
      return false;
    }
    sessionStorage.setItem('igl-redirect-at', String(Date.now()));
    log(`[${rule.id}] redirige`);
    location.replace(followingUrl(new URL(location.href)));
    return true;
  }

  // En fase de captura, antes que React (F1 y F4): un clic en un enlace que se redirigiría (pestaña «Home», enlaces a
  // /reels/) navega sin recargar, con pushState y un popstate sintético (NOTES.md, punto 9).
  function onClick(e) {
    const link = e.target.closest?.('a[href]');
    if (!link) return;
    const url = new URL(link.getAttribute('href'), location.href);
    const rule = redirectRule(url);
    if (!rule) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const href = followingUrl(url);
    log(`[${rule.id}] clic interceptado`);
    if (href === location.href) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  }

  // --- 7. Motor de filtros ---
  // Una pasada por fotograma como mucho. Cada pasada recalcula todo lo que se oculta y lo aplica, porque React recicla nodos.

  const postCache = new WeakMap(); // article → lo leído; se invalida cuando cambia algo dentro
  const bannerCache = new WeakMap();
  const clicked = new WeakSet();
  const stats = { n: 0, total: 0, max: 0, since: performance.now() };
  let scheduled = false;
  let streakLogged = 0;
  let reelsTabLogged = false;

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(pass);
  }

  function onMutations(records) {
    for (const r of records) {
      const node = r.target.nodeType === Node.ELEMENT_NODE ? r.target : r.target.parentElement;
      const post = node?.closest(SEL.post);
      if (post) postCache.delete(post);
    }
    schedule();
  }

  function pass() {
    scheduled = false;
    if (!document.body) return;
    const t0 = performance.now();
    try {
      if (checkRoute()) return;
      const ctx = makeContext();
      const marks = { hide: new Map(), lock: new Map() };
      for (const rule of RULES) {
        if (!rule.find || !isActive(rule, ctx.path)) continue;
        for (const el of rule.find(ctx)) {
          if (rule.action === 'click') clickOnce(rule, el);
          else if (!marks[rule.action].has(el)) marks[rule.action].set(el, rule.id);
        }
      }
      applyMarks(marks.hide, ATTR.hide, 'oculto');
      applyMarks(marks.lock, ATTR.lock, 'sin scroll');
      checkHiddenStreak(ctx, marks.hide);
      checkReelsTab();
      placeProfileButton();
    } catch (e) {
      log(`error en la pasada: ${e.message}`);
    }
    recordPassTime(performance.now() - t0);
  }

  // Datos de la pasada; cada parte se calcula solo si alguna regla la pide.
  function makeContext() {
    const path = location.pathname;
    const main = document.querySelector('main');
    const ctx = { path, main };
    ctx.blocks = once(() => (main ? textsOutsidePosts(main) : []));
    ctx.caughtUp = once(() => (main && settings.hideSuggestions ? findCaughtUpItem(ctx) : null));
    ctx.posts = once(() => {
      if (!main) return [];
      const cut = ctx.caughtUp();
      return Array.from(main.querySelectorAll(SEL.post))
        .filter((el) => !cut || !(el === cut || cut.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))
        .map(postInfo);
    });
    return ctx;
  }

  function postRule(test) {
    return (ctx) => ctx.posts().filter(test).map((p) => p.el);
  }

  function postInfo(el) {
    let info = postCache.get(el);
    if (!info) {
      info = readPost(el);
      postCache.set(el, info);
    }
    return info;
  }

  // Se leen los textos con textContent/nodeValue, nunca con innerText (obliga a recalcular la maquetación).
  function readPost(el) {
    const texts = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = shortText(n.nodeValue);
      if (text) texts.add(text);
    }
    const buttons = new Set();
    for (const b of el.querySelectorAll(SEL.buttons)) {
      const text = shortText(b.textContent);
      if (text) buttons.add(text);
    }
    return {
      el,
      texts,
      buttons,
      isReel: Boolean(el.querySelector(SEL.reelLink)),
      hasTime: Boolean(el.querySelector('time')),
      hasLinks: Boolean(el.querySelector('a[href]')),
      adLink: Boolean(el.querySelector(SEL.adLink)),
    };
  }

  // Textos cortos de main fuera de los article: bloques de sugerencias y «You're all caught up».
  function textsOutsidePosts(main) {
    const out = [];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (n.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return n.tagName === 'ARTICLE' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = shortText(n.nodeValue);
      if (text) out.push({ text, el: n.parentElement });
    }
    return out;
  }

  // Elemento del feed que contiene el: sube mientras el padre no tenga publicaciones. null si main no tiene ninguna.
  function feedItem(el, main) {
    if (!main.querySelector(SEL.post)) return null;
    let node = el;
    while (node.parentElement && node.parentElement !== main && !node.parentElement.querySelector(SEL.post)) {
      node = node.parentElement;
    }
    return node;
  }

  function findCaughtUpItem(ctx) {
    const block = ctx.blocks().find((b) => b.text === LABELS.caughtUp);
    if (block) return feedItem(block.el, ctx.main);
    return Array.from(ctx.main.querySelectorAll(SEL.post)).find((el) => postInfo(el).texts.has(LABELS.caughtUp)) ?? null;
  }

  // Los hermanos siguientes del bloque «You're all caught up» y de cada uno de sus ancestros, hasta main.
  function findAfterCaughtUp(ctx) {
    const out = [];
    for (let n = ctx.caughtUp(); n && n !== ctx.main; n = n.parentElement) {
      for (let s = n.nextElementSibling; s; s = s.nextElementSibling) out.push(s);
    }
    return out;
  }

  function findSuggestedBlocks(ctx) {
    return ctx
      .blocks()
      .filter((b) => LABELS.suggested.includes(b.text))
      .map((b) => feedItem(b.el, ctx.main))
      .filter(Boolean);
  }

  // Sube desde el primer enlace de la cuadrícula mientras el padre no contenga el buscador ni la barra inferior.
  function findExploreGrid() {
    const input = document.querySelector(SEL.search);
    const link = document.querySelector(SEL.postLink);
    if (!input || !link) return [];
    let node = link;
    for (let p = node.parentElement; p && p !== document.body && !p.contains(input) && !p.querySelector(SEL.nav); p = p.parentElement) {
      node = p;
    }
    return [node];
  }

  // El hijo de la barra que contiene la pestaña: el ancestro cuyo padre también contiene «Home».
  function findReelsTabSlot() {
    const link = document.querySelector(SEL.reelsTab);
    for (let n = link; n?.parentElement && n.parentElement !== document.body; n = n.parentElement) {
      if (n.parentElement.querySelector(SEL.nav)) return [n];
    }
    return link ? [link] : [];
  }

  function findOtherReelLinks(ctx) {
    const current = `/reel/${ctx.path.split('/')[2]}/`;
    return Array.from(document.querySelectorAll(SEL.reelLink)).filter((a) => !a.getAttribute('href').includes(current));
  }

  // Se parte de un [data-reel-type] con vídeo: con el visor cerrado, la conversación no tiene ninguno.
  function findDmReelViewer() {
    const item = document.querySelector(`${SEL.reelItem} video`)?.closest(SEL.reelItem);
    const viewer = item && snapContainer(item);
    return viewer ? [viewer] : [];
  }

  function snapContainer(el) {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const snap = getComputedStyle(n).scrollSnapType;
      if (snap && snap !== 'none') return n;
    }
    return null;
  }

  function findAppBanners() {
    const out = [];
    for (const b of document.querySelectorAll('button')) {
      if (!LABELS.openApp.includes(clean(b.textContent))) continue;
      if (!bannerCache.has(b)) bannerCache.set(b, bannerOf(b));
      out.push(bannerCache.get(b));
    }
    return out;
  }

  // La franja es position: fixed (NOTES.md, punto 11). Si el ancestro fijo es grande o incluye la barra inferior, solo el botón.
  function bannerOf(button) {
    for (let n = button; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).position !== 'fixed') continue;
      const small = n.getBoundingClientRect().height < window.innerHeight / 3;
      return small && !n.querySelector(SEL.nav) ? n : button;
    }
    return button;
  }

  // Botón `label` de un diálogo cuyo texto incluye `title`, sin distinguir mayúsculas.
  function dialogButton([title, label]) {
    for (const dialog of document.querySelectorAll(SEL.dialog)) {
      if (!clean(dialog.textContent).toLowerCase().includes(title.toLowerCase())) continue;
      const button = Array.from(dialog.querySelectorAll(SEL.buttons)).find((b) => clean(b.textContent).toLowerCase() === label.toLowerCase());
      if (button) return [button];
    }
    return [];
  }

  function clickOnce(rule, el) {
    if (clicked.has(el)) return;
    clicked.add(el);
    log(`[${rule.id}] pulsa «${clean(el.textContent)}»`);
    el.click();
  }

  // Quita las marcas que ya no tocan (salvo justo después de un cambio de ruta) y pone las nuevas;
  // en el registro queda qué regla ha marcado cada cosa.
  function applyMarks(marks, attr, verb) {
    if (performance.now() - routeChangedAt >= DEFAULTS.routeGraceMs) {
      for (const el of document.querySelectorAll(`[${attr}]`)) {
        if (!marks.has(el)) el.removeAttribute(attr);
      }
    }
    for (const [el, id] of marks) {
      if (el.getAttribute(attr) === id) continue;
      el.setAttribute(attr, id);
      log(`${verb} [${id}] ${describe(el)}`);
    }
  }

  function describe(el) {
    const link = el.matches('a[href]') ? el : el.querySelector(SEL.postLink);
    return `${el.tagName.toLowerCase()} ${link?.getAttribute('href') ?? ''}`.trim();
  }

  // F3. Muchas publicaciones ocultas seguidas: el feed carga contenido que no se llega a ver.
  function checkHiddenStreak(ctx, marks) {
    if (!ROUTES.home.test(ctx.path)) return;
    let run = 0;
    let max = 0;
    for (const p of ctx.posts()) {
      run = marks.has(p.el) ? run + 1 : 0;
      max = Math.max(max, run);
    }
    const step = DEFAULTS.hiddenStreakLog;
    if (Math.floor(max / step) <= Math.floor(streakLogged / step)) return;
    streakLogged = max;
    log(`aviso: ${max} publicaciones ocultas seguidas`);
  }

  // F7. ¿Llega la pestaña Reels ya oculta por el estilo base?
  function checkReelsTab() {
    if (reelsTabLogged || !settings.hideReelsTab) return;
    const link = document.querySelector(SEL.reelsTab);
    if (!link) return;
    reelsTabLogged = true;
    log(`pestaña Reels: ${reelsTabAtStart ? 'ya estaba al arrancar' : 'aparece ahora'}; oculta por el estilo base: ${getComputedStyle(link).display === 'none'}`);
  }

  // Fase 2 (NOTES.md, «Afecta al plan», 12): «Listas» se abre desde un botón junto al engranaje de mi perfil.
  // Se vuelve a poner si React rehace la cabecera.
  function placeProfileButton() {
    const button = ui.profileButton;
    const gear = document.querySelector(SEL.settingsLink);
    if (!button || gear?.nextElementSibling === button) return;
    if (!gear) {
      button.remove();
      return;
    }
    gear.after(button);
    log('listas: botón puesto en el perfil');
  }

  function recordPassTime(ms) {
    stats.n += 1;
    stats.total += ms;
    stats.max = Math.max(stats.max, ms);
    if (ms > DEFAULTS.slowPassMs) log(`pasada lenta: ${ms.toFixed(1)} ms`);
    const now = performance.now();
    if (now - stats.since < DEFAULTS.statsEveryMs) return;
    log(`pasadas: ${stats.n} en ${Math.round((now - stats.since) / 1000)} s, media ${(stats.total / stats.n).toFixed(1)} ms, máx ${stats.max.toFixed(1)} ms`);
    Object.assign(stats, { n: 0, total: 0, max: 0, since: now });
  }

  // --- 8. Almacenamiento ---
  // GM.* (JSON en texto); sin GM, localStorage (desarrollo en el ordenador). Claves: PLAN.md, sección 8, «Datos».
  // followers y following son listas en el orden de Instagram, no objetos por id: la comprobación rápida se apoya en ese
  // orden y un objeto con claves numéricas no lo conserva. checked: ids de «No me siguen» marcados como revisados
  // (NOTES.md, «Afecta al plan», 11).

  const DATA_KEYS = ['meta', 'followers', 'following', 'events', 'checked'];

  const store = {
    async get(key) {
      const raw = hasGM ? await GM.getValue(key) : localStorage.getItem(`igl:${key}`);
      return raw == null ? undefined : JSON.parse(raw);
    },
    set: (key, value) => (hasGM ? GM.setValue(key, JSON.stringify(value)) : localStorage.setItem(`igl:${key}`, JSON.stringify(value))),
    del: (key) => (hasGM ? GM.deleteValue(key) : localStorage.removeItem(`igl:${key}`)),
  };

  function emptyData() {
    return {
      meta: {
        schemaVersion: SCHEMA_VERSION,
        userId: null,
        username: null,
        lastSyncAt: null,
        lastFullSyncAt: null,
        lastCheckAt: null,
        lastAttemptAt: null,
        lastSyncStatus: null,
        lockedUntil: null,
        counts: null,
      },
      followers: [],
      following: [],
      events: [],
      checked: [],
    };
  }

  async function loadData() {
    const [meta, followers, following, events, checked] = await Promise.all(DATA_KEYS.map((k) => store.get(k)));
    if (!meta) return emptyData();
    return migrate({ meta, followers: followers ?? [], following: following ?? [], events: events ?? [], checked: checked ?? [] });
  }

  function saveData(d) {
    return Promise.all(DATA_KEYS.map((k) => store.set(k, d[k])));
  }

  function mergeSettings(saved) {
    for (const [k, v] of Object.entries(DEFAULTS.settings)) {
      if (typeof saved?.[k] === typeof v) settings[k] = saved[k];
    }
  }

  async function loadSettings() {
    try {
      mergeSettings(await store.get('settings'));
    } catch (e) {
      log(`error al leer los ajustes: ${e.message}`);
    }
  }

  // --- 9a. Sincronización: cálculos puros (sin red ni DOM) ---

  const SCHEMA_VERSION = 1;

  // Política de actualización (PLAN.md, sección 8, con los cambios de NOTES.md, «Afecta al plan», 2). Marcas de meta:
  // - lastCheckAt: inicio del último intento de cualquier tipo; con menos de 1 h, ninguna petición automática;
  // - lastAttemptAt: inicio del último intento de descarga completa; «Actualizar ahora», una vez por hora;
  // - lastFullSyncAt: última descarga completa correcta; pasadas las horas del ajuste, toca otra;
  // - lastSyncAt: última sincronización correcta de cualquier tipo («Actualizado hace X»).
  function decideSync(meta, now, manual, fullSyncHours) {
    if (manual) {
      const wait = refreshWait(meta, now);
      if (wait > 0) return { action: 'none', reason: `faltan ${Math.ceil(wait / 60e3)} min para poder actualizar` };
      return { action: 'full', reason: 'Actualizar ahora' };
    }
    if ((meta.lockedUntil ?? 0) > now) return { action: 'none', reason: 'bloqueo de 24 h' };
    const sinceCheck = now - (meta.lastCheckAt ?? 0);
    if (sinceCheck < DEFAULTS.sync.attemptGapMs) return { action: 'none', reason: `último intento hace ${Math.floor(sinceCheck / 60e3)} min` };
    if (!meta.lastFullSyncAt) return { action: 'full', reason: 'no hay ninguna descarga completa' };
    if (now - meta.lastFullSyncAt >= fullSyncHours * 3600e3) return { action: 'full', reason: `la última descarga completa tiene más de ${fullSyncHours} h` };
    return { action: 'quick', reason: 'contadores y primera página de seguidores' };
  }

  // Milisegundos que faltan para poder usar «Actualizar ahora».
  function refreshWait(meta, now) {
    return Math.max(0, (meta.lastAttemptAt ?? 0) + DEFAULTS.sync.attemptGapMs - now);
  }

  // Comprobación rápida de seguidores (NOTES.md, «Afecta al plan», 2). La lista va del más reciente al más antiguo y
  // mantiene el orden (NOTES.md, punto 6): las altas salen arriba y las bajas son huecos respecto a `prev`. Si lo
  // descargado (`fetched`, en orden y sin repetidos) más la cola de `prev` a partir de la cuenta conocida más profunda
  // cuadra con el contador, esa es la lista nueva; si no, devuelve null y hay que seguir descargando.
  function mergeFollowers(prev, fetched, count) {
    const index = new Map(prev.map((u, i) => [u.id, i]));
    let last = -1;
    for (const u of fetched) last = Math.max(last, index.get(u.id) ?? -1);
    if (last < 0) return null;
    const merged = fetched.concat(prev.slice(last + 1));
    return merged.length === count ? merged : null;
  }

  // Cuentas de `prev` que no están en `next`, en el orden de `prev`.
  function missingAccounts(prev, next) {
    const ids = new Set(next.map((u) => u.id));
    return prev.filter((u) => !ids.has(u.id));
  }

  // Motivo por el que una lista no vale, o null. Solo cuenta lo que falta respecto al contador.
  function integrityProblem(length, count, margin) {
    const missing = count - length;
    return missing > count * margin ? `${length} de ${count}` : null;
  }

  // `results`: id → 'follows' (sí me sigue: vuelve a la lista con sus datos anteriores), 'confirmed' o 'unavailable';
  // las que no tienen resultado (pasan del máximo de confirmaciones) quedan 'unconfirmed'.
  function applyConfirmations(prev, next, candidates, results, now, previousSyncAt) {
    const followers = next.slice();
    const events = [];
    for (const u of candidates) {
      const status = results.get(u.id) ?? 'unconfirmed';
      if (status === 'follows') {
        followers.splice(Math.min(prev.indexOf(u), followers.length), 0, u);
      } else {
        events.push({ type: 'unfollowed', status, userId: u.id, username: u.username, fullName: u.fullName, detectedAt: now, previousSyncAt });
      }
    }
    return { followers, events };
  }

  // Datos recién descargados (la gente cambia de @ y de nombre).
  function refreshNames(list, fresh) {
    return list.map((u) => fresh.get(u.id) ?? u);
  }

  function addEvents(events, added, max) {
    return events.concat(added).slice(-max);
  }

  function notFollowingBack(following, followers) {
    const ids = new Set(followers.map((u) => u.id));
    return following.filter((u) => !ids.has(u.id));
  }

  // «N Followers, M Following» de la meta description del perfil pedido con ?hl=en (NOTES.md, punto 10).
  // null si no está (perfil que no existe) o si el número viene abreviado («1.2K»).
  function parseCounts(html) {
    const m = html.match(/content="([\d,.]+) Followers?, ([\d,.]+) Following/);
    if (!m) return null;
    const n = (s) => Number(s.replace(/[,.]/g, ''));
    return { followers: n(m[1]), following: n(m[2]) };
  }

  // Esquema versionado. Solo existe la versión 1; otra (por ejemplo, de una copia hecha con una versión más nueva) no se carga.
  function migrate(d) {
    if (d.meta.schemaVersion !== SCHEMA_VERSION) throw new Error(`versión de datos desconocida (${d.meta.schemaVersion})`);
    return d;
  }

  // Estructura mínima de una copia importada.
  function validData(d) {
    const account = (u) => typeof u?.id === 'string' && typeof u.username === 'string';
    const event = (e) => e?.type === 'unfollowed' && typeof e.userId === 'string' && typeof e.detectedAt === 'number';
    return (
      typeof d?.meta === 'object' &&
      d.meta !== null &&
      Array.isArray(d.followers) &&
      d.followers.every(account) &&
      Array.isArray(d.following) &&
      d.following.every(account) &&
      Array.isArray(d.events) &&
      d.events.every(event) &&
      (d.checked === undefined || (Array.isArray(d.checked) && d.checked.every((id) => typeof id === 'string')))
    );
  }

  // Al borrar o importar datos, las marcas de ritmo y el bloqueo no retroceden.
  function keepGuards(meta, current) {
    const out = { ...meta };
    for (const k of ['lastCheckAt', 'lastAttemptAt', 'lockedUntil']) out[k] = Math.max(meta[k] ?? 0, current[k] ?? 0) || null;
    return out;
  }

  // --- 9b. Sincronización: red y orquestación ---

  class StopError extends Error {} // parada inmediata: bloquea las automáticas 24 h
  class SyncError extends Error {} // se cancela sin bloqueo

  const STOP_TOKENS = ['challenge_required', 'checkpoint_required', 'login_required', 'feedback_required'];
  const PLAN_NAMES = { none: 'sin peticiones', quick: 'comprobación rápida', full: 'descarga completa' };
  const WEB_SESSION_ID = Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 8).padEnd(6, '0')).join(':');
  const sync = { running: false, requests: 0, expired: false, progress: null };
  const vis = { epoch: 0, hiddenAt: 0, waiters: [] };
  let data = null; // { meta, followers, following, events }
  let dataLoading = null;
  let appIdCache = '';

  function cookie(name) {
    const entry = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
    return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
  }

  const otherAccount = (myId) => Boolean(data?.meta.userId && data.meta.userId !== myId);

  // App-ID del HTML de la página; el de DEFAULTS es solo de respaldo (PLAN.md, sección 8).
  function appId() {
    if (!appIdCache) {
      for (const s of document.querySelectorAll('script:not([src])')) {
        const m = s.textContent.match(/"APP_ID":"(\d+)"/);
        if (m) {
          appIdCache = m[1];
          break;
        }
      }
      log(`App-ID: ${appIdCache ? 'leído del HTML' : 'el de respaldo'}`);
      appIdCache ||= DEFAULTS.sync.appIdFallback;
    }
    return appIdCache;
  }

  // Las cabeceras de la web, en su orden (NOTES.md, punto 6). Sin comprobar: de dónde saca la web X-IG-WWW-Claim
  // (aquí, de su sessionStorage, o «0», que es lo que manda sin claim) y X-Web-Session-ID (aquí, aleatorio por carga).
  function apiHeaders() {
    return {
      'X-CSRFToken': cookie('csrftoken') ?? '',
      'X-IG-App-ID': appId(),
      'X-ASBD-ID': DEFAULTS.sync.asbdId,
      'X-IG-WWW-Claim': sessionStorage.getItem('www-claim-v2') || '0',
      'X-Web-Session-ID': WEB_SESSION_ID,
      'X-IG-Max-Touch-Points': String(navigator.maxTouchPoints),
      Accept: '*/*',
      'X-Requested-With': 'XMLHttpRequest',
    };
  }

  // Guardián: solo GET y solo a www.instagram.com (PLAN.md, sección 8, «Protecciones»).
  function guardedFetch(path, init = {}) {
    const method = (init.method ?? 'GET').toUpperCase();
    const url = new URL(path, location.origin);
    if (method !== 'GET' || url.origin !== location.origin) throw new Error(`petición no permitida: ${method}`);
    return fetch(url.href, { ...init, method, credentials: 'same-origin' });
  }

  async function timedFetch(path, headers) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), DEFAULTS.sync.timeoutMs);
    try {
      const res = await guardedFetch(path, { headers, signal: ctrl.signal });
      return { res, body: await res.text() };
    } finally {
      clearTimeout(timer);
    }
  }

  // Pantalla bloqueada o Safari en segundo plano: el progreso sigue en memoria. Una vuelta tras más de 10 min descarta
  // la sincronización.
  function onVisibility() {
    if (document.hidden) {
      vis.epoch += 1;
      vis.hiddenAt = Date.now();
      return;
    }
    if (sync.running) {
      const gap = Date.now() - vis.hiddenAt;
      log(`listas: vuelta tras ${Math.round(gap / 1000)} s en segundo plano`);
      if (gap > DEFAULTS.sync.maxInterruptionMs) sync.expired = true;
    }
    vis.waiters.splice(0).forEach((resolve) => resolve());
  }

  const whenVisible = () => (document.hidden ? new Promise((resolve) => vis.waiters.push(resolve)) : Promise.resolve());

  // Ritmo: pausa de 1,5 a 4 s entre peticiones y de 20 a 40 s cada 15. Nunca se pide con la página oculta.
  async function beforeRequest() {
    const s = DEFAULTS.sync;
    if (sync.requests > 0) {
      const long = sync.requests % s.longPauseEvery === 0;
      const [min, max] = long ? s.longPauseMs : s.pauseMs;
      const ms = min + Math.random() * (max - min);
      if (long) {
        sync.progress.pauseUntil = Date.now() + ms;
        log(`pausa larga de ${Math.round(ms / 1000)} s`);
        renderStatus();
      }
      await sleep(ms);
      sync.progress.pauseUntil = 0;
    }
    await whenVisible();
    if (sync.expired) throw new SyncError(STRINGS.errInterrupted);
    sync.requests += 1;
  }

  // GET con ritmo, tiempo máximo, reintentos tras el segundo plano y paradas. `what` va al registro: sin usuarios ni ids.
  async function igFetch(path, what, kind) {
    for (let attempt = 0; ; attempt += 1) {
      await beforeRequest();
      const epoch = vis.epoch;
      const t0 = performance.now();
      let r;
      try {
        r = await timedFetch(path, kind === 'json' ? apiHeaders() : {});
      } catch (e) {
        if (e.name !== 'AbortError' && !(e instanceof TypeError)) throw e;
        const interrupted = document.hidden || epoch !== vis.epoch;
        log(`GET ${what}: ${e.name === 'AbortError' ? 'tiempo agotado' : 'error de red'}${interrupted ? ' con la página oculta' : ''}`);
        if (interrupted && attempt < DEFAULTS.sync.maxRetries) continue;
        throw new SyncError(STRINGS.errNetwork);
      }
      log(`GET ${what}: HTTP ${r.res.status} en ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      return parseResponse(r.res, r.body, kind);
    }
  }

  // Parada inmediata (StopError) o cancelación (SyncError) según PLAN.md, sección 8, «Protecciones».
  function parseResponse(res, body, kind) {
    const path = new URL(res.url || location.href).pathname;
    if (res.redirected && /^\/(accounts\/login|challenge)\b/.test(path)) {
      throw new StopError(STRINGS.stop(`redirección a ${path.startsWith('/challenge') ? 'challenge' : 'login'}`));
    }
    if ([401, 403, 429].includes(res.status)) throw new StopError(STRINGS.stop(`HTTP ${res.status}`));
    if (res.status >= 500) throw new SyncError(STRINGS.errServer(res.status));
    if (kind === 'html') return { status: res.status, body };
    let json;
    try {
      json = JSON.parse(body);
    } catch {
      throw new StopError(STRINGS.stop(STRINGS.stopHtml)); // NOTES.md, «Afecta al plan», 1
    }
    const msg = [json.message, json.error_type].filter((v) => typeof v === 'string').join(' ');
    if (STOP_TOKENS.some((t) => msg.includes(t)) || json.require_login || /please wait/i.test(msg)) {
      throw new StopError(STRINGS.stop(msg || 'require_login'));
    }
    if (!res.ok || json.status !== 'ok') throw new SyncError(STRINGS.errUnexpected(`HTTP ${res.status}${msg ? `, ${msg}` : ''}`));
    return json;
  }

  // pic: la URL caduca; se renueva con cada descarga y, si ya no vale, se ven las iniciales (NOTES.md, «Afecta al plan», 10).
  const toAccount = (u) => ({
    id: String(u.pk_id ?? u.id ?? u.pk),
    username: u.username,
    fullName: u.full_name ?? '',
    isPrivate: Boolean(u.is_private),
    isVerified: Boolean(u.is_verified),
    pic: u.profile_pic_url ?? '',
  });

  // Mi @, del enlace al perfil de la barra inferior: el único con foto (NOTES.md, punto 2).
  function usernameFromNav() {
    const home = document.querySelector(SEL.nav)?.closest('a');
    for (let nav = home?.parentElement; nav && nav !== document.body; nav = nav.parentElement) {
      const links = nav.querySelectorAll('a[href]');
      if (links.length < 5) continue;
      for (const a of links) {
        const m = a.getAttribute('href').match(/^\/([\w.]+)\/(?:\?|$)/);
        if (m && !KNOWN_SEGMENTS.has(m[1]) && a.querySelector('img')) return m[1];
      }
      return null;
    }
    return null;
  }

  // Con #listas al cargar, la barra puede no estar aún: se espera hasta 5 s si no hay @ guardado.
  async function myUsername() {
    let name = usernameFromNav() ?? data.meta.username;
    for (let i = 0; !name && i < 20; i += 1) {
      await sleep(250);
      name = usernameFromNav();
    }
    if (!name) throw new SyncError(STRINGS.errUsername);
    return name;
  }

  // Contadores: HTML del perfil (NOTES.md, punto 10); no hay GET de la API que los dé.
  async function fetchCounts(username) {
    setProgress(STRINGS.readingCounts);
    const page = await igFetch(`/${encodeURIComponent(username)}/?hl=en`, 'contadores (perfil)', 'html');
    const counts = page.status === 200 ? parseCounts(page.body) : null;
    if (!counts) throw new SyncError(STRINGS.errCounts);
    log(`contadores: ${counts.followers} seguidores, ${counts.following} seguidos`);
    return counts;
  }

  // Lee una lista página a página, calcando la petición de la web (NOTES.md, punto 6). Con `prevOrder` (comprobación
  // rápida de seguidores) para en cuanto lo descargado, completado con la lista anterior, cuadra con el contador.
  // `laterPages`: páginas que quedan después de esta lista, para el tiempo estimado.
  async function downloadList(kind, myId, total, prevOrder, laterPages, fresh) {
    const s = DEFAULTS.sync;
    const label = STRINGS[kind];
    const list = [];
    const seen = new Set();
    let cursor = null;
    for (let page = 1; ; page += 1) {
      const pagesLeft = Math.ceil(Math.max(total - list.length, 0) / s.pageSize) + laterPages;
      setProgress(STRINGS.progress(label, list.length, total), prevOrder && page === 1 ? 0 : pagesLeft * s.secondsPerPage);
      const q = new URLSearchParams({ count: String(s.pageSize) });
      if (cursor) q.set('max_id', cursor);
      q.set('search_surface', 'follow_list_page');
      const json = await igFetch(`/api/v1/friendships/${myId}/${kind}/?${q}`, `${label.toLowerCase()} p${page}`, 'json');
      if (!Array.isArray(json.users)) throw new SyncError(STRINGS.errUnexpected('sin lista de cuentas'));
      for (const raw of json.users) {
        const u = toAccount(raw);
        fresh.set(u.id, u);
        if (seen.has(u.id)) continue; // hay cuentas repetidas entre páginas
        seen.add(u.id);
        list.push(u);
      }
      if (list.length > s.maxAccounts) throw new SyncError(STRINGS.errTooMany);
      const merged = prevOrder && mergeFollowers(prevOrder, list, total);
      if (merged) {
        log(`${label.toLowerCase()}: completados con la lista anterior tras ${page} página(s)`);
        return { list: merged, complete: false };
      }
      cursor = json.has_more ? json.next_max_id : null;
      if (!cursor) return { list, complete: true };
    }
  }

  // Confirmación de bajas, hasta 2 GET por candidata (NOTES.md, «Afecta al plan», 3): el buscador de mis seguidores
  // (¿me sigue?) y, si no aparece, el HTML de su perfil por @ (¿existe?, comprobando que es el mismo id).
  async function confirmUnfollows(candidates, myId) {
    const s = DEFAULTS.sync;
    const results = new Map();
    for (const [i, u] of candidates.entries()) {
      setProgress(STRINGS.confirming(i + 1, candidates.length), (candidates.length - i) * 2 * s.secondsPerPage);
      const q = new URLSearchParams({ count: String(s.pageSize), query: u.username, search_surface: 'follow_list_page' });
      const found = await igFetch(`/api/v1/friendships/${myId}/followers/?${q}`, `baja ${i + 1}: buscador de seguidores`, 'json');
      let status = 'follows';
      if (!(found.users ?? []).some((raw) => toAccount(raw).id === u.id)) {
        const page = await igFetch(`/${encodeURIComponent(u.username)}/?hl=en`, `baja ${i + 1}: perfil`, 'html');
        const exists = page.status === 200 && parseCounts(page.body) && new RegExp(`\\D${u.id}\\D`).test(page.body);
        status = exists ? 'confirmed' : 'unavailable';
      }
      results.set(u.id, status);
      log(`baja ${i + 1}: ${status}`);
    }
    return results;
  }

  // Una sincronización completa o rápida. Devuelve los datos nuevos; cualquier error deja los anteriores intactos.
  async function syncLists(full, myId, now) {
    const prev = data;
    const s = DEFAULTS.sync;
    const username = await myUsername();
    const counts = await fetchCounts(username);
    const fresh = new Map();
    const followingChanged = full || counts.following !== prev.meta.counts?.following;
    const followingPages = followingChanged ? Math.ceil(counts.following / s.pageSize) : 0;

    const fol = await downloadList('followers', myId, counts.followers, full ? null : prev.followers, followingPages, fresh);
    if (fol.complete) {
      log(`seguidores: lista ${fol.list.length}, contador ${counts.followers}`);
      const problem = integrityProblem(fol.list.length, counts.followers, s.integrityMargin);
      if (problem) throw new SyncError(STRINGS.errIntegrity(problem));
    }

    // Seguidos: solo si cambia su contador. Su diferencia con la lista solo se anota (NOTES.md, «Afecta al plan», 4).
    let following = prev.following;
    if (followingChanged) {
      following = (await downloadList('following', myId, counts.following, null, 0, fresh)).list;
      log(`seguidos: lista ${following.length}, contador ${counts.following}`);
    } else {
      log('seguidos: el contador no ha cambiado; no se descargan');
    }

    const prevIds = new Set(prev.followers.map((u) => u.id));
    const candidates = missingAccounts(prev.followers, fol.list);
    const toConfirm = candidates.slice(0, s.maxConfirmations);
    log(`seguidores nuevos: ${fol.list.filter((u) => !prevIds.has(u.id)).length}; bajas: ${candidates.length}, se confirman ${toConfirm.length}`);
    const results = await confirmUnfollows(toConfirm, myId);
    const done = applyConfirmations(prev.followers, fol.list, candidates, results, now, prev.meta.lastSyncAt);

    return {
      meta: { ...prev.meta, userId: myId, username, counts, lastSyncAt: now, lastSyncStatus: 'ok', ...(full && { lastFullSyncAt: now }) },
      followers: refreshNames(done.followers, fresh),
      following: refreshNames(following, fresh),
      events: addEvents(prev.events, done.events, s.maxEvents),
    };
  }

  // Solo al abrir «Listas» (también con #listas) o con «Actualizar ahora»; una a la vez.
  async function runSync(manual) {
    if (sync.running || !data) return;
    const myId = cookie('ds_user_id');
    if (!myId || otherAccount(myId)) {
      log(`listas: sin sincronizar (${myId ? 'datos de otra cuenta' : 'sin sesión'})`);
      renderStatus();
      return;
    }
    const now = Date.now();
    const plan = decideSync(data.meta, now, manual, settings.fullSyncHours);
    log(`listas: ${PLAN_NAMES[plan.action]} (${plan.reason})`);
    if (plan.action === 'none') return;
    const full = plan.action === 'full';
    Object.assign(sync, { running: true, requests: 0, expired: false, progress: { text: STRINGS.starting, etaSec: 0, pauseUntil: 0 } });
    // El estado se guarda como «cortada» hasta que termine: si la página se recarga a mitad, es lo que queda.
    data.meta = { ...data.meta, lastCheckAt: now, lastSyncStatus: STRINGS.errCut, ...(full && { lastAttemptAt: now }) };
    renderAll();
    try {
      await store.set('meta', data.meta);
      const next = await syncLists(full, myId, now);
      next.checked = data.checked; // incluye las marcas hechas durante la sincronización
      await saveData(next);
      data = next;
      log(`listas: sincronización correcta en ${Math.round((Date.now() - now) / 1000)} s`);
    } catch (e) {
      const stopped = e instanceof StopError;
      data.meta = { ...data.meta, lastSyncStatus: e.message, ...(stopped && { lockedUntil: Date.now() + DEFAULTS.sync.lockMs }) };
      log(`listas: ${stopped ? 'parada inmediata' : 'cancelada'}: ${e.message}`);
      await store.set('meta', data.meta);
    } finally {
      sync.running = false;
      renderAll();
    }
  }

  function setProgress(text, etaSec = 0) {
    Object.assign(sync.progress, { text, etaSec });
    renderStatus();
  }

  // --- 10. Interfaz: capa «Listas», sus ajustes y su punto de entrada ---
  // Todo en un Shadow DOM colgado de <html>: fuera del árbol de React y del CSS de Instagram.

  const LISTAS_HASH = '#listas';
  const BACKUP_APP = 'instagram-limpio';
  const ui = { tab: 'notBack', query: '', notice: '', loadError: '', timer: 0, pushed: false };

  const UI_CSS = `
    :host { all: initial; }
    [hidden] { display: none !important; }
    * { box-sizing: border-box; }

    .toggle, .panel button { min-height: 44px; padding: 0 12px; border: 0; border-radius: 8px; background: #333; color: #fff; font: 15px -apple-system, system-ui, sans-serif; }
    .toggle { position: fixed; z-index: 2147483647; right: 0; top: 45%; min-width: 44px; border-radius: 8px 0 0 8px; opacity: .75; }
    .panel { position: fixed; z-index: 2147483647; top: 0; left: 0; right: 0; max-height: 75vh; display: flex; flex-direction: column; gap: 8px;
      padding: calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 8px) 8px calc(env(safe-area-inset-left) + 8px); background: rgba(0, 0, 0, .92); color: #fff; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .log { flex: 1; margin: 0; overflow: auto; overscroll-behavior: contain; white-space: pre-wrap; word-break: break-word;
      font: 12px/1.4 ui-monospace, Menlo, monospace; -webkit-user-select: text; user-select: text; }

    .ov { --bg: #fff; --fg: #000; --muted: #737373; --line: #dbdbdb; --chip: #efefef; --accent: #0095f6; --warn: #a15c00; --err: #d0243a;
      position: fixed; inset: 0; z-index: 2147483646; overflow-y: auto; overscroll-behavior: contain;
      background: var(--bg); color: var(--fg); font: 15px/1.35 -apple-system, system-ui, sans-serif; -webkit-text-size-adjust: 100%; }
    @media (prefers-color-scheme: dark) {
      .ov { --bg: #000; --fg: #f5f5f5; --muted: #a8a8a8; --line: #262626; --chip: #262626; --warn: #f5a524; --err: #ff6b7d; }
    }
    .top { position: sticky; top: 0; z-index: 1; background: var(--bg); border-bottom: 1px solid var(--line);
      padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left); }
    .head { display: flex; align-items: center; justify-content: space-between; min-height: 44px; padding-left: 16px; }
    h1 { margin: 0; font-size: 20px; }
    .link { min-width: 44px; min-height: 44px; padding: 0 16px; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; }
    .tabs { display: flex; }
    .tab { flex: 1; min-height: 44px; padding: 4px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--muted);
      font: inherit; font-size: 13px; font-weight: 600; }
    .tab[aria-selected="true"] { color: var(--fg); border-bottom-color: currentColor; }
    .search { display: block; width: calc(100% - 32px); min-height: 40px; margin: 8px 16px; padding: 0 12px; border: 0; border-radius: 10px;
      background: var(--chip); color: var(--fg); font: inherit; font-size: 16px; -webkit-appearance: none; appearance: none; }
    .body { padding: 12px calc(env(safe-area-inset-right) + 16px) calc(env(safe-area-inset-bottom) + 32px) calc(env(safe-area-inset-left) + 16px); }
    .status { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-bottom: 12px; font-size: 13px; color: var(--muted); }
    .lines { display: flex; flex-direction: column; gap: 4px; }
    p { margin: 0; }
    .warn { color: var(--warn); }
    .err { color: var(--err); }
    .btn { min-height: 44px; padding: 0 16px; border: 0; border-radius: 8px; background: var(--accent); color: #fff; font: inherit; font-size: 15px; font-weight: 600; }
    .btn.secondary { background: var(--chip); color: var(--fg); }
    .btn.danger { background: var(--chip); color: var(--err); }
    .btn:disabled { opacity: .5; }
    .note { margin: 8px 0; padding: 10px 12px; border-radius: 8px; background: var(--chip); color: var(--muted); font-size: 13px; }
    .empty { padding: 24px 0; text-align: center; color: var(--muted); }
    h2 { margin: 16px 0 4px; font-size: 13px; font-weight: 600; color: var(--muted); }
    .row { display: flex; align-items: center; gap: 8px; min-height: 60px; border-bottom: 1px solid var(--line); }
    .main { flex: 1; display: flex; align-items: center; gap: 12px; min-width: 0; padding: 8px 0; color: inherit; text-decoration: none; }
    .check { flex: none; display: grid; place-items: center; width: 44px; height: 44px; }
    .check input { width: 22px; height: 22px; margin: 0; accent-color: var(--accent); }
    .av { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; overflow: hidden; object-fit: cover;
      background: var(--chip); color: var(--muted); font-weight: 600; }
    .who { display: flex; flex-direction: column; min-width: 0; }
    .user { font-weight: 600; }
    .user, .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub { font-size: 13px; color: var(--muted); }
    .badge { margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: var(--chip); color: var(--muted); font-size: 11px; font-weight: 600; }
    .set { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; border-bottom: 1px solid var(--line); }
    .num { width: 80px; min-height: 36px; padding: 0 8px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--fg);
      font: inherit; font-size: 16px; text-align: right; }
    .backup { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  `;

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function button(text, action, className = '') {
    const b = el('button', { type: 'button', textContent: text, className });
    b.addEventListener('click', async () => {
      try {
        await action();
      } catch (e) {
        log(`error: ${e.message}`);
      }
    });
    return b;
  }

  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matches = (u) => !ui.query || fold(`${u.username} ${u.fullName ?? ''}`).includes(ui.query);
  const fmtShort = (ms) => new Date(ms).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  const fmtDay = (ms) => new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtWhen = (ms) => new Date(ms).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  function ago(ms, now) {
    const min = Math.floor((now - ms) / 60e3);
    if (min < 1) return 'hace menos de 1 min';
    if (min < 60) return `hace ${min} min`;
    const h = Math.floor(min / 60);
    return h < 48 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} días`;
  }

  function initials(u) {
    const words = (u.fullName || u.username).split(/[\s._]+/).filter(Boolean);
    return words.slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  }

  function buildUi() {
    const host = document.createElement('igl-root');
    const root = host.attachShadow({ mode: 'open' });
    ui.profileButton = profileButton();
    ui.tabs = Object.fromEntries(Object.keys(STRINGS.tabs).map((id) => [id, button('', () => selectTab(id), 'tab')]));
    ui.search = el('input', { type: 'search', className: 'search', placeholder: STRINGS.search, autocomplete: 'off' });
    ui.search.addEventListener('input', () => {
      ui.query = fold(ui.search.value.trim().replace(/^@/, ''));
      renderContent();
    });
    ui.lines = el('div', { className: 'lines' });
    ui.refresh = button(STRINGS.refresh, () => runSync(true), 'btn');
    ui.lockWarn = el('p', { className: 'warn', textContent: STRINGS.lockedManual });
    ui.wipe = button(STRINGS.wipe, wipeData, 'btn danger');
    ui.content = el('div', {});
    ui.file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    ui.file.addEventListener('change', () => importFile(ui.file.files[0]));
    ui.ov = el(
      'div',
      { className: 'ov', hidden: true },
      el(
        'div',
        { className: 'top' },
        el('div', { className: 'head' }, el('h1', { textContent: STRINGS.listas }), button(STRINGS.close, closeByButton, 'link')),
        el('div', { className: 'tabs' }, ...Object.values(ui.tabs)),
        ui.search,
      ),
      el('div', { className: 'body' }, el('div', { className: 'status' }, ui.lines, ui.refresh, ui.lockWarn, ui.wipe), ui.content),
      ui.file,
    );
    buildDebugPanel();
    root.append(el('style', { textContent: UI_CSS }), ui.ov, ui.toggle, ui.panel);
    document.documentElement.appendChild(host);
  }

  // Fuera del Shadow DOM, dentro de la cabecera de Instagram: tamaño y color de sus iconos (24 px, color del texto).
  function profileButton() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const attrs = { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' };
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', LISTAS_PATH);
    svg.append(path);
    const b = el('button', { type: 'button' }, svg);
    b.setAttribute('aria-label', STRINGS.listas);
    b.style.cssText = 'all:unset;display:flex;flex:none;margin-left:12px;color:inherit;cursor:pointer';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openLists(true);
    });
    return b;
  }

  // La barra inferior de Instagram: el ancestro fijo de «Home», si está abajo y es baja (en el ordenador es la columna).
  function bottomBar() {
    for (let n = document.querySelector(SEL.nav)?.closest('a'); n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).position !== 'fixed') continue;
      const r = n.getBoundingClientRect();
      return r.bottom >= window.innerHeight - 1 && r.height < window.innerHeight / 3 ? n : null;
    }
    return null;
  }

  // La capa acaba encima de la barra, que sigue visible y se puede usar.
  function fitOverlay() {
    const bar = bottomBar();
    ui.ov.style.bottom = bar ? `${Math.max(0, window.innerHeight - bar.getBoundingClientRect().top)}px` : '';
  }

  // Muestra al momento lo guardado y después aplica la política de actualización. Desde el botón del perfil añade
  // #listas al historial: el botón de volver de Safari la cierra y, tras abrir una cuenta, vuelve a ella.
  async function openLists(push = false) {
    if (!ui.ov?.hidden) return;
    if (push && location.hash !== LISTAS_HASH) {
      history.pushState(history.state, '', location.pathname + location.search + LISTAS_HASH);
      ui.pushed = true;
    }
    ui.ov.hidden = false;
    document.documentElement.setAttribute(ATTR.listas, '');
    fitOverlay();
    // «hace X», cuenta atrás, tiempo que falta para actualizar y la barra, que puede aparecer después
    ui.timer = setInterval(() => {
      fitOverlay();
      renderStatus();
    }, 1000);
    log('listas: abierta');
    renderAll();
    if (!data) {
      dataLoading ??= loadData().then(
        (d) => {
          data = d;
        },
        (e) => {
          ui.loadError = e.message;
          log(`listas: no se pueden leer los datos: ${e.message}`);
        },
      );
      await dataLoading;
      renderAll();
    }
    runSync(false);
  }

  // «Cerrar»: si #listas lo añadió la capa, vuelve atrás como el botón de Safari (hashchange la cierra); si no (se cargó
  // con #listas), lo quita sin navegar para que una recarga no la vuelva a abrir.
  function closeByButton() {
    if (ui.pushed && location.hash === LISTAS_HASH) {
      history.back();
      return;
    }
    if (location.hash === LISTAS_HASH) history.replaceState(history.state, '', location.pathname + location.search);
    closeLists();
  }

  function closeLists() {
    if (!ui.ov || ui.ov.hidden) return;
    ui.ov.hidden = true;
    ui.pushed = false;
    document.documentElement.removeAttribute(ATTR.listas);
    clearInterval(ui.timer);
    log('listas: cerrada');
  }

  function selectTab(id) {
    ui.tab = id;
    ui.notice = '';
    renderContent();
    ui.ov.scrollTop = 0;
  }

  function renderAll() {
    renderStatus();
    renderContent();
  }

  function statusLines(now) {
    const out = [];
    if (!/^en\b/i.test(document.documentElement.lang)) out.push(['warn', STRINGS.lang]);
    if (ui.loadError) out.push(['err', STRINGS.loadError(ui.loadError)]);
    if (!data) {
      if (!ui.loadError) out.push(['', STRINGS.loading]);
      return out;
    }
    const { meta } = data;
    const myId = cookie('ds_user_id');
    if (!myId) out.push(['warn', STRINGS.noSession]);
    else if (otherAccount(myId)) out.push(['warn', STRINGS.otherAccount]);
    out.push(['', meta.lastSyncAt ? STRINGS.updated(ago(meta.lastSyncAt, now), data.followers.length, data.following.length) : STRINGS.noData]);
    if (sync.running) {
      const p = sync.progress;
      out.push(['', p.text]);
      if (p.etaSec > 0) out.push(['', STRINGS.eta(Math.max(1, Math.round(p.etaSec / 60)))]);
      const pause = Math.ceil((p.pauseUntil - now) / 1000);
      if (pause > 0) out.push(['', STRINGS.pause(pause)]);
      out.push(['warn', STRINGS.keepAwake]);
    } else if (meta.lastSyncStatus && meta.lastSyncStatus !== 'ok') {
      out.push(['err', STRINGS.lastError(meta.lastSyncStatus)]);
    }
    if (meta.lockedUntil > now) out.push(['warn', STRINGS.locked(fmtWhen(meta.lockedUntil))]);
    return out;
  }

  // Se actualiza cada segundo con la capa abierta; los botones se conservan para no perder toques.
  function renderStatus() {
    if (!ui.ov || ui.ov.hidden) return;
    const now = Date.now();
    ui.lines.replaceChildren(...statusLines(now).map(([className, textContent]) => el('p', { className, textContent })));
    const myId = cookie('ds_user_id');
    const wait = data ? refreshWait(data.meta, now) : 0;
    ui.refresh.disabled = sync.running || !data || !myId || otherAccount(myId) || wait > 0;
    ui.refresh.textContent = wait > 0 ? STRINGS.refreshIn(Math.ceil(wait / 60e3)) : STRINGS.refresh;
    ui.lockWarn.hidden = ui.refresh.disabled || !(data.meta.lockedUntil > now);
    ui.wipe.hidden = sync.running || !(ui.loadError || (myId && otherAccount(myId)));
  }

  function renderContent() {
    if (!ui.ov || ui.ov.hidden) return;
    const notBack = data ? notFollowingBack(data.following, data.followers) : [];
    const checked = new Set(data?.checked);
    // El número de «No me siguen» cuenta solo las que no están revisadas.
    const counts = { notBack: notBack.filter((u) => !checked.has(u.id)).length, unfollowed: data?.events.length ?? 0 };
    for (const [id, b] of Object.entries(ui.tabs)) {
      b.textContent = id in counts ? `${STRINGS.tabs[id]} (${counts[id]})` : STRINGS.tabs[id];
      b.setAttribute('aria-selected', String(id === ui.tab));
    }
    ui.search.hidden = ui.tab === 'settings';
    let view = [];
    if (ui.tab === 'settings') view = settingsView();
    else if (data) view = ui.tab === 'notBack' ? notBackView(notBack) : unfollowedView();
    ui.content.replaceChildren(...view);
  }

  // Foto guardada; si no hay o ha caducado, iniciales. `control`, a la derecha, fuera del enlace.
  function accountRow(u, extra = '', control = null) {
    const fallback = () => el('span', { className: 'av', textContent: initials(u) });
    let avatar = fallback();
    if (u.pic) {
      avatar = el('img', { className: 'av', src: u.pic, alt: '', loading: 'lazy' });
      avatar.addEventListener('error', () => avatar.replaceWith(fallback()), { once: true });
    }
    const badges = [u.isVerified && STRINGS.verified, u.isPrivate && STRINGS.private].filter(Boolean);
    const link = el(
      'a',
      { className: 'main', href: `/${encodeURIComponent(u.username)}/` },
      avatar,
      el(
        'span',
        { className: 'who' },
        el('span', { className: 'user' }, `@${u.username}`, ...badges.map((t) => el('span', { className: 'badge', textContent: t }))),
        ...[u.fullName, extra].filter(Boolean).map((t) => el('span', { className: 'sub', textContent: t })),
      ),
    );
    return el('div', { className: 'row' }, link, ...(control ? [control] : []));
  }

  // Las marcadas como revisadas (cuentas que ya sé que no me van a seguir) van al final, en su propio bloque.
  function notBackView(list) {
    if (!data.meta.lastSyncAt) return [];
    const checked = new Set(data.checked);
    const shown = list.filter(matches);
    if (!shown.length) return [el('p', { className: 'empty', textContent: list.length ? STRINGS.noResults : STRINGS.notBackEmpty })];
    const row = (u) => accountRow(u, '', checkBox(u.id, checked.has(u.id)));
    const reviewed = shown.filter((u) => checked.has(u.id));
    return [
      ...shown.filter((u) => !checked.has(u.id)).map(row),
      ...(reviewed.length ? [el('h2', { textContent: STRINGS.reviewed(reviewed.length) }), ...reviewed.map(row)] : []),
    ];
  }

  function checkBox(id, on) {
    const input = el('input', { type: 'checkbox', checked: on });
    input.setAttribute('aria-label', STRINGS.markReviewed);
    input.addEventListener('change', () => setChecked(id, input.checked));
    return el('label', { className: 'check' }, input);
  }

  async function setChecked(id, on) {
    data.checked = on ? [...data.checked, id] : data.checked.filter((x) => x !== id);
    renderContent();
    await store.set('checked', data.checked);
  }

  // Agrupadas por fecha de detección, las más recientes primero.
  function unfollowedView() {
    const out = [el('p', { className: 'note', textContent: STRINGS.unfollowedNote })];
    if (!data.events.length) return [...out, el('p', { className: 'empty', textContent: STRINGS.firstSync })];
    const events = data.events.filter(matches).sort((a, b) => b.detectedAt - a.detectedAt);
    let day = '';
    for (const e of events) {
      if (fmtDay(e.detectedAt) !== day) {
        day = fmtDay(e.detectedAt);
        out.push(el('h2', { textContent: day }));
      }
      const when = e.previousSyncAt && STRINGS.between(fmtShort(e.previousSyncAt), fmtShort(e.detectedAt));
      const extra = [when, STRINGS.status[e.status]].filter(Boolean).join(' · ');
      out.push(accountRow({ id: e.userId, username: e.username, fullName: e.fullName }, extra));
    }
    if (!events.length) out.push(el('p', { className: 'empty', textContent: STRINGS.noResults }));
    return out;
  }

  function settingsView() {
    const toggle = (key, label) => {
      const input = el('input', { type: 'checkbox', checked: settings[key] });
      input.setAttribute('switch', ''); // interruptor nativo en Safari
      input.addEventListener('change', () => setSetting(key, input.checked));
      return el('label', { className: 'set' }, el('span', { textContent: label }), input);
    };
    const hours = el('input', { type: 'number', className: 'num', min: '1', step: '1', inputMode: 'numeric', value: String(settings.fullSyncHours) });
    hours.addEventListener('change', () => {
      const h = Math.round(Number(hours.value));
      if (h >= 1) setSetting('fullSyncHours', h);
      else hours.value = String(settings.fullSyncHours);
    });
    const backup = [
      button(STRINGS.export, exportData, 'btn secondary'),
      button(STRINGS.import, () => {
        ui.file.value = '';
        ui.file.click();
      }, 'btn secondary'),
      button(STRINGS.wipe, wipeData, 'btn danger'),
    ];
    for (const b of backup) b.disabled = sync.running;
    return [
      el('h2', { textContent: STRINGS.filters }),
      ...Object.entries(STRINGS.settingLabels).map(([key, label]) => toggle(key, label)),
      el('h2', { textContent: STRINGS.listas }),
      el('label', { className: 'set' }, el('span', { textContent: STRINGS.fullSyncHours }), hours),
      el('h2', { textContent: STRINGS.debugTitle }),
      toggle('debug', STRINGS.debug),
      el('h2', { textContent: STRINGS.backup }),
      el('div', { className: 'backup' }, ...backup),
      ...(ui.notice ? [el('p', { className: 'note', textContent: ui.notice })] : []),
    ];
  }

  function notify(text) {
    ui.notice = text;
    renderContent();
  }

  async function setSetting(key, value) {
    settings[key] = value;
    applySettings();
    log(`ajuste ${key}: ${value}`);
    await store.set('settings', settings);
  }

  function applySettings() {
    baseStyle.textContent = baseCss();
    ui.toggle.hidden = !settings.debug;
    if (!settings.debug) ui.panel.hidden = true;
    schedule();
  }

  // navigator.share se llama sin esperas previas, para no perder el gesto del usuario. En iOS permite «Guardar en Archivos».
  function exportData() {
    if (!data) return undefined;
    const json = JSON.stringify({ app: BACKUP_APP, exportedAt: new Date().toISOString(), settings, ...data });
    const file = new File([json], `instagram-limpio-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (!navigator.canShare?.({ files: [file] })) return copyBackup(json);
    return navigator.share({ files: [file] }).then(
      () => log('copia: compartida'),
      (e) => (e.name === 'AbortError' ? log('copia: cancelada') : copyBackup(json, e)),
    );
  }

  async function copyBackup(json, error) {
    if (error) log(`copia: no se ha podido compartir (${error.name}); se copia al portapapeles`);
    await copyText(json);
    notify(STRINGS.exported);
  }

  async function importFile(file) {
    if (!file || sync.running) return;
    try {
      const backup = JSON.parse(await file.text());
      if (backup?.app !== BACKUP_APP || !validData(backup)) throw new Error(STRINGS.invalidBackup);
      const next = migrate({
        meta: backup.meta,
        followers: backup.followers,
        following: backup.following,
        events: backup.events,
        checked: backup.checked ?? [],
      });
      next.meta = keepGuards(next.meta, data?.meta ?? {});
      await saveData(next);
      if (backup.settings) {
        mergeSettings(backup.settings);
        applySettings();
        await store.set('settings', settings);
      }
      data = next;
      ui.loadError = '';
      log('listas: copia importada');
      ui.notice = STRINGS.imported;
    } catch (e) {
      log(`listas: importación fallida: ${e.message}`);
      ui.notice = STRINGS.importError(e.message);
    }
    renderAll();
  }

  // Borra listas, historial y meta; se conservan los ajustes y las marcas de ritmo y bloqueo.
  async function wipeData() {
    if (sync.running || !confirm(STRINGS.confirmWipe)) return;
    const guards = data?.meta ?? {};
    await Promise.all(DATA_KEYS.map((k) => store.del(k)));
    data = emptyData();
    data.meta = keepGuards(data.meta, guards);
    await store.set('meta', data.meta);
    ui.loadError = '';
    ui.notice = STRINGS.wiped;
    log('listas: datos borrados');
    renderAll();
  }

  // --- 11. Depuración ---

  const lines = [];
  let render = () => {};
  let renderQueued = false;

  function log(msg) {
    lines.push(`[${(performance.now() / 1000).toFixed(1)} s] ${msg}`);
    if (lines.length > DEFAULTS.logLines) lines.shift();
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  function logStartup() {
    const info = hasGM ? GM.info ?? {} : {};
    log(`Instagram limpio ${info.script?.version ?? '(sin GM)'}; gestor ${info.scriptHandler ?? '-'} ${info.version ?? ''}`);
    log(`arranque: ${Math.round(START.t)} ms, readyState ${START.readyState}; pintados antes: ${START.paints.join(', ') || 'ninguno'}`);
    if (PerformanceObserver.supportedEntryTypes?.includes('paint')) {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) log(`${e.name}: ${Math.round(e.startTime)} ms`);
      }).observe({ type: 'paint' });
    }
    checkLang();
  }

  // Las reglas por texto buscan los textos en inglés de LABELS.
  function checkLang() {
    const lang = document.documentElement.lang;
    if (!lang && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', checkLang, { once: true });
      return;
    }
    log(`html lang: ${lang || '(vacío)'}`);
    if (!/^en\b/i.test(lang)) log('aviso: Instagram no está en inglés; las reglas por texto no funcionarán');
  }

  // F4 (NOTES.md, «Afecta al plan», 8): estructura del visor de reels de los DM, para escribir su regla.
  function analyzeVideos() {
    const videos = Array.from(document.querySelectorAll('video'));
    const links = Array.from(document.querySelectorAll(SEL.reelLink));
    const items = Array.from(document.querySelectorAll(SEL.reelItem));
    log(`análisis en ${location.pathname}: ${videos.length} vídeos, ${items.length} [data-reel-type], ${links.length} enlaces a reels, ${document.querySelectorAll(SEL.dialog).length} diálogos`);
    videos.slice(0, 6).forEach((v, i) => log(`vídeo ${i + 1}: ${ancestry(v)}`));
    links.slice(0, 3).forEach((a, i) => log(`enlace ${i + 1} (${a.getAttribute('href')}): ${ancestry(a)}`));
    items.filter((it) => !it.querySelector('video')).slice(0, 3).forEach((it, i) => log(`[data-reel-type] sin vídeo ${i + 1}: ${ancestry(it)}`));
  }

  function ancestry(el) {
    const parts = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) parts.push(describeNode(n));
    return parts.join(' < ');
  }

  // Solo estructura: sin textos, y aria-label solo si parece un texto de la interfaz (no un nombre de usuario).
  function describeNode(n) {
    const style = getComputedStyle(n);
    const box = n.getBoundingClientRect();
    const role = n.getAttribute('role');
    const label = n.getAttribute('aria-label');
    const data = Array.from(n.attributes, (a) => (a.name === 'data-reel-type' ? `${a.name}=${a.value}` : a.name)).filter((a) => a.startsWith('data-'));
    return [
      n.tagName.toLowerCase(),
      role && `role=${role}`,
      label && /^[A-Z][a-z]*( [a-z]+)*$/.test(label) && `aria="${label}"`,
      data.length > 0 && data.join(','),
      `${Array.prototype.indexOf.call(n.parentElement.children, n) + 1}/${n.parentElement.childElementCount}`,
      style.position !== 'static' && style.position,
      /auto|scroll/.test(style.overflowY) && `overflow-y:${style.overflowY}`,
      style.scrollSnapType && style.scrollSnapType !== 'none' && `snap:${style.scrollSnapType}`,
      `${Math.round(box.width)}x${Math.round(box.height)} y${Math.round(box.top)}`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  const KNOWN_SEGMENTS = new Set(['', 'p', 'reel', 'reels', 'tv', 'explore', 'search', 'tags', 'locations', 'direct', 'inbox', 't', 'accounts', 'stories', 'notifications', 'audio', 'followers', 'following']);

  // PLAN.md, sección 9: sin usuarios, ids ni valores de parámetros, también dentro de las rutas.
  function anonymize(line) {
    return line
      .replace(/(?<![\w.:/])\/[^\s«»"'()<>:]*/g, anonymizePath)
      .replace(/@[\w.]+/g, '@<usuario>')
      .replace(/\d{6,}/g, '<id>');
  }

  function anonymizePath(path) {
    const [, pathname, tail] = path.match(/^([^?#]*)(.*)$/);
    const segments = pathname.split('/').map((s, i) => (KNOWN_SEGMENTS.has(s) ? s : i === 1 ? '<usuario>' : '<id>'));
    return segments.join('/') + tail.replace(/([?&](?!variant=|hl=)[^=&#]+=)[^&#]*/g, '$1<x>');
  }

  async function copyText(text) {
    if (hasGM) return GM.setClipboard(text);
    await navigator.clipboard.writeText(text);
    return true;
  }

  async function copyDiagnostic() {
    const info = hasGM ? GM.info ?? {} : {};
    const head = [
      `Instagram limpio ${info.script?.version ?? '(sin GM)'} · ${new Date().toISOString()}`,
      `UA: ${navigator.userAgent}`,
      `ajustes: ${JSON.stringify(settings)}`,
    ];
    const text = [...head, ...lines].map(anonymize).join('\n');
    log(`copiado: ${await copyText(text)}`);
  }

  function buildDebugPanel() {
    const logEl = el('pre', { className: 'log' });
    ui.panel = el(
      'div',
      { className: 'panel', hidden: true },
      el(
        'div',
        { className: 'actions' },
        button(STRINGS.analyze, analyzeVideos),
        button(STRINGS.copy, copyDiagnostic),
        button(STRINGS.close, () => {
          ui.panel.hidden = true;
        }),
      ),
      logEl,
    );
    ui.toggle = button(
      STRINGS.toggle,
      () => {
        ui.panel.hidden = !ui.panel.hidden;
        render();
      },
      'toggle',
    );
    render = () => {
      if (ui.panel.hidden) return;
      logEl.textContent = lines.join('\n');
      logEl.scrollTop = logEl.scrollHeight;
    };
  }

  // --- Arranque ---

  const listasAtStart = location.hash === LISTAS_HASH; // se lee antes de que el router de Instagram toque la URL
  const reelsTabAtStart = Boolean(document.querySelector(SEL.reelsTab));
  // Estilo base: síncrono y colgado de <html>, sin esperar a <head> (F7). Lleva los valores por defecto hasta leer los ajustes.
  const baseStyle = document.createElement('style');
  baseStyle.textContent = baseCss();
  document.documentElement.appendChild(baseStyle);

  // Los ajustes guardados se leen antes de redirigir o filtrar nada.
  loadSettings().then(start);

  function start() {
    if (checkRoute()) return;
    buildUi();
    applySettings();
    window.addEventListener('click', onClick, true);
    window.addEventListener('popstate', schedule);
    window.addEventListener('hashchange', () => (location.hash === LISTAS_HASH ? openLists() : closeLists()));
    document.addEventListener('visibilitychange', onVisibility);
    new MutationObserver(onMutations).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href'],
    });
    logStartup();
    if (listasAtStart) openLists();
  }
})();
