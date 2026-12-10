// Reviews manager for admin.html.
// It adds a "Reviews" tab next to Portfolio / Tracker by itself, so
// admin.html only needs two extra lines (a stylesheet + this script).

import { db, auth, CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "./firebase-init.js";
import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, doc, updateDoc, deleteDoc,
  query, orderBy, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const tabsBar = document.querySelector(".admin-top-tabs");
const dashboard = document.querySelector("#dashboard-view");

if (tabsBar && dashboard) {
  // ---------- Inject the tab button + panel ----------
  const tabBtn = document.createElement("button");
  tabBtn.className = "admin-top-tab";
  tabBtn.dataset.panel = "reviews-panel";
  tabBtn.textContent = "Reviews";
  tabsBar.appendChild(tabBtn);

  const panel = document.createElement("div");
  panel.id = "reviews-panel";
  panel.className = "admin-panel";
  panel.style.display = "none";
  panel.innerHTML = `
    <div class="admin-card">
      <h2 class="admin-card-title" id="rv-form-title">Add a review</h2>
      <form id="rv-form">
        <div class="field">
          <label for="rv-name">Name</label>
          <input type="text" id="rv-name" required>
        </div>
        <div class="field">
          <label for="rv-role">Role / company (optional)</label>
          <input type="text" id="rv-role" placeholder="e.g. Founder, Brand X">
        </div>
        <div class="field">
          <label for="rv-text">Review</label>
          <textarea id="rv-text" required style="min-height: 110px;"></textarea>
        </div>
        <div class="field">
          <label for="rv-rating">Rating (1 to 5 stars)</label>
          <input type="number" id="rv-rating" min="1" max="5" step="1" value="5" required>
        </div>
        <div class="field">
          <label>Photo (optional — initials are shown if you skip it)</label>
          <div class="admin-avatar-row">
            <img id="rv-photo-preview" class="admin-avatar-preview" style="display:none;" alt="Photo preview">
            <div>
              <input type="file" id="rv-photo" accept="image/*">
              <button type="button" id="rv-photo-remove" class="admin-delete-btn" style="margin-top: 8px; display: none;">Remove photo</button>
            </div>
          </div>
        </div>
        <div class="field">
          <label><input type="checkbox" id="rv-visible" checked> Show on website</label>
        </div>
        <button type="submit" class="btn btn-primary" id="rv-save">Add review</button>
        <button type="button" class="btn btn-ghost" id="rv-cancel" style="display:none; margin-left: 8px;">Cancel edit</button>
        <p id="rv-status" class="copy-hint"></p>
      </form>
    </div>

    <div class="admin-card">
      <h2 class="admin-card-title">Your reviews</h2>
      <div id="rv-list" class="admin-project-list">
        <p class="note">Loading…</p>
      </div>
    </div>
  `;
  dashboard.appendChild(panel);

  // Switch tabs. (admin.js also wires every .admin-top-tab it finds; doing
  // the same thing twice is harmless, and this makes sure ours always works.)
  tabBtn.addEventListener("click", () => {
    document.querySelectorAll(".admin-top-tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".admin-panel").forEach((p) => (p.style.display = "none"));
    tabBtn.classList.add("active");
    panel.style.display = "block";
  });

  // ---------- Helpers ----------
  const $ = (sel) => panel.querySelector(sel);

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str == null ? "" : String(str);
    return div.innerHTML;
  }

  function initials(name) {
    return String(name || "?").trim().split(/\s+/).slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase()).join("") || "?";
  }

  const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // Cloudinary free plan: 10MB per image

  async function uploadPhoto(file) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`"${file.name}" is over 10MB. Compress it and try again.`);
    }
    const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    const res = await fetch(url, { method: "POST", body: formData });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const reason = data && data.error && data.error.message ? data.error.message : `Upload failed (HTTP ${res.status})`;
      throw new Error(reason);
    }
    return data.secure_url;
  }

  // ---------- Form state ----------
  let editingId = null;
  let photoUrl = "";
  const cache = {}; // id -> review data

  function refreshPhotoPreview() {
    const img = $("#rv-photo-preview");
    const rm = $("#rv-photo-remove");
    if (photoUrl) {
      img.src = photoUrl;
      img.style.display = "block";
      rm.style.display = "inline-block";
    } else {
      img.style.display = "none";
      rm.style.display = "none";
    }
  }

  function resetForm() {
    editingId = null;
    photoUrl = "";
    $("#rv-form").reset();
    $("#rv-rating").value = 5;
    $("#rv-visible").checked = true;
    $("#rv-form-title").textContent = "Add a review";
    $("#rv-save").textContent = "Add review";
    $("#rv-cancel").style.display = "none";
    refreshPhotoPreview();
  }

  $("#rv-cancel").addEventListener("click", () => {
    resetForm();
    $("#rv-status").textContent = "";
  });

  $("#rv-photo").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const status = $("#rv-status");
    try {
      status.textContent = "Uploading photo…";
      photoUrl = await uploadPhoto(file);
      status.textContent = "";
      refreshPhotoPreview();
    } catch (err) {
      status.textContent = err.message || "Upload failed — please try again.";
    }
    e.target.value = "";
  });

  $("#rv-photo-remove").addEventListener("click", () => {
    photoUrl = "";
    refreshPhotoPreview();
  });

  $("#rv-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("#rv-status");
    const rating = Math.max(1, Math.min(5, Math.round(Number($("#rv-rating").value) || 5)));
    const data = {
      name: $("#rv-name").value.trim(),
      role: $("#rv-role").value.trim(),
      text: $("#rv-text").value.trim(),
      rating,
      photoUrl: photoUrl || "",
      visible: $("#rv-visible").checked,
    };
    if (!data.name || !data.text) return;

    try {
      status.textContent = "Saving…";
      if (editingId) {
        await updateDoc(doc(db, "reviews", editingId), data);
        status.textContent = "Review updated.";
      } else {
        await addDoc(collection(db, "reviews"), {
          ...data,
          order: Date.now(),
          createdAt: serverTimestamp(),
        });
        status.textContent = "Review added.";
      }
      resetForm();
      setTimeout(() => { if (!editingId) status.textContent = ""; }, 3000);
    } catch (err) {
      status.textContent = err.message || "Something went wrong — please try again.";
    }
  });

  // ---------- List (live) ----------
  const list = $("#rv-list");

  list.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const r = cache[id];
    if (!r) return;

    if (btn.dataset.act === "edit") {
      editingId = id;
      photoUrl = r.photoUrl || "";
      $("#rv-name").value = r.name || "";
      $("#rv-role").value = r.role || "";
      $("#rv-text").value = r.text || "";
      $("#rv-rating").value = r.rating || 5;
      $("#rv-visible").checked = r.visible !== false;
      $("#rv-form-title").textContent = "Edit review";
      $("#rv-save").textContent = "Save changes";
      $("#rv-cancel").style.display = "inline-flex";
      $("#rv-status").textContent = "";
      refreshPhotoPreview();
      $("#rv-form").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (btn.dataset.act === "toggle") {
      try {
        await updateDoc(doc(db, "reviews", id), { visible: r.visible === false });
      } catch (err) {
        $("#rv-status").textContent = err.message || "Could not update — please try again.";
      }
    }

    if (btn.dataset.act === "delete") {
      if (!confirm("Delete this review? This can't be undone.")) return;
      try {
        await deleteDoc(doc(db, "reviews", id));
        if (editingId === id) resetForm();
      } catch (err) {
        $("#rv-status").textContent = err.message || "Could not delete — please try again.";
      }
    }
  });

  let unsubscribe = null;

  function startListening() {
    if (unsubscribe) return;
    const q = query(collection(db, "reviews"), orderBy("order", "desc"));
    unsubscribe = onSnapshot(
      q,
      (snap) => {
        Object.keys(cache).forEach((k) => delete cache[k]);
        if (snap.empty) {
          list.innerHTML = '<p class="note">No reviews yet — add your first one above.</p>';
          return;
        }
        list.innerHTML = snap.docs
          .map((d) => {
            const r = d.data();
            cache[d.id] = r;
            const hidden = r.visible === false;
            const thumb = r.photoUrl
              ? `<img class="admin-project-thumb rv-admin-thumb" src="${escapeHtml(r.photoUrl)}" alt="">`
              : `<div class="admin-project-thumb rv-admin-thumb rv-admin-initials">${escapeHtml(initials(r.name))}</div>`;
            const preview = (r.text || "").length > 90 ? r.text.slice(0, 90) + "…" : r.text || "";
            return `
              <div class="admin-project-row${hidden ? " rv-admin-hidden" : ""}">
                ${thumb}
                <div class="admin-project-info">
                  <h3>${escapeHtml(r.name || "Unnamed")}${r.role ? ` <span class="rv-admin-role">· ${escapeHtml(r.role)}</span>` : ""}</h3>
                  <p>${"★".repeat(r.rating || 5)} ${hidden ? "· Hidden" : "· Showing"} — ${escapeHtml(preview)}</p>
                </div>
                <button class="admin-edit-btn" data-act="edit" data-id="${d.id}">Edit</button>
                <button class="admin-edit-btn" data-act="toggle" data-id="${d.id}">${hidden ? "Show" : "Hide"}</button>
                <button class="admin-delete-btn" data-act="delete" data-id="${d.id}">Delete</button>
              </div>
            `;
          })
          .join("");
      },
      (err) => {
        list.innerHTML = `<p class="note">Could not load reviews: ${escapeHtml(err.message)}. Did you publish the Firestore rules for "reviews"?</p>`;
      }
    );
  }

  // Only start reading once the admin is logged in.
  onAuthStateChanged(auth, (user) => {
    if (user) startListening();
    else if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  });
}
