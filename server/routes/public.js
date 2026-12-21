const express = require('express');
const { query, nowLocalISO } = require('../db');
const { getConfig } = require('../utils/helpers');

const router = express.Router();

// Active branches (FR-40, FR-42)
router.get('/branches', async (req, res) => {
  try {
    const branches = await query(`
      SELECT c.*,
             (SELECT COUNT(*) FROM dbo.phong_chieu p WHERE p.chi_nhanh_id = c.id AND p.trang_thai = N'hoat_dong') AS so_phong
      FROM dbo.chi_nhanh c
      WHERE c.trang_thai = N'hoat_dong'
      ORDER BY c.id ASC
    `);
    res.json(branches);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Active banners (FR-48)
router.get('/banners', async (req, res) => {
  try {
    const today = nowLocalISO().slice(0, 10);
    const banners = await query(
      `SELECT * FROM dbo.banner
       WHERE trang_thai = N'hien_thi' AND bat_dau <= @today AND ket_thuc >= @today
       ORDER BY thu_tu ASC, id DESC`,
      { today }
    );
    res.json(banners);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// News / Promotions (FR-48)
router.get('/news', async (req, res) => {
  try {
    const { loai } = req.query;
    const params = {};
    let sql = `SELECT * FROM dbo.tin_tuc WHERE trang_thai = N'hien_thi'`;
    if (loai) {
      sql += ` AND loai = @loai`;
      params.loai = String(loai);
    }
    sql += ` ORDER BY ngay_dang DESC, id DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ticket pricing matrix (FR-23)
router.get('/prices', async (req, res) => {
  try {
    const prices = await query(`SELECT * FROM dbo.bang_gia ORDER BY loai_ngay, loai_ghe`);
    const hotline = await getConfig('hotline', '1900 6868');
    const cancelMinHours = Number(await getConfig('cancel_min_hours', '4'));
    const cancelFeePercent = Number(await getConfig('cancel_fee_percent', '10'));
    res.json({ prices, config: { hotline, cancelMinHours, cancelFeePercent } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Combos (FR-49)
router.get('/combos', async (req, res) => {
  try {
    res.json(await query(`SELECT * FROM dbo.combo WHERE trang_thai = N'dang_ban' ORDER BY gia ASC`));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Active public promo codes list
router.get('/promotions', async (req, res) => {
  try {
    const today = nowLocalISO().slice(0, 10);
    const rows = await query(
      `SELECT id, ma, mo_ta, loai_giam, muc_giam, giam_toi_da, don_toi_thieu, han_dung, so_luot_toi_da, da_su_dung
       FROM dbo.khuyen_mai
       WHERE trang_thai = N'hoat_dong' AND han_dung >= @today AND da_su_dung < so_luot_toi_da
       ORDER BY han_dung ASC`,
      { today }
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Genres list (FR-06)
router.get('/genres', async (req, res) => {
  try {
    const rows = await query(`SELECT the_loai FROM dbo.phim WHERE is_deleted = 0 AND trang_thai <> N'ngung_chieu'`);
    const set = new Set();
    for (const r of rows) {
      r.the_loai.split(',').map((g) => g.trim()).filter(Boolean).forEach((g) => set.add(g));
    }
    res.json(Array.from(set).sort((a, b) => a.localeCompare(b, 'vi')));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Movies list (FR-05, FR-06, FR-42)
router.get('/movies', async (req, res) => {
  try {
    const { status, search, genre, branchId } = req.query;
    const now = nowLocalISO();
    const params = { now };
    let sql = `
      SELECT p.*,
             COALESCE((SELECT ROUND(AVG(CAST(d.diem AS FLOAT)), 1) FROM dbo.danh_gia d WHERE d.phim_id = p.id AND d.trang_thai_duyet = N'da_duyet'), 0) AS diem_tb,
             (SELECT COUNT(*) FROM dbo.danh_gia d WHERE d.phim_id = p.id AND d.trang_thai_duyet = N'da_duyet') AS so_danh_gia
      FROM dbo.phim p
      WHERE p.is_deleted = 0 AND p.trang_thai <> N'ngung_chieu'
    `;
    if (status && status !== 'all') {
      sql += ` AND p.trang_thai = @status`;
      params.status = String(status);
    }
    if (search && String(search).trim()) {
      sql += ` AND p.ten LIKE @search`;
      params.search = `%${String(search).trim()}%`;
    }
    if (genre && genre !== 'all') {
      sql += ` AND p.the_loai LIKE @genre`;
      params.genre = `%${String(genre)}%`;
    }
    if (branchId && (status === 'dang_chieu' || status === 'dac_biet')) {
      sql += ` AND EXISTS (
        SELECT 1 FROM dbo.suat_chieu s
        JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
        WHERE s.phim_id = p.id
          AND ph.chi_nhanh_id = @branchId
          AND s.trang_thai = N'mo_ban'
          AND s.gio_bat_dau >= @now
      )`;
      params.branchId = Number(branchId);
    }
    sql += ` ORDER BY p.nhan_hot DESC, p.ngay_khoi_chieu DESC, p.id DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Movie detail + reviews (FR-07, FR-47)
router.get('/movies/:id', async (req, res) => {
  try {
    const movieId = Number(req.params.id);
    const rows = await query(
      `SELECT p.*,
              COALESCE((SELECT ROUND(AVG(CAST(d.diem AS FLOAT)), 1) FROM dbo.danh_gia d WHERE d.phim_id = p.id AND d.trang_thai_duyet = N'da_duyet'), 0) AS diem_tb,
              (SELECT COUNT(*) FROM dbo.danh_gia d WHERE d.phim_id = p.id AND d.trang_thai_duyet = N'da_duyet') AS so_danh_gia
       FROM dbo.phim p
       WHERE p.id = @movieId AND p.is_deleted = 0`,
      { movieId }
    );
    const movie = rows[0];
    if (!movie) return res.status(404).json({ error: 'Không tìm thấy phim.' });

    const reviews = await query(
      `SELECT d.id, d.diem, d.noi_dung, d.created_at, u.ho_ten
       FROM dbo.danh_gia d
       JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
       WHERE d.phim_id = @movieId AND d.trang_thai_duyet = N'da_duyet'
       ORDER BY d.id DESC`,
      { movieId }
    );
    res.json({ ...movie, reviews });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Showtimes (FR-08)
router.get('/showtimes', async (req, res) => {
  try {
    const { branchId, date, movieId } = req.query;
    const now = nowLocalISO();
    const params = { now };
    let sql = `
      SELECT s.id, s.phim_id, s.phong_id, s.gio_bat_dau, s.gio_ket_thuc, s.gia_thuong, s.gia_vip, s.trang_thai,
             p.ten AS ten_phim, p.poster, p.thoi_luong, p.the_loai, p.do_tuoi, p.dinh_dang,
             ph.ten_phong, ph.chi_nhanh_id,
             c.ten AS ten_chi_nhanh,
             (SELECT COUNT(*) FROM dbo.ghe g WHERE g.phong_id = s.phong_id) AS tong_ghe,
             (SELECT COUNT(*) FROM dbo.ve v WHERE v.suat_chieu_id = s.id AND v.trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung')) AS ghe_da_dat
      FROM dbo.suat_chieu s
      JOIN dbo.phim p ON p.id = s.phim_id
      JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
      JOIN dbo.chi_nhanh c ON c.id = ph.chi_nhanh_id
      WHERE s.trang_thai = N'mo_ban'
        AND p.is_deleted = 0
        AND s.gio_bat_dau >= @now
    `;
    if (branchId) { sql += ` AND ph.chi_nhanh_id = @branchId`; params.branchId = Number(branchId); }
    if (date) { sql += ` AND CAST(s.gio_bat_dau AS DATE) = @date`; params.date = String(date); }
    if (movieId) { sql += ` AND s.phim_id = @movieId`; params.movieId = Number(movieId); }
    sql += ` ORDER BY s.gio_bat_dau ASC`;
    const rows = (await query(sql, params)).map((r) => ({
      ...r,
      ghe_con_trong: Math.max(0, r.tong_ghe - r.ghe_da_dat),
    }));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Simulated email log viewer
router.get('/email-logs', async (req, res) => {
  try {
    const { email } = req.query;
    const params = {};
    let sql = `SELECT TOP (30) * FROM dbo.email_log`;
    if (email) {
      sql += ` WHERE nguoi_nhan = @email`;
      params.email = String(email).trim().toLowerCase();
    }
    sql += ` ORDER BY id DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
