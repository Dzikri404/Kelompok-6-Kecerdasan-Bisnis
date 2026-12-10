/* =====================================================================
   utils.js - fungsi bantu: format angka Indonesia, metadata KPI,
   statistik sederhana, tooltip, dan pemilihan data sesuai filter.
   Semua fungsi disimpan di objek global `U` supaya mudah dipakai
   oleh charts.js, table.js, dan app.js.
   ===================================================================== */
(function () {
  "use strict";

  const LOCALE = "id-ID";
  const fmtInt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
  const fmt2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt1 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  /* ---------- Format angka ---------- */
  const F = {
    int: (v) => fmtInt.format(Math.round(v)),
    dec: (v) => fmt2.format(v),
    pct: (v, d = 2) => (d === 1 ? fmt1 : fmt2).format(v) + "%",
    // US$ penuh, mis. US$34.977.433,92
    usd: (v) => "US$" + fmt2.format(v),
    // US$ ringkas, mis. US$34,98 jt / US$412,3 rb
    usdShort: (v) => "US$" + F.short(v),
    short: (v) => {
      const a = Math.abs(v);
      if (a >= 1e9) return fmt2.format(v / 1e9) + " M";
      if (a >= 1e6) return fmt2.format(v / 1e6) + " jt";
      if (a >= 1e3) return fmt1.format(v / 1e3) + " rb";
      return fmtInt.format(v);
    },
    // label sumbu ringkas tanpa desimal berlebih
    axis: (v) => {
      const a = Math.abs(v);
      if (a >= 1e6) return fmt1.format(v / 1e6).replace(",0", "") + " jt";
      if (a >= 1e3) return fmtInt.format(v / 1e3) + " rb";
      return fmtInt.format(v);
    },
    signedPct: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt1.format(Math.abs(v)) + "%",
    signedPp: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmt2.format(Math.abs(v)) + " poin",
  };

  /* ---------- Metadata 5 KPI (sesuai Kamus KPI Tugas 1 bagian C1) ---------- */
  const KPI = [
    { key: "net_sales", nama: "Net Sales", jenis: "Hasil", satuan: "USD",
      fmt: F.usd, short: F.usdShort, arah: "naik", warna: "var(--s1)", hex: "#257de0",
      definisi: "Penjualan setelah dikurangi nilai retur.",
      rumus: "Σ Line Total (Sale) − Σ |Line Total (Return)|",
      sumber: "transactions.Line Total, Transaction Type, Date; customers.City; products.Category",
      dimensi: "bulan, kategori, sub-kategori, kota pelanggan", tujuan: "T1", pertanyaan: "P1" },
    { key: "rlr", nama: "Return Line Rate", jenis: "Hasil", satuan: "%",
      fmt: (v) => F.pct(v), short: (v) => F.pct(v), arah: "turun", warna: "var(--accent)", hex: "#1b64be",
      definisi: "Persentase baris retur terhadap baris penjualan.",
      rumus: "(jumlah baris Return ÷ jumlah baris Sale) × 100",
      sumber: "transactions.Transaction Type, Product ID; products.Category, Sub Category",
      dimensi: "bulan, kategori, sub-kategori", tujuan: "T3", pertanyaan: "P3" },
    { key: "invoice", nama: "Jumlah Invoice", jenis: "Pendorong", satuan: "invoice",
      fmt: F.int, short: F.short, arah: "naik", warna: "var(--s2)", hex: "#f47230",
      definisi: "Banyaknya invoice penjualan unik.",
      rumus: "COUNT DISTINCT Invoice ID (Sale)",
      sumber: "transactions.Invoice ID, Transaction Type, Date",
      dimensi: "bulan, kota pelanggan", tujuan: "T1", pertanyaan: "P2" },
    { key: "unit", nama: "Unit Terjual", jenis: "Pendorong", satuan: "unit",
      fmt: F.int, short: F.short, arah: "naik", warna: "var(--s3)", hex: "#00b894",
      definisi: "Total unit barang pada transaksi penjualan.",
      rumus: "Σ Quantity (Sale)",
      sumber: "transactions.Quantity, Transaction Type, Date",
      dimensi: "bulan, kategori, sub-kategori", tujuan: "T1", pertanyaan: "P2" },
    { key: "aov", nama: "AOV", namaPanjang: "Average Order Value", jenis: "Pendorong", satuan: "USD/invoice",
      fmt: F.usd, short: F.usd, arah: "naik", warna: "var(--s4)", hex: "#6a4ce2",
      definisi: "Rata-rata nilai penjualan per invoice.",
      rumus: "Σ Line Total (Sale) ÷ COUNT DISTINCT Invoice ID (Sale)",
      sumber: "transactions.Line Total, Invoice ID, Transaction Type",
      dimensi: "bulan, kota pelanggan", tujuan: "T2", pertanyaan: "P2" },
  ];
  const KPI_BY = Object.fromEntries(KPI.map((k) => [k.key, k]));

  /* ---------- Kategori produk: label Indonesia + warna tetap ---------- */
  const KATEGORI = {
    Feminine: { label: "Feminine (Wanita)", short: "Wanita", hex: "#257de0" },
    Masculine: { label: "Masculine (Pria)", short: "Pria", hex: "#f47230" },
    Children: { label: "Children (Anak)", short: "Anak", hex: "#00b894" },
  };
  const URUTAN_KATEGORI = ["Feminine", "Masculine", "Children"];

  /* Terjemahan nama sub-kategori untuk tampilan (nama asli tetap di tooltip). */
  const SUB_ID = {
    "Accessories": "Aksesori", "Baby (0-12 months)": "Bayi (0–12 bulan)", "Coats": "Mantel",
    "Girl and Boy (1-5 years, 6-14 years)": "Anak (1–14 tahun)", "Pajamas": "Piyama",
    "Sweaters": "Sweter", "Coats and Blazers": "Mantel & Blazer",
    "Dresses and Jumpsuits": "Gaun & Jumpsuit", "Lingerie and Pajamas": "Lingerie & Piyama",
    "Pants and Jeans": "Celana & Jins", "Shirts and Blouses": "Kemeja & Blus",
    "Skirts and Shorts": "Rok & Celana Pendek", "Sportswear": "Pakaian Olahraga",
    "Suits and Sets": "Setelan", "Sweaters and Knitwear": "Sweter & Rajutan",
    "T-shirts and Tops": "Kaus & Atasan", "Shirts": "Kemeja",
    "Suits and Blazers": "Jas & Blazer", "Sweaters and Sweatshirts": "Sweter & Sweatshirt",
    "T-shirts and Polos": "Kaus & Polo", "Underwear and Pajamas": "Pakaian Dalam & Piyama",
  };
  const subLabel = (s) => SUB_ID[s] || s;

  /* ---------- Statistik sederhana ---------- */
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  const mean = (a) => sum(a) / a.length;
  const pearson = (x, y) => {
    const mx = mean(x), my = mean(y);
    let n = 0, dx = 0, dy = 0;
    for (let i = 0; i < x.length; i++) {
      n += (x[i] - mx) * (y[i] - my);
      dx += (x[i] - mx) ** 2;
      dy += (y[i] - my) ** 2;
    }
    return n / Math.sqrt(dx * dy);
  };
  const pctChange = (now, prev) => (prev ? ((now - prev) / prev) * 100 : null);

  /* ---------- Status pencapaian target ----------
     good = tercapai, warn = mendekati (selisih ≤ 10% dari target), bad = belum */
  function statusTarget(key, nilai, target) {
    const k = KPI_BY[key];
    const tercapai = k.arah === "naik" ? nilai >= target : nilai <= target;
    if (tercapai) return "good";
    const selisih = Math.abs(nilai - target) / target;
    return selisih <= 0.10 ? "warn" : "bad";
  }
  const STATUS = {
    good: { label: "Tercapai", ico: "✓" },
    warn: { label: "Mendekati", ico: "≈" },
    bad: { label: "Belum tercapai", ico: "✕" },
  };

  /* ---------- Tooltip bersama ---------- */
  const tipEl = () => document.getElementById("tooltip");
  function showTip(event, html) {
    const el = tipEl();
    el.innerHTML = html;
    el.hidden = false;
    const pad = 14;
    const r = el.getBoundingClientRect();
    let x = event.clientX + pad;
    let y = event.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = event.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = event.clientY - r.height - pad;
    el.style.left = x + "px";
    el.style.top = y + "px";
  }
  function hideTip() { tipEl().hidden = true; }
  function tipHtml(title, rows) {
    return `<div class="tt-title">${title}</div>` + rows.map(([label, val, color]) =>
      `<div class="tt-row"><span>${color ? `<i class="tt-dot" style="background:${color}"></i>` : ""}${label}</span><span>${val}</span></div>`
    ).join("");
  }

  /* Escape teks sebelum dimasukkan ke innerHTML */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  window.U = {
    F, KPI, KPI_BY, KATEGORI, URUTAN_KATEGORI, subLabel,
    sum, mean, pearson, pctChange, statusTarget, STATUS,
    showTip, hideTip, tipHtml, esc,
  };
})();
