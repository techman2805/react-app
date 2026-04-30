import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import './App.css';

// ─── SSE Hook ─────────────────────────────────────────────────────────────
function useTracker() {
  const [products, setProducts] = useState([]);
  const [alerts,   setAlerts]   = useState([]);
  const [stats,    setStats]    = useState({ new:0, stock:0, price:0, discount:0 });
  const [meta,     setMeta]     = useState({ scanCount:0, lastScan:null, totalProducts:0 });
  const [conn,     setConn]     = useState('connecting');
  const [error,    setError]    = useState(null);
  const esRef = useRef(null);

  const connect = useCallback(() => {
    if (esRef.current) esRef.current.close();
    const es = new EventSource('/api/events');
    esRef.current = es;
    es.onopen = () => { setConn('connected'); setError(null); };
    es.addEventListener('update', e => {
      try {
        const d = JSON.parse(e.data);
        setProducts(d.products || []);
        setStats(d.stats || {});
        setMeta({ scanCount: d.scanCount, lastScan: d.lastScan, totalProducts: d.totalProducts });
        setConn('connected');
      } catch(_) {}
    });
    es.addEventListener('alert', e => {
      try { setAlerts(prev => [JSON.parse(e.data), ...prev].slice(0, 200)); } catch(_) {}
    });
    es.addEventListener('error', e => {
      try { setError(JSON.parse(e.data).message); } catch(_) {}
    });
    es.onerror = () => { setConn('reconnecting'); setTimeout(connect, 5000); };
  }, []);

  useEffect(() => {
    connect();
    fetch('/api/alerts').then(r => r.json()).then(setAlerts).catch(() => {});
    fetch('/api/status').then(r => r.json()).then(d => {
      if (d.products?.length) {
        setProducts(d.products);
        setStats(d.stats || {});
        setMeta({ scanCount: d.scanCount, lastScan: d.lastScan, totalProducts: d.totalProducts });
      }
    }).catch(() => {});
    return () => esRef.current?.close();
  }, [connect]);

  return { products, alerts, stats, meta, conn, error };
}

// ─── Stat Card ────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color, sub }) {
  return (
    <div style={{ background:'#fff', borderRadius:16, padding:'18px 20px',
      boxShadow:'0 2px 8px rgba(0,0,0,0.06)', borderTop:`4px solid ${color}`,
      display:'flex', flexDirection:'column', gap:4, minWidth:0 }}>
      <div style={{ fontSize:22 }}>{icon}</div>
      <div style={{ fontSize:28, fontWeight:900, color:'#1a1a1a', lineHeight:1 }}>{value}</div>
      <div style={{ fontSize:11, fontWeight:700, color:'#999', textTransform:'uppercase', letterSpacing:'0.06em' }}>{label}</div>
      {sub && <div style={{ fontSize:11, color:'#bbb', marginTop:2 }}>{sub}</div>}
    </div>
  );
}

