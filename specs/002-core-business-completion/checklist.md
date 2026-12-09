# Danh sách Soát Nghiệm Thu (`Checklist`): `002-core-business-completion`

- **Liên kết Spec**: [spec.md](./spec.md)
- **Trạng thái**: `Verified / Shipped`

---

## 1. Bảng Truy vết Yêu cầu ↔ Nghiệm thu (RTM)

| Mã kiểm tra | Truy vết REQ | Hạng mục cần soát (Có / Không) | Bằng chứng / Lệnh kiểm chứng | Trạng thái (`PASS`/`FAIL`/`PENDING`) |
| :--- | :--- | :--- | :--- | :--- |
| `CHK-001` | `REQ-001` | Đơn `leave` và `travel` `approved` tự cộng ngày công hưởng lương, đối chiếu theo ngày không cộng đúp nếu đã chấm công hợp lệ (`<= 1.0` công/ngày). | `npm.cmd test`: `TC-PAY-002` & `TC-PAY-003` PASS (`0.3ms–1.7ms`) | `PASS` |
| `CHK-002` | `REQ-002` | Trạng thái khóa kỳ lương `PayrollPeriodLock` lưu bền vững trong SQLite `system_kv['payrollPeriodLocks']`, giữ nguyên sau F5/tải lại trang. | `tests/server-sync.test.ts` + Browser `step_80_shot_2_m2_after_f5.png` | `PASS` |
| `CHK-003` | `REQ-003` | Khi kỳ lương `YYYY-MM` đang `locked`, UI & Server từ chối chấm công/duyệt công/sửa lương tháng đó (`423 Locked`), chỉ HR (`canViewAllPayroll`) hoặc IT Admin mở khóa được và ghi Audit Log. | `tests/server-sync.test.ts` (`403`/`423`/`200`) + Browser `step_80_shot_1_m2_locked.png`, `step_30_shot_1.png`, `step_87_shot_1_m2_unlocked.png` (`POST /api/sync/payroll-locks` -> `200 OK`) | `PASS` |
| `CHK-004` | `REQ-004` | Nhân viên thường xem được Phiếu lương cá nhân của bản thân theo từng kỳ (tách công thực tế, phép/công tác, BHXH, thực lĩnh), có nút In/Xuất Excel, không xem được lương đồng nghiệp. | Browser subagent verify `nam.lh@1tech.vn` (`step_93_shot_1_m3_payslip_tab.png`, `step_93_shot_2_m3_payslip_modal.png`) | `PASS` |
| `CHK-005` | `REQ-005` | `POST /api/upload` (Bearer token) lưu tệp `<= 15MB` vào `data/uploads/`, chặn >15MB (`413`) & đuôi độc hại (`.exe/.bat/.sh/.svg/.html/.js`), phục vụ `GET /api/uploads/<file>` an toàn (`nosniff`, chống `..`). | `tests/server-sync.test.ts` (`401`/`400`/`413`/`200` + `nosniff` + byte equality) | `PASS` |
| `CHK-006` | `REQ-006` | `PostComposer` và `ChatWorkspace` upload ảnh/tệp thật lên `/api/upload`, lưu URL `/api/uploads/...` thay vì Base64, hiển thị & tải tệp thật được, giữ tương thích bài cũ. | Browser verify `POST /api/upload` -> `200 OK` + `GET /api/uploads/...` -> `200 OK` cả trước và sau F5 (`step_103_shot_1_m4_after_f5.png`) | `PASS` |
| `CHK-007` | `REQ-007` | Các API `/api/sync/attendance`, `/api/sync/payroll`, `/api/sync/payroll-locks`, `/api/sync/workflows`, `/api/sync/tasks`, `/api/sync/posts` cập nhật SQLite WAL nguyên tử và phát SSE `db-updated`, không ghi đè mất dữ liệu người khác. | `tests/server-sync.test.ts` + Browser verify `POST /api/sync/payroll-locks` (`200`), `POST /api/sync/posts` (`200`) | `PASS` |
| `CHK-008` | `REQ-008` | Không lộ mật khẩu trong response API mới; tính ngày theo giờ địa phương; giữ UI tiếng Việt Pastel & hoạt động trên `:6060` / `:3001`. | `tests/server-sync.test.ts` (`!('password' in e)`) + `npm.cmd run build` + Browser verify | `PASS` |

## 2. Danh sách Soát Kỹ thuật & Chất lượng Chung (Bắt buộc)
- [x] `npx.cmd tsc --noEmit` thoát mã `0` (Không lỗi TypeScript)
- [x] `node --check server/db.mjs server/index.mjs` thoát mã `0`
- [x] `npm.cmd test` đạt 100% toàn bộ unit/integration tests (`6/6` pass)
- [x] `npm.cmd run build` thành công không cảnh báo lỗi bundle
- [x] Dữ liệu lưu xuống SQLite WAL bền vững sau khi F5 / khởi động lại server
- [x] Phân quyền truy cập (RBAC) và bảo mật API hoạt động đúng theo vai trò
- [x] Giao diện tiếng Việt chuẩn, hiển thị tốt trên Desktop & Mobile (không vỡ cột/xuống dòng sai)
- [x] Đã kiểm tra hồi quy các phân hệ liên quan bằng subagent độc lập

---

## 3. Phê duyệt Cổng #3 (QA) & Cổng #5 (Nghiệm thu cuối)
- **Cổng #3 (QA duyệt danh sách soát)**: `[x] Đã duyệt (Auto-authorized)` — Ngày: `2026-12-06`
- **Cổng #5 (Nghiệm thu cuối sau Bước 8)**: `[x] Đã nghiệm thu đạt (Đủ 8/8 REQ & 6/6 test tự động + Browser E2E)` — Ngày: `2026-12-07`
