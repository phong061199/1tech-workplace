# Bộ Test Case & Coverage Map — Spec `004`: `1Sign` Ký số

## 1. Coverage Map (`REQ-` -> `TC-`)
- `REQ-001` -> `TC-01`
- `REQ-002` -> `TC-02`
- `REQ-003` -> `TC-03`, `TC-04`
- `REQ-004` -> `TC-05`
- `REQ-005` -> `TC-06`
- `REQ-006` -> `TC-07`
- `REQ-007` -> `TC-08`, `TC-09`

## 2. Danh sách Test Case

| Mã TC | Mục tiêu | REQ | Điều kiện trước | Bước thực hiện | Dữ liệu test | Kết quả mong đợi | Mức độ | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Backfill `'sign'` trên DB cũ & hiển thị nav `1Sign` | `REQ-001` | DB chỉ có module cũ chưa có `'sign'` | Gọi `/api/state` & mở app trên trình duyệt | Legacy 8 modules | Tự backfill `'sign'`; thanh menu trái hiển thị `1Sign` | P0 | Chờ cài đặt | Anti-regression |
| `TC-02` | Tạo hồ sơ trình ký 2 bước tuần tự & upload tệp | `REQ-002` | Đăng nhập user A | Tạo hồ sơ gắn người ký 1 (User A) và người ký 2 (User B) theo luồng tuần tự | `HĐ Kinh tế Test` | Bước 1 ở trạng thái `pending`, bước 2 ở trạng thái `waiting`; lưu SQLite | P0 | Chờ cài đặt | |
| `TC-03` | Chặn ký sai người / sai lượt & OTP sai | `REQ-003` | Hồ sơ đang chờ User A ký bước 1 | User B gọi `/api/sign/execute` bước 2; User A nhập OTP sai `'000000'` | OTP sai + user sai lượt | User B bị HTTP `403`; OTP sai bị HTTP `400` | P0 | Chờ cài đặt | Security critical |
| `TC-04` | Cấp OTP và Ký thành công từng bước tuần tự | `REQ-003` | Bước 1 `pending` cho User A | User A xin OTP -> ký bước 1 -> bước 2 mở `pending` -> User B xin OTP -> ký bước 2 | OTP hợp lệ + Canvas SVG/PNG | Cả 2 bước chuyển `signed`; hồ sơ chuyển `completed`; OTP dùng 1 lần bị hủy sau khi ký | P0 | Chờ cài đặt | |
| `TC-05` | Niêm phong SHA-256, khóa tài liệu hoàn tất & Chứng thư ký | `REQ-004` | Hồ sơ đã `completed` | Kiểm tra `documentHash` (64 hex), `sealSignature`, thử gọi ký/sửa lại | Doc `completed` | Có mã SHA-256 chuẩn; từ chối chỉnh sửa tài liệu đã khóa | P0 | Chờ cài đặt | |
| `TC-06` | Cấu hình Cloud CA tại `/admin` & che secret key | `REQ-005` | Admin token | Lưu Cloud CA key `vnpt-secret-998877`, đọc `/api/state` & `/api/admin/ca-config` | Secret mẫu | Không trả `vnpt-secret-998877`, chỉ trả `maskedSecret` & ghi `audit_logs` | P0 | Chờ cài đặt | Security critical |
| `TC-07` | Thảo luận & Từ chối ký bắt buộc có lý do | `REQ-006` | Hồ sơ `in_progress` | User đến lượt từ chối rỗng vs từ chối có lý do `"Sai giá trị HĐ"` | Lý do từ chối | Rỗng trả HTTP `400`; có lý do chuyển doc thành `rejected` & ghi `auditTrail` | P0 | Chờ cài đặt | |
| `TC-08` | Tự động cập nhật `CrmContract` & `HrContract` khi ký xong | `REQ-007` | Hồ sơ gắn `linkedType: 'crm_contract'` đang `'Chờ ký duyệt'` | Hoàn tất ký tất cả các bước của hồ sơ | `crmc-test` | `CrmContract.status` tự chuyển `'Đã ký số & Hiệu lực'` trong SQLite | P0 | Chờ cài đặt | Cross-module |
| `TC-09` | Kiểm tra `tsc`, `node --check`, `npm test`, `npm run build` & E2E browser | `REQ-007` | Full code | Chạy đủ 4 check + kiểm thử thực tế trên `http://localhost:6060/` | Web + Admin | Zero error; E2E tạo hồ sơ ký, vẽ Canvas, OTP, hoàn tất & in chứng thư | P0 | Chờ cài đặt | |

## 3. Rà soát Chống sót Vòng 2
- **Khóa sửa tài liệu đã hoàn tất**: Nếu client gọi `/api/sync/sign` tìm cách thay đổi `signers` hoặc `status` của một văn bản đã `completed` trong SQLite, backend từ chối ghi đè danh sách `completed` đó để đảm bảo tính pháp lý toàn vẹn!
- **Không lộ mã OTP trên `/api/state`**: OTP chỉ trả cho đúng `userId` vừa gọi `POST /api/sign/request-otp` trong bộ nhớ server (`Map` tạm), không bao giờ lưu vào DB chung `/api/state`.
