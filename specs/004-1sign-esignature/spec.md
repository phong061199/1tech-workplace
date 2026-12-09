# Spec `004`: Phân hệ Ký số & Hợp đồng Điện tử (`1Sign`)

- **Mã Spec**: `004-1sign-esignature`
- **Trạng thái**: `Shipped (Hoàn tất 2026-12-07)`
- **Ngày tạo**: `2026-12-07`
- **Người yêu cầu (PO)**: `Ban Điều hành / Chủ sở hữu 1Tech Workplace`
- **Tham chiếu**: `https://1office.vn/1sign`

---

## 1. Bối cảnh & Mục tiêu Nghiệp vụ

### Hiện trạng Codebase (`2026-12-07`)
1. Hệ thống đã có các bảng danh mục hợp đồng/tài liệu ở mức quản lý trạng thái gồm: `HrContract` (`1HRM`), `CrmContract` (`1CRM`, có nhãn `'Đã ký số & Hiệu lực' | 'Chờ ký duyệt'`), và `CompanyDocument` (`1Work`), nhưng **chưa có luồng trình ký nhiều cấp, ký tay/ký ảnh/ký số SHA-256 + OTP, link ký đối tác hay chứng thực lịch sử ký**.
2. Hạ tầng hiện có SQLite WAL (`data/oneoffice.db`), Upload tệp thật `POST /api/upload` (`<= 15 MB`), xác thực Token HMAC (`server/index.mjs`) và Granular Sync SSE.

### Mục tiêu Tích hợp (`1Sign`)
1. **Hồ sơ Ký số Tập trung (`SignDocument`)**: Tạo mới từ file tải lên (`/api/upload` PDF/DOCX), nội dung soạn thảo, hoặc khởi tạo trực tiếp từ hợp đồng `1CRM` / `1HRM` / tài liệu `1Work`.
2. **Thiết lập Luồng ký & Vị trí ký**: Thiết lập thứ tự ký tuần tự hoặc song song cho nhiều bên (`Người tạo`, `Ký nháy`, `Phê duyệt`, `Ký chính / Đóng dấu`, `Đối tác ngoài`).
3. **Ký điện tử đa hình thức & Xác thực OTP / Băm toàn vẹn SHA-256**: Ký vẽ tay trên Canvas, tải ảnh chữ ký/con dấu, xác thực OTP trước khi ký, tự động tính mã băm SHA-256 tài liệu + dấu niêm phong toàn vẹn (`documentHash`, `sealSignature`) và khóa chỉnh sửa khi hoàn tất.
4. **Thảo luận & Lịch sử Chứng thực (`Audit Trail`)**: Trao đổi bình luận trực tiếp trên văn bản trước khi ký và xuất/xem **Chứng thư Lịch sử Ký (Audit Certificate)**.
5. **Kho lưu trữ & Thống kê 1Sign**: Lọc nhanh *Tôi cần ký*, *Đang chờ người khác*, *Hoàn tất*, *Từ chối / Quá hạn* và đồng bộ trạng thái liên thông sang `1CRM` / `1HRM`.

### Phạm vi (In-scope / Out-of-scope)
- **Trong phạm vi**: Module độc lập `1Sign` trên thanh điều hướng chính, lưu trữ SQLite WAL (`system_kv['signDocuments']`, `system_kv['caConfig']`), API xác thực OTP & ký số nội bộ theo danh bạ `employees`, niêm phong SHA-256 + Chứng thư lịch sử ký, tùy chọn cấu hình Cloud CA trong `/admin`, đồng bộ SSE, liên thông tự động trạng thái hợp đồng sang `1CRM` & `1HRM`.
- **Ngoài phạm vi**: Luồng mở link công khai không đăng nhập cho đối tác bên ngoài (`Q-03`), phần cứng USB Token driver `.exe` cài riêng ngoài trình duyệt.

---

## 2. Quyết định Chính thức của PO (`2026-12-07`)

