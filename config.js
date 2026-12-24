// ====== CẤU HÌNH - chỉ cần sửa file này ======
const CONFIG = {
  // Dán link Web App của Google Apps Script vào đây (xem google-apps-script.gs).
  // Để trống = CHẠY THỬ: dữ liệu chỉ lưu trên trình duyệt này, không khóa mã giữa các máy.
  API_URL: "https://script.google.com/macros/s/AKfycbw1D6ZlBBz3CX2Xy8hDq8OeRMHKOOQlrkLUZRFKt3vplId7iAVSEYY1Hemo5gkQMKHBvg/exec",

  // true: quay xong, máy đó chỉ xem được kết quả, không đăng nhập mã khác.
  // Đổi thành false nếu nhiều người dùng chung một máy để quay.
  MOT_MAY_MOT_LUOT: true,

  // Số slot mỗi màu khi CHẠY THỬ. Khi chạy thật, sửa SLOTS trong google-apps-script.gs.
  DEMO_SLOTS: { den: 177, trang: 177, mint: 176 }, // tổng 530
};
