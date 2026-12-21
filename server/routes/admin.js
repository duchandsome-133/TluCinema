const express = require('express');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const { query, queryOne, exec, insertGetId, transaction, nowLocalISO } = require('../db');
const { requireRole, sanitizeUser } = require('../auth');
const { sendMail } = require('../services/mailer');
const { addMinutesLocal, getTicketPrices, getOrderDetail } = require('../utils/helpers');

const router = express.Router();
router.use(requireRole('quan_tri'));

// ===== DASHBOARD SUMMARY =====
router.get('/summary', async (req, res) => {
  try {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const params = branchId ? { branchId } : {};
    const whereBranch = branchId ? ` AND d.chi_nhanh_id = @branchId` : '';
    const stats = await queryOne(
      `SELECT
         COALESCE(SUM(CASE WHEN d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN d.tong_tien ELSE 0 END), 0) AS doanh_thu,
         SUM(CASE WHEN d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN 1 ELSE 0 END) AS don_thanh_cong,
         SUM(CASE WHEN d.trang_thai = N'da_huy' THEN 1 ELSE 0 END) AS don_huy,
         SUM(CASE WHEN d.kenh_ban = N'online' AND d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN 1 ELSE 0 END) AS don_online,
         SUM(CASE WHEN d.kenh_ban = N'tai_quay' AND d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN 1 ELSE 0 END) AS don_tai_quay
       FROM dbo.don_hang d
       WHERE 1=1 ${whereBranch}`,
      params
    );
    const totalMovies = (await queryOne(`SELECT COUNT(*) AS c FROM dbo.phim WHERE is_deleted = 0`)).c;
    const totalCustomers = (await queryOne(`SELECT COUNT(*) AS c FROM dbo.nguoi_dung WHERE vai_tro = N'khach_hang'`)).c;
    const pendingRefunds = (await queryOne(`SELECT COUNT(*) AS c FROM dbo.yeu_cau_hoan_tien WHERE trang_thai = N'cho_xu_ly'`)).c;
    const totalTickets = (await queryOne(
      `SELECT COUNT(*) AS c FROM dbo.ve v
       JOIN dbo.don_hang d ON d.id = v.don_hang_id
       WHERE v.trang_thai IN (N'hop_le', N'da_su_dung') ${whereBranch}`,
      params
    )).c;

    res.json({
      doanh_thu: stats.doanh_thu || 0,
      don_thanh_cong: stats.don_thanh_cong || 0,
      don_huy: stats.don_huy || 0,
      don_online: stats.don_online || 0,
      don_tai_quay: stats.don_tai_quay || 0,
      tong_phim: totalMovies,
      tong_khach_hang: totalCustomers,
      hoan_tien_cho_xu_ly: pendingRefunds,
      tong_ve_ban: totalTickets,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-40: BRANCHES =====
router.get('/branches', async (req, res) => {
  try {
    res.json(await query(`
      SELECT c.*,
             (SELECT COUNT(*) FROM dbo.phong_chieu p WHERE p.chi_nhanh_id = c.id) AS so_phong,
             (SELECT COUNT(*) FROM dbo.nguoi_dung u WHERE u.chi_nhanh_id = c.id AND u.vai_tro = N'nhan_vien') AS so_nhan_vien
      FROM dbo.chi_nhanh c
      ORDER BY c.id ASC
    `));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/branches', async (req, res) => {
  try {
    const { ten, dia_chi, so_dien_thoai, thanh_pho = 'Hà Nội', trang_thai = 'hoat_dong' } = req.body || {};
    if (!ten || !dia_chi || !so_dien_thoai) return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin chi nhánh.' });
    const id = await insertGetId(
      `INSERT INTO dbo.chi_nhanh (ten, dia_chi, so_dien_thoai, thanh_pho, trang_thai)
       OUTPUT INSERTED.id VALUES (@ten, @dia_chi, @sdt, @tp, @tt)`,
      { ten: String(ten).trim(), dia_chi: String(dia_chi).trim(), sdt: String(so_dien_thoai).trim(), tp: thanh_pho, tt: trang_thai }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.chi_nhanh WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/branches/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { ten, dia_chi, so_dien_thoai, thanh_pho = 'Hà Nội', trang_thai = 'hoat_dong' } = req.body || {};
    await exec(
      `UPDATE dbo.chi_nhanh SET ten=@ten, dia_chi=@dia_chi, so_dien_thoai=@sdt, thanh_pho=@tp, trang_thai=@tt WHERE id=@id`,
      { ten, dia_chi, sdt: so_dien_thoai, tp: thanh_pho, tt: trang_thai, id }
    );
    res.json(await queryOne(`SELECT * FROM dbo.chi_nhanh WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-20: MOVIES =====
router.get('/movies', async (req, res) => {
  try {
    res.json(await query(`SELECT * FROM dbo.phim WHERE is_deleted = 0 ORDER BY id DESC`));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/movies', async (req, res) => {
  try {
    const {
      ten, mo_ta = '', dao_dien = '', dien_vien = '', thoi_luong, the_loai,
      do_tuoi = 'P', ngay_khoi_chieu, dinh_dang = '2D Phụ đề',
      poster = '/assets/poster-action.jpg', trailer = '', nhan_hot = 0, trang_thai = 'dang_chieu',
    } = req.body || {};
    if (!ten || !thoi_luong || !the_loai || !ngay_khoi_chieu) return res.status(400).json({ error: 'Thiếu thông tin bắt buộc của phim.' });
    const id = await insertGetId(
      `INSERT INTO dbo.phim (ten, mo_ta, dao_dien, dien_vien, thoi_luong, the_loai, do_tuoi, ngay_khoi_chieu, dinh_dang, poster, trailer, nhan_hot, trang_thai)
       OUTPUT INSERTED.id
       VALUES (@ten, @mo_ta, @dao_dien, @dien_vien, @thoi_luong, @the_loai, @do_tuoi, @ngay_khoi_chieu, @dinh_dang, @poster, @trailer, @nhan_hot, @trang_thai)`,
      { ten, mo_ta, dao_dien, dien_vien, thoi_luong: Number(thoi_luong), the_loai, do_tuoi, ngay_khoi_chieu, dinh_dang, poster, trailer, nhan_hot: nhan_hot ? 1 : 0, trang_thai }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.phim WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/movies/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const old = await queryOne(`SELECT * FROM dbo.phim WHERE id = @id`, { id });
    if (!old) return res.status(404).json({ error: 'Không tìm thấy phim.' });
    const b = { ...old, ...req.body };
    await exec(
      `UPDATE dbo.phim SET ten=@ten, mo_ta=@mo_ta, dao_dien=@dao_dien, dien_vien=@dien_vien,
         thoi_luong=@thoi_luong, the_loai=@the_loai, do_tuoi=@do_tuoi, ngay_khoi_chieu=@ngay_khoi_chieu,
         dinh_dang=@dinh_dang, poster=@poster, trailer=@trailer, nhan_hot=@nhan_hot, trang_thai=@trang_thai
       WHERE id=@id`,
      {
        id, ten: b.ten, mo_ta: b.mo_ta, dao_dien: b.dao_dien, dien_vien: b.dien_vien,
        thoi_luong: Number(b.thoi_luong), the_loai: b.the_loai, do_tuoi: b.do_tuoi,
        ngay_khoi_chieu: String(b.ngay_khoi_chieu).slice(0, 10), dinh_dang: b.dinh_dang,
        poster: b.poster, trailer: b.trailer, nhan_hot: b.nhan_hot ? 1 : 0, trang_thai: b.trang_thai,
      }
    );
    res.json(await queryOne(`SELECT * FROM dbo.phim WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/movies/:id', async (req, res) => {
  try {
    await exec(`UPDATE dbo.phim SET is_deleted = 1, trang_thai = N'ngung_chieu' WHERE id = @id`, { id: Number(req.params.id) });
    res.json({ message: 'Đã xóa mềm phim thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-21: ROOMS & SEAT MAP =====
router.get('/rooms', async (req, res) => {
  try {
    res.json(await query(`
      SELECT p.*, c.ten AS ten_chi_nhanh,
             (SELECT COUNT(*) FROM dbo.ghe g WHERE g.phong_id = p.id) AS tong_ghe,
             (SELECT COUNT(*) FROM dbo.ghe g WHERE g.phong_id = p.id AND g.loai_ghe = N'vip') AS ghe_vip
      FROM dbo.phong_chieu p
      JOIN dbo.chi_nhanh c ON c.id = p.chi_nhanh_id
      ORDER BY p.chi_nhanh_id, p.id
    `));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/rooms/:id/seats', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const room = await queryOne(`SELECT * FROM dbo.phong_chieu WHERE id = @id`, { id });
    if (!room) return res.status(404).json({ error: 'Không tìm thấy phòng chiếu.' });
    const seats = await query(`SELECT * FROM dbo.ghe WHERE phong_id = @id ORDER BY hang, so`, { id });
    res.json({ room, seats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/rooms', async (req, res) => {
  try {
    const { chi_nhanh_id, ten_phong, so_hang, so_cot, vip_rows = ['D', 'E', 'F'] } = req.body || {};
    const rows = Number(so_hang);
    const cols = Number(so_cot);
    if (!chi_nhanh_id || !ten_phong || rows < 3 || rows > 14 || cols < 4 || cols > 16) {
      return res.status(400).json({ error: 'Thông tin phòng chiếu không hợp lệ (hàng: 3-14, cột: 4-16).' });
    }
    const roomId = await transaction(async (tx) => {
      const rid = await insertGetId(
        `INSERT INTO dbo.phong_chieu (chi_nhanh_id, ten_phong, so_hang, so_cot, trang_thai)
         OUTPUT INSERTED.id VALUES (@b, @name, @rows, @cols, N'hoat_dong')`,
        { b: Number(chi_nhanh_id), name: String(ten_phong).trim(), rows, cols },
        tx
      );
      for (let i = 0; i < rows; i++) {
        const hang = String.fromCharCode(65 + i);
        const type = vip_rows.includes(hang) ? 'vip' : 'thuong';
        for (let c = 1; c <= cols; c++) {
          await exec(
            `INSERT INTO dbo.ghe (phong_id, hang, so, loai_ghe) VALUES (@rid, @hang, @c, @type)`,
            { rid, hang, c, type },
            tx
          );
        }
      }
      return rid;
    });
    res.status(201).json(await queryOne(`SELECT * FROM dbo.phong_chieu WHERE id = @id`, { id: roomId }));
  } catch (err) {
    res.status(400).json({ error: err.number === 2627 ? 'Tên phòng đã tồn tại trong chi nhánh này.' : err.message });
  }
});

router.put('/seats/:id/toggle-type', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const seat = await queryOne(`SELECT * FROM dbo.ghe WHERE id = @id`, { id });
    if (!seat) return res.status(404).json({ error: 'Không tìm thấy ghế.' });
    const nextType = seat.loai_ghe === 'vip' ? 'thuong' : 'vip';
    await exec(`UPDATE dbo.ghe SET loai_ghe = @nextType WHERE id = @id`, { nextType, id });
    res.json({ ...seat, loai_ghe: nextType });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-22 & FR-35: SHOWTIMES =====
router.get('/showtimes', async (req, res) => {
  try {
    const { branchId, date } = req.query;
    const params = {};
    let sql = `
      SELECT TOP (150) s.*, p.ten AS ten_phim, p.thoi_luong, ph.ten_phong, ph.chi_nhanh_id, c.ten AS ten_chi_nhanh,
             (SELECT COUNT(*) FROM dbo.ve v WHERE v.suat_chieu_id = s.id AND v.trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung')) AS ghe_da_dat,
             (SELECT COUNT(*) FROM dbo.ghe g WHERE g.phong_id = s.phong_id) AS tong_ghe
      FROM dbo.suat_chieu s
      JOIN dbo.phim p ON p.id = s.phim_id
      JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
      JOIN dbo.chi_nhanh c ON c.id = ph.chi_nhanh_id
      WHERE 1=1
    `;
    if (branchId) { sql += ` AND ph.chi_nhanh_id = @branchId`; params.branchId = Number(branchId); }
    if (date) { sql += ` AND CAST(s.gio_bat_dau AS DATE) = @date`; params.date = String(date); }
    sql += ` ORDER BY s.gio_bat_dau DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// BR-05: 15-min cleaning buffer conflict check
router.post('/showtimes', async (req, res) => {
  try {
    const { phim_id, phong_id, gio_bat_dau, gia_thuong, gia_vip } = req.body || {};
    if (!phim_id || !phong_id || !gio_bat_dau) return res.status(400).json({ error: 'Vui lòng chọn phim, phòng và giờ bắt đầu.' });
    const movie = await queryOne(`SELECT * FROM dbo.phim WHERE id = @id AND is_deleted = 0`, { id: Number(phim_id) });
    if (!movie) return res.status(404).json({ error: 'Không tìm thấy phim.' });

    const startStr = String(gio_bat_dau).replace('T', ' ').slice(0, 16) + ':00';
    const startDate = new Date(startStr.replace(' ', 'T'));
    if (isNaN(startDate.getTime())) return res.status(400).json({ error: 'Định dạng thời gian không hợp lệ.' });

    const endStr = addMinutesLocal(startDate, movie.thoi_luong);
    const checkStart = addMinutesLocal(startDate, -15);
    const checkEnd = addMinutesLocal(startDate, movie.thoi_luong + 15);

    const conflict = await queryOne(
      `SELECT TOP (1) s.*, p.ten AS ten_phim FROM dbo.suat_chieu s
       JOIN dbo.phim p ON p.id = s.phim_id
       WHERE s.phong_id = @phongId AND s.trang_thai = N'mo_ban'
         AND s.gio_bat_dau < @checkEnd AND s.gio_ket_thuc > @checkStart`,
      { phongId: Number(phong_id), checkEnd, checkStart }
    );
    if (conflict) {
      return res.status(409).json({
        error: `Trùng lịch chiếu (cần cách nhau ít nhất 15 phút dọn phòng). Đang có suất "${conflict.ten_phim}" (${String(conflict.gio_bat_dau).slice(11, 16)} - ${String(conflict.gio_ket_thuc).slice(11, 16)}).`,
      });
    }

    const autoPrices = await getTicketPrices(startStr);
    const id = await insertGetId(
      `INSERT INTO dbo.suat_chieu (phim_id, phong_id, gio_bat_dau, gio_ket_thuc, gia_thuong, gia_vip, trang_thai)
       OUTPUT INSERTED.id VALUES (@mid, @rid, @start, @end, @gt, @gv, N'mo_ban')`,
      { mid: movie.id, rid: Number(phong_id), start: startStr, end: endStr, gt: Number(gia_thuong || autoPrices.thuong), gv: Number(gia_vip || autoPrices.vip) }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.suat_chieu WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-35: Bulk cancel showtime + full refunds
router.post('/showtimes/:id/cancel-all', async (req, res) => {
  const showtimeId = Number(req.params.id);
  const { ly_do = 'Rạp hủy suất chiếu đột xuất' } = req.body || {};
  let affected = 0;
  const emailsToSend = [];
  try {
    await transaction(async (tx) => {
      const show = await queryOne(`SELECT * FROM dbo.suat_chieu WHERE id = @id`, { id: showtimeId }, tx);
      if (!show) throw { status: 404, message: 'Không tìm thấy suất chiếu.' };
      if (show.trang_thai === 'da_huy') throw { status: 400, message: 'Suất chiếu đã được hủy trước đó.' };

      const now = nowLocalISO();
      await exec(`UPDATE dbo.suat_chieu SET trang_thai = N'da_huy' WHERE id = @id`, { id: showtimeId }, tx);
      const orders = await query(
        `SELECT d.*, u.email, u.ho_ten FROM dbo.don_hang d
         LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
         WHERE d.suat_chieu_id = @id AND d.trang_thai IN (N'cho_thanh_toan', N'da_thanh_toan')`,
        { id: showtimeId },
        tx
      );
      for (const o of orders) {
        const wasPaid = o.trang_thai === 'da_thanh_toan';
        await exec(`UPDATE dbo.don_hang SET trang_thai = N'da_huy', updated_at = @now WHERE id = @id`, { now, id: o.id }, tx);
        await exec(`UPDATE dbo.ve SET trang_thai = N'da_huy' WHERE don_hang_id = @id`, { id: o.id }, tx);
        if (wasPaid) {
          await exec(
            `IF NOT EXISTS (SELECT 1 FROM dbo.yeu_cau_hoan_tien WHERE don_hang_id = @oid)
             INSERT INTO dbo.yeu_cau_hoan_tien (don_hang_id, so_tien_goc, phi_huy, so_tien_hoan, ly_do, trang_thai)
             VALUES (@oid, @amt, 0, @amt, @lyDo, N'cho_xu_ly')`,
            { oid: o.id, amt: o.tong_tien, lyDo: `Hủy hàng loạt do rạp: ${ly_do}` },
            tx
          );
          if (o.email) {
            emailsToSend.push({
              to: o.email,
              subject: `[TLU Cinema] Thông báo hủy suất chiếu & hoàn tiền 100% #${o.ma_dat_ve}`,
              body: `Xin lỗi ${o.ho_ten}, suất chiếu cho đơn #${o.ma_dat_ve} đã bị hủy do: ${ly_do}. Hoàn tiền 100% (${Number(o.tong_tien).toLocaleString('vi-VN')}đ).`,
              type: 'hoan_tien',
            });
          }
        }
        await exec(
          `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
           VALUES (@oid, @old, N'da_huy', @note, @actor)`,
          { oid: o.id, old: o.trang_thai, note: `Rạp hủy suất chiếu: ${ly_do}`, actor: req.user.ho_ten },
          tx
        );
        affected++;
      }
    });
    for (const m of emailsToSend) await sendMail(m);
    res.json({ message: `Đã hủy suất chiếu và xử lý ${affected} đơn hàng liên quan.`, affected });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ===== FR-23: PRICING MATRIX & CONFIG =====
router.get('/prices', async (req, res) => {
  try {
    const prices = await query(`SELECT * FROM dbo.bang_gia ORDER BY loai_ngay, loai_ghe`);
    const configs = await query(`SELECT * FROM dbo.cau_hinh`);
    res.json({ prices, configs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/prices', async (req, res) => {
  try {
    const { items = [] } = req.body || {};
    await transaction(async (tx) => {
      for (const it of items) {
        await exec(
          `UPDATE dbo.bang_gia SET gia = @gia WHERE loai_ghe = @lg AND loai_ngay = @ln`,
          { gia: Number(it.gia), lg: it.loai_ghe, ln: it.loai_ngay },
          tx
        );
      }
    });
    res.json({ message: 'Cập nhật bảng giá thành công.', prices: await query(`SELECT * FROM dbo.bang_gia`) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/config', async (req, res) => {
  try {
    const { key, value } = req.body || {};
    if (!key) return res.status(400).json({ error: 'Thiếu khóa cấu hình.' });
    await exec(`UPDATE dbo.cau_hinh SET gia_tri = @val WHERE khoa = @key`, { val: String(value), key: String(key) });
    res.json({ message: 'Cập nhật cấu hình thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-24: PROMO CODES =====
router.get('/promos', async (req, res) => {
  try { res.json(await query(`SELECT * FROM dbo.khuyen_mai ORDER BY id DESC`)); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/promos', async (req, res) => {
  try {
    const { ma, mo_ta = '', loai_giam = 'phan_tram', muc_giam, giam_toi_da = null, don_toi_thieu = 0, han_dung, so_luot_toi_da = 100 } = req.body || {};
    if (!ma || !muc_giam || !han_dung) return res.status(400).json({ error: 'Thiếu thông tin mã giảm giá.' });
    const id = await insertGetId(
      `INSERT INTO dbo.khuyen_mai (ma, mo_ta, loai_giam, muc_giam, giam_toi_da, don_toi_thieu, han_dung, so_luot_toi_da, trang_thai)
       OUTPUT INSERTED.id VALUES (@ma, @mo_ta, @loai, @muc, @max, @min, @han, @luot, N'hoat_dong')`,
      { ma: String(ma).trim().toUpperCase(), mo_ta, loai: loai_giam, muc: Number(muc_giam), max: giam_toi_da ? Number(giam_toi_da) : null, min: Number(don_toi_thieu), han: han_dung, luot: Number(so_luot_toi_da) }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.khuyen_mai WHERE id = @id`, { id }));
  } catch (err) {
    res.status(400).json({ error: err.number === 2627 ? 'Mã giảm giá đã tồn tại.' : err.message });
  }
});

router.put('/promos/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const p = await queryOne(`SELECT * FROM dbo.khuyen_mai WHERE id = @id`, { id });
    if (!p) return res.status(404).json({ error: 'Không tìm thấy mã.' });
    const next = p.trang_thai === 'hoat_dong' ? 'tam_ngung' : 'hoat_dong';
    await exec(`UPDATE dbo.khuyen_mai SET trang_thai = @next WHERE id = @id`, { next, id });
    res.json({ ...p, trang_thai: next });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-25 & FR-43: USERS & STAFF =====
router.get('/users', async (req, res) => {
  try {
    const params = {};
    let sql = `SELECT u.*, c.ten AS ten_chi_nhanh FROM dbo.nguoi_dung u LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id WHERE 1=1`;
    if (req.query.role) { sql += ` AND u.vai_tro = @role`; params.role = String(req.query.role); }
    sql += ` ORDER BY u.id DESC`;
    res.json((await query(sql, params)).map(sanitizeUser));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/staff', async (req, res) => {
  try {
    const { ho_ten, email, mat_khau, so_dien_thoai = '', chi_nhanh_id } = req.body || {};
    if (!ho_ten || !email || !mat_khau || !chi_nhanh_id) return res.status(400).json({ error: 'Thiếu thông tin nhân viên hoặc chi nhánh.' });
    const cleanEmail = String(email).trim().toLowerCase();
    if (await queryOne(`SELECT id FROM dbo.nguoi_dung WHERE email = @email`, { email: cleanEmail })) {
      return res.status(409).json({ error: 'Email đã tồn tại.' });
    }
    const hash = bcrypt.hashSync(String(mat_khau), 10);
    const id = await insertGetId(
      `INSERT INTO dbo.nguoi_dung (ho_ten, email, so_dien_thoai, mat_khau_hash, vai_tro, chi_nhanh_id, trang_thai)
       OUTPUT INSERTED.id VALUES (@ten, @email, @sdt, @hash, N'nhan_vien', @bid, N'hoat_dong')`,
      { ten: String(ho_ten).trim(), email: cleanEmail, sdt: String(so_dien_thoai).trim(), hash, bid: Number(chi_nhanh_id) }
    );
    const row = await queryOne(`SELECT u.*, c.ten AS ten_chi_nhanh FROM dbo.nguoi_dung u LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id WHERE u.id = @id`, { id });
    res.status(201).json(sanitizeUser(row));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id/branch', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bid = req.body?.chi_nhanh_id ? Number(req.body.chi_nhanh_id) : null;
    await exec(`UPDATE dbo.nguoi_dung SET chi_nhanh_id = @bid WHERE id = @id`, { bid, id });
    const row = await queryOne(`SELECT u.*, c.ten AS ten_chi_nhanh FROM dbo.nguoi_dung u LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id WHERE u.id = @id`, { id });
    res.json(sanitizeUser(row));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id/toggle-status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) return res.status(400).json({ error: 'Không thể tự khóa tài khoản của chính mình.' });
    const u = await queryOne(`SELECT * FROM dbo.nguoi_dung WHERE id = @id`, { id });
    if (!u) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    const next = u.trang_thai === 'hoat_dong' ? 'bi_khoa' : 'hoat_dong';
    await exec(`UPDATE dbo.nguoi_dung SET trang_thai = @next WHERE id = @id`, { next, id });
    res.json(sanitizeUser({ ...u, trang_thai: next }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-34: REFUNDS =====
router.get('/refunds', async (req, res) => {
  try {
    res.json(await query(`
      SELECT y.*, d.ma_dat_ve, d.tong_tien AS don_tong_tien, d.created_at AS ngay_dat,
             u.ho_ten AS ten_khach_hang, u.email AS email_khach_hang,
             p.ten AS ten_phim, c.ten AS ten_chi_nhanh, xl.ho_ten AS ten_nguoi_xu_ly
      FROM dbo.yeu_cau_hoan_tien y
      JOIN dbo.don_hang d ON d.id = y.don_hang_id
      JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
      JOIN dbo.phim p ON p.id = s.phim_id
      JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
      LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
      LEFT JOIN dbo.nguoi_dung xl ON xl.id = y.nguoi_xu_ly_id
      ORDER BY y.trang_thai ASC, y.id DESC
    `));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/refunds/:id/complete', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = await queryOne(
      `SELECT y.*, d.ma_dat_ve, u.email, u.ho_ten
       FROM dbo.yeu_cau_hoan_tien y
       JOIN dbo.don_hang d ON d.id = y.don_hang_id
       LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
       WHERE y.id = @id`,
      { id }
    );
    if (!row) return res.status(404).json({ error: 'Không tìm thấy yêu cầu hoàn tiền.' });
    if (row.trang_thai === 'da_hoan_tien') return res.status(400).json({ error: 'Yêu cầu đã được xử lý trước đó.' });
    await exec(
      `UPDATE dbo.yeu_cau_hoan_tien SET trang_thai = N'da_hoan_tien', nguoi_xu_ly_id = @uid, thoi_diem_xu_ly = @now WHERE id = @id`,
      { uid: req.user.id, now: nowLocalISO(), id }
    );
    if (row.email) {
      await sendMail({
        to: row.email,
        subject: `[TLU Cinema] Đã hoàn tiền cho đơn #${row.ma_dat_ve}`,
        body: `Xin chào ${row.ho_ten}, khoản hoàn tiền ${Number(row.so_tien_hoan).toLocaleString('vi-VN')}đ cho đơn vé #${row.ma_dat_ve} đã được xử lý hoàn tất.`,
        type: 'hoan_tien',
      });
    }
    res.json({ message: 'Đã cập nhật trạng thái hoàn tiền và gửi email cho khách.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-36..FR-39: ORDERS & PAYMENTS =====
router.get('/orders', async (req, res) => {
  try {
    const { branchId, status, channel, search, date, movieId } = req.query;
    const params = {};
    let sql = `
      SELECT TOP (200) d.*,
             c.ten AS ten_chi_nhanh, p.ten AS ten_phim, s.gio_bat_dau, ph.ten_phong,
             COALESCE(u.ho_ten, d.ten_khach_le, N'Khách lẻ') AS ten_khach,
             COALESCE(u.email, N'') AS email_khach,
             nv.ho_ten AS ten_nhan_vien,
             (SELECT COUNT(*) FROM dbo.ve v WHERE v.don_hang_id = d.id) AS so_ve
      FROM dbo.don_hang d
      JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
      JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
      JOIN dbo.phim p ON p.id = s.phim_id
      JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
      LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
      LEFT JOIN dbo.nguoi_dung nv ON nv.id = d.nhan_vien_id
      WHERE 1=1
    `;
    if (branchId) { sql += ` AND d.chi_nhanh_id = @branchId`; params.branchId = Number(branchId); }
    if (status && status !== 'all') { sql += ` AND d.trang_thai = @status`; params.status = String(status); }
    if (channel && channel !== 'all') { sql += ` AND d.kenh_ban = @channel`; params.channel = String(channel); }
    if (date) { sql += ` AND CAST(d.created_at AS DATE) = @date`; params.date = String(date); }
    if (movieId) { sql += ` AND s.phim_id = @movieId`; params.movieId = Number(movieId); }
    if (search && String(search).trim()) {
      sql += ` AND (d.ma_dat_ve LIKE @q OR u.email LIKE @q OR u.ho_ten LIKE @q OR d.ten_khach_le LIKE @q)`;
      params.q = `%${String(search).trim()}%`;
    }
    sql += ` ORDER BY d.id DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/orders/:id', async (req, res) => {
  try {
    const detail = await getOrderDetail(Number(req.params.id));
    if (!detail) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', async (req, res) => {
  try {
    res.json(await query(`
      SELECT TOP (150) t.*, d.ma_dat_ve, d.kenh_ban, c.ten AS ten_chi_nhanh
      FROM dbo.thanh_toan t
      JOIN dbo.don_hang d ON d.id = t.don_hang_id
      JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
      ORDER BY t.id DESC
    `));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/orders/export/xlsx', async (req, res) => {
  try {
    const rows = await query(`
      SELECT d.ma_dat_ve, c.ten AS ten_chi_nhanh, p.ten AS ten_phim, s.gio_bat_dau,
             COALESCE(u.ho_ten, d.ten_khach_le, N'Khách lẻ') AS ten_khach,
             COALESCE(u.email, N'') AS email_khach,
             d.kenh_ban, d.tien_ve, d.tien_combo, d.giam_gia, d.tong_tien, d.trang_thai, d.created_at
      FROM dbo.don_hang d
      JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
      JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
      JOIN dbo.phim p ON p.id = s.phim_id
      LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
      ORDER BY d.id DESC
    `);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Danh sách đơn hàng');
    ws.columns = [
      { header: 'Mã đặt vé', key: 'ma_dat_ve', width: 14 },
      { header: 'Chi nhánh', key: 'ten_chi_nhanh', width: 20 },
      { header: 'Phim', key: 'ten_phim', width: 28 },
      { header: 'Suất chiếu', key: 'gio_bat_dau', width: 20 },
      { header: 'Khách hàng', key: 'ten_khach', width: 22 },
      { header: 'Email', key: 'email_khach', width: 25 },
      { header: 'Kênh bán', key: 'kenh_ban', width: 12 },
      { header: 'Tiền vé', key: 'tien_ve', width: 14 },
      { header: 'Tiền combo', key: 'tien_combo', width: 14 },
      { header: 'Giảm giá', key: 'giam_gia', width: 12 },
      { header: 'Tổng tiền', key: 'tong_tien', width: 14 },
      { header: 'Trạng thái', key: 'trang_thai', width: 16 },
      { header: 'Ngày tạo', key: 'created_at', width: 20 },
    ];
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF03599D' } };
    ws.addRows(rows);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="TLU_Cinema_DonHang.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-26 & FR-45: REVENUE REPORTS =====
router.get('/reports/revenue', async (req, res) => {
  try {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const params = branchId ? { branchId } : {};
    const whereBranch = branchId ? ` AND d.chi_nhanh_id = @branchId` : '';

    const byDate = await query(
      `SELECT CONVERT(VARCHAR(10), d.created_at, 23) AS ngay,
              SUM(d.tong_tien) AS doanh_thu,
              SUM(d.tien_ve) AS doanh_thu_ve,
              SUM(d.tien_combo) AS doanh_thu_combo,
              COUNT(*) AS so_don
       FROM dbo.don_hang d
       WHERE d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') ${whereBranch}
       GROUP BY CONVERT(VARCHAR(10), d.created_at, 23)
       ORDER BY ngay ASC`,
      params
    );

    const byMovie = await query(
      `SELECT p.ten AS ten_phim,
              SUM(d.tong_tien) AS doanh_thu,
              COUNT(DISTINCT d.id) AS so_don,
              (SELECT COUNT(*) FROM dbo.ve v
               JOIN dbo.don_hang dx ON dx.id = v.don_hang_id
               JOIN dbo.suat_chieu sx ON sx.id = dx.suat_chieu_id
               WHERE sx.phim_id = p.id AND v.trang_thai IN (N'hop_le', N'da_su_dung') ${branchId ? `AND dx.chi_nhanh_id = @branchId` : ''}) AS so_ve
       FROM dbo.don_hang d
       JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
       JOIN dbo.phim p ON p.id = s.phim_id
       WHERE d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') ${whereBranch}
       GROUP BY p.id, p.ten
       ORDER BY doanh_thu DESC`,
      params
    );

    const byBranch = await query(`
      SELECT c.ten AS ten_chi_nhanh,
             COALESCE(SUM(CASE WHEN d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN d.tong_tien ELSE 0 END), 0) AS doanh_thu,
             SUM(CASE WHEN d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') THEN 1 ELSE 0 END) AS so_don
      FROM dbo.chi_nhanh c
      LEFT JOIN dbo.don_hang d ON d.chi_nhanh_id = c.id
      GROUP BY c.id, c.ten
      ORDER BY doanh_thu DESC
    `);

    const byChannel = await query(
      `SELECT d.kenh_ban, SUM(d.tong_tien) AS doanh_thu, COUNT(*) AS so_don
       FROM dbo.don_hang d
       WHERE d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') ${whereBranch}
       GROUP BY d.kenh_ban`,
      params
    );

    res.json({ byDate, byMovie, byBranch, byChannel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/reports/revenue/export/xlsx', async (req, res) => {
  try {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const params = branchId ? { branchId } : {};
    const whereBranch = branchId ? ` AND d.chi_nhanh_id = @branchId` : '';

    const byMovie = await query(
      `SELECT p.ten AS ten_phim, COUNT(*) AS so_don, SUM(d.tien_ve) AS tien_ve,
              SUM(d.tien_combo) AS tien_combo, SUM(d.giam_gia) AS giam_gia, SUM(d.tong_tien) AS doanh_thu
       FROM dbo.don_hang d
       JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
       JOIN dbo.phim p ON p.id = s.phim_id
       WHERE d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') ${whereBranch}
       GROUP BY p.id, p.ten ORDER BY doanh_thu DESC`,
      params
    );

    const byDate = await query(
      `SELECT CONVERT(VARCHAR(10), d.created_at, 23) AS ngay, COUNT(*) AS so_don, SUM(d.tong_tien) AS doanh_thu
       FROM dbo.don_hang d
       WHERE d.trang_thai IN (N'da_thanh_toan', N'da_su_dung') ${whereBranch}
       GROUP BY CONVERT(VARCHAR(10), d.created_at, 23) ORDER BY ngay ASC`,
      params
    );

    const wb = new ExcelJS.Workbook();
    const ws1 = wb.addWorksheet('Theo phim');
    ws1.columns = [
      { header: 'Tên phim', key: 'ten_phim', width: 32 },
      { header: 'Số đơn', key: 'so_don', width: 12 },
      { header: 'Tiền vé', key: 'tien_ve', width: 16 },
      { header: 'Tiền combo', key: 'tien_combo', width: 16 },
      { header: 'Giảm giá', key: 'giam_gia', width: 14 },
      { header: 'Tổng doanh thu', key: 'doanh_thu', width: 18 },
    ];
    ws1.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws1.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF03599D' } };
    ws1.addRows(byMovie);

    const ws2 = wb.addWorksheet('Theo ngày');
    ws2.columns = [
      { header: 'Ngày', key: 'ngay', width: 16 },
      { header: 'Số đơn', key: 'so_don', width: 12 },
      { header: 'Doanh thu', key: 'doanh_thu', width: 18 },
    ];
    ws2.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws2.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF03599D' } };
    ws2.addRows(byDate);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="TLU_Cinema_BaoCaoDoanhThu.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-49: COMBOS =====
router.get('/combos', async (req, res) => {
  try { res.json(await query(`SELECT * FROM dbo.combo ORDER BY id DESC`)); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/combos', async (req, res) => {
  try {
    const { ten, mo_ta = '', hinh_anh = '/assets/combo-default.svg', gia, trang_thai = 'dang_ban' } = req.body || {};
    if (!ten || !gia) return res.status(400).json({ error: 'Thiếu tên hoặc giá combo.' });
    const id = await insertGetId(
      `INSERT INTO dbo.combo (ten, mo_ta, hinh_anh, gia, trang_thai) OUTPUT INSERTED.id VALUES (@ten, @mo_ta, @hinh, @gia, @tt)`,
      { ten, mo_ta, hinh: hinh_anh, gia: Number(gia), tt: trang_thai }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.combo WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/combos/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const old = await queryOne(`SELECT * FROM dbo.combo WHERE id = @id`, { id });
    if (!old) return res.status(404).json({ error: 'Không tìm thấy combo.' });
    const b = { ...old, ...req.body };
    await exec(
      `UPDATE dbo.combo SET ten=@ten, mo_ta=@mo_ta, hinh_anh=@hinh, gia=@gia, trang_thai=@tt WHERE id=@id`,
      { id, ten: b.ten, mo_ta: b.mo_ta, hinh: b.hinh_anh, gia: Number(b.gia), tt: b.trang_thai }
    );
    res.json(await queryOne(`SELECT * FROM dbo.combo WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-48: BANNERS & NEWS =====
router.get('/banners', async (req, res) => {
  try { res.json(await query(`SELECT * FROM dbo.banner ORDER BY thu_tu ASC, id DESC`)); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/banners', async (req, res) => {
  try {
    const { tieu_de, mo_ta = '', hinh_anh = '/assets/banner-1.jpg', lien_ket = '/', bat_dau, ket_thuc, thu_tu = 0, trang_thai = 'hien_thi' } = req.body || {};
    const id = await insertGetId(
      `INSERT INTO dbo.banner (tieu_de, mo_ta, hinh_anh, lien_ket, bat_dau, ket_thuc, thu_tu, trang_thai)
       OUTPUT INSERTED.id VALUES (@tieu_de, @mo_ta, @hinh, @link, @bd, @kt, @thu_tu, @tt)`,
      { tieu_de, mo_ta, hinh: hinh_anh, link: lien_ket, bd: bat_dau, kt: ket_thuc, thu_tu: Number(thu_tu), tt: trang_thai }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.banner WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/banners/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const b = await queryOne(`SELECT * FROM dbo.banner WHERE id = @id`, { id });
    if (!b) return res.status(404).json({ error: 'Không tìm thấy banner.' });
    const next = b.trang_thai === 'hien_thi' ? 'an' : 'hien_thi';
    await exec(`UPDATE dbo.banner SET trang_thai = @next WHERE id = @id`, { next, id });
    res.json({ ...b, trang_thai: next });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/news', async (req, res) => {
  try { res.json(await query(`SELECT * FROM dbo.tin_tuc ORDER BY id DESC`)); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/news', async (req, res) => {
  try {
    const { tieu_de, tom_tat = '', noi_dung = '', hinh_anh = '/assets/banner-2.jpg', loai = 'khuyen_mai', ngay_dang = nowLocalISO().slice(0, 10) } = req.body || {};
    const id = await insertGetId(
      `INSERT INTO dbo.tin_tuc (tieu_de, tom_tat, noi_dung, hinh_anh, loai, ngay_dang, trang_thai)
       OUTPUT INSERTED.id VALUES (@tieu_de, @tom_tat, @noi_dung, @hinh, @loai, @ngay, N'hien_thi')`,
      { tieu_de, tom_tat, noi_dung, hinh: hinh_anh, loai, ngay: ngay_dang }
    );
    res.status(201).json(await queryOne(`SELECT * FROM dbo.tin_tuc WHERE id = @id`, { id }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/news/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const n = await queryOne(`SELECT * FROM dbo.tin_tuc WHERE id = @id`, { id });
    if (!n) return res.status(404).json({ error: 'Không tìm thấy tin.' });
    const next = n.trang_thai === 'hien_thi' ? 'an' : 'hien_thi';
    await exec(`UPDATE dbo.tin_tuc SET trang_thai = @next WHERE id = @id`, { next, id });
    res.json({ ...n, trang_thai: next });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== FR-47: REVIEWS MODERATION =====
router.get('/reviews', async (req, res) => {
  try {
    res.json(await query(`
      SELECT d.*, u.ho_ten, u.email, p.ten AS ten_phim
      FROM dbo.danh_gia d
      JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
      JOIN dbo.phim p ON p.id = d.phim_id
      ORDER BY d.id DESC
    `));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/reviews/:id/status', async (req, res) => {
  try {
    const { trang_thai_duyet } = req.body || {};
    if (!['da_duyet', 'cho_duyet', 'da_an'].includes(trang_thai_duyet)) {
      return res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
    }
    await exec(`UPDATE dbo.danh_gia SET trang_thai_duyet = @st WHERE id = @id`, { st: trang_thai_duyet, id: Number(req.params.id) });
    res.json({ message: 'Cập nhật trạng thái bình luận thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
