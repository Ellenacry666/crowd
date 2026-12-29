# Fitur Crowd Monitoring — ringkasan perubahan

## Menjalankan
```bash
# 1) Backend
cd backend
npm install
npx prisma migrate deploy      # menerapkan migration 20260401000000_crowd_monitoring
npm run db:seed                # membuat event demo "Konser Live Demo" (kamera + lineup + riwayat)
npm run start:dev

# 2) Simulator kamera (opsional, agar dashboard bergerak live)
npm run sim:crowd

# 3) Web admin
cd ../admin-web
npm install && npm run dev     # http://localhost:5174
```
Login: `admin@crowdpulse.test` / `Admin123!`

## Endpoint baru (backend)
| Method | Path | Auth |
|---|---|---|
| POST | `/crowd/ingest` | header `x-camera-key` (dari layanan analisis kamera) |
| GET | `/admin/events/:id/crowd/dashboard?minutes=60` | ADMIN |
| GET/POST | `/admin/events/:id/cameras` | ADMIN |
| PATCH/DELETE | `/admin/cameras/:id` | ADMIN |
| POST | `/admin/cameras/:id/rotate-key` | ADMIN |
| GET/POST | `/admin/events/:id/lineups` | ADMIN |
| PATCH/DELETE | `/admin/lineups/:id` | ADMIN |

Payload ingest: kamera CROWD → `{"peopleCount": 842}`; kamera GATE → `{"inCount": 12, "outCount": 3}`; opsional `capturedAt`, `density`.

## File backend yang berubah
- `prisma/schema.prisma` (+ model Camera, CrowdSnapshot, Lineup) dan migration baru
- `src/crowd/*`, `src/lineups/*` (baru), `src/app.module.ts`, `src/events/events.service.ts` (hapus event ikut membersihkan data baru)
- `prisma/seed.ts`, `scripts/simulate-crowd.ts`, `package.json` (script `sim:crowd`), `.env.example`, `test/helpers.ts`

## Penugasan petugas & statistik check-in (pembaruan)
- Menu admin **Penugasan Petugas** (`/staff`) dan kartu **Petugas gerbang** di halaman kelola acara memakai
  `GET /admin/staff` dan `PUT /admin/events/:id/staff` (PUT mengganti seluruh daftar, jadi UI selalu mengirim daftar lengkap).
- Acara baru muncul di APK petugas hanya jika: berstatus **Terbit (PUBLISHED)** DAN ditugaskan ke akun petugas tsb.
- Statistik tiket: `GET /admin/reports/events/:eventId/checkin-stats` (sumber: tabel tiket saja).
- Monitoring kamera: `GET /admin/events/:id/crowd/dashboard` (sumber: kamera saja; tidak lagi memuat data tiket).

## Halaman admin baru: Akun Petugas & Penjualan Tiket
- **Akun Petugas** (`/staff/accounts`): `GET/POST /admin/staff`, `PATCH /admin/staff/:id` (ubah nama, ganti password, aktif/nonaktif).
- **Penjualan Tiket** (`/sales`): `GET /admin/reports/sales`, `GET /admin/reports/summary`, `GET /admin/orders`,
  `POST /admin/events/:id/ticket-categories`, `PATCH/DELETE /admin/ticket-categories/:id`. Pendapatan berasal dari pembayaran simulasi.
- Tidak ada perubahan backend untuk kedua halaman ini.

## Peran baru: Penyelenggara (ORGANIZER)
- **Migration baru** `20260501000000_organizer_role`: enum `Role` + `ORGANIZER`, kolom `events.organizerId` dan `users.organizerId` (nullable, data lama tetap valid = milik admin).
  Setelah menyalin: `npx prisma migrate deploy` lalu `npx prisma generate`, kemudian restart backend.
- Admin membuat akun penyelenggara (`POST /admin/organizers`, `GET /admin/organizers`, `PATCH /admin/organizers/:id`) dan menetapkan pemilik acara (`organizerId` pada `POST/PATCH /admin/events`).
- Penyelenggara memakai endpoint `/admin/*` yang sama dengan admin, tetapi hanya untuk acara miliknya: acara, kategori tiket, kamera, lineup, dashboard crowd,
  statistik check-in, laporan penjualan, order, tiket, akun petugas miliknya, dan penugasan petugas. Data milik pihak lain dijawab 404.
- Seed demo: `organizer@crowdpulse.test` / `Organizer123!` (pemilik "Konser Live Demo") dan `staff.org@crowdpulse.test` / `Staff123!` (petugas miliknya).

## Pembagian tugas dan biaya platform
- **Admin** (web admin): hanya *Keuntungan Platform* (`/profit`) dan *Penyelenggara* (`/organizers`). Monitoring crowd, akun petugas, dan penugasan petugas
  tidak lagi ada di menu admin; semuanya dikelola **penyelenggara** untuk acaranya sendiri.
- **Biaya platform**: flat per tiket, ditambahkan DI ATAS harga tiket (harga 120 + biaya 5 = pembeli membayar 125; penyelenggara menerima 120; platform 5).
  Biaya dicatat per item order saat pembelian (snapshot), sehingga mengubah tarif hanya berlaku untuk pembelian berikutnya.
  Tarif awal 5000 (env `PLATFORM_FEE_PER_TICKET`), diubah admin di halaman Keuntungan Platform.
- Migration baru `20260601000000_platform_fee`: `orders.platformFeeAmount`, `order_items.feePerTicket/feeSubtotal`, tabel `platform_settings`. Order lama = biaya 0.
- Endpoint: `GET /admin/platform/profit` (ADMIN), `PATCH /admin/platform/fee` (ADMIN), `GET /admin/platform/fee` (ADMIN, ORGANIZER).
  Respons order kini memuat `ticketAmount` dan `platformFeeAmount`. Laporan penjualan penyelenggara tetap hanya harga tiket.
