/**
 * Microsoft Word 365 Vietnamese Templates, Cover Pages, Quick Parts, SmartArt & Equations
 */

export interface WordTemplateItem {
  id: string;
  name: string;
  emoji: string;
  html: string;
}

const today = () => new Date().toLocaleDateString('vi-VN');

export const WORD_TEMPLATES: WordTemplateItem[] = [
  {
    id: 'cong_van',
    name: 'Công văn hành chính VN',
    emoji: '🏛️',
    html: `<table style="width:100%;border:none;margin-bottom:16px;"><tr><td style="width:45%;text-align:center;border:none;vertical-align:top;"><strong>TÊN CƠ QUAN / CÔNG TY</strong><br/>Số: ....../CV-CTY</td><td style="width:55%;text-align:center;border:none;vertical-align:top;"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/><strong>Độc lập – Tự do – Hạnh phúc</strong><br/><em>……, ngày ${today()}</em></td></tr></table>
<h2 style="text-align:center;">V/v: [Trích yếu nội dung công văn]</h2>
<p><strong>Kính gửi:</strong> Ban Giám đốc / Quý đối tác</p>
<p>Căn cứ kế hoạch công tác năm nay, chúng tôi trân trọng thông báo và đề nghị phối hợp triển khai nội dung sau:</p>
<ul><li>Nội dung trọng tâm thứ nhất.</li><li>Nội dung trọng tâm thứ hai và thời hạn hoàn thành.</li></ul>
<p>Rất mong nhận được sự quan tâm và phản hồi từ Quý cơ quan. Trân trọng cảm ơn!</p>`,
  },
  {
    id: 'hop_dong',
    name: 'Hợp đồng dịch vụ',
    emoji: '📜',
    html: `<p style="text-align:center;"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/><strong>Độc lập – Tự do – Hạnh phúc</strong></p>
<h1 style="text-align:center;">HỢP ĐỒNG CUNG CẤP DỊCH VỤ</h1>
<p>Hôm nay, ngày ${today()}, chúng tôi gồm:</p>
<p><strong>BÊN A (Bên thuê):</strong> Công ty …………………………………… — Đại diện: …………………</p>
<p><strong>BÊN B (Bên cung cấp):</strong> Công ty ……………………………… — Đại diện: …………………</p>
<h2>Điều 1. Phạm vi công việc</h2><p>Bên B đồng ý cung cấp dịch vụ theo đúng tiêu chuẩn kỹ thuật, chất lượng và tiến độ hai bên đã thống nhất.</p>
<h2>Điều 2. Giá trị hợp đồng &amp; Thanh toán</h2><p>Tổng giá trị hợp đồng: ………………… VNĐ. Hình thức thanh toán: Chuyển khoản ngân hàng.</p>
<h2>Điều 3. Cam kết chung</h2><p>Hợp đồng được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản.</p>`,
  },
  {
    id: 'bien_ban',
    name: 'Biên bản cuộc họp',
    emoji: '📋',
    html: `<h1 style="text-align:center;">BIÊN BẢN CUỘC HỌP</h1>
<p><strong>Thời gian:</strong> ${today()} &nbsp;|&nbsp; <strong>Địa điểm:</strong> Phòng họp trực tuyến Secure Workspace</p>
<p><strong>Chủ trì:</strong> [Họ tên] &nbsp;|&nbsp; <strong>Thư ký:</strong> [Họ tên]</p>
<h2>1. Nội dung thảo luận</h2><ul><li>Cập nhật tiến độ các hạng mục dự án tuần hiện tại.</li><li>Thống nhất giải pháp tháo gỡ các vướng mắc kỹ thuật.</li></ul>
<h2>2. Kết luận &amp; Phân công</h2>
<table style="width:100%;border-collapse:collapse;"><thead><tr><th style="border:1px solid #94a3b8;padding:6px;background:#e8eef7;">Hạng mục</th><th style="border:1px solid #94a3b8;padding:6px;background:#e8eef7;">Phụ trách</th><th style="border:1px solid #94a3b8;padding:6px;background:#e8eef7;">Hạn hoàn thành</th></tr></thead><tbody><tr><td style="border:1px solid #94a3b8;padding:6px;">Hoàn thiện báo cáo</td><td style="border:1px solid #94a3b8;padding:6px;">Phòng IT</td><td style="border:1px solid #94a3b8;padding:6px;">Thứ 6 tuần này</td></tr></tbody></table>`,
  },
  {
    id: 'don_nghi_phep',
    name: 'Đơn xin nghỉ phép',
    emoji: '✉️',
    html: `<p style="text-align:center;"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/><strong>Độc lập – Tự do – Hạnh phúc</strong></p>
<h1 style="text-align:center;">ĐƠN XIN NGHỈ PHÉP</h1>
<p><strong>Kính gửi:</strong> Ban Giám đốc &amp; Trưởng phòng</p>
<p><strong>Họ và tên:</strong> ………………………… — <strong>Chức vụ / Phòng ban:</strong> …………………………</p>
<p>Em viết đơn này kính đề nghị Ban Lãnh đạo cho em được nghỉ phép từ ngày …/…/…… đến hết ngày …/…/…… vì lý do cá nhân. Trong thời gian nghỉ, em đã bàn giao đầy đủ công việc cho đồng nghiệp phụ trách.</p>
<p>Em xin chân thành cảm ơn!</p>`,
  },
  {
    id: 'cv_pro',
    name: 'CV Xin Việc Chuyên Nghiệp',
    emoji: '👤',
    html: `<h1 style="color:#2B579A;margin-bottom:4px;">NGUYỄN VĂN A</h1>
<p><strong>Chuyên viên Công nghệ Thông tin</strong> • Email: email@company.com • SĐT: 09xx xxx xxx</p><hr/>
<h2>Mục tiêu nghề nghiệp</h2><p>Ứng dụng kinh nghiệm phát triển phần mềm và quản trị hệ thống để tối ưu vận hành doanh nghiệp.</p>
<h2>Kinh nghiệm làm việc</h2><ul><li><strong>Kỹ sư Phần mềm (2023 – Nay):</strong> Thiết kế hệ thống bảo mật nội bộ, tối ưu hiệu năng và triển khai tự động hóa.</li></ul>
<h2>Kỹ năng chuyên môn</h2><p>TypeScript, React, Node.js, Linux Server, Network Security, Office 365 AI.</p>`,
  },
];

