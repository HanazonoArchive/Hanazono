---
title: Rebuilding my portfolio as a rhythm game
description: Why I threw out the single page and rebuilt the site around a music player, a beat clock and a diagonal wipe.
date: 2026-12-02
tags: [Astro, GSAP, Web Audio]
---

This is the first log on the new site. It's a starter post: edit it, or delete it and write your own.

## The idea

I wanted the portfolio to feel like opening a rhythm game: a boot screen, **press start**, then the site arrives on the beat. Projects are picked like songs on a track-select screen, and the music keeps playing while you move around.

## How it works

- **Astro** builds every page as static HTML. Projects come from `src/data/projects.json`, and posts like this one are Markdown files in `src/content/blog/`.
- Astro's **client router** swaps pages without a reload. The background, header and music player are marked `transition:persist`, so the song never restarts.
- A small **Web Audio** engine plays the track from an `AudioBuffer`, which gives a sample-accurate beat clock. Every animation that should hit on the beat reads from it.
- **GSAP** drives the intro and the page transitions.

```ts
// everything on the beat reads from one clock
engine.onBeat((beat) => {
  if (beat % 4 === 0) flash();
});
```

## Writing a post

Create a file in `src/content/blog/`:

```md
---
title: My post
description: One line that shows in the list.
date: 2026-12-10
tags: [Notes]
---

Write here.
```

Set `draft: true` to hide a post in production while you work on it.
