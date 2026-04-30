const express = require('express');
const cors    = require('cors');
const axios   = require('axios');
const path    = require('path');
const fs      = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

// ─── CONFIG ───────────────────────────────────────────────────────────────
const WEBHOOK_URL   = 'https://discord.com/api/webhooks/1495640260347166761/jT6hSSHNjYdjOPjuNXdCm3PG1z_FkdXLHhNXaP8YXFyGXMqIpAaIvCeEzsKPBRf5gPoo';
const API_URL       = 'https://www.firstcry.com/svcs/SearchResult.svc/GetSearchResultProductsPaging';
const START_PAGE    = 1;
const END_PAGE      = 14;
const CHECK_EVERY   = 10 * 1000;   // 10 seconds
const SUMMARY_EVERY = 900 * 1000;  // 15 minutes

const API_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Referer': 'https://www.firstcry.com/',
};

const API_PARAMS = {
  PageSize: 20,
  SortExpression: 'PriceLowToHigh',
  OnSale: 5,
  SearchString: 'brand',
  MasterBrand: 113,
  pcode: 600119,
  isclub: 1,
  sorting: 'true',
};

// ─── HELPERS ─────────────────────────────────────────────────────────────
function slugify(text) {
  return String(text).toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .trim('-');
}

function makeLink(brand, name, pid) {
  return `https://www.firstcry.com/${slugify(brand)}/${slugify(name)}/${pid}/product-detail`;
}

function getSalePrice(mrp, disc) {
  try {
    const m = parseFloat(mrp);
    const d = parseFloat(disc);
    return Math.round((m - (m * d / 100)) * 100) / 100;
  } catch { return 0; }
}

async function sendDiscord(msg) {
  try {
    await axios.post(WEBHOOK_URL, { content: msg }, { timeout: 10000 });
  } catch (e) {
    console.error('Discord webhook error:', e.message);
  }
}

// ─── STATE ────────────────────────────────────────────────────────────────
let oldData     = {};
let sentAlerts  = new Set();
let lastSummary = Date.now();
let scanCount   = 0;
let isPolling   = false;
let lastScan    = null;
let pollError   = null;

let stats = { new: 0, stock: 0, price: 0, discount: 0 };
let alertLog = [];   // [{id, time, type, name, detail, link}]

// SSE clients
let sseClients = [];

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  sseClients = sseClients.filter(c => !c.destroyed);
  sseClients.forEach(c => { try { c.write(msg); } catch(_){} });
}

function addAlert(type, name, detail, link) {
  const alert = {
    id:     `${Date.now()}-${Math.random()}`,
    time:   new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit' }),
    type,   // 'new' | 'stock' | 'price' | 'discount' | 'removed'
    name,
    detail,
    link,
  };
  alertLog.unshift(alert);
  if (alertLog.length > 200) alertLog.pop();
  broadcast('alert', alert);
  return alert;
}

