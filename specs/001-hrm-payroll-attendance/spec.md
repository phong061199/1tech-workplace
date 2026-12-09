# Spec 001: Hệ thống Tính lương Liên thông & Đối soát Chấm công Web (1HRM)

- **Mã Spec**: `001-hrm-payroll-attendance`
- **Trạng thái**: `Shipped` (Baseline chuẩn hóa từ tính năng đã triển khai & kiểm chứng)
- **Ngày tạo**: `2026-12-03`
- **Người yêu cầu (PO)**: Chủ sản phẩm / Phòng Nhân sự & Kế toán 1Tech

---

## 1. Bối cảnh & Mục tiêu Nghiệp vụ
- Phòng Nhân sự và Kế toán cần tính lương tự động dựa trực tiếp trên dữ liệu chấm công GPS/FaceID/Vân tay lưu trên web, thay vì dùng số công giả định (`22 / 22 ngày`).
- Nhân sự cần kiểm tra trực tiếp từng bản ghi chấm công trên web (thiếu giờ ra, vượt bán kính 2m, sai giờ vào/ra, đi muộn), duyệt hoặc bổ sung công bù, sau đó chốt bảng lương và xuất Excel.

---

## 2. Danh sách Yêu cầu Nguyên tử (`REQ-`)

| Mã REQ | Chiều | Yêu cầu chi tiết | Mức ưu tiên |
| :--- | :--- | :--- | :--- |
| `REQ-001` | Dữ liệu | Ghi nhận và truy vấn chấm công theo ngày/tháng thực tế địa phương (`getLocalDateStr()`), không hardcode ngày cố định. | P0 |
| `REQ-002` | Nghiệp vụ | Tự động phát hiện bất thường chấm công: thiếu check-out, `checkOut <= checkIn`, vượt bán kính GPS (`> radiusMeters`), đi muộn sau `standardStartTime`. | P0 |
| `REQ-003` | Nghiệp vụ | Cho phép HR mở bảng đối soát chi tiết từng nhân viên theo kỳ lương, duyệt nhanh 1 công, sửa giờ vào/ra, chốt số công ngày hoặc bổ sung công/phép lưu vào SQLite. | P0 |
| `REQ-004` | Nghiệp vụ | Tính lương thực lĩnh liên thông trực tiếp ngày công web, phụ cấp, KPI, chuyên cần, OT, phạt đi muộn, BHXH (`>= 14` công mới trích BHXH tháng mặc định, chỉnh được). | P0 |
| `REQ-005` | Phân quyền | Chỉ nhân sự có quyền `canViewAllPayroll` (HR, Kế toán, BGD, IT) được xem/duyệt toàn công ty; nhân viên thường chỉ xem phiếu lương cá nhân. | P0 |
| `REQ-006` | Dữ liệu | Xuất file Excel (UTF-8 BOM CSV) Bảng lương 29 cột kèm đối soát chấm công web và lưu cấu hình/điều chỉnh kỳ lương vào SQLite (`system_kv`). | P1 |
