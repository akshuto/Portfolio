// Public reviews slider (home page).
// Looks for <div id="reviews-mount"></div> on the page, reads the "reviews"
// collection from Firestore in real time, and draws a glass-style slider.
// Reviews are managed from the "Reviews" tab in admin.html (reviews-admin.js).

import { db } from "./firebase-init.js";
import {
  collection, query, orderBy, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const mount = document.querySelector("#reviews-mount");

if (mount) {
  let autoplayTimer = null;
  let resizeBound = false;

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function initials(name) {
    const parts = String(name || "?").trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p.charAt(0).toUpperCase()).join("") || "?";
  }

  function starsHTML(rating) {
    const n = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
    return (
      `<span aria-hidden="true">${"★".repeat(n)}<span class="rv-star-off">${"★".repeat(5 - n)}</span></span>` +
      `<span class="rv-sr">${n} out of 5 stars</span>`
    );
  }

  function cardHTML(r) {
    const avatar = r.photoUrl
      ? `<img class="rv-avatar" src="${escapeHtml(r.photoUrl)}" alt="" loading="lazy">`
      : `<div class="rv-avatar rv-avatar-fallback" aria-hidden="true">${escapeHtml(initials(r.name))}</div>`;
    return `
      <article class="rv-card">
        <div class="rv-top">
          <div class="rv-mark" aria-hidden="true">“</div>
          <div class="rv-stars">${starsHTML(r.rating)}</div>
        </div>
        <p class="rv-text">${escapeHtml(r.text)}</p>
        <div class="rv-person">
          ${avatar}
          <div class="rv-person-info">
            <strong>${escapeHtml(r.name)}</strong>
            ${r.role ? `<span>${escapeHtml(r.role)}</span>` : ""}
          </div>
        </div>
      </article>
    `;
  }

  function render(reviews) {
    clearInterval(autoplayTimer);

    // No visible reviews -> show nothing at all (no empty section on the site).
    if (!reviews.length) {
      mount.innerHTML = "";
      return;
    }

    mount.innerHTML = `
      <section class="section reviews-section" id="reviews">
        <div class="wrap">
          <div class="section-head">
            <div>
              <div class="duo-bar"></div>
              <h2 class="section-title">Kind words</h2>
              <p class="section-sub">What people say about working with me.</p>
            </div>
            <div class="rv-controls">
              <button type="button" class="rv-arrow" data-dir="-1" aria-label="Previous review">←</button>
              <button type="button" class="rv-arrow" data-dir="1" aria-label="Next review">→</button>
            </div>
          </div>
          <div class="rv-track" tabindex="0" aria-label="Client reviews">
            ${reviews.map(cardHTML).join("")}
          </div>
          <div class="rv-dots" role="tablist" aria-label="Choose a review"></div>
        </div>
      </section>
    `;

    setupSlider(mount.querySelector(".reviews-section"), reviews.length);
  }

  function setupSlider(section, count) {
    const track = section.querySelector(".rv-track");
    const dotsWrap = section.querySelector(".rv-dots");
    const controls = section.querySelector(".rv-controls");
    const cards = Array.from(track.children);

    dotsWrap.innerHTML = cards
      .map((_, i) => `<button type="button" class="rv-dot" data-i="${i}" aria-label="Go to review ${i + 1}"></button>`)
      .join("");
    const dots = Array.from(dotsWrap.children);

    function stepSize() {
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return cards[0].getBoundingClientRect().width + gap;
    }

    function currentIndex() {
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      if (atEnd) return count - 1;
      return Math.max(0, Math.min(count - 1, Math.round(track.scrollLeft / stepSize())));
    }

    function updateDots() {
      const i = currentIndex();
      dots.forEach((d, n) => d.classList.toggle("active", n === i));
    }

    function goTo(i) {
      track.scrollTo({ left: i * stepSize(), behavior: "smooth" });
    }

    function next() {
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      if (atEnd) track.scrollTo({ left: 0, behavior: "smooth" });
      else track.scrollBy({ left: stepSize(), behavior: "smooth" });
    }

    function prev() {
      if (track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth, behavior: "smooth" });
      else track.scrollBy({ left: -stepSize(), behavior: "smooth" });
    }

    // If every review already fits on screen, there is nothing to slide.
    function checkFit() {
      const fits = track.scrollWidth <= track.clientWidth + 4;
      section.classList.toggle("rv-static", fits);
      controls.style.display = fits ? "none" : "";
      dotsWrap.style.display = fits ? "none" : "";
      return fits;
    }

    let ticking = false;
    track.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { updateDots(); ticking = false; });
    });

    controls.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-dir]");
      if (!btn) return;
      Number(btn.dataset.dir) > 0 ? next() : prev();
    });
    dotsWrap.addEventListener("click", (e) => {
      const dot = e.target.closest("[data-i]");
      if (dot) goTo(Number(dot.dataset.i));
    });
    track.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    });

    // Auto-slide every 6s; pauses while someone hovers, focuses or touches it.
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let paused = false;
    ["mouseenter", "focusin", "touchstart"].forEach((ev) =>
      section.addEventListener(ev, () => (paused = true), { passive: true })
    );
    ["mouseleave", "focusout", "touchend"].forEach((ev) =>
      section.addEventListener(ev, () => (paused = false), { passive: true })
    );
    if (!reduceMotion) {
      autoplayTimer = setInterval(() => {
        if (!paused && !document.hidden && !section.classList.contains("rv-static")) next();
      }, 6000);
    }

    requestAnimationFrame(() => { checkFit(); updateDots(); });
    if (!resizeBound) {
      resizeBound = true;
      window.addEventListener("resize", () => {
        const s = mount.querySelector(".reviews-section");
        if (!s) return;
        const t = s.querySelector(".rv-track");
        const fits = t.scrollWidth <= t.clientWidth + 4;
        s.classList.toggle("rv-static", fits);
        s.querySelector(".rv-controls").style.display = fits ? "none" : "";
        s.querySelector(".rv-dots").style.display = fits ? "none" : "";
      });
    }
  }

  // Newest first, same as projects. "visible" is filtered here (not in the
  // query) so no extra Firestore index is needed.
  const q = query(collection(db, "reviews"), orderBy("order", "desc"));
  onSnapshot(
    q,
    (snap) => {
      const items = [];
      snap.forEach((d) => {
        const r = d.data();
        if (r.visible !== false) items.push(r);
      });
      render(items);
    },
    (err) => {
      console.error("Could not load reviews:", err);
      mount.innerHTML = "";
    }
  );
}
