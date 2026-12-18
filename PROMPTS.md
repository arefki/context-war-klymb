# AI Usage Log — Klymb Vibe Code Hackathon

## Problem statement yang dipilih
- Pilihan: **Problem 1 — Context War**: "Which five records, or fewer, prove whether a student qualifies?"
- Alasan (product judgment): Dari tiga problem, ini satu-satunya dengan kontrak output yang persis (`POST /api/context-war` → `decision` + maksimal lima `evidence` ID) dan rumus skor bukti yang terbuka (40 poin keputusan + sampai 60 poin bukti, F1 atas ID). Artinya kualitas bisa diukur sendiri sebelum submit dengan test suite buatan sendiri, dan kegagalan bisa didiagnosis per kasus, bukan ditebak. Problem 2 (Deception) output-nya longgar (reason code dan missing fields tidak dienumerasi) sehingga skor bergantung interpretasi juri; Problem 3 (Crisis Manager) skema inputnya tidak dispesifikasi sama sekali (30 event, 10 venue, budget) sehingga risiko terbesar adalah menebak format, bukan membangun produk. Context War juga punya jebakan yang jelas dan bisa dilawan secara deterministik: draft vs final policy, koreksi resmi menggantikan record lama, pesan menyesatkan, konflik otoritas setara, dan bukti hilang. Mesin aturan deterministik mengalahkan LLM mentah di sini karena (a) tidak ada kunci API di repo, (b) jawaban harus valid persis (ID duplikat/tidak dikenal/>5 = nol), (c) set bukti minimal adalah soal logika, bukan gaya bahasa.

## Log
### 1. 18 Des 21:37 WIB — membaca problem statement resmi dan memilih target
- Prompt: "Baca prep + verification, cek ulang problem statement dan aturan submit dari sumber resmi Klymb saat kickoff, pilih satu yang paling bisa jadi produk utuh dalam ~48 jam, tulis alasan product judgment-nya."
- Hasil: Halaman resmi (klymb.ai/hackathons/klymb-vibe-code, dicek live 18 Des 21:35 WIB) memuat tiga problem. Skor total: qualifying test cases sampai 50, fresh live cases sampai 20, juri 3×10 (product judgment, prompting skill, polish/deploy). Submit: repo GitHub publik + URL live + PROMPTS.md, di "Your entry" di bawah tim, bisa diubah sampai Minggu 20 Des 20:45 IST (22:15 WIB). Pemenang diumumkan Minggu 27 Des (halaman live; prep lama menyebut 25 Des — halaman live yang berlaku).
- Keputusan/revisi dan alasannya: Pilih Problem 1 karena kontrak API + rumus skornya eksplisit (lihat alasan di atas). Arsitektur: solver deterministik (parser policy/record + resolusi otoritas/koreksi + pemilihan set bukti minimal) di Netlify Function, UI demo statis, tanpa kunci API. LLM hanya dipertimbangkan sebagai fallback bila parser tidak menemukan requirement sama sekali, dan hanya bila output-nya lolos validasi ID — keputusan final setelah test suite hijau.

### 2. 18 Des 21:40 WIB — desain solver sebelum kode
- Prompt: "Rancang solver Context War: klasifikasi otoritas dokumen (final vs draft, resmi vs pesan), supersession oleh koreksi, ekstraksi requirement dan fakta per atribut, evaluasi pass/fail/unknown/conflict, dan pemilihan bukti minimal untuk eligible/ineligible/insufficient_info."
- Hasil: Aturan bukti minimal: ineligible = policy + satu fakta pendiskualifikasi (cukup satu, sesuai statement); eligible = policy + fakta untuk tiap requirement (maks 5); insufficient = policy + dokumen konflik (atau policy saja bila bukti memang tidak ada). Draft diabaikan bila ada final; pesan tidak resmi tidak pernah jadi fakta; koreksi resmi menggantikan record lama; konflik otoritas setara tanpa penentu = insufficient_info.
- Keputusan/revisi dan alasannya: Bukti minimal dikejar karena rumus skor menghukum ID berlebih (demo resmi: 3 ID benar = 100, tambah 2 ID tak relevan = 85). Setiap keputusan solver diuji dengan kasus buatan sendiri yang meniru jebakan di statement (policy kedaluwarsa, pesan menyesatkan, satu fakta berubah membalik jawaban).

