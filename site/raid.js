// ---------- Raid night (F10): consumables shopping list ----------
// Pick a role preset (or add any item), set how many of each you use per raid, and see what one raid
// costs in each house you can buy from, plus the cheapest mix. Quantities, added items and the role are
// kept in this browser. Prices are the lowest buyout per unit right now.

const RAID_PRESETS = {
  melee: { name: "Melee DPS", items: [[13510, 1], [13452, 2], [9206, 2], [13442, 2], [12404, 2], [13928, 2], [13446, 3], [5634, 1], [3387, 1], [12820, 4]] },
  caster: { name: "Caster DPS", items: [[13512, 1], [13454, 2], [13444, 4], [13931, 2], [18254, 2], [20520, 2], [13446, 2], [5634, 1]] },
  healer: { name: "Healer", items: [[13511, 1], [13444, 5], [13931, 2], [20520, 3], [13446, 2], [5634, 1]] },
  tank: { name: "Tank", items: [[13510, 1], [13445, 2], [13455, 2], [9206, 2], [13446, 4], [5634, 2], [13928, 2], [14530, 5]] },
};
const RAID_PROT = [[13457, 2], [13456, 2], [13458, 2], [13459, 2], [13461, 2]];
const RAID_KEY = "raidList";

function raidLoad() {
  try { const v = JSON.parse(localStorage.getItem(RAID_KEY) || "null"); if (v?.items) return v; } catch {}
  return { role: "melee", nights: 1, items: RAID_PRESETS.melee.items.map(([id, q]) => ({ id, q })) };
}
function raidSave(v) { try { localStorage.setItem(RAID_KEY, JSON.stringify(v)); } catch {} }

