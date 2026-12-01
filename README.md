# Hanazono — portfolio v2

A minimal, rhythm-game style portfolio: loading screen → a kinetic **FUTURE** intro locked to the music's beat (180 BPM) → a beat-reactive home screen. The music keeps playing across every page (corner disc player with a playlist), and each navigation runs a full-screen "now loading" cover that opens diagonally. Clicking the avatar on the home page replays the whole intro.

The colour scheme is pulled from the GitHub profile picture at build time.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | **Astro 7** (static output) + TypeScript | Real pages for every project and post, zero JS by default, Markdown blog built in |
| Navigation | Astro `ClientRouter` + `transition:persist` | Pages swap without a reload, so the audio, background and player never restart |
| Animation | **GSAP 3** + SplitText | Intro timeline, page wipes, text reveals |
| Audio | Web Audio API (`AudioBuffer` + `AnalyserNode`) | Sample-accurate loop and beat clock; the visualizer reads live frequency data |
| Graphics | Canvas 2D | Ring visualizer, triangles background |
| Type | Zen Kaku Gothic New + M PLUS 1 Code | Japanese-designed type, static weights (no width axis, so nothing shifts) |
| Colours | `scripts/palette.mjs` + sharp | Reads the GitHub avatar on every `dev`/`build`, writes `src/data/palette.json` |
| UI kit | Hand-built, minimal (see `src/styles/global.css`) | Off-the-shelf libraries look generic for this style |
| Hosting | Cloudflare (Workers static assets), `wrangler.jsonc` | Same as v1 |
| Player | Corner disc badge | Spins while playing, expands on hover; one shared start so the track can never play twice |

## Run it

