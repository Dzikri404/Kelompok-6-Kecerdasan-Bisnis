# Kamus Data

## File agregat bersih (`data/`)

### `agg_bulan.csv` (12 baris, grain: bulan)

| Kolom | Tipe | Arti |
|---|---|---|
| bulan_no | int | Nomor bulan 1–12 (tahun 2024) |
| bulan | teks | Singkatan bulan (Jan–Dec) |
| net_sales | desimal (USD) | Σ Line Total semua baris (retur bernilai negatif) |
| penjualan_kotor | desimal (USD) | Σ Line Total baris Sale |
| nilai_retur | desimal (USD) | \|Σ Line Total baris Return\| |
| jumlah_invoice | int | COUNT DISTINCT Invoice ID baris Sale |
| unit_terjual | int | Σ Quantity baris Sale |
| baris_sale | int | Jumlah baris Sale |
| baris_return | int | Jumlah baris Return |

### `agg_bulan_kota.csv` (1.281 baris, grain: bulan × kota pelanggan)

| Kolom | Tipe | Arti |
|---|---|---|
| bulan_no | int | Nomor bulan |
| kota | teks | customers.City (110 kota di AS) |
| net_sales, penjualan_kotor | desimal (USD) | Sama seperti di atas, per kota |
| jumlah_invoice | int | Invoice unik per kota |
| unit_terjual | int | Unit terjual per kota |

### `agg_bulan_produk.csv` (312 baris, grain: bulan × kategori × sub-kategori)

| Kolom | Tipe | Arti |
|---|---|---|
| bulan_no | int | Nomor bulan |
| kategori | teks | products.Category (Feminine, Masculine, Children) |
| sub_kategori | teks | products.Sub Category (26 kombinasi kategori × sub-kategori, 21 nama unik) |
| net_sales | desimal (USD) | Net Sales per sub-kategori |
| unit_terjual | int | Unit terjual |
| baris_sale, baris_return | int | Untuk menghitung Return Line Rate |

## File untuk dashboard

### `dashboard_data.js` / `dashboard_data.json`

Dibuat oleh `etl/02_bangun_data_dashboard.py`. Isi:

```text
{
  meta:    { judul, organisasi, dataset, periode, tahun, mata_uang, cakupan, dibuat },
  target:  { net_sales | invoice | unit | aov | rlr: { baseline, median, p75, min, max, target, arah, metode } },
  bulan:   [ { no, bulan, nama, net_sales, penjualan_kotor, nilai_retur, invoice, unit,
               baris_sale, baris_return, aov, rlr } × 12 ],
  kota:    [ { kota, net_sales[12], penjualan_kotor[12], invoice[12], unit[12] } × 110 ],
  produk:  [ { kategori, sub_kategori, net_sales[12], unit[12], baris_sale[12], baris_return[12] } × 26 ]
}
```

Array `[12]` berisi nilai Januari sampai Desember (indeks 0–11). Kota yang tidak punya transaksi di suatu bulan bernilai 0.

`.js` berisi data yang sama dengan `.json`, dibungkus `window.DASHBOARD_DATA = …` supaya `index.html` tetap jalan saat
dibuka langsung dari file (browser memblokir `fetch()` ke file lokal).

## Sumber mentah (tidak di-commit)

Kaggle: Global Fashion Retail Sales (ricgomes, CC BY 4.0)
https://www.kaggle.com/datasets/ricgomes/global-fashion-retail-stores-dataset

| File | Dipakai | Kolom yang diambil |
|---|---|---|
| transactions.csv | Ya | Invoice ID, Customer ID, Product ID, Quantity, Date, Line Total, Currency, Transaction Type |
| products.csv | Ya | Product ID, Category, Sub Category |
| customers.csv | Ya | Customer ID, City, Country (kolom pribadi dibuang) |
| stores.csv | Pembanding saja | 5 kota toko AS: New York, Los Angeles, Chicago, Houston, Phoenix |
