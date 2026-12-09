# 1Tech Workplace — Quy chuẩn Kỹ thuật & Spec-Driven Development (SDD)

Dự án **1Tech Workplace** (`d:\DUAN\1Office`) áp dụng phương pháp **Spec-Driven Development (SDD)** thay cho kiểu *vibe coding*. Mọi thay đổi nghiệp vụ, tính năng mới, chỉnh sửa cấu trúc dữ liệu (SQLite) hoặc luồng bảo mật đều phải đi qua bản đặc tả rõ ràng trước khi sửa code.

---

## 1. Phân loại Yêu cầu (Chế độ thực thi)

### A. Luồng Spec-Driven Development (SDD 9 Bước — 5 Điểm Duyệt) — *Mặc định*
Áp dụng cho **mọi yêu cầu thêm tính năng mới, sửa logic nghiệp vụ (chấm công, tính lương, phân quyền, 1Chat, 1HRM, Admin IT...), sửa schema SQLite, hoặc tác động nhiều file**.
-> Kích hoạt và tuân thủ nghiêm ngặt skill `.agents/skills/spec-driven-development/SKILL.md`.

### B. Luồng Vận hành & Hotfix Nhỏ (*Fast-path*)
Chỉ áp dụng khi người dùng:
- Yêu cầu thao tác vận hành (bật/tắt port, xem log Docker/SQLite, hỏi thông tin cấu hình).
- Hoặc sửa lỗi UI/chính tả nhỏ cục bộ (`<= 15 dòng`), không thay đổi quy tắc nghiệp vụ hay dữ liệu.
*Ngay cả khi chạy Fast-path, vẫn phải chạy `npx.cmd tsc --noEmit`, `npm.cmd test`, và `npm.cmd run build` trước khi báo xong.*

---

## 2. Quy trình SDD 9 Bước & 5 Điểm Duyệt (Human-in-the-loop)

AI thực hiện toàn bộ 9 bước dưới đây trong thư mục `specs/<NNN>-<slug>/` và **BẮT BUỘC DỪNG LẠI** xin phê duyệt tại **5 điểm duyệt** (trừ khi người dùng xác nhận rõ ràng muốn duyệt nhanh / tự động chạy tiếp):

1. **Bước 1 — Soạn Spec & Liệt kê điểm chưa rõ (`spec.md`)**: Phân tích yêu cầu + codebase, sinh `spec.md` với mã yêu cầu nguyên tử `REQ-001`, `REQ-002`... và danh sách câu hỏi `[CẦN PO LÀM RÕ]`. Tuyệt đối không tự ý đoán quy tắc nghiệp vụ.
   - 🛑 **DUYỆT #1 [PO — Người hiểu nghiệp vụ]**: Trả lời câu hỏi chưa rõ & duyệt `spec.md`.
2. **Bước 2 — Chốt Spec & Khóa Baseline Yêu cầu**: Cập nhật câu trả lời PO vào `spec.md`, khóa `reqs.txt`.
3. **Bước 3 — Thiết kế Kỹ thuật (`design.md`)**: Thiết kế schema SQLite (`server/db.mjs`), API (`server/index.mjs`), Types (`src/types/index.ts`), UI components, phân tích **ảnh hưởng chéo sang module khác** để tránh sửa chỗ này hỏng chỗ kia, và phương án rollback.
   - 🛑 **DUYỆT #2 [Tech Lead — Trưởng nhóm kỹ thuật]**: Duyệt cách làm & kiến trúc trong `design.md`.
4. **Bước 4 — Lập Danh sách Soát Nghiệm thu (`checklist.md`)**: Xây dựng bảng kiểm tra nghiệm thu theo từng `REQ-` (bao gồm Edge cases, Permission, Security, Cross-module regression).
   - 🛑 **DUYỆT #3 [QA — Người kiểm thử]**: Duyệt Danh sách soát `checklist.md`.
5. **Bước 5 — Sinh Bộ Test Case & Phản biện Chống sót (`testcases.md`)**: Áp dụng skill `testcase` lập Coverage Map, bảng `TC-` (10 cột) và tự review vòng 2 độc lập để chống sót case.
   - 🛑 **DUYỆT #4 [QA — Người kiểm thử]**: Duyệt Bộ Test Case `testcases.md`.