// ─── Product Card ─────────────────────────────────────────────────────────
function ProductCard({ p, isNew }) {
  const disc = parseFloat(p.discount) || 0;
  const mrp  = parseFloat(p.mrp) || 0;
  const sp   = parseFloat(p.sale_price) || 0;

  const discColor = disc >= 50 ? '#e53e3e' : disc >= 30 ? '#dd6b20' : '#38a169';

  return (
    <div style={{ background:'#fff', borderRadius:14, overflow:'hidden',
      boxShadow:'0 2px 10px rgba(0,0,0,0.07)', transition:'transform 0.2s, box-shadow 0.2s',
      display:'flex', flexDirection:'column',
      animation: isNew ? 'slideDown 0.4s ease' : 'fadeIn 0.3s ease',
      border: isNew ? '2px solid #ff6b35' : '2px solid transparent' }}
      onMouseEnter={e => { e.currentTarget.style.transform='translateY(-3px)'; e.currentTarget.style.boxShadow='0 8px 24px rgba(0,0,0,0.12)'; }}
      onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='0 2px 10px rgba(0,0,0,0.07)'; }}>

      {/* Image area */}
      <div style={{ background:'#f9f5f1', height:160, display:'flex', alignItems:'center',
        justifyContent:'center', position:'relative', overflow:'hidden' }}>
        {p.imgUrl
          ? <img src={p.imgUrl} alt={p.name}
              style={{ maxHeight:140, maxWidth:'90%', objectFit:'contain' }}
              onError={e => { e.target.style.display='none'; }} />
          : <div style={{ fontSize:40 }}>🛍️</div>
        }
        {isNew && (
          <div style={{ position:'absolute', top:8, left:8, background:'#ff6b35',
            color:'#fff', fontSize:10, fontWeight:800, padding:'3px 8px',
            borderRadius:20, textTransform:'uppercase', letterSpacing:'0.05em' }}>New</div>
        )}
        {disc > 0 && (
          <div style={{ position:'absolute', top:8, right:8, background: discColor,
            color:'#fff', fontSize:11, fontWeight:800, padding:'4px 8px', borderRadius:20 }}>
            {disc}% OFF
          </div>
        )}
      </div>

      {/* Details */}
      <div style={{ padding:'14px 14px 12px', flex:1, display:'flex', flexDirection:'column', gap:6 }}>
        <div style={{ fontSize:10, fontWeight:700, color:'#ff6b35', textTransform:'uppercase',
          letterSpacing:'0.06em' }}>{p.brand}</div>
        <div style={{ fontSize:13, fontWeight:700, color:'#2d2d2d', lineHeight:1.35,
          display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>
          {p.name}
        </div>
        <div style={{ display:'flex', alignItems:'baseline', gap:6, marginTop:'auto', paddingTop:8 }}>
          <span style={{ fontSize:18, fontWeight:900, color:'#1a1a1a' }}>₹{sp.toLocaleString('en-IN')}</span>
          {mrp > sp && (
            <span style={{ fontSize:12, color:'#bbb', textDecoration:'line-through' }}>
              ₹{mrp.toLocaleString('en-IN')}
            </span>
          )}
        </div>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:4 }}>
          <span style={{ fontSize:11, color: parseInt(p.stock) > 10 ? '#38a169' : parseInt(p.stock) > 0 ? '#dd6b20' : '#e53e3e',
            fontWeight:700 }}>
            {parseInt(p.stock) > 0 ? `${p.stock} in stock` : 'Out of stock'}
          </span>
          <a href={p.link} target="_blank" rel="noopener noreferrer"
            style={{ fontSize:11, fontWeight:700, color:'#ff6b35', textDecoration:'none',
              background:'#fff4ef', padding:'4px 10px', borderRadius:20,
              border:'1px solid #ffddcc' }}>
            View →
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── Alert Row ────────────────────────────────────────────────────────────
const ALERT_META = {
  new:      { icon:'🆕', color:'#ff6b35', bg:'#fff4ef', label:'New Product' },
  stock:    { icon:'📦', color:'#3182ce', bg:'#ebf8ff', label:'Stock Change' },
  price:    { icon:'💰', color:'#38a169', bg:'#f0fff4', label:'Price Drop' },
  discount: { icon:'🏷️', color:'#805ad5', bg:'#faf5ff', label:'Discount' },
  removed:  { icon:'❌', color:'#e53e3e', bg:'#fff5f5', label:'Removed' },
};

function AlertRow({ a }) {
  const m = ALERT_META[a.type] || ALERT_META.new;
  return (
    <div style={{ display:'flex', gap:12, padding:'12px 16px', borderBottom:'1px solid #f3ede7',
      background:'#fff', animation:'slideDown 0.3s ease' }}>
      <div style={{ width:36, height:36, borderRadius:10, background: m.bg,
        display:'flex', alignItems:'center', justifyContent:'center',
        fontSize:16, flexShrink:0 }}>{m.icon}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:2 }}>
          <span style={{ fontSize:11, fontWeight:800, color: m.color, textTransform:'uppercase',
            letterSpacing:'0.05em' }}>{m.label}</span>
          <span style={{ fontSize:10, color:'#ccc' }}>{a.time}</span>
        </div>
        <div style={{ fontSize:13, fontWeight:700, color:'#333', whiteSpace:'nowrap',
          overflow:'hidden', textOverflow:'ellipsis' }}>{a.name}</div>
        <div style={{ fontSize:12, color:'#888', marginTop:1 }}>{a.detail}</div>
      </div>
      {a.link && (
        <a href={a.link} target="_blank" rel="noopener noreferrer"
          style={{ fontSize:11, color:'#ff6b35', textDecoration:'none', alignSelf:'center',
            whiteSpace:'nowrap', fontWeight:700 }}>View →</a>
      )}
    </div>
  );
}

