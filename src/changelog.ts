export const CHANGELOG: { version: string; date: string; title: string; items: string[] }[] = [
  {
    version: '0.4.1',
    date: '2026-12-19',
    title: 'Import fixes',
    items: [
      'Importing a character card no longer copies its description into every step. Each part of the card goes into the first matching step only.',
      'Clearing a step now also removes its done tick, so the step count stays right.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-18',
    title: 'Mezzanine addon',
    items: [
      'Dramatis now also runs inside Mezzanine 0.9 as an addon: build character and world cards with your Mezzanine connections, and they land straight in your Mezzanine library.',
      'Install it in Mezzanine under Settings, Addons, Discover. The website works as before and keeps exporting cards as files.',
    ],
  },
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
