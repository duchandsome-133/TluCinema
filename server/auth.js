const jwt = require('jsonwebtoken');
const { queryOne } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'tlu-cinema-super-secret-jwt-key-2026-dev';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      vai_tro: user.vai_tro,
      chi_nhanh_id: user.chi_nhanh_id || null,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function sanitizeUser(u) {
  if (!u) return null;
  const { mat_khau_hash, reset_token, reset_token_exp, ...safe } = u;
  return safe;
}

async function attachUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await queryOne(
      `SELECT u.*, c.ten AS ten_chi_nhanh
       FROM dbo.nguoi_dung u
       LEFT JOIN dbo.chi_nhanh c ON c.id = u.chi_nhanh_id
       WHERE u.id = @id`,
      { id: payload.id }
    );
    if (!user || user.trang_thai === 'bi_khoa') {
      req.user = null;
    } else {
      req.user = sanitizeUser(user);
    }
  } catch {
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    }
    if (!roles.includes(req.user.vai_tro)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện chức năng này.' });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  signToken,
  sanitizeUser,
  attachUser,
  requireAuth,
  requireRole,
};
