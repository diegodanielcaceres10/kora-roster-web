export const en = {
  language: {
    label: 'Language',
  },
  theme: {
    toDark: 'Switch to dark mode',
    toLight: 'Switch to light mode',
  },
  meta: {
    landing: {
      title: 'Kora Roster – Build match teams in seconds',
      description:
        'Paste your WhatsApp group list and get two fair, randomized teams with the goalkeepers split, ready to send.',
    },
    tool: {
      title: 'Quick match – Kora Roster',
      description:
        'Paste the list, check the names, draw two teams and copy the message for your WhatsApp group.',
    },
    account: {
      title: 'My account – Kora Roster',
      description: 'Sign in with Google and manage your Kora Roster preferences.',
    },
  },
  account: {
    title: 'My account',
    subtitle:
      'Manage your account and customize how your teams and the message for your WhatsApp group look.',
    signInLink: 'Sign in',
    signInPrompt:
      'Sign in with your Google account to save your preferences and use them on any device.',
    unavailable: 'Signing in is not available yet.',
    scriptError: 'Could not load Google sign-in. Check your connection and try again.',
    invalidToken: 'The sign-in could not be verified. Try again.',
    signOut: 'Sign out',
    nameLabel: 'Name',
    emailLabel: 'Email',
    planLabel: 'Plan',
    planFree: 'Free',
    planPro: 'Pro',
    planUntil: (date: string) => `until ${date}`,
  },
  locks: {
    signInLink: 'Sign in',
  },
  brandImages: {
    eyebrow: 'Brand',
    title: 'Images',
    description: 'Your logo and an image for each team appear in the images you share.',
    logo: 'Logo',
    team: (n: number) => `Team ${n}`,
    fileLabel: (what: string) => `Choose an image for ${what}`,
    choose: 'Choose image',
    replace: 'Replace',
    remove: 'Remove',
    busy: 'Working…',
    lockedNote: 'The logo and the images of the teams are part of the Pro plan.',
    errors: {
      unsupported_type: 'Use a JPG, PNG or WebP image.',
      source_too_large: 'That file is too big. Choose one under 8 MB.',
      unreadable: 'That image could not be read. Try another one.',
      too_heavy: 'That image is too heavy even after shrinking it. Try a simpler one.',
      not_pro: 'Images are part of the Pro plan.',
      config_mismatch: 'The images service is not set up correctly. Try again later.',
      upload_failed: 'The image could not be uploaded. Try again.',
      save_failed: 'The image was uploaded but could not be saved. Try again.',
      remove_failed: 'The image could not be removed. Try again.',
    },
  },
  preferences: {
    teamsSection: 'Team customization',
    templateSection: 'WhatsApp template',
    eyebrow: 'Matchday preferences',
    title: 'Settings',
    description: 'They are saved to your account and used when you build teams while signed in.',
    teamCount: { label: 'Number of teams', default: (n: number) => `${n} by default` },
    teams: {
      iconLabel: (team: string) => `${team}: icon`,
      colorLabel: (team: string) => `${team}: color`,
    },
    template: {
      header: 'Message header',
      headerPlaceholder: 'For example: Friendly on Thursday at 9 pm',
      location: 'Pitch location',
      locationPlaceholder: 'For example: 123 Main Street or a Google Maps link',
      locationSample: 'Example pitch, 123 Main Street',
      footer: 'Message footer',
      footerPlaceholder: 'For example: Please confirm your attendance',
      numbering: 'Numbering',
      numberingDot: '1. Name',
      numberingParen: '1) Name',
      numberingDash: '1- Name',
      numberingNone: 'No numbers',
    },
    preview: {
      title: 'Preview',
      messageTab: 'WhatsApp',
      imageTab: 'Image',
      imageAlt: 'Preview of the image to download',
      imageLoading: 'Preparing the image…',
    },
    save: 'Save preferences',
    saved: 'Saved',
    saveFailed: 'Could not save to your account. They are used on this device.',
    restore: 'Restore defaults',
  },
  footer: {
    tagline: 'Tactical team picker for friendly football',
    developedBy: 'Developed by',
    rights: 'All rights reserved.',
    newTab: 'opens in a new tab',
  },
  landing: {
    hero: {
      title: 'Build the match teams',
      accent: 'in seconds',
      subtitle:
        'Paste your WhatsApp group list and Kora cleans up the names, spots the goalkeepers, draws even teams and gives you a message ready to send.',
      cta: 'Quick match',
      demo: 'See a demo',
      checks: [
        'Start free, no account',
        'More options with your account',
        'Goalkeepers split across the teams',
      ],
    },
    demo: {
      input: 'WhatsApp input',
      clipboard: 'Pasted from the clipboard',
      draw: 'Draw',
      result: 'Resulting line-up',
      cta: 'Try it with your list',
    },
    steps: {
      eyebrow: 'How it works',
      title: 'From WhatsApp to the pitch in 3 steps',
      subtitle: 'No complicated spreadsheets, no endless arguments before you lace up.',
      paste: {
        title: 'Copy and paste the list',
        text: 'Copy the message as it comes from the WhatsApp group. Kora removes the numbers and bullets and spots the goalkeepers.',
      },
      balance: {
        title: 'Tactical balance',
        text: 'Kora splits the goalkeepers across the teams and builds teams of the same size.',
      },
      send: {
        title: 'Copy and send to the group',
        text: 'With a single click you get the message with the teams, ready to paste back into WhatsApp and confirm the match.',
      },
    },
    cta: {
      tag: 'No delays in the changing room',
      title: 'Ready for the next match?',
      text: 'Start drawing in an instant. No sign-up, nothing to download.',
    },
  },
  tool: {
    progressLabel: 'Draw progress',
    stepDone: 'completed',
    steps: { list: 'List', review: 'Review', teams: 'Teams' },
    stepHeader: {
      paste: {
        title: 'Paste the player list',
        subtitle:
          'Paste the text from WhatsApp or your notes and Kora cleans up the names and spots the goalkeepers.',
      },
      preview: {
        title: 'Check the names',
        subtitle:
          'Check the names and the goalkeepers spotted, and choose how many teams to draw.',
      },
      result: {
        title: 'Edit the teams',
        subtitle: 'Swap players, place the ones left out and confirm the teams.',
      },
      confirmed: {
        title: 'Teams confirmed',
        subtitle: 'Copy the message for your group or create the image to share.',
      },
    },
    teamTitle: (n: number) => `Team ${n}`,
    // The examples of the app use numbered players, never real names.
    playerName: (n: number) => `Player ${n}`,
    paste: {
      reviewSignIn: 'Sign in to review the list and edit the teams.',
      detected: (n: number) => (n === 1 ? '1 player detected' : `${n} players detected`),
      guide: {
        title: 'Quick loading guide',
        tag: 'Step by step',
        step1Title: 'Paste the list as it is',
        step1:
          'Copy the message from WhatsApp, Telegram or your notes. One name per line, or separated by commas.',
        step2Title: 'Automatic cleanup',
        step2:
          'Numbers, bullets and dashes at the start are removed, and a repeated name counts once. Notes in brackets and emojis are kept.',
        step3Title: 'How to mark goalkeepers',
        step3Before: 'Write',
        step3Words: ['(goalkeeper)', '(goalie)', '(gk)'],
        step3After: 'next to the name, or add the glove emoji 🧤. They are spread evenly across the teams.',
      },
      title: 'List input // Clipboard',
      clear: 'Clear',
      label: 'WhatsApp list',
      placeholder: 'Paste the list from your WhatsApp group here',
      advanced: 'Advanced',
    },
    preview: {
      settings: 'Match settings',
      settingsTag: 'Distribution',
      listTitle: 'Players found',
      listSubtitle: (n: number) => `Total processed: ${n} in the active list`,
      teamsTile: 'Teams',
      perTeam: 'Per team',
      goalkeepers: 'Goalkeepers',
      evenTeams: 'Even',
      unevenTeams: 'Uneven',
      onePerTeam: '1 per team 🧤',
      readyDetail: (n: number) => `${n} players ready for a balanced draw`,
      status: {
        ok: 'Ready to draw',
        tooFew: (missing: number, min: number) =>
          missing === 1
            ? `1 more player needed to reach ${min}.`
            : `${missing} more players needed to reach ${min}.`,
        tooMany: (extra: number, max: number) =>
          extra === 1
            ? `1 player too many: the maximum is ${max}.`
            : `${extra} players too many: the maximum is ${max}.`,
        uneven: (count: number, teams: number) =>
          teams === 2
            ? `${count} players: the number has to be even.`
            : `${count} players: with ${teams} teams the number has to be a multiple of ${teams}.`,
      },
      back: 'Back',
      backToList: 'Back to the pasted list',
      draw: 'Draw teams',
      drawTeams: 'Draw teams',
      continue: 'Continue',
      goalkeeper: 'Goalkeeper',
      nameLabel: 'Player name',
      edit: (name: string) => `Edit ${name}`,
      remove: (name: string) => `Remove ${name}`,
      markGoalkeeper: (name: string) => `Mark ${name} as goalkeeper`,
      unmarkGoalkeeper: (name: string) => `Unmark ${name} as goalkeeper`,
      teamsLabel: 'Number of teams to draw',
      teamsSignIn: 'Sign in to use 3 and 4 teams.',
      teamsPremium: '5 and 6 teams come with Premium, coming soon.',
      manualSignIn: 'Sign in to build the teams by hand.',
    },
    result: {
      imageHint: 'Export a vertical 9:16 image for Instagram or WhatsApp',
      copy: 'Copy for WhatsApp',
      copied: 'Copied',
      copyFailed: 'Could not copy. Select the text and copy it by hand.',
      redraw: 'Draw again',
      startOver: 'Start over',
      swapHint:
        'Tap a player, then a player from another team, to swap them. You can also drag them.',
      selected: (name: string) => `Selected: ${name}. Tap a player from another team.`,
      swapped: (a: string, b: string) => `${a} and ${b} swapped.`,
      manualHint:
        'Tap a player, then another player to swap them, a free spot to move them there, or "Without a team" to take them out of their team. You can also drag them.',
      selectedManual: (name: string) =>
        `Selected: ${name}. Tap another player, a free spot or "Without a team".`,
      moved: (name: string, team: string) => `${name} moved to ${team}.`,
      leftTeam: (name: string) => `${name} is now without a team.`,
      remainingDrawn: 'The remaining players were drawn.',
      teamsCleared: 'Everybody is now without a team.',
      poolTitle: 'Without a team',
      poolHint: 'Tap or drag a player here to take them out of their team.',
      poolDrop: (name: string) => `Take ${name} out of their team`,
      drawRemaining: 'Draw the rest',
      clearTeams: 'Remove everyone',
      freeSlot: 'Free spot',
      moveHere: (name: string, team: string) => `Move ${name} to ${team}`,
      complete: 'Teams complete',
      confirm: 'Confirm teams',
      confirmed: 'Teams confirmed.',
      missing: (count: number) =>
        count === 1 ? '1 player still needs a team.' : `${count} players still need a team.`,
      downloadImage: 'Download image',
      shareImage: 'Share image',
      imageSignIn: 'Sign in to create the image.',
      imageFailed: 'The image could not be created. Try again.',
      shareFailed: 'It could not be shared. Try downloading it.',
      hintTitle: 'Tactical controls:',
      escKey: 'Esc',
      cancelSelection: 'Cancels the selection',
      playersOf: 'Players:',
      goalkeeperCount: (n: number) => (n === 1 ? '1 goalkeeper' : `${n} goalkeepers`),
      goalkeeperShort: 'GK',
      roleGoalkeeper: 'Starts in goal',
      roleField: 'Outfield player',
      freeSlotHint: 'Available to assign',
      placeHere: 'Place here',
      waiting: (n: number) => `${n} waiting`,
      placed: (placed: number, total: number) => `${placed}/${total} placed`,
      readyToPlace: 'Ready to assign',
      place: 'Place',
      placeAria: (name: string) => `Place ${name} in a team`,
      removeFromTeam: (name: string) => `Take ${name} out of the team`,
      toolsTitle: 'Distribution tools',
      redrawNote: 'Random',
      clearNote: 'Empty',
      confirmLocked: (missing: number) =>
        missing === 1
          ? 'It unlocks once every player has a team (1 missing).'
          : `It unlocks once every player has a team (${missing} missing).`,
      backToReview: 'Back to step 2 (review)',
      playersBadge: (n: number) => (n === 1 ? '1 player' : `${n} players`),
      statPlayers: 'Total players',
      statGoalkeepers: 'Goalkeepers',
      storyBrand: 'Made with Kora Roster',
    },
  },
};

export type Dictionary = typeof en;
