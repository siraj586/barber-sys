// ─────────────────────────────────────────────────────────────
//  APP SETTINGS — one config for the whole SaaS.
//  Per-salon settings (name, hours, services…) live in Firestore:
//  salons/{slug}. The TEMPLATES below are what a new salon starts with.
// ─────────────────────────────────────────────────────────────
window.APP_CONFIG = {
  appName: "BarberBook",

  // ── Subscription ──
  // 0 = no free trial: the system opens only after the admin activates a paid plan.
  // (firestore.rules isActive() only checks plans/{slug}.until.)
  trialDays: 0,
  price: "$10 / month",
  payInstructions: "Pay with Whish Money, OMT or cash, then message us on WhatsApp and we'll activate your account within a few hours.",
  whatsapp: "96171590629",               // international format, digits only
  adminEmail: "sirajmassoud089@gmail.com", // can open admin.html (must match firestore.rules)

  firebase: {
    apiKey: "AIzaSyBk7UrbZKRqqD3VRiPa0xV-bCRKjCiqId8",
    authDomain: "barber-6fd42.firebaseapp.com",
    projectId: "barber-6fd42",
    storageBucket: "barber-6fd42.firebasestorage.app",
    messagingSenderId: "161028021716",
    appId: "1:161028021716:web:2879113c57fd1dd5454a41",
  },
};

// Starting point for each business type (only "barber" for now).
window.TEMPLATES = {
  barber: {
    currency: "$",
    openTime: "10:00",
    closeTime: "21:00",
    slotMinutes: 30,
    closedDays: [],          // 0 = Sunday … 6 = Saturday
    daysAhead: 14,
    services: [
      { id: "haircut",       name: "Haircut",         price: 10 },
      { id: "beard",         name: "Beard",           price: 5  },
      { id: "haircut-beard", name: "Haircut + Beard", price: 15 },
      { id: "kids",          name: "Kids Haircut",    price: 8  },
    ],
  },
};
