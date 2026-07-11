/* =========================================================
   firebase.js
   Firebase v10 (modular) initialization for
   "Our First Little Adventure".

   This file:
   1. Initializes the Firebase app + Firestore.
   2. Exposes window.AdventureFirebase.saveResponse(data), which
      script.js calls after the visitor agrees to share their
      adventure choices.
   3. Writes one document per completed adventure into the
      "responses" collection, stamped with a server timestamp.

   HOW TO USE:
   Replace the placeholder values in firebaseConfig below with
   your own project's config (Firebase console → Project settings
   → General → Your apps → SDK setup and configuration).
   ========================================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ---------- Placeholder config — replace with your own project values ---------- */
const firebaseConfig = {
  apiKey: "AIzaSyDxHaGIYwJeL23N6sytLrtykpBIbj5N6J0",
  authDomain: "our-first-adventure.firebaseapp.com",
  projectId: "our-first-adventure",
  storageBucket: "our-first-adventure.firebasestorage.app",
  messagingSenderId: "396589084462",
  appId: "1:396589084462:web:bc29793cdf2684625654bf"
};

/* ---------- Initialize Firebase + Firestore ---------- */
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

/**
 * Saves one completed-adventure document to the "responses" collection.
 * @param {Object} data - fields collected in script.js (selectedDate,
 *   sunriseOrSunset, pizzaOrMomos, beachOrMountains, luckyWheelReward,
 *   completionTime, deviceType, browser, randomSessionId)
 * @returns {Promise<{ok: boolean, id?: string, error?: any}>}
 */
async function saveResponse(data) {
  try {
    const docRef = await addDoc(collection(db, "responses"), {
      ...data,
      timestamp: serverTimestamp()
    });
    console.log("✅ Firestore Save Success", docRef.id);
  } catch (error) {
   console.error("❌ Firestore Save Failed", error);
    return { ok: false, error };
  }
}

/* ---------- Bridge for the non-module script.js ---------- */
window.AdventureFirebase = { saveResponse };
window.dispatchEvent(new Event("adventure-firebase-ready"));
