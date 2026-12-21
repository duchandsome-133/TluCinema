-- =====================================================================
-- TLU Cinema - Reference MySQL Schema (SRS v1.0 / IEEE 830)
-- Note: The live dev/demo server uses Node.js built-in SQLite with the
-- exact same relational schema so it runs immediately without setup.
-- Use this file if deploying on MySQL 8.0+.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS tlu_cinema CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tlu_cinema;

CREATE TABLE chi_nhanh (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ten VARCHAR(150) NOT NULL,
  dia_chi VARCHAR(255) NOT NULL,
  so_dien_thoai VARCHAR(30) NOT NULL,
  thanh_pho VARCHAR(100) NOT NULL DEFAULT 'Hà Nội',
  trang_thai ENUM('hoat_dong', 'tam_ngung') NOT NULL DEFAULT 'hoat_dong',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE nguoi_dung (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ho_ten VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  so_dien_thoai VARCHAR(30) DEFAULT '',
  mat_khau_hash VARCHAR(255) NOT NULL,
  vai_tro ENUM('khach_hang', 'nhan_vien', 'quan_tri') NOT NULL DEFAULT 'khach_hang',
  chi_nhanh_id INT NULL,
  trang_thai ENUM('hoat_dong', 'bi_khoa') NOT NULL DEFAULT 'hoat_dong',
  reset_token VARCHAR(128) NULL,
  reset_token_exp DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chi_nhanh_id) REFERENCES chi_nhanh(id) ON DELETE SET NULL
);

