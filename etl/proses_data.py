# Script pembersihan data Global Fashion Retail Sales (Kaggle)
# Hasil: 3 file agregat di folder data/
# Cara pakai: taruh transactions.csv, products.csv, customers.csv di folder data/raw/
# lalu jalankan: python etl/proses_data.py
# Catatan: file agregat di data/ sudah dibuat sebelumnya, script ini untuk dokumentasi proses.

import pandas as pd

# 1. Baca data (kolom pribadi seperti Name, Email, Telephone tidak dibaca)
trx = pd.read_csv("data/raw/transactions.csv",
                  usecols=["Invoice ID", "Customer ID", "Product ID", "Quantity",
                           "Date", "Line Total", "Currency", "Transaction Type"])
produk = pd.read_csv("data/raw/products.csv", usecols=["Product ID", "Category", "Sub Category"])
pelanggan = pd.read_csv("data/raw/customers.csv", usecols=["Customer ID", "City", "Country"])

# 2. Filter tahun 2024 dan mata uang USD
trx["Date"] = pd.to_datetime(trx["Date"])
trx = trx[(trx["Date"].dt.year == 2024) & (trx["Currency"] == "USD")]

# 3. Ambil pelanggan Amerika Serikat saja (cek dulu nilai Country di data)
pelanggan = pelanggan[pelanggan["Country"] == "United States"]

# 4. Gabungkan tabel
df = trx.merge(pelanggan, on="Customer ID").merge(produk, on="Product ID", how="left")
df["bulan_no"] = df["Date"].dt.month
sale = df[df["Transaction Type"] == "Sale"]
retur = df[df["Transaction Type"] == "Return"]
print("Jumlah baris setelah filter:", len(df))

# 5. Agregat per bulan
bulan = pd.DataFrame({
    "net_sales": df.groupby("bulan_no")["Line Total"].sum(),
    "penjualan_kotor": sale.groupby("bulan_no")["Line Total"].sum(),
    "nilai_retur": retur.groupby("bulan_no")["Line Total"].sum().abs(),
    "jumlah_invoice": sale.groupby("bulan_no")["Invoice ID"].nunique(),
    "unit_terjual": sale.groupby("bulan_no")["Quantity"].sum(),
    "baris_sale": sale.groupby("bulan_no").size(),
    "baris_return": retur.groupby("bulan_no").size(),
}).reset_index()
bulan.to_csv("data/agg_bulan.csv", index=False)

# 6. Agregat per bulan dan kota
kota = pd.DataFrame({
    "net_sales": df.groupby(["bulan_no", "City"])["Line Total"].sum(),
    "penjualan_kotor": sale.groupby(["bulan_no", "City"])["Line Total"].sum(),
    "jumlah_invoice": sale.groupby(["bulan_no", "City"])["Invoice ID"].nunique(),
    "unit_terjual": sale.groupby(["bulan_no", "City"])["Quantity"].sum(),
}).fillna(0).reset_index().rename(columns={"City": "kota"})
kota.to_csv("data/agg_bulan_kota.csv", index=False)

# 7. Agregat per bulan, kategori, sub-kategori
k = ["bulan_no", "Category", "Sub Category"]
prod = pd.DataFrame({
    "net_sales": df.groupby(k)["Line Total"].sum(),
    "unit_terjual": sale.groupby(k)["Quantity"].sum(),
    "baris_sale": sale.groupby(k).size(),
    "baris_return": retur.groupby(k).size(),
}).fillna(0).reset_index().rename(columns={"Category": "kategori", "Sub Category": "sub_kategori"})
prod.to_csv("data/agg_bulan_produk.csv", index=False)

print("Total Net Sales:", round(bulan["net_sales"].sum(), 2))
print("Selesai!")