// ─── Connection Badge ─────────────────────────────────────────────────────
function ConnBadge({ conn }) {
  const map = { connected:['#38a169','Live'], reconnecting:['#dd6b20','Reconnecting…'],
                connecting:['#a0aec0','Connecting…'] };
  const [color, label] = map[conn] || ['#a0aec0','—'];
  return (
    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
      <span style={{ width:8, height:8, borderRadius:'50%', background:color, flexShrink:0,
        animation: conn==='connected' ? 'pulse 2s infinite' : 'none' }} />
      <span style={{ fontSize:12, color:'#888', fontWeight:600 }}>{label}</span>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────
export default function App() {
  const { products, alerts, stats, meta, conn, error } = useTracker();

  const [tab,        setTab]        = useState('products');
  const [search,     setSearch]     = useState('');
  const [sortBy,     setSortBy]     = useState('default');
  const [filterDisc, setFilterDisc] = useState(0);
  const [showInStock,setShowInStock]= useState(false);
  const [nextScan,   setNextScan]   = useState(10);

  // Countdown timer
  useEffect(() => {
    const t = setInterval(() => setNextScan(p => p <= 1 ? 10 : p - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (meta.lastScan) setNextScan(10); }, [meta.lastScan]);

  // Track new product IDs (arrived in last 60s)
  const [newIds, setNewIds] = useState(new Set());
  useEffect(() => {
    const fresh = alerts.filter(a => a.type === 'new').map(a => a.id);
    setNewIds(new Set(fresh.slice(0, 20)));
  }, [alerts]);

  // Filtered + sorted products
  const displayed = useMemo(() => {
    let list = [...products];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q));
    }
    if (filterDisc > 0) list = list.filter(p => parseFloat(p.discount) >= filterDisc);
    if (showInStock)    list = list.filter(p => parseInt(p.stock) > 0);
    if (sortBy === 'price_asc')  list.sort((a,b) => parseFloat(a.sale_price) - parseFloat(b.sale_price));
    if (sortBy === 'price_desc') list.sort((a,b) => parseFloat(b.sale_price) - parseFloat(a.sale_price));
    if (sortBy === 'discount')   list.sort((a,b) => parseFloat(b.discount) - parseFloat(a.discount));
    if (sortBy === 'stock')      list.sort((a,b) => parseInt(b.stock) - parseInt(a.stock));
    return list;
  }, [products, search, sortBy, filterDisc, showInStock]);

  const lastScanTime = meta.lastScan
    ? new Date(meta.lastScan).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit' })
    : '--';

  const avgDisc = products.length
    ? Math.round(products.reduce((s,p) => s + parseFloat(p.discount||0), 0) / products.length)
    : 0;

  return (
    <div style={{ minHeight:'100vh', background:'#f7f3ef' }}>

      {/* ── HEADER BANNER ─────────────────────────────────────────────── */}
      <div style={{ background:'linear-gradient(135deg, #ff6b35 0%, #ff8c42 50%, #ffb347 100%)',
        position:'relative', overflow:'hidden' }}>

        {/* Decorative circles */}
        {[[-80,-80,200,'#fff'],[null,-40,160,'#fff'],[60,null,100,'#ff4500']].map(([t,r,s,c],i) => (
          <div key={i} style={{ position:'absolute', top:t||undefined, right:r||undefined,
            bottom: t===null ? -30 : undefined, left: r===null ? -20 : undefined,
            width:s, height:s, borderRadius:'50%', background:`${c}08` }} />
        ))}

        <div style={{ maxWidth:1300, margin:'0 auto', padding:'28px 24px 24px', position:'relative' }}>

          {/* Top row */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
            <div style={{ display:'flex', alignItems:'center', gap:14 }}>
              <div style={{ width:48, height:48, background:'rgba(255,255,255,0.2)',
                borderRadius:14, display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:26, backdropFilter:'blur(4px)' }}>🛒</div>
              <div>
                <div style={{ fontSize:20, fontWeight:900, color:'#fff', letterSpacing:'-0.02em' }}>
                  FirstCry Live Tracker
                </div>
                <div style={{ fontSize:12, color:'rgba(255,255,255,0.75)', fontWeight:600 }}>
                  Brand 113 · Pages {1}–{14} · Sale items only
                </div>
              </div>
            </div>
            <ConnBadge conn={conn} />
          </div>

          {/* Stat strip */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(130px, 1fr))', gap:12 }}>
            <StatCard icon="🛍️" label="Products Live" value={meta.totalProducts || 0}
              color="#fff" sub={`Last scan ${lastScanTime}`} />
            <StatCard icon="🆕" label="New (this cycle)" value={stats.new || 0} color="#ffd166"
              sub="since last reset" />
            <StatCard icon="📦" label="Stock Changes"  value={stats.stock || 0}    color="#06d6a0" sub="" />
            <StatCard icon="💰" label="Price Drops"    value={stats.price || 0}    color="#118ab2" sub="" />
            <StatCard icon="🏷️" label="Avg. Discount"  value={`${avgDisc}%`}       color="#ef476f" sub="across all products" />
            <StatCard icon="🔄" label="Scans Done"     value={meta.scanCount || 0} color="#a8dadc"
              sub={`Next in ${nextScan}s`} />
          </div>
        </div>
      </div>

      {/* ── MAIN ──────────────────────────────────────────────────────── */}
      <div style={{ maxWidth:1300, margin:'0 auto', padding:'24px' }}>

        {error && (
          <div style={{ background:'#fff5f5', border:'1px solid #fed7d7', borderRadius:10,
            padding:'12px 16px', marginBottom:20, fontSize:13, color:'#c53030', fontWeight:600 }}>
            ⚠️ Poll error: {error}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display:'flex', gap:4, borderBottom:'2px solid #ede8e3', marginBottom:24 }}>
          {['products','alerts'].map(t => (
            <button key={t} onClick={() => setTab(t)}
              style={{ padding:'10px 22px', background:'transparent', border:'none',
                borderBottom: tab===t ? '3px solid #ff6b35' : '3px solid transparent',
                color: tab===t ? '#ff6b35' : '#999', fontWeight:800, fontSize:13,
                cursor:'pointer', textTransform:'capitalize', marginBottom:-2,
                fontFamily:'Nunito, sans-serif' }}>
              {t === 'products' ? `Products (${displayed.length})` : `Alerts (${alerts.length})`}
            </button>
          ))}
        </div>

        {tab === 'products' && (
          <>
            {/* Filter bar */}
            <div style={{ background:'#fff', borderRadius:14, padding:'14px 18px',
              marginBottom:20, display:'flex', gap:12, flexWrap:'wrap', alignItems:'center',
              boxShadow:'0 2px 8px rgba(0,0,0,0.05)' }}>

              {/* Search */}
              <div style={{ position:'relative', flex:'1 1 200px', minWidth:180 }}>
                <span style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)',
                  fontSize:14, color:'#bbb' }}>🔍</span>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search products or brands…"
                  style={{ width:'100%', paddingLeft:32, paddingRight:12, height:38,
                    border:'1.5px solid #ede8e3', borderRadius:10, fontSize:13,
                    color:'#333', background:'#faf7f4', fontFamily:'Nunito, sans-serif' }} />
              </div>

              {/* Sort */}
              <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                style={{ height:38, border:'1.5px solid #ede8e3', borderRadius:10, fontSize:13,
                  color:'#555', background:'#faf7f4', padding:'0 12px', cursor:'pointer',
                  fontFamily:'Nunito, sans-serif', fontWeight:600 }}>
                <option value="default">Sort: Default</option>
                <option value="price_asc">Price: Low → High</option>
                <option value="price_desc">Price: High → Low</option>
                <option value="discount">Highest Discount</option>
                <option value="stock">Most Stock</option>
              </select>

              {/* Discount filter */}
              <select value={filterDisc} onChange={e => setFilterDisc(Number(e.target.value))}
                style={{ height:38, border:'1.5px solid #ede8e3', borderRadius:10, fontSize:13,
                  color:'#555', background:'#faf7f4', padding:'0 12px', cursor:'pointer',
                  fontFamily:'Nunito, sans-serif', fontWeight:600 }}>
                <option value={0}>All Discounts</option>
                <option value={20}>≥ 20% OFF</option>
                <option value={30}>≥ 30% OFF</option>
                <option value={40}>≥ 40% OFF</option>
                <option value={50}>≥ 50% OFF</option>
              </select>

              {/* In-stock toggle */}
              <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer',
                fontSize:13, color:'#555', fontWeight:700, whiteSpace:'nowrap' }}>
                <div onClick={() => setShowInStock(p => !p)}
                  style={{ width:38, height:22, borderRadius:11,
                    background: showInStock ? '#38a169' : '#ded8d1',
                    position:'relative', transition:'background 0.2s', cursor:'pointer' }}>
                  <div style={{ position:'absolute', top:2, left: showInStock ? 18 : 2,
                    width:18, height:18, borderRadius:'50%', background:'#fff',
                    transition:'left 0.2s', boxShadow:'0 1px 4px rgba(0,0,0,0.2)' }} />
                </div>
                In Stock Only
              </label>

              <div style={{ marginLeft:'auto', fontSize:12, color:'#bbb', fontWeight:600 }}>
                {displayed.length} of {products.length} products
              </div>
            </div>

            {/* Product grid */}
            {products.length === 0 ? (
              <div style={{ textAlign:'center', padding:'80px 0', color:'#c4b5a8' }}>
                <div style={{ fontSize:48, marginBottom:16 }}>🛒</div>
                <div style={{ fontSize:18, fontWeight:700 }}>Waiting for first scan…</div>
                <div style={{ fontSize:13, marginTop:8 }}>Make sure the server is running on port 5002</div>
              </div>
            ) : displayed.length === 0 ? (
              <div style={{ textAlign:'center', padding:'60px 0', color:'#c4b5a8' }}>
                <div style={{ fontSize:36, marginBottom:12 }}>🔍</div>
                <div style={{ fontSize:16, fontWeight:700 }}>No products match your filters</div>
              </div>
            ) : (
              <div style={{ display:'grid',
                gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:14 }}>
                {displayed.map(p => (
                  <ProductCard key={p.id} p={p} isNew={newIds.has(`new_${p.id}`)} />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'alerts' && (
          <div style={{ maxWidth:680 }}>
            {alerts.length === 0 ? (
              <div style={{ textAlign:'center', padding:'80px 0', color:'#c4b5a8' }}>
                <div style={{ fontSize:48, marginBottom:16 }}>🔔</div>
                <div style={{ fontSize:18, fontWeight:700 }}>No alerts yet</div>
                <div style={{ fontSize:13, marginTop:8 }}>
                  Alerts appear here when products change status, price, stock or discount.
                </div>
              </div>
            ) : (
              <div style={{ background:'#fff', borderRadius:16, overflow:'hidden',
                boxShadow:'0 2px 12px rgba(0,0,0,0.07)' }}>
                {/* Legend */}
                <div style={{ padding:'12px 16px', background:'#faf7f4',
                  borderBottom:'1px solid #f3ede7', display:'flex', gap:16, flexWrap:'wrap' }}>
                  {Object.entries({ new:'🆕 New', stock:'📦 Stock', price:'💰 Price Drop',
                    discount:'🏷️ Discount', removed:'❌ Removed' }).map(([k,v]) => (
                    <span key={k} style={{ fontSize:11, color:'#999', fontWeight:700 }}>{v}</span>
                  ))}
                </div>
                {alerts.map(a => <AlertRow key={a.id} a={a} />)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ textAlign:'center', padding:'20px', marginTop:20,
        borderTop:'1px solid #ede8e3', fontSize:12, color:'#ccc', fontWeight:600 }}>
        FirstCry Live Tracker · Scans pages 1–14 every 10s · Not affiliated with FirstCry
      </div>
    </div>
  );
}