| Mã câu hỏi | Chủ đề | Quyết định chính thức của PO |
| :--- | :--- | :--- |
| `Q-01` | **Vị trí hiển thị `1Sign`** | ✅ **Đã chốt**: Tạo **module độc lập `1Sign`** (`'sign'`) ngay trên thanh menu chính để xử lý tập trung văn bản & hợp đồng từ `1HRM`, `1CRM`, `1Work`. |
| `Q-02` | **Phương thức ký & Tích hợp CA** | ✅ **Đã chốt**: Chế độ **Hybrid** — Ký vẽ tay Canvas / Ký ảnh chữ ký & con dấu + Xác thực OTP 6 số + Niêm phong chứng thực SHA-256 HMAC chạy sẵn 100%, **kèm tùy chọn** cấu hình nhà cung cấp Cloud CA (VNPT SmartCA / Viettel MySign / BKAV / FPT) an toàn phía server trong `/admin`. |
| `Q-03` | **Phạm vi người ký** | ✅ **Đã chốt**: **Chỉ ký nội bộ trong danh bạ nhân viên công ty (`employees`)**; mọi thao tác ký hoặc từ chối đều yêu cầu phiên đăng nhập nhân viên hợp lệ và đúng lượt ký. |
| `Q-04` | **Liên thông `1CRM`/`1HRM` & Nhịp thực thi** | ✅ **Đã chốt**: Tự động cập nhật trạng thái hiệu lực sang hợp đồng **`1CRM` / `1HRM`** liên kết ngay khi hoàn tất toàn bộ chữ ký & ghi Audit Log; PO ủy quyền chạy trọn gói từ Bước 2 đến Bước 9. |

---

## 3. Danh sách Yêu cầu Nguyên tử (`REQ-` dự kiến — sẽ khóa sau Cổng #1)

| Mã REQ | Phân hệ | Yêu cầu chi tiết (Kiểm chứng được Đạt / Không đạt) | Ưu tiên |
| :--- | :--- | :--- | :--- |
| `REQ-001` | UI & Routing `1Sign` | Hiển thị phân hệ `1Sign` theo chốt `Q-01`, cung cấp danh sách văn bản theo tab (*Cần tôi ký*, *Chờ duyệt*, *Hoàn tất*, *Từ chối*, *Tất cả*) và bộ đếm số văn bản chờ tôi ký. | P0 |
| `REQ-002` | Tạo hồ sơ trình ký & Luồng ký | Cho phép tạo văn bản trình ký mới (tải tệp PDF/DOCX qua `/api/upload` hoặc liên kết hợp đồng `1CRM`/`1HRM`, chọn luồng ký tuần tự/song song nhiều người với vai trò Ký nháy / Duyệt / Ký chính / Đóng dấu). | P0 |
| `REQ-003` | Ký tay Canvas, Ký ảnh & OTP | Người ký đến lượt thực hiện vẽ chữ ký tay trên Canvas hoặc chọn ảnh chữ ký/con dấu đã lưu, xác nhận mã OTP 6 số từ server trước khi ký; từ chối ký người không có trong lượt hiện tại (với luồng tuần tự). | P0 |
| `REQ-004` | Niêm phong toàn vẹn SHA-256 & Khóa chỉnh sửa | Sau mỗi chữ ký và khi hoàn tất, server tính toán và lưu mã băm SHA-256 + dấu niêm phong HMAC, khóa không cho chỉnh sửa nội dung/người ký của tài liệu đã `completed`, kèm trang xem/in **Biên bản Chứng thực Ký số (Audit Certificate)**. | P0 |
| `REQ-005` | Cấu hình Cloud CA (`/admin`) & Kiểm soát quyền ký | IT Admin cấu hình nhà cung cấp Cloud CA (`VNPT SmartCA`, `Viettel MySign`, `BKAV`, `FPT`) bảo mật trên server qua `/admin` (che secret key tương tự AI Config); chỉ nhân viên đúng `signerId` đến lượt mới được phép ký hoặc từ chối. | P0 |
| `REQ-006` | Thảo luận & Từ chối | Người tham gia luồng ký trao đổi bình luận trực tiếp trên hồ sơ trước khi ký xong; nếu có bên Từ chối (bắt buộc nhập lý do) -> hồ sơ chuyển `rejected` và thông báo tới người tạo. | P1 |
| `REQ-007` | Liên thông `1CRM` / `1HRM` & SQLite WAL | Khi hoàn tất ký văn bản liên kết hợp đồng `1CRM`/`1HRM`, đồng bộ trạng thái hiệu lực sang hợp đồng gốc (theo `Q-04`); toàn bộ dữ liệu lưu SQLite WAL (`system_kv['signDocuments']`), đồng bộ `/api/sync/sign` + SSE, pass kiểm thử & bảo mật. | P0 |

---

## 4. Phê duyệt Cổng #1 (PO)
- [x] PO trả lời `Q-01` đến `Q-04` tại mục 2
- [x] PO phê duyệt `spec.md` và ủy quyền chạy trọn gói đến Bước 9
- **Ngày duyệt**: `2026-12-07` | **Người duyệt**: `PO (User)`
