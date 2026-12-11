import type { Dictionary } from './en';

export const es: Dictionary = {
  language: {
    label: 'Idioma',
  },
  theme: {
    toDark: 'Cambiar a modo oscuro',
    toLight: 'Cambiar a modo claro',
  },
  meta: {
    landing: {
      title: 'Kora Roster – Arma los equipos del partido en segundos',
      description:
        'Pega la lista del grupo de WhatsApp y obtén dos equipos sorteados y parejos, con los arqueros repartidos, listos para enviar.',
    },
    tool: {
      title: 'Amistoso rápido – Kora Roster',
      description:
        'Pega la lista, revisa los nombres, sortea dos equipos y copia el mensaje para tu grupo de WhatsApp.',
    },
    account: {
      title: 'Mi cuenta – Kora Roster',
      description: 'Inicia sesión con Google y gestiona tus preferencias de Kora Roster.',
    },
  },
  account: {
    title: 'Mi cuenta',
    subtitle:
      'Gestiona tu cuenta y personaliza cómo se ven tus equipos y el mensaje para tu grupo de WhatsApp.',
    signInLink: 'Iniciar sesión',
    signInPrompt:
      'Inicia sesión con tu cuenta de Google para guardar tus preferencias y usarlas en cualquier dispositivo.',
    unavailable: 'El inicio de sesión todavía no está disponible.',
    scriptError:
      'No se pudo cargar el inicio de sesión de Google. Revisa tu conexión e inténtalo de nuevo.',
    invalidToken: 'No se pudo verificar el inicio de sesión. Inténtalo de nuevo.',
    signOut: 'Cerrar sesión',
    nameLabel: 'Nombre',
    emailLabel: 'Correo',
    planLabel: 'Plan',
    planFree: 'Free',
    planPro: 'Pro',
    planUntil: (date: string) => `hasta el ${date}`,
  },
  locks: {
    signInLink: 'Iniciar sesión',
  },
  brandImages: {
    eyebrow: 'Marca',
    title: 'Imágenes',
    description: 'Tu logo y una imagen para cada equipo aparecen en las imágenes que compartes.',
    logo: 'Logo',
    team: (n: number) => `Equipo ${n}`,
    fileLabel: (what: string) => `Elegir una imagen para ${what}`,
    choose: 'Elegir imagen',
    replace: 'Reemplazar',
    remove: 'Quitar',
    busy: 'Procesando…',
    lockedNote: 'El logo y las imágenes de los equipos forman parte del plan Pro.',
    errors: {
      unsupported_type: 'Usa una imagen JPG, PNG o WebP.',
      source_too_large: 'Ese archivo es demasiado grande. Elige uno de menos de 8 MB.',
      unreadable: 'No se pudo leer esa imagen. Prueba con otra.',
      too_heavy: 'Esa imagen pesa demasiado incluso al reducirla. Prueba con una más simple.',
      not_pro: 'Las imágenes forman parte del plan Pro.',
      config_mismatch: 'El servicio de imágenes no está bien configurado. Inténtalo más tarde.',
      upload_failed: 'No se pudo subir la imagen. Inténtalo de nuevo.',
      save_failed: 'La imagen se subió, pero no se pudo guardar. Inténtalo de nuevo.',
      remove_failed: 'No se pudo quitar la imagen. Inténtalo de nuevo.',
    },
  },
  preferences: {
    teamsSection: 'Personalización de equipos',
    templateSection: 'Plantilla para WhatsApp',
    eyebrow: 'Preferencias de convocatoria',
    title: 'Parámetros',
    description: 'Se guardan en tu cuenta y se usan cuando armas equipos con la sesión iniciada.',
    teamCount: { label: 'Cantidad de equipos', default: (n) => `${n} por defecto` },
    teams: {
      iconLabel: (team) => `${team}: ícono`,
      colorLabel: (team) => `${team}: color`,
    },
    template: {
      header: 'Encabezado del mensaje',
      headerPlaceholder: 'Por ejemplo: Amistoso del jueves a las 21',
      location: 'Ubicación del campo',
      locationPlaceholder: 'Por ejemplo: Calle Principal 123 o un enlace de Google Maps',
      locationSample: 'Cancha de ejemplo, Calle Principal 123',
      footer: 'Pie del mensaje',
      footerPlaceholder: 'Por ejemplo: Confirmen asistencia',
      numbering: 'Numeración',
      numberingDot: '1. Nombre',
      numberingParen: '1) Nombre',
      numberingDash: '1- Nombre',
      numberingNone: 'Sin números',
    },
    preview: {
      title: 'Vista previa',
      messageTab: 'WhatsApp',
      imageTab: 'Imagen',
      imageAlt: 'Vista previa de la imagen para descargar',
      imageLoading: 'Preparando la imagen…',
    },
    save: 'Guardar preferencias',
    saved: 'Guardado',
    saveFailed: 'No se pudieron guardar en tu cuenta. Se usan en este dispositivo.',
    restore: 'Restaurar valores',
  },
  footer: {
    tagline: 'Sorteador táctico de equipos para fútbol entre amigos',
    developedBy: 'Desarrollado por',
    rights: 'Todos los derechos reservados.',
    newTab: 'se abre en una pestaña nueva',
  },
  landing: {
    hero: {
      title: 'Arma los equipos del partido',
      accent: 'en segundos',
      subtitle:
        'Pega la lista del grupo de WhatsApp y Kora limpia los nombres, detecta a los arqueros, sortea equipos parejos y te deja el mensaje listo para enviar.',
      cta: 'Amistoso rápido',
      demo: 'Ver demostración',
      checks: [
        'Empieza gratis sin cuenta',
        'Más opciones con tu cuenta',
        'Arqueros repartidos entre los equipos',
      ],
    },
    demo: {
      input: 'Entrada de WhatsApp',
      clipboard: 'Portapapeles pegado',
      draw: 'Sortear',
      result: 'Alineación resultante',
      cta: 'Probar con tu lista',
    },
    steps: {
      eyebrow: 'Cómo funciona',
      title: 'De WhatsApp a la cancha en 3 pasos',
      subtitle: 'Sin planillas complejas ni discusiones interminables antes de atarte los botines.',
      paste: {
        title: 'Copia y pega la lista',
        text: 'Copia el mensaje tal cual viene del grupo de WhatsApp. Kora quita los números y las viñetas y detecta a los arqueros.',
      },
      balance: {
        title: 'Equilibrio táctico',
        text: 'Kora reparte a los arqueros entre los equipos y arma equipos del mismo tamaño.',
      },
      send: {
        title: 'Copia y envía al grupo',
        text: 'Con un solo clic tienes el mensaje con los equipos listo para pegar de vuelta en WhatsApp y confirmar el partido.',
      },
    },
    cta: {
      tag: 'Sin demoras en el vestuario',
      title: '¿Listo para el próximo partido?',
      text: 'Empieza a sortear en un instante. Sin registros ni descargas.',
    },
  },
  tool: {
    progressLabel: 'Progreso del sorteo',
    stepDone: 'completado',
    steps: { list: 'Lista', review: 'Revisión', teams: 'Equipos' },
    stepHeader: {
      paste: {
        title: 'Pega la lista de jugadores',
        subtitle:
          'Pega el texto desde WhatsApp o tus notas y Kora limpia los nombres y detecta a los arqueros.',
      },
      preview: {
        title: 'Revisa los nombres',
        subtitle: 'Verifica los nombres y los arqueros detectados y elige cuántos equipos sortear.',
      },
      result: {
        title: 'Edita los equipos',
        subtitle: 'Intercambia jugadores, ubica a los que faltan y confirma los equipos.',
      },
      confirmed: {
        title: 'Equipos confirmados',
        subtitle: 'Copia el mensaje para tu grupo o crea la imagen para compartir.',
      },
    },
    teamTitle: (n) => `Equipo ${n}`,
    playerName: (n) => `Jugador ${n}`,
    paste: {
      reviewSignIn: 'Inicia sesión para revisar la lista y editar los equipos.',
      detected: (n) => (n === 1 ? '1 jugador detectado' : `${n} jugadores detectados`),
      guide: {
        title: 'Guía de carga rápida',
        tag: 'Paso a paso',
        step1Title: 'Pega la lista tal cual',
        step1:
          'Copia el mensaje desde WhatsApp, Telegram o tus notas. Un nombre por línea o separados por comas.',
        step2Title: 'Limpieza automática',
        step2:
          'Se quitan solos los números, viñetas y guiones del inicio, y un nombre repetido cuenta una sola vez. Las aclaraciones y los emojis se conservan.',
        step3Title: 'Cómo marcar arqueros',
        step3Before: 'Escribe',
        step3Words: ['(arquero)', '(portero)', '(gk)'],
        step3After: 'junto al nombre o añade el emoji 🧤. Se reparten parejos entre los equipos.',
      },
      title: 'Entrada de lista // Portapapeles',
      clear: 'Limpiar',
      label: 'Lista de WhatsApp',
      placeholder: 'Pega aquí la lista de tu grupo de WhatsApp',
      advanced: 'Avanzado',
    },
    preview: {
      settings: 'Ajustes del partido',
      settingsTag: 'Distribución',
      listTitle: 'Jugadores detectados',
      listSubtitle: (n) => `Total procesado: ${n} en lista activa`,
      teamsTile: 'Equipos',
      perTeam: 'Por equipo',
      goalkeepers: 'Arqueros',
      evenTeams: 'Parejos',
      unevenTeams: 'Desparejos',
      onePerTeam: '1 por equipo 🧤',
      readyDetail: (n) => `${n} jugadores listos para un sorteo equilibrado`,
      status: {
        ok: 'Listo para sortear',
        tooFew: (missing, min) =>
          missing === 1
            ? `Falta 1 jugador para llegar a ${min}.`
            : `Faltan ${missing} jugadores para llegar a ${min}.`,
        tooMany: (extra, max) =>
          extra === 1
            ? `Sobra 1 jugador: el máximo es ${max}.`
            : `Sobran ${extra} jugadores: el máximo es ${max}.`,
        uneven: (count, teams) =>
          teams === 2
            ? `Son ${count} jugadores y tiene que ser un número par.`
            : `Son ${count} jugadores y con ${teams} equipos tiene que ser múltiplo de ${teams}.`,
      },
      back: 'Volver',
      backToList: 'Volver a la lista anterior',
      draw: 'Sortear',
      drawTeams: 'Sortear equipos',
      continue: 'Continuar',
      goalkeeper: 'Arquero',
      nameLabel: 'Nombre del jugador',
      edit: (name) => `Editar a ${name}`,
      remove: (name) => `Quitar a ${name}`,
      markGoalkeeper: (name) => `Marcar a ${name} como arquero`,
      unmarkGoalkeeper: (name) => `Quitar a ${name} como arquero`,
      teamsLabel: 'Cantidad de equipos a sortear',
      teamsSignIn: 'Inicia sesión para usar 3 y 4 equipos.',
      teamsPremium: '5 y 6 equipos llegan con Premium, próximamente.',
      manualSignIn: 'Inicia sesión para armar los equipos a mano.',
    },
    result: {
      imageHint: 'Exporta una imagen con formato vertical 9:16 para Instagram o WhatsApp',
      copy: 'Copiar para WhatsApp',
      copied: 'Copiado',
      copyFailed: 'No se pudo copiar. Selecciona el texto y cópialo a mano.',
      redraw: 'Volver a sortear',
      startOver: 'Empezar de nuevo',
      swapHint:
        'Toca un jugador y después uno de otro equipo para intercambiarlos. También puedes arrastrarlos.',
      selected: (name) => `Seleccionado: ${name}. Toca un jugador de otro equipo.`,
      swapped: (a, b) => `${a} y ${b} intercambiados.`,
      manualHint:
        'Toca un jugador y luego otro para intercambiarlos, un lugar libre para moverlo allí, o «Sin equipo» para sacarlo de su equipo. También puedes arrastrarlos.',
      selectedManual: (name) =>
        `Seleccionado: ${name}. Toca otro jugador, un lugar libre o «Sin equipo».`,
      moved: (name, team) => `${name} pasó a ${team}.`,
      leftTeam: (name) => `${name} quedó sin equipo.`,
      remainingDrawn: 'Se sortearon los jugadores que faltaban.',
      teamsCleared: 'Todos los jugadores quedaron sin equipo.',
      poolTitle: 'Sin equipo',
      poolHint: 'Toca o arrastra aquí a un jugador para sacarlo de su equipo.',
      poolDrop: (name) => `Sacar a ${name} de su equipo`,
      drawRemaining: 'Sortear los que faltan',
      clearTeams: 'Sacar a todos',
      freeSlot: 'Lugar libre',
      moveHere: (name, team) => `Mover a ${name} a ${team}`,
      complete: 'Equipos completos',
      confirm: 'Confirmar equipos',
      confirmed: 'Equipos confirmados.',
      missing: (count) =>
        count === 1 ? 'Falta 1 jugador por ubicar.' : `Faltan ${count} jugadores por ubicar.`,
      downloadImage: 'Descargar imagen',
      shareImage: 'Compartir imagen',
      imageSignIn: 'Inicia sesión para crear la imagen.',
      imageFailed: 'No se pudo crear la imagen. Prueba de nuevo.',
      shareFailed: 'No se pudo compartir. Prueba a descargarla.',
      hintTitle: 'Interacción táctica:',
      escKey: 'Esc',
      cancelSelection: 'Cancela la selección',
      playersOf: 'Jugadores:',
      goalkeeperCount: (n) => (n === 1 ? '1 arquero' : `${n} arqueros`),
      goalkeeperShort: 'ARQ',
      roleGoalkeeper: 'Titular en el arco',
      roleField: 'Jugador de campo',
      freeSlotHint: 'Disponible para asignación',
      placeHere: 'Ubicar aquí',
      waiting: (n) => `${n} en espera`,
      placed: (placed, total) => `${placed}/${total} ubicados`,
      readyToPlace: 'Listo para asignar',
      place: 'Ubicar',
      placeAria: (name) => `Ubicar a ${name} en un equipo`,
      removeFromTeam: (name) => `Sacar a ${name} del equipo`,
      toolsTitle: 'Herramientas de distribución',
      redrawNote: 'Aleatorio',
      clearNote: 'Vaciar',
      confirmLocked: (missing) =>
        missing === 1
          ? 'Se habilitará al ubicar a todos los jugadores (falta 1).'
          : `Se habilitará al ubicar a todos los jugadores (faltan ${missing}).`,
      backToReview: 'Volver al paso 2 (revisión)',
      playersBadge: (n) => (n === 1 ? '1 jugador' : `${n} jugadores`),
      statPlayers: 'Total de jugadores',
      statGoalkeepers: 'Arqueros',
      storyBrand: 'Generado con Kora Roster',
    },
  },
};
