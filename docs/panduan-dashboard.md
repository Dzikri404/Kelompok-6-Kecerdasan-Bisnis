# Panduan Dashboard

## Cara membuka

- **Paling mudah:** klik dua kali `index.html`. Butuh internet karena D3.js dimuat dari CDN jsDelivr.
- **Server lokal (opsional):** dari folder repo jalankan `python -m http.server 8000`, lalu buka http://localhost:8000.
- **GitHub Pages:** Settings → Pages → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.
  Dashboard muncul di `https://<username>.github.io/Kelompok-6-Kecerdasan-Bisnis/`.

## Tata letak

```
┌ Bilah atas: logo · tab (Ringkasan, Tren Bulanan, Kategori & Retur, Kota Pelanggan, Target KPI, Tentang Data) ┐
├ Judul halaman · filter Periode · filter Kategori · Atur ulang                                                 ┤
├ Konten tab                                                                                                    ┤
└ Footer: sumber data                                                                                           ┘
```

## Isi tiap tab

| Tab | Isi | Menjawab |
|---|---|---|
| **Ringkasan** | 5 ubin KPI (nilai, lencana perubahan, status target) · Net Sales per bulan + garis target · Penggerak penjualan (indeks) · Net Sales per kategori · Tabel sub-kategori yang bisa diurutkan, dengan baris wawasan · Pelacakan target (Tercapai / Mendekati / Belum) · 3 kartu jawaban P1–P3 | P1, P2, P3 |
| **Tren Bulanan** | Garis indeks Net Sales, Invoice, Unit, AOV · 5 grafik mini KPI dengan target · Tabel korelasi pendorong · Tabel bulanan (sel hijau = target tercapai) | P2 |
| **Kategori & Retur** | Plot titik Return Line Rate 26 sub-kategori + garis target dan rata-rata · Batang bertumpuk Net Sales per kategori per bulan · Peta panas retur sub-kategori × bulan | P3 |
| **Kota Pelanggan** | 10 kota teratas (kota bertoko vs kota lain) · Konsentrasi penjualan · Tabel 110 kota dengan pencarian | P1 |
| **Target KPI** | Kartu target per KPI · Grid pencapaian 5 KPI × 12 bulan · Penjelasan metode M3 | T1–T3 |
| **Tentang Data** | Skenario, filter data, persona, batasan, kamus KPI | — |

## Interaksi

- **Filter Periode:** semua bulan atau satu bulan. Semua ubin, grafik, dan tabel ikut berubah.
- **Filter Kategori:** Feminine, Masculine, Children. Jumlah Invoice dan AOV tampil "—" karena tidak tersedia per kategori.
- **Klik batang bulan** (Net Sales per bulan, grafik mini) untuk memfilter bulan itu; klik lagi untuk kembali ke semua bulan.
- **Klik batang kategori** untuk memfilter kategori.
- **Klik judul kolom tabel** untuk mengurutkan naik/turun.
- **Klik baris sub-kategori** untuk membuka wawasan otomatis.
- **Arahkan kursor** ke grafik untuk tooltip berisi nilai asli.
- Alamat tab tersimpan di URL (`#tren`, `#kota`, dst.), jadi tautan bisa dibagikan langsung ke tab tertentu.

## Arti lencana dan status

| Elemen | Arti |
|---|---|
| ▲/▼ hijau | KPI membaik (Net Sales naik, atau retur turun) |
| ▲/▼ merah | KPI memburuk |
| "S2 vs S1" | Saat semua bulan dipilih: Jul–Des dibanding Jan–Jun (tidak ada data 2023 untuk pembanding tahunan) |
| "vs Nov" dst. | Saat satu bulan dipilih: dibanding bulan sebelumnya |
| ✓ Tercapai | Nilai memenuhi target |
| ≈ Mendekati | Belum tercapai, selisih ≤ 10% dari target (ambang pilihan tim dashboard) |
| ✕ Belum tercapai | Selisih > 10% dari target |

## Struktur kode

| File | Tanggung jawab |
|---|---|
| `js/utils.js` | Format angka Indonesia, metadata 5 KPI, label kategori, statistik, status target, tooltip |
| `js/charts.js` | Komponen grafik D3: batang + target, garis, batang horizontal / plot titik, bertumpuk, peta panas, sparkline |
| `js/table.js` | Tabel yang bisa diurutkan dan punya baris wawasan |
| `js/app.js` | State filter dan tab, perhitungan KPI, render tiap tab, wawasan otomatis |
| `css/style.css` | Token warna, tata letak kartu, ubin KPI, tabel, responsif, cetak |

Untuk mengganti warna tema cukup ubah variabel di bagian 1 `css/style.css` (`--accent`, `--s1` … `--s4`).

## Pembagian tugas yang disarankan

| Anggota | Bagian |
|---|---|
| Ayash (BA/Ketua) | Isi `docs/kamus-kpi.md`, teks wawasan di `renderInsights()` (`js/app.js`) |
| Adelia (Data Engineer) | `etl/`, `data/`, `docs/kamus-data.md` |
| Fatika (Dashboard Developer) | `index.html`, `js/` |
| Tresia (UX) | `css/style.css`, uji kegunaan memakai tabel interaksi di atas |
