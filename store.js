// ─────────────────────────────────────────────────────────────
//  DATA LAYER (multi-tenant) — shared by every page.
//
//  Firestore layout:
//    owners/{uid}                    → who owns which salon (owner + admin read)
//    salons/{slug}                   → salon settings (public read)
//    plans/{slug}                    → paid-until date, written ONLY by the admin (public read)
//    salons/{slug}/reservations/{id} → bookings (owner only, while the salon is active)
//    salons/{slug}/slots/{date_HHMM} → booked times (public read, no personal data)
//
//  A salon is "active" during its free trial (createdAt + trialDays)
//  or while plans/{slug}.until is in the future. firestore.rules enforces it.
// ─────────────────────────────────────────────────────────────
(function () {
  const APP = window.APP_CONFIG;
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const DAY = 86400000;
  const clone = o => JSON.parse(JSON.stringify(o));

  let db = null, auth = null;
  let cfg = clone(window.TEMPLATES.barber);   // current salon's settings
  let slug = null;                            // current salon's id
  let plan = null;                            // plans/{slug} data, or null

  // ─── helpers (read the current salon's settings) ───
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
    money(n) { return cfg.currency + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-US"); },
    escapeHtml(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); },
    serviceById(id) { return cfg.services.find(s => s.id === id) || null; },
    slugify(s) { return String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); },
    timeSlots() {
      const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
      const out = [];
      for (let m = toMin(cfg.openTime); m + cfg.slotMinutes <= toMin(cfg.closeTime); m += cfg.slotMinutes) {
        out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
      }
      return out;
    },
  };

  // Access state of a salon (settings + plan doc) at time `now`
  function accessOf(salon, planDoc, now = Date.now()) {
    const trialEnd = (salon.createdAt || 0) + APP.trialDays * DAY;
    const paidUntil = (planDoc && planDoc.until) || 0;
    const until = Math.max(trialEnd, paidUntil);
    return {
      active: until > now,
      paid: paidUntil > now,                       // true only while a paid period is running
      trialEnd, paidUntil, until,
      daysLeft: Math.max(0, Math.ceil((until - now) / DAY)),
    };
  }

  function slotId(date, time) { return `${date}_${time.replace(":", "")}`; }
  function codeError(code) { const e = new Error(code); e.code = code; return e; }
  const slotTaken = () => codeError("SLOT_TAKEN");

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  const salonRef = () => db.collection("salons").doc(slug);
  const col = name => salonRef().collection(name);

  // ─── public API ───
  const Store = {
    get cfg() { return cfg; },
    get slug() { return slug; },
    get plan() { return plan; },
    access() { return accessOf(cfg, plan); },
    accessOf,

    async init() {
      await loadScript(SDK + "firebase-app-compat.js");
      await Promise.all([
        loadScript(SDK + "firebase-firestore-compat.js"),
        loadScript(SDK + "firebase-auth-compat.js"),
      ]);
      firebase.initializeApp(APP.firebase);
      db = firebase.firestore();
      auth = firebase.auth();
    },

    // ── salons ──
    async loadSalon(s) {
      const snap = await db.collection("salons").doc(s).get();
      if (!snap.exists) return null;
      slug = s;
      cfg = { ...clone(window.TEMPLATES.barber), ...snap.data() };
      const p = await db.collection("plans").doc(s).get();
      plan = p.exists ? p.data() : null;
      return cfg;
    },

    async slugAvailable(s) {
      return !(await db.collection("salons").doc(s).get()).exists;
    },

    // Finds the salon that belongs to a signed-in owner
    async loadMySalon(uid) {
      const o = await db.collection("owners").doc(uid).get();
      if (!o.exists) return null;
      return Store.loadSalon(o.data().slug);
    },

    async saveSettings(patch) {
      await salonRef().update(patch);
      cfg = { ...cfg, ...patch };
    },

    // ── auth ──
    get user() { return auth.currentUser; },
    onAuth(cb) { auth.onAuthStateChanged(cb); },
    signIn(email, pw) { return auth.signInWithEmailAndPassword(email, pw); },
    signOut() { return auth.signOut(); },
    resetPassword(email) { return auth.sendPasswordResetEmail(email); },
    async signInWithGoogle() {
      const cred = await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
      return cred.user;
    },

    // Creates salons/{slug} + owners/{uid} for the CURRENT signed-in user
    async createSalon({ ownerName, phone, salonName, slug: wanted, type }) {
      const user = auth.currentUser;
      if (!user) throw codeError("auth/no-user");
      if (!(await Store.slugAvailable(wanted))) throw codeError("SLUG_TAKEN");
      const tpl = clone(window.TEMPLATES[type] || window.TEMPLATES.barber);
      const now = Date.now();
      const batch = db.batch();
      batch.set(db.collection("salons").doc(wanted), {
        ownerUid: user.uid, name: salonName, type: "barber", ...tpl, createdAt: now,
      });
      batch.set(db.collection("owners").doc(user.uid), {
        ownerName, phone, email: user.email || "", slug: wanted, createdAt: now,
      });
      try { await batch.commit(); }
      catch (e) {
        if (e.code === "permission-denied") throw codeError("SLUG_TAKEN");
        throw e;
      }
      slug = wanted;
      return user.uid;
    },

    // Email + password sign-up: account first, then the salon
    async signUp({ email, password, ...rest }) {
      if (!(await Store.slugAvailable(rest.slug))) throw codeError("SLUG_TAKEN");
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      try { return await Store.createSalon(rest); }
      catch (e) {
        try { await cred.user.delete(); } catch {}   // don't leave an account without a salon
        throw e;
      }
    },

    // ── reservations (dashboard) ──
    subscribe(cb, onError) {
      col("reservations").onSnapshot(
        snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        onError
      );
    },

    // Booked times on a date (booking page) — exposes only times, never names/phones
    async takenTimes(date) {
      const snap = await col("slots").where("date", "==", date).get();
      return snap.docs.map(d => d.data().time);
    },

    async add(r) {
      const slotRef = col("slots").doc(slotId(r.date, r.time));
      if ((await slotRef.get()).exists) throw slotTaken();
      const ref = col("reservations").doc();
      const batch = db.batch();
      batch.set(slotRef, { date: r.date, time: r.time, resId: ref.id });
      batch.set(ref, r);
      try { await batch.commit(); }
      catch (e) { if (e.code === "permission-denied") throw slotTaken(); throw e; }
      return { id: ref.id, ...r };
    },

    async update(id, patch, prev) {
      const moved = patch.date && patch.time && (patch.date !== prev.date || patch.time !== prev.time);
      const batch = db.batch();
      if (moved) {
        const newSlot = col("slots").doc(slotId(patch.date, patch.time));
        if ((await newSlot.get()).exists) throw slotTaken();
        batch.delete(col("slots").doc(slotId(prev.date, prev.time)));
        batch.set(newSlot, { date: patch.date, time: patch.time, resId: id });
      }
      batch.update(col("reservations").doc(id), patch);
      await batch.commit();
    },

    async remove(r) {
      const batch = db.batch();
      batch.delete(col("reservations").doc(r.id));
      batch.delete(col("slots").doc(slotId(r.date, r.time)));
      await batch.commit();
    },

    // ── admin (rules only allow the admin's verified email) ──
    async adminList() {
      const [salons, plans, owners] = await Promise.all([
        db.collection("salons").get(), db.collection("plans").get(), db.collection("owners").get(),
      ]);
      const planBy = {}; plans.docs.forEach(d => { planBy[d.id] = d.data(); });
      const ownerBy = {}; owners.docs.forEach(d => { const o = d.data(); ownerBy[o.slug] = o; });
      return salons.docs.map(d => {
        const s = d.data();
        return { slug: d.id, name: s.name, createdAt: s.createdAt, owner: ownerBy[d.id] || null,
                 plan: planBy[d.id] || null, access: accessOf(s, planBy[d.id]) };
      }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },

    // Sets "paid until". Pass a timestamp in ms (use Date.now() or less to expire it).
    setPlanUntil(s, until) {
      return db.collection("plans").doc(s).set({ until, updatedAt: Date.now() });
    },
  };

  window.Store = Store;
  window.U = U;
})();
