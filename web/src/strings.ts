/**
 * All UI strings for the web app (MASTER_GUIDE 10.9: one resource file, English only).
 * Copy rules: plain language, sentences <= 20 words, no exclamation marks except success toasts.
 * Screen bodies below are placeholders for the scaffold (P1-W1); real copy lands with each screen task.
 */
export const strings = {
  appName: 'CareRelay',

  shell: {
    skipToContent: 'Skip to main content',
    primaryNav: 'Main',
    circleSwitcher: 'Switch circle',
    noCircle: 'No circle yet',
    account: 'Account',
    accountInitialFallback: '?',
    listPaneLabel: 'Timeline list',
    detailPaneLabel: 'Details',
  },

  nav: {
    log: 'Log',
    timeline: 'Timeline',
    handoff: 'Handoff',
    more: 'More',
  },

  screens: {
    log: {
      title: 'Log',
      body: 'Your circle’s notes will appear here.',
    },
    timeline: {
      title: 'Timeline',
      body: 'Notes from everyone in your circle, newest first.',
      detailPlaceholder: 'Choose a note to see its details.',
    },
    handoff: {
      title: 'Handoff',
      body: 'Make a short handoff for whoever is next.',
    },
    digest: {
      title: 'Weekly digest',
      body: 'A summary of the week and questions for the doctor.',
    },
    scan: {
      title: 'Scan label',
      body: 'Take a photo of a medicine label to read it.',
    },
    more: {
      title: 'More',
      body: 'Circle, AI privacy, account and about.',
    },
    onboarding: {
      title: 'Care notes your family can share — privately.',
      body: 'Type a quick note. CareRelay organizes it on your device and writes the handoff for whoever’s next.',
    },
    join: {
      title: 'Join a circle',
      bodyWithCode: (code: string) => `Invite code: ${code}`,
    },
    bench: {
      title: 'Benchmark',
      body: 'Developer page. Shown only when the benchmark flag is on.',
    },
    notFound: {
      title: 'Page not found',
      body: 'This page does not exist.',
      backHome: 'Go to Log',
    },
  },

  loading: 'Loading…',

  errors: {
    routeTitle: 'Something went wrong',
    routeBody: 'This screen could not open. Reload the page to try again.',
  },

  /** Shared presentational components (src/ui/components). */
  components: {
    close: 'Close',
    dismiss: 'Dismiss',
    working: 'Working…',

    /** F6 source chip variants: always icon + text. */
    source: {
      on_device: 'On this device',
      cloud: 'Google Cloud · names hidden',
      none: 'No AI',
      seed: 'Demo data',
      offline: 'Offline',
      syncing: 'Waiting to sync',
      organizing: 'Organizing…',
      buttonLabel: (chip: string) => `${chip}. Where was this made?`,
    },

    /** 10.2 composer AI mode chip (current routing). */
    aiMode: {
      label: 'AI mode',
      on_device: 'Private AI on this device',
      cloud: 'Cloud, names hidden',
      none: 'No AI',
    },

    privacy: {
      title: 'Where was this made?',
      where: {
        on_device: 'Organized by the private AI on this device. Your note did not leave it.',
        cloud: 'Organized by Google Cloud (Gemini). Names and numbers were hidden before sending.',
        none: 'Saved as a plain note. No AI was used.',
        seed: 'Fictional demo data. No AI was used.',
      },
      model: 'Model',
      sentHeading: 'Exactly what was sent',
      sentRegion: 'Text sent to Google Cloud',
      sentUnavailable:
        'The sent text is kept only until CareRelay is closed. It is no longer available.',
      freeTierHeading: 'About the Gemini free tier',
      freeTier: [
        'When CareRelay uses Google Cloud, it uses the free tier of the Gemini Developer API.',
        'On the free tier, Google may use what is sent to improve its products. People may review it.',
        'CareRelay hides names and numbers before sending. Please avoid typing real identifying details.',
      ],
      ledger: 'Open Privacy Ledger',
      done: 'Done',
    },

    consent: {
      title: 'Send with names hidden?',
      intro:
        'Private AI is not available here. CareRelay can ask Google Cloud to organize this instead.',
      previewHeading: 'This is exactly what will be sent:',
      previewRegion: 'Text that will be sent',
      hidden: (n: number) =>
        n === 0
          ? 'No names or numbers were found to hide.'
          : n === 1
            ? '1 name or number is hidden.'
            : `${n} names or numbers are hidden.`,
      send: 'Send with names hidden',
      plain: 'Save as plain note',
    },

    kinds: {
      med: 'Medicine',
      symptom: 'Symptom',
      meal: 'Meal',
      mood: 'Mood',
      vitals: 'Vitals',
      activity: 'Activity',
      note: 'Note',
    },

    filters: {
      label: 'Filter notes',
      all: 'All',
      med: 'Meds',
      symptom: 'Symptoms',
      meal: 'Meals',
      mood: 'Mood',
      vitals: 'Vitals',
      activity: 'Activity',
      note: 'Notes',
      followups: 'Follow-ups',
    },

    day: {
      today: 'Today',
      yesterday: 'Yesterday',
      count: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
    },

    entry: {
      owner: 'Owner',
      joined: (date: string) => `(joined ${date})`,
      formerMember: '(former member)',
      redFlag: 'Possible emergency noted',
      edited: 'Edited',
      pending: 'Waiting to sync',
      toDo: 'To do:',
      itemsLabel: 'Items',
      followUpsLabel: 'To do',
      edit: 'Edit',
      editLabel: (time: string) => `Edit note from ${time}`,
      organizing: 'Organizing note…',
    },

    editor: {
      title: 'Edit note',
      whereMade: 'Where was this made?',
      itemsHeading: 'Items',
      item: (n: number) => `Item ${n}`,
      kind: 'Kind',
      text: 'What',
      value: 'Amount or reading',
      valueHint: 'Optional. For example 2 tablets or 120/80.',
      remove: 'Remove',
      removeItem: (n: number) => `Remove item ${n}`,
      addItem: 'Add item',
      maxItems: (n: number) => `You can add up to ${n} items.`,
      noItems: 'No items. Add one below.',
      followUpsHeading: 'To do',
      followUp: (n: number) => `To do ${n}`,
      removeFollowUp: (n: number) => `Remove to do ${n}`,
      addFollowUp: 'Add to do',
      maxFollowUps: (n: number) => `You can add up to ${n} to-dos.`,
      save: 'Save changes',
      cancel: 'Cancel',
      counter: (n: number, max: number) => `${n} of ${max} characters`,
      required: 'Type a few words.',
      tooLong: (max: number) => `Use ${max} characters or fewer.`,
      fixErrors: 'Some fields need a fix. Check the messages below each field.',
      delete: 'Delete note',
      deleteConfirm: 'Delete this note for everyone in the circle? This cannot be undone.',
      deleteYes: 'Delete',
      deleteNo: 'Keep note',
    },

    composer: {
      label: 'New note',
      placeholder: 'What happened? e.g. Gave 2 BP tablets at 9, ate half lunch, a bit dizzy',
      counter: (n: number, max: number) =>
        `${n.toLocaleString('en-US')} / ${max.toLocaleString('en-US')}`,
      remaining: (n: number) => `${n.toLocaleString('en-US')} characters left.`,
      limitReached: 'Character limit reached.',
      when: 'When?',
      now: 'Now',
      whenLabel: 'When did this happen?',
      whenHint: 'Up to 7 days back.',
      whenError: 'Choose a time in the last 7 days, not in the future.',
      useNow: 'Use now',
      save: 'Save note',
      stage: {
        on_device: 'Organizing on this device…',
        cloud: 'Organizing with Google Cloud (names hidden)…',
      },
    },

    redFlag: {
      heading: 'Possible emergency',
      matched: 'Words noticed:',
      countdown: (label: string, s: number) => `${label} (${s})`,
      waitHint: (s: number) => `You can close this in ${s} seconds.`,
    },

    model: {
      title: 'Private AI on this device',
      status: {
        available: 'Ready',
        downloadable: 'Not downloaded',
        downloading: 'Downloading',
        unavailable: 'Not supported',
      },
      available: 'Notes are organized on this device and never leave it.',
      downloadable: 'This device can run private AI after a one-time download.',
      sizeWarning: 'The model is several GB. Use Wi-Fi. It can take 10 to 40 minutes.',
      meanwhileSmart: 'CareRelay keeps working with Google Cloud (names hidden) meanwhile.',
      meanwhilePrivate: 'Until it is ready, notes are saved as plain notes.',
      download: 'Download private AI model',
      downloading: (n: number) => `Downloading… ${n}%`,
      progressLabel: 'Private AI model download',
      announce: (n: number) => `Download ${n}% done.`,
      unavailable:
        "This device can't run private AI. CareRelay will use Google Cloud with names hidden, or plain notes in Private mode.",
      reason: 'Reason:',
    },

    offline: 'Offline — changes will sync',
    demo: 'Demo data is fictional.',
    disclaimer:
      'AI can make mistakes. CareRelay is not medical advice. Check with a clinician or pharmacist.',
  },

  common: {
    cancel: 'Cancel',
    continue: 'Continue',
    save: 'Save',
    delete: 'Delete',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Share',
    tryAgain: 'Try again',
    back: 'Back',
    close: 'Close',
  },

  app: {
    shell: {
      online: 'Online',
      offline: 'Offline',
      addCircle: 'Create or join a circle',
      circleDeletedTitle: 'This circle was deleted by its owner',
      circleDeletedBody: 'Its notes are gone. You can open another circle or start a new one.',
    },
    // Screen copy. Each screen task edits ONLY its own block below.
    onboarding: {
      // ONBOARDING-JOIN block
    },
    join: {
      // ONBOARDING-JOIN block
    },
    log: {
      // LOG-TIMELINE block
    },
    timeline: {
      // LOG-TIMELINE block
    },
    handoff: {
      // HANDOFF-DIGEST block
    },
    digest: {
      // HANDOFF-DIGEST block
    },
    more: {
      // MORE block
    },
  },
} as const;

export type Strings = typeof strings;
