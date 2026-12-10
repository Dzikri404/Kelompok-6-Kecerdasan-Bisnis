# Kamus KPI dan Matriks Keterlacakan

Ringkasan dari dokumen Tugas 1 (Fase 1 Business Understanding dan Fase 2 KPI & Metric Definition).
Semua angka dari transaksi 2024, mata uang USD, pelanggan di Amerika Serikat.

## Tujuan strategis (SMART)

| Kode | Tujuan | Baseline → target | Batas waktu |
|---|---|---|---|
| T1 | Memantau dan meningkatkan penjualan bersih bulanan | Net Sales US$2.914.786,16 → ≥ US$3.715.169,59 per bulan | 12 bulan, dipantau bulanan |
| T2 | Menaikkan nilai rata-rata per invoice | AOV US$73,59 → ≥ US$82,44 | 12 bulan, dipantau bulanan |
| T3 | Menurunkan tingkat retur (KPI pendukung) | Return Line Rate 5,57% → ≤ 5,22% | 12 bulan, dipantau bulanan |

## Pertanyaan bisnis

| Kode | Pertanyaan | Keputusan | Ditampilkan di |
|---|---|---|---|
| P1 | Bulan, kategori, dan kota pelanggan mana yang Net Sales-nya tertinggi dan terendah? | Menentukan bulan, kategori, dan kota prioritas | Ringkasan, Kota Pelanggan |
| P2 | Apakah perubahan penjualan bulanan berjalan bersama jumlah invoice, unit, atau AOV? | Fokus menambah transaksi atau menaikkan nilai per invoice | Ringkasan, Tren Bulanan |
| P3 | Kategori atau sub-kategori mana yang Return Line Rate-nya paling tinggi? | Kategori/sub-kategori yang perlu ditinjau | Kategori & Retur |

## Kamus KPI

| No | KPI | Jenis | Rumus | Satuan | Dimensi | Target |
|---|---|---|---|---|---|---|
| 1 | Net Sales | Hasil | Σ Line Total (Sale) − Σ \|Line Total (Return)\| | USD | bulan, kategori, sub-kategori, kota | ≥ US$3.715.169,59 / bulan |
| 2 | Return Line Rate | Hasil | baris Return ÷ baris Sale × 100 | % | bulan, kategori, sub-kategori | ≤ 5,22% |
| 3 | Jumlah Invoice | Pendorong | COUNT DISTINCT Invoice ID (Sale) | invoice | bulan, kota | ≥ 51.668 / bulan |
| 4 | Unit Terjual | Pendorong | Σ Quantity (Sale) | unit | bulan, kategori, sub-kategori | ≥ 79.838 / bulan |
| 5 | AOV | Pendorong | Σ Line Total (Sale) ÷ COUNT DISTINCT Invoice ID (Sale) | USD / invoice | bulan, kota | ≥ US$82,44 |

## Penetapan target (metode M3, persentil historis)

| KPI | Baseline (rata-rata 12 bulan) | Target | Dasar | Bulan tercapai 2024 |
|---|---|---|---|---|
| Net Sales | US$2.914.786,16 | ≥ US$3.715.169,59 | P75 dari 12 nilai bulanan | Sep, Okt, Des |
| Return Line Rate | 5,57% | ≤ 5,22% | Nilai terendah antar sub-kategori (Children · Coats) | belum ada |
| Jumlah Invoice | 43.236 | ≥ 51.668 | P75 dari 12 nilai bulanan | Mar, Sep, Des |
| Unit Terjual | 66.667 | ≥ 79.838 | P75 dari 12 nilai bulanan | Mar, Sep, Des |
| AOV | US$73,59 | ≥ US$82,44 | P75 dari 12 nilai bulanan | Apr, Jun, Nov |

Target dihitung ulang otomatis oleh `etl/02_bangun_data_dashboard.py` dan disimpan di `data/dashboard_data.js` (`target`).

## Matriks keterlacakan

| KPI | Tujuan | Pertanyaan | Kolom sumber | Dapat dihitung | Mendukung tujuan | Mengarah ke tindakan |
|---|---|---|---|---|---|---|
| Net Sales | T1 | P1 | transactions.Line Total, Transaction Type, Date; customers.City; products.Category | Y | Y | Y |
| Return Line Rate | T3 | P3 | transactions.Transaction Type, Product ID; products.Category, Sub Category | Y | Y | Y |
| Jumlah Invoice | T1 | P2 | transactions.Invoice ID, Transaction Type, Date | Y | Y | Y |
| Unit Terjual | T1 | P2 | transactions.Quantity, Transaction Type, Date | Y | Y | Y |
| AOV | T2 | P2 | transactions.Line Total, Invoice ID, Transaction Type | Y | Y | Y |

## Catatan perhitungan di dashboard

- **AOV untuk periode lebih dari satu bulan** dihitung ulang dari total (Σ penjualan kotor ÷ Σ invoice), jadi nilainya
  US$71,39 untuk setahun. Angka US$73,59 di dokumen adalah rata-rata dari 12 nilai AOV bulanan. Keduanya benar, tapi
  artinya beda; dashboard memakai rata-rata bulanan sebagai baseline dan total sebagai nilai "saat ini".
- **Return Line Rate setahun** = 40.453 ÷ 727.470 = 5,56%. Angka 5,57% di dokumen adalah rata-rata 12 nilai bulanan.
- **Net Sales, invoice, dan unit** untuk "Jan–Des" dibandingkan dengan target bulanan memakai rata-rata per bulan.
- **Filter kategori** tidak berlaku untuk Jumlah Invoice dan AOV, karena satu invoice bisa berisi beberapa kategori dan
  agregat invoice tidak dipecah per kategori.