function renderRaid() {
  const el = document.getElementById("raid-body");
  if (!el || !state.loaded) return;
  const L = raidLoad();
  const rowById = new Map(state.rowsAll.map(r => [String(r.id), r]));
  const hs = state.houses;
  const lines = L.items.map(it => {
    const r = rowById.get(String(it.id));
    const prices = hs.map(h => r?.per[h.idx]?.[0] ?? null);
    const valid = prices.filter(p => p != null);
    const best = valid.length ? Math.min(...valid) : null;
    return { it, r, prices, best };
  });
  const totals = hs.map((h, i) => {
    let sum = 0, missing = 0;
    for (const ln of lines) { const p = ln.prices[i]; if (p == null) missing++; else sum += p * ln.it.q; }
    return { h, sum, missing };
  });
  const mix = lines.reduce((s, ln) => s + (ln.best ?? 0) * ln.it.q, 0);
  const nights = L.nights || 1;
  const cheapestHouse = totals.filter(t => !t.missing).sort((a, b) => a.sum - b.sum)[0];

  el.innerHTML = `
    <div class="raid-top">
      <div class="raid-roles" role="group" aria-label="Role">${Object.entries(RAID_PRESETS).map(([k, p]) => `<button type="button" class="fk" data-raid-role="${k}" aria-pressed="${L.role === k}">${esc(p.name)}</button>`).join("")}
        <button type="button" class="fk" data-raid-prot title="Add the five greater protection potions">+ Protection potions</button></div>
      <label class="raid-nights">Raids a week <input type="number" id="raid-nights" min="1" max="7" value="${nights}"></label>
    </div>
    <div class="raid-sum">
      <div class="raid-big"><div class="dim">One raid, buying each where it's cheapest</div><div class="v">${money(mix)}</div><div class="dim">${nights > 1 ? `${money(mix * nights)} a week` : "&nbsp;"}</div></div>
      ${totals.map(t => `<div class="raid-house${t === cheapestHouse ? " best" : ""}" style="--hc:${HOUSE_STYLE[t.h.name]?.color}"><div class="dim">${swatch(t.h)}All in ${esc(t.h.name)}</div><div class="v">${money(t.sum)}</div><div class="dim">${t.missing ? `${t.missing} not listed there` : t === cheapestHouse ? "cheapest single house" : `+${moneyText(t.sum - (cheapestHouse?.sum ?? t.sum))} vs cheapest`}</div></div>`).join("")}
    </div>
    <div class="scroll"><table class="grid" id="raid-table">
      <thead><tr><th>Item</th><th class="num">Per raid</th>${hs.map(h => `<th class="num">${swatch(h)}${esc(h.name)} <span class="dim">each</span></th>`).join("")}<th class="num">Line total</th><th></th></tr></thead>
      <tbody>${lines.map((ln, i) => `<tr>
        <td>${ln.r ? `<a href="#" data-open="${ln.r.id}" class="item"><span class="q-${esc(ln.r.quality)}">${esc(ln.r.name)}</span></a>` : `<span class="dim">${esc(state.items?.[ln.it.id]?.[0] || `Item ${ln.it.id}`)} · not listed</span>`}</td>
        <td class="num"><input type="number" class="raid-q" data-i="${i}" min="0" max="999" value="${ln.it.q}" aria-label="How many per raid"></td>
        ${ln.prices.map(p => `<td class="num${p != null && p === ln.best && hs.length > 1 ? " raid-best" : ""}">${p == null ? `<span class="dim">–</span>` : money(p)}</td>`).join("")}
        <td class="num">${ln.best == null ? `<span class="dim">–</span>` : money(ln.best * ln.it.q)}</td>
        <td><button type="button" class="star raid-del" data-del="${i}" aria-label="Remove">×</button></td></tr>`).join("")}</tbody>
    </table></div>
    <form class="raid-add" id="raid-add"><label>Add an item <input id="raid-add-name" list="raid-add-list" placeholder="Type a name, e.g. Elixir of Fortitude" autocomplete="off"></label>
      <datalist id="raid-add-list"></datalist><button class="fk" type="submit">Add</button><span class="dim" id="raid-add-msg"></span></form>
    ${hs.some(h => h.name === "Horde") && hs.some(h => h.name === "Alliance") ? `<p class="note raid-warn">Horde and Alliance players can't buy in each other's house. Pick <b>Your side</b> at the top for a total you can actually buy.</p>` : ""}
    <p class="note">Prices are the lowest buyout per unit now, in the houses you have on (Your side). Highlighted = cheapest house for that item. Your list and quantities are saved in this browser.</p>`;

  const save = v => { raidSave(v); renderRaid(); };
  el.querySelectorAll("[data-raid-role]").forEach(b => b.onclick = () => {
    const p = RAID_PRESETS[b.dataset.raidRole];
    save({ ...L, role: b.dataset.raidRole, items: p.items.map(([id, q]) => ({ id, q })) });
  });
  el.querySelector("[data-raid-prot]").onclick = () => {
    const have = new Set(L.items.map(x => x.id));
    save({ ...L, items: [...L.items, ...RAID_PROT.filter(([id]) => !have.has(id)).map(([id, q]) => ({ id, q }))] });
  };
  el.querySelector("#raid-nights").onchange = e => save({ ...L, nights: Math.max(1, Math.min(7, +e.target.value || 1)) });
  el.querySelectorAll(".raid-q").forEach(inp => inp.onchange = () => {
    const items = L.items.slice(); items[+inp.dataset.i] = { ...items[+inp.dataset.i], q: Math.max(0, +inp.value || 0) }; save({ ...L, items });
  });
  el.querySelectorAll("[data-del]").forEach(b => b.onclick = () => save({ ...L, items: L.items.filter((_, i) => i !== +b.dataset.del) }));
  const nameIn = el.querySelector("#raid-add-name"), list = el.querySelector("#raid-add-list");
  nameIn.oninput = () => {
    const q = nameIn.value.trim().toLowerCase();
    list.innerHTML = q.length < 2 ? "" : state.rows.filter(r => r.name.toLowerCase().includes(q)).slice(0, 12).map(r => `<option value="${esc(r.name)}">`).join("");
  };
  el.querySelector("#raid-add").onsubmit = e => {
    e.preventDefault();
    const q = nameIn.value.trim().toLowerCase();
    const r = state.rows.find(x => x.name.toLowerCase() === q) || state.rows.find(x => x.name.toLowerCase().startsWith(q));
    if (!r) { el.querySelector("#raid-add-msg").textContent = "No listed item by that name."; return; }
    if (L.items.some(x => String(x.id) === String(r.id))) { el.querySelector("#raid-add-msg").textContent = "Already on the list."; return; }
    save({ ...L, items: [...L.items, { id: r.id, q: 1 }] });
  };
}