Requires **Node 22.23.4+** (Astro 7 needs it).

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs ./dist
npm run preview    # serve ./dist locally
```

## Project layout

```
src/
  site.config.ts          # title, nav, music track, BPM, intro word ← start here
  data/
    profile.json          # name, bio, links, experience, philosophy
    projects.json         # projects (same format as v1) → /projects/<id>/
    skills.json  certifications.json  explorations.json  timeline.json
    github-cache.json     # filled by the GitHub Action (stars, release, languages, last commit)
    palette.json          # colours from the GitHub avatar (generated, but committed as a fallback)
  content/blog/*.md       # blog posts → /blog/<file-name>/
  pages/                  # index, about, projects/, blog/, credentials, 404
  components/Shell.astro  # persisted header, disc player, transition cover, boot screen
  scripts/
    audio.ts              # audio engine + beat clock
    intro.ts              # boot loader + kinetic FUTURE sequence
    transitions.ts        # band wipe + diagonal reveal (Astro router hooks)
    visualizer.ts         # home ring visualizer
    background.ts         # triangles + light shafts
    main.ts               # wires everything per page
    state.ts              # root classes that survive page swaps (playing, muted, intro)
  styles/global.css       # tokens + .label .btn .sec .tags, header, disc player, cover, intro
public/                   # images, screenshots, certificates, resume.pdf, audio/
scripts/update-github-cache.mjs   # run by .github/workflows/update-github-cache.yml
```

## Common edits

**Add a project.** Add an entry to `src/data/projects.json` (same fields as v1, plus optional `liveUrl`). Put its screenshot in `public/projects/` and set `"image": "/projects/<file>.png"`. A page appears at `/projects/<id>/`.

**Write a post.** Create `src/content/blog/my-post.md`:

```md
---
title: My post
description: One line for the list.
date: 2026-12-10
tags: [Notes]
draft: false
---
Write here.
```

**Add your own music.** Drop audio files (mp3, ogg, m4a, wav…) into `public/audio/`. They're picked up automatically on the next build and show in the playlist (click the spinning disc).

- A file named **`Intro`** (`Intro.mp3`, any capitalisation) always plays first: on the intro, when someone clicks your picture on the home page, and as track 01.
- When a track finishes, the next one starts; after the last one it goes back to Intro.
- Other files are sorted by name and get their title from the file name (`my_new-song.mp3` → "My New Song") at `defaultBpm`. To set a proper title, artist or BPM, list the file in `tracks` in `src/site.config.ts`:

```ts
{ src: '/audio/my-song.mp3', title: 'My Song', artist: 'Me', bpm: 175 },
```

The player has previous / play-pause / next buttons; pausing freezes the beat visuals too.

The intro animation is timed to the Intro track: its last word lands on `dropBeat` (beat 16). The included `Intro.mp3` is a generated placeholder (180 BPM, 4-bar build, drop at beat 16); `scripts/make-demo-track.py` regenerates it. For your own Intro, put the drop on beat 16 or change `dropBeat`, and set its real BPM in `tracks`.

**Change the intro words.** In `src/site.config.ts`, `site.intro.words` flash one per beat (TOMORROW, BEYOND, HORIZON…) and `site.intro.word` is the one it lands on at the drop (FUTURE). Nav labels (and the small line shown on the loading cover) are in `site.nav`. Set `oncePerSession: false` to show the intro on every visit while you tweak it (or click the avatar in the centre of the home page).

**Heading glitch.** Every 5 seconds one visible heading glitches for a moment. Change `EVERY` (ms), `CHANCE` (1 = every time) or the junk characters at the top of `src/scripts/glitch.ts`. It's drawn on overlay layers, so headings never change size, and it's off for visitors who prefer reduced motion.

**Colours.** They come from your GitHub avatar automatically (`npm run palette` to refresh by hand; `node scripts/palette.mjs --file pic.png` to use another image). The defaults are at the top of `src/styles/global.css`.

## Contact page

`/contact/` has a short form (name, email, topic, message) plus direct links (email with a copy button, GitHub, LinkedIn, résumé).

- By default the form opens the visitor's email app with the message already written, addressed to the email in `src/data/profile.json`.
- To receive messages directly instead, create a free form at formspree.io (or web3forms.com) and paste its endpoint into `contact.formEndpoint` in `src/site.config.ts`. The form then sends in place and shows a confirmation. A hidden field filters out simple spam bots.

## Studio (hidden editor)

Go to **`/studio/`** (not linked anywhere, not indexed). It lets you add, edit, reorder and delete projects, write blog posts in Markdown, manage credentials (with certificate image and PDF uploads), upload screenshots, and see a live preview (desktop or phone width).

1. Copy `.env.example` to `.env` and set `STUDIO_PASSWORD=…`. On Cloudflare, add `STUDIO_PASSWORD` as a build variable instead (`.env` is not committed).
2. Run `npm run dev` and open `http://localhost:4321/studio/` (or use the live site).
3. Edit, then **Download zip**. Copy its `src/` and `public/` folders into the repo root, delete any files listed in `HOW-TO-APPLY.txt`, then commit and push.

Notes:
- Work in progress is saved in your browser, so a refresh doesn't lose it. Uploaded images are kept only until you close the tab, so download the zip first.
- The site has no server, so the password check runs in the browser against a salted hash (the password itself is never in the build). That's fine here: the studio can only make a zip, it can't change the live site. For a hard lock, put `/studio/*` behind Cloudflare Access.

## Deploy (Cloudflare)

`wrangler.jsonc` now serves `./dist` instead of the repo root. In the Cloudflare dashboard (Workers & Pages → hanazono → Settings → Build):

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- Node version comes from `.node-version` (22).

`public/_redirects` sends the old `project.html` / `credentials.html` URLs to the new pages.

The GitHub Action still refreshes `src/data/github-cache.json` twice a day; each commit it makes triggers a rebuild, so stars and releases stay current.

## Accessibility

- `prefers-reduced-motion`: no intro, no wipes, static background.
- Everything is keyboard reachable; **Esc** skips the intro; ↑/↓ browse the track select.
- Sound can be turned off from the disc player and the choice is remembered.