CREATE TABLE phim (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ten VARCHAR(200) NOT NULL,
  mo_ta TEXT NOT NULL,
  dao_dien VARCHAR(150) DEFAULT '',
  dien_vien VARCHAR(255) DEFAULT '',
  thoi_luong INT NOT NULL,
  the_loai VARCHAR(150) NOT NULL,
  do_tuoi ENUM('P', 'T13', 'T16', 'T18') NOT NULL DEFAULT 'P',
  ngay_khoi_chieu DATE NOT NULL,
  dinh_dang VARCHAR(60) DEFAULT '2D Phụ đề',
  poster VARCHAR(255) NOT NULL,
  trailer VARCHAR(255) DEFAULT '',
  nhan_hot TINYINT(1) DEFAULT 0,
  trang_thai ENUM('dang_chieu', 'sap_chieu', 'dac_biet', 'ngung_chieu') NOT NULL DEFAULT 'dang_chieu',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE phong_chieu (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chi_nhanh_id INT NOT NULL,
  ten_phong VARCHAR(80) NOT NULL,
  so_hang INT NOT NULL,
  so_cot INT NOT NULL,
  trang_thai ENUM('hoat_dong', 'bao_tri') NOT NULL DEFAULT 'hoat_dong',
  UNIQUE KEY uq_phong_chi_nhanh (chi_nhanh_id, ten_phong),
  FOREIGN KEY (chi_nhanh_id) REFERENCES chi_nhanh(id) ON DELETE CASCADE
);

CREATE TABLE ghe (
  id INT AUTO_INCREMENT PRIMARY KEY,
  phong_id INT NOT NULL,
  hang CHAR(2) NOT NULL,
  so INT NOT NULL,
  loai_ghe ENUM('thuong', 'vip') NOT NULL DEFAULT 'thuong',
  UNIQUE KEY uq_ghe (phong_id, hang, so),
  FOREIGN KEY (phong_id) REFERENCES phong_chieu(id) ON DELETE CASCADE
);

CREATE TABLE suat_chieu (
  id INT AUTO_INCREMENT PRIMARY KEY,
  phim_id INT NOT NULL,
  phong_id INT NOT NULL,
  gio_bat_dau DATETIME NOT NULL,
  gio_ket_thuc DATETIME NOT NULL,
  gia_thuong INT NOT NULL DEFAULT 55000,
  gia_vip INT NOT NULL DEFAULT 75000,
  trang_thai ENUM('mo_ban', 'da_huy') NOT NULL DEFAULT 'mo_ban',
  FOREIGN KEY (phim_id) REFERENCES phim(id),
  FOREIGN KEY (phong_id) REFERENCES phong_chieu(id)
);

CREATE TABLE bang_gia (
  id INT AUTO_INCREMENT PRIMARY KEY,
  loai_ghe ENUM('thuong', 'vip') NOT NULL,
  loai_ngay ENUM('ngay_thuong', 'cuoi_tuan') NOT NULL,
  gia INT NOT NULL,
  UNIQUE KEY uq_gia (loai_ghe, loai_ngay)
);

CREATE TABLE khuyen_mai (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma VARCHAR(40) NOT NULL UNIQUE,
  mo_ta VARCHAR(255) DEFAULT '',
  loai_giam ENUM('phan_tram', 'so_tien') NOT NULL DEFAULT 'phan_tram',
  muc_giam INT NOT NULL,
  giam_toi_da INT NULL,
  don_toi_thieu INT NOT NULL DEFAULT 0,
  han_dung DATE NOT NULL,
  so_luot_toi_da INT NOT NULL DEFAULT 100,
  da_su_dung INT NOT NULL DEFAULT 0,
  trang_thai ENUM('hoat_dong', 'tam_ngung') NOT NULL DEFAULT 'hoat_dong'
);

CREATE TABLE combo (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ten VARCHAR(150) NOT NULL,
  mo_ta VARCHAR(255) DEFAULT '',
  hinh_anh VARCHAR(255) DEFAULT '',
  gia INT NOT NULL,
  trang_thai ENUM('dang_ban', 'ngung_ban') NOT NULL DEFAULT 'dang_ban'
);

CREATE TABLE don_hang (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ma_dat_ve VARCHAR(32) NOT NULL UNIQUE,
  nguoi_dung_id INT NULL,
  chi_nhanh_id INT NOT NULL,
  suat_chieu_id INT NOT NULL,
  nhan_vien_id INT NULL,
  kenh_ban ENUM('online', 'tai_quay') NOT NULL DEFAULT 'online',
  khuyen_mai_id INT NULL,
  ten_khach_le VARCHAR(120) DEFAULT '',
  sdt_khach_le VARCHAR(30) DEFAULT '',
  tien_ve INT NOT NULL DEFAULT 0,
  tien_combo INT NOT NULL DEFAULT 0,
  giam_gia INT NOT NULL DEFAULT 0,
  tong_tien INT NOT NULL DEFAULT 0,
  trang_thai ENUM('cho_thanh_toan', 'da_thanh_toan', 'da_su_dung', 'het_han', 'da_huy') NOT NULL DEFAULT 'cho_thanh_toan',
  han_giu_ghe DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE SET NULL,
  FOREIGN KEY (chi_nhanh_id) REFERENCES chi_nhanh(id),
  FOREIGN KEY (suat_chieu_id) REFERENCES suat_chieu(id),
  FOREIGN KEY (nhan_vien_id) REFERENCES nguoi_dung(id) ON DELETE SET NULL,
  FOREIGN KEY (khuyen_mai_id) REFERENCES khuyen_mai(id) ON DELETE SET NULL
);

CREATE TABLE ve (
  id INT AUTO_INCREMENT PRIMARY KEY,
  don_hang_id INT NOT NULL,
  suat_chieu_id INT NOT NULL,
  ghe_id INT NOT NULL,
  gia INT NOT NULL,
  ma_qr VARCHAR(100) NOT NULL UNIQUE,
  trang_thai ENUM('dang_giu', 'hop_le', 'da_su_dung', 'da_huy') NOT NULL DEFAULT 'dang_giu',
  so_lan_in INT NOT NULL DEFAULT 0,
  FOREIGN KEY (don_hang_id) REFERENCES don_hang(id) ON DELETE CASCADE,
  FOREIGN KEY (suat_chieu_id) REFERENCES suat_chieu(id),
  FOREIGN KEY (ghe_id) REFERENCES ghe(id)
);

CREATE TABLE chi_tiet_combo (
  id INT AUTO_INCREMENT PRIMARY KEY,
  don_hang_id INT NOT NULL,
  combo_id INT NOT NULL,
  so_luong INT NOT NULL,
  don_gia INT NOT NULL,
  da_giao TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (don_hang_id) REFERENCES don_hang(id) ON DELETE CASCADE,
  FOREIGN KEY (combo_id) REFERENCES combo(id)
);

CREATE TABLE thanh_toan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  don_hang_id INT NOT NULL,
  phuong_thuc ENUM('vnpay_sandbox', 'gia_lap', 'tien_mat', 'qr_tai_quay') NOT NULL,
  ma_giao_dich VARCHAR(80) NOT NULL UNIQUE,
  so_tien INT NOT NULL,
  trang_thai ENUM('cho', 'thanh_cong', 'that_bai') NOT NULL DEFAULT 'cho',
  ghi_chu VARCHAR(255) DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (don_hang_id) REFERENCES don_hang(id) ON DELETE CASCADE
);

