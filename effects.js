// =========================================================
// effects.js — extra polish for the public pages
//   1. "Currently available for freelance" badge (toggle in admin)
//   2. Custom cursor (orange dot -> ring with "View" / "Play")
//   3. Scroll reveals (fade + slide up)
//   4. Services + tools marquee strip under the hero
//   5. Magnetic buttons
// It is loaded by site-data.js, so every page that uses site-data.js
// gets these effects. Each effect is wrapped so that if one fails,
// the others (and the rest of the site) keep working.
// =========================================================

import { db } from "./firebase-init.js";
import {
  doc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ---------- Things you can change ----------
const MARQUEE_ITEMS = [
  "Video Editing",
  "Motion Graphics",
  "Branding",
  "Graphic Design",
  "Color Grading",
  "Social Media Content",
];
const USE_TOOL_LOGOS = true; // second, slower row built from the tool logos already on your home page
const DEFAULT_AVAILABLE_TEXT = "Currently available for freelance";
const DEFAULT_BOOKED_TEXT = "Fully booked right now";

// ---------- Setup ----------
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!document.querySelector("link[data-effects-css]")) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "effects.css";
  link.dataset.effectsCss = "1";
  document.head.appendChild(link);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function safely(name, fn) {
  try { fn(); } catch (err) { console.warn(`effects.js: "${name}" failed`, err); }
}

// =========================================================
// 1. Availability badge
// =========================================================
function initBadge() {
  const host = document.querySelector(".hero-text");
  if (!host) return;

  const badge = document.createElement("a");
  badge.className = "avail";
  badge.href = "contact.html";
  badge.hidden = true;
  badge.innerHTML = `<span class="avail-dot" aria-hidden="true"></span><span class="avail-text"></span>`;
  host.insertBefore(badge, host.firstChild);

  const textEl = badge.querySelector(".avail-text");

  function paint(data) {
    const status = (data && data.status) || "available";
    const custom = data && typeof data.text === "string" ? data.text.trim() : "";

    if (status === "hidden") {
      badge.hidden = true;
      return;
    }
    const booked = status === "booked";
    badge.classList.toggle("avail-booked", booked);
    textEl.textContent = custom || (booked ? DEFAULT_BOOKED_TEXT : DEFAULT_AVAILABLE_TEXT);
    badge.hidden = false;
  }

  onSnapshot(
    doc(db, "site", "availability"),
    (snap) => paint(snap.exists() ? snap.data() : null),
    () => paint(null)
  );
}

