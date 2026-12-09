# Spec `002`: Hoàn thiện Nghiệp vụ Cốt lõi 1Tech Workplace

- **Mã Spec**: `002-core-business-completion`
- **Trạng thái**: `Shipped (Hoàn tất 2026-12-07)`
- **Ngày tạo**: `2026-12-06`
- **Người yêu cầu (PO)**: `Ban Điều hành / Chủ sở hữu 1Tech Workplace`

---

## 1. Bối cảnh & Mục tiêu Nghiệp vụ
- **Vấn đề cần giải quyết**:
  1. **Liên thông Chấm công – Đơn từ (1BPA) – Bảng lương còn khuyết chốt kỳ & tính trùng/thiếu**: `src/utils/payroll.ts` mới đếm đơn `leave` nhưng chưa trừ/gộp thông minh theo ngày thực tế để tránh cộng 2 lần nếu nhân viên có bản ghi chấm công cùng ngày, chưa xét đơn công tác (`travel`), chưa có cơ chế **khóa kỳ lương** (khi kỳ đã chốt vẫn có thể sửa/duyệt chấm công làm sai lệch lương), và nhân viên chưa có chế độ xem/in **Phiếu lương cá nhân** rõ ràng theo từng kỳ.
  2. **Đính kèm tệp vẫn nhúng Base64 hoặc chỉ lưu metadata tạm**: `PostComposer.tsx` đang dùng `readAsDataURL` nhúng ảnh/video trực tiếp vào JSON trong SQLite, còn đính kèm tệp trong bài viết/`1Chat` chưa lưu tệp thật trên máy chủ nên các thiết bị khác không tải được tệp thật và làm phình kích thước `/api/state`.
  3. **Ghi đè toàn bộ SQLite qua `PUT /api/state`**: Hiện mọi thao tác nghiệp vụ (chấm công, duyệt đơn, đăng bài, cập nhật công việc) đều đẩy lại toàn bộ 22 bảng lên máy chủ, dễ gây xung đột ghi đè chéo khi nhiều nhân viên thao tác cùng lúc.
- **Kết quả mong đợi**:
  - Chu trình **Chấm công GPS/Wi-Fi → Đơn từ 1BPA → Bảng lương → Khóa kỳ lương → Phiếu lương cá nhân** khép kín, nhất quán, không tính trùng công và không bị sửa nhầm sau khi chốt kỳ.
  - Ảnh, video và tài liệu đính kèm trên **Bảng tin (Social)** và **1Chat** được tải lên lưu thật tại `data/uploads/` qua API an toàn và xem/tải được trên mọi trình duyệt/thiết bị.
  - Các nghiệp vụ tần suất cao (chấm công, duyệt đơn, kỳ lương, công việc, bài viết/bình luận) đồng bộ tăng trưởng qua API riêng theo giao dịch SQLite an toàn mà vẫn giữ tương thích fallback.
- **Phạm vi (In-scope / Out-of-scope)**:
  - **Trong phạm vi**: Liên thông nghiệp vụ HRM–Payroll (khóa kỳ lương, phiếu lương cá nhân, chống trùng phép/công tác với chấm công), Upload/tải tệp thật tại `server/index.mjs` (`data/uploads/`), và API đồng bộ từng phần (`Granular Sync`) cho 4 nhóm nghiệp vụ cốt lõi.
  - **Ngoài phạm vi (Không làm trong spec này)**: Tách nhỏ file `AppContext.tsx` / `ItAdminPortal.tsx`, thay đổi cơ chế seed mật khẩu `seedData.ts`, tích hợp cổng ngân hàng/chữ ký số thật hoặc lưu trữ đám mây S3 ngoài máy chủ nội bộ.

---

## 2. Quyết định Nghiệp vụ đã chốt của PO (`2026-12-06`)

| Mã câu hỏi | Chủ đề | Quyết định chính thức của PO |
| :--- | :--- | :--- |
| `Q-01` | Đơn công tác (`travel`) & trùng ngày chấm công | **Lựa chọn A**: Cả đơn `leave` và `travel` đã duyệt (`approved`) đều được tính hưởng nguyên lương, tối đa **`1.0` công/ngày** — không cộng đúp nếu ngày đó nhân viên đã có bản ghi chấm công hợp lệ (`effectiveDayCredit > 0` hoặc `status === 'leave'`). |
| `Q-02` | Quyền & Quy tắc Khóa kỳ lương (`YYYY-MM`) | **Lựa chọn A**: Chỉ tài khoản có quyền `canViewAllPayroll` (HR/Giám đốc) hoặc IT Admin (`/admin`) mới được **Khóa / Mở khóa** kỳ lương; khi kỳ lương đã khóa thì chặn mọi thao tác sửa/thêm/duyệt chấm công và điều chỉnh lương của tháng đó (trừ khi mở khóa lại), đồng thời ghi đầy đủ **Audit Log**. |
| `Q-03` | Chính sách Upload tệp thật (`data/uploads/`) | **Lựa chọn A**: Tối đa **`15 MB`/tệp**; cho phép ảnh (`jpg, jpeg, png, webp, gif`), video (`mp4, webm`), tài liệu (`pdf, doc, docx, xls, xlsx, ppt, pptx, txt, csv, zip`); **chặn tuyệt đối** tệp thực thi & SVG chứa script (`.exe, .bat, .cmd, .sh, .msi, .svg, .html, .js`). |
| `Q-04` | Phạm vi API đồng bộ từng phần (`Granular Sync`) | **Lựa chọn A**: Tách API ghi từng phần cho **4 nhóm cốt lõi**: **(1)** Chấm công & HR duyệt công, **(2)** Kỳ lương, điều chỉnh & khóa kỳ lương, **(3)** Đơn duyệt 1BPA & Công việc (Task), **(4)** Bài viết/Bình luận Social; giữ cơ chế fallback `PUT /api/state` để đảm bảo tương thích ngược. |

