/* =====================================================================
   app.js - logika utama dashboard.
   - membaca data dari window.DASHBOARD_DATA (dibuat oleh etl/02_...py)
   - menyimpan state filter (bulan, kategori) dan tab aktif
   - menghitung KPI untuk periode terpilih
   - menggambar setiap tab memakai C (charts.js) dan T (table.js)
   ===================================================================== */
(function () {
  "use strict";
  const { F, KPI, KPI_BY, KATEGORI, URUTAN_KATEGORI, subLabel, sum, mean, pearson,
          pctChange, statusTarget, STATUS, tipHtml, esc } = U;

  const DATA = window.DASHBOARD_DATA;
  if (!DATA || typeof d3 === "undefined") {
    document.querySelector(".page").innerHTML =
      '<div class="card"><h2>Data atau D3.js gagal dimuat</h2><p class="card-sub">Pastikan file <code>data/dashboard_data.js</code> ada (jalankan <code>python etl/02_bangun_data_dashboard.py</code>) dan koneksi internet tersedia untuk memuat D3.js dari CDN.</p></div>';
    return;
  }

  const BULAN = DATA.bulan;                       // 12 baris
  const LABEL_BULAN = BULAN.map((b) => b.bulan);  // ["Jan", ...]
  const TARGET = DATA.target;
  const SEMUA = [...Array(12).keys()];
  const KOTA_TOKO = new Set(["New York", "Los Angeles", "Chicago", "Houston", "Phoenix"]);

  /* ---------------- State ---------------- */
  const state = { bulan: "all", kategori: "all", tab: "ringkasan" };
  const idxBulan = () => (state.bulan === "all" ? SEMUA : [state.bulan]);
  const produkAktif = () => DATA.produk.filter((p) => state.kategori === "all" || p.kategori === state.kategori);
  const namaPeriode = () => (state.bulan === "all" ? "Jan–Des 2024" : `${BULAN[state.bulan].nama} 2024`);
  const namaKategori = () => (state.kategori === "all" ? "semua kategori" : KATEGORI[state.kategori].label);

  /* ---------------- Perhitungan KPI ----------------
     Hasil: {net_sales, invoice, unit, aov, rlr, kotor, sale, ret}
     Bila filter kategori aktif, invoice & AOV tidak tersedia (data invoice
     tidak dipecah per kategori), jadi bernilai null. */
  function hitungKPI(idx, kategori = state.kategori) {
    if (kategori === "all") {
      const rows = idx.map((i) => BULAN[i]);
      const kotor = sum(rows.map((r) => r.penjualan_kotor));
      const invoice = sum(rows.map((r) => r.invoice));
      const sale = sum(rows.map((r) => r.baris_sale));
      const ret = sum(rows.map((r) => r.baris_return));
      return {
        net_sales: sum(rows.map((r) => r.net_sales)),
        invoice, unit: sum(rows.map((r) => r.unit)),
        aov: kotor / invoice, rlr: (ret / sale) * 100, kotor, sale, ret,
      };
    }
    const ps = DATA.produk.filter((p) => p.kategori === kategori);
    const s = (k) => sum(ps.flatMap((p) => idx.map((i) => p[k][i])));
    const sale = s("baris_sale"), ret = s("baris_return");
    return { net_sales: s("net_sales"), unit: s("unit"), invoice: null, aov: null, rlr: (ret / sale) * 100, sale, ret };
  }
  // Nilai per bulan (untuk dibandingkan dengan target bulanan)
  function perBulan(k, nilai, n) {
    return ["net_sales", "invoice", "unit"].includes(k) ? nilai / n : nilai;
  }
  const netBulanan = (kategori) => SEMUA.map((i) => hitungKPI([i], kategori).net_sales);
  const nilaiBulanan = (key) => BULAN.map((b) => b[key]);

  function statProduk(p, idx) {
    const net = sum(idx.map((i) => p.net_sales[i]));
    const unit = sum(idx.map((i) => p.unit[i]));
    const sale = sum(idx.map((i) => p.baris_sale[i]));
    const ret = sum(idx.map((i) => p.baris_return[i]));
    return { net, unit, sale, ret, rlr: sale ? (ret / sale) * 100 : 0 };
  }
  function statKota(k, idx) {
    const net = sum(idx.map((i) => k.net_sales[i]));
    const kotor = sum(idx.map((i) => k.penjualan_kotor[i]));
    const invoice = sum(idx.map((i) => k.invoice[i]));
    const unit = sum(idx.map((i) => k.unit[i]));
    return { net, kotor, invoice, unit, aov: invoice ? kotor / invoice : 0 };
  }

  /* Lencana perubahan: hijau bila membaik, merah bila memburuk (arah KPI). */
  function badge(key, now, prev) {
    if (now == null || prev == null) return `<span class="badge neutral">—</span>`;
    const k = KPI_BY[key];
    const isRate = key === "rlr";
    const d = isRate ? now - prev : pctChange(now, prev);
    const baik = k.arah === "naik" ? d > 0 : d < 0;
    const cls = Math.abs(d) < 0.005 ? "neutral" : baik ? "good" : "bad";
    const tri = d > 0 ? "▲" : d < 0 ? "▼" : "";
    const teks = isRate ? F.dec(Math.abs(d)) + " poin" : F.pct(Math.abs(d), 1);
    return `<span class="badge ${cls}" title="${baik ? "Membaik" : "Memburuk"}">${tri} ${teks}</span>`;
  }
  function statusChip(st) {
    return `<span class="status ${st}">${STATUS[st].ico} ${STATUS[st].label}</span>`;
  }

  /* =================================================================
     TAB 1 - RINGKASAN
     ================================================================= */
  function renderKPIStrip() {
    const idx = idxBulan();
    const now = hitungKPI(idx);
    let prev, vsLabel;
    if (state.bulan === "all") {
      // Tidak ada data 2023 di dashboard: bandingkan semester 2 vs semester 1.
      prev = { a: hitungKPI(SEMUA.slice(0, 6)), b: hitungKPI(SEMUA.slice(6)) };
      vsLabel = "S2 vs S1";
    } else if (state.bulan > 0) {
      prev = hitungKPI([state.bulan - 1]);
      vsLabel = `vs ${BULAN[state.bulan - 1].bulan}`;
    } else {
      prev = null;
      vsLabel = "tidak ada bulan sebelumnya";
    }

    const html = KPI.map((k) => {
      const v = now[k.key];
      if (v == null) {
        return `<div class="kpi"><div class="kpi-label">${k.nama} <span class="kpi-type">${k.jenis}</span></div>
          <div class="kpi-value" style="color:var(--text-3)">—</div>
          <div class="kpi-row">Tidak tersedia per kategori</div></div>`;
      }
      let b;
      if (state.bulan === "all") b = badge(k.key, prev.b[k.key], prev.a[k.key]);
      else b = badge(k.key, v, prev ? prev[k.key] : null);

      const t = TARGET[k.key];
      let targetHtml = "";
      if (state.kategori === "all" || k.key === "rlr") {
        const pb = perBulan(k.key, v, idx.length);
        const st = statusTarget(k.key, pb, t.target);
        const label = state.bulan === "all" && ["net_sales", "invoice", "unit"].includes(k.key)
          ? `Rata-rata ${k.short(pb)}/bln · ` : "";
        targetHtml = `<div class="kpi-target">${statusChip(st)} <span>${label}Target ${k.arah === "naik" ? "≥" : "≤"} ${k.short(t.target)}</span></div>`;
      }
      return `<div class="kpi">
        <div class="kpi-label">${k.nama} <span class="kpi-type">${k.jenis}</span></div>
        <div class="kpi-value" title="${k.fmt(v)}">${k.key === "net_sales" ? F.usdShort(v) : k.fmt(v)}</div>
        <div class="kpi-row">${b}<span>${vsLabel}</span></div>
        ${targetHtml}
      </div>`;
    }).join("");
    document.getElementById("kpi-strip").innerHTML = html;
  }

  function renderNetChart() {
    const vals = netBulanan(state.kategori);
    document.getElementById("sub-net").textContent = state.kategori === "all"
      ? "Membandingkan Net Sales per bulan dan melihat pencapaian target. Klik batang untuk memilih bulan."
      : "Membandingkan Net Sales per bulan untuk kategori terpilih. Klik batang untuk memilih bulan.";
    C.barTarget("#ch-net", {
      ariaLabel: "Net Sales per bulan 2024",
      data: vals.map((v, i) => ({ label: LABEL_BULAN[i], value: v, active: state.bulan === "all" || state.bulan === i })),
      target: state.kategori === "all" ? TARGET.net_sales.target : null,
      targetLabel: `Target ${F.usdShort(TARGET.net_sales.target)}`,
      color: "var(--s1)",
      tip: (d, i) => {
        const rows = [["Net Sales", F.usd(d.value)]];
        if (state.kategori === "all") {
          rows.push(["Target", F.usd(TARGET.net_sales.target)]);
          rows.push(["Status", STATUS[statusTarget("net_sales", d.value, TARGET.net_sales.target)].label]);
        }
        rows.push(["Pangsa tahunan", F.pct(d.value / sum(vals) * 100, 1)]);
        return tipHtml(`${BULAN[i].nama} 2024`, rows) + `<div style="color:#aaa;margin-top:4px">Klik untuk memfilter bulan ini</div>`;
      },
      onClick: (d, i) => setBulan(state.bulan === i ? "all" : i),
    });
  }

  function indeks(vals) { const m = mean(vals); return vals.map((v) => (v / m) * 100); }

  function renderDriverChart(el, legendEl, keys, endLabels) {
    const series = keys.map((key) => {
      const k = KPI_BY[key];
      const raw = nilaiBulanan(key);
      return { name: k.nama, color: k.hex, values: indeks(raw), tipValues: raw.map((v, i) => `${k.short(v)} · indeks ${F.int(indeks(raw)[i])}`) };
    });
    document.querySelector(legendEl).innerHTML = series.map((s) =>
      `<span class="legend-item"><i class="legend-swatch line" style="background:${s.color}"></i>${s.name}</span>`).join("");
    C.lines(el, {
      ariaLabel: "Indeks Net Sales dan pendorongnya per bulan",
      labels: LABEL_BULAN, series, base: 100, endLabels,
      tipTitle: (i) => `${BULAN[i].nama} 2024`,
    });
  }

  function renderKategoriChart() {
    const idx = idxBulan();
    const rows = URUTAN_KATEGORI.map((kat) => ({
      kat, label: KATEGORI[kat].short, value: hitungKPI(idx, kat).net_sales,
      color: KATEGORI[kat].hex, active: state.kategori === "all" || state.kategori === kat,
    }));
    const total = sum(rows.map((r) => r.value));
    document.getElementById("sub-kategori-periode").textContent = `Membandingkan Net Sales antar kategori pada ${namaPeriode()}. Klik batang untuk memilih kategori.`;
    C.hbar("#ch-kategori", {
      ariaLabel: "Net Sales per kategori",
      data: rows, labelWidth: 56, valueFmt: F.usdShort,
      tip: (d) => tipHtml(KATEGORI[d.kat].label, [
        ["Net Sales", F.usd(d.value)], ["Pangsa", F.pct(d.value / total * 100, 1)],
        ["Return Line Rate", F.pct(hitungKPI(idx, d.kat).rlr)]]),
      onClick: (d) => setKategori(state.kategori === d.kat ? "all" : d.kat),
    });
  }

  function insightSub(p, s, idx, totalNet) {
    const rlrRata = hitungKPI(idx, "all").rlr;
    const kat = KATEGORI[p.kategori];
    const puncak = p.net_sales.indexOf(Math.max(...p.net_sales));
    const pangsaKat = s.net / hitungKPI(idx, p.kategori).net_sales * 100;
    const atas = s.rlr > rlrRata;
    const capai = s.rlr <= TARGET.rlr.target;
    let saran;
    if (capai) saran = "Retur sudah memenuhi target; pertahankan kualitas dan deskripsi produk.";
    else if (atas) saran = "Retur di atas rata-rata: prioritaskan peninjauan ukuran, kualitas, dan foto produk sub-kategori ini.";
    else saran = "Retur di bawah rata-rata tapi belum mencapai target ≤ " + F.pct(TARGET.rlr.target) + ".";
    return `<div class="insight-box"><span class="ico">💡</span><div><b>Wawasan:</b>
      ${esc(subLabel(p.sub_kategori))} menyumbang ${F.pct(pangsaKat, 1)} Net Sales kategori ${esc(kat.short)}
      (${F.pct(s.net / totalNet * 100, 1)} dari total periode ini). Bulan puncak: ${BULAN[puncak].nama}.
      Return Line Rate ${F.pct(s.rlr)} (${atas ? "di atas" : "di bawah"} rata-rata ${F.pct(rlrRata)}). ${saran}</div></div>`;
  }

  function renderSubTable() {
    const idx = idxBulan();
    const rows = produkAktif().map((p) => ({ p, ...statProduk(p, idx) }));
    const totalNet = sum(rows.map((r) => r.net));
    const hi = state.bulan === "all" ? null : state.bulan;
    T.sortable("#tbl-sub", {
      rows, sort: { key: "net", dir: "desc" }, limit: state.kategori === "all" ? 12 : null,
      rowKey: (r) => r.p.kategori + "|" + r.p.sub_kategori,
      columns: [
        { key: "sub", label: "Sub-kategori", value: (r) => subLabel(r.p.sub_kategori),
          html: (r) => `<span title="${esc(r.p.sub_kategori)}">${esc(subLabel(r.p.sub_kategori))}</span>` },
        { key: "kat", label: "Kategori", value: (r) => r.p.kategori,
          html: (r) => `<span class="chip"><i style="background:${KATEGORI[r.p.kategori].hex}"></i>${KATEGORI[r.p.kategori].short}</span>` },
        { key: "net", label: "Net Sales", num: true, html: (r) => F.usdShort(r.net) },
        { key: "unit", label: "Unit", num: true, html: (r) => F.int(r.unit) },
        { key: "rlr", label: "Retur", num: true,
          html: (r) => `${r.rlr <= TARGET.rlr.target ? '<span class="status good" title="Memenuhi target">✓</span> ' : ""}${F.pct(r.rlr)}` },
        { key: "share", label: "Pangsa", num: true, value: (r) => r.net, html: (r) => F.pct(r.net / totalNet * 100, 1) },
        { key: "tren", label: "Tren 12 bln", sortable: false,
          html: (r) => C.spark(r.p.net_sales, { bars: true, color: KATEGORI[r.p.kategori].hex, hi }) },
      ],
      expand: null,
    });
  }

  function hitungStatusSemua() {
    // 5 KPI × 12 bulan, selalu memakai total semua kategori (target berlaku total)
    const hasil = [];
    KPI.forEach((k) => BULAN.forEach((b, i) => hasil.push({ key: k.key, i, st: statusTarget(k.key, b[k.key], TARGET[k.key].target) })));
    return hasil;
  }

  function renderGoals() {
    const all = hitungStatusSemua();
    const n = all.length;
    const cnt = (s) => all.filter((x) => x.st === s).length;
    document.getElementById("goal-folders").innerHTML = ["good", "warn", "bad"].map((s) =>
      `<div class="folder ${s}"><div class="f-label">${STATUS[s].ico} ${STATUS[s].label}</div>
        <div class="f-value">${F.int(cnt(s) / n * 100)}%</div><div class="f-sub">${cnt(s)} dari ${n} KPI-bulan</div></div>`).join("");

    const idx = idxBulan();
    const now = hitungKPI(idx, "all");
    document.getElementById("goal-progress").innerHTML = KPI.map((k) => {
      const t = TARGET[k.key].target;
      const v = perBulan(k.key, now[k.key], idx.length);
      const st = statusTarget(k.key, v, t);
      const ratio = k.arah === "naik" ? v / t : t / v;
      const pct = Math.max(2, Math.min(100, ratio * 100));
      const label = state.bulan === "all" && ["net_sales", "invoice", "unit"].includes(k.key) ? "Rata-rata/bln" : "Saat ini";
      return `<div class="progress-item">
        <div class="p-head"><span class="p-name">${k.nama} — ${k.arah === "naik" ? "minimal" : "maksimal"}</span>${statusChip(st)}</div>
        <div class="progress-track" role="progressbar" aria-valuenow="${Math.round(ratio * 100)}" aria-valuemin="0" aria-valuemax="100" aria-label="${k.nama}">
          <div class="progress-fill ${st === "good" ? "good" : ""}" style="width:${pct}%"></div>
          <div class="progress-dot ${st === "good" ? "good" : ""}" style="left:${pct}%"></div>
        </div>
        <div class="progress-foot"><span>${label}<br><b>${k.short(v)}</b></span><span style="text-align:right">Target<br><b>${k.short(t)}</b></span></div>
      </div>`;
    }).join("");
  }

  /* Korelasi perubahan bulanan Net Sales dengan tiap pendorong (P2). */
  function korelasiPendorong() {
    const diff = (a) => a.slice(1).map((v, i) => (v - a[i]) / a[i]);
    const dNet = diff(nilaiBulanan("net_sales"));
    return ["invoice", "unit", "aov"].map((key) => {
      const d = diff(nilaiBulanan(key));
      const searah = d.filter((v, i) => Math.sign(v) === Math.sign(dNet[i])).length;
      return { key, nama: KPI_BY[key].nama, r: pearson(dNet, d), searah, n: d.length };
    }).sort((a, b) => b.r - a.r);
  }

  function renderInsights() {
    const net = nilaiBulanan("net_sales");
    const total = sum(net);
    const iMax = net.indexOf(Math.max(...net)), iMin = net.indexOf(Math.min(...net));
    const kat = URUTAN_KATEGORI.map((k) => ({ k, v: hitungKPI(SEMUA, k).net_sales, r: hitungKPI(SEMUA, k).rlr })).sort((a, b) => b.v - a.v);
    const kota = DATA.kota.map((k) => ({ kota: k.kota, v: sum(k.net_sales) }));
    const top10 = sum(kota.slice(0, 10).map((k) => k.v)) / total * 100;
    const atasTarget = net.map((v, i) => [v, i]).filter(([v]) => v >= TARGET.net_sales.target).map(([, i]) => BULAN[i].bulan);
    const lemah = net.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, i]) => BULAN[i].nama);
    const kor = korelasiPendorong();
    const subs = DATA.produk.map((p) => ({ p, ...statProduk(p, SEMUA) })).sort((a, b) => b.rlr - a.rlr);

    const cards = [
      { q: "P1 · Prioritas", h: "Bulan, kategori, dan kota dengan Net Sales tertinggi/terendah",
        p: `${BULAN[iMax].nama} tertinggi (${F.usdShort(net[iMax])}, ${F.pct(net[iMax] / total * 100, 1)} setahun), ${BULAN[iMin].nama} terendah (${F.usdShort(net[iMin])}). Bulan yang mencapai target: ${atasTarget.join(", ")}. Kategori terbesar ${KATEGORI[kat[0].k].short} (${F.pct(kat[0].v / total * 100, 1)}), terkecil ${KATEGORI[kat[2].k].short} (${F.pct(kat[2].v / total * 100, 1)}). ${kota[0].kota} kota pelanggan teratas; 10 kota teratas = ${F.pct(top10, 1)} Net Sales.`,
        a: `Fokuskan stok dan promosi pada ${atasTarget.join("/")} serta 5 kota toko; cari pemicu penjualan untuk bulan terlemah (${lemah.join(", ")}).` },
      { q: "P2 · Pendorong", h: "Net Sales bergerak bersama invoice, unit, atau AOV?",
        p: `Perubahan bulanan Net Sales paling searah dengan ${kor[0].nama} (r = ${F.dec(kor[0].r)}, searah ${kor[0].searah} dari ${kor[0].n} bulan), lalu ${kor[1].nama} (r = ${F.dec(kor[1].r)}). ${KPI_BY.aov.nama} justru ${kor[2].r < 0 ? "berlawanan" : "lemah"} (r = ${F.dec(kor[2].r)}): Desember punya invoice terbanyak tapi AOV rendah (${F.usd(BULAN[11].aov)}).`,
        a: `Naik-turunnya penjualan didorong jumlah transaksi. Prioritaskan menambah jumlah invoice; AOV jadi tuas kedua (bundling) di bulan sepi.` },
      { q: "P3 · Retur", h: "Kategori/sub-kategori dengan Return Line Rate tertinggi",
        p: `Tertinggi: ${subLabel(subs[0].p.sub_kategori)} ${KATEGORI[subs[0].p.kategori].short} (${F.pct(subs[0].rlr)}), ${subLabel(subs[1].p.sub_kategori)} ${KATEGORI[subs[1].p.kategori].short} (${F.pct(subs[1].rlr)}), dan ${subLabel(subs[2].p.sub_kategori)} ${KATEGORI[subs[2].p.kategori].short} (${F.pct(subs[2].rlr)}). Hanya ${subLabel(subs.at(-1).p.sub_kategori)} ${KATEGORI[subs.at(-1).p.kategori].short} yang memenuhi target ≤ ${F.pct(TARGET.rlr.target)}. Rata-rata tahunan ${F.pct(hitungKPI(SEMUA).rlr)}.`,
        a: `Tinjau ukuran, kualitas, dan deskripsi untuk 3 sub-kategori teratas; jadikan ${subLabel(subs.at(-1).p.sub_kategori)} ${KATEGORI[subs.at(-1).p.kategori].short} sebagai acuan.` },
    ];
    document.getElementById("insight-list").innerHTML = cards.map((c) =>
      `<div class="insight-card"><div class="q">${c.q}</div><h3>${c.h}</h3><p>${c.p}</p><div class="action"><b>Tindakan:</b> ${c.a}</div></div>`).join("");
  }

  function renderRingkasan() {
    renderKPIStrip();
    renderNetChart();
    renderDriverChart("#ch-driver", "#lg-driver", ["net_sales", "invoice", "aov"], false);
    renderKategoriChart();
    renderSubTable();
    renderGoals();
  }

  /* =================================================================
     TAB 2 - TREN BULANAN
     ================================================================= */
  function renderTren() {
    renderDriverChart("#ch-tren-index", "#lg-tren", ["net_sales", "invoice", "unit", "aov"], true);

    const idx = idxBulan();
    const now = hitungKPI(idx, "all");
    const wrap = document.getElementById("mini-kpi");
    wrap.innerHTML = KPI.map((k) =>
      `<article class="card mini-card"><div class="kpi-label">${k.nama}</div>
        <div class="mini-value">${k.short(perBulan(k.key, now[k.key], idx.length))}</div>
        <p class="card-sub">Membandingkan ${k.nama} bulanan dengan target. ${state.bulan === "all" && ["net_sales", "invoice", "unit"].includes(k.key) ? "Nilai ditampilkan sebagai rata-rata per bulan" : namaPeriode()} · target ${k.arah === "naik" ? "≥" : "≤"} ${k.short(TARGET[k.key].target)}</p>
        <div class="chart" id="mini-${k.key}"></div></article>`).join("");
    KPI.forEach((k) => {
      const vals = nilaiBulanan(k.key);
      C.barTarget("#mini-" + k.key, {
        compact: true, color: k.hex, target: TARGET[k.key].target,
        yMin: k.key === "rlr" ? 5 : k.key === "aov" ? 40 : 0,
        data: vals.map((v, i) => ({ label: LABEL_BULAN[i], value: v, active: state.bulan === "all" || state.bulan === i })),
        tip: (d, i) => tipHtml(`${k.nama} · ${BULAN[i].nama}`, [["Nilai", k.fmt(d.value)], ["Target", k.fmt(TARGET[k.key].target)],
          ["Status", STATUS[statusTarget(k.key, d.value, TARGET[k.key].target)].label]]),
        onClick: (d, i) => setBulan(state.bulan === i ? "all" : i),
      });
    });

    const kor = korelasiPendorong();
    const tingkat = (r) => (Math.abs(r) >= 0.7 ? "Kuat" : Math.abs(r) >= 0.4 ? "Sedang" : "Lemah");
    T.sortable("#tbl-korelasi", {
      rows: kor, sort: { key: "r", dir: "desc" },
      columns: [
        { key: "nama", label: "Pendorong", html: (r) => `<span class="chip"><i style="background:${KPI_BY[r.key].hex}"></i>${r.nama}</span>` },
        { key: "r", label: "Korelasi (r)", num: true, html: (r) => F.dec(r.r) },
        { key: "t", label: "Kekuatan", value: (r) => Math.abs(r.r), html: (r) => `${tingkat(r.r)}${r.r < 0 ? " (berlawanan)" : ""}` },
        { key: "searah", label: "Bulan searah", num: true, html: (r) => `${r.searah} / ${r.n}` },
      ],
    });
    document.getElementById("note-korelasi").innerHTML =
      `<b>Kesimpulan P2:</b> Net Sales naik-turun hampir sepenuhnya mengikuti <b>${kor[0].nama}</b> dan <b>${kor[1].nama}</b>. AOV tidak ikut naik saat penjualan naik, jadi fokus utama adalah menambah jumlah transaksi (keputusan T1), sedangkan AOV (T2) perlu program tersendiri.`;

    T.sortable("#tbl-bulan", {
      rows: BULAN.map((b, i) => ({ ...b, i })), sort: { key: "i", dir: "asc" },
      columns: [{ key: "i", label: "Bulan", value: (r) => r.i, html: (r) => r.nama }].concat(KPI.map((k) => ({
        key: k.key, label: k.nama, num: true, html: (r) => k.key === "net_sales" ? F.usdShort(r[k.key]) : k.fmt(r[k.key]),
        cls: (r) => statusTarget(k.key, r[k.key], TARGET[k.key].target) === "good" ? "cell-good" : "",
      }))),
    });
  }

  /* =================================================================
     TAB 3 - KATEGORI & RETUR
     ================================================================= */
  function renderKategori() {
    const idx = idxBulan();
    const rataRLR = hitungKPI(idx, "all").rlr;
    const subs = produkAktif().map((p) => ({ p, ...statProduk(p, idx) })).sort((a, b) => b.rlr - a.rlr);
    const el = document.getElementById("ch-rlr-sub");
    el.style.height = Math.max(220, subs.length * 23 + 50) + "px";
    C.hbar(el, {
      ariaLabel: "Return Line Rate per sub-kategori",
      data: subs.map((s) => ({ ...s, label: `${subLabel(s.p.sub_kategori)} · ${KATEGORI[s.p.kategori].short}`, value: s.rlr, color: KATEGORI[s.p.kategori].hex })),
      labelWidth: 210, axis: true, refLabels: true, dots: true,
      xMin: Math.min(5, Math.floor(d3.min(subs, (s) => s.rlr) * 10) / 10 - 0.1),
      target: TARGET.rlr.target, targetLabel: `Target ${F.pct(TARGET.rlr.target)}`,
      avg: rataRLR, avgLabel: `Rata-rata ${F.pct(rataRLR)}`,
      valueFmt: (v) => F.pct(v), axisFmt: (v) => F.pct(v, 1),
      tip: (d) => tipHtml(`${d.p.sub_kategori} (${d.p.kategori})`, [
        ["Return Line Rate", F.pct(d.rlr)], ["Baris retur", F.int(d.ret)], ["Baris penjualan", F.int(d.sale)],
        ["Net Sales", F.usd(d.net)]]),
    });

    const keys = URUTAN_KATEGORI;
    const colors = Object.fromEntries(keys.map((k) => [k, KATEGORI[k].hex]));
    document.getElementById("lg-kat-bulan").innerHTML = keys.slice().map((k) =>
      `<span class="legend-item"><i class="legend-swatch" style="background:${colors[k]}"></i>${KATEGORI[k].label}</span>`).join("");
    C.stacked("#ch-kat-bulan", {
      labels: LABEL_BULAN, keys, colors, keyLabel: (k) => KATEGORI[k].short,
      activeIndex: state.bulan === "all" ? null : state.bulan,
      rows: SEMUA.map((i) => Object.assign({ label: LABEL_BULAN[i] }, ...keys.map((k) => ({ [k]: hitungKPI([i], k).net_sales })))),
      tipTitle: (d) => `${BULAN[LABEL_BULAN.indexOf(d.label)].nama} 2024`,
    });
    const tot = hitungKPI(idx, "all").net_sales;
    document.getElementById("kat-summary").innerHTML = keys.map((k) => {
      const s = hitungKPI(idx, k);
      return `<div class="ks"><span class="chip"><i style="background:${colors[k]}"></i>${KATEGORI[k].short}</span>
        <b>${F.pct(s.net_sales / tot * 100, 1)}</b>pangsa Net Sales · retur ${F.pct(s.rlr)}</div>`;
    }).join("");

    const rowsH = produkAktif().map((p) => ({ p, rlr: statProduk(p, SEMUA).rlr })).sort((a, b) => b.rlr - a.rlr);
    let scale;
    C.heatmap("#ch-heatmap", {
      rows: rowsH.map((r) => `${subLabel(r.p.sub_kategori)} · ${KATEGORI[r.p.kategori].short}`),
      cols: LABEL_BULAN,
      values: rowsH.map((r) => SEMUA.map((i) => r.p.baris_sale[i] ? r.p.baris_return[i] / r.p.baris_sale[i] * 100 : 0)),
      colorScale: (s) => (scale = s),
      tip: (ri, ci, v) => {
        const p = rowsH[ri].p;
        return tipHtml(`${p.sub_kategori} · ${BULAN[ci].nama}`, [["Return Line Rate", F.pct(v)],
          ["Baris retur / penjualan", `${F.int(p.baris_return[ci])} / ${F.int(p.baris_sale[ci])}`],
          ["Status", STATUS[statusTarget("rlr", v, TARGET.rlr.target)].label]]);
      },
    });
    const [lo, hi] = scale.domain();
    const stops = d3.range(0, 1.01, 0.25).map((t) => scale(lo + (hi - lo) * t)).join(",");
    document.getElementById("lg-heatmap").innerHTML =
      `<span>${F.pct(lo, 1)}</span><span class="ramp" style="background:linear-gradient(90deg,${stops})"></span><span>${F.pct(hi, 1)}</span>`;
  }

  /* =================================================================
     TAB 4 - KOTA PELANGGAN
     ================================================================= */
  function renderKota() {
    const idx = idxBulan();
    const rows = DATA.kota.map((k) => ({ k, kota: k.kota, toko: KOTA_TOKO.has(k.kota), ...statKota(k, idx) }))
      .sort((a, b) => b.net - a.net);
    const total = sum(rows.map((r) => r.net));
    document.getElementById("sub-kota").innerHTML =
      `Membandingkan Net Sales 10 kota pelanggan teratas pada ${namaPeriode()}. <span class="legend-item"><i class="legend-swatch" style="background:var(--s1)"></i>kota dengan toko AuraMode</span> &nbsp;<span class="legend-item"><i class="legend-swatch" style="background:#9dc8f7"></i>kota lainnya</span>`;
    const top = rows.slice(0, 10);
    C.hbar("#ch-kota-top", {
      ariaLabel: "10 kota pelanggan teratas",
      data: top.map((r) => ({ ...r, label: r.kota, value: r.net, color: r.toko ? "#257de0" : "#9dc8f7" })),
      labelWidth: 100, valueFmt: F.usdShort,
      tip: (d) => tipHtml(d.kota + (d.toko ? " · ada toko" : ""), [["Net Sales", F.usd(d.net)], ["Pangsa", F.pct(d.net / total * 100, 1)],
        ["Invoice", F.int(d.invoice)], ["AOV", F.usd(d.aov)]]),
    });

    const s5 = sum(rows.slice(0, 5).map((r) => r.net)) / total * 100;
    const s10 = sum(top.map((r) => r.net)) / total * 100;
    document.getElementById("kota-ringkas").innerHTML = `
      <p class="card-sub">Melihat porsi Net Sales dari 5 kota pelanggan teratas, peringkat 6–10, dan kota lainnya. ${namaPeriode()} · total ${F.usdShort(total)} dari ${rows.length} kota.</p>
      <div class="stack-bar" aria-label="Pangsa Net Sales menurut kelompok kota">
        <span style="width:${s5}%;background:#257de0"></span>
        <span style="width:${s10 - s5}%;background:#9dc8f7"></span>
        <span style="width:${100 - s10}%;background:#e3e6ea"></span>
      </div>
      <div class="stat-list">
        <div class="stat"><div class="v">${F.pct(s5, 1)}</div><div class="l"><span class="legend-swatch" style="background:#257de0"></span> 5 kota toko (New York, Los Angeles, Houston, Chicago, Phoenix)</div></div>
        <div class="stat"><div class="v">${F.pct(s10 - s5, 1)}</div><div class="l"><span class="legend-swatch" style="background:#9dc8f7"></span> Kota peringkat 6–10</div></div>
        <div class="stat"><div class="v">${F.pct(100 - s10, 1)}</div><div class="l"><span class="legend-swatch" style="background:#e3e6ea"></span> ${rows.length - 10} kota lainnya</div></div>
      </div>
      <div class="note"><b>Wawasan:</b> Penjualan sangat terpusat di 5 kota yang punya toko fisik. Kota sekitar (mis. ${esc(rows[5].kota)}, ${esc(rows[6].kota)}) bisa jadi sasaran perluasan promosi.</div>`;

    const q = (document.getElementById("cari-kota").value || "").trim().toLowerCase();
    rows.forEach((r, i) => (r.rank = i + 1));
    T.sortable("#tbl-kota", {
      rows: rows.filter((r) => r.kota.toLowerCase().includes(q)), sort: { key: "rank", dir: "asc" },
      columns: [
        { key: "rank", label: "#", num: true, html: (r) => r.rank },
        { key: "kota", label: "Kota", html: (r) => esc(r.kota) + (r.toko ? ' <span class="chip">toko</span>' : "") },
        { key: "net", label: "Net Sales", num: true, html: (r) => F.usd(r.net) },
        { key: "share", label: "Pangsa", num: true, value: (r) => r.net, html: (r) => F.pct(r.net / total * 100, 2) },
        { key: "invoice", label: "Invoice", num: true, html: (r) => F.int(r.invoice) },
        { key: "unit", label: "Unit", num: true, html: (r) => F.int(r.unit) },
        { key: "aov", label: "AOV", num: true, html: (r) => F.usd(r.aov) },
        { key: "tren", label: "Tren 12 bln", sortable: false, html: (r) => C.spark(r.k.net_sales, { color: "#257de0" }) },
      ],
    });
  }

  /* =================================================================
     TAB 5 - TARGET KPI
     ================================================================= */
  function renderTarget() {
    document.getElementById("target-cards").innerHTML = KPI.map((k) => {
      const t = TARGET[k.key];
      const tercapai = BULAN.filter((b) => statusTarget(k.key, b[k.key], t.target) === "good").length;
      return `<article class="card"><div class="kpi-label">${k.nama} <span class="kpi-type">${k.jenis}</span></div>
        <div class="mini-value" style="font-size:24px;margin:6px 0">${k.arah === "naik" ? "≥" : "≤"} ${k.short(t.target)}</div>
        <p class="card-sub" style="margin-bottom:6px">Baseline (rata-rata 2024): ${k.short(t.baseline)}</p>
        <span class="badge ${tercapai ? "good" : "neutral"}">${tercapai} / 12 bulan tercapai</span></article>`;
    }).join("");

    T.sortable("#target-grid", {
      rows: KPI, sort: null,
      columns: [{ key: "nama", label: "KPI", sortable: false, html: (k) => `<b style="font-weight:500">${k.nama}</b>` },
        { key: "tg", label: "Target", sortable: false, num: true, html: (k) => `${k.arah === "naik" ? "≥" : "≤"} ${k.short(TARGET[k.key].target)}` }]
        .concat(BULAN.map((b, i) => ({
          key: "m" + i, label: b.bulan, center: true, sortable: false,
          html: (k) => {
            const v = b[k.key], st = statusTarget(k.key, v, TARGET[k.key].target);
            return `<span class="mark ${st}" title="${b.nama}: ${k.fmt(v)} (${STATUS[st].label})">${STATUS[st].ico}</span>`;
          },
        })))
        .concat([{ key: "jml", label: "Tercapai", num: true, sortable: false,
          html: (k) => BULAN.filter((b) => statusTarget(k.key, b[k.key], TARGET[k.key].target) === "good").length + "/12" }]),
    });

    document.getElementById("target-metode").innerHTML = `
      <p>Dataset tidak berasal dari organisasi, jadi tidak ada target resmi. Sesuai dokumen Tugas 1 bagian C3, target memakai <b>metode M3 (persentil historis)</b> dari 12 nilai bulanan 2024 (transaksi USD, pelanggan AS):</p>
      <ul>${KPI.map((k) => `<li><b>${k.nama}:</b> baseline ${k.fmt(TARGET[k.key].baseline)} → target ${k.arah === "naik" ? "≥" : "≤"} ${k.fmt(TARGET[k.key].target)} (${esc(TARGET[k.key].metode)}).</li>`).join("")}</ul>
      <p>Status <b>Mendekati</b> dipakai bila selisih ke target ≤ 10%. Ambang 10% ini pilihan tampilan tim dashboard, bukan bagian dokumen KPI.</p>`;
  }

  /* =================================================================
     TAB 6 - TENTANG DATA
     ================================================================= */
  function renderTentang() {
    T.sortable("#tbl-kamus", {
      rows: KPI, sort: null,
      columns: [
        { key: "nama", label: "KPI", sortable: false, html: (k) => `<b style="font-weight:500">${k.nama}</b><br><span class="kpi-type">${k.jenis}</span>` },
        { key: "rumus", label: "Definisi & rumus", sortable: false, html: (k) => `${k.definisi}<br><code style="font-size:12px;color:var(--text-2)">${k.rumus}</code>` },
        { key: "dim", label: "Dimensi", sortable: false, html: (k) => k.dimensi },
        { key: "tg", label: "Target", sortable: false, html: (k) => `<span style="white-space:nowrap">${k.arah === "naik" ? "≥" : "≤"} ${k.fmt(TARGET[k.key].target)}</span><br><span style="color:var(--text-3);font-size:12px">${k.tujuan} · ${k.pertanyaan}</span>` },
      ],
    });
  }

  /* =================================================================
     Filter, tab, dan render ulang
     ================================================================= */
  const RENDER = { ringkasan: renderRingkasan, tren: () => { renderTren(); renderKota(); }, kategori: renderKategori };
  const JUDUL = { ringkasan: "Kinerja Penjualan", tren: "Tren & Kota Pelanggan", kategori: "Kategori & Retur" };
  const THEME_KEY = "auramode-dashboard-theme";
  const THEMES = ["night", "cloudy", "day"];

  function setTheme(theme, save = false) {
    const selected = THEMES.includes(theme) ? theme : "cloudy";
    document.documentElement.dataset.theme = selected;
    document.querySelectorAll(".theme-btn").forEach((button) => {
      const active = button.dataset.themeChoice === selected;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (save) {
      try { localStorage.setItem(THEME_KEY, selected); } catch (_) { /* Penyimpanan tema opsional. */ }
    }
  }

  function initTheme() {
    let saved = "day";
    try { saved = localStorage.getItem(THEME_KEY) || saved; } catch (_) { /* Gunakan tema bawaan. */ }
    setTheme(saved);
    document.querySelectorAll(".theme-btn").forEach((button) => {
      button.addEventListener("click", () => setTheme(button.dataset.themeChoice, true));
    });
  }

  function render() {
    document.getElementById("judul-halaman").textContent = JUDUL[state.tab];
    document.getElementById("subjudul").textContent = `AuraMode Global Retail (fiktif) · ${namaPeriode()} · ${namaKategori()}`;
    document.getElementById("filter-bulan").value = String(state.bulan);
    document.getElementById("filter-kategori").value = state.kategori;
    RENDER[state.tab]();
  }
  function setBulan(v) { state.bulan = v; render(); }
  function setKategori(v) { state.kategori = v; render(); }

  function setTab(tab, push = true) {
    if (!RENDER[tab]) tab = "ringkasan";
    state.tab = tab;
    document.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      const on = p.id === "tab-" + tab;
      p.hidden = !on;
      p.classList.toggle("active", on);
    });
    if (push) history.replaceState(null, "", "#" + tab);
    render();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function init() {
    initTheme();
    const fb = document.getElementById("filter-bulan");
    fb.innerHTML = `<option value="all">Jan–Des 2024 (semua bulan)</option>` +
      BULAN.map((b, i) => `<option value="${i}">${b.nama} 2024</option>`).join("");
    fb.addEventListener("change", () => setBulan(fb.value === "all" ? "all" : +fb.value));

    const fk = document.getElementById("filter-kategori");
    fk.innerHTML = `<option value="all">Semua kategori</option>` +
      URUTAN_KATEGORI.map((k) => `<option value="${k}">${KATEGORI[k].label}</option>`).join("");
    fk.addEventListener("change", () => setKategori(fk.value));

    document.getElementById("btn-reset").addEventListener("click", () => { state.bulan = "all"; state.kategori = "all"; render(); });
    document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.goto)));
    document.getElementById("cari-kota").addEventListener("input", () => renderKota());
    window.addEventListener("hashchange", () => setTab(location.hash.slice(1), false));

    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(render, 150); });

    document.getElementById("footer-data").textContent =
      `Sumber: ${DATA.meta.dataset} · ${DATA.meta.cakupan} · data dibangun ${DATA.meta.dibuat}`;
    setTab(location.hash.slice(1) || "ringkasan", false);
  }

  init();
})();