// ─── POLL ─────────────────────────────────────────────────────────────────
async function poll() {
  if (isPolling) return;
  isPolling = true;
  pollError = null;

  try {
    const currentData = {};

    for (let page = START_PAGE; page <= END_PAGE; page++) {
      const r = await axios.get(API_URL, {
        params: { ...API_PARAMS, PageNo: page },
        headers: API_HEADERS,
        timeout: 15000,
      });

      const outer    = r.data;
      const inner    = JSON.parse(outer.ProductResponse);
      const products = inner.Products || [];

      for (const item of products) {
        const pid       = item.PId;
        const name      = item.PNm   || '';
        const brand     = item.BNm   || '';
        const mrp       = item.MRP   || '0';
        const disc      = item.Disc  || '0';
        const stock     = item.CrntStock || '0';
        const imgUrl    = item.ImgUrl || item.ImageUrl || '';
        const salePrice = getSalePrice(mrp, disc);
        const link      = makeLink(brand, name, pid);

        currentData[pid] = { id: pid, name, brand, mrp, discount: disc, sale_price: salePrice, stock, link, imgUrl };
      }
    }

    scanCount++;
    lastScan = new Date().toISOString();

    // ── Alerts ──────────────────────────────────────────────────────────
    for (const [pid, nw] of Object.entries(currentData)) {

      // NEW PRODUCT
      if (!oldData[pid]) {
        const key = `new_${pid}`;
        if (!sentAlerts.has(key)) {
          sendDiscord(`🆕 **NEW PRODUCT**\n**${nw.name}**\n₹${nw.sale_price} (${nw.discount}% OFF)\n${nw.link}`);
          addAlert('new', nw.name, `₹${nw.sale_price} · ${nw.discount}% OFF`, nw.link);
          sentAlerts.add(key);
          stats.new++;
        }
        continue;
      }

      const old = oldData[pid];

      // STOCK CHANGE
      if (old.stock !== nw.stock) {
        const key = `stock_${pid}_${nw.stock}`;
        if (!sentAlerts.has(key)) {
          sendDiscord(`📦 **STOCK CHANGED**\n**${nw.name}**\n${old.stock} → ${nw.stock}\n${nw.link}`);
          addAlert('stock', nw.name, `${old.stock} → ${nw.stock} units`, nw.link);
          sentAlerts.add(key);
          stats.stock++;
        }
      }

      // PRICE DROP
      if (parseFloat(nw.sale_price) < parseFloat(old.sale_price)) {
        const key = `price_${pid}_${nw.sale_price}`;
        if (!sentAlerts.has(key)) {
          sendDiscord(`💰 **PRICE DROP**\n**${nw.name}**\n₹${old.sale_price} → ₹${nw.sale_price}\n${nw.link}`);
          addAlert('price', nw.name, `₹${old.sale_price} → ₹${nw.sale_price}`, nw.link);
          sentAlerts.add(key);
          stats.price++;
        }
      }

      // DISCOUNT CHANGE
      if (old.discount !== nw.discount) {
        const key = `disc_${pid}_${nw.discount}`;
        if (!sentAlerts.has(key)) {
          sendDiscord(`🏷️ **DISCOUNT UPDATED**\n**${nw.name}**\n${old.discount}% → ${nw.discount}%\n${nw.link}`);
          addAlert('discount', nw.name, `${old.discount}% → ${nw.discount}% OFF`, nw.link);
          sentAlerts.add(key);
          stats.discount++;
        }
      }
    }

    // REMOVED PRODUCTS
    for (const [pid, old] of Object.entries(oldData)) {
      if (!currentData[pid]) {
        addAlert('removed', old.name, 'No longer listed', old.link);
      }
    }

    // ── Summary ──────────────────────────────────────────────────────────
    if (Date.now() - lastSummary >= SUMMARY_EVERY) {
      const addedIds   = Object.keys(currentData).filter(p => !oldData[p]);
      const removedIds = Object.keys(oldData).filter(p => !currentData[p]);
      const addedText  = addedIds.slice(0,5).map(p => `• ${currentData[p].name.slice(0,80)}`).join('\n') || 'None';
      const removedText= removedIds.slice(0,5).map(p => `• ${oldData[p].name.slice(0,80)}`).join('\n') || 'None';

      sendDiscord(
        `📊 **FIRSTCRY SUMMARY**\n⏰ ${new Date().toLocaleTimeString()}\n\n` +
        `🛒 Products Live: ${Object.keys(currentData).length}\n` +
        `🆕 Added: ${addedIds.length}\n❌ Removed: ${removedIds.length}\n` +
        `📦 Stock Changes: ${stats.stock}\n💰 Price Drops: ${stats.price}\n🏷️ Discount Changes: ${stats.discount}\n\n` +
        `🆕 **Recently Added:**\n${addedText}\n\n❌ **Recently Removed:**\n${removedText}`
      );

      stats = { new:0, stock:0, price:0, discount:0 };
      lastSummary = Date.now();
    }

    // ── Save JSON ─────────────────────────────────────────────────────────
    fs.writeFileSync('firstcry_live.json', JSON.stringify(currentData, null, 2));

    oldData = currentData;

    // Broadcast full update
    broadcast('update', {
      products:     Object.values(currentData),
      scanCount,
      lastScan,
      stats,
      totalProducts: Object.keys(currentData).length,
      pollError: null,
    });

    console.log(`[${new Date().toLocaleTimeString()}] Scanned ${Object.keys(currentData).length} products`);

  } catch (err) {
    pollError = err.message;
    console.error('Poll error:', err.message);
    broadcast('error', { message: err.message, time: new Date().toISOString() });
  }

  isPolling = false;
}

// ─── API ROUTES ───────────────────────────────────────────────────────────
app.get('/api/status', (_req, res) => {
  res.json({
    products:      Object.values(oldData),
    scanCount,
    lastScan,
    stats,
    totalProducts: Object.keys(oldData).length,
    pollError,
  });
});

app.get('/api/alerts', (_req, res) => res.json(alertLog));

app.get('/api/config', (_req, res) => res.json({
  startPage: START_PAGE, endPage: END_PAGE,
  checkEvery: CHECK_EVERY / 1000,
  summaryEvery: SUMMARY_EVERY / 1000,
}));

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();
  sseClients.push(res);

  // Send current state immediately
  if (Object.keys(oldData).length > 0) {
    res.write(`event: update\ndata: ${JSON.stringify({
      products: Object.values(oldData), scanCount, lastScan, stats,
      totalProducts: Object.keys(oldData).length, pollError,
    })}\n\n`);
  }

  const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch(_){} }, 20000);
  req.on('close', () => { clearInterval(hb); sseClients = sseClients.filter(c => c !== res); });
});

// Serve React build
app.use(express.static(path.join(__dirname, 'client', 'build')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'client', 'build', 'index.html')));

// ─── START ────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5002;
app.listen(PORT, () => {
  console.log(`\n🛒 FirstCry Tracker — http://localhost:${PORT}`);
  console.log(`🔄 Polling every ${CHECK_EVERY/1000}s across pages ${START_PAGE}–${END_PAGE}\n`);
  poll();
  setInterval(poll, CHECK_EVERY);
});
