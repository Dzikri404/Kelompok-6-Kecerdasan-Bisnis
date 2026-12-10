/* =====================================================================
   table.js - tabel HTML yang bisa diurutkan per kolom dan (opsional)
   punya baris wawasan yang bisa dibuka-tutup.

   Pemakaian:
     T.sortable("#id", {
       columns: [{ key, label, num, html: (row) => "...", value: (row) => angka/teks }],
       rows: [...],
       sort: { key: "net", dir: "desc" },
       expand: (row) => "html wawasan"   // opsional
       limit: 10                          // opsional, tampilkan n baris
     });
   ===================================================================== */
(function () {
  "use strict";

  function sortable(el, o) {
    const node = typeof el === "string" ? document.querySelector(el) : el;
    const state = node.__tableState || { sort: o.sort || null, open: new Set() };
    node.__tableState = state;

    function render() {
      let rows = o.rows.slice();
      if (state.sort) {
        const col = o.columns.find((c) => c.key === state.sort.key);
        const val = col.value || ((r) => r[col.key]);
        rows.sort((a, b) => {
          const va = val(a), vb = val(b);
          const cmp = typeof va === "string" ? va.localeCompare(vb, "id") : va - vb;
          return state.sort.dir === "asc" ? cmp : -cmp;
        });
      }
      if (o.limit) rows = rows.slice(0, o.limit);

      const head = o.columns.map((c) => {
        const sorted = state.sort && state.sort.key === c.key;
        const arrow = sorted ? (state.sort.dir === "asc" ? "▲" : "▼") : "⇅";
        const cls = [c.num ? "num" : "", c.center ? "center" : "", sorted ? "sorted" : ""].join(" ");
        const aria = sorted ? (state.sort.dir === "asc" ? "ascending" : "descending") : "none";
        return c.sortable === false
          ? `<th class="${cls}">${c.label}</th>`
          : `<th class="${cls}" aria-sort="${aria}"><button type="button" data-key="${c.key}">${c.label}<span class="arrow">${arrow}</span></button></th>`;
      }).join("");

      const body = rows.map((r, i) => {
        const id = o.rowKey ? o.rowKey(r) : String(i);
        const open = o.expand && state.open.has(id);
        const cells = o.columns.map((c, ci) => {
          const cls = [c.num ? "num" : "", c.center ? "center" : "", c.cls ? c.cls(r) : ""].join(" ");
          const chev = o.expand && ci === 0 ? `<span class="chev">›</span>` : "";
          return `<td class="${cls}">${chev}${c.html ? c.html(r) : U.esc(r[c.key])}</td>`;
        }).join("");
        let tr = `<tr class="${o.expand ? "clickable" : ""} ${open ? "open" : ""}" data-id="${U.esc(id)}" ${o.expand ? `tabindex="0" aria-expanded="${open}"` : ""}>${cells}</tr>`;
        if (open) tr += `<tr class="insight-row"><td colspan="${o.columns.length}">${o.expand(r)}</td></tr>`;
        return tr;
      }).join("");

      node.innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body ||
        `<tr><td colspan="${o.columns.length}" style="color:var(--text-3)">Tidak ada data.</td></tr>`}</tbody></table>`;

      node.querySelectorAll("th button").forEach((b) => b.addEventListener("click", () => {
        const key = b.dataset.key;
        const col = o.columns.find((c) => c.key === key);
        if (state.sort && state.sort.key === key) state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
        else state.sort = { key, dir: col.num ? "desc" : "asc" };
        render();
      }));
      if (o.expand) {
        node.querySelectorAll("tr.clickable").forEach((tr) => {
          const toggle = () => {
            const id = tr.dataset.id;
            state.open.has(id) ? state.open.delete(id) : state.open.add(id);
            render();
          };
          tr.addEventListener("click", toggle);
          tr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
        });
      }
    }
    render();
  }

  window.T = { sortable };
})();
