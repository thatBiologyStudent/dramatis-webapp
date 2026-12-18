export const CHANGELOG: { version: string; date: string; title: string; items: string[] }[] = [
  {
    version: '0.3.0',
    date: '2026-12-18',
    title: 'New look',
    items: [
      'New look with the same colours and fonts as Mezzanine and Alembic.',
      'Your characters in a sidebar; the open character fills the middle.',
      'Settings open as a dialog over your work.',
      'Dark mode only.',
      'New app icon in the same family as Mezzanine and Alembic.',
      'World cards: the new Miniworlds preset builds a narrator-run world with People and Places steps; import Wyvern, SillyTavern or Mezzanine world cards to keep editing them.',
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;