// =========================================================
// 2. Custom cursor
// =========================================================
function initCursor() {
  if (!finePointer) return;

  const root = document.createElement("div");
  root.className = "cx";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `<div class="cx-circle"><span class="cx-label"></span></div>`;
  document.body.appendChild(root);
  document.documentElement.classList.add("has-cx");

  const circle = root.querySelector(".cx-circle");
  const label = root.querySelector(".cx-label");

  let tx = -100, ty = -100, x = -100, y = -100, first = true;

  function frame() {
    x += (tx - x) * 0.24;
    y += (ty - y) * 0.24;
    root.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Places where the normal system cursor is better (typing, video controls, pop-ups).
  const NATIVE = ".lightbox-overlay, input, textarea, select, video[controls]";
  const INTERACTIVE = "a, button, .btn, .filter-btn, .tool-pill, .rv-arrow, .rv-dot, summary, label";

  function modeFor(target) {
    if (!target || !target.closest) return {};
    if (target.closest(NATIVE)) return { native: true };
    const card = target.closest(".card[data-id]");
    if (card) return { ring: 76, label: card.dataset.category === "video" ? "Play" : "View" };
    if (target.closest(INTERACTIVE)) return { ring: 46 };
    return {};
  }

  document.addEventListener("mousemove", (e) => {
    tx = e.clientX;
    ty = e.clientY;
    if (first) { x = tx; y = ty; first = false; }
    root.classList.add("show");
  }, { passive: true });

  document.addEventListener("mouseover", (e) => {
    const m = modeFor(e.target);
    root.classList.toggle("native", !!m.native);
    root.classList.toggle("ring", !!m.ring);
    root.classList.toggle("has-label", !!m.label);
    if (m.ring) circle.style.setProperty("--s", m.ring + "px");
    if (m.label) label.textContent = m.label;
  }, { passive: true });

  document.addEventListener("mousedown", () => root.classList.add("down"));
  document.addEventListener("mouseup", () => root.classList.remove("down"));
  document.documentElement.addEventListener("mouseleave", () => root.classList.remove("show"));
  document.documentElement.addEventListener("mouseenter", () => root.classList.add("show"));
}

// =========================================================
// 3. Scroll reveals
// =========================================================
function initReveal() {
  if (reduceMotion || !("IntersectionObserver" in window)) return;

  const SELECTOR = [
    ".section-head", ".card", ".tool-pill", ".tool-chip", ".pull-quote",
    ".about-copy", ".contact-grid > *", ".footer-cta", ".footer-row",
  ].join(",");

  document.documentElement.classList.add("js-reveal");

  // Items we've already animated once. Cards and sections are redrawn from
  // the database (more than once while the page loads), and we don't want
  // them to flash and re-animate each time.
  const seen = new Set();
  const keyOf = (el) =>
    el.dataset.id || el.className + "|" + (el.textContent || "").trim().slice(0, 60);

  const io = new IntersectionObserver(
    (entries) => {
      entries
        .filter((e) => e.isIntersecting)
        .forEach((e, i) => {
          const el = e.target;
          io.unobserve(el);
          seen.add(keyOf(el));
          el.style.transitionDelay = i * 90 + "ms";
          el.classList.add("in");
          // Hand the element back to its normal styles once the reveal is done,
          // so hover effects aren't slowed down by the reveal timing.
          setTimeout(() => {
            el.classList.remove("reveal", "in");
            el.style.transitionDelay = "";
          }, 1100 + i * 90);
        });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );

  function tag(root) {
    if (root.nodeType !== 1) return;
    const found = [];
    if (root.matches(SELECTOR)) found.push(root);
    root.querySelectorAll(SELECTOR).forEach((n) => found.push(n));
    found.forEach((el) => {
      if (el.classList.contains("reveal")) return;
      if (el.closest(".lightbox-overlay, .hero")) return;
      if (seen.has(keyOf(el))) return;
      el.classList.add("reveal");
      io.observe(el);
    });
  }

  tag(document.body);
  new MutationObserver((muts) => {
    muts.forEach((m) => m.addedNodes.forEach(tag));
  }).observe(document.body, { childList: true, subtree: true });
}

// =========================================================
// 4. Marquee strip
// =========================================================
function initMarquee() {
  const hero = document.querySelector(".hero");
  if (!hero || document.querySelector(".mq")) return;

  const textBlock = MARQUEE_ITEMS
    .map((t, i) =>
      `<span class="mq-item${i % 2 ? " mq-fill" : ""}">${escapeHtml(t)}</span><span class="mq-sep" aria-hidden="true">•</span>`
    )
    .join("");

  const row = (inner, extraClass) => `
    <div class="mq-row ${extraClass || ""}">
      <div class="mq-track">
        <div class="mq-group">${inner}</div>
        <div class="mq-group" aria-hidden="true">${inner}</div>
      </div>
    </div>`;

  let rows = row(textBlock.repeat(2));

  if (USE_TOOL_LOGOS) {
    const tools = Array.from(document.querySelectorAll(".tool-pill"))
      .map((pill) => {
        const img = pill.querySelector("img");
        const name = (pill.querySelector("span") || pill).textContent.trim();
        return img && img.src ? { src: img.src, name } : null;
      })
      .filter(Boolean);

    if (tools.length) {
      const toolBlock = tools
        .map((t) => `<span class="mq-tool"><img src="${escapeHtml(t.src)}" alt=""><span>${escapeHtml(t.name)}</span></span>`)
        .join("");
      rows += row(toolBlock.repeat(3), "mq-row-tools");
    }
  }

  const strip = document.createElement("section");
  strip.className = "mq";
  strip.setAttribute("aria-label", "Services and tools");
  strip.innerHTML = rows;
  hero.insertAdjacentElement("afterend", strip);
}

// =========================================================
// 5. Magnetic buttons
// =========================================================
function initMagnetic() {
  if (!finePointer || reduceMotion) return;

  const SELECTOR = ".btn, .rv-arrow";
  let mx = 0, my = 0, queued = false;

  function update() {
    queued = false;
    document.querySelectorAll(SELECTOR).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const dx = mx - (r.left + r.width / 2);
      const dy = my - (r.top + r.height / 2);
      const reach = Math.max(r.width, r.height) / 2 + 70;
      if (Math.hypot(dx, dy) < reach) {
        el.style.translate = `${clamp(dx * 0.28, -12, 12)}px ${clamp(dy * 0.28, -10, 10)}px`;
      } else if (el.style.translate) {
        el.style.translate = "";
      }
    });
  }

  document.addEventListener("mousemove", (e) => {
    mx = e.clientX;
    my = e.clientY;
    if (!queued) { queued = true; requestAnimationFrame(update); }
  }, { passive: true });

  document.documentElement.addEventListener("mouseleave", () => {
    document.querySelectorAll(SELECTOR).forEach((el) => (el.style.translate = ""));
  });
}

// ---------- Go ----------
safely("badge", initBadge);
safely("marquee", initMarquee);
safely("reveal", initReveal);
safely("cursor", initCursor);
safely("magnetic", initMagnetic);
