"""
02_bangun_data_dashboard.py
---------------------------------------------------------------
Langkah ETL ke-2: mengubah 3 file agregat bersih di folder data/
menjadi satu file data siap pakai untuk dashboard D3.js.

Input  (hasil langkah 1 / data yang sudah dibersihkan):
    data/agg_bulan.csv          -> ringkasan per bulan
    data/agg_bulan_kota.csv     -> ringkasan per bulan x kota pelanggan
    data/agg_bulan_produk.csv   -> ringkasan per bulan x kategori x sub-kategori

Output:
    data/dashboard_data.json    -> data untuk dibaca ulang / dicek
    data/dashboard_data.js      -> data yang sama, dibungkus sebagai
                                   `window.DASHBOARD_DATA = {...}` supaya
                                   index.html bisa dibuka langsung (file://)
                                   tanpa server lokal.

Script ini juga menghitung baseline dan target KPI dengan metode M3
(persentil historis) persis seperti dokumen Tugas 1 bagian C3:
    baseline = rata-rata 12 nilai bulanan 2024
    target   = P75 dari 12 nilai bulanan (KPI makin tinggi makin baik)
    target Return Line Rate = nilai terendah antar sub-kategori 2024

Hanya memakai pustaka standar Python (tidak perlu pip install).
Jalankan dari folder utama repo:
    python etl/02_bangun_data_dashboard.py
"""

import csv
import json
import math
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
              "Agustus", "September", "Oktober", "November", "Desember"]
SINGKAT_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu",
                 "Sep", "Okt", "Nov", "Des"]


