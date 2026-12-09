# Bộ Test Case (`Test Cases`): `002-core-business-completion`

- **Liên kết Spec**: [spec.md](./spec.md)
- **Trạng thái**: `QA Approved (Auto-authorized)`

---

## 1. Coverage Map (Bản đồ Bao phủ Rủi ro)
- **Positive / Luồng chính**: Đơn `leave` & `travel` cộng đúng công; Khóa/Mở khóa kỳ lương hoạt động; Nhân viên xem Phiếu lương cá nhân; Upload ảnh/tài liệu lên `data/uploads/`; Granular sync lưu đúng vào SQLite.
- **Negative / Đầu vào sai / Bị từ chối**: Upload quá `15MB`, file `.exe`/`.svg`/`.html`, tên file chứa `..` path traversal, upload thiếu Bearer token; Chấm công hoặc sửa lương vào kỳ đã khóa (`423 Locked`).
- **Boundary / Giá trị biên & Múi giờ**: Trùng ngày giữa `AttendanceRecord` (0.5 công hoặc 1.0 công hoặc 0 công vì invalid GPS) và đơn `leave`/`travel` approved; đơn nghỉ phép kéo dài qua ranh giới hai tháng (`29/11 - 02/12`).
- **Permission / Phân quyền & Cô lập dữ liệu**: Nhân viên không có `canViewAllPayroll` bị chặn khóa/mở khóa kỳ lương (`403`) và chỉ thấy phiếu lương của bản thân; nhân viên không có quyền duyệt công bị chặn HR verify.
- **State / Persistence (SQLite & Reload)**: Khóa kỳ lương, upload tệp, tạo task/đơn/bài viết tồn tại sau reload & không bị thao tác đồng thời ở bảng khác ghi đè mất.
- **Regression / Ảnh hưởng phân hệ khác**: `SocialWorkspace` hiển thị bài viết Base64/cũ lẫn bài upload mới; `ChatWorkspace` gửi & nhận tin có tệp đính kèm thật qua SSE.

---

## 2. Bảng Test Case Chi Tiết (10 Cột Chuẩn)

