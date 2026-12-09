# Bộ Test Case & Coverage Map — Spec `003`: `1AI Meeting` & `1AI Talent`

## 1. Coverage Map (`REQ-` -> `TC-`)
- `REQ-001` -> `TC-01`, `TC-02`
- `REQ-002` -> `TC-03`, `TC-04`
- `REQ-003` -> `TC-05`
- `REQ-004` -> `TC-05`
- `REQ-005` -> `TC-06`
- `REQ-006` -> `TC-07`
- `REQ-007` -> `TC-08`
- `REQ-008` -> `TC-09`, `TC-10`
- `REQ-009` -> `TC-11`
- `REQ-010` -> `TC-12`, `TC-13`

## 2. Danh sách Test Case (10 cột chuẩn)

| Mã TC | Mục tiêu | REQ | Điều kiện trước | Bước thực hiện | Dữ liệu test | Kết quả mong đợi | Mức độ | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Backfill module `'meeting'` trên DB cũ & điều hướng `1AI Meeting` | `REQ-001` | DB chỉ có 7 module cũ (`no meeting`) | Gọi `loadFullStateFromDb()` / mở app và bấm `1AI Meeting` | DB legacy 7 modules | Tự có module `'meeting'`; user được cấp quyền vào thẳng `MeetingWorkspace` | P0 | Chờ cài đặt | Anti-regression DB cũ |
| `TC-02` | Tạo cuộc họp, Speaker Diarization, lưu SQLite WAL | `REQ-001` | Đăng nhập user hợp lệ | Tạo họp mới, thêm 2 lượt nói gán Speaker A/B, F5 reload trang | Cuộc họp `Sprint Review Q4` | Dữ liệu cuộc họp & transcript giữ nguyên sau F5 qua `/api/sync/meetings` | P0 | Chờ cài đặt | |
| `TC-03` | Guard bắt buộc API key khi chưa cấu hình | `REQ-002`, `REQ-010` | Không có `aiConfig.apiKey` và không có ENV key | Gọi `POST /api/ai/meeting/analyze`, `/api/ai/talent/generate-jd`, `/api/ai/talent/screen-cv` | Body hợp lệ | Tất cả trả `HTTP 400`, `code: 'AI_KEY_REQUIRED'`, thông báo tiếng Việt | P0 | Chờ cài đặt | Kiểm tra `Q-01` |
| `TC-04` | AI Gateway phân tích họp (Gemini & OpenAI format) | `REQ-002` | Config mock Gemini & OpenAI key + injected `fetchImpl` | Chạy `analyzeMeetingWithAi()` cho cả 2 provider với JSON markdown fence | Transcript 3 lượt nói | Parse sạch JSON `{ summary, decisions, actionItems }`, đủ schema hợp lệ | P0 | Chờ cài đặt | Unit test server |
| `TC-05` | Đẩy Action Items sang `1Work` chống trùng & tính tỷ lệ hoàn thành | `REQ-003`, `REQ-004` | Cuộc họp có 2 Action Items | Chọn cả 2 đẩy sang `1Work`, đổi 1 task thành `done`, bấm đẩy lại lần 2 | Task gắn `meetingId` | Tạo đúng 2 task; lần 2 không tạo trùng; chất lượng họp báo `50%` hoàn thành | P0 | Chờ cài đặt | |
| `TC-06` | Tạo JD & AI JD Generator (Gemini/OpenAI) | `REQ-005` | Có quyền HR/Quản lý + mock provider | Chạy `generateJobDescriptionWithAi()`, lưu JD qua `/api/sync/recruitment` | `Senior React Engineer` | Sinh mô tả/yêu cầu/quyền lợi/kỹ năng đầy đủ và lưu bền vững SQLite | P0 | Chờ cài đặt | |
| `TC-07` | Sàng lọc CV tải lên `/api/upload` & Xếp hạng `% Match` | `REQ-006` | JD yêu cầu `React, TypeScript, SQLite`, CV file TXT/PDF text | Gọi `screenCandidateCvWithAi()` đọc buffer file & sắp xếp ứng viên | 2 ứng viên điểm `88` và `45` | `matchScore` kẹp `[0..100]`, tách `matchedSkills`/`missingSkills`, rank `88` đứng trên | P0 | Chờ cài đặt | |
| `TC-08` | Lịch phỏng vấn, Tóm tắt AI & Soạn Email cá nhân hóa | `REQ-007` | Ứng viên ở vòng phỏng vấn | Thêm lịch phỏng vấn, chạy `summarizeInterviewWithAi` & `draftRecruitmentEmailWithAi` | Loại `interview`, `offer`, `reject` | Trả email đúng tên ứng viên/vị trí/thời gian & lưu vào `emailLogs` | P0 | Chờ cài đặt | |
| `TC-09` | Kanban Pipeline SQLite & Phân quyền Tuyển dụng | `REQ-008` | User thường (không `isHR`/không quyền QL) vs User HR | Kiểm tra UI/API sửa ứng viên với 2 user | User thường `emp-3` vs HR `emp-2` | User HR thao tác đầy đủ; user thường bị chặn chỉnh sửa/gọi `/api/ai/talent/*` | P0 | Chờ cài đặt | Security RBAC |
| `TC-10` | Onboard ứng viên sang Danh bạ `1HRM` & chống trùng email | `REQ-008` | Ứng viên chuyển sang `onboarded` | Xác nhận Onboard sang `1HRM`; thử Onboard lặp hoặc trùng email NV cũ | Email trùng & email mới | Email mới tạo `Employee` thành công và gán `hiredEmployeeId`; email trùng bị chặn | P0 | Chờ cài đặt | |
| `TC-11` | Tính Analytics Recruitment & Cảnh báo rủi ro | `REQ-009` | 1 JD quá hạn chưa đủ `headcount`, 1 ứng viên kẹt `> 7` ngày, 1 ứng viên `onboarded` | Tính metrics `computeRecruitmentAnalytics()` | Dữ liệu chuẩn xác định | Trả đúng `avgTimeToHireDays`, `costPerHire`, hiệu quả nguồn và `>= 2` cảnh báo rủi ro | P1 | Chờ cài đặt | |
| `TC-12` | Bảo mật AI Key & Masking trong `/admin` và `/api/state` | `REQ-010` | Lưu key giả định `AIzaTestSecret987654321` qua `/api/admin/ai-config` | Gọi `GET /api/admin/ai-config`, `GET /api/state`, `loadFullStateFromDb()` | Key mẫu | Không endpoint nào trả chuỗi `AIzaTestSecret987654321`; chỉ có `maskedKey: "AIzaTe...4321"` và ghi `audit_logs` | P0 | Chờ cài đặt | Security critical |
| `TC-13` | `tsc`, `node --check`, `npm test`, `npm run build` & E2E trình duyệt | `REQ-010` | Full implementation | Chạy toàn bộ check + kiểm thử E2E bằng browser subagent trên `http://localhost:6060` | Web + Admin | Zero TypeScript/Syntax/Build error; mọi flow chính chạy sạch không console error | P0 | Chờ cài đặt | |