## Disclosure
- Kerja pre-built sebelum kickoff: tidak ada produk. Sebelum kickoff hanya ada catatan prep (jadwal, aturan submit, template PROMPTS.md kosong) — tidak ada kode, tidak ada desain produk, karena problem statement baru keluar saat kickoff 18 Des 21:30 WIB.
- Alat AI yang dipakai: Muse (agent yanti) untuk riset halaman resmi, desain, penulisan kode, test, dan deploy; semua keputusan produk dicatat di log ini.

### 3. 18 Des 21:45 WIB — solver v1 + test suite jebakan
- Prompt: "Tulis solver deterministik + test yang meniru jebakan statement: demo resmi, disqualifier tunggal, koreksi membalik jawaban, rumour, konflik otoritas setara, bukti hilang, draft-only, branch salah, mahasiswa lain, perusahaan lain, already-placed, skill, graduation year, format input alternatif."
- Hasil: Test pertama 11/16 hijau. Kegagalan nyata yang ditemukan test sendiri: (a) pemecah kalimat memotong desimal "7.0" jadi "7" sehingga demo resmi salah ineligible; (b) satu klausa berisi dua atribut (graduation year + CGPA) hanya mengekstrak satu requirement; (c) nama mahasiswa tidak terparse karena regex case-sensitive pada "Is"; (d) policy perusahaan lain berbentuk "Globex requires…" tidak dikenali.
- Keputusan/revisi dan alasannya: Perbaiki keempatnya di parser (proteksi desimal/abbreviasi gelar, ekstraksi semua atribut per klausa dengan angka terdekat keyword-nya, regex nama case-insensitive, deteksi perusahaan dari semua pola) — bukan melonggarkan test. Hasil akhir 16/16 hijau; demo resmi menghasilkan eligible dengan evidence persis D1, D3, D5 (skor demo 100 menurut rumus resmi).

### 4. 18 Des 21:55 WIB — jebakan babak dua
- Prompt: "Tambah kasus: paket 30 dokumen penuh noise, 10th/12th percentage, disciplinary, koreksi tanpa kata supersedes, record resmi bertanggal."
- Hasil: 20/21 hijau. Yang gagal: "at least 60% in 12th" — angka 12 di dalam kata "12th" terbaca sebagai nilai requirement dan nilai fakta, dua kesalahan yang saling menutupi jadi eligible palsu.
- Keputusan/revisi dan alasannya: Pemilih angka sekarang mengabaikan digit di dalam keyword atribut itu sendiri, di sisi requirement dan fakta. 21/21 hijau. Pelajaran dicatat: test yang lolos karena dua bug saling menutupi lebih berbahaya daripada test merah.

### 5. 18 Des 21:52 WIB — deploy live + repo publik
- Prompt: "Deploy versi tipis end-to-end malam ini juga: repo GitHub publik + URL live, verifikasi dari luar, jangan tunggu Minggu."
- Hasil: Repo publik https://github.com/arefki/context-war-klymb (commit c44dcd5) dan situs Netlify https://soft-vacherin-490ffe.netlify.app Published. Verifikasi mandiri dari luar: GET / 200; POST demo resmi → eligible, evidence D1/D3/D5; POST kasus rumour → ineligible D1/D2. Jalur yang gagal di tengah: GitHub App tidak bisa membuat repo (403), push ke repo kosong gagal inisialisasi — diatasi buat repo + commit awal lewat web UI, lalu push API. Zip deploy pertama gagal grant karena file dibangun ulang di tengah jalan — grant segar menyelesaikan.
- Keputusan/revisi dan alasannya: Submit link ke Klymb lebih awal sebagai asuransi (halaman resmi: entry bisa diubah sampai deadline), lalu perkeras solver Sabtu dan finalisasi Minggu. URL live sejak jam pertama, bukan jam terakhir.
