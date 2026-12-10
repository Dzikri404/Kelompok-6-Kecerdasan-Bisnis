/* =====================================================================
   charts.js - komponen grafik D3.js yang dipakai ulang.
   Setiap fungsi menerima elemen kontainer + opsi, lalu menggambar ulang
   SVG dari nol (aman dipanggil lagi saat filter atau ukuran layar berubah).

   Daftar fungsi (objek global `C`):
     C.barTarget  - batang vertikal + garis target (Net Sales per bulan, mini KPI)
     C.lines      - grafik garis multi-seri + crosshair tooltip (indeks)
     C.hbar       - batang horizontal (kategori, kota, Return Line Rate)
     C.stacked    - batang bertumpuk (kategori per bulan)
     C.heatmap    - peta panas (sub-kategori × bulan)
     C.spark      - sparkline kecil untuk tabel (mengembalikan string SVG)
   ===================================================================== */
(function () {
  "use strict";
  const { F, showTip, hideTip, tipHtml } = U;

  /* Siapkan SVG seukuran kontainer dan kembalikan grup bagian dalam. */
  function frame(el, margin) {
    const node = typeof el === "string" ? document.querySelector(el) : el;
    node.innerHTML = "";
    const width = Math.max(node.clientWidth, 200);
    const height = Math.max(node.clientHeight, 100);
    const svg = d3.select(node).append("svg")
      .attr("width", width).attr("height", height)
      .attr("role", "img");
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    return {
      svg, g, node,
      w: width - margin.left - margin.right,
      h: height - margin.top - margin.bottom,
    };
  }

  /* Batang dengan ujung atas membulat 4px dan dasar rata. */
  function roundedTop(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    if (h <= 0) return "";
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function roundedRight(x, y, w, h, r) {
    r = Math.min(r, h / 2, w);
    if (w <= 0) return "";
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  }

  /* ------------------------------------------------------------------
     C.barTarget(el, opts)
     opts.data      : [{label, value, active}]  active=false -> diredupkan
     opts.target    : angka target (opsional)
     opts.targetLabel
     opts.color     : warna batang
     opts.tip(d,i)  : html tooltip
     opts.onClick(d,i)
     opts.compact   : true untuk grafik mini (tanpa sumbu Y)
     ------------------------------------------------------------------ */
  function barTarget(el, o) {
    const m = o.compact ? { top: 8, right: 4, bottom: 18, left: 4 }
                        : { top: 14, right: 8, bottom: 24, left: 46 };
    const { g, w, h, svg } = frame(el, m);
    svg.attr("aria-label", o.ariaLabel || "Grafik batang");
    const x = d3.scaleBand().domain(o.data.map((d) => d.label)).range([0, w]).padding(o.compact ? 0.22 : 0.28);
    const maxV = d3.max([d3.max(o.data, (d) => d.value), o.target || 0]);
    const minV = o.yMin != null ? o.yMin : 0;
    const y = d3.scaleLinear().domain([minV, maxV * 1.08]).nice(4).range([h, 0]);

    if (!o.compact) {
      g.append("g").attr("class", "gridline")
        .call(d3.axisLeft(y).ticks(4).tickSize(-w).tickFormat(""));
      g.append("g").attr("class", "axis no-line")
        .call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(o.axisFmt || F.axis));
    }
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(6)
        .tickValues(o.compact ? x.domain().filter((_, i) => i % 3 === 0) : x.domain()));

    g.selectAll(".bar").data(o.data).join("path")
      .attr("class", (d) => "bar" + (d.active === false ? " dim" : ""))
      .attr("fill", (d) => d.color || o.color || "var(--s1)")
      .attr("d", (d) => roundedTop(x(d.label), y(d.value), x.bandwidth(), h - y(d.value), 4));

    // Area tangkap hover lebih besar dari batang
    g.selectAll(".hit").data(o.data).join("rect")
      .attr("x", (d) => x(d.label) - (x.step() - x.bandwidth()) / 2)
      .attr("width", x.step()).attr("y", 0).attr("height", h)
      .attr("fill", "transparent")
      .style("cursor", o.onClick ? "pointer" : "default")
      .on("mousemove", (e, d) => o.tip && showTip(e, o.tip(d, o.data.indexOf(d))))
      .on("mouseleave", hideTip)
      .on("click", (e, d) => o.onClick && o.onClick(d, o.data.indexOf(d)));

    if (o.target != null) {
      g.append("line").attr("class", "target-line")
        .attr("x1", 0).attr("x2", w).attr("y1", y(o.target)).attr("y2", y(o.target));
      if (!o.compact) {
        g.append("text").attr("class", "target-label")
          .attr("x", 4).attr("y", y(o.target) - 5).attr("text-anchor", "start")
          .text(o.targetLabel || "Target");
      }
    }
    // Label langsung hanya untuk nilai tertinggi (bukan di setiap batang)
    if (!o.compact && o.labelMax !== false) {
      const top = o.data.reduce((a, b) => (b.value > a.value ? b : a));
      g.append("text").attr("class", "direct-label")
        .attr("x", x(top.label) + x.bandwidth() / 2).attr("y", y(top.value) - 6)
        .attr("text-anchor", "middle").text((o.labelFmt || F.short)(top.value));
    }
  }

  /* ------------------------------------------------------------------
     C.lines(el, opts)
     opts.labels : ["Jan", ...]
     opts.series : [{name, color, values:[...], tipValues:[...] (teks asli)}]
     opts.base   : garis acuan (mis. 100)
     ------------------------------------------------------------------ */
  function lines(el, o) {
    const m = { top: 14, right: o.endLabels ? 78 : 12, bottom: 24, left: 40 };
    const { g, w, h, svg } = frame(el, m);
    svg.attr("aria-label", o.ariaLabel || "Grafik garis");
    const x = d3.scalePoint().domain(o.labels).range([0, w]).padding(0.2);
    const all = o.series.flatMap((s) => s.values);
    const y = d3.scaleLinear().domain([Math.min(d3.min(all), o.base ?? Infinity) * 0.92, d3.max(all) * 1.06]).nice(4).range([h, 0]);

    g.append("g").attr("class", "gridline").call(d3.axisLeft(y).ticks(5).tickSize(-w).tickFormat(""));
    g.append("g").attr("class", "axis no-line").call(d3.axisLeft(y).ticks(5).tickSize(0).tickPadding(8).tickFormat(o.axisFmt || F.int));
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6));

    if (o.base != null) {
      g.append("line").attr("class", "target-line").attr("x1", 0).attr("x2", w)
        .attr("y1", y(o.base)).attr("y2", y(o.base)).style("opacity", 0.3);
    }
    const line = d3.line().x((_, i) => x(o.labels[i])).y((v) => y(v)).curve(d3.curveMonotoneX);
    o.series.forEach((s) => {
      g.append("path").attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 2)
        .attr("stroke-linejoin", "round").attr("d", line(s.values));
    });

    // Label nama seri di ujung kanan (dipisah agar tidak bertumpuk)
    if (o.endLabels) {
      const ends = o.series.map((s) => ({ s, y: y(s.values[s.values.length - 1]) }))
        .sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
      ends.forEach((e) => g.append("text").attr("class", "direct-label")
        .attr("x", w + 8).attr("y", e.y + 4).text(e.s.name));
    }

    // Crosshair + titik + tooltip
    const hover = g.append("g").style("display", "none");
    hover.append("line").attr("class", "hover-line").attr("y1", 0).attr("y2", h);
    const dots = hover.selectAll("circle").data(o.series).join("circle")
      .attr("r", 4.5).attr("fill", (s) => s.color).attr("stroke", "var(--surface)").attr("stroke-width", 2);

    g.append("rect").attr("width", w).attr("height", h).attr("fill", "transparent")
      .on("mousemove", (e) => {
        const [mx] = d3.pointer(e);
        const i = Math.max(0, Math.min(o.labels.length - 1, Math.round((mx - x(o.labels[0])) / x.step())));
        const xx = x(o.labels[i]);
        hover.style("display", null);
        hover.select("line").attr("x1", xx).attr("x2", xx);
        dots.attr("cx", xx).attr("cy", (s) => y(s.values[i]));
        showTip(e, tipHtml(o.tipTitle ? o.tipTitle(i) : o.labels[i],
          o.series.map((s) => [s.name, s.tipValues ? s.tipValues[i] : F.int(s.values[i]), s.color])));
      })
      .on("mouseleave", () => { hover.style("display", "none"); hideTip(); });
  }

  /* ------------------------------------------------------------------
     C.hbar(el, opts)
     opts.data   : [{label, value, color, active}]
     opts.target / opts.avg : garis vertikal acuan (opsional)
     opts.xMin   : nilai awal sumbu (default 0)
     ------------------------------------------------------------------ */
  function hbar(el, o) {
    const labelW = o.labelWidth || 120;
    const m = { top: o.refLabels ? 22 : 6, right: 64, bottom: o.axis ? 22 : 6, left: labelW };
    const { g, w, h, svg } = frame(el, m);
    svg.attr("aria-label", o.ariaLabel || "Grafik batang horizontal");
    const y = d3.scaleBand().domain(o.data.map((d) => d.label)).range([0, h]).padding(0.28);
    const maxV = d3.max([d3.max(o.data, (d) => d.value), o.target || 0, o.avg || 0]);
    const x = d3.scaleLinear().domain([o.xMin || 0, maxV * 1.02]).range([0, w]);
    if (o.xMin == null) x.nice(4);

    if (o.axis) {
      g.append("g").attr("class", "gridline").attr("transform", `translate(0,${h})`)
        .call(d3.axisBottom(x).ticks(4).tickSize(-h).tickFormat(""));
      g.append("g").attr("class", "axis no-line").attr("transform", `translate(0,${h})`)
        .call(d3.axisBottom(x).ticks(4).tickSize(0).tickPadding(6).tickFormat(o.axisFmt || F.axis));
    }
    // Label kategori di kiri
    g.selectAll(".ylab").data(o.data).join("text")
      .attr("class", "direct-label muted").attr("x", -10)
      .attr("y", (d) => y(d.label) + y.bandwidth() / 2 + 4).attr("text-anchor", "end")
      .text((d) => d.label);

    if (o.dots) {
      // Plot titik (lollipop): dipakai bila sumbu tidak mulai dari 0,
      // karena panjang batang dari titik non-nol akan menyesatkan.
      g.selectAll(".stem").data(o.data).join("line")
        .attr("x1", 0).attr("x2", (d) => x(d.value))
        .attr("y1", (d) => y(d.label) + y.bandwidth() / 2).attr("y2", (d) => y(d.label) + y.bandwidth() / 2)
        .attr("stroke", "var(--grid)").attr("stroke-width", 2);
      g.selectAll(".dot").data(o.data).join("circle")
        .attr("class", (d) => "bar" + (d.active === false ? " dim" : ""))
        .attr("cx", (d) => x(d.value)).attr("cy", (d) => y(d.label) + y.bandwidth() / 2).attr("r", 6)
        .attr("fill", (d) => d.color || o.color || "var(--s1)")
        .attr("stroke", "var(--surface)").attr("stroke-width", 2);
    } else {
      g.selectAll(".bar").data(o.data).join("path")
        .attr("class", (d) => "bar" + (d.active === false ? " dim" : ""))
        .attr("fill", (d) => d.color || o.color || "var(--s1)")
        .attr("d", (d) => roundedRight(0, y(d.label), Math.max(0, x(d.value)), y.bandwidth(), 4));
    }

    // Nilai di ujung batang / titik
    g.selectAll(".vlab").data(o.data).join("text")
      .attr("class", "direct-label")
      .attr("x", (d) => x(d.value) + (o.dots ? 11 : 6)).attr("y", (d) => y(d.label) + y.bandwidth() / 2 + 4)
      .text((d) => (o.valueFmt || F.short)(d.value));

    const ref = (val, label, dy) => {
      g.append("line").attr("class", "target-line").attr("x1", x(val)).attr("x2", x(val)).attr("y1", -4).attr("y2", h);
      if (o.refLabels) g.append("text").attr("class", "target-label").attr("x", x(val) - 4).attr("y", -8 + (dy || 0))
        .attr("text-anchor", "end").text(label);
    };
    if (o.target != null) ref(o.target, o.targetLabel || "Target");
    if (o.avg != null) {
      g.append("line").attr("x1", x(o.avg)).attr("x2", x(o.avg)).attr("y1", -4).attr("y2", h)
        .attr("stroke", "var(--text-3)").attr("stroke-width", 1);
      if (o.refLabels) g.append("text").attr("class", "target-label").attr("x", x(o.avg) + 4).attr("y", -8)
        .attr("text-anchor", "start").text(o.avgLabel || "Rata-rata");
    }

    g.selectAll(".hit").data(o.data).join("rect")
      .attr("x", -labelW).attr("width", w + labelW + 40)
      .attr("y", (d) => y(d.label) - (y.step() - y.bandwidth()) / 2).attr("height", y.step())
      .attr("fill", "transparent")
      .style("cursor", o.onClick ? "pointer" : "default")
      .on("mousemove", (e, d) => o.tip && showTip(e, o.tip(d)))
      .on("mouseleave", hideTip)
      .on("click", (e, d) => o.onClick && o.onClick(d));
  }

  /* ------------------------------------------------------------------
     C.stacked(el, opts)
     opts.labels : ["Jan", ...]
     opts.keys   : ["Feminine", ...]
     opts.colors : {key: hex}
     opts.rows   : [{label, Feminine: v, ...}]
     ------------------------------------------------------------------ */
  function stacked(el, o) {
    const m = { top: 12, right: 8, bottom: 24, left: 46 };
    const { g, w, h, svg } = frame(el, m);
    svg.attr("aria-label", o.ariaLabel || "Grafik batang bertumpuk");
    const series = d3.stack().keys(o.keys)(o.rows);
    const x = d3.scaleBand().domain(o.labels).range([0, w]).padding(0.28);
    const y = d3.scaleLinear().domain([0, d3.max(series.at(-1), (d) => d[1]) * 1.05]).nice(4).range([h, 0]);

    g.append("g").attr("class", "gridline").call(d3.axisLeft(y).ticks(4).tickSize(-w).tickFormat(""));
    g.append("g").attr("class", "axis no-line").call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(8).tickFormat(F.axis));
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).tickSize(0).tickPadding(6));

    const gap = 1; // celah 2px antar segmen (1px tiap sisi)
    series.forEach((s, si) => {
      const top = si === series.length - 1;
      g.selectAll(null).data(s).join("path")
        .attr("class", (d, i) => "bar" + (o.activeIndex != null && o.activeIndex !== i ? " dim" : ""))
        .attr("fill", o.colors[s.key])
        .attr("d", (d) => {
          const y0 = y(d[0]) - (si ? gap : 0), y1 = y(d[1]) + (top ? 0 : gap);
          const bx = x(d.data.label), bw = x.bandwidth();
          return top ? roundedTop(bx, y1, bw, y0 - y1, 4) : `M${bx},${y1}H${bx + bw}V${y0}H${bx}Z`;
        });
    });
    g.selectAll(".hit").data(o.rows).join("rect")
      .attr("x", (d) => x(d.label) - (x.step() - x.bandwidth()) / 2).attr("width", x.step())
      .attr("y", 0).attr("height", h).attr("fill", "transparent")
      .on("mousemove", (e, d) => {
        const total = U.sum(o.keys.map((k) => d[k]));
        showTip(e, tipHtml(o.tipTitle ? o.tipTitle(d) : d.label,
          o.keys.slice().reverse().map((k) => [o.keyLabel ? o.keyLabel(k) : k, `${F.usdShort(d[k])} · ${F.pct(d[k] / total * 100, 1)}`, o.colors[k]])
            .concat([["Total", F.usdShort(total)]])));
      })
      .on("mouseleave", hideTip);
  }

  /* ------------------------------------------------------------------
     C.heatmap(el, opts)
     opts.rows   : label baris (sub-kategori)
     opts.cols   : label kolom (bulan)
     opts.values : matriks [baris][kolom]
     opts.tip(r, c, v)
     ------------------------------------------------------------------ */
  function heatmap(el, o) {
    const node = typeof el === "string" ? document.querySelector(el) : el;
    const cell = 22;
    node.style.height = (o.rows.length * cell + 40) + "px";
    const m = { top: 6, right: 8, bottom: 26, left: o.labelWidth || 220 };
    const { g, w, h, svg } = frame(node, m);
    svg.attr("aria-label", o.ariaLabel || "Peta panas");
    const x = d3.scaleBand().domain(o.cols).range([0, w]).padding(0.06);
    const y = d3.scaleBand().domain(o.rows).range([0, h]).padding(0.08);
    const flat = o.values.flat();
    const color = d3.scaleSequential().domain(d3.extent(flat))
      .interpolator(d3.interpolateRgbBasis(["#eef5fe", "#9dc8f7", "#338ced", "#1757ac", "#0e3d7e"]));
    o.colorScale && o.colorScale(color);

    g.append("g").attr("class", "axis no-line").attr("transform", `translate(0,${h})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(8));
    g.selectAll(".rlab").data(o.rows).join("text").attr("class", "direct-label muted")
      .attr("x", -10).attr("y", (d) => y(d) + y.bandwidth() / 2 + 4).attr("text-anchor", "end")
      .text((d) => d);

    o.values.forEach((row, ri) => {
      g.selectAll(null).data(row).join("rect")
        .attr("x", (_, ci) => x(o.cols[ci])).attr("y", y(o.rows[ri]))
        .attr("width", x.bandwidth()).attr("height", y.bandwidth()).attr("rx", 3)
        .attr("fill", (v) => color(v))
        .on("mousemove", (e, v) => showTip(e, o.tip(ri, row.indexOf(v), v)))
        .on("mouseleave", hideTip);
    });
  }

  /* ------------------------------------------------------------------
     C.spark(values, opts) -> string SVG kecil untuk sel tabel
     ------------------------------------------------------------------ */
  function spark(values, o = {}) {
    const w = o.w || 96, h = o.h || 26, pad = 2;
    const x = d3.scaleLinear().domain([0, values.length - 1]).range([pad, w - pad]);
    const y = d3.scaleLinear().domain(d3.extent(values)).range([h - pad, pad]);
    if (o.bars) {
      const bw = (w - pad * 2) / values.length - 1.5;
      const yb = d3.scaleLinear().domain([0, d3.max(values)]).range([h - pad, pad]);
      const rects = values.map((v, i) =>
        `<rect x="${(pad + i * (bw + 1.5)).toFixed(1)}" y="${yb(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(h - pad - yb(v)).toFixed(1)}" rx="1" fill="${o.color || "#257de0"}" ${o.hi === i ? "" : 'opacity="0.55"'}/>`).join("");
      return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true">${rects}</svg>`;
    }
    const path = d3.line().x((_, i) => x(i)).y((v) => y(v))(values);
    return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"><path d="${path}" fill="none" stroke="${o.color || "#257de0"}" stroke-width="1.6"/></svg>`;
  }

  window.C = { barTarget, lines, hbar, stacked, heatmap, spark };
})();