## 3. Rà soát Chống sót Vòng 2 (Independent Review)
- Đã kiểm tra thêm 3 ca biên dễ sót và bổ sung vào Thiết kế:
  1. **Giữ nguyên API Key khi IT Admin đổi Model**: Nếu IT Admin chỉ đổi từ `gemini-2.5-flash` sang `gpt-4o-mini` hoặc ngược lại mà ô Key để trống, không được ghi đè mất key cũ nếu cùng provider, còn nếu đổi provider thì yêu cầu nhập key phù hợp hoặc xóa key rõ ràng qua nút riêng.
  2. **Lưu Full State fallback (`PUT /api/state`)**: Nếu client gửi `PUT /api/state` lên server, `saveFullStateToDb` KHÔNG BAO GIỜ được xóa hoặc ghi đè `system_kv['aiConfig']`.
  3. **PDF/DOCX thực tế khi upload làm CV**: Ngoài file `.txt`/`.md`, nhiều CV upload thật là `.pdf` hoặc `.docx`; `server/aiGateway.mjs` cần trích xuất text từ `.docx` (`word/document.xml` nếu là zip chuẩn) hoặc gửi thẳng PDF base64 `inlineData` cho Gemini / trích đoạn text an toàn cho OpenAI thay vì đọc nhầm binary rác!
