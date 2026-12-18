# SIP-HAN — Sistem Informasi Persuratan Pertahanan

Menu: SIAP-GAS-HAN dan **Buat Surat** (Nota Dinas / Surat, pratinjau A4,
cetak/simpan PDF). Lampiran bisa dipilih; tiap lampiran halaman baru,
satu lampiran berjudul "Lampiran", banyak lampiran "Lampiran I, II, III, IV"
dan seterusnya, tiap lampiran judul + isi sendiri, bisa tambah/hapus.
Jenis tiap lampiran bisa dipilih: Daftar bernombor, Susunan Personel
(tabel No/Nama/Pangkat-NRP/Jabatan/Keterangan), Nama-Nama
(No/Nama/Jabatan/Instansi), Jadwal Kegiatan
(No/Hari-Tanggal/Jam/Kegiatan/Tempat), Rincian Anggaran
(No/Uraian/Volume/Harga Satuan/Jumlah), dan Ketikan Bebas paragraf.
Kolom tabel diketik per baris dipisah tanda `|`.
Penanda tangan otomatis sama di surat dan semua halaman lampiran:
ubah jabatan/nama/pangkat sekali, semua blok tanda tangan ikut berubah,
termasuk lampiran baru. Ada pilihan cepat Dikson Trisedyo a.n. Karo
Infohan, dan ketik manual tetap bisa.

## Simpan Draft ke Google Spreadsheet

Tombol **Simpan Draft** di Buat Surat menyimpan draf (termasuk semua
lampiran) ke spreadsheet **Database SIP-HAN** tab `DrafSurat`.
Sesudah tersimpan sekali, editan tersimpan otomatis (autosave).
Daftar draft tersimpan bisa dibuka lagi; di perangkat lain, buka dengan
**kode draf** yang tampil sesudah menyimpan.

### Langkah deploy backend (sekali saja)

1. Buka https://script.google.com, buat proyek baru "SIP-HAN".
2. Tempel isi `apps-script-sip-han.gs` menggantikan `Code.gs`.
3. Jalankan fungsi `setupSipHan()` sekali, setujui izinnya. Fungsi ini
   membuat spreadsheet **Database SIP-HAN** + tab `DrafSurat`
   (atau isi `SPREADSHEET_ID` di kode bila spreadsheet sudah ada).
4. **Deploy → New deployment → Web app**: Execute as **Me**,
   Who has access **Anyone**. Salin URL yang berakhir `/exec`.
5. Di `buat-surat.html`, isi `var SIP_HAN_API_URL="...";` dengan URL itu,
   lalu unggah `buat-surat.html` ke repo `sip-han/SIP-HAN`.
6. Uji: tekan Simpan Draft, catat kode draf, buka di perangkat/browser
   lain, masukkan kode draf, tekan Buka Draft.

### Batas keamanan (jujur)

- Tidak ada login pengguna. Pemilik draf dikenali dari **kode perangkat
  acak** yang tersimpan di browser; daftar draft hanya menampilkan draf
  perangkat itu. Ganti browser/perangkat = daftar kosong, tetapi draf
  tetap bisa dibuka dengan kode draf.
- **Kode draf adalah kunci**: siapa pun yang memegang kode draf dapat
  membuka dan menghapus draf itu. Jangan bagikan kode draf surat rahasia.
- Isi draf tersimpan apa adanya di Google Spreadsheet pemilik akun yang
  men-deploy backend. Untuk surat sangat rahasia, pertimbangkan tidak
  memakai Simpan Draft.
- Maksimal 100 draf per perangkat, 20 lampiran per surat.

### Blok paraf bisa digeser

Centang **Tampilkan blok paraf**, lalu seret blok paraf langsung di
pratinjau surat (klik dua kali untuk mengembalikan ke posisi awal).
Geseran memakai transform sehingga halaman/cetakan tidak terganggu,
dan posisinya tersimpan di draf browser serta ikut Simpan Draft ke
Google Spreadsheet (`parafGeser`). Backend perlu dideploy ulang versi
baru agar posisi paraf tidak terbuang saat disimpan ke spreadsheet.
