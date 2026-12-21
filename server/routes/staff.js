const express = require('express');
const { query, queryOne, exec, insertGetId, transaction, nowLocalISO } = require('../db');
const { requireRole } = require('../auth');
const { releaseExpiredHolds } = require('../services/scheduler');
const {
  generateBookingCode,
  generateQRToken,
  generateTxnCode,
  getConfig,
  calculateDiscount,
  getOrderDetail,
} = require('../utils/helpers');

const router = express.Router();
router.use(requireRole('nhan_vien', 'quan_tri'));

function resolveBranchId(req) {
  if (req.user.vai_tro === 'nhan_vien') return req.user.chi_nhanh_id;
  return req.query.branchId || req.body?.chi_nhanh_id || null;
}

function inClause(prefix, ids, params) {
  return ids.map((id, i) => {
    const key = `${prefix}${i}`;
    params[key] = Number(id);
    return `@${key}`;
  }).join(',');
}

// FR-19: Lookup by booking code or QR
router.get('/lookup', async (req, res) => {
  try {
    await releaseExpiredHolds();
    const q = String(req.query.q || '').trim().toUpperCase();
    if (!q) return res.status(400).json({ error: 'Vui lòng nhập mã đặt vé hoặc quét mã QR.' });

    let order = await queryOne(`SELECT id, chi_nhanh_id FROM dbo.don_hang WHERE UPPER(ma_dat_ve) = @q`, { q });
    if (!order) {
      const ticket = await queryOne(`SELECT don_hang_id FROM dbo.ve WHERE UPPER(ma_qr) = @q`, { q });
      if (ticket) {
        order = await queryOne(`SELECT id, chi_nhanh_id FROM dbo.don_hang WHERE id = @id`, { id: ticket.don_hang_id });
      }
    }
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn vé khớp với mã này.' });
    if (req.user.vai_tro === 'nhan_vien' && order.chi_nhanh_id !== req.user.chi_nhanh_id) {
      return res.status(403).json({ error: 'Đơn vé này thuộc chi nhánh khác. Nhân viên chỉ được thao tác tại chi nhánh được gán.' });
    }
    res.json(await getOrderDetail(order.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Recent orders at branch
router.get('/orders', async (req, res) => {
  try {
    await releaseExpiredHolds();
    const branchId = resolveBranchId(req);
    const params = {};
    let sql = `
      SELECT TOP (40)
             d.id, d.ma_dat_ve, d.kenh_ban, d.tong_tien, d.trang_thai, d.created_at,
             COALESCE(u.ho_ten, d.ten_khach_le, N'Khách lẻ') AS ten_khach,
             p.ten AS ten_phim, s.gio_bat_dau, c.ten AS ten_chi_nhanh,
             (SELECT COUNT(*) FROM dbo.ve v WHERE v.don_hang_id = d.id) AS so_ve
      FROM dbo.don_hang d
      JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
      JOIN dbo.phim p ON p.id = s.phim_id
      JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
      LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
      WHERE 1=1
    `;
    if (branchId) { sql += ` AND d.chi_nhanh_id = @branchId`; params.branchId = Number(branchId); }
    sql += ` ORDER BY d.id DESC`;
    res.json(await query(sql, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-19: One-time ticket check-in
router.post('/orders/:id/checkin', async (req, res) => {
  const orderId = Number(req.params.id);
  try {
    await transaction(async (tx) => {
      const order = await queryOne(`SELECT * FROM dbo.don_hang WHERE id = @orderId`, { orderId }, tx);
      if (!order) throw { status: 404, message: 'Không tìm thấy đơn hàng.' };
      if (req.user.vai_tro === 'nhan_vien' && order.chi_nhanh_id !== req.user.chi_nhanh_id) {
        throw { status: 403, message: 'Không được phép soát vé của chi nhánh khác.' };
      }
      if (order.trang_thai === 'da_su_dung') {
        throw { status: 400, message: 'Vé này đã được sử dụng rồi (mỗi vé chỉ dùng 1 lần).' };
      }
      if (order.trang_thai !== 'da_thanh_toan') {
        throw { status: 400, message: 'Chỉ có thể soát vé cho đơn đã thanh toán.' };
      }
      const now = nowLocalISO();
      await exec(`UPDATE dbo.don_hang SET trang_thai = N'da_su_dung', updated_at = @now WHERE id = @orderId`, { now, orderId }, tx);
      await exec(`UPDATE dbo.ve SET trang_thai = N'da_su_dung' WHERE don_hang_id = @orderId`, { orderId }, tx);
      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@orderId, N'da_thanh_toan', N'da_su_dung', N'Nhân viên soát vé cho khách vào phòng chiếu', @actor)`,
        { orderId, actor: req.user.ho_ten },
        tx
      );
    });
    res.json({ message: 'Soát vé thành công! Mời khách vào phòng chiếu.', order: await getOrderDetail(orderId) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Lỗi soát vé.' });
  }
});

// FR-19 & BR-12: Record ticket print log
router.post('/orders/:id/print', async (req, res) => {
  const orderId = Number(req.params.id);
  try {
    await transaction(async (tx) => {
      const order = await queryOne(`SELECT * FROM dbo.don_hang WHERE id = @orderId`, { orderId }, tx);
      if (!order) throw { status: 404, message: 'Không tìm thấy đơn hàng.' };
      if (req.user.vai_tro === 'nhan_vien' && order.chi_nhanh_id !== req.user.chi_nhanh_id) {
        throw { status: 403, message: 'Không được phép in vé của chi nhánh khác.' };
      }
      if (!['da_thanh_toan', 'da_su_dung'].includes(order.trang_thai)) {
        throw { status: 400, message: 'Chỉ có thể in vé cho đơn đã thanh toán.' };
      }
      const tickets = await query(`SELECT id FROM dbo.ve WHERE don_hang_id = @orderId`, { orderId }, tx);
      const now = nowLocalISO();
      for (const t of tickets) {
        await exec(`UPDATE dbo.ve SET so_lan_in = so_lan_in + 1 WHERE id = @id`, { id: t.id }, tx);
        await exec(
          `INSERT INTO dbo.lich_su_in_ve (ve_id, nhan_vien_id, thoi_diem_in) VALUES (@vid, @nv, @now)`,
          { vid: t.id, nv: req.user.id, now },
          tx
        );
      }
    });
    res.json({ message: 'Đã ghi nhận lịch sử in vé.', order: await getOrderDetail(orderId) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Lỗi ghi nhận in vé.' });
  }
});

// FR-51: Deliver combo
router.post('/orders/:id/combos/:comboDetailId/deliver', async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const comboDetailId = Number(req.params.comboDetailId);
    const order = await queryOne(`SELECT * FROM dbo.don_hang WHERE id = @orderId`, { orderId });
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (req.user.vai_tro === 'nhan_vien' && order.chi_nhanh_id !== req.user.chi_nhanh_id) {
      return res.status(403).json({ error: 'Không được thao tác đơn của chi nhánh khác.' });
    }
    await exec(`UPDATE dbo.chi_tiet_combo SET da_giao = 1 WHERE id = @cid AND don_hang_id = @oid`, { cid: comboDetailId, oid: orderId });
    res.json({ message: 'Đã xác nhận giao combo cho khách.', order: await getOrderDetail(orderId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-27..FR-30: POS counter sale
router.post('/pos-orders', async (req, res) => {
  try {
    await releaseExpiredHolds();
    const {
      suat_chieu_id, seat_ids = [], combos = [], promo_code = '',
      phuong_thuc = 'tien_mat', ten_khach_le = 'Khách mua tại quầy', sdt_khach_le = '',
    } = req.body || {};

    const maxSeats = Number(await getConfig('max_seats_per_order', '8'));
    if (!suat_chieu_id || !Array.isArray(seat_ids) || seat_ids.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 ghế.' });
    }
    const uniqueSeatIds = [...new Set(seat_ids.map(Number))];
    if (uniqueSeatIds.length > maxSeats) return res.status(400).json({ error: `Mỗi đơn tối đa ${maxSeats} ghế.` });
    if (!['tien_mat', 'qr_tai_quay'].includes(phuong_thuc)) {
      return res.status(400).json({ error: 'Phương thức thanh toán tại quầy không hợp lệ.' });
    }

    const orderId = await transaction(async (tx) => {
      const show = await queryOne(
        `SELECT s.*, ph.chi_nhanh_id FROM dbo.suat_chieu s
         JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
         WHERE s.id = @id AND s.trang_thai = N'mo_ban'`,
        { id: Number(suat_chieu_id) },
        tx
      );
      if (!show) throw { status: 404, message: 'Suất chiếu không tồn tại hoặc đã hủy.' };
      if (req.user.vai_tro === 'nhan_vien' && show.chi_nhanh_id !== req.user.chi_nhanh_id) {
        throw { status: 403, message: 'Nhân viên chỉ được bán vé tại chi nhánh được gán.' };
      }

      const sp = { phongId: show.phong_id };
      const phS = inClause('s', uniqueSeatIds, sp);
      const seatRows = await query(`SELECT * FROM dbo.ghe WHERE phong_id = @phongId AND id IN (${phS})`, sp, tx);
      if (seatRows.length !== uniqueSeatIds.length) throw { status: 400, message: 'Ghế không hợp lệ.' };

      const cp = { showId: show.id };
      const phC = inClause('c', uniqueSeatIds, cp);
      const conflicts = await query(
        `SELECT g.hang, g.so FROM dbo.ve v WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.ghe g ON g.id = v.ghe_id
         WHERE v.suat_chieu_id = @showId AND v.ghe_id IN (${phC})
           AND v.trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung')`,
        cp,
        tx
      );
      if (conflicts.length > 0) {
        throw { status: 409, message: `Ghế ${conflicts.map((c) => c.hang + c.so).join(', ')} vừa được giữ/bán.` };
      }

      let tienVe = 0;
      for (const s of seatRows) tienVe += s.loai_ghe === 'vip' ? show.gia_vip : show.gia_thuong;

      let tienCombo = 0;
      const comboItems = [];
      for (const c of combos) {
        const qty = Number(c.so_luong || 0);
        if (qty <= 0) continue;
        const cb = await queryOne(`SELECT * FROM dbo.combo WHERE id = @id AND trang_thai = N'dang_ban'`, { id: Number(c.combo_id) }, tx);
        if (!cb) throw { status: 400, message: 'Combo không hợp lệ.' };
        tienCombo += cb.gia * qty;
        comboItems.push({ combo_id: cb.id, so_luong: qty, don_gia: cb.gia });
      }

      const subtotal = tienVe + tienCombo;
      let promoId = null;
      let giamGia = 0;
      if (promo_code && String(promo_code).trim()) {
        const promo = await queryOne(`SELECT * FROM dbo.khuyen_mai WHERE ma = @ma`, { ma: String(promo_code).trim().toUpperCase() }, tx);
        const check = calculateDiscount(promo, subtotal);
        if (!check.valid) throw { status: 400, message: check.message };
        promoId = promo.id;
        giamGia = check.discount;
      }

      const tongTien = Math.max(0, subtotal - giamGia);
      const now = nowLocalISO();
      const newOrderId = await insertGetId(
        `INSERT INTO dbo.don_hang (
           ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, nhan_vien_id,
           kenh_ban, khuyen_mai_id, ten_khach_le, sdt_khach_le,
           tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at
         )
         OUTPUT INSERTED.id
         VALUES (
           @code, NULL, @branchId, @showId, @nv,
           N'tai_quay', @promoId, @ten, @sdt,
           @tienVe, @tienCombo, @giamGia, @tongTien, N'da_thanh_toan', @now, @now
         )`,
        {
          code: generateBookingCode(), branchId: show.chi_nhanh_id, showId: show.id, nv: req.user.id,
          promoId, ten: String(ten_khach_le).trim(), sdt: String(sdt_khach_le).trim(),
          tienVe, tienCombo, giamGia, tongTien, now,
        },
        tx
      );

      for (const s of seatRows) {
        const gia = s.loai_ghe === 'vip' ? show.gia_vip : show.gia_thuong;
        const vid = await insertGetId(
          `INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in)
           OUTPUT INSERTED.id VALUES (@oid, @sid, @gid, @gia, @qr, N'hop_le', 1)`,
          { oid: newOrderId, sid: show.id, gid: s.id, gia, qr: generateQRToken() },
          tx
        );
        await exec(
          `INSERT INTO dbo.lich_su_in_ve (ve_id, nhan_vien_id, thoi_diem_in) VALUES (@vid, @nv, @now)`,
          { vid, nv: req.user.id, now },
          tx
        );
      }

      for (const ci of comboItems) {
        await exec(
          `INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao) VALUES (@oid, @cid, @qty, @gia, 0)`,
          { oid: newOrderId, cid: ci.combo_id, qty: ci.so_luong, gia: ci.don_gia },
          tx
        );
      }
      if (promoId) await exec(`UPDATE dbo.khuyen_mai SET da_su_dung = da_su_dung + 1 WHERE id = @id`, { id: promoId }, tx);

      const txnCode = generateTxnCode(phuong_thuc === 'tien_mat' ? 'CASH' : 'QRPOS');
      await exec(
        `INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at)
         VALUES (@oid, @pm, @txn, @amt, N'thanh_cong', @note, @now)`,
        { oid: newOrderId, pm: phuong_thuc, txn: txnCode, amt: tongTien, note: phuong_thuc === 'tien_mat' ? 'Thu tiền mặt tại quầy' : 'Chuyển khoản / QR tại quầy', now },
        tx
      );
      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@oid, NULL, N'da_thanh_toan', @note, @actor)`,
        { oid: newOrderId, note: `Bán vé tại quầy (${phuong_thuc === 'tien_mat' ? 'Tiền mặt' : 'QR'})`, actor: req.user.ho_ten },
        tx
      );
      return newOrderId;
    });

    res.status(201).json(await getOrderDetail(orderId));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Lỗi bán vé tại quầy.' });
  }
});

module.exports = router;
