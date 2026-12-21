const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { queryOne, exec, insertGetId } = require('../db');
const { signToken, sanitizeUser, requireAuth } = require('../auth');
const { sendMail } = require('../services/mailer');
const { addMinutesLocal } = require('../utils/helpers');

const router = express.Router();

// FR-01: Register
router.post('/register', async (req, res) => {
  try {
    const { ho_ten, email, mat_khau, so_dien_thoai = '' } = req.body || {};
    if (!ho_ten || !email || !mat_khau) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Định dạng email không hợp lệ.' });
    }
    if (String(mat_khau).length < 6) {
      return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }
    const exists = await queryOne(`SELECT id FROM dbo.nguoi_dung WHERE email = @email`, { email: cleanEmail });
    if (exists) {
      return res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng dùng email khác.' });
    }
    const hash = bcrypt.hashSync(String(mat_khau), 10);
    const id = await insertGetId(
      `INSERT INTO dbo.nguoi_dung (ho_ten, email, so_dien_thoai, mat_khau_hash, vai_tro, trang_thai)
       OUTPUT INSERTED.id
       VALUES (@ho_ten, @email, @sdt, @hash, N'khach_hang', N'hoat_dong')`,
      { ho_ten: String(ho_ten).trim(), email: cleanEmail, sdt: String(so_dien_thoai).trim(), hash }
    );
    const user = await queryOne(`SELECT * FROM dbo.nguoi_dung WHERE id = @id`, { id });
    const token = signToken(user);
    await sendMail({
      to: cleanEmail,
      subject: '[TLU Cinema] Chào mừng bạn gia nhập!',
      body: `Xin chào ${user.ho_ten}, tài khoản TLU Cinema của bạn đã được tạo thành công. Hãy đặt vé ngay để nhận ưu đãi sinh viên với mã TLUSINHVIEN!`,
      type: 'chao_mung',
    });
    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-02: Login
router.post('/login', async (req, res) => {
  try {
    const { email, mat_khau } = req.body || {};
    if (!email || !mat_khau) {
      return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
    }
    const user = await queryOne(
      `SELECT u.*, c.ten AS ten_chi_nhanh
       FROM dbo.nguoi_dung u
       LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id
       WHERE u.email = @email`,
      { email: String(email).trim().toLowerCase() }
    );
    if (!user || !bcrypt.compareSync(String(mat_khau), user.mat_khau_hash)) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }
    if (user.trang_thai === 'bi_khoa') {
      return res.status(403).json({ error: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.' });
    }
    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/logout', (req, res) => res.json({ message: 'Đăng xuất thành công.' }));
router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

// FR-04: Update profile
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { ho_ten, so_dien_thoai = '' } = req.body || {};
    if (!ho_ten || !String(ho_ten).trim()) {
      return res.status(400).json({ error: 'Họ tên không được để trống.' });
    }
    await exec(
      `UPDATE dbo.nguoi_dung SET ho_ten = @ho_ten, so_dien_thoai = @sdt WHERE id = @id`,
      { ho_ten: String(ho_ten).trim(), sdt: String(so_dien_thoai).trim(), id: req.user.id }
    );
    const updated = await queryOne(
      `SELECT u.*, c.ten AS ten_chi_nhanh
       FROM dbo.nguoi_dung u
       LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id
       WHERE u.id = @id`,
      { id: req.user.id }
    );
    res.json({ user: sanitizeUser(updated), message: 'Cập nhật thông tin thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-04: Change password
router.put('/change-password', requireAuth, async (req, res) => {
  try {
    const { mat_khau_cu, mat_khau_moi } = req.body || {};
    if (!mat_khau_cu || !mat_khau_moi) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ mật khẩu cũ và mới.' });
    }
    if (String(mat_khau_moi).length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }
    const user = await queryOne(`SELECT mat_khau_hash FROM dbo.nguoi_dung WHERE id = @id`, { id: req.user.id });
    if (!bcrypt.compareSync(String(mat_khau_cu), user.mat_khau_hash)) {
      return res.status(400).json({ error: 'Mật khẩu cũ không chính xác.' });
    }
    const newHash = bcrypt.hashSync(String(mat_khau_moi), 10);
    await exec(`UPDATE dbo.nguoi_dung SET mat_khau_hash = @hash WHERE id = @id`, { hash: newHash, id: req.user.id });
    res.json({ message: 'Đổi mật khẩu thành công.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-03: Forgot password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Vui lòng nhập email đã đăng ký.' });
    const cleanEmail = String(email).trim().toLowerCase();
    const user = await queryOne(`SELECT id, ho_ten, email FROM dbo.nguoi_dung WHERE email = @email`, { email: cleanEmail });
    if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản với email này.' });

    const token = crypto.randomBytes(16).toString('hex');
    const exp = addMinutesLocal(new Date(), 30);
    await exec(`UPDATE dbo.nguoi_dung SET reset_token = @token, reset_token_exp = @exp WHERE id = @id`, { token, exp, id: user.id });

    await sendMail({
      to: cleanEmail,
      subject: '[TLU Cinema] Yêu cầu đặt lại mật khẩu',
      body: `Xin chào ${user.ho_ten}, mã đặt lại mật khẩu của bạn là: ${token} (hết hạn lúc ${exp}).`,
      type: 'reset_password',
    });
    res.json({ message: 'Mã đặt lại mật khẩu đã được gửi vào email của bạn (mô phỏng).', demo_token: token, expires_at: exp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FR-03: Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, mat_khau_moi } = req.body || {};
    if (!token || !mat_khau_moi) return res.status(400).json({ error: 'Thiếu mã xác nhận hoặc mật khẩu mới.' });
    if (String(mat_khau_moi).length < 6) return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    const user = await queryOne(`SELECT id, reset_token_exp FROM dbo.nguoi_dung WHERE reset_token = @token`, { token: String(token).trim() });
    if (!user) return res.status(400).json({ error: 'Mã đặt lại mật khẩu không hợp lệ.' });
    if (user.reset_token_exp && new Date(String(user.reset_token_exp).replace(' ', 'T')) < new Date()) {
      return res.status(400).json({ error: 'Mã đặt lại mật khẩu đã hết hạn.' });
    }
    const newHash = bcrypt.hashSync(String(mat_khau_moi), 10);
    await exec(
      `UPDATE dbo.nguoi_dung SET mat_khau_hash = @hash, reset_token = NULL, reset_token_exp = NULL WHERE id = @id`,
      { hash: newHash, id: user.id }
    );
    res.json({ message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
