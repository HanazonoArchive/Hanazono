export type Track = {
  src: string;
  title: string;
  artist: string;
  bpm: number;
  offset?: number;
  loop?: boolean;
  loopStart?: number;
  loopEnd?: number;
};

/**
 * One place to tune the feel of the site.
 * Add your own music: drop mp3s in /public/audio and list them in `playlist`.
 */
export const site = {
  title: 'Hanazono',
  handle: 'HANAZONO',
  description: 'Jay Mark V. Agsoy — software developer and systems engineer. Projects, write-ups and experiments.',
  /**
   * The music. The first entry is the theme: the intro is timed to it (drop on beat 16).
   * Add your own songs below it; they show up in the disc player's playlist.
   *   loop: true  → loops between loopStart and loopEnd forever
   *   loop: false → plays once, then the next song starts
   */
  playlist: [
    {
      src: '/audio/theme.mp3',
      title: 'Hanazono Theme (demo)',
      artist: 'generated placeholder',
      bpm: 180,
      offset: 0, // seconds before beat 1 — nudge if the visuals feel early/late
      loop: true,
      loopStart: (16 * 60) / 180, // after the 4-bar build
      loopEnd: (80 * 60) / 180, // 16-bar drop
    },
    // { src: '/audio/my-song.mp3', title: 'My Song', artist: 'Me', bpm: 175 },
  ] as Track[],
  /** beat of the theme the intro's last word lands on */
  dropBeat: 16,
  intro: {
    /** the word the intro lands on at the drop */
    word: 'FUTURE',
    /** the words that flash on each beat before it — same family, all about what's next */
    words: ['TOMORROW', 'BEYOND', 'HORIZON', 'NEXT', 'EVOLVE', 'ASCEND', 'FORWARD', 'INFINITE', 'DAWN', 'VISION', 'NEW ERA', 'ONWARD', 'RISE'],
    /** only play the full intro once per browser session */
    oncePerSession: true,
  },
  nav: [
    { href: '/', label: 'HOME', sub: 'start' },
    { href: '/about/', label: 'ABOUT', sub: 'profile' },
    { href: '/projects/', label: 'PROJECTS', sub: 'track select' },
    { href: '/blog/', label: 'BLOG', sub: 'logs' },
    { href: '/credentials/', label: 'CREDENTIALS', sub: 'verified' },
    { href: '/contact/', label: 'CONTACT', sub: 'say hello' },
  ],
  contact: {
    /**
     * Optional. Leave empty and the form opens the visitor's email app with the message filled in.
     * To receive messages without that step, make a free form at formspree.io (or web3forms.com)
     * and paste its endpoint here, e.g. 'https://formspree.io/f/abcdwxyz'.
     */
    formEndpoint: '',
  },
} as const;
