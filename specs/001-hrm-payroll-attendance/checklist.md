# Danh sách Soát Nghiệm Thu (`Checklist`): `001-hrm-payroll-attendance`

- **Liên kết Spec**: [spec.md](./spec.md)
- **Trạng thái**: `Verified / Shipped`

| Mã kiểm tra | Truy vết REQ | Hạng mục kiểm tra | Bằng chứng kiểm chứng | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `CHK-001` | `REQ-001` | Hiển thị đúng ngày hôm nay địa phương trên `AppShell` và `HrmWorkspace`, tính giờ làm chính xác `calculateWorkHours` | `TC-UTIL-001` + Browser verify `Hôm nay: 03/12/2026` | `PASS` |
| `CHK-002` | `REQ-002` | Đánh dấu thiếu check-out (`0.5 công`), vượt bán kính 2m (`0 công`), `checkOut <= checkIn` (`0 công + cảnh báo`) | `TC-ATT-001` (`npm test`) | `PASS` |
| `CHK-003` | `REQ-003` | Modal `Đối soát Chấm công Web` hiển thị chi tiết từng bản ghi, nút Duyệt 1 công, Sửa, Bổ sung công lưu SQLite | Browser subagent verify `NV003 VÂN` & `NV008 Trần Thu Hà` | `PASS` |
| `CHK-004` | `REQ-004` | Tính lương theo ngày công web, miễn trích BHXH `< 14 công`, trích đủ `10.5%` khi `>= 14 công` | `TC-PAY-001` (`npm test`) + Browser screenshot `final_step_32.png` | `PASS` |
| `CHK-005` | `REQ-005` | Bảo vệ view theo `currentDeptPermission.canViewAllPayroll` | Review `PayrollSection.tsx` & `HrmWorkspace.tsx` | `PASS` |
| `CHK-006` | `REQ-006` | Lưu `payrollConfig` và `payrollAdjustments` trong SQLite `system_kv` + hàm `exportPayrollToExcel` | `server/db.mjs` + `/api/state` check | `PASS` |
