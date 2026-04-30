# 🛒 FirstCry Live Tracker Dashboard

A real-time local web dashboard that scrapes FirstCry every 10 seconds across
14 pages of sale products and shows live price drops, stock changes, new arrivals
and discount updates — with instant Discord alerts and a filterable product grid.

---

## 📋 What You Get

| Feature | Details |
|---|---|
| Product grid | Image, brand, name, price, discount badge, stock status |
| Real-time updates | Server-Sent Events push every scan result instantly |
| Smart alerts tab | Logs every new product, price drop, stock change, discount update |
| Filter + sort | Search by name/brand, sort by price/discount/stock, min-discount filter, in-stock toggle |
| Discord webhooks | All alerts + 15-min summary sent to your Discord channel |
| Auto JSON export | `firstcry_live.json` saved after every scan |

---

## ⚙️ Prerequisites

You need **Node.js 18+**. Check:
```bash
node --version
```

Download from https://nodejs.org if needed (pick LTS).

---

## 🚀 Installation — Step by Step

### Step 1 — Open terminal in the project folder
```bash
cd firstcry-dashboard
```

### Step 2 — Install server dependencies
```bash
npm install
```
Installs: `express`, `axios`, `cors`, `concurrently`

### Step 3 — Install React client dependencies
```bash
cd client
npm install
cd ..
```
Takes 1–2 minutes the first time.

### Step 4 — Start everything
```bash
npm run dev
```

This runs both at once:
- **Backend API** → http://localhost:5002
- **React frontend** → http://localhost:3000

Open your browser at: **http://localhost:3000** 🎉

---

## ⚡ Quick Start (copy-paste all at once)

```bash
cd firstcry-dashboard
npm install
cd client && npm install && cd ..
npm run dev
```

---

## 🔧 Configuration (inside `server.js`)

| Setting | Default | Description |
|---|---|---|
| `START_PAGE` | 1 | First page to scan |
| `END_PAGE` | 14 | Last page to scan |
| `CHECK_EVERY` | 10s | How often to poll |
| `SUMMARY_EVERY` | 900s | Discord summary interval |
| `MasterBrand` | 113 | Brand ID to filter by |
| `pcode` | 600119 | Pincode for stock |
| `WEBHOOK_URL` | your URL | Discord webhook |

To change any setting, edit `server.js` and restart the server.

---

## 🏗️ Run Separately (two terminals)

**Terminal 1 — Backend:**
```bash
npm run server
```

**Terminal 2 — Frontend:**
```bash
npm run client
```

---

## 🏗️ Production Build (optional)

Serve React from Express directly (no separate dev server):
```bash
npm run build
npm run server
```
Then open: **http://localhost:5002**

---

## 📁 Project Structure

```
firstcry-dashboard/
│
├── server.js              ← Express + polling + SSE + Discord alerts
├── package.json           ← Root scripts
├── firstcry_live.json     ← Auto-generated after first scan
│
└── client/
    ├── package.json
    ├── public/
    │   └── index.html
    └── src/
        ├── index.js       ← React entry
        ├── App.js         ← Full dashboard UI
        └── App.css        ← Animations + styles
```

---

## 🐛 Troubleshooting

| Problem | Fix |
|---|---|
| `npm run dev` fails | Run `npm run install-all` first |
| "Connecting…" forever | Make sure server is on port 5002 |
| No products showing | Check terminal for API errors — FirstCry may block the request |
| Port 5002 in use | Change `const PORT = 5002` in `server.js` |
| Discord not alerting | Check `WEBHOOK_URL` in `server.js` |
| `ENOENT react-scripts` | Run `npm install` inside `client/` folder |
| Products empty after scan | FirstCry API may require headers update — check console |
