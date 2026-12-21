const crypto = require('crypto');
const { query, queryOne, formatDateTime } = require('../db');

function generateBookingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'TLU';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function generateQRToken() {
  return `TLUQR-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

function generateTxnCode(prefix = 'TXN') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function getConfig(key, fallback = '') {
  const row = await queryOne(`SELECT gia_tri FROM dbo.cau_hinh WHERE khoa = @key`, { key });
  return row ? row.gia_tri : fallback;
}

function isWeekend(dateStr) {
  const d = new Date(String(dateStr).replace(' ', 'T'));
  const day = d.getDay();
  return day === 0 || day === 6 || day === 5;
}

async function getTicketPrices(dateTimeStr) {
  const weekend = isWeekend(dateTimeStr);
  const loaiNgay = weekend ? 'cuoi_tuan' : 'ngay_thuong';
  const rows = await query(`SELECT loai_ghe, gia FROM dbo.bang_gia WHERE loai_ngay = @loaiNgay`, { loaiNgay });
  const map = { thuong: weekend ? 65000 : 50000, vip: weekend ? 85000 : 70000 };
  for (const r of rows) {
    map[r.loai_ghe] = r.gia;
  }
  return map;
}

function calculateDiscount(promoRow, subtotal) {
  if (!promoRow) return { valid: false, discount: 0, message: 'Mã giảm giá không tồn tại.' };
  const today = new Date().toISOString().slice(0, 10);
  const expDate = String(promoRow.han_dung).slice(0, 10);
  if (promoRow.trang_thai !== 'hoat_dong') {
    return { valid: false, discount: 0, message: 'Mã giảm giá đã tạm ngừng áp dụng.' };
  }
  if (expDate < today) {
    return { valid: false, discount: 0, message: 'Mã giảm giá đã hết hạn sử dụng.' };
  }
  if (promoRow.da_su_dung >= promoRow.so_luot_toi_da) {
    return { valid: false, discount: 0, message: 'Mã giảm giá đã hết lượt sử dụng.' };
  }
  if (subtotal < promoRow.don_toi_thieu) {
    return {
      valid: false,
      discount: 0,
      message: `Đơn tối thiểu ${Number(promoRow.don_toi_thieu).toLocaleString('vi-VN')}đ để dùng mã này.`,
    };
  }
  let discount = 0;
  if (promoRow.loai_giam === 'phan_tram') {
    discount = Math.floor((subtotal * promoRow.muc_giam) / 100);
    if (promoRow.giam_toi_da && discount > promoRow.giam_toi_da) {
      discount = promoRow.giam_toi_da;
    }
  } else {
    discount = Math.min(promoRow.muc_giam, subtotal);
  }
  return { valid: true, discount, message: `Áp dụng mã ${promoRow.ma} thành công!` };
}

function addMinutesLocal(baseDate, minutes) {
  return formatDateTime(new Date(baseDate.getTime() + minutes * 60000));
}

async function getOrderDetail(orderId) {
  const order = await queryOne(
    `SELECT d.*,
            c.ten AS ten_chi_nhanh, c.dia_chi AS dia_chi_chi_nhanh, c.so_dien_thoai AS sdt_chi_nhanh,
            s.gio_bat_dau, s.gio_ket_thuc, s.trang_thai AS trang_thai_suat,
            p.id AS phim_id, p.ten AS ten_phim, p.poster, p.do_tuoi, p.thoi_luong, p.dinh_dang,
            ph.ten_phong,
            u.ho_ten AS ten_khach_hang, u.email AS email_khach_hang, u.so_dien_thoai AS sdt_khach_hang,
            nv.ho_ten AS ten_nhan_vien,
            km.ma AS ma_khuyen_mai
     FROM dbo.don_hang d
     JOIN dbo.chi_nhanh c ON c.id = d.chi_nhanh_id
     JOIN dbo.suat_chieu s ON s.id = d.suat_chieu_id
     JOIN dbo.phim p ON p.id = s.phim_id
     JOIN dbo.phong_chieu ph ON ph.id = s.phong_id
     LEFT JOIN dbo.nguoi_dung u ON u.id = d.nguoi_dung_id
     LEFT JOIN dbo.nguoi_dung nv ON nv.id = d.nhan_vien_id
     LEFT JOIN dbo.khuyen_mai km ON km.id = d.khuyen_mai_id
     WHERE d.id = @orderId`,
    { orderId }
  );

  if (!order) return null;

  const tickets = await query(
    `SELECT v.*, g.hang, g.so, g.loai_ghe
     FROM dbo.ve v
     JOIN dbo.ghe g ON g.id = v.ghe_id
     WHERE v.don_hang_id = @orderId
     ORDER BY g.hang, g.so`,
    { orderId }
  );

  const combos = await query(
    `SELECT ct.*, cb.ten, cb.mo_ta, cb.hinh_anh
     FROM dbo.chi_tiet_combo ct
     JOIN dbo.combo cb ON cb.id = ct.combo_id
     WHERE ct.don_hang_id = @orderId`,
    { orderId }
  );

  const payments = await query(
    `SELECT * FROM dbo.thanh_toan WHERE don_hang_id = @orderId ORDER BY id DESC`,
    { orderId }
  );

  const history = await query(
    `SELECT * FROM dbo.lich_su_don_hang WHERE don_hang_id = @orderId ORDER BY id ASC`,
    { orderId }
  );

  const refund = await queryOne(
    `SELECT y.*, u.ho_ten AS ten_nguoi_xu_ly
     FROM dbo.yeu_cau_hoan_tien y
     LEFT JOIN dbo.nguoi_dung u ON u.id = y.nguoi_xu_ly_id
     WHERE y.don_hang_id = @orderId`,
    { orderId }
  );

  const printLogs = await query(
    `SELECT l.*, u.ho_ten AS ten_nhan_vien, g.hang, g.so
     FROM dbo.lich_su_in_ve l
     JOIN dbo.ve v ON v.id = l.ve_id
     JOIN dbo.ghe g ON g.id = v.ghe_id
     LEFT JOIN dbo.nguoi_dung u ON u.id = l.nhan_vien_id
     WHERE v.don_hang_id = @orderId
     ORDER BY l.id DESC`,
    { orderId }
  );

  return {
    ...order,
    tickets,
    combos,
    payments,
    history,
    refund: refund || null,
    printLogs,
  };
}

module.exports = {
  generateBookingCode,
  generateQRToken,
  generateTxnCode,
  getConfig,
  isWeekend,
  getTicketPrices,
  calculateDiscount,
  addMinutesLocal,
  getOrderDetail,
};
