// ─────────────────────────────────────────────────────────────
//  SHOP SETTINGS — edit these to match the shop
// ─────────────────────────────────────────────────────────────
window.SHOP_CONFIG = {
  name: "SALON SULTAN",
  currency: "$",

  // Working hours (24h format) and length of one appointment slot
  openTime: "10:00",
  closeTime: "21:00",
  slotMinutes: 30,

  // Days the shop is closed: 0 = Sunday, 1 = Monday, ... 6 = Saturday
  closedDays: [],

  // How many days ahead customers can book
  daysAhead: 14,

  // Services shown to customers (price is the default; the barber can change it when marking done)
  services: [
    { id: "haircut",       name: "Haircut",          price: 10 },
    { id: "beard",         name: "Beard",            price: 5  },
    { id: "haircut-beard", name: "Haircut + Beard",  price: 15 },
    { id: "kids",          name: "Kids Haircut",     price: 8  },
  ],

  // ── ONLINE MODE ──
  // null  = DEMO mode: data is saved only in this browser (good for testing).
  // To go live, paste your Firebase web config here (see SETUP.md), e.g.:
  // firebase: { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." },
  firebase: {
    apiKey: "AIzaSyBk7UrbZKRqqD3VRiPa0xV-bCRKjCiqId8",
    authDomain: "barber-6fd42.firebaseapp.com",
    projectId: "barber-6fd42",
    storageBucket: "barber-6fd42.firebasestorage.app",
    messagingSenderId: "161028021716",
    appId: "1:161028021716:web:2879113c57fd1dd5454a41",
  },
};