| ID | Req | Category | Test Case | Preconditions | Steps | Expected Result | Distinguishes from | Priority | Automatable |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-PAY-002` | `REQ-001` | Positive / Boundary | Đơn công tác (`travel`) & nghỉ phép (`leave`) cộng tối đa `1.0` công/ngày khi không trùng chấm công | Nhân viên có 1 ngày công thực tế (`2026-12-01`), 1 ngày nửa công (`2026-12-02` = `0.5`), và đơn `travel` `02/12/2026 - 03/12/2026` đã `approved` | Gọi `computeEmployeePayroll()` kỳ `2026-12` | Ngày 02/12 bù tối đa `0.5`, ngày 03/12 bù `1.0` → `actualWorkDays = 1.5`, `approvedTravelDays = 1.5`, `totalPayableDays = 3.0` (không thành `3.5`) | `TC-PAY-001` (kiểm tra BHXH) | P0 | Yes |
| `TC-PAY-003` | `REQ-001` | Boundary | Đơn phép/công tác qua ranh giới tháng chỉ tính những ngày thuộc kỳ đang xét | Đơn `leave` `approved` từ `29/11/2026 - 02/12/2026` | Gọi `computeEmployeePayroll()` cho `2026-11` và `2026-12` | Kỳ `2026-11` cộng `2` ngày (`29,30/11`); kỳ `2026-12` cộng `2` ngày (`01,02/12`) | `TC-PAY-002` | P1 | Yes |
| `TC-LOCK-001` | `REQ-002`, `REQ-003` | Positive / Negative | Khóa kỳ lương ngăn chấm công và sửa lương tháng đã khóa (`423 Locked`) | Có token HR/Admin và nhân viên thường | 1. HR gọi `POST /api/sync/payroll-locks` khóa `2026-12`<br>2. Nhân viên gọi `POST /api/sync/attendance` ngày `2026-12-06`<br>3. HR gọi `POST /api/sync/payroll` kỳ `2026-12` | Bước 1 HTTP `200`, lưu `locked` trong SQLite + ghi `audit_logs`; Bước 2 & 3 trả `423` với thông báo kỳ đã khóa | `TC-LOCK-002` | P0 | Yes |
| `TC-LOCK-002` | `REQ-003` | Permission | Nhân viên thường không thể khóa hoặc mở khóa kỳ lương | Token nhân viên không có `canViewAllPayroll` | Gọi `POST /api/sync/payroll-locks` cho `2026-12` | Server trả HTTP `403`, trạng thái kỳ trong SQLite không thay đổi | `TC-LOCK-001` | P0 | Yes |
| `TC-LOCK-003` | `REQ-003` | Positive | Mở khóa kỳ lương cho phép chỉnh sửa lại và ghi vết `audit_logs` | Kỳ `2026-12` đang `locked` | 1. HR/Admin mở khóa `2026-12` kèm lý do<br>2. Chỉnh lại `PayrollAdjustment` & đồng bộ | Bước 1 `200`, cập nhật `unlockedBy`; Bước 2 `200` thành công; `audit_logs` lưu cả 2 sự kiện | `TC-LOCK-001` | P1 | Yes |
| `TC-UPL-001` | `REQ-005` | Positive | Upload ảnh/tài liệu hợp lệ lưu file thật vào `data/uploads/` và tải lại đúng nội dung | Token hợp lệ, payload ảnh PNG nhỏ (`< 15MB`) | 1. `POST /api/upload` với `X-File-Name: test.png`<br>2. `GET` theo `url` trả về | `POST` trả `200` + `/api/uploads/<uuid>.png`; `GET` trả `200`, đúng byte gốc & header `X-Content-Type-Options: nosniff` | `TC-UPL-002` | P0 | Yes |
| `TC-UPL-002` | `REQ-005` | Negative / Security | Chặn tệp thực thi `.exe`/`.svg`/`.html` và tệp không có token | Có & không có Bearer token | 1. `POST /api/upload` không token<br>2. `POST /api/upload` với `.svg` / `.exe`<br>3. `GET /api/uploads/..%2Fdb` | Lần lượt trả `401`, `400/415`, `400/404`; không ghi tệp vào đĩa | `TC-UPL-001` | P0 | Yes |
| `TC-UPL-003` | `REQ-005` | Negative / Boundary | Chặn upload vượt ngưỡng `15 MB` (`413 Payload Too Large`) | Token hợp lệ, body `15MB + 1KB` | Gửi `POST /api/upload` với kích thước vượt giới hạn | Trả `413` với thông báo giới hạn `15 MB` | `TC-UPL-001` | P1 | Yes |
| `TC-SYNC-001` | `REQ-007`, `REQ-008` | State / Concurrency | Đồng bộ tăng trưởng `tasks` và `attendance` không ghi đè mất dữ liệu của nhau | SQLite đã khởi tạo, 2 client hợp lệ | Client A gọi `POST /api/sync/tasks` thêm Task mới; Client B gọi `POST /api/sync/workflows` thêm đơn mới; đọc lại `GET /api/state` | Cả Task mới của A và Workflow mới của B đều tồn tại đủ trong `GET /api/state`, không chứa field `password` | `PUT /api/state` | P0 | Yes |
| `TC-UI-001` | `REQ-004`, `REQ-006` | Positive / UI Regression | Nhân viên xem/in Phiếu lương cá nhân + Social/1Chat upload & tải tệp thật trên trình duyệt | Server chạy cổng `6060`, đăng nhập qua UI | 1. HR khóa kỳ `2026-12` trên UI Payroll → kiểm tra nút duyệt/sửa bị khóa<br>2. Nhân viên thường vào HRM xem Phiếu lương cá nhân<br>3. Đăng bài / gửi tin nhắn có file đính kèm | UI hiển thị badge `Đã khóa kỳ`, nhân viên chỉ thấy phiếu lương của mình, bài/tin mới dùng `/api/uploads/...` tải mở được | Offline unit test | P0 | Browser |

---

## 3. Kết quả Tự Phản Biện Vòng 2 (Anti-Miss Cross-Check)
- **Các lỗ hổng phát hiện ở Pass 2 và đã bổ sung**:
  1. Bổ sung biên **đơn nghỉ phép/công tác qua ranh giới hai tháng** (`TC-PAY-003`) tránh đếm thừa ngày sang tháng khác trong `extractApprovedWorkflowDays()`.
  2. Bổ sung kiểm tra **nhân viên đã chấm công nửa ngày (`0.5` công)** gặp đơn công tác/phép `approved` cùng ngày (`TC-PAY-002`): chỉ bù `0.5` để tổng đúng `1.0` công/ngày thay vì `1.5`.
  3. Bổ sung kiểm tra **`/api/upload` kích thước > 15MB (`413`)** (`TC-UPL-003`) và **chặn lộ `password` trong `/api/state`** sau các thao tác granular sync (`TC-SYNC-001`).

---

## 4. Phê duyệt Cổng #4 (QA)
- [x] Đã đủ bao phủ cho tất cả `REQ-001`..`REQ-008`
- [x] Các test case P0/P1 rõ dữ liệu đầu vào & kết quả kỳ vọng đo được
- **Ngày duyệt**: `2026-12-06` | **Người duyệt**: `QA (Auto-authorized)`