export const COVER_PAGES = [
  {
    id: 'exec_blue',
    name: 'Trang Bìa Doanh Nghiệp (Xanh)',
    html: `<div style="border-left:10px solid #2B579A;padding:48px 32px;background:#f8fafc;margin-bottom:24px;page-break-after:always;">
      <div style="font-size:12px;letter-spacing:2px;color:#2B579A;font-weight:800;text-transform:uppercase;">SECURE REMOTE WORKSPACE • BÁO CÁO CHÍNH THỨC</div>
      <h1 style="font-size:34px;color:#0f172a;margin:18px 0 10px;">TIÊU ĐỀ TÀI LIỆU / DỰ ÁN</h1>
      <p style="font-size:16px;color:#475569;">Phụ đề mô tả ngắn gọn phạm vi và giá trị cốt lõi của tài liệu</p>
      <div style="margin-top:80px;font-size:13px;color:#334155;"><strong>Người thực hiện:</strong> [Họ và tên]<br/><strong>Ngày ban hành:</strong> ${today()}</div>
    </div><p></p>`,
  },
  {
    id: 'academic',
    name: 'Trang Bìa Học Thuật / Đồ Án',
    html: `<div style="border:3px double #1e293b;padding:48px 32px;text-align:center;margin-bottom:24px;page-break-after:always;">
      <p style="font-weight:700;font-size:14px;">TRƯỜNG ĐẠI HỌC / ĐƠN VỊ ĐÀO TẠO<br/>KHOA CÔNG NGHỆ THÔNG TIN</p>
      <div style="margin:64px 0;"><div style="font-size:14px;font-weight:700;letter-spacing:2px;">BÁO CÁO ĐỒ ÁN MÔN HỌC</div><h1 style="font-size:28px;margin:14px 0;">TÊN ĐỀ TÀI NGHIÊN CỨU</h1></div>
      <p style="margin-top:72px;font-size:13px;"><strong>Sinh viên thực hiện:</strong> [Họ và tên] — MSSV: [……….]<br/><strong>Giảng viên hướng dẫn:</strong> [Họ và tên]<br/><em>Năm học 2025 – 2026</em></p>
    </div><p></p>`,
  },
];

