# Women's Wear — Boutique Catalogue & Owner Inventory App

**Tagline:** *Elegance in Every Thread*

A mobile-first, bilingual (**English & Kannada**) Progressive Web App built for a home-based women's clothing business in Janakal, Hosadurga Taluk, Karnataka, India.

Customers browse live sarees, kurtis, and dresses without registration and enquire directly via pre-filled **WhatsApp** messages. The owner manages products (1–4 photos via Android camera/gallery), stock, sales, expenses, profit analytics, categories, QR codes, customer alerts, and store branding from a private `/admin` dashboard.

---

## Business Configuration

Default values configured in the app and editable from `/admin → Settings`:

- **Business Name:** Women's Wear
- **Tagline:** Elegance in Every Thread
- **Primary Phone:** `9900358149`
- **Secondary Phone:** `8105234810`
- **WhatsApp:** `919900358149` (`https://wa.me/919900358149`)
- **Address:** Behind Jain Temple, Janakal, Hosadurga Taluk, Karnataka, India - 577527
- **Google Maps:** `https://maps.app.goo.gl/NdFJgX8qUdAcqDBM9`
- **Currency / Timezone:** `INR (₹)` / `Asia/Kolkata`
- **Languages:** English (default) & Kannada (`ಕನ್ನಡ`) — independent toggles for storefront and owner dashboard

---

## Features

- **Public Storefront (`/`)**:
  - Editorial Indian ethnic design (Burgundy `#722F37`, Dark Wine `#4A1925`, Champagne Gold `#C6A75E`, Ivory `#FFFDF7`, Blush Pink `#F8E8E8`, Charcoal `#242424`).
  - 3-slide Hero Image Carousel with CTAs (*Explore Collection*, *View New Arrivals*, *Contact Us*).
  - 13 categories, debounced live search, filtering (category, colour, size, fabric, price, sort), 2-column mobile product grid.
  - Product detail modal with `1/4` counter badge, full-screen zoomable lightbox gallery, wishlist, recently viewed, deep links (`?product=WW001`), stock alerts, and pre-filled WhatsApp enquiry button.
  - Contact & Location section with Call Primary, Call Secondary, WhatsApp, Get Directions, Share Location, and scannable **WhatsApp & Google Maps QR Codes**.
  - Floating WhatsApp button, Privacy Policy modal, and mobile bottom navigation.
- **Private Owner Dashboard (`/admin`)**: Protected by Firebase Authentication (no public signup), with mobile bottom navigation (`Dashboard`, `Products`, `Add Product`, `Sales`, `Settings`).
  1. Overview KPIs + Date filters + Recharts visualizations
  2. Products management (Add / Edit / Duplicate / Delete / Search)
  3. Mobile-first 1–4 photo uploader (`Take Photo` with rear camera capture & `Choose from Gallery`), cover badge, reorder, replace, remove, progress bar, retry, HEIC guidance
  4. Smart Transactional Inventory (Mark as Sold, Restock, Damaged, Reservations, Stock History, auto-hide at zero stock)
  5. Categories (English & Kannada CRUD)
  6. Sales ledger with immutable purchase/selling price snapshots & Cancel/Return stock reversal
  7. Expenses ledger
  8. Privacy-conscious Customer Analytics
  9. Notification Campaigns (in-app live bell broadcast + subscriber management + optional Email / WhatsApp Business API hooks)
  10. **QR Codes** tab (Download PNG, Print, Share, Open — auto-updates from Settings)
  11. CSV & PDF Report Exports (INR formatting, `Asia/Kolkata`)
  12. Boutique Settings (name, tagline, logo, hero, phones, WhatsApp, Maps link, address in EN/KN, colors, social URLs, hours, announcement banner, low-stock threshold)
- **Progressive Web App (PWA)**: Web App Manifest, 192px/512px/maskable PNG icons, service worker, in-app install prompt, and offline fallback page.

---

## Project Structure