def baca_csv(nama):
    with open(DATA / nama, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def persentil(nilai, p):
    """Persentil dengan interpolasi linear (sama dengan Excel PERCENTILE.INC,
    numpy.percentile, dan pandas.quantile)."""
    urut = sorted(nilai)
    posisi = (len(urut) - 1) * p
    bawah = math.floor(posisi)
    atas = math.ceil(posisi)
    if bawah == atas:
        return urut[int(posisi)]
    return urut[bawah] + (urut[atas] - urut[bawah]) * (posisi - bawah)


def bulatkan(x, digit=2):
    """Pembulatan setengah ke atas (bukan pembulatan bankir bawaan Python)."""
    faktor = 10 ** digit
    return math.floor(x * faktor + 0.5) / faktor


def bangun_bulan():
    hasil = []
    for r in baca_csv("agg_bulan.csv"):
        no = int(r["bulan_no"])
        kotor = float(r["penjualan_kotor"])
        invoice = int(r["jumlah_invoice"])
        sale = int(r["baris_sale"])
        ret = int(r["baris_return"])
        hasil.append({
            "no": no,
            "bulan": SINGKAT_BULAN[no - 1],
            "nama": NAMA_BULAN[no - 1],
            "net_sales": float(r["net_sales"]),
            "penjualan_kotor": kotor,
            "nilai_retur": float(r["nilai_retur"]),
            "invoice": invoice,
            "unit": int(r["unit_terjual"]),
            "baris_sale": sale,
            "baris_return": ret,
            # AOV = Σ Line Total (Sale) / COUNT DISTINCT Invoice ID (Sale)
            "aov": kotor / invoice if invoice else 0,
            # Return Line Rate = baris Return / baris Sale x 100
            "rlr": ret / sale * 100 if sale else 0,
        })
    hasil.sort(key=lambda x: x["no"])
    return hasil


def bangun_kota():
    kota = {}
    for r in baca_csv("agg_bulan_kota.csv"):
        i = int(r["bulan_no"]) - 1
        k = kota.setdefault(r["kota"], {
            "kota": r["kota"],
            "net_sales": [0.0] * 12,
            "penjualan_kotor": [0.0] * 12,
            "invoice": [0] * 12,
            "unit": [0] * 12,
        })
        k["net_sales"][i] += float(r["net_sales"])
        k["penjualan_kotor"][i] += float(r["penjualan_kotor"])
        k["invoice"][i] += int(r["jumlah_invoice"])
        k["unit"][i] += int(r["unit_terjual"])
    daftar = list(kota.values())
    daftar.sort(key=lambda k: -sum(k["net_sales"]))
    for k in daftar:
        k["net_sales"] = [bulatkan(v) for v in k["net_sales"]]
        k["penjualan_kotor"] = [bulatkan(v) for v in k["penjualan_kotor"]]
    return daftar


def bangun_produk():
    produk = {}
    for r in baca_csv("agg_bulan_produk.csv"):
        i = int(r["bulan_no"]) - 1
        kunci = (r["kategori"], r["sub_kategori"])
        p = produk.setdefault(kunci, {
            "kategori": r["kategori"],
            "sub_kategori": r["sub_kategori"],
            "net_sales": [0.0] * 12,
            "unit": [0] * 12,
            "baris_sale": [0] * 12,
            "baris_return": [0] * 12,
        })
        p["net_sales"][i] += float(r["net_sales"])
        p["unit"][i] += int(r["unit_terjual"])
        p["baris_sale"][i] += int(r["baris_sale"])
        p["baris_return"][i] += int(r["baris_return"])
    daftar = list(produk.values())
    daftar.sort(key=lambda p: (p["kategori"], -sum(p["net_sales"])))
    for p in daftar:
        p["net_sales"] = [bulatkan(v) for v in p["net_sales"]]
    return daftar


def hitung_target(bulan, produk):
    def kpi(kunci):
        nilai = [b[kunci] for b in bulan]
        return {
            "baseline": sum(nilai) / len(nilai),
            "median": persentil(nilai, 0.5),
            "p75": persentil(nilai, 0.75),
            "min": min(nilai),
            "max": max(nilai),
        }

    rlr_sub = []
    for p in produk:
        s, r = sum(p["baris_sale"]), sum(p["baris_return"])
        rlr_sub.append((r / s * 100, p["sub_kategori"], p["kategori"]))
    rlr_sub.sort()
    terendah = rlr_sub[0]

    ns, inv, unit, aov, rlr = (kpi(k) for k in
                               ["net_sales", "invoice", "unit", "aov", "rlr"])
    return {
        "net_sales": {**ns, "target": bulatkan(ns["p75"]), "arah": "naik",
                      "metode": "M3 - P75 dari 12 nilai bulanan 2024"},
        "invoice": {**inv, "target": math.floor(inv["p75"] + 0.5), "arah": "naik",
                    "metode": "M3 - P75 dari 12 nilai bulanan 2024"},
        "unit": {**unit, "target": math.floor(unit["p75"] + 0.5), "arah": "naik",
                 "metode": "M3 - P75 dari 12 nilai bulanan 2024"},
        "aov": {**aov, "target": bulatkan(aov["p75"]), "arah": "naik",
                "metode": "M3 - P75 dari 12 nilai bulanan 2024"},
        "rlr": {**rlr, "target": bulatkan(terendah[0]), "arah": "turun",
                "metode": f"M3 - Return Line Rate terendah antar sub-kategori 2024 "
                          f"({terendah[2]} {terendah[1]})"},
    }


def main():
    bulan = bangun_bulan()
    kota = bangun_kota()
    produk = bangun_produk()

    # Uji konsistensi: total Net Sales harus sama di ketiga file.
    total_bulan = sum(b["net_sales"] for b in bulan)
    total_kota = sum(sum(k["net_sales"]) for k in kota)
    total_produk = sum(sum(p["net_sales"]) for p in produk)
    for nama, total in [("kota", total_kota), ("produk", total_produk)]:
        selisih = abs(total - total_bulan)
        status = "OK" if selisih < 1 else "PERIKSA"
        print(f"[cek] total net sales bulan vs {nama}: selisih {selisih:.2f} -> {status}")

    data = {
        "meta": {
            "judul": "Dashboard Penjualan AuraMode 2024",
            "organisasi": "AuraMode Global Retail (fiktif, asumsi skenario)",
            "dataset": "Global Fashion Retail Sales (Kaggle, ricgomes, CC BY 4.0)",
            "periode": "1 Januari - 31 Desember 2024",
            "tahun": 2024,
            "mata_uang": "USD",
            "cakupan": "Transaksi USD, pelanggan di Amerika Serikat (110 kota)",
            "dibuat": date.today().isoformat(),
        },
        "target": hitung_target(bulan, produk),
        "bulan": bulan,
        "kota": kota,
        "produk": produk,
    }

    teks = json.dumps(data, ensure_ascii=False, indent=1)
    (DATA / "dashboard_data.json").write_text(teks, encoding="utf-8")
    (DATA / "dashboard_data.js").write_text(
        "// File ini DIBUAT OTOMATIS oleh etl/02_bangun_data_dashboard.py.\n"
        "// Jangan diedit manual; jalankan ulang script ETL bila data berubah.\n"
        f"window.DASHBOARD_DATA = {teks};\n", encoding="utf-8")

    t = data["target"]
    print(f"[ok] {len(bulan)} bulan, {len(kota)} kota, {len(produk)} sub-kategori")
    print(f"[ok] total net sales: {total_bulan:,.2f}")
    for k, v in t.items():
        print(f"[target] {k:9s} baseline={v['baseline']:,.2f}  target={v['target']:,}")


if __name__ == "__main__":
    main()