export const SMARTART_BLOCKS = [
  {
    name: 'Quy trình 3 bước',
    html: `<table style="width:100%;border-collapse:separate;border-spacing:8px;margin:12px 0;"><tr>
      <td style="background:#dbeafe;border:1.5px solid #2B579A;border-radius:8px;padding:10px;text-align:center;"><strong>Bước 1: Khởi tạo</strong><br/><span style="font-size:12px;">Phân tích &amp; lập kế hoạch</span></td>
      <td style="background:#dcfce7;border:1.5px solid #16a34a;border-radius:8px;padding:10px;text-align:center;"><strong>Bước 2: Triển khai</strong><br/><span style="font-size:12px;">Thực thi &amp; kiểm thử</span></td>
      <td style="background:#fef3c7;border:1.5px solid #d97706;border-radius:8px;padding:10px;text-align:center;"><strong>Bước 3: Bàn giao</strong><br/><span style="font-size:12px;">Nghiệm thu &amp; tối ưu</span></td>
    </tr></table><p></p>`,
  },
  {
    name: 'Khối 3 chỉ số KPI',
    html: `<table style="width:100%;border-collapse:separate;border-spacing:8px;margin:12px 0;"><tr>
      <td style="background:#f8fafc;border-top:4px solid #2B579A;border-radius:6px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;color:#2B579A;">98.5%</div><div style="font-size:12px;">Tỷ lệ hoàn thành</div></td>
      <td style="background:#f8fafc;border-top:4px solid #16a34a;border-radius:6px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;color:#16a34a;">+24%</div><div style="font-size:12px;">Tăng trưởng hiệu suất</div></td>
      <td style="background:#f8fafc;border-top:4px solid #d97706;border-radius:6px;padding:12px;text-align:center;"><div style="font-size:22px;font-weight:900;color:#d97706;">0 lỗi</div><div style="font-size:12px;">Sự cố an ninh</div></td>
    </tr></table><p></p>`,
  },
];

export const EQUATION_TEMPLATES = [
  { label: 'Bậc 2', html: `<span style="font-family:Cambria,Georgia,serif;font-style:italic;background:#f8fafc;padding:2px 6px;border-radius:4px;border:1px solid #e2e8f0;">x = (−b ± √(b² − 4ac)) / 2a</span> ` },
  { label: 'Tổng Σ', html: `<span style="font-family:Cambria,Georgia,serif;background:#f8fafc;padding:2px 6px;border-radius:4px;border:1px solid #e2e8f0;">∑<sub>i=1</sub><sup>n</sup> x<sub>i</sub> = x<sub>1</sub> + x<sub>2</sub> + … + x<sub>n</sub></span> ` },
  { label: 'Tích phân ∫', html: `<span style="font-family:Cambria,Georgia,serif;background:#f8fafc;padding:2px 6px;border-radius:4px;border:1px solid #e2e8f0;">∫<sub>a</sub><sup>b</sup> f(x) dx = F(b) − F(a)</span> ` },
  { label: 'Pytago', html: `<span style="font-family:Cambria,Georgia,serif;font-style:italic;background:#f8fafc;padding:2px 6px;border-radius:4px;border:1px solid #e2e8f0;">a² + b² = c²</span> ` },
];

export const WORD_DOC_THEMES = [
  { id: 'modern', name: 'Hiện đại (Calibri)', font: 'Calibri, "Segoe UI", Arial, sans-serif' },
  { id: 'vn_admin', name: 'Hành chính VN (Times)', font: '"Times New Roman", Times, serif' },
  { id: 'academic', name: 'Học thuật (Georgia)', font: 'Georgia, Cambria, serif' },
  { id: 'clean', name: 'Tối giản (Arial)', font: 'Arial, Helvetica, sans-serif' },
];
