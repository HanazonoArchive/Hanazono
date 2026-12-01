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
 * Add your own music: drop audio files into /public/audio (see `tracks`).
 */
export const site = {
  title: 'Hanazono',
  handle: 'HANAZONO',
  description: 'Jay Mark V. Agsoy — software developer and systems engineer. Projects, write-ups and experiments.',
  /**
   * The music. Every audio file in /public/audio is picked up automatically:
   *  - a file named Intro (Intro.mp3, intro.ogg, …) always plays first — on the intro,
   *    when someone clicks your picture, and as track 01 of the playlist
   *  - when a track ends the next one starts; after the last one it goes back to Intro
   *  - files not listed below get their title from the file name and `defaultBpm`
   * List a file here only to give it a nicer title, an artist or its real BPM.
   */
  tracks: [
    { src: '/audio/Intro.mp3', title: 'Hanazono Theme (demo)', artist: 'generated placeholder', bpm: 180 },
    // { src: '/audio/my-song.mp3', title: 'My Song', artist: 'Me', bpm: 175 },
  ] as Track[],
  defaultBpm: 180,
  /** beat of the Intro track the intro animation's last word lands on */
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
