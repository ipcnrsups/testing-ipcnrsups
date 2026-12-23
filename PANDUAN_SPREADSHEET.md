# Panduan Menghubungkan Project ke Spreadsheet

Dokumen ini menjelaskan cara menghubungkan aplikasi ini ke Google Spreadsheet milik Anda.

## 1. Siapkan Spreadsheet

1. Buka Google Spreadsheet milik Anda.
2. Buat sheet untuk data, misalnya bernama `Data`.
3. Isi baris pertama dengan nama kolom/header.
4. Pastikan setiap header unik dan tidak kosong.
5. Jangan menggabungkan (merge) sel pada baris header.

Contoh:

| Nama | Status | Catatan |
|---|---|---|
| Budi | Aktif | Contoh |

Catatan: aplikasi membaca baris pertama sebagai header dan baris berikutnya sebagai data.

## 2. Buat Backend Google Apps Script

1. Di spreadsheet, buka **Extensions > Apps Script**.
2. Hapus contoh kode yang ada.
3. Salin seluruh isi file `apps-script/Code.gs` ke editor Apps Script.
4. Buka **Project Settings**.
5. Centang **Show "appsscript.json" manifest file in editor**.
6. Buka `appsscript.json`, lalu gantikan isinya dengan file `apps-script/appsscript.json` dari project ini.

## 3. Simpan Konfigurasi Aman

Di Apps Script, buka **Project Settings > Script Properties**, lalu tambahkan:

| Property | Nilai |
|---|---|
| `SPREADSHEET_ID` | ID spreadsheet dari URL |
| `SHEET_NAME` | Nama sheet, misalnya `Data` |
| `APP_PASSWORD` | Password kuat minimal 12 karakter |
| `AUTH_VERSION` | `1` |

Cara mengambil `SPREADSHEET_ID`:

`https://docs.google.com/spreadsheets/d/ID_SPREADSHEET/edit`

Gunakan bagian `ID_SPREADSHEET` saja.

Password tidak boleh ditulis di `app.js`, `index.html`, atau file lain yang dikirim ke browser. Password disimpan hanya pada Script Properties.

## 4. Deploy Web App

1. Di Apps Script, klik **Deploy > New deployment**.
2. Pilih tipe **Web app**.
3. Isi:
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Klik **Deploy** dan izinkan akses.
5. Salin URL Web App yang berakhiran `/exec`.

Deploy sebagai **Anyone** diperlukan agar aplikasi statis dapat memanggil backend. Keamanan login tetap dijaga oleh password aplikasi, bukan oleh URL.

## 5. Sambungkan Project

1. Buka `app.js`.
2. Temukan:

   ```js
   const API_URL = "PASTE_APPS_SCRIPT_WEB_APP_URL_HERE";
   ```

3. Ganti dengan URL `/exec` hasil deployment.
4. Simpan file.

Contoh:

```js
const API_URL = "https://script.google.com/macros/s/CONTOH_ID/exec";
```

Jangan menambahkan password ke `app.js`.

## 6. Jalankan Project

Untuk pengembangan, buka project melalui VS Code Live Server atau server statis lainnya. Jangan membuka `index.html` langsung dengan `file://` karena browser dapat memblokir permintaan ke Apps Script.

Untuk produksi, unggah seluruh file project ke hosting HTTPS:

- `index.html`
- `styles.css`
- `app.js`

Gunakan hosting HTTPS. Jangan gunakan HTTP untuk aplikasi produksi.

## 7. Cara Menggunakan

1. Buka aplikasi.
2. Masukkan `APP_PASSWORD`.
3. Gunakan **Tambah Data** untuk menambahkan baris.
4. Gunakan **Ubah** untuk memperbarui baris.
5. Gunakan **Hapus** untuk menghapus baris.
6. Gunakan pencarian untuk menyaring data.
7. Gunakan **Keluar** untuk menghapus sesi dari browser dan backend.

## 8. Langkah Keamanan

Backend sudah menerapkan:

- Password disimpan di Script Properties, bukan di browser.
- Sesi acak dengan masa aktif 6 jam.
- Token sesi disimpan di `sessionStorage`, bukan `localStorage`.
- LockService mencegah perubahan bersamaan.
- Nilai yang tampak seperti formula diprefiks apostrof untuk mencegah formula injection.
- Frontend membuat elemen tabel dengan `textContent`, bukan menyisipkan HTML mentah.
- Content Security Policy membatasi sumber skrip dan koneksi.

Untuk keamanan tambahan:

- Gunakan password acak minimal 20 karakter.
- Jangan membagikan URL Web App atau password kepada orang yang tidak berwenang.
- Gunakan hosting HTTPS.
- Batasi akses ke akun Google pemilik spreadsheet.
- Jika password diganti, naikkan nilai `AUTH_VERSION` agar sesi lama menjadi tidak berlaku.
- Periksa **Executions** di Apps Script bila ada aktivitas mencurigakan.

## 9. Batasan Keamanan

Tidak ada aplikasi berbasis browser yang dapat menjamin keamanan mutlak. Karena backend Web App diakses sebagai **Anyone**, siapa pun dapat mengirim permintaan ke URL backend. Password yang kuat dan token sesi tetap menjadi pengaman utama. Untuk kebutuhan organisasi dengan kontrol identitas yang lebih ketat, gunakan backend dengan autentikasi Google OAuth atau layanan server yang memiliki firewall, rate limit, dan audit log.
