// ─────────────────────────────────────────────────────────────
//  DATA LAYER — shared by the dashboard and the booking page.
//  Demo mode  → localStorage (this browser only)
//  Live mode  → Firebase Firestore (customers' bookings reach the barber instantly)
// ─────────────────────────────────────────────────────────────
(function () {
  const CFG = window.SHOP_CONFIG;
  const LS_KEY = "number1_reservations";
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const live = !!(CFG.firebase && CFG.firebase.apiKey);

  let db = null, auth = null;
  const localListeners = [];

  // ─── helpers ───
  const pad = n => String(n).padStart(2, "0");
  const U = {
    localDate(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    nowTime() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    addDays(dateStr, n) { const d = new Date(dateStr + "T00:00:00"); d.setDate(d.getDate() + n); return U.localDate(d); },
    formatDate(dateStr, opts = { weekday: "short", month: "short", day: "numeric" }) {
      if (!dateStr) return "";
      return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", opts);
    },
    formatTime(t) {
      if (!t) return "";
      const [h, m] = t.split(":").map(Number);
      return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
    },
    money(n) { return CFG.currency + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-US"); },
    escapeHtml(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); },
    serviceById(id) { return CFG.services.find(s => s.id === id) || null; },
    timeSlots() {
      const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
      const out = [];
      for (let m = toMin(CFG.openTime); m + CFG.slotMinutes <= toMin(CFG.closeTime); m += CFG.slotMinutes) {
        out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
      }
      return out;
    },
  };

  function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
  function slotId(date, time) { return `${date}_${time.replace(":", "")}`; }
  function slotTaken() { const e = new Error("SLOT_TAKEN"); e.code = "SLOT_TAKEN"; return e; }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  // ─── localStorage backend ───
  function lsRead() { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } }
  function lsWrite(list) {
    localStorage.setItem(LS_KEY, JSON.stringify(list));
    localListeners.forEach(cb => cb(list));
  }
  function lsConflict(list, date, time, exceptId) {
    return list.some(x => x.id !== exceptId && x.date === date && x.time === time && x.status !== "done");
  }

  // ─── public API ───
  const Store = {
    live,

    async init() {
      if (!live) return;
      await loadScript(SDK + "firebase-app-compat.js");
      await Promise.all([
        loadScript(SDK + "firebase-firestore-compat.js"),
        loadScript(SDK + "firebase-auth-compat.js"),
      ]);
      firebase.initializeApp(CFG.firebase);
      db = firebase.firestore();
      auth = firebase.auth();
    },

    // Barber login (live mode only)
    onAuth(cb) { if (!live) return cb({ local: true }); auth.onAuthStateChanged(cb); },
    signIn(email, pw) { return auth.signInWithEmailAndPassword(email, pw); },
    signOut() { return live ? auth.signOut() : Promise.resolve(); },

    // Live list of all reservations (dashboard)
    subscribe(cb, onError) {
      if (!live) {
        localListeners.push(cb);
        window.addEventListener("storage", e => { if (e.key === LS_KEY) cb(lsRead()); });
        cb(lsRead());
        return;
      }
      db.collection("reservations").onSnapshot(
        snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        onError
      );
    },

    // Booked times on a date (booking page) — exposes only times, never names/phones
    async takenTimes(date) {
      if (!live) return lsRead().filter(r => r.date === date && r.status !== "done").map(r => r.time);
      const snap = await db.collection("slots").where("date", "==", date).get();
      return snap.docs.map(d => d.data().time);
    },

    async add(r) {
      if (!live) {
        const list = lsRead();
        if (lsConflict(list, r.date, r.time)) throw slotTaken();
        const rec = { id: genId(), ...r };
        list.push(rec); lsWrite(list);
        return rec;
      }
      const slotRef = db.collection("slots").doc(slotId(r.date, r.time));
      if ((await slotRef.get()).exists) throw slotTaken();
      const ref = db.collection("reservations").doc();
      const batch = db.batch();
      batch.set(slotRef, { date: r.date, time: r.time, resId: ref.id });
      batch.set(ref, r);
      try { await batch.commit(); }
      catch (e) { if (e.code === "permission-denied") throw slotTaken(); throw e; }
      return { id: ref.id, ...r };
    },

    async update(id, patch, prev) {
      const moved = patch.date && patch.time && (patch.date !== prev.date || patch.time !== prev.time);
      if (!live) {
        const list = lsRead();
        if (moved && lsConflict(list, patch.date, patch.time, id)) throw slotTaken();
        lsWrite(list.map(x => (x.id === id ? { ...x, ...patch } : x)));
        return;
      }
      const batch = db.batch();
      if (moved) {
        const newSlot = db.collection("slots").doc(slotId(patch.date, patch.time));
        if ((await newSlot.get()).exists) throw slotTaken();
        batch.delete(db.collection("slots").doc(slotId(prev.date, prev.time)));
        batch.set(newSlot, { date: patch.date, time: patch.time, resId: id });
      }
      batch.update(db.collection("reservations").doc(id), patch);
      await batch.commit();
    },

    async remove(r) {
      if (!live) { lsWrite(lsRead().filter(x => x.id !== r.id)); return; }
      const batch = db.batch();
      batch.delete(db.collection("reservations").doc(r.id));
      batch.delete(db.collection("slots").doc(slotId(r.date, r.time)));
      await batch.commit();
    },
  };

  window.Store = Store;
  window.U = U;
})();
