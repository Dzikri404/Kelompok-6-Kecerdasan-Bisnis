"""
01_ekstrak_bersihkan.py
---------------------------------------------------------------
Langkah ETL ke-1: dari data mentah Kaggle ke 3 file agregat bersih.

PENTING: Agregat di folder data/ sudah dibuat sebelumnya oleh tim (dan
sudah lolos uji akurasi total di Power BI). Script ini adalah versi Python
dari langkah yang sama, supaya prosesnya bisa diulang dan dijelaskan saat
code walkthrough. Script ini BELUM diuji dengan file mentah asli; nama
kolom diambil dari Data Card Kaggle. Bandingkan hasilnya dengan file di
data/ (total Net Sales harus US$34.977.433,92) sebelum dipakai.

Data mentah (unduh dari Kaggle, simpan di data/raw/, JANGAN di-commit):
    https://www.kaggle.com/datasets/ricgomes/global-fashion-retail-stores-dataset
    data/raw/transactions.csv
    data/raw/products.csv
    data/raw/customers.csv

Langkah pembersihan (sesuai Tugas 1 bagian A6 dan B3):
    1. Baca dengan encoding UTF-8 dan angka bertitik desimal (locale en-US).
    2. Buang kolom pribadi customers (Name, Email, Telephone, Date Of Birth,
       Job Title) dan kolom produk yang tidak dipakai.
    3. Buat kolom Tanggal tanpa jam dari Date.
    4. Filter: tahun 2024, Currency = USD, pelanggan dengan Country = AS.
    5. Gabungkan dengan products (Category, Sub Category) dan customers (City).
    6. Agregasi ke grain bulan, bulan x kota, bulan x kategori x sub-kategori.

Jalankan dari folder utama repo:
    pip install -r etl/requirements.txt
    python etl/01_ekstrak_bersihkan.py
"""

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data"

BULAN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
         "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

# Nilai Country untuk Amerika Serikat di customers.csv.
# Perkiraan dari Data Card; cek dengan customers["Country"].unique().
NEGARA_AS = {"United States", "USA", "Estados Unidos"}


def ekstrak():
    trx = pd.read_csv(
        RAW / "transactions.csv",
        encoding="utf-8",
        usecols=["Invoice ID", "Customer ID", "Product ID", "Quantity",
                 "Date", "Line Total", "Currency", "Transaction Type"],
    )
    produk = pd.read_csv(
        RAW / "products.csv", encoding="utf-8",
        usecols=["Product ID", "Category", "Sub Category"],
    )
    # Kolom pribadi sengaja tidak dibaca sama sekali.
    pelanggan = pd.read_csv(
        RAW / "customers.csv", encoding="utf-8",
        usecols=["Customer ID", "City", "Country"],
    )
    return trx, produk, pelanggan


def transformasi(trx, produk, pelanggan):
    trx["Date"] = pd.to_datetime(trx["Date"])
    trx["Tanggal"] = trx["Date"].dt.normalize()
    trx = trx[(trx["Date"].dt.year == 2024) & (trx["Currency"] == "USD")]

    pelanggan_as = pelanggan[pelanggan["Country"].isin(NEGARA_AS)]
    df = (trx.merge(pelanggan_as, on="Customer ID", how="inner")
             .merge(produk, on="Product ID", how="left"))
    df["bulan_no"] = df["Date"].dt.month
    df["is_sale"] = df["Transaction Type"].eq("Sale")
    df["is_return"] = df["Transaction Type"].eq("Return")
    print(f"[info] baris setelah filter: {len(df):,} "
          f"(Sale {df['is_sale'].sum():,}, Return {df['is_return'].sum():,})")
    return df


def agg_bulan(df):
    sale = df[df["is_sale"]]
    ret = df[df["is_return"]]
    g = pd.DataFrame({
        "net_sales": df.groupby("bulan_no")["Line Total"].sum(),
        "penjualan_kotor": sale.groupby("bulan_no")["Line Total"].sum(),
        "nilai_retur": ret.groupby("bulan_no")["Line Total"].sum().abs(),
        "jumlah_invoice": sale.groupby("bulan_no")["Invoice ID"].nunique(),
        "unit_terjual": sale.groupby("bulan_no")["Quantity"].sum(),
        "baris_sale": sale.groupby("bulan_no").size(),
        "baris_return": ret.groupby("bulan_no").size(),
    }).fillna(0).reset_index()
    g.insert(1, "bulan", g["bulan_no"].map(lambda m: BULAN[m - 1]))
    return g


def agg_bulan_kota(df):
    sale = df[df["is_sale"]]
    kunci = ["bulan_no", "City"]
    g = pd.DataFrame({
        "net_sales": df.groupby(kunci)["Line Total"].sum(),
        "penjualan_kotor": sale.groupby(kunci)["Line Total"].sum(),
        "jumlah_invoice": sale.groupby(kunci)["Invoice ID"].nunique(),
        "unit_terjual": sale.groupby(kunci)["Quantity"].sum(),
    }).fillna(0).reset_index().rename(columns={"City": "kota"})
    return g.sort_values(kunci[:1] + ["kota"])


def agg_bulan_produk(df):
    sale = df[df["is_sale"]]
    ret = df[df["is_return"]]
    kunci = ["bulan_no", "Category", "Sub Category"]
    g = pd.DataFrame({
        "net_sales": df.groupby(kunci)["Line Total"].sum(),
        "unit_terjual": sale.groupby(kunci)["Quantity"].sum(),
        "baris_sale": sale.groupby(kunci).size(),
        "baris_return": ret.groupby(kunci).size(),
    }).fillna(0).reset_index()
    g = g.rename(columns={"Category": "kategori", "Sub Category": "sub_kategori"})
    return g.sort_values(["bulan_no", "kategori", "sub_kategori"])


def muat(tabel, nama):
    angka = tabel.select_dtypes("number").columns
    for kolom in angka:
        if kolom in ("net_sales", "penjualan_kotor", "nilai_retur"):
            tabel[kolom] = tabel[kolom].round(2)
        elif kolom != "bulan_no":
            tabel[kolom] = tabel[kolom].astype(int)
    tabel.to_csv(OUT / nama, index=False, quoting=2)  # quoting=2: kolom teks diberi tanda kutip
    print(f"[ok] {nama}: {len(tabel):,} baris")


def main():
    trx, produk, pelanggan = ekstrak()
    df = transformasi(trx, produk, pelanggan)
    b = agg_bulan(df)
    muat(b, "agg_bulan.csv")
    muat(agg_bulan_kota(df), "agg_bulan_kota.csv")
    muat(agg_bulan_produk(df), "agg_bulan_produk.csv")
    print(f"[cek] total net sales: {b['net_sales'].sum():,.2f} "
          f"(harus 34,977,433.92 sesuai dokumen Tugas 1)")


if __name__ == "__main__":
    main()
