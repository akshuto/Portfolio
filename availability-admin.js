// Availability badge control for admin.html.
// Adds an "Availability badge" card at the top of the Portfolio tab.
// It saves to the Firestore document site/availability, which the
// public home page listens to in real time (see effects.js).
// No new Firestore rules are needed: the existing "site" rule already
// allows anyone to read and only the logged-in admin to write.

import { db, auth } from "./firebase-init.js";
import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc, getDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const portfolioPanel = document.querySelector("#portfolio-panel");

if (portfolioPanel) {
  const card = document.createElement("div");
  card.className = "admin-card";
  card.innerHTML = `
    <h2 class="admin-card-title">Availability badge</h2>
    <p class="note" style="margin-top: 0;">The small pulsing dot at the top of your home page. Changes go live instantly.</p>
    <div class="field">
      <label for="av-status">Status</label>
      <select id="av-status">
        <option value="available">Available for freelance (green)</option>
        <option value="booked">Fully booked (amber)</option>
        <option value="hidden">Hide the badge</option>
      </select>
    </div>
    <div class="field">
      <label for="av-text">Custom text (optional — leave empty to use the default wording)</label>
      <input type="text" id="av-text" maxlength="60" placeholder="e.g. Taking new projects from January">
    </div>
    <button type="button" class="btn btn-primary" id="av-save">Save</button>
    <p id="av-status-msg" class="copy-hint"></p>
  `;
  portfolioPanel.insertBefore(card, portfolioPanel.firstChild);

  const statusSel = card.querySelector("#av-status");
  const textInput = card.querySelector("#av-text");
  const saveBtn = card.querySelector("#av-save");
  const msg = card.querySelector("#av-status-msg");
  const ref = doc(db, "site", "availability");

  let loaded = false;

  onAuthStateChanged(auth, async (user) => {
    if (!user || loaded) return;
    loaded = true;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        statusSel.value = d.status || "available";
        textInput.value = d.text || "";
      }
    } catch (err) {
      msg.textContent = "Could not load the current setting: " + (err.message || err);
    }
  });

  saveBtn.addEventListener("click", async () => {
    try {
      msg.textContent = "Saving…";
      await setDoc(
        ref,
        {
          status: statusSel.value,
          text: textInput.value.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      msg.textContent = "Saved — your home page is updated.";
      setTimeout(() => { msg.textContent = ""; }, 3000);
    } catch (err) {
      msg.textContent = err.message || "Could not save — please try again.";
    }
  });
}
