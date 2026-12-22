---
layout: page
title: Photos
icon: fa-solid fa-camera
order: 6
---

<style>
/* The wall fills everything right of the sidebar and below the top bar.
   260px / 300px / 3rem are the theme's sidebar widths and top bar height. */
.photo-wall {
  --row-h: 10rem;
  --gap: 0.5rem;
  position: fixed;
  top: 3rem;
  left: 0;
  width: 100vw;
  height: calc(100vh - 3rem);
  height: calc(100dvh - 3rem);
  overflow: hidden;
  overflow: clip;
  background: var(--main-bg);
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.photo-wall.is-dragging,
.photo-wall.is-dragging .photo-tile {
  cursor: grabbing;
}

.photo-wall:focus-visible {
  outline: 2px solid var(--link-color);
  outline-offset: -2px;
}

.photo-plane {
  display: grid;
  grid-auto-rows: var(--row-h);
  row-gap: var(--gap);
  width: max-content;
  will-change: transform;
}

.photo-row {
  display: flex;
  width: max-content;
  will-change: transform;
}

.photo-tile {
  cursor: grabbing;
}

.photo-wall:focus-visible {
  outline: 2px solid var(--link-color);
  outline-offset: -2px;
}

.photo-plane {
  display: grid;
  width: max-content;
  will-change: transform;
}

.photo-block {
  display: grid;
  grid-template-columns: repeat(6, var(--tile-w));
  column-gap: var(--gap);
  padding: 0 calc(var(--gap) / 2);
}

.photo-tile {
  display: block;
  flex: none;
  height: 100%;
  margin-right: var(--gap);
  padding: 0;
  border: 0;
  border-radius: 2px;
  overflow: hidden;
  background: var(--card-header-bg, var(--sidebar-bg));
  cursor: pointer;
  animation: photo-in 1.4s cubic-bezier(0.18, 0.71, 0.11, 1) var(--delay, 0s) backwards;
}

.photo-wall.is-settled .photo-tile {
  animation: none;
}

.photo-tile:focus-visible,
.photo-tile.is-focused {
  outline: 3px solid var(--link-color);
  outline-offset: 2px;
}

.photo-tile img {
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  margin: 0;
  pointer-events: none;
}

@keyframes photo-in {
  from { opacity: 0; transform: scale(0.3); }
}

/* Full, uncropped photo */
.photo-view {
  max-width: none;
  max-height: none;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-out;
}

.photo-view[open] {
  display: grid;
  place-items: center;
}

.photo-view::backdrop {
  background: rgba(16, 15, 15, 0.92);
}

.photo-view img {
  max-width: 94vw;
  max-height: 92vh;
  margin: 0;
  border-radius: 2px;
}

.photo-view button {
  position: fixed;
  top: 0.75rem;
  right: 0.75rem;
  width: 2.75rem;
  height: 2.75rem;
  border: 0;
  border-radius: 50%;
  background: rgba(16, 15, 15, 0.7);
  color: #FFFCF0;
  font-size: 1.1rem;
}

/* Nothing below the wall on this page */
#panel-wrapper,
#tail-wrapper,
#back-to-top {
  display: none !important;
}

@media (min-width: 768px) {
  .photo-wall {
    --row-h: 20rem;
    --gap: 0.75rem;
  }
}

@media (min-width: 850px) {
  .photo-wall { left: 260px; width: calc(100vw - 260px); }
}

@media (min-width: 1650px) {
  .photo-wall { left: 300px; width: calc(100vw - 300px); }
}

@media (prefers-reduced-motion: reduce) {
  .photo-tile { animation: none; }
}
</style>

{% comment %}
  Every image dropped into pictures/infinity-scroll/ shows up here on the next build.
  Run tools/make-photo-thumbs.ps1 after adding photos so the wall loads small copies.
{% endcomment %}
{% assign exts = ".jpg,.jpeg,.png,.webp,.gif,.avif" | split: "," %}
{% assign first = true %}

<div class="photo-wall" id="photo-wall" tabindex="0" role="region" aria-label="Photo wall. Drag, scroll or use the arrow keys to move around."></div>

<script type="application/json" id="photo-list">
[{% for file in site.static_files %}{% assign ext = file.extname | downcase %}{% if file.path contains "/pictures/infinity-scroll/" and exts contains ext %}{% unless file.path contains "/thumbs/" %}{% assign thumb_path = "/pictures/infinity-scroll/thumbs/" | append: file.name | append: ".jpg" %}{% assign thumb = site.static_files | where: "path", thumb_path | first %}{% unless first %},{% endunless %}{"full": {{ file.path | relative_url | jsonify }}, "thumb": {{ thumb.path | default: file.path | relative_url | jsonify }}}{% assign first = false %}{% endunless %}{% endif %}{% endfor %}]
</script>

<noscript>This page needs JavaScript to show the photos.</noscript>

<script defer src="{{ '/assets/js/photo-wall.js' | relative_url }}"></script>
