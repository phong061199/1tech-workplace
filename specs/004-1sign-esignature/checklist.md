# Checklist Nghiệm thu — Spec `004`: Phân hệ Ký số `1Sign`

- **Mã Spec**: `004-1sign-esignature`
- **Trạng thái**: `Passed & Shipped (2026-12-07)`

| ID | Mã REQ | Tiêu chí Kiểm tra Nghiệm thu | Kết quả Bước 8 | Bằng chứng / Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `CHK-01` | `REQ-001` | Module độc lập `1Sign` hiển thị trên thanh điều hướng chính (`AppShell`), DB cũ tự backfill `'sign'`, lọc đúng tab (*Cần tôi ký*, *Chờ người khác*, *Hoàn tất*, *Từ chối*, *Tất cả*). | ✅ Đạt | `tests/sign-esignature.test.ts` backfill `'sign'` pass; E2E trình duyệt thấy nút `1Sign` và 5 tab lọc. |
| `CHK-02` | `REQ-002` | Tạo văn bản trình ký mới (upload PDF/DOCX qua `/api/upload` hoặc chọn từ Hợp đồng `1CRM`/`1HRM`), chọn luồng tuần tự/song song và danh sách nhân sự ký nội bộ. | ✅ Đạt | E2E tạo hồ sơ `SIGN-2026-01` ("HĐ Kiểm thử E2E 1Sign") gắn người ký nội bộ lưu SQLite WAL. |
| `CHK-03` | `REQ-003` | Ký tay trực tiếp trên Canvas HTML5 hoặc chọn ảnh chữ ký; nhận OTP `/api/sign/request-otp` & thực thi `/api/sign/execute` thành công với OTP đúng, chặn HTTP 400 nếu sai/hết hạn OTP hoặc HTTP 403 nếu ký sai người/sai lượt. | ✅ Đạt | Unit + Integration test pass OTP single-use & chặn sai lượt; E2E vẽ Canvas + lấy OTP `394828` + ký thành công. |
| `CHK-04` | `REQ-004` | Khi tất cả chữ ký hoàn tất, hồ sơ chuyển `completed`, có `documentHash` (SHA-256) & `sealSignature`, khóa không cho sửa/ký lại, hiển thị & in được **Biên bản Chứng thực Ký số**. | ✅ Đạt | Unit test chặn `DOC_LOCKED`; E2E hiển thị SHA-256, ảnh chữ ký Canvas và modal `Chứng thư & Audit Trail`, giữ nguyên sau F5. |
| `CHK-05` | `REQ-005` | `/admin` -> Bảo mật cho phép IT Admin cấu hình Cloud CA (`internal_sha256` / `vnpt_smartca` / `viettel_mysign` / `bkav_ca` / `fpt_ca`); không bao giờ lộ raw `apiSecret` ra `/api/state` hay `system_kv` preview. | ✅ Đạt | Integration test xác nhận không rò `apiSecret` trên `/api/state`; E2E xác nhận `/admin` -> Bảo mật có khối `Cấu hình Ký số Cloud CA (1Sign)`. |
| `CHK-06` | `REQ-006` | Người tham gia thêm bình luận thảo luận trên văn bản; từ chối ký bắt buộc có lý do, chuyển hồ sơ `rejected` và ghi Audit Trail. | ✅ Đạt | Unit test `REASON_REQUIRED` pass; E2E gửi bình luận `"Đã rà soát xong điều khoản"` thành công. |
| `CHK-07` | `REQ-007` | Hồ sơ ký liên kết `CrmContract` hoặc `HrContract` khi ký xong tự động chuyển hợp đồng gốc sang `Đã ký số & Hiệu lực` / `Đang hiệu lực` trong SQLite & UI; pass `tsc --noEmit`, `node --check`, `npm test`, `npm run build` và E2E trình duyệt. | ✅ Đạt | Integration test kiểm chứng `crmc-sync-1` tự chuyển `'Đã ký số & Hiệu lực'`; `11/11` test pass & build `dist/` thành công. |
