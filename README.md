# RuangInfo

Portal informasi dengan halaman artikel, daftar isi, referensi, editor konten, dan dukungan PWA.

## Menjalankan website

Service worker dan pemasangan PWA memerlukan origin HTTP. Node.js sudah cukup; dari folder proyek, jalankan:

```sh
node server.js
```

Buka `http://127.0.0.1:8000`. Di PowerShell, ubah port dengan `$env:PORT = "8080"`, lalu jalankan `node server.js`.

## Fitur yang tersedia

- Kategori, pencarian, pengurutan, bacaan tersimpan, serta tema terang dan gelap.
- Halaman artikel dengan URL unik, daftar isi, sumber, dan artikel terkait.
- Editor artikel lokal atau editor bersama untuk admin: membuat, mengubah, menghapus, mengimpor, mengekspor, mempratinjau artikel, serta mengunggah foto sampul.
- Manifest instalasi dan service worker untuk cache shell situs saat offline.
- Database PostgreSQL Supabase untuk artikel, kategori, sumber, akun, dan bacaan tersimpan tersedia di folder `supabase/`.

Tanpa konfigurasi proyek, artikel, editor, tema, dan bacaan tersimpan memakai `localStorage`. Setelah konfigurasi Supabase diisi, artikel publik, login, bookmark akun, dan editor admin menggunakan database bersama. Form newsletter belum mengirim email karena memerlukan endpoint server dan penyedia email.

Lihat [`supabase/README.md`](supabase/README.md) untuk menerapkan skema, memuat artikel awal, dan menyambungkan proyek.

## Keamanan

- Halaman membatasi sumber skrip, koneksi, font, dan gambar melalui Content Security Policy; gaya inline tidak diizinkan.
- Header server menolak framing dan mengisolasi konteks jendela; `frame-guard.js` memberi perlindungan clickjacking tambahan pada hosting statis yang tidak menyediakan header keamanan.
- Kebijakan RLS Supabase membatasi draf serta perubahan konten kepada akun dengan `app_metadata.role = admin`; bookmark hanya dapat diakses pemiliknya.
- Bucket sampul dapat dibaca publik untuk menampilkan gambar, sedangkan upload dan perubahan hanya diizinkan untuk admin.
- URL sampul divalidasi agar hanya berasal dari bucket sampul proyek. Upload memeriksa ukuran dan signature berkas, dan impor artikel dibatasi ukuran serta jumlahnya.
- `supabase-config.js` hanya berisi publishable key. Secret key hanya digunakan lewat skrip PowerShell lokal dan tidak boleh dimasukkan ke website atau Git.
- Server preview hanya mendengarkan `127.0.0.1` dan mengirim header keamanan dasar. Gunakan HTTPS saat menerbitkan situs.
