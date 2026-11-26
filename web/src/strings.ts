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
} as const;

export type Strings = typeof strings;
