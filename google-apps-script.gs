/**
 * MÁY CHỦ LƯU KẾT QUẢ (miễn phí, chạy trên Google Sheet)
 *
 * Kết quả nằm trong tab KetQua của Google Sheet chứa script này.
 * Tìm Sheet đó: trang Apps Script > biểu tượng (i) Tổng quan > Vùng chứa.
 *
 * Cập nhật code: dán toàn bộ file này vào Apps Script > Lưu > Triển khai >
 * Quản lý các tùy chọn triển khai > bút chì > Phiên bản mới > Triển khai (link giữ nguyên).
 *
 * Mở khóa cho một mã: xóa cả dòng của mã đó trong tab KetQua.
 */
const SLOTS = { den: 177, trang: 177, mint: 176 }; // tổng 530
const TEN_MAU = { den: 'Đen', trang: 'Trắng', mint: 'Xanh mint' };

function caiDat() {
  const ss = SpreadsheetApp.getActive();
  taoTab_(ss, 'KetQua', ['Mã nhân viên', 'Họ tên', 'Đăng nhập lúc', 'Kết quả', 'Quay lúc', 'Khóa phiên (không sửa)']);
}

function taoTab_(ss, ten, tieuDe) {
  if (ss.getSheetByName(ten)) return;
  const sh = ss.insertSheet(ten);
  sh.getRange(1, 1, sh.getMaxRows(), tieuDe.length).setNumberFormat('@'); // giữ số 0 đầu mã
  sh.getRange(1, 1, 1, tieuDe.length).setValues([tieuDe]).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function doPost(e) {
  // Mỗi lần chỉ xử lý một yêu cầu, tránh hai người lấy cùng một slot cuối.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return traLoi_(loi_('BUSY', 'Hệ thống đang đông, bạn thử lại sau vài giây nhé.'));
  try {
    const req = JSON.parse(e.postData.contents);
    const kq = xuLy_(req);
    SpreadsheetApp.flush();
    return traLoi_(kq);
  } catch (err) {
    console.error(err);
    return traLoi_(loi_('ERROR', 'Hệ thống gặp lỗi, bạn thử lại nhé.'));
  } finally {
    lock.releaseLock();
  }
}

function xuLy_(req) {
  const ma = String(req.code || '').trim().toUpperCase();
  const token = String(req.token || '');
  if (!/^\d{5}$/.test(ma) || !/^[a-f0-9]{32}$/.test(token)) {
    return loi_('INVALID', 'Mã nhân viên gồm đúng 5 chữ số, ví dụ 01234.');
  }
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('KetQua');
  const rows = sh.getDataRange().getDisplayValues().slice(1);
  const i = rows.findIndex(r => r[0].trim().toUpperCase() === ma);
  const row = rows[i];

  if (row && row[5] !== token) {
    return loi_('LOCKED', 'Mã này đã được sử dụng. Mỗi nhân viên chỉ được quay một lần.');
  }

  // Tải lại trang: chỉ tiếp tục lượt đang có, không tự khóa lại mã vừa được mở khóa.
  if (req.action === 'resume' && !row) return loi_('NOT_FOUND', 'Mã đã được mở khóa. Bạn nhập lại mã để vào quay nhé.');

  if (req.action === 'login' || req.action === 'resume') {
    if (row) return { ok: true, code: ma, name: row[1], color: maMau_(row[3]) };
    ghi_(sh, rows.length + 2, 1, [ma, '', gio_(), '', '', token]); // khóa mã ngay khi đăng nhập
    return { ok: true, code: ma, name: '', color: null };
  }

  if (req.action === 'spin') {
    if (!row) return loi_('NOT_FOUND', 'Bạn cần đăng nhập trước khi quay.');
    if (row[3]) return { ok: true, color: maMau_(row[3]) }; // đã quay: trả lại kết quả cũ
    const con = Object.assign({}, SLOTS);
    rows.forEach(r => { const m = maMau_(r[3]); if (m) con[m]--; });
    const mau = rutMau_(con);
    if (!mau) return loi_('EMPTY', 'Đã hết slot. Bạn liên hệ ban tổ chức nhé.');
    ghi_(sh, i + 2, 4, [TEN_MAU[mau], gio_()]);
    return { ok: true, color: mau };
  }
  return loi_('INVALID', 'Yêu cầu không hợp lệ.');
}

// Rút ngẫu nhiên một slot trong số slot còn lại
function rutMau_(con) {
  const ds = Object.keys(con).filter(m => con[m] > 0);
  let n = Math.floor(Math.random() * ds.reduce((t, m) => t + con[m], 0));
  for (const m of ds) { if (n < con[m]) return m; n -= con[m]; }
  return null;
}

function ghi_(sh, dong, cot, giaTri) {
  sh.getRange(dong, cot, 1, giaTri.length).setNumberFormat('@').setValues([giaTri]);
}
function maMau_(ten) { return Object.keys(TEN_MAU).find(m => TEN_MAU[m] === ten) || null; }
function gio_() { return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm:ss'); }
function loi_(error, message) { return { ok: false, error: error, message: message }; }
function traLoi_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
