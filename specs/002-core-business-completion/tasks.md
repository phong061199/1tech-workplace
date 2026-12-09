# Kế hoạch Thực thi (`Tasks`): `002-core-business-completion`

- **Liên kết Design**: [design.md](./design.md)
- **Liên kết Test Cases**: [testcases.md](./testcases.md)

---

## Phase 1: Test-First & Pure Logic (`src/utils/`, `src/types/`, `tests/`)
- [x] `T-1.1`: Thêm unit tests mới (`TC-PAY-002`, `TC-PAY-003`) trong `tests/payroll.test.ts` và integration tests API (`TC-LOCK-001`..`003`, `TC-UPL-001`..`003`, `TC-SYNC-001`) trong `tests/server-sync.test.ts`, chạy `npm.cmd test` xác nhận test đỏ trước khi cài đặt.
- [x] `T-1.2`: Cập nhật `src/types/index.ts`, `src/utils/payroll.ts`, `src/utils/exportExcel.ts`, `src/utils/apiClient.ts` để test pure logic (`payroll.test.ts`) xanh 100%.

## Phase 2: Backend & SQLite Persistence (`server/`)
- [x] `T-2.1`: Cập nhật `.gitignore` (`data/uploads/`), `server/db.mjs` (`UPLOADS_DIR`, `payrollPeriodLocks`, granular upsert WAL transactions, `isPeriodLockedInDb`, `appendAuditLogInDb`, lookup quyền nhân viên).
- [x] `T-2.2`: Cập nhật `server/index.mjs` (`POST /api/upload`, `GET /api/uploads/<file>`, 6 API `/api/sync/*` + SSE `db-updated`), chạy `npm.cmd test` xác nhận cả integration tests xanh 100%.

## Phase 3: Frontend Context & Giao diện (`src/context/`, `src/components/`)
- [x] `T-3.1`: Cập nhật `src/context/AppContext.tsx` (state `payrollPeriodLocks`, `togglePayrollPeriodLock`, lock guards, dual-write granular sync `/api/sync/*`, sửa giữ token `oneoffice_session_token` và self-service `1HRM`).
- [x] `T-3.2`: Cập nhật `PayrollSection.tsx`, `HrmWorkspace.tsx`, `AttendanceCheckModal.tsx` (khóa/mở khóa kỳ lương, cảnh báo & vô hiệu hóa chỉnh sửa kỳ đã khóa, Phiếu lương cá nhân + in phiếu lương).
- [x] `T-3.3`: Cập nhật `PostComposer.tsx`, `PostCard.tsx`, `ChatWorkspace.tsx` (tải tệp thật qua `/api/upload` + `resolveMediaUrl` xem/tải tệp đa thiết bị).

## Phase 4: Kiểm tra Chéo Độc Lập & Đóng Gói
- [x] `T-4.1`: Chạy `npx.cmd tsc --noEmit`, `node --check server/db.mjs server/index.mjs scripts/run-tests.mjs`, `npm.cmd test`, `npm.cmd run build`; khởi động lại daemon `node server/index.mjs`.
- [x] `T-4.2`: Chạy `browser` subagent độc lập kiểm tra UI/API thực tế trên `http://localhost:6060/` (`TC-UI-001`, F5 persistence, upload thật, khóa/mở khóa kỳ lương) & điền bằng chứng vào `checklist.md`.
- [x] `T-4.3`: Đồng bộ `npx.cmd cap sync android`, cập nhật `floorplan` và chốt trạng thái `Shipped`.