6. **Bước 6 — Phân rã Công việc (`tasks.md`) & Test-First**: Chia phase rõ ràng, viết unit/integration test khung trước khi viết code tính năng.
7. **Bước 7 — Cài đặt Mã nguồn (Implement)**: Code đúng phạm vi `design.md` & `tasks.md`, tuyệt đối không sửa lan man ngoài spec.
8. **Bước 8 — AI Tự Kiểm Tra Chéo & Xác Minh Độc Lập**:
   - Chạy `npx.cmd tsc --noEmit`, `node --check server/db.mjs server/index.mjs`, `npm.cmd test`, `npm.cmd run build`.
   - Giao cho subagent độc lập (không thấy reasoning lập trình) kiểm tra chéo UI/API thực tế đối chiếu từng `REQ-` và `TC-`, điền kết quả thật vào `checklist.md`.
   - 🛑 **DUYỆT #5 [PO / Tech Lead / QA]**: Nghiệm thu cuối trước khi chốt phát hành.
9. **Bước 9 — Đóng Gói & Đồng Bộ Tài Liệu**: Cập nhật `docs/HDSD_KY_THUAT_IT.md` / `docs/HDSD_NGUOI_DUNG.md`, chạy `npx.cmd cap sync android` (nếu ảnh hưởng mobile), đánh dấu Spec `Shipped`.

---

## 3. Kiến trúc & Nguyên tắc Bất di bất dịch của 1Tech Workplace

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (`src/components/`, `src/context/AppContext.tsx`, `src/utils/`). Giao diện hoàn toàn bằng **tiếng Việt**, phong cách **Pastel** nhẹ nhàng sạch sẽ.
- **Backend & Database**: Node.js built-in HTTP + `node:sqlite` WAL tại `data/oneoffice.db` (`server/index.mjs`, `server/db.mjs`), phục vụ đồng thời cổng **3001** (API), **6060** (Cloudflare Tunnel), và **80** (HTTP LAN).
- **Quản lý State**: Mọi cấu hình/bảng dữ liệu dùng chung giữa các user phải lưu bền vững xuống SQLite (`saveFullStateToDb` / `loadFullStateFromDb`) — không chỉ lưu ở `localStorage` hay biến UI tạm.
- **Bảo mật & Ngày giờ**:
  - Tuyệt đối không lộ mật khẩu ra API/log (`/api/state` phải strip password).
  - Mọi tính toán ngày/giờ công phải dùng múi giờ địa phương (`getLocalDateStr()` / `dateUtils.ts`), không hardcode ngày mẫu.
- **Chống sửa chỗ này hỏng chỗ kia**: Trước khi sửa `AppContext.tsx`, `server/db.mjs`, `server/index.mjs` hoặc `HrmWorkspace.tsx`, phải grep kiểm tra toàn bộ điểm gọi chéo (`SocialWorkspace`, `ChatWorkspace`, `WorkWorkspace`, `CrmWorkspace`, `BiWorkspace`, `ItAdminPortal`, `AppShell`), hoặc tra cứu bản đồ phụ thuộc bằng **`floorplan`**.

---

## 4. Công cụ Trực quan hóa Kiến trúc & Sức khỏe Mã nguồn (`Floorplan` & `Archify`)

Hai skill đã cài đặt sẵn để hỗ trợ PO, Tech Lead và AI hiểu đúng cấu trúc hệ thống trước và sau mỗi thay đổi:

- **Floorplan (`floorplan`) — Bản đồ mã nguồn & Kiểm tra Sức khỏe (Health Check)**:
  - Mở nhanh bản đồ tương tác tại `floorplan/index.html` (chạy `node floorplan/serve.mjs` để hỏi đáp luồng chạy bằng ngôn ngữ tự nhiên) hoặc bản chia sẻ tĩnh `docs/architecture/1tech-floorplan.html`.
  - Ở **Bước 1 & Bước 3 SDD**, rà soát `floorplan/graph.json` (các cảnh báo bảo mật secrets, endpoint auth, file quá lớn > 1.000 dòng) và mối liên kết module trước khi chỉnh sửa `AppContext.tsx` / `server/`.
  - Tuyệt đối không chép nguyên văn giá trị mật khẩu/secret trong cảnh báo Health check ra phản hồi, log hay commit.
- **Archify (`archify` / `archify-pr`) — Sơ đồ Kiến trúc & Luồng Nghiệp vụ Tương tác**:
  - Sơ đồ kiến trúc tổng thể lưu tại `docs/architecture/1tech-architecture.html`.
  - Ở **Bước 3 (Thiết kế Kỹ thuật)** cho tính năng phức tạp/liên kết nhiều lớp, khuyến nghị xuất thêm sơ đồ Archify (`architecture`, `sequence`, `dataflow`, `erd`) đính kèm `design.md` giúp Tech Lead duyệt trực quan; ở **Bước 9**, cập nhật lại `floorplan` và sơ đồ kiến trúc trong `docs/architecture/`.
