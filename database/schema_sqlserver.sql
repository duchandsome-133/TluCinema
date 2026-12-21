-- =====================================================================
-- TLU Cinema - Microsoft SQL Server Schema (T-SQL)
-- Đặc tả yêu cầu phần mềm SRS v1.0 (IEEE 830 / ISO/IEC/IEEE 29148)
-- Tương thích: SQL Server 2019 / 2022 / Express / LocalDB
-- =====================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF DB_ID(N'TLU_Cinema') IS NULL
BEGIN
    CREATE DATABASE [TLU_Cinema] COLLATE Vietnamese_CI_AS;
END
GO

USE [TLU_Cinema];
GO

-- 1. Chi nhánh rạp (FR-40)
IF OBJECT_ID(N'dbo.chi_nhanh', N'U') IS NULL
CREATE TABLE dbo.chi_nhanh (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ten             NVARCHAR(150) NOT NULL,
    dia_chi         NVARCHAR(255) NOT NULL,
    so_dien_thoai   NVARCHAR(30)  NOT NULL,
    thanh_pho       NVARCHAR(100) NOT NULL DEFAULT N'Hà Nội',
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hoat_dong'
        CHECK (trang_thai IN (N'hoat_dong', N'tam_ngung')),
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 2. Người dùng & phân quyền RBAC (FR-01..04, FR-25, FR-43, FR-44)
IF OBJECT_ID(N'dbo.nguoi_dung', N'U') IS NULL
CREATE TABLE dbo.nguoi_dung (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ho_ten          NVARCHAR(120) NOT NULL,
    email           NVARCHAR(160) NOT NULL UNIQUE,
    so_dien_thoai   NVARCHAR(30)  NOT NULL DEFAULT N'',
    mat_khau_hash   NVARCHAR(255) NOT NULL,
    vai_tro         NVARCHAR(20)  NOT NULL DEFAULT N'khach_hang'
        CHECK (vai_tro IN (N'khach_hang', N'nhan_vien', N'quan_tri')),
    chi_nhanh_id    INT NULL,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hoat_dong'
        CHECK (trang_thai IN (N'hoat_dong', N'bi_khoa')),
    reset_token     NVARCHAR(128) NULL,
    reset_token_exp DATETIME2(0)  NULL,
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_nguoi_dung_chi_nhanh FOREIGN KEY (chi_nhanh_id)
        REFERENCES dbo.chi_nhanh(id) ON DELETE SET NULL
);
GO

-- 3. Phim (FR-05..07, FR-20)
IF OBJECT_ID(N'dbo.phim', N'U') IS NULL
CREATE TABLE dbo.phim (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ten             NVARCHAR(200) NOT NULL,
    mo_ta           NVARCHAR(MAX) NOT NULL DEFAULT N'',
    dao_dien        NVARCHAR(150) NOT NULL DEFAULT N'',
    dien_vien       NVARCHAR(255) NOT NULL DEFAULT N'',
    thoi_luong      INT           NOT NULL CHECK (thoi_luong > 0),
    the_loai        NVARCHAR(150) NOT NULL,
    do_tuoi         NVARCHAR(10)  NOT NULL DEFAULT N'P'
        CHECK (do_tuoi IN (N'P', N'T13', N'T16', N'T18')),
    ngay_khoi_chieu DATE          NOT NULL,
    dinh_dang       NVARCHAR(60)  NOT NULL DEFAULT N'2D Phụ đề',
    poster          NVARCHAR(255) NOT NULL,
    trailer         NVARCHAR(255) NOT NULL DEFAULT N'',
    nhan_hot        BIT           NOT NULL DEFAULT 0,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'dang_chieu'
        CHECK (trang_thai IN (N'dang_chieu', N'sap_chieu', N'dac_biet', N'ngung_chieu')),
    is_deleted      BIT           NOT NULL DEFAULT 0,
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME()
);
GO

-- 4. Phòng chiếu (FR-21, FR-41)
IF OBJECT_ID(N'dbo.phong_chieu', N'U') IS NULL
CREATE TABLE dbo.phong_chieu (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    chi_nhanh_id    INT           NOT NULL,
    ten_phong       NVARCHAR(80)  NOT NULL,
    so_hang         INT           NOT NULL,
    so_cot          INT           NOT NULL,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hoat_dong'
        CHECK (trang_thai IN (N'hoat_dong', N'bao_tri')),
    CONSTRAINT UQ_phong_chi_nhanh UNIQUE (chi_nhanh_id, ten_phong),
    CONSTRAINT FK_phong_chi_nhanh FOREIGN KEY (chi_nhanh_id)
        REFERENCES dbo.chi_nhanh(id) ON DELETE CASCADE
);
GO

-- 5. Ghế (FR-09, FR-10, FR-21)
IF OBJECT_ID(N'dbo.ghe', N'U') IS NULL
CREATE TABLE dbo.ghe (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    phong_id        INT          NOT NULL,
    hang            NVARCHAR(4)  NOT NULL,
    so              INT          NOT NULL,
    loai_ghe        NVARCHAR(15) NOT NULL DEFAULT N'thuong'
        CHECK (loai_ghe IN (N'thuong', N'vip')),
    CONSTRAINT UQ_ghe UNIQUE (phong_id, hang, so),
    CONSTRAINT FK_ghe_phong FOREIGN KEY (phong_id)
        REFERENCES dbo.phong_chieu(id) ON DELETE CASCADE
);
GO

-- 6. Suất chiếu (FR-08, FR-22, FR-35)
IF OBJECT_ID(N'dbo.suat_chieu', N'U') IS NULL
CREATE TABLE dbo.suat_chieu (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    phim_id         INT          NOT NULL,
    phong_id        INT          NOT NULL,
    gio_bat_dau     DATETIME2(0) NOT NULL,
    gio_ket_thuc    DATETIME2(0) NOT NULL,
    gia_thuong      INT          NOT NULL DEFAULT 55000,
    gia_vip         INT          NOT NULL DEFAULT 75000,
    trang_thai      NVARCHAR(20) NOT NULL DEFAULT N'mo_ban'
        CHECK (trang_thai IN (N'mo_ban', N'da_huy')),
    CONSTRAINT FK_suat_phim FOREIGN KEY (phim_id)
        REFERENCES dbo.phim(id) ON DELETE NO ACTION,
    CONSTRAINT FK_suat_phong FOREIGN KEY (phong_id)
        REFERENCES dbo.phong_chieu(id) ON DELETE NO ACTION
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_suat_chieu_phong_time' AND object_id = OBJECT_ID(N'dbo.suat_chieu'))
    CREATE INDEX idx_suat_chieu_phong_time ON dbo.suat_chieu (phong_id, gio_bat_dau, gio_ket_thuc);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_suat_chieu_phim' AND object_id = OBJECT_ID(N'dbo.suat_chieu'))
    CREATE INDEX idx_suat_chieu_phim ON dbo.suat_chieu (phim_id);
GO

-- 7. Bảng giá vé (FR-23)
IF OBJECT_ID(N'dbo.bang_gia', N'U') IS NULL
CREATE TABLE dbo.bang_gia (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    loai_ghe        NVARCHAR(15) NOT NULL CHECK (loai_ghe IN (N'thuong', N'vip')),
    loai_ngay       NVARCHAR(20) NOT NULL CHECK (loai_ngay IN (N'ngay_thuong', N'cuoi_tuan')),
    gia             INT          NOT NULL CHECK (gia >= 0),
    CONSTRAINT UQ_bang_gia UNIQUE (loai_ghe, loai_ngay)
);
GO

-- 8. Khuyến mãi / Mã giảm giá (FR-13, FR-24, BR-06)
IF OBJECT_ID(N'dbo.khuyen_mai', N'U') IS NULL
CREATE TABLE dbo.khuyen_mai (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ma              NVARCHAR(40)  NOT NULL UNIQUE,
    mo_ta           NVARCHAR(255) NOT NULL DEFAULT N'',
    loai_giam       NVARCHAR(20)  NOT NULL DEFAULT N'phan_tram'
        CHECK (loai_giam IN (N'phan_tram', N'so_tien')),
    muc_giam        INT           NOT NULL,
    giam_toi_da     INT           NULL,
    don_toi_thieu   INT           NOT NULL DEFAULT 0,
    han_dung        DATE          NOT NULL,
    so_luot_toi_da  INT           NOT NULL DEFAULT 100,
    da_su_dung      INT           NOT NULL DEFAULT 0,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hoat_dong'
        CHECK (trang_thai IN (N'hoat_dong', N'tam_ngung'))
);
GO

-- 9. Combo bắp nước (FR-49)
IF OBJECT_ID(N'dbo.combo', N'U') IS NULL
CREATE TABLE dbo.combo (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ten             NVARCHAR(150) NOT NULL,
    mo_ta           NVARCHAR(255) NOT NULL DEFAULT N'',
    hinh_anh        NVARCHAR(255) NOT NULL DEFAULT N'/assets/combo-default.svg',
    gia             INT           NOT NULL CHECK (gia >= 0),
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'dang_ban'
        CHECK (trang_thai IN (N'dang_ban', N'ngung_ban'))
);
GO

-- 10. Đơn hàng (FR-11, FR-27..30, FR-36)
IF OBJECT_ID(N'dbo.don_hang', N'U') IS NULL
CREATE TABLE dbo.don_hang (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ma_dat_ve       NVARCHAR(32)  NOT NULL UNIQUE,
    nguoi_dung_id   INT           NULL,
    chi_nhanh_id    INT           NOT NULL,
    suat_chieu_id   INT           NOT NULL,
    nhan_vien_id    INT           NULL,
    kenh_ban        NVARCHAR(20)  NOT NULL DEFAULT N'online'
        CHECK (kenh_ban IN (N'online', N'tai_quay')),
    khuyen_mai_id   INT           NULL,
    ten_khach_le    NVARCHAR(120) NOT NULL DEFAULT N'',
    sdt_khach_le    NVARCHAR(30)  NOT NULL DEFAULT N'',
    tien_ve         INT           NOT NULL DEFAULT 0,
    tien_combo      INT           NOT NULL DEFAULT 0,
    giam_gia        INT           NOT NULL DEFAULT 0,
    tong_tien       INT           NOT NULL DEFAULT 0,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'cho_thanh_toan'
        CHECK (trang_thai IN (N'cho_thanh_toan', N'da_thanh_toan', N'da_su_dung', N'het_han', N'da_huy')),
    han_giu_ghe     DATETIME2(0)  NULL,
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    updated_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_don_hang_user FOREIGN KEY (nguoi_dung_id) REFERENCES dbo.nguoi_dung(id) ON DELETE NO ACTION,
    CONSTRAINT FK_don_hang_chi_nhanh FOREIGN KEY (chi_nhanh_id) REFERENCES dbo.chi_nhanh(id) ON DELETE NO ACTION,
    CONSTRAINT FK_don_hang_suat FOREIGN KEY (suat_chieu_id) REFERENCES dbo.suat_chieu(id) ON DELETE NO ACTION,
    CONSTRAINT FK_don_hang_nhan_vien FOREIGN KEY (nhan_vien_id) REFERENCES dbo.nguoi_dung(id) ON DELETE NO ACTION,
    CONSTRAINT FK_don_hang_khuyen_mai FOREIGN KEY (khuyen_mai_id) REFERENCES dbo.khuyen_mai(id) ON DELETE NO ACTION
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_don_hang_user' AND object_id = OBJECT_ID(N'dbo.don_hang'))
    CREATE INDEX idx_don_hang_user ON dbo.don_hang (nguoi_dung_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_don_hang_status' AND object_id = OBJECT_ID(N'dbo.don_hang'))
    CREATE INDEX idx_don_hang_status ON dbo.don_hang (trang_thai);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_don_hang_branch' AND object_id = OBJECT_ID(N'dbo.don_hang'))
    CREATE INDEX idx_don_hang_branch ON dbo.don_hang (chi_nhanh_id);
GO

-- 11. Vé điện tử (FR-12, FR-16, FR-19, NFR-02)
IF OBJECT_ID(N'dbo.ve', N'U') IS NULL
CREATE TABLE dbo.ve (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    don_hang_id     INT           NOT NULL,
    suat_chieu_id   INT           NOT NULL,
    ghe_id          INT           NOT NULL,
    gia             INT           NOT NULL CHECK (gia >= 0),
    ma_qr           NVARCHAR(100) NOT NULL UNIQUE,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'dang_giu'
        CHECK (trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung', N'da_huy')),
    so_lan_in       INT           NOT NULL DEFAULT 0,
    CONSTRAINT FK_ve_don_hang FOREIGN KEY (don_hang_id) REFERENCES dbo.don_hang(id) ON DELETE CASCADE,
    CONSTRAINT FK_ve_suat FOREIGN KEY (suat_chieu_id) REFERENCES dbo.suat_chieu(id) ON DELETE NO ACTION,
    CONSTRAINT FK_ve_ghe FOREIGN KEY (ghe_id) REFERENCES dbo.ghe(id) ON DELETE NO ACTION
);
GO

-- Ràng buộc chống đặt trùng ghế (FR-12 / NFR-02) bằng Filtered Unique Index của SQL Server
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_ve_active_seat' AND object_id = OBJECT_ID(N'dbo.ve'))
CREATE UNIQUE NONCLUSTERED INDEX uq_ve_active_seat
    ON dbo.ve (suat_chieu_id, ghe_id)
    WHERE trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung');
GO

-- 12. Chi tiết combo trong đơn (FR-50, FR-51)
IF OBJECT_ID(N'dbo.chi_tiet_combo', N'U') IS NULL
CREATE TABLE dbo.chi_tiet_combo (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    don_hang_id     INT NOT NULL,
    combo_id        INT NOT NULL,
    so_luong        INT NOT NULL CHECK (so_luong > 0),
    don_gia         INT NOT NULL CHECK (don_gia >= 0),
    da_giao         BIT NOT NULL DEFAULT 0,
    CONSTRAINT FK_ctcb_don_hang FOREIGN KEY (don_hang_id) REFERENCES dbo.don_hang(id) ON DELETE CASCADE,
    CONSTRAINT FK_ctcb_combo FOREIGN KEY (combo_id) REFERENCES dbo.combo(id) ON DELETE NO ACTION
);
GO

-- 13. Thanh toán (FR-14, FR-15, FR-38)
IF OBJECT_ID(N'dbo.thanh_toan', N'U') IS NULL
CREATE TABLE dbo.thanh_toan (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    don_hang_id     INT           NOT NULL,
    phuong_thuc     NVARCHAR(30)  NOT NULL
        CHECK (phuong_thuc IN (N'vnpay_sandbox', N'gia_lap', N'tien_mat', N'qr_tai_quay')),
    ma_giao_dich    NVARCHAR(80)  NOT NULL UNIQUE,
    so_tien         INT           NOT NULL,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'cho'
        CHECK (trang_thai IN (N'cho', N'thanh_cong', N'that_bai')),
    ghi_chu         NVARCHAR(255) NOT NULL DEFAULT N'',
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_tt_don_hang FOREIGN KEY (don_hang_id) REFERENCES dbo.don_hang(id) ON DELETE CASCADE
);
GO

-- 14. Lịch sử trạng thái đơn hàng (FR-37)
IF OBJECT_ID(N'dbo.lich_su_don_hang', N'U') IS NULL
CREATE TABLE dbo.lich_su_don_hang (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    don_hang_id     INT           NOT NULL,
    trang_thai_cu   NVARCHAR(30)  NULL,
    trang_thai_moi  NVARCHAR(30)  NOT NULL,
    ghi_chu         NVARCHAR(255) NOT NULL DEFAULT N'',
    nguoi_thuc_hien NVARCHAR(120) NOT NULL DEFAULT N'Hệ thống',
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_lsdh_don_hang FOREIGN KEY (don_hang_id) REFERENCES dbo.don_hang(id) ON DELETE CASCADE
);
GO

-- 15. Yêu cầu hoàn tiền (FR-33, FR-34, FR-35)
IF OBJECT_ID(N'dbo.yeu_cau_hoan_tien', N'U') IS NULL
CREATE TABLE dbo.yeu_cau_hoan_tien (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    don_hang_id     INT           NOT NULL UNIQUE,
    so_tien_goc     INT           NOT NULL,
    phi_huy         INT           NOT NULL DEFAULT 0,
    so_tien_hoan    INT           NOT NULL,
    ly_do           NVARCHAR(255) NOT NULL DEFAULT N'',
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'cho_xu_ly'
        CHECK (trang_thai IN (N'cho_xu_ly', N'da_hoan_tien')),
    nguoi_xu_ly_id  INT           NULL,
    thoi_diem_tao   DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    thoi_diem_xu_ly DATETIME2(0)  NULL,
    CONSTRAINT FK_ht_don_hang FOREIGN KEY (don_hang_id) REFERENCES dbo.don_hang(id) ON DELETE CASCADE,
    CONSTRAINT FK_ht_nguoi_xu_ly FOREIGN KEY (nguoi_xu_ly_id) REFERENCES dbo.nguoi_dung(id) ON DELETE NO ACTION
);
GO

-- 16. Lịch sử in vé (FR-19, BR-12)
IF OBJECT_ID(N'dbo.lich_su_in_ve', N'U') IS NULL
CREATE TABLE dbo.lich_su_in_ve (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    ve_id           INT          NOT NULL,
    nhan_vien_id    INT          NULL,
    thoi_diem_in    DATETIME2(0) NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_inve_ve FOREIGN KEY (ve_id) REFERENCES dbo.ve(id) ON DELETE CASCADE,
    CONSTRAINT FK_inve_nv FOREIGN KEY (nhan_vien_id) REFERENCES dbo.nguoi_dung(id) ON DELETE NO ACTION
);
GO

-- 17. Đánh giá phim (FR-46, FR-47, BR-10)
IF OBJECT_ID(N'dbo.danh_gia', N'U') IS NULL
CREATE TABLE dbo.danh_gia (
    id               INT IDENTITY(1,1) PRIMARY KEY,
    nguoi_dung_id    INT           NOT NULL,
    phim_id          INT           NOT NULL,
    diem             INT           NOT NULL CHECK (diem BETWEEN 1 AND 5),
    noi_dung         NVARCHAR(MAX) NOT NULL DEFAULT N'',
    trang_thai_duyet NVARCHAR(20)  NOT NULL DEFAULT N'da_duyet'
        CHECK (trang_thai_duyet IN (N'da_duyet', N'cho_duyet', N'da_an')),
    created_at       DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT UQ_danh_gia UNIQUE (nguoi_dung_id, phim_id),
    CONSTRAINT FK_dg_user FOREIGN KEY (nguoi_dung_id) REFERENCES dbo.nguoi_dung(id) ON DELETE CASCADE,
    CONSTRAINT FK_dg_phim FOREIGN KEY (phim_id) REFERENCES dbo.phim(id) ON DELETE CASCADE
);
GO

-- 18. Banner trang chủ (FR-48)
IF OBJECT_ID(N'dbo.banner', N'U') IS NULL
CREATE TABLE dbo.banner (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    tieu_de         NVARCHAR(200) NOT NULL,
    mo_ta           NVARCHAR(255) NOT NULL DEFAULT N'',
    hinh_anh        NVARCHAR(255) NOT NULL,
    lien_ket        NVARCHAR(255) NOT NULL DEFAULT N'/',
    bat_dau         DATE          NOT NULL,
    ket_thuc        DATE          NOT NULL,
    thu_tu          INT           NOT NULL DEFAULT 0,
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hien_thi'
        CHECK (trang_thai IN (N'hien_thi', N'an'))
);
GO

-- 19. Tin tức & Khuyến mãi (FR-48)
IF OBJECT_ID(N'dbo.tin_tuc', N'U') IS NULL
CREATE TABLE dbo.tin_tuc (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    tieu_de         NVARCHAR(200) NOT NULL,
    tom_tat         NVARCHAR(255) NOT NULL DEFAULT N'',
    noi_dung        NVARCHAR(MAX) NOT NULL DEFAULT N'',
    hinh_anh        NVARCHAR(255) NOT NULL DEFAULT N'/assets/banner-2.jpg',
    loai            NVARCHAR(20)  NOT NULL DEFAULT N'khuyen_mai'
        CHECK (loai IN (N'khuyen_mai', N'tin_tuc', N'su_kien')),
    ngay_dang       DATE          NOT NULL DEFAULT CAST(SYSDATETIME() AS DATE),
    trang_thai      NVARCHAR(20)  NOT NULL DEFAULT N'hien_thi'
        CHECK (trang_thai IN (N'hien_thi', N'an'))
);
GO

-- 20. Cấu hình hệ thống (BR-07)
IF OBJECT_ID(N'dbo.cau_hinh', N'U') IS NULL
CREATE TABLE dbo.cau_hinh (
    khoa            NVARCHAR(80)  PRIMARY KEY,
    gia_tri         NVARCHAR(255) NOT NULL,
    mo_ta           NVARCHAR(255) NOT NULL DEFAULT N''
);
GO

-- 21. Nhật ký email mô phỏng (FR-03, FR-17, FR-34)
IF OBJECT_ID(N'dbo.email_log', N'U') IS NULL
CREATE TABLE dbo.email_log (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    nguoi_nhan      NVARCHAR(160) NOT NULL,
    tieu_de         NVARCHAR(255) NOT NULL,
    noi_dung        NVARCHAR(MAX) NOT NULL,
    loai            NVARCHAR(40)  NOT NULL DEFAULT N'thong_bao',
    created_at      DATETIME2(0)  NOT NULL DEFAULT SYSDATETIME()
);
GO

PRINT N'Khởi tạo database TLU_Cinema (SQL Server) hoàn tất!';
GO
