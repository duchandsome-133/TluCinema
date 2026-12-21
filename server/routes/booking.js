const express = require('express');
const QRCode = require('qrcode');
const { query, queryOne, exec, insertGetId, transaction, nowLocalISO } = require('../db');
const { requireAuth } = require('../auth');
const { sendMail } = require('../services/mailer');
const { releaseExpiredHolds } = require('../services/scheduler');
const {
  generateBookingCode,
  generateQRToken,
  generateTxnCode,
  getConfig,
  calculateDiscount,
  addMinutesLocal,
  getOrderDetail,
} = require('../utils/helpers');

const router = express.Router();

// Helper for dynamic SQL IN list with named parameters
function inClause(prefix, ids, params) {
  return ids.map((id, i) => {
    const key = `${prefix}${i}`;
    params[key] = Number(id);
    return `@${key}`;
  }).join(',');
}

// FR-09: Seat map
router.get('/showtimes/:id/seats', async (req, res) => {
  try {
    await releaseExpiredHolds();
    const showtimeId = Number(req.params.id);
    const show = await queryOne(
      `SELECT s.*, p.ten AS ten_phim, p.poster, p.do_tuoi, p.thoi_luong, p.dinh_dang,
              ph.ten_phong, ph.so_hang, ph.so_cot, ph.chi_nhanh_id,
              c.ten AS ten_chi_nhanh, c.dia_chi AS dia_chi_chi_nhanh
       FROM dbo.suat_chieu s
       JOIN dbo.phim p ON p.id = s.phim_id
       JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
       JOIN dbo.chi_nhanh c ON c.id = ph.chi_nhanh_id
       WHERE s.id = @showtimeId`,
      { showtimeId }
    );
    if (!show) return res.status(404).json({ error: 'Không tìm thấy suất chiếu.' });

    const seats = await query(
      `SELECT g.id, g.hang, g.so, g.loai_ghe,
              v.trang_thai AS ve_trang_thai,
              v.don_hang_id,
              d.nguoi_dung_id,
              d.han_giu_ghe
       FROM dbo.ghe g
       LEFT JOIN dbo.ve v ON v.ghe_id = g.id AND v.suat_chieu_id = @showtimeId AND v.trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung')
       LEFT JOIN dbo.don_hang d ON d.id = v.don_hang_id
       WHERE g.phong_id = @phongId
       ORDER BY g.hang, g.so`,
      { showtimeId, phongId: show.phong_id }
    );

    const formatted = seats.map((s) => {
      let status = 'trong';
      if (s.ve_trang_thai === 'hop_le' || s.ve_trang_thai === 'da_su_dung') status = 'da_dat';
      else if (s.ve_trang_thai === 'dang_giu') status = 'dang_giu';
      return {
        id: s.id,
        hang: s.hang,
        so: s.so,
        loai_ghe: s.loai_ghe,
        gia: s.loai_ghe === 'vip' ? show.gia_vip : show.gia_thuong,
        status,
        heldByMe: req.user && s.nguoi_dung_id === req.user.id && s.ve_trang_thai === 'dang_giu',
        don_hang_id: s.don_hang_id || null,
        han_giu_ghe: s.han_giu_ghe || null,
      };
    });
    res.json({ showtime: show, seats: formatted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-13: Validate promo code
router.post('/promos/validate', async (req, res) => {
  try {
    const { ma, subtotal } = req.body || {};
    if (!ma) return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá.' });
    const promo = await queryOne(`SELECT * FROM dbo.khuyen_mai WHERE ma = @ma`, { ma: String(ma).trim().toUpperCase() });
    const check = calculateDiscount(promo, Number(subtotal || 0));
    if (!check.valid) return res.status(400).json({ error: check.message });
    res.json({ valid: true, discount: check.discount, message: check.message, promo: { id: promo.id, ma: promo.ma, mo_ta: promo.mo_ta } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-10..FR-12, FR-50: Hold seats for 10 minutes
router.post('/orders/hold', requireAuth, async (req, res) => {
  try {
    await releaseExpiredHolds();
    const { suat_chieu_id, seat_ids = [], combos = [], promo_code = '' } = req.body || {};
    const maxSeats = Number(await getConfig('max_seats_per_order', '8'));
    const holdMinutes = Number(await getConfig('hold_minutes', '10'));

    if (!suat_chieu_id || !Array.isArray(seat_ids) || seat_ids.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 ghế.' });
    }
    const uniqueSeatIds = [...new Set(seat_ids.map(Number))];
    if (uniqueSeatIds.length > maxSeats) {
      return res.status(400).json({ error: `Mỗi đơn hàng chỉ được chọn tối đa ${maxSeats} ghế.` });
    }

    const show = await queryOne(
      `SELECT s.*, ph.chi_nhanh_id, p.ten AS ten_phim
       FROM dbo.suat_chieu s
       JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
       JOIN dbo.phim p ON p.id = s.phim_id
       WHERE s.id = @id AND s.trang_thai = N'mo_ban'`,
      { id: Number(suat_chieu_id) }
    );
    if (!show) return res.status(404).json({ error: 'Suất chiếu không tồn tại hoặc đã bị hủy.' });
    if (new Date(String(show.gio_bat_dau).replace(' ', 'T')) < new Date()) {
      return res.status(400).json({ error: 'Suất chiếu này đã bắt đầu hoặc kết thúc.' });
    }

    const createdOrderId = await transaction(async (tx) => {
      const seatParams = { phongId: show.phong_id };
      const phSeats = inClause('sid', uniqueSeatIds, seatParams);
      const seatRows = await query(
        `SELECT * FROM dbo.ghe WHERE phong_id = @phongId AND id IN (${phSeats})`,
        seatParams,
        tx
      );
      if (seatRows.length !== uniqueSeatIds.length) {
        throw { status: 400, message: 'Một số ghế không hợp lệ với phòng chiếu này.' };
      }

      const conflictParams = { showId: show.id };
      const phConf = inClause('cid', uniqueSeatIds, conflictParams);
      const conflicts = await query(
        `SELECT g.hang, g.so
         FROM dbo.ve v WITH (UPDLOCK, HOLDLOCK)
         JOIN dbo.ghe g ON g.id = v.ghe_id
         WHERE v.suat_chieu_id = @showId
           AND v.ghe_id IN (${phConf})
           AND v.trang_thai IN (N'dang_giu', N'hop_le', N'da_su_dung')`,
        conflictParams,
        tx
      );
      if (conflicts.length > 0) {
        const names = conflicts.map((c) => `${c.hang}${c.so}`).join(', ');
        throw { status: 409, message: `Ghế ${names} vừa được người khác giữ hoặc đã bán. Vui lòng chọn lại.` };
      }

      let tienVe = 0;
      for (const s of seatRows) {
        tienVe += s.loai_ghe === 'vip' ? show.gia_vip : show.gia_thuong;
      }

      let tienCombo = 0;
      const comboItems = [];
      for (const c of combos) {
        const qty = Number(c.so_luong || 0);
        if (qty <= 0) continue;
        const cb = await queryOne(`SELECT * FROM dbo.combo WHERE id = @id AND trang_thai = N'dang_ban'`, { id: Number(c.combo_id) }, tx);
        if (!cb) throw { status: 400, message: 'Combo không tồn tại hoặc đã ngừng bán.' };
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
      const bookingCode = generateBookingCode();
      const hanGiuGhe = addMinutesLocal(new Date(), holdMinutes);
      const now = nowLocalISO();

      const orderId = await insertGetId(
        `INSERT INTO dbo.don_hang (
           ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, kenh_ban,
           khuyen_mai_id, tien_ve, tien_combo, giam_gia, tong_tien,
           trang_thai, han_giu_ghe, created_at, updated_at
         )
         OUTPUT INSERTED.id
         VALUES (
           @code, @userId, @branchId, @showId, N'online',
           @promoId, @tienVe, @tienCombo, @giamGia, @tongTien,
           N'cho_thanh_toan', @hanGiuGhe, @now, @now
         )`,
        {
          code: bookingCode, userId: req.user.id, branchId: show.chi_nhanh_id, showId: show.id,
          promoId, tienVe, tienCombo, giamGia, tongTien, hanGiuGhe, now,
        },
        tx
      );

      for (const s of seatRows) {
        const gia = s.loai_ghe === 'vip' ? show.gia_vip : show.gia_thuong;
        await exec(
          `INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai)
           VALUES (@orderId, @showId, @seatId, @gia, @qr, N'dang_giu')`,
          { orderId, showId: show.id, seatId: s.id, gia, qr: generateQRToken() },
          tx
        );
      }

      for (const ci of comboItems) {
        await exec(
          `INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao)
           VALUES (@orderId, @comboId, @qty, @price, 0)`,
          { orderId, comboId: ci.combo_id, qty: ci.so_luong, price: ci.don_gia },
          tx
        );
      }

      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@orderId, NULL, N'cho_thanh_toan', @note, @actor)`,
        { orderId, note: `Giữ ${seatRows.length} ghế trong ${holdMinutes} phút`, actor: req.user.ho_ten },
        tx
      );

      return orderId;
    });

    res.status(201).json(await getOrderDetail(createdOrderId));
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    if (err && (err.number === 2601 || err.number === 2627)) {
      return res.status(409).json({ error: 'Một hoặc nhiều ghế vừa được người khác chọn. Vui lòng chọn lại.' });
    }
    console.error('Hold order error:', err);
    res.status(500).json({ error: 'Không thể giữ ghế. Vui lòng thử lại.' });
  }
});

// FR-14, FR-15: Payment
router.post('/orders/:id/pay', requireAuth, async (req, res) => {
  try {
    await releaseExpiredHolds();
    const orderId = Number(req.params.id);
    const { phuong_thuc = 'vnpay_sandbox', simulate_result = 'success' } = req.body || {};

    const result = await transaction(async (tx) => {
      const order = await queryOne(`SELECT * FROM dbo.don_hang WHERE id = @orderId`, { orderId }, tx);
      if (!order) throw { status: 404, message: 'Không tìm thấy đơn hàng.' };
      if (order.nguoi_dung_id !== req.user.id && req.user.vai_tro !== 'quan_tri') {
        throw { status: 403, message: 'Bạn không có quyền thanh toán đơn này.' };
      }
      if (order.trang_thai !== 'cho_thanh_toan') {
        throw { status: 400, message: 'Đơn hàng đã hết hạn, đã thanh toán hoặc đã hủy.' };
      }

      const now = nowLocalISO();
      const txnCode = generateTxnCode(phuong_thuc === 'vnpay_sandbox' ? 'VNPAY' : 'MOCK');

      if (simulate_result !== 'success') {
        await exec(
          `INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at)
           VALUES (@orderId, @pm, @txn, @amt, N'that_bai', N'Thanh toán thất bại hoặc người dùng hủy giao dịch', @now)`,
          { orderId, pm: phuong_thuc, txn: txnCode, amt: order.tong_tien, now },
          tx
        );
        await exec(`UPDATE dbo.don_hang SET trang_thai = N'da_huy', updated_at = @now WHERE id = @orderId`, { now, orderId }, tx);
        await exec(`UPDATE dbo.ve SET trang_thai = N'da_huy' WHERE don_hang_id = @orderId`, { orderId }, tx);
        await exec(
          `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
           VALUES (@orderId, N'cho_thanh_toan', N'da_huy', N'Thanh toán thất bại — tự động nhả ghế', @actor)`,
          { orderId, actor: req.user.ho_ten },
          tx
        );
        return { ok: false, message: 'Thanh toán thất bại. Ghế đã được nhả lại.' };
      }

      await exec(
        `INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at)
         VALUES (@orderId, @pm, @txn, @amt, N'thanh_cong', N'Thanh toán cổng thử nghiệm thành công', @now)`,
        { orderId, pm: phuong_thuc, txn: txnCode, amt: order.tong_tien, now },
        tx
      );
      await exec(
        `UPDATE dbo.don_hang SET trang_thai = N'da_thanh_toan', han_giu_ghe = NULL, updated_at = @now WHERE id = @orderId`,
        { now, orderId },
        tx
      );
      await exec(`UPDATE dbo.ve SET trang_thai = N'hop_le' WHERE don_hang_id = @orderId`, { orderId }, tx);
      if (order.khuyen_mai_id) {
        await exec(`UPDATE dbo.khuyen_mai SET da_su_dung = da_su_dung + 1 WHERE id = @id`, { id: order.khuyen_mai_id }, tx);
      }
      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@orderId, N'cho_thanh_toan', N'da_thanh_toan', @note, @actor)`,
        { orderId, note: `Thanh toán thành công (${txnCode})`, actor: req.user.ho_ten },
        tx
      );
      return { ok: true, txnCode };
    });

    const detail = await getOrderDetail(orderId);
    if (result.ok) {
      const seatList = detail.tickets.map((t) => `${t.hang}${t.so}`).join(', ');
      await sendMail({
        to: req.user.email,
        subject: `[TLU Cinema] Xác nhận đặt vé #${detail.ma_dat_ve}`,
        body: `Cảm ơn ${req.user.ho_ten} đã đặt vé tại ${detail.ten_chi_nhanh}!\nPhim: ${detail.ten_phim}\nPhòng: ${detail.ten_phong}\nSuất chiếu: ${detail.gio_bat_dau}\nGhế: ${seatList}\nTổng tiền: ${Number(detail.tong_tien).toLocaleString('vi-VN')}đ\nMã đặt vé: ${detail.ma_dat_ve}`,
        type: 've_dien_tu',
      });
      return res.json({ status: 'success', order: detail, txnCode: result.txnCode });
    }
    res.status(402).json({ status: 'failed', error: result.message, order: detail });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Lỗi xử lý thanh toán.' });
  }
});

// Single order detail
router.get('/orders/:id', requireAuth, async (req, res) => {
  try {
    await releaseExpiredHolds();
    const detail = await getOrderDetail(Number(req.params.id));
    if (!detail) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    const isOwner = detail.nguoi_dung_id === req.user.id;
    const isAdmin = req.user.vai_tro === 'quan_tri';
    const isStaffSameBranch = req.user.vai_tro === 'nhan_vien' && detail.chi_nhanh_id === req.user.chi_nhanh_id;
    if (!isOwner && !isAdmin && !isStaffSameBranch) {
      return res.status(403).json({ error: 'Bạn không có quyền xem đơn hàng này.' });
    }
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// QR code PNG data URL (FR-16)
router.get('/qr/:code', async (req, res) => {
  try {
    const dataUrl = await QRCode.toDataURL(String(req.params.code), {
      width: 240,
      margin: 1,
      color: { dark: '#03599d', light: '#ffffff' },
    });
    res.json({ qr: dataUrl });
  } catch {
    res.status(500).json({ error: 'Không thể tạo mã QR.' });
  }
});

// FR-18: My tickets
router.get('/my-orders', requireAuth, async (req, res) => {
  try {
    await releaseExpiredHolds();
    const rows = await query(`SELECT id FROM dbo.don_hang WHERE nguoi_dung_id = @uid ORDER BY id DESC`, { uid: req.user.id });
    const details = await Promise.all(rows.map((r) => getOrderDetail(r.id)));
    res.json(details);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-31, FR-32: Cancel preview
router.get('/orders/:id/cancel-preview', requireAuth, async (req, res) => {
  try {
    const detail = await getOrderDetail(Number(req.params.id));
    if (!detail) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (detail.nguoi_dung_id !== req.user.id) return res.status(403).json({ error: 'Bạn không có quyền thao tác đơn hàng này.' });
    if (detail.trang_thai !== 'da_thanh_toan') return res.status(400).json({ error: 'Chỉ có thể hủy đơn hàng đã thanh toán và chưa sử dụng.' });

    const minHours = Number(await getConfig('cancel_min_hours', '4'));
    const feePercent = Number(await getConfig('cancel_fee_percent', '10'));
    const hoursLeft = (new Date(String(detail.gio_bat_dau).replace(' ', 'T')) - new Date()) / 3600000;
    if (hoursLeft < minHours) {
      return res.status(400).json({ error: `Quá thời hạn hủy vé. Cần hủy trước giờ chiếu ít nhất ${minHours} giờ (hiện còn ${Math.max(0, hoursLeft).toFixed(1)} giờ).` });
    }
    const fee = Math.round((detail.tong_tien * feePercent) / 100);
    res.json({
      can_cancel: true,
      min_hours: minHours,
      fee_percent: feePercent,
      original_amount: detail.tong_tien,
      cancel_fee: fee,
      refund_amount: Math.max(0, detail.tong_tien - fee),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-31..FR-33: Execute cancellation
router.post('/orders/:id/cancel', requireAuth, async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const { ly_do = 'Khách hàng chủ động hủy vé' } = req.body || {};

    await transaction(async (tx) => {
      const order = await queryOne(
        `SELECT d.*, s.gio_bat_dau
         FROM dbo.don_hang d
         JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
         WHERE d.id = @orderId AND d.nguoi_dung_id = @uid`,
        { orderId, uid: req.user.id },
        tx
      );
      if (!order) throw { status: 404, message: 'Không tìm thấy đơn hàng.' };

      const now = nowLocalISO();
      if (order.trang_thai === 'cho_thanh_toan') {
        await exec(`UPDATE dbo.don_hang SET trang_thai = N'da_huy', updated_at = @now WHERE id = @orderId`, { now, orderId }, tx);
        await exec(`UPDATE dbo.ve SET trang_thai = N'da_huy' WHERE don_hang_id = @orderId`, { orderId }, tx);
        await exec(
          `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
           VALUES (@orderId, N'cho_thanh_toan', N'da_huy', N'Khách hủy giữ ghế', @actor)`,
          { orderId, actor: req.user.ho_ten },
          tx
        );
        return;
      }

      if (order.trang_thai !== 'da_thanh_toan') {
        throw { status: 400, message: 'Vé đã sử dụng hoặc đã bị hủy trước đó.' };
      }
      const minHours = Number(await getConfig('cancel_min_hours', '4'));
      const feePercent = Number(await getConfig('cancel_fee_percent', '10'));
      const hoursLeft = (new Date(String(order.gio_bat_dau).replace(' ', 'T')) - new Date()) / 3600000;
      if (hoursLeft < minHours) {
        throw { status: 400, message: `Không thể hủy vì còn ít hơn ${minHours} giờ trước giờ chiếu.` };
      }

      const fee = Math.round((order.tong_tien * feePercent) / 100);
      const refundAmount = Math.max(0, order.tong_tien - fee);
      await exec(`UPDATE dbo.don_hang SET trang_thai = N'da_huy', updated_at = @now WHERE id = @orderId`, { now, orderId }, tx);
      await exec(`UPDATE dbo.ve SET trang_thai = N'da_huy' WHERE don_hang_id = @orderId`, { orderId }, tx);
      await exec(
        `INSERT INTO dbo.yeu_cau_hoan_tien (don_hang_id, so_tien_goc, phi_huy, so_tien_hoan, ly_do, trang_thai)
         VALUES (@orderId, @goc, @phi, @hoan, @lyDo, N'cho_xu_ly')`,
        { orderId, goc: order.tong_tien, phi: fee, hoan: refundAmount, lyDo: String(ly_do).trim() },
        tx
      );
      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@orderId, N'da_thanh_toan', N'da_huy', @note, @actor)`,
        { orderId, note: `Khách hủy vé — hoàn dự kiến ${refundAmount.toLocaleString('vi-VN')}đ`, actor: req.user.ho_ten },
        tx
      );
    });

    const detail = await getOrderDetail(orderId);
    if (detail.refund) {
      await sendMail({
        to: req.user.email,
        subject: `[TLU Cinema] Xác nhận hủy vé #${detail.ma_dat_ve}`,
        body: `Đơn vé #${detail.ma_dat_ve} đã được hủy. Ghế đã được nhả, QR bị vô hiệu. Hoàn tiền dự kiến ${Number(detail.refund.so_tien_hoan).toLocaleString('vi-VN')}đ (chờ xử lý).`,
        type: 'huy_ve',
      });
    }
    res.json({ message: 'Hủy vé thành công.', order: detail });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Không thể hủy vé.' });
  }
});

// FR-46, BR-10: Reviews
router.get('/movies/:id/can-review', requireAuth, async (req, res) => {
  try {
    const movieId = Number(req.params.id);
    const used = await queryOne(
      `SELECT TOP (1) 1 AS ok FROM dbo.don_hang d
       JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
       WHERE d.nguoi_dung_id = @uid AND s.phim_id = @movieId AND d.trang_thai = N'da_su_dung'`,
      { uid: req.user.id, movieId }
    );
    const existing = await queryOne(
      `SELECT * FROM dbo.danh_gia WHERE nguoi_dung_id = @uid AND phim_id = @movieId`,
      { uid: req.user.id, movieId }
    );
    res.json({ can_review: Boolean(used) && !existing, has_used_ticket: Boolean(used), existing_review: existing || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/movies/:id/reviews', requireAuth, async (req, res) => {
  try {
    const movieId = Number(req.params.id);
    const rating = Number(req.body?.diem);
    const noiDung = String(req.body?.noi_dung || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
    }
    const used = await queryOne(
      `SELECT TOP (1) 1 AS ok FROM dbo.don_hang d
       JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
       WHERE d.nguoi_dung_id = @uid AND s.phim_id = @movieId AND d.trang_thai = N'da_su_dung'`,
      { uid: req.user.id, movieId }
    );
    if (!used) return res.status(403).json({ error: 'Chỉ khách hàng đã có vé "Đã sử dụng" mới được đánh giá.' });
    const existing = await queryOne(
      `SELECT id FROM dbo.danh_gia WHERE nguoi_dung_id = @uid AND phim_id = @movieId`,
      { uid: req.user.id, movieId }
    );
    if (existing) return res.status(409).json({ error: 'Bạn đã đánh giá phim này rồi (mỗi phim tối đa 1 lần).' });
    await exec(
      `INSERT INTO dbo.danh_gia (nguoi_dung_id, phim_id, diem, noi_dung, trang_thai_duyet)
       VALUES (@uid, @movieId, @rating, @noiDung, N'da_duyet')`,
      { uid: req.user.id, movieId, rating, noiDung }
    );
    res.status(201).json({ message: 'Cảm ơn bạn đã gửi đánh giá!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
