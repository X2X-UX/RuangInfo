# RuangInfo database

## Pilihan database

Proyek ini memakai Supabase PostgreSQL untuk artikel, kategori, sumber, profil, bacaan tersimpan, dan data newsletter. Supabase juga menyediakan autentikasi dan aturan akses per baris.

## Buat dan sambungkan database

1. Buat proyek Supabase.
2. Buka SQL Editor di proyek tersebut.
3. Jalankan [`migrations/20261129000000_initial_schema.sql`](migrations/20261129000000_initial_schema.sql).
4. Jalankan [`seed.sql`](seed.sql) untuk menambahkan lima kategori, sembilan artikel contoh, dan tautan sumbernya.
5. Jalankan [`migrations/20261130000000_article_cover_images.sql`](migrations/20261130000000_article_cover_images.sql) untuk menambahkan kolom foto sampul dan bucket Storage. Admin dapat mengunggah file JPEG, PNG, WebP, atau AVIF hingga 5 MB.
6. Salin Project URL dan publishable key dari menu Connect Supabase ke nilai `url` dan `publishableKey` di [`../supabase-config.js`](../supabase-config.js). Kunci publishable memang dapat digunakan di browser; akses data tetap dibatasi oleh kebijakan RLS.
7. Jalankan situs melalui HTTP dengan `node server.js`, lalu buka tombol akun untuk membuat akun atau masuk.

The seed uses `ON CONFLICT DO NOTHING`, so rerunning it preserves rows that already exist.
The schema migration can also be rerun safely: it recreates the named RLS policies and preserves existing table data.

## Beri akses editor

Akun baru dapat menyimpan bacaan miliknya. Agar dapat menerbitkan artikel bersama, atur `app_metadata.role` pengguna terpilih menjadi `admin` melalui Supabase Admin API di server tepercaya. Minta pengguna keluar lalu masuk kembali agar token akses diperbarui. Jangan pernah menaruh secret key atau service-role key di `supabase-config.js` maupun file browser lain. Lihat [dokumentasi resmi Admin API](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).

## Tables

- `categories`: lima kategori artikel.
- `articles`: isi, status terbit, penulis, kategori, dan metadata bacaan.
- `article_sources`: referensi HTTPS untuk setiap artikel.
- `profiles`: informasi profil yang terhubung ke akun Supabase Auth. Kata sandi dikelola Supabase Auth.
- `saved_articles`: bacaan tersimpan per akun, dilindungi RLS.
- `newsletter_subscribers`: persetujuan dan status langganan. Browser tidak mendapat akses; pengiriman harus melalui fungsi server tepercaya.

Editor adalah pengguna terautentikasi dengan klaim `app_metadata.role` tepercaya bernilai `admin`. Untuk memberi peran itu pada akunmu:

1. Buat akun dan masuk ke website sekali.
2. Di Dashboard Supabase, buka **Settings → API Keys** dan siapkan secret key baru berawalan `sb_secret_` jika belum ada.
3. Dari PowerShell di folder proyek, jalankan `\.\scripts\promote-admin.ps1`. Masukkan email akun dan secret key saat diminta. Kolom secret tidak menampilkan ketikan dan skrip tidak menyimpannya ke file.
4. Keluar lalu masuk kembali ke website agar token sesi memuat peran baru.

Jika Supabase menolak key karena terdeteksi sebagai browser, nonaktifkan key itu di Dashboard, buat secret key baru, lalu ulangi. Skrip memberi request identitas CLI yang eksplisit dan mengirim secret key hanya di header `apikey`.

Skrip lokal memanggil Supabase Auth Admin API untuk memperbarui `app_metadata`. Jalankan hanya di komputer yang kamu percaya. Jangan kirim secret key lewat chat atau menaruhnya di kode website. Supabase membatasi secret key untuk kode server/administrasi tepercaya karena aksesnya melewati RLS; lihat [panduan API keys](https://supabase.com/docs/guides/getting-started/api-keys) dan [Admin API](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).

## Fitur database

- Halaman utama dan artikel mengambil konten terbit serta sumber dari Supabase jika sudah dikonfigurasi.
- Supabase Auth menyediakan akun email/kata sandi. Bacaan tersimpan disinkronkan per akun dan tetap dilindungi RLS.
- Admin dapat menyimpan artikel bersama sebagai terbit atau draf melalui editor.
- Foto sampul diunggah ke bucket publik `ruanginfo-covers`; hanya admin terautentikasi yang dapat menambah atau mengubah file.
- Tanpa kredensial proyek, situs tetap berfungsi dengan penyimpanan lokal browser.
- Tabel newsletter disiapkan untuk endpoint server tepercaya. Formulir saat ini belum menyimpan alamat atau mengirim email.

Kode situs dan migrasi sudah disiapkan. Proyek Supabase hosted belum tersambung karena Project URL dan publishable key belum tersedia di workspace ini. Client browser Supabase menggunakan URL proyek dan publishable key; hak akses data tetap ditentukan oleh RLS. Lihat [dokumentasi API keys Supabase](https://supabase.com/docs/guides/getting-started/api-keys) dan [dokumentasi RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