---

## 3. Danh sách Yêu cầu Nguyên tử (`REQ-`)

| Mã REQ | Chiều | Yêu cầu chi tiết (Có thể kiểm chứng Đạt / Không đạt) | Mức ưu tiên | Nguồn / Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-001` | Nghiệp vụ (HRM) | Hệ thống tính công lương liên thông dữ liệu chấm công (`AttendanceRecord`) với các đơn từ `approved` gồm **nghỉ phép (`leave`)** và **công tác (`travel`)**; đối chiếu theo từng ngày cụ thể trong kỳ `YYYY-MM` để tính tối đa `1.0` công/ngày, tuyệt đối không cộng đúp nếu ngày đó đã có chấm công hợp lệ. | P0 | `Q-01`, `src/utils/payroll.ts` |
| `REQ-002` | Nghiệp vụ & Dữ liệu | Lưu trạng thái từng kỳ lương (`PayrollPeriodLock`: `period`, `status: 'open' \| 'locked'`, `lockedBy`, `lockedAt`, `unlockedBy`, `unlockedAt`, `note`) bền vững trong SQLite (`system_kv['payrollPeriodLocks']`). | P0 | `Q-02`, `server/db.mjs`, `PayrollSection.tsx` |
| `REQ-003` | Phân quyền & Bảo vệ | Khi kỳ lương `YYYY-MM` ở trạng thái `locked`, cả giao diện lẫn máy chủ từ chối mọi thao tác chấm công/chỉnh sửa/duyệt chấm công (`AttendanceRecord`) và chỉnh sửa bảng lương (`PayrollAdjustment`) thuộc tháng đó với thông báo tiếng Việt rõ ràng; chỉ user có `canViewAllPayroll` hoặc IT Admin được Khóa/Mở khóa và mọi lần Khóa/Mở khóa đều ghi `audit_logs`. | P0 | `Q-02`, `AppContext.tsx`, `server/index.mjs` |
| `REQ-004` | UI/UX (Phiếu lương) | Nhân viên không có quyền `canViewAllPayroll` khi vào HRM xem được **Phiếu lương cá nhân** của chính mình theo kỳ (không thấy lương người khác), tách rõ công thực tế, phép/công tác có lương, tăng ca, phụ cấp, thưởng, BHXH, khấu trừ, thực lĩnh, trạng thái xác nhận/chi trả/khóa kỳ, kèm nút **In phiếu lương** và **Xuất Excel**. | P0 | `PayrollSection.tsx` |
| `REQ-005` | Nghiệp vụ & Bảo mật (Upload) | Server cung cấp `POST /api/upload` (yêu cầu token phiên hợp lệ) lưu tệp vào `data/uploads/` dưới tên an toàn (`<uuid>.<ext>`, chống path traversal), giới hạn `<= 15 MB`, chỉ nhận ảnh/video/tài liệu theo danh sách `Q-03`, chặn tệp thực thi & SVG/HTML, và phục vụ qua `GET /api/uploads/<filename>` kèm `X-Content-Type-Options: nosniff`. | P0 | `Q-03`, `server/index.mjs` |
| `REQ-006` | UI/UX (Social & 1Chat) | `PostComposer` và `ChatWorkspace` tải ảnh, video, tài liệu lên `POST /api/upload` để lưu đường dẫn `/api/uploads/...` vào bài viết/tin nhắn thay vì nhúng Base64; cho phép tải xuống hoặc mở xem tệp đính kèm thật trên mọi thiết bị; giữ tương thích với bài viết/tin nhắn dữ liệu cũ. | P0 | `Q-03`, `PostComposer.tsx`, `ChatWorkspace.tsx` |
| `REQ-007` | Dữ liệu & Đồng bộ (Granular Sync) | Bổ sung API ghi tăng trưởng theo từng giao dịch SQLite WAL cho 4 nhóm: `/api/sync/attendance`, `/api/sync/payroll` & `/api/sync/payroll-locks`, `/api/sync/workflows` & `/api/sync/tasks`, `/api/sync/posts`, đồng thời phát SSE `db-updated` để cập nhật realtime sang các máy khác và vẫn giữ `PUT /api/state` fallback an toàn. | P0 | `Q-04`, `server/db.mjs`, `server/index.mjs`, `AppContext.tsx` |
| `REQ-008` | Bảo mật & Tính tương thích | Toàn bộ API mới không lộ mật khẩu ra response/log, dùng ngày giờ địa phương (`getLocalDateStr()`), giữ giao diện tiếng Việt phong cách Pastel và chạy ổn định qua cổng `3001`, `6060` (Tunnel), `80` (LAN) và Capacitor mobile. | P0 | `AGENTS.md` |

---

## 4. Phê duyệt Cổng #1 (PO)
- [x] PO đã trả lời toàn bộ câu hỏi `Q-01` đến `Q-04` trong mục 2
- [x] PO đã duyệt đầy đủ danh sách `REQ-001` đến `REQ-008` ở mục 3
- **Ngày duyệt**: `2026-12-06` | **Người duyệt**: `PO (User)`
