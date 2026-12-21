const { query, exec, nowLocalISO, transaction } = require('../db');

/**
 * Releases expired seat holds (FR-11, BR-01: 10-minute hold window).
 */
async function releaseExpiredHolds() {
  const now = nowLocalISO();
  let releasedOrders = 0;

  await transaction(async (tx) => {
    const expiredOrders = await query(
      `SELECT id FROM dbo.don_hang
       WHERE trang_thai = N'cho_thanh_toan'
         AND han_giu_ghe IS NOT NULL
         AND han_giu_ghe <= @now`,
      { now },
      tx
    );

    for (const order of expiredOrders) {
      await exec(
        `UPDATE dbo.don_hang SET trang_thai = N'het_han', updated_at = @now WHERE id = @id`,
        { now, id: order.id },
        tx
      );
      await exec(
        `UPDATE dbo.ve SET trang_thai = N'da_huy' WHERE don_hang_id = @id AND trang_thai = N'dang_giu'`,
        { id: order.id },
        tx
      );
      await exec(
        `UPDATE dbo.thanh_toan
         SET trang_thai = N'that_bai', ghi_chu = N'Hết hạn giữ ghế (10 phút)'
         WHERE don_hang_id = @id AND trang_thai = N'cho'`,
        { id: order.id },
        tx
      );
      await exec(
        `INSERT INTO dbo.lich_su_don_hang (don_hang_id, trang_thai_cu, trang_thai_moi, ghi_chu, nguoi_thuc_hien)
         VALUES (@id, N'cho_thanh_toan', N'het_han', N'Tự động nhả ghế do hết hạn giữ ghế 10 phút', N'Hệ thống')`,
        { id: order.id },
        tx
      );
      releasedOrders++;
    }
  });

  return releasedOrders;
}

function startScheduler() {
  releaseExpiredHolds().catch((err) => {
    console.error('[Scheduler] Initial hold release error:', err.message);
  });
  const interval = setInterval(async () => {
    try {
      const count = await releaseExpiredHolds();
      if (count > 0) {
        console.log(`[Scheduler] Released ${count} expired seat hold(s).`);
      }
    } catch (err) {
      console.error('[Scheduler] Error:', err.message);
    }
  }, 30000);
  if (interval.unref) interval.unref();
  return interval;
}

module.exports = { releaseExpiredHolds, startScheduler };