CREATE TABLE yeu_cau_hoan_tien (
  id INT AUTO_INCREMENT PRIMARY KEY,
  don_hang_id INT NOT NULL UNIQUE,
  so_tien_goc INT NOT NULL,
  phi_huy INT NOT NULL DEFAULT 0,
  so_tien_hoan INT NOT NULL,
  ly_do VARCHAR(255) DEFAULT '',
  trang_thai ENUM('cho_xu_ly', 'da_hoan_tien') NOT NULL DEFAULT 'cho_xu_ly',
  nguoi_xu_ly_id INT NULL,
  thoi_diem_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  thoi_diem_xu_ly DATETIME NULL,
  FOREIGN KEY (don_hang_id) REFERENCES don_hang(id) ON DELETE CASCADE,
  FOREIGN KEY (nguoi_xu_ly_id) REFERENCES nguoi_dung(id) ON DELETE SET NULL
);

CREATE TABLE lich_su_in_ve (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ve_id INT NOT NULL,
  nhan_vien_id INT NULL,
  thoi_diem_in DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ve_id) REFERENCES ve(id) ON DELETE CASCADE,
  FOREIGN KEY (nhan_vien_id) REFERENCES nguoi_dung(id) ON DELETE SET NULL
);

CREATE TABLE danh_gia (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nguoi_dung_id INT NOT NULL,
  phim_id INT NOT NULL,
  diem TINYINT NOT NULL CHECK (diem BETWEEN 1 AND 5),
  noi_dung TEXT NOT NULL,
  trang_thai_duyet ENUM('da_duyet', 'cho_duyet', 'da_an') NOT NULL DEFAULT 'da_duyet',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_danh_gia (nguoi_dung_id, phim_id),
  FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE CASCADE,
  FOREIGN KEY (phim_id) REFERENCES phim(id) ON DELETE CASCADE
);

CREATE TABLE banner (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tieu_de VARCHAR(200) NOT NULL,
  mo_ta VARCHAR(255) DEFAULT '',
  hinh_anh VARCHAR(255) NOT NULL,
  lien_ket VARCHAR(255) DEFAULT '/',
  bat_dau DATE NOT NULL,
  ket_thuc DATE NOT NULL,
  thu_tu INT NOT NULL DEFAULT 0,
  trang_thai ENUM('hien_thi', 'an') NOT NULL DEFAULT 'hien_thi'
);

CREATE TABLE tin_tuc (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tieu_de VARCHAR(200) NOT NULL,
  tom_tat VARCHAR(255) DEFAULT '',
  noi_dung TEXT NOT NULL,
  hinh_anh VARCHAR(255) DEFAULT '',
  loai ENUM('khuyen_mai', 'tin_tuc', 'su_kien') NOT NULL DEFAULT 'khuyen_mai',
  ngay_dang DATE NOT NULL,
  trang_thai ENUM('hien_thi', 'an') NOT NULL DEFAULT 'hien_thi'
);
