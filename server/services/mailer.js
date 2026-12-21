const { exec } = require('../db');

async function sendMail({ to, subject, body, type = 'thong_bao' }) {
  try {
    await exec(
      `INSERT INTO dbo.email_log (nguoi_nhan, tieu_de, noi_dung, loai)
       VALUES (@to, @subject, @body, @type)`,
      { to, subject, body, type }
    );
    return true;
  } catch (err) {
    console.error('Failed to record email log:', err.message);
    return false;
  }
}

module.exports = { sendMail };
