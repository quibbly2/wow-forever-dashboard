// ---------- Live (F9): a market map of the three auction houses ----------
// Blizzard's API has auction data only (no player locations or online counts), so this maps the market:
// each house is a place, sized by the gold traded there today; the trade routes between them carry
// moving coins when faction gaps are open on them, more coins for more open gaps. Horde and Alliance
// can't trade directly, so every route runs through neutral Blackwater. Below: what trades most in each
// house, the best flips right now, and when the next prices arrive. Redrawn with every live update.

const LIVE_POS = { Horde: [190, 150], Alliance: [770, 150], Blackwater: [480, 330] };
const LIVE_ICON = {
  // Simple shields and an anchor, drawn here (no game art).
  Horde: `<path d="M-14,-16 H14 V2 C14,12 6,18 0,21 C-6,18 -14,12 -14,2 Z" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M-6,-8 L6,8 M6,-8 L-6,8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
  Alliance: `<path d="M-14,-16 H14 V2 C14,12 6,18 0,21 C-6,18 -14,12 -14,2 Z" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M0,-10 L3,-3 L10,-3 L4.5,1.5 L6.5,9 L0,4.5 L-6.5,9 L-4.5,1.5 L-10,-3 L-3,-3 Z" fill="#fff"/>`,
  Blackwater: `<circle cx="0" cy="-12" r="3.5" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M0,-8.5 V16 M-8,-3 H8 M-13,6 C-12,14 -6,17 0,17 C6,17 12,14 13,6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
};

function liveGoldToday(hid) {
  const days = state.market?.days?.[hid] || [];
  const today = Math.floor(Date.now() / 86400000);
  const e = days.find(d => d[0] === today) || days[days.length - 1];
  return e && e[1] ? e[3] * 24 / e[1] : null;   // value scaled to a full day
}
function liveNextScan() {
  const ts = (state.meta?.houses || []).map(h => Date.parse(h.lastModified || "") / 1000).filter(Boolean);
  if (!ts.length) return null;
  let next = Math.max(...ts) + 3600;
  const now = Date.now() / 1000;
  while (next < now - 600) next += 3600;
  return next;
}
function liveRoute(route) {
  const gaps = computeGaps(route, 5);
  const liquid = gaps.filter(g => !g.illiquid);
  const toB = gaps.filter(g => g.s.name === "Blackwater").length, fromB = gaps.length - toB;
  const best = liquid.slice().sort((a, b) => b.perDay - a.perDay)[0] || gaps.slice().sort((a, b) => b.profit - a.profit)[0];
  return { route, n: gaps.length, liquid: liquid.length, perDay: liquid.reduce((s, g) => s + g.perDay, 0), toB, fromB, best };
}

function renderLive() {
  const el = document.getElementById("live-body");
  if (!el || !state.loaded) return;
  const shown = new Set(state.houses.map(h => h.id));
  const byName = Object.fromEntries(state.allHouses.map(h => [h.name, h]));
  const meta = Object.fromEntries((state.meta?.houses || []).map(h => [h.name, h]));
  const golds = Object.fromEntries(state.allHouses.map(h => [h.name, liveGoldToday(String(h.id))]));
  const maxGold = Math.max(1, ...Object.values(golds).filter(Boolean));
  const routes = ["horde", "alliance"].map(r => {
    const hs = routeHouses(r);
    return hs.length >= 2 && hs.every(h => shown.has(h.id)) ? liveRoute(r) : { route: r, off: true };
  });
  const side = (() => { try { return localStorage.getItem("side"); } catch { return null; } })();

  // ---- the map ----
  const W = 960, H = 430;
  const path = r => { const [x1, y1] = LIVE_POS[r === "horde" ? "Horde" : "Alliance"], [x2, y2] = LIVE_POS.Blackwater;
    return `M${x1},${y1} Q${r === "horde" ? 270 : 690},${y2 + 20} ${x2},${y2}`; };
  let svg = `<svg class="live-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of the three auction houses and the trade routes between them">
    <defs>
      <radialGradient id="lm-glow"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <pattern id="lm-dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#1e2533"/></pattern>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#lm-dots)"/>`;
  // Horde and Alliance: no direct route.
  const [hx, hy] = LIVE_POS.Horde, [ax, ay] = LIVE_POS.Alliance;
  svg += `<path d="M${hx + 60},${hy} L${ax - 60},${ay}" class="lm-noroute"/><text x="${(hx + ax) / 2}" y="${hy - 10}" class="lm-note" text-anchor="middle">No direct trade between factions</text>`;
  for (const r of routes) {
    const d = path(r.route), id = `lm-path-${r.route}`;
    const w = r.off ? 2 : 3 + Math.min(10, Math.log10(1 + (r.perDay || 0) / 10000) * 3);
    svg += `<path id="${id}" d="${d}" class="lm-route${r.off ? " off" : ""}" style="stroke-width:${w.toFixed(1)}"/>`;
    if (!r.off && r.n) {
      // Coins moving the way the gaps run: to Blackwater, back from it, or both. More gaps, more coins.
      const coins = (count, back) => {
        const k = Math.min(6, Math.max(1, Math.round(Math.log2(1 + count))));
        return Array.from({ length: k }, (_, i) => `<circle r="4.5" class="lm-coin"><animateMotion dur="${(6 - Math.min(3, k / 2)).toFixed(1)}s" begin="-${(i * 6 / k).toFixed(2)}s" repeatCount="indefinite"${back ? ` keyPoints="1;0" keyTimes="0;1" calcMode="linear"` : ""}><mpath href="#${id}"/></animateMotion></circle>`).join("");
      };
      svg += (r.toB ? coins(r.toB, false) : "") + (r.fromB ? coins(r.fromB, true) : "");
    }
    // Route label, clickable to the Faction gaps tab.
    const [lx, ly] = r.route === "horde" ? [250, 300] : [710, 300];
    svg += `<a href="#" data-live-route="${r.route}" class="lm-label"><rect x="${lx - 105}" y="${ly}" width="210" height="${r.off ? 34 : 50}" rx="10"/>
      ${r.off ? `<text x="${lx}" y="${ly + 21}" text-anchor="middle" class="lm-sub">Turn ${r.route === "horde" ? "Horde" : "Alliance"} on in Your side to see</text>`
        : `<text x="${lx}" y="${ly + 20}" text-anchor="middle">${r.n.toLocaleString()} open gap${r.n === 1 ? "" : "s"} · ${r.liquid} liquid</text>
        <text x="${lx}" y="${ly + 38}" text-anchor="middle" class="lm-sub">${r.perDay > 0 ? `≈ ${Math.round(r.perDay / 10000).toLocaleString()}g a day on liquid routes` : "nothing liquid right now"}</text>`}</a>`;
  }
  for (const name of ["Horde", "Alliance", "Blackwater"]) {
    const h = byName[name];
    if (!h) continue;
    const [x, y] = LIVE_POS[name], g = golds[name], on = shown.has(h.id);
    const rad = 34 + (g ? Math.sqrt(g / maxGold) * 22 : 0);
    const mine = side && ((side === "horde" && name === "Horde") || (side === "alliance" && name === "Alliance"));
    svg += `<g class="lm-node${on ? "" : " off"}${mine ? " mine" : ""}" style="--hc:${HOUSE_STYLE[name]?.color}" transform="translate(${x},${y})">
      <circle r="${(rad + 26).toFixed(1)}" fill="url(#lm-glow)"/>
      <circle r="${(rad + 6).toFixed(1)}" class="lm-ring"/>
      <circle r="${rad.toFixed(1)}" class="lm-core"/>
      <g transform="translate(0,-4)">${LIVE_ICON[name]}</g>
      <text y="${(rad + 30).toFixed(1)}" text-anchor="middle" class="lm-name">${esc(name === "Blackwater" ? "Blackwater · neutral" : name)}${mine ? " · your side" : ""}</text>
      <text y="${(rad + 48).toFixed(1)}" text-anchor="middle" class="lm-sub">${g ? `≈ ${Math.round(g / 10000).toLocaleString()}g traded today` : "gold traded: tracking"}${meta[name]?.listings ? ` · ${meta[name].listings.toLocaleString()} listings` : ""}</text>
    </g>`;
  }
  svg += `</svg>`;

  // ---- below the map ----
  const name = id => state.items?.[id]?.[0] || `Item ${id}`;
  const quality = id => state.items?.[id]?.[1] || "COMMON";
  const cards = state.allHouses.filter(h => shown.has(h.id)).map(h => {
    const top = (state.market?.top?.[String(h.id)] || []).slice(0, 6);
    return `<section class="live-card" style="--hc:${HOUSE_STYLE[h.name]?.color}">
      <h3><span class="lc-dot"></span>${esc(h.name)} <span class="dim">most gold traded · 7 days</span></h3>
      ${top.length ? top.map(([id, v, u]) => `<div class="mini" data-open="${id}" tabindex="0"><span class="name q-${esc(quality(id))}">${esc(name(id))}</span><span class="val">${gold(v)}/day <span class="dim">${u >= 100 ? Math.round(u).toLocaleString() : u} sold</span></span></div>`).join("")
        : `<div class="empty">Starts after a few hourly updates.</div>`}
    </section>`;
  }).join("");
  const flips = computeSpreads(state.houses).filter(g => !g.illiquid).sort((a, b) => b.perDay - a.perDay).slice(0, 6);
  const flipList = flips.length ? flips.map(g => `<div class="mini" data-open="${g.r.id}" tabindex="0"><span class="name q-${esc(g.r.quality)}">${esc(g.r.name)} <span class="dim">· ${esc(g.s.name)}</span></span><span class="val">+${gold(g.perDay)}/day${illiquidTag(g)}</span></div>`).join("")
    : `<div class="empty">No liquid flips in the houses shown right now.</div>`;
  const next = liveNextScan();
  el.innerHTML = `
    <div class="live-head">
      <div><span class="live-pulse" aria-hidden="true"></span><b>Live market</b> <span class="dim">· prices from the ${esc(new Date(Math.max(...(state.meta?.houses || []).map(h => Date.parse(h.lastModified || "") || 0)) || Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))} snapshot</span></div>
      <div class="dim" id="live-next">${next ? liveNextText(next) : ""}</div>
    </div>
    <div class="live-map-wrap">${svg}</div>
    <p class="note">Each circle is an auction house, sized by the gold traded there today. Coins move along a route while faction gaps are open on it: toward Blackwater when it's cheaper to buy in your faction's house, back when Blackwater is cheaper. Click a route for its gaps. Market data only: Blizzard doesn't publish where players are or how many are online.</p>
    <div class="live-grid">
      ${cards}
      <section class="live-card flips"><h3><span class="lc-dot" style="background:var(--good)"></span>Best flips right now <span class="dim">liquid only</span></h3>${flipList}</section>
    </div>`;
  el.querySelectorAll("[data-live-route]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    const sel = document.getElementById("gap-route");
    if (sel) { sel.value = a.dataset.liveRoute; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    const tab = [...document.querySelectorAll('.tabs [role="tab"]')].find(b => b.dataset.view === "gaps");
    if (tab) showView(tab);
  }));
  clearInterval(renderLive.tick);
  renderLive.tick = setInterval(() => {
    const n = document.getElementById("live-next");
    if (!n || state.view !== "live") return clearInterval(renderLive.tick);
    const t = liveNextScan();
    n.innerHTML = t ? liveNextText(t) : "";
  }, 30000);
}
function liveNextText(t) {
  const min = Math.round((t - Date.now() / 1000) / 60);
  return min > 1 ? `Next prices in about ${min} min` : min >= -10 ? "Next prices any minute now" : "Next prices are late";
}
// A new snapshot makes the houses pulse once.
function livePulse() {
  document.querySelectorAll(".lm-node").forEach(n => { n.classList.remove("pulse"); void n.getBoundingClientRect(); n.classList.add("pulse"); });
}