```
/
├── server.ts                          # Express backend + Vite middleware + rate limiting
├── firestore.rules                    # Hardened Firestore security rules
├── storage.rules                      # Firebase Storage security rules (public read, owner write)
├── firestore.indexes.json             # Composite Firestore indexes
├── firebase-blueprint.json            # Data model blueprint
├── firebase-applet-config.json        # Provisioned Firebase client config
├── security_spec.md                   # Security invariants & attack vectors
├── eslint.config.js                   # Security rules ESLint config
├── .env.example                       # Environment variable template (no secrets)
├── START.bat                          # Windows quick-start launcher
├── OPEN_IN_VSCODE.bat                 # Windows VS Code launcher
├── public/                            # PWA icons, manifest, offline fallback
├── scripts/generate-icons.mjs         # Pure-Node PNG icon generator
├── tests/inventory.test.ts            # Automated inventory & profit unit tests
└── src/
    ├── index.css                      # Tailwind v4 design tokens
    ├── App.tsx                        # Routing (/ & /admin), auth gate, independent EN/KN state
    ├── hooks/                         # useOnlineStatus, usePWAInstall
    ├── lib/                           # firebase, types, i18n, seedData, storeService, utils
    └── components/
        ├── ui.tsx
        ├── ErrorBoundary.tsx
        ├── QrCodeCards.tsx            # Local high-res WhatsApp & Google Maps QR generator
        ├── TextileCardVisual.tsx
        ├── ProductCard.tsx
        ├── ProductDetailModal.tsx     # Includes full-screen zoomable lightbox
        ├── Storefront.tsx
        └── admin/
            ├── OwnerLogin.tsx
            ├── ProductForm.tsx        # 1–4 mobile camera/gallery photo uploader
            ├── AdminAnalyticsPanel.tsx
            └── AdminDashboard.tsx
```

---

## Commands

```bash
npm install        # Install dependencies
npm run dev        # Start Express + Vite dev server on http://localhost:3000
npm run build      # Build client bundle + compile Express server (dist/server.js)
npm start          # Run production server
npm test           # Run automated inventory & profit tests
npm run lint       # Type-check with TypeScript
npm run lint:rules # Lint firestore.rules with @firebase/eslint-plugin-security-rules
```

On Windows, double-click **`START.bat`** to start the app locally or **`OPEN_IN_VSCODE.bat`** to open the project in VS Code.

---

## Owner Account & Firebase Setup

1. Open `/admin` in the app.
2. **Google Sign-In** works immediately with the authorized owner email configured in `firestore.rules` and `storage.rules` (`krullas2006@gmail.com`).
3. **Email/Password Sign-In (Optional)**: In Firebase Console → **Authentication → Sign-in method**, enable **Email/Password**, then create the owner account manually (public signup is disabled).
4. **Additional Owners**: Add a document in Firestore under `owners/{uid}` with `{ uid, email, displayName, role: "owner", createdAt }`.
5. **Demo Catalogue**: Inside `/admin → Overview`, use **Load Demo Products** / **Remove All Demo Products**.

---

## Optional External Credentials

The app runs cleanly without optional credentials and never claims unconfigured integrations sent messages:

- **Image Uploads (Cloudinary):** Set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env` for cloud image hosting. Without these, product images automatically compress to lightweight JPEG data URLs so uploads work immediately.
- **Firebase Storage Rules:** Deploy `storage.rules` if using Firebase Storage directly.
- **Web Push (FCM):** Set `VITE_FIREBASE_VAPID_KEY`.
- **Google Analytics 4:** Set `VITE_GA_MEASUREMENT_ID`.
- **WhatsApp Business Cloud API:** Set `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` on the server.
- **Automated Email Alerts:** Set `EMAIL_PROVIDER_API_KEY` and `EMAIL_FROM_ADDRESS` on the server.
- **Firebase Admin SDK (optional server extensions):** `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY`, `OWNER_UID`.

---

## Deployment

### GitHub & Render
1. Push this repository to GitHub (ensure `.env` is ignored; only `.env.example` is committed).
2. Create a new **Web Service** on Render connected to the repo:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variables**: Copy needed values from `.env.example` and set `NODE_ENV=production`.

### Firebase Rules & Indexes
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

---

## Security Note

Purchase prices, supplier notes, sales revenue, profit margins, expenses, analytics, and subscriber records are isolated from public collections and restricted strictly to verified owners in `firestore.rules` and `storage.rules`.
