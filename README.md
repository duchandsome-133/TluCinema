# TLU Cinema — Website Bán Vé Xem Phim Trực Tuyến

Dự án full-stack xây dựng theo **Đặc tả yêu cầu phần mềm (SRS) v1.0 — chuẩn IEEE 830 / ISO/IEC/IEEE 29148** với phong cách thiết kế tươi sáng, trẻ trung lấy cảm hứng từ **Beta Cinemas** (tông xanh `#03599d` / gradient `#258dcf → #3db1f3`, font tiêu đề `Oswald` in hoa, thẻ phim 4 cột kèm nhãn độ tuổi `P / T13 / T16 / T18` & ribbon `HOT`, header có thanh chọn chi nhánh rạp, banner carousel).

## 🗄️ Cơ sở dữ liệu: Microsoft SQL Server (T-SQL)

Hệ thống sử dụng **Microsoft SQL Server** qua thư viện `mssql` với schema T-SQL chuẩn tại [schema_sqlserver.sql](file:///d:/TluCinema/database/schema_sqlserver.sql) (hỗ trợ `IDENTITY`, `NVARCHAR`, `DATETIME2`, `CHECK`, `Filtered Unique Index uq_ve_active_seat` chống đặt trùng ghế, và `UPDLOCK/HOLDLOCK` trong transaction).

### Cài đặt & Chạy nhanh

1. **Bật dịch vụ SQL Server**: Đảm bảo service `SQL Server (MSSQLSERVER)` (hoặc `SQLEXPRESS`) đang chạy trong `services.msc`.
2. **Tạo database & bảng**: Mở SSMS hoặc chạy `sqlcmd`:
   ```powershell
   sqlcmd -S localhost -U sa -P "YourStrongPassword123!" -i database/schema_sqlserver.sql
   ```
3. **Cấu hình `.env`**: Chỉnh thông tin kết nối trong file `.env` (tham khảo `.env.example`):
   ```env
   DB_SERVER=localhost
   DB_PORT=1433
   DB_INSTANCE=
   DB_DATABASE=TLU_Cinema
   DB_USER=sa
   DB_PASSWORD=YourStrongPassword123!
   DB_ENCRYPT=false
   DB_TRUST_CERT=true
   ```
4. **Cài thư viện, nạp dữ liệu mẫu & khởi chạy**:
   ```bash
   npm install
   npm run seed -- --force
   npm run build
   npm start
   ```

Truy cập: `http://localhost:3000` (hoặc chạy chế độ dev song song `npm run dev` với Vite `:5173` + API `:3000`).

## 🔑 Tài khoản trải nghiệm

| Vai trò | Email | Mật khẩu | Ghi chú |
| --- | --- | --- | --- |
| **Quản trị viên** | `admin@tlucinema.vn` | `admin123` | Toàn quyền hệ thống, báo cáo Excel, duyệt hoàn tiền |
| **NV TLU Tây Sơn** | `nv.tayson@tlucinema.vn` | `staff123` | Chi nhánh **TLU Tây Sơn** |
| **NV TLU Cầu Giấy** | `nv.caugiay@tlucinema.vn` | `staff123` | Chi nhánh **TLU Cầu Giấy** |
| **NV TLU Mỹ Đình** | `nv.mydinh@tlucinema.vn` | `staff123` | Chi nhánh **TLU Mỹ Đình** |
| **Khách hàng** | `khachhang@gmail.com` | `123456` | Có sẵn 1 vé **Đã sử dụng** (đánh giá phim) & 1 vé **Đã thanh toán** (QR / hủy vé) |

Mã giảm giá mẫu: `TLUSINHVIEN` (-20%, tối đa 30.000đ), `WELCOME20K` (-20.000đ đơn từ 100.000đ), `BETA50K` (-50.000đ đơn từ 250.000đ).

## 📁 Kiến trúc thư mục

```text
TluCinema/
├── database/
│   ├── schema_sqlserver.sql      # Schema Microsoft SQL Server (T-SQL) chính
│   └── schema_mysql.sql          # Schema MySQL 8.0 tham chiếu
├── public/assets/                # Banner & Poster phim cục bộ
├── server/
│   ├── db.js                     # Kết nối mssql pool, transaction, query helpers
│   ├── auth.js                   # JWT & phân quyền RBAC
│   ├── seed.js                   # Dữ liệu mẫu T-SQL (OUTPUT INSERTED.id, RESEED)
│   ├── services/
│   │   ├── mailer.js             # Ghi log email mô phỏng (/hop-thu-demo)
│   │   └── scheduler.js          # Tự động nhả ghế giữ quá 10 phút (FR-11, BR-01)
│   ├── routes/
│   │   ├── auth.js               # FR-01..FR-04
│   │   ├── public.js             # FR-05..FR-08, banner, tin tức, giá vé, combo
│   │   ├── booking.js            # FR-09..FR-18, FR-31..FR-33, FR-46, FR-50
│   │   ├── staff.js              # FR-19, FR-27..FR-30, FR-51 (POS, soát vé, in vé)
│   │   └── admin.js              # FR-20..FR-26, FR-34..FR-45, FR-47..FR-49, xuất Excel
│   └── index.js
└── src/
    ├── components/               # Navbar, Footer, MovieCard, ShowtimeModal, TrailerModal, TicketPrintModal
    ├── pages/                    # Home, Movies, MovieDetail, Showtimes, Booking, MyTickets, Staff, Admin
    └── context/AppContext.jsx
```

## ✅ Các điểm nghiệp vụ SRS tiêu biểu đã hiện thực

- **Chống đặt trùng ghế (FR-12 / NFR-02)**: Transaction SQL Server + `WITH (UPDLOCK, HOLDLOCK)` + Filtered Unique Index `uq_ve_active_seat` trên `(suat_chieu_id, ghe_id)` khi vé ở trạng thái `dang_giu | hop_le | da_su_dung`.
- **Giữ ghế 10 phút & tự động nhả (FR-11 / BR-01)**: Đồng hồ đếm ngược trên giao diện thanh toán + scheduler backend chạy định kỳ mỗi 30 giây.
- **Bán vé tại quầy (POS) dùng chung sơ đồ ghế (FR-27..FR-30)**, ghi nhận kênh `tai_quay`, nhân viên bán, in vé khổ nhiệt/A4 có log số lần in (BR-12), xác nhận đã giao combo (FR-51).
- **Hủy vé & hoàn tiền thủ công (FR-31..FR-35 / BR-07..BR-08)**: Kiểm tra tối thiểu 4 giờ trước giờ chiếu, tính phí hủy cấu hình được, nhả ghế & vô hiệu QR, tạo yêu cầu hoàn tiền cho Admin duyệt và gửi email thông báo.
- **Chống trùng lịch suất chiếu (FR-22 / BR-05)**: Kiểm tra thời lượng phim + 15 phút dọn phòng trước khi mở bán.
- **Đánh giá phim (FR-46..FR-47 / BR-10)**: Chỉ khách có vé `da_su_dung` mới được đánh giá 1 lần/phim; Admin duyệt/ẩn bình luận.
- **Xuất báo cáo Excel `.xlsx` thật** (FR-26 & FR-39) bằng `exceljs`.
