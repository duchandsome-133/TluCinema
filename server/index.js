require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { testConnection, dbConfig } = require('./db');
const { attachUser } = require('./auth');
const { seed } = require('./seed');
const { startScheduler } = require('./services/scheduler');

const authRoutes = require('./routes/auth');
const publicRoutes = require('./routes/public');
const bookingRoutes = require('./routes/booking');
const staffRoutes = require('./routes/staff');
const adminRoutes = require('./routes/admin');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(attachUser);

app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.json({ ok: true, service: 'TLU Cinema API', database: 'Microsoft SQL Server', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ ok: false, error: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use('/api', bookingRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/admin', adminRoutes);

app.use('/assets', express.static(path.join(__dirname, '..', 'public', 'assets')));

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API endpoint not found.' });
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3000);

async function bootstrap() {
  try {
    await testConnection();
    console.log(`[SQL Server] Connected to ${dbConfig.server}/${dbConfig.database}`);
    await seed();
    startScheduler();
    app.listen(PORT, () => {
      console.log(`\n🎬 TLU Cinema server running at http://localhost:${PORT}\n`);
    });
  } catch (err) {
    console.error('\n❌ Không thể kết nối Microsoft SQL Server!');
    console.error('   Chi tiết:', err.message);
    console.error('\n👉 Hướng dẫn khắc phục nhanh:');
    console.error('   1. Bật dịch vụ SQL Server (services.msc -> SQL Server (MSSQLSERVER) -> Start).');
    console.error('   2. Chạy file database/schema_sqlserver.sql trong SSMS hoặc sqlcmd để tạo database TLU_Cinema.');
    console.error('   3. Cập nhật thông tin đăng nhập (DB_SERVER, DB_USER, DB_PASSWORD...) trong file .env.');
    console.error('   4. Chạy lại: npm run seed && npm start\n');
    process.exit(1);
  }
}

bootstrap();
