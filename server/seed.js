const bcrypt = require('bcryptjs');
const { queryOne, exec, insertGetId, transaction, formatDateTime, formatDateOnly, closePool } = require('./db');

function dStr(offsetDays, hour = 0, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return formatDateTime(d);
}

function dateOnly(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatDateOnly(d);
}

async function seed({ force = false } = {}) {
  const existing = await queryOne(`SELECT COUNT(*) AS cnt FROM dbo.chi_nhanh`);
  if (existing && existing.cnt > 0 && !force) {
    console.log('[Seed] SQL Server database already seeded. Skipping.');
    return;
  }

  console.log('[Seed] Populating TLU_Cinema (SQL Server)...');

  await transaction(async (tx) => {
    if (force) {
      const tables = [
        'email_log', 'lich_su_in_ve', 'yeu_cau_hoan_tien', 'lich_su_don_hang',
        'thanh_toan', 'chi_tiet_combo', 've', 'don_hang', 'danh_gia',
        'suat_chieu', 'ghe', 'phong_chieu', 'khuyen_mai', 'bang_gia',
        'combo', 'banner', 'tin_tuc', 'phim', 'nguoi_dung', 'chi_nhanh', 'cau_hinh',
      ];
      for (const t of tables) {
        await exec(`DELETE FROM dbo.${t}`, {}, tx);
      }
      for (const t of tables.filter((x) => x !== 'cau_hinh')) {
        await exec(
          `IF EXISTS (SELECT 1 FROM sys.identity_columns WHERE object_id = OBJECT_ID(N'dbo.${t}') AND last_value IS NOT NULL)
             DBCC CHECKIDENT (N'dbo.${t}', RESEED, 0);`,
          {},
          tx
        );
      }
    }

    // 1. Config
    const configs = [
      ['cancel_min_hours', '4', 'Số giờ tối thiểu trước giờ chiếu để khách được hủy vé'],
      ['cancel_fee_percent', '10', 'Phí hủy vé (%) trừ vào số tiền hoàn lại'],
      ['hold_minutes', '10', 'Thời gian giữ ghế tạm (phút)'],
      ['max_seats_per_order', '8', 'Số ghế tối đa mỗi đơn hàng'],
      ['hotline', '1900 6868', 'Hotline hỗ trợ khách hàng'],
    ];
    for (const [khoa, gia_tri, mo_ta] of configs) {
      await exec(
        `MERGE dbo.cau_hinh AS target
         USING (SELECT @khoa AS khoa) AS src ON target.khoa = src.khoa
         WHEN MATCHED THEN UPDATE SET gia_tri = @gia_tri, mo_ta = @mo_ta
         WHEN NOT MATCHED THEN INSERT (khoa, gia_tri, mo_ta) VALUES (@khoa, @gia_tri, @mo_ta);`,
        { khoa, gia_tri, mo_ta },
        tx
      );
    }

    // 2. Pricing matrix
    const prices = [
      ['thuong', 'ngay_thuong', 50000],
      ['vip', 'ngay_thuong', 70000],
      ['thuong', 'cuoi_tuan', 65000],
      ['vip', 'cuoi_tuan', 85000],
    ];
    for (const [loai_ghe, loai_ngay, gia] of prices) {
      await exec(
        `INSERT INTO dbo.bang_gia (loai_ghe, loai_ngay, gia) VALUES (@loai_ghe, @loai_ngay, @gia)`,
        { loai_ghe, loai_ngay, gia },
        tx
      );
    }

    // 3. Branches
    const insBranch = (ten, dia_chi, so_dien_thoai) =>
      insertGetId(
        `INSERT INTO dbo.chi_nhanh (ten, dia_chi, so_dien_thoai, thanh_pho, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@ten, @dia_chi, @so_dien_thoai, N'Hà Nội', N'hoat_dong')`,
        { ten, dia_chi, so_dien_thoai },
        tx
      );
    const b1 = await insBranch('TLU Tây Sơn', '175 Tây Sơn, Đống Đa, Hà Nội', '024 3852 2201');
    const b2 = await insBranch('TLU Cầu Giấy', '128 Xuân Thủy, Cầu Giấy, Hà Nội', '024 3795 8899');
    await insBranch('TLU Mỹ Đình', 'Tầng 3, Dolphin Plaza, Nam Từ Liêm, Hà Nội', '024 6259 1122');
    const b3 = b2 + 1;

    // 4. Users
    const pwAdmin = bcrypt.hashSync('admin123', 10);
    const pwStaff = bcrypt.hashSync('staff123', 10);
    const pwUser = bcrypt.hashSync('123456', 10);
    const insUser = (ho_ten, email, sdt, hash, vai_tro, chi_nhanh_id) =>
      insertGetId(
        `INSERT INTO dbo.nguoi_dung (ho_ten, email, so_dien_thoai, mat_khau_hash, vai_tro, chi_nhanh_id, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@ho_ten, @email, @sdt, @hash, @vai_tro, @chi_nhanh_id, N'hoat_dong')`,
        { ho_ten, email, sdt, hash, vai_tro, chi_nhanh_id },
        tx
      );

    await insUser('Nguyễn Quản Trị', 'admin@tlucinema.vn', '0901000001', pwAdmin, 'quan_tri', null);
    const staff1Id = await insUser('Nhân viên TLU Tây Sơn', 'nv.tayson@tlucinema.vn', '0901000002', pwStaff, 'nhan_vien', b1);
    const staff2Id = await insUser('Nhân viên TLU Cầu Giấy', 'nv.caugiay@tlucinema.vn', '0901000003', pwStaff, 'nhan_vien', b2);
    await insUser('Nhân viên TLU Mỹ Đình', 'nv.mydinh@tlucinema.vn', '0901000004', pwStaff, 'nhan_vien', b3);
    const cust1Id = await insUser('Phạm Minh Anh', 'khachhang@gmail.com', '0987654321', pwUser, 'khach_hang', null);
    const cust2Id = await insUser('Hoàng Quốc Bảo', 'baohq@gmail.com', '0912345678', pwUser, 'khach_hang', null);
    const cust3Id = await insUser('Vũ Thảo Vy', 'vyvu@gmail.com', '0933445566', pwUser, 'khach_hang', null);

    // 5. Rooms & Seats
    const roomDefs = [
      { branch: b1, name: 'Phòng 01 (2D)', rows: 7, cols: 10 },
      { branch: b1, name: 'Phòng 02 (VIP)', rows: 8, cols: 10 },
      { branch: b2, name: 'Phòng 01 (2D)', rows: 7, cols: 10 },
      { branch: b2, name: 'Phòng 02 (2D)', rows: 7, cols: 8 },
      { branch: b3, name: 'Phòng 01 (IMAX)', rows: 8, cols: 10 },
    ];
    const rooms = [];
    const seatMapByRoom = {};
    for (const r of roomDefs) {
      const rid = await insertGetId(
        `INSERT INTO dbo.phong_chieu (chi_nhanh_id, ten_phong, so_hang, so_cot, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@branch, @name, @rows, @cols, N'hoat_dong')`,
        r,
        tx
      );
      rooms.push({ id: rid, ...r });
      seatMapByRoom[rid] = [];
      for (let i = 0; i < r.rows; i++) {
        const hang = String.fromCharCode(65 + i);
        const loaiGhe = i >= 3 && i < r.rows - 1 ? 'vip' : 'thuong';
        for (let c = 1; c <= r.cols; c++) {
          const sid = await insertGetId(
            `INSERT INTO dbo.ghe (phong_id, hang, so, loai_ghe)
             OUTPUT INSERTED.id
             VALUES (@rid, @hang, @c, @loaiGhe)`,
            { rid, hang, c, loaiGhe },
            tx
          );
          seatMapByRoom[rid].push({ id: sid, hang, so: c, loai_ghe: loaiGhe });
        }
      }
    }

    // 6. Movies
    const insMovie = (m) =>
      insertGetId(
        `INSERT INTO dbo.phim (ten, mo_ta, dao_dien, dien_vien, thoi_luong, the_loai, do_tuoi, ngay_khoi_chieu, dinh_dang, poster, trailer, nhan_hot, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@ten, @mo_ta, @dao_dien, @dien_vien, @thoi_luong, @the_loai, @do_tuoi, @ngay_khoi_chieu, @dinh_dang, @poster, @trailer, @nhan_hot, @trang_thai)`,
        m,
        tx
      );

    const m1 = await insMovie({
      ten: 'Avengers: Ngày Tận Thế',
      mo_ta: 'Biệt đội Avengers đối mặt với hiểm họa đa vũ trụ lớn nhất lịch sử khi những thực tại song song va chạm và đe dọa sự tồn vong của nhân loại.',
      dao_dien: 'Anthony Russo, Joe Russo',
      dien_vien: 'Robert Downey Jr., Chris Evans, Scarlett Johansson',
      thoi_luong: 150,
      the_loai: 'Khoa học, viễn tưởng',
      do_tuoi: 'T13',
      ngay_khoi_chieu: dateOnly(-10),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-01-f03675e0.jpg',
      trailer: 'https://www.youtube.com/embed/zBXCZmY8bNE',
      nhan_hot: 1,
      trang_thai: 'dang_chieu',
    });
    const m2 = await insMovie({
      ten: 'Dune: Hành Tinh Cát - Phần Ba',
      mo_ta: 'Paul Atreides bước vào chương cuối của hành trình định mệnh trên hành tinh sa mạc Arrakis khi cuộc thánh chiến lan rộng khắp thiên hà.',
      dao_dien: 'Denis Villeneuve',
      dien_vien: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
      thoi_luong: 150,
      the_loai: 'Khoa học, viễn tưởng',
      do_tuoi: 'T16',
      ngay_khoi_chieu: dateOnly(-8),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-02-7db0bbfd.jpg',
      trailer: 'https://www.youtube.com/embed/NdvqHc56lE0',
      nhan_hot: 1,
      trang_thai: 'dang_chieu',
    });
    const m3 = await insMovie({
      ten: 'Con Mắt Thứ Ba',
      mo_ta: 'Một cô gái trẻ phát hiện mình sở hữu khả năng nhìn thấy những linh hồn ẩn khuất sau một tai nạn kỳ bí, kéo theo hàng loạt sự kiện kinh hoàng.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 125,
      the_loai: 'Kinh dị',
      do_tuoi: 'T18',
      ngay_khoi_chieu: dateOnly(-6),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-03-899fd23d.jpg',
      trailer: 'https://www.youtube.com/embed/l4nNFf9kkAE',
      nhan_hot: 1,
      trang_thai: 'dang_chieu',
    });
    const m4 = await insMovie({
      ten: 'Pororo: Giải Cứu Lâu Đài Bánh Kẹo',
      mo_ta: 'Chú chim cánh cụt Pororo và những người bạn bước vào cuộc phiêu lưu ngọt ngào đầy màu sắc để giải cứu lâu đài bánh kẹo khỏi thế lực hắc ám.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Lồng tiếng Việt',
      thoi_luong: 67,
      the_loai: 'Hoạt hình, Phiêu lưu',
      do_tuoi: 'P',
      ngay_khoi_chieu: dateOnly(-7),
      dinh_dang: '2D Lồng tiếng',
      poster: '/assets/posters/beta-04-981d3f4d.png',
      trailer: 'https://www.youtube.com/embed/q_BVzkiv7Wg',
      nhan_hot: 0,
      trang_thai: 'dang_chieu',
    });
    const m5 = await insMovie({
      ten: 'Trại Giam Hạnh Phúc',
      mo_ta: 'Câu chuyện hài hước nhưng đầy cảm động về những con người đặc biệt tìm thấy niềm vui, tình bạn và hy vọng mới phía sau song sắt.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 127,
      the_loai: 'Hài hước, Tình cảm',
      do_tuoi: 'T16',
      ngay_khoi_chieu: dateOnly(-5),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-05-478de890.jpg',
      trailer: 'https://www.youtube.com/embed/7Wmrhp3e3O0',
      nhan_hot: 0,
      trang_thai: 'dang_chieu',
    });
    const m6 = await insMovie({
      ten: 'Mẹ Mìn: Giao Kèo Với Quỷ',
      mo_ta: 'Một bản giao kèo tăm tối trong quá khứ quay trở lại ám ảnh gia đình nhỏ, buộc họ phải đối mặt với nỗi kinh hoàng không lối thoát.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 113,
      the_loai: 'Hồi hộp, Ly kì',
      do_tuoi: 'T18',
      ngay_khoi_chieu: dateOnly(-4),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-06-58e461a9.jpg',
      trailer: 'https://www.youtube.com/embed/mTylSVV6zSo',
      nhan_hot: 1,
      trang_thai: 'dang_chieu',
    });
    const m7 = await insMovie({
      ten: 'Phi Vụ Bông Tuyết Vàng',
      mo_ta: 'Cuộc phiêu lưu hành động gay cấn pha lẫn yếu tố gia đình ấm áp xoay quanh phi vụ giải cứu bông tuyết vàng trước đêm Giáng Sinh.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 85,
      the_loai: 'Hành động, Gia đình',
      do_tuoi: 'T16',
      ngay_khoi_chieu: dateOnly(-3),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-07-3248f2e9.jpg',
      trailer: 'https://www.youtube.com/embed/yxEM5AoAyg8',
      nhan_hot: 0,
      trang_thai: 'dang_chieu',
    });
    const m8 = await insMovie({
      ten: 'Khởi Nguyên Giáng Sinh',
      mo_ta: 'Không khí lễ hội bình yên bỗng chốc biến thành cuộc rượt đuổi nghẹt thở khi bí mật đen tối từ quá khứ được khơi lại.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 115,
      the_loai: 'Giật gân',
      do_tuoi: 'T16',
      ngay_khoi_chieu: dateOnly(-2),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-08-b65d8339.jpg',
      trailer: 'https://www.youtube.com/embed/Z9I_VvYYYTk',
      nhan_hot: 0,
      trang_thai: 'dang_chieu',
    });
    const m9 = await insMovie({
      ten: 'Bắt Cá Ba Tay',
      mo_ta: 'Những tình huống dở khóc dở cười khi chàng trai đào hoa cố gắng xoay sở giữa ba mối tình cùng lúc.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 119,
      the_loai: 'Tình cảm, Hài hước',
      do_tuoi: 'T16',
      ngay_khoi_chieu: dateOnly(-2),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-09-f53dd0f8.jpg',
      trailer: 'https://www.youtube.com/embed/iA5zYU9P160',
      nhan_hot: 0,
      trang_thai: 'dang_chieu',
    });
    const m10 = await insMovie({
      ten: 'Look Back: Liệu Ta Có Dám Nhìn Lại',
      mo_ta: 'Câu chuyện sâu lắng về tình bạn, đam mê vẽ truyện tranh và những ký ức không thể phai mờ của tuổi trẻ.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 100,
      the_loai: 'Tình cảm',
      do_tuoi: 'T13',
      ngay_khoi_chieu: dateOnly(-1),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-10-d2f2a29b.jpg',
      trailer: 'https://www.youtube.com/embed/oOjcjs8x_EQ',
      nhan_hot: 1,
      trang_thai: 'dang_chieu',
    });

    // Suất chiếu đặc biệt (3 phim)
    const sp1 = await insMovie({
      ten: 'Huyết Thống',
      mo_ta: 'Suất chiếu đặc biệt tác phẩm kinh dị rùng rợn xoay quanh lời nguyền gia tộc kéo dài qua nhiều thế hệ.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 106,
      the_loai: 'Kinh dị',
      do_tuoi: 'T18',
      ngay_khoi_chieu: dateOnly(1),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-11-cc729efe.jpg',
      trailer: 'https://www.youtube.com/embed/T9_qgPR3h10',
      nhan_hot: 1,
      trang_thai: 'dac_biet',
    });
    const sp2 = await insMovie({
      ten: 'David: Cậu Bé Chăn Cừu',
      mo_ta: 'Suất chiếu đặc biệt bộ phim hoạt hình phiêu lưu đầy cảm hứng về lòng dũng cảm và niềm tin của cậu bé chăn cừu trẻ tuổi.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 109,
      the_loai: 'Hoạt hình, Phiêu lưu',
      do_tuoi: 'P',
      ngay_khoi_chieu: dateOnly(1),
      dinh_dang: '2D Lồng tiếng',
      poster: '/assets/posters/beta-12-4036483e.jpg',
      trailer: 'https://www.youtube.com/embed/GJhVQbjxr0g',
      nhan_hot: 1,
      trang_thai: 'dac_biet',
    });
    const sp3 = await insMovie({
      ten: 'Jumanji: Thế Giới Đảo Chiều',
      mo_ta: 'Suất chiếu đặc biệt phần tiếp theo của loạt phim phiêu lưu hài hước đình đám khi trò chơi Jumanji đảo lộn mọi quy luật.',
      dao_dien: 'Đang cập nhật',
      dien_vien: 'Đang cập nhật',
      thoi_luong: 121,
      the_loai: 'Phiêu lưu, Hài hước',
      do_tuoi: 'T13',
      ngay_khoi_chieu: dateOnly(1),
      dinh_dang: '2D Phụ đề',
      poster: '/assets/posters/beta-13-5c043849.jpg',
      trailer: 'https://www.youtube.com/embed/Gty6v9z0m5c',
      nhan_hot: 1,
      trang_thai: 'dac_biet',
    });

    // Phim sắp chiếu (20 phim từ Beta Cinemas)
    const comingSoonMovies = [
      ['Huyết Thống', 106, 'Kinh dị', 'T18', '2026-12-25', '/assets/posters/beta-11-cc729efe.jpg', 'https://www.youtube.com/embed/T9_qgPR3h10', 1],
      ['David: Cậu Bé Chăn Cừu', 109, 'Hoạt hình, Phiêu lưu', 'P', '2026-12-25', '/assets/posters/beta-12-4036483e.jpg', 'https://www.youtube.com/embed/GJhVQbjxr0g', 1],
      ['Jumanji: Thế Giới Đảo Chiều', 121, 'Phiêu lưu, Hài hước', 'T13', '2026-12-25', '/assets/posters/beta-13-5c043849.jpg', 'https://www.youtube.com/embed/Gty6v9z0m5c', 1],
      ['Muông Thú Bánh Quy', 90, 'Hoạt hình, Phiêu lưu', 'P', '2026-12-25', '/assets/posters/beta-14-1b51f6b7.jpg', 'https://www.youtube.com/embed/H2UMjOY_l2w', 0],
      ['Người Mẹ Xấu', 120, 'Tình cảm, Hành động', 'P', '2026-12-31', '/assets/posters/beta-15-19fa63c3.jpg', 'https://www.youtube.com/embed/j91XDpGxcc0', 0],
      ['Độc Phụ', 120, 'Kinh dị', 'P', '2027-01-01', '/assets/posters/beta-16-1049c5a0.jpg', 'https://www.youtube.com/embed/YbgM-Z0ctI4', 0],
      ['Phim Angry Birds 3', 98, 'Hoạt hình', 'P', '2027-01-01', '/assets/posters/beta-17-519b5561.png', 'https://www.youtube.com/embed/rMdUkUVb1WY', 1],
      ['Trên Con Đường Mới', 119, 'Hành động, Tình cảm', 'T18', '2027-01-01', '/assets/posters/beta-18-c033ce21.jpg', 'https://www.youtube.com/embed/m82Efx1f-WI', 0],
      ['Bà Chúa Tuyết', 99, 'Kinh dị', 'P', '2027-01-08', '/assets/posters/beta-19-1df61a98.jpg', 'https://www.youtube.com/embed/WrC9P7fm2Xc', 0],
      ['Cộng Trừ Nhân Chia', 120, 'Hồi hộp, Ly kì', 'P', '2027-01-08', '/assets/posters/beta-20-429df77e.jpg', 'https://www.youtube.com/embed/UYxZx_7LSK0', 0],
      ['Ma Cúp Bế', 110, 'Kinh dị', 'P', '2027-01-08', '/assets/posters/beta-21-1cfb3fb5.jpg', 'https://www.youtube.com/embed/lz4ScLnWaX0', 0],
      ['Thám Tử Lừng Danh Conan: Vụ Án Mạng Số 30', 93, 'Hành động, Hoạt hình', 'P', '2027-01-08', '/assets/posters/beta-22-688d1972.png', 'https://www.youtube.com/embed/pTG-TmB6cE8', 1],
      ['Viên Đạn Cuối Cùng', 120, 'Thể Thao', 'P', '2027-01-08', '/assets/posters/beta-23-4a8fbd70.png', 'https://www.youtube.com/embed/1Nbo6i0emGg', 0],
      ['Mật Vụ Ong 2', 106, 'Hành động, Giật gân', 'P', '2027-01-15', '/assets/posters/beta-24-c50ac564.jpg', 'https://www.youtube.com/embed/syw1FVYfnBM', 1],
      ['Nhất Quỷ Nhì Ma', 103, 'Kinh dị, Tâm lý', 'T18', '2027-01-15', '/assets/posters/beta-25-c7fb14d3.jpg', 'https://www.youtube.com/embed/VBCPRCxg130', 0],
      ['Vỏ Bọc Của Quỷ', 85, 'Tâm lý, Giật gân', 'P', '2027-01-15', '/assets/posters/beta-26-61ffd1ad.png', 'https://www.youtube.com/embed/Qqpn8l4jRTU', 0],
      ['Chuyến Đi Nhớ Đời', 120, 'Gia đình', 'P', '2027-01-22', '/assets/posters/beta-27-82e6d2e1.jpg', 'https://www.youtube.com/embed/CGxjGHyMXjM', 0],
      ['Hậu Duệ Máu Và Xương', 120, 'Phiêu lưu', 'P', '2027-01-22', '/assets/posters/beta-28-a1f28edf.png', 'https://www.youtube.com/embed/0AN7mWk26so', 0],
      ['Loạn Thế: Nghĩa Khí Anh Hùng', 120, 'Hành động, Hài hước', 'P', '2027-02-06', '/assets/posters/beta-29-0a2d63a1.jpg', 'https://www.youtube.com/embed/TCp3xkxSs8I', 0],
      ['Thám Tử Kiên 2: Lời Nguyền Hoàng Kim', 120, 'Trinh thám, Hồi Hộp', 'P', '2027-02-06', '/assets/posters/beta-30-3b32acd3.jpg', 'https://www.youtube.com/embed/Ti1ufFrgnn8', 1],
    ];
    for (const [ten, thoi_luong, the_loai, do_tuoi, ngay_khoi_chieu, poster, trailer, nhan_hot] of comingSoonMovies) {
      await insMovie({
        ten,
        mo_ta: `Phim ${ten} (${the_loai}) — Khởi chiếu tại TLU Cinema từ ngày ${ngay_khoi_chieu.split('-').reverse().join('/')}.`,
        dao_dien: 'Đang cập nhật',
        dien_vien: 'Đang cập nhật',
        thoi_luong,
        the_loai,
        do_tuoi,
        ngay_khoi_chieu,
        dinh_dang: '2D Phụ đề',
        poster,
        trailer,
        nhan_hot,
        trang_thai: 'sap_chieu',
      });
    }

    // 7. Combos
    const insCombo = (ten, mo_ta, gia) =>
      insertGetId(
        `INSERT INTO dbo.combo (ten, mo_ta, hinh_anh, gia, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@ten, @mo_ta, N'/assets/combo-default.svg', @gia, N'dang_ban')`,
        { ten, mo_ta, gia },
        tx
      );
    const cb1 = await insCombo('Sweet Combo 1', '1 Bắp rang bơ lớn + 2 Nước ngọt cỡ lớn', 85000);
    const cb2 = await insCombo('Beta Buddy Combo', '1 Bắp phô mai/caramel + 1 Nước ngọt lớn', 59000);
    const cb3 = await insCombo('Family Fun Combo', '2 Bắp lớn (mix vị) + 4 Nước ngọt lớn', 149000);
    await insCombo('Student Solo Combo', '1 Bắp vừa + 1 Trà đào cam sả mát lạnh', 49000);

    // 8. Promotions
    const promo1 = await insertGetId(
      `INSERT INTO dbo.khuyen_mai (ma, mo_ta, loai_giam, muc_giam, giam_toi_da, don_toi_thieu, han_dung, so_luot_toi_da, da_su_dung, trang_thai)
       OUTPUT INSERTED.id
       VALUES (N'TLUSINHVIEN', N'Giảm 20% tối đa 30.000đ dành cho sinh viên', N'phan_tram', 20, 30000, 50000, @han, 500, 12, N'hoat_dong')`,
      { han: dateOnly(60) },
      tx
    );
    await exec(
      `INSERT INTO dbo.khuyen_mai (ma, mo_ta, loai_giam, muc_giam, giam_toi_da, don_toi_thieu, han_dung, so_luot_toi_da, da_su_dung, trang_thai)
       VALUES (N'WELCOME20K', N'Giảm trực tiếp 20.000đ cho đơn từ 100.000đ', N'so_tien', 20000, NULL, 100000, @han, 200, 8, N'hoat_dong')`,
      { han: dateOnly(90) },
      tx
    );
    await exec(
      `INSERT INTO dbo.khuyen_mai (ma, mo_ta, loai_giam, muc_giam, giam_toi_da, don_toi_thieu, han_dung, so_luot_toi_da, da_su_dung, trang_thai)
       VALUES (N'BETA50K', N'Ưu đãi cuối tuần giảm 50.000đ cho đơn từ 250.000đ', N'so_tien', 50000, NULL, 250000, @han, 100, 5, N'hoat_dong')`,
      { han: dateOnly(30) },
      tx
    );

    // 9. Banners
    await exec(
      `INSERT INTO dbo.banner (tieu_de, mo_ta, hinh_anh, lien_ket, bat_dau, ket_thuc, thu_tu, trang_thai)
       VALUES (N'ĐẠI TIỆC ĐIỆN ẢNH MÙA LỄ HỘI — VÉ CHỈ TỪ 50K', N'Trải nghiệm bom tấn cực đã tại hệ thống TLU Cinema. Nhập mã TLUSINHVIEN giảm ngay 20%!', N'/assets/banner-1.jpg', @link, @bd, @kt, 1, N'hien_thi')`,
      { link: `/phim/${m1}`, bd: dateOnly(-30), kt: dateOnly(90) },
      tx
    );
    await exec(
      `INSERT INTO dbo.banner (tieu_de, mo_ta, hinh_anh, lien_ket, bat_dau, ket_thuc, thu_tu, trang_thai)
       VALUES (N'COMBO BẮP NƯỚC SIÊU HỜI — CHỈ TỪ 49.000Đ', N'Thưởng thức bắp rang caramel giòn rụm cùng nước ngọt mát lạnh khi đặt vé online!', N'/assets/banner-2.jpg', N'/gia-ve', @bd, @kt, 2, N'hien_thi')`,
      { bd: dateOnly(-30), kt: dateOnly(90) },
      tx
    );

    // 10. News
    const newsItems = [
      ['Thứ Hai Vui Vẻ — Đồng Giá Vé 50.000Đ Toàn Hệ Thống', 'Áp dụng cho mọi suất chiếu 2D ngày thứ Hai tại tất cả chi nhánh TLU Cinema.', 'Chào tuần mới đầy năng lượng cùng TLU Cinema! Vào mỗi thứ Hai hàng tuần, toàn bộ ghế thường 2D được áp dụng mức giá ưu đãi chỉ 50.000đ.', '/assets/banner-1.jpg', 'khuyen_mai', dateOnly(-4)],
      ['Ưu Đãi Học Sinh - Sinh Viên: Nhập Mã TLUSINHVIEN Giảm 20%', 'Chỉ cần xuất trình thẻ sinh viên khi soát vé tại quầy để nhận ưu đãi hấp dẫn.', 'Nhập mã TLUSINHVIEN ở bước thanh toán để được giảm 20% tối đa 30.000đ!', '/assets/banner-2.jpg', 'khuyen_mai', dateOnly(-2)],
      ['Khai Trương Phòng Chiếu IMAX Tại Chi Nhánh TLU Mỹ Đình', 'Âm thanh vòm sống động và màn hình cong siêu lớn đã chính thức đi vào hoạt động.', 'Khán giả đặt vé suất đầu tiên tại TLU Mỹ Đình sẽ được tặng ngay phần bắp rang miễn phí!', '/assets/poster-action.jpg', 'su_kien', dateOnly(-1)],
      ['Ra Mắt Combo Bắp Caramel Mới — Giòn Rụm Khó Cưỡng', 'Hương vị bắp caramel thủ công kết hợp trà đào cam sả mát lạnh cho mùa phim mới.', 'Đặt kèm vé online để tiết kiệm đến 20% so với mua lẻ tại quầy!', '/assets/banner-2.jpg', 'tin_tuc', dateOnly(0)],
    ];
    for (const [tieu_de, tom_tat, noi_dung, hinh_anh, loai, ngay_dang] of newsItems) {
      await exec(
        `INSERT INTO dbo.tin_tuc (tieu_de, tom_tat, noi_dung, hinh_anh, loai, ngay_dang, trang_thai)
         VALUES (@tieu_de, @tom_tat, @noi_dung, @hinh_anh, @loai, @ngay_dang, N'hien_thi')`,
        { tieu_de, tom_tat, noi_dung, hinh_anh, loai, ngay_dang },
        tx
      );
    }

    // 11. Showtimes
    const movieDurations = {
      [m1]: 150, [m2]: 150, [m3]: 125, [m4]: 67, [m5]: 127,
      [m6]: 113, [m7]: 85, [m8]: 115, [m9]: 119, [m10]: 100,
      [sp1]: 106, [sp2]: 109, [sp3]: 121,
    };
    const addShow = async (movieId, roomId, dayOffset, startH, startM) => {
      const start = dStr(dayOffset, startH, startM);
      const startDate = new Date(start.replace(' ', 'T'));
      const end = formatDateTime(new Date(startDate.getTime() + movieDurations[movieId] * 60000));
      const dow = startDate.getDay();
      const isWk = dow === 0 || dow === 5 || dow === 6;
      return insertGetId(
        `INSERT INTO dbo.suat_chieu (phim_id, phong_id, gio_bat_dau, gio_ket_thuc, gia_thuong, gia_vip, trang_thai)
         OUTPUT INSERTED.id
         VALUES (@movieId, @roomId, @start, @end, @gt, @gv, N'mo_ban')`,
        { movieId, roomId, start, end, gt: isWk ? 65000 : 50000, gv: isWk ? 85000 : 70000 },
        tx
      );
    };

    const pastShow1 = await addShow(m1, rooms[0].id, -1, 14, 0);
    const pastShow2 = await addShow(m2, rooms[1].id, -1, 19, 30);
    const pastShow3 = await addShow(m4, rooms[2].id, -1, 10, 0);

    let targetShow = null;
    for (let day = 0; day <= 3; day++) {
      await addShow(m4, rooms[0].id, day, 9, 0);
      await addShow(m1, rooms[0].id, day, 11, 15);
      await addShow(m5, rooms[0].id, day, 14, 0);
      await addShow(m1, rooms[0].id, day, 16, 30);
      const s = await addShow(m3, rooms[0].id, day, 19, 30);
      if (day === 2) targetShow = s;
      await addShow(m1, rooms[0].id, day, 22, 0);

      await addShow(m2, rooms[1].id, day, 10, 0);
      await addShow(m3, rooms[1].id, day, 12, 30);
      await addShow(m2, rooms[1].id, day, 15, 0);
      await addShow(m6, rooms[1].id, day, 17, 30);
      await addShow(m2, rooms[1].id, day, 20, 15);

      await addShow(m4, rooms[2].id, day, 9, 30);
      await addShow(m1, rooms[2].id, day, 12, 0);
      await addShow(m2, rooms[2].id, day, 15, 0);
      await addShow(m5, rooms[2].id, day, 17, 30);
      await addShow(m1, rooms[2].id, day, 20, 0);

      await addShow(m3, rooms[3].id, day, 13, 0);
      await addShow(m6, rooms[3].id, day, 16, 0);
      await addShow(m4, rooms[3].id, day, 18, 45);
      await addShow(m3, rooms[3].id, day, 21, 0);

      await addShow(m1, rooms[4].id, day, 10, 30);
      await addShow(m7, rooms[4].id, day, 13, 30);
      await addShow(m8, rooms[4].id, day, 16, 0);
      await addShow(m9, rooms[4].id, day, 19, 0);
      await addShow(m10, rooms[4].id, day, 21, 30);

      await addShow(sp1, rooms[3].id, day, 10, 30);
      await addShow(sp2, rooms[2].id, day, 22, 15);
      await addShow(sp3, rooms[1].id, day, 22, 45);
    }

    // 12. Sample Orders
    const o1 = await insertGetId(
      `INSERT INTO dbo.don_hang (ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, kenh_ban, khuyen_mai_id, tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at)
       OUTPUT INSERTED.id
       VALUES (N'TLUUSED1', @u, @b, @s, N'online', @p, 140000, 85000, 30000, 195000, N'da_su_dung', @c, @up)`,
      { u: cust1Id, b: b1, s: pastShow1, p: promo1, c: dStr(-2, 10, 0), up: dStr(-1, 13, 45) },
      tx
    );
    const t1a = await insertGetId(
      `INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in)
       OUTPUT INSERTED.id VALUES (@o, @s, @g, 70000, N'TLUQR-DEMO0001A', N'da_su_dung', 1)`,
      { o: o1, s: pastShow1, g: seatMapByRoom[rooms[0].id][34].id }, tx
    );
    await exec(
      `INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in)
       VALUES (@o, @s, @g, 70000, N'TLUQR-DEMO0001B', N'da_su_dung', 1)`,
      { o: o1, s: pastShow1, g: seatMapByRoom[rooms[0].id][35].id }, tx
    );
    await exec(`INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao) VALUES (@o, @c, 1, 85000, 1)`, { o: o1, c: cb1 }, tx);
    await exec(`INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at) VALUES (@o, N'vnpay_sandbox', N'VNPAY-DEMO-001', 195000, N'thanh_cong', N'Thanh toán VNPay Sandbox', @dt)`, { o: o1, dt: dStr(-2, 10, 2) }, tx);
    await exec(`INSERT INTO dbo.lich_su_in_ve (ve_id, nhan_vien_id, thoi_diem_in) VALUES (@t, @nv, @dt)`, { t: t1a, nv: staff1Id, dt: dStr(-1, 13, 45) }, tx);

    const o2 = await insertGetId(
      `INSERT INTO dbo.don_hang (ma_dat_ve, chi_nhanh_id, suat_chieu_id, nhan_vien_id, kenh_ban, ten_khach_le, tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at)
       OUTPUT INSERTED.id
       VALUES (N'TLUPOS01', @b, @s, @nv, N'tai_quay', N'Đỗ Văn Minh', 170000, 59000, 0, 229000, N'da_su_dung', @c, @up)`,
      { b: b1, s: pastShow2, nv: staff1Id, c: dStr(-1, 18, 40), up: dStr(-1, 19, 10) },
      tx
    );
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 85000, N'TLUQR-DEMO0002A', N'da_su_dung', 1)`, { o: o2, s: pastShow2, g: seatMapByRoom[rooms[1].id][44].id }, tx);
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 85000, N'TLUQR-DEMO0002B', N'da_su_dung', 1)`, { o: o2, s: pastShow2, g: seatMapByRoom[rooms[1].id][45].id }, tx);
    await exec(`INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao) VALUES (@o, @c, 1, 59000, 1)`, { o: o2, c: cb2 }, tx);
    await exec(`INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at) VALUES (@o, N'tien_mat', N'CASH-DEMO-002', 229000, N'thanh_cong', N'Thu tiền mặt tại quầy', @dt)`, { o: o2, dt: dStr(-1, 18, 41) }, tx);

    const o3 = await insertGetId(
      `INSERT INTO dbo.don_hang (ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, kenh_ban, tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at)
       OUTPUT INSERTED.id
       VALUES (N'TLUPAID3', @u, @b, @s, N'online', 140000, 85000, 0, 225000, N'da_thanh_toan', @c, @up)`,
      { u: cust1Id, b: b1, s: targetShow, c: dStr(0, 8, 30), up: dStr(0, 8, 32) },
      tx
    );
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 70000, N'TLUQR-DEMO0003A', N'hop_le', 0)`, { o: o3, s: targetShow, g: seatMapByRoom[rooms[0].id][32].id }, tx);
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 70000, N'TLUQR-DEMO0003B', N'hop_le', 0)`, { o: o3, s: targetShow, g: seatMapByRoom[rooms[0].id][33].id }, tx);
    await exec(`INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao) VALUES (@o, @c, 1, 85000, 0)`, { o: o3, c: cb1 }, tx);
    await exec(`INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at) VALUES (@o, N'vnpay_sandbox', N'VNPAY-DEMO-003', 225000, N'thanh_cong', N'Thanh toán VNPay Sandbox', @dt)`, { o: o3, dt: dStr(0, 8, 32) }, tx);

    const o4 = await insertGetId(
      `INSERT INTO dbo.don_hang (ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, nhan_vien_id, kenh_ban, tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at)
       OUTPUT INSERTED.id
       VALUES (N'TLUPOS02', @u, @b, @s, @nv, N'tai_quay', 150000, 149000, 0, 299000, N'da_su_dung', @c, @up)`,
      { u: cust2Id, b: b2, s: pastShow3, nv: staff2Id, c: dStr(-1, 9, 20), up: dStr(-1, 9, 55) },
      tx
    );
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 50000, N'TLUQR-DEMO0004A', N'da_su_dung', 1)`, { o: o4, s: pastShow3, g: seatMapByRoom[rooms[2].id][12].id }, tx);
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 50000, N'TLUQR-DEMO0004B', N'da_su_dung', 1)`, { o: o4, s: pastShow3, g: seatMapByRoom[rooms[2].id][13].id }, tx);
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai, so_lan_in) VALUES (@o, @s, @g, 50000, N'TLUQR-DEMO0004C', N'da_su_dung', 1)`, { o: o4, s: pastShow3, g: seatMapByRoom[rooms[2].id][14].id }, tx);
    await exec(`INSERT INTO dbo.chi_tiet_combo (don_hang_id, combo_id, so_luong, don_gia, da_giao) VALUES (@o, @c, 1, 149000, 1)`, { o: o4, c: cb3 }, tx);
    await exec(`INSERT INTO dbo.thanh_toan (don_hang_id, phuong_thuc, ma_giao_dich, so_tien, trang_thai, ghi_chu, created_at) VALUES (@o, N'qr_tai_quay', N'QRPOS-DEMO-004', 299000, N'thanh_cong', N'Quét QR tại quầy', @dt)`, { o: o4, dt: dStr(-1, 9, 21) }, tx);

    const o5 = await insertGetId(
      `INSERT INTO dbo.don_hang (ma_dat_ve, nguoi_dung_id, chi_nhanh_id, suat_chieu_id, kenh_ban, tien_ve, tien_combo, giam_gia, tong_tien, trang_thai, created_at, updated_at)
       OUTPUT INSERTED.id
       VALUES (N'TLUCNC05', @u, @b, @s, N'online', 100000, 0, 0, 100000, N'da_huy', @c, @up)`,
      { u: cust3Id, b: b1, s: targetShow, c: dStr(-1, 15, 0), up: dStr(0, 9, 0) },
      tx
    );
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai) VALUES (@o, @s, @g, 50000, N'TLUQR-DEMO0005A', N'da_huy')`, { o: o5, s: targetShow, g: seatMapByRoom[rooms[0].id][15].id }, tx);
    await exec(`INSERT INTO dbo.ve (don_hang_id, suat_chieu_id, ghe_id, gia, ma_qr, trang_thai) VALUES (@o, @s, @g, 50000, N'TLUQR-DEMO0005B', N'da_huy')`, { o: o5, s: targetShow, g: seatMapByRoom[rooms[0].id][16].id }, tx);
    await exec(`INSERT INTO dbo.yeu_cau_hoan_tien (don_hang_id, so_tien_goc, phi_huy, so_tien_hoan, ly_do, trang_thai) VALUES (@o, 100000, 10000, 90000, N'Bận việc đột xuất không thể đi xem', N'cho_xu_ly')`, { o: o5 }, tx);

    // 13. Reviews
    const revs = [
      [cust1Id, m1, 5, 'Kỹ xảo Avengers: Ngày Tận Thế quá mãn nhãn! Âm thanh phòng VIP TLU Tây Sơn đánh cực đã tai.'],
      [cust2Id, m1, 4, 'Nhịp phim nhanh, hành động kịch tính. Rất đáng tiền xem cùng hội bạn!'],
      [cust3Id, m2, 5, 'Dune Phần Ba hoành tráng, góc quay sa mạc đẹp như tranh vẽ.'],
      [cust2Id, m4, 5, 'Cả nhà mình đều thích mê Pororo, bé nhà mình cười suốt buổi!'],
    ];
    for (const [u, p, d, nd] of revs) {
      await exec(
        `INSERT INTO dbo.danh_gia (nguoi_dung_id, phim_id, diem, noi_dung, trang_thai_duyet)
         VALUES (@u, @p, @d, @nd, N'da_duyet')`,
        { u, p, d, nd },
        tx
      );
    }

    // 14. Sample Email Log
    await exec(
      `INSERT INTO dbo.email_log (nguoi_nhan, tieu_de, noi_dung, loai)
       VALUES (N'khachhang@gmail.com', N'[TLU Cinema] Xác nhận đặt vé #TLUPAID3', N'Cảm ơn Phạm Minh Anh đã đặt vé tại TLU Tây Sơn. Mã đặt vé: TLUPAID3. Vui lòng xuất trình mã QR tại quầy để vào phòng chiếu.', N've_dien_tu')`,
      {},
      tx
    );
  });

  console.log('[Seed] Done! Demo accounts:');
  console.log('  Admin:       admin@tlucinema.vn / admin123');
  console.log('  NV Tây Sơn:  nv.tayson@tlucinema.vn / staff123 (TLU Tây Sơn)');
  console.log('  NV Cầu Giấy: nv.caugiay@tlucinema.vn / staff123 (TLU Cầu Giấy)');
  console.log('  NV Mỹ Đình:  nv.mydinh@tlucinema.vn / staff123 (TLU Mỹ Đình)');
  console.log('  Customer:    khachhang@gmail.com / 123456');
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  seed({ force })
    .then(() => closePool())
    .catch(async (err) => {
      console.error('[Seed] Error:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = { seed };
