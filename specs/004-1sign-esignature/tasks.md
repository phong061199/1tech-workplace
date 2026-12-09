# Tasks Breakdown — Spec `004`: `1Sign` Ký số

## Phase 1: Test-First & Contracts
- [x] Cập nhật `src/types/index.ts` (`ModuleId` + `'sign'`, `SignDocument`, `SignSignerStep`, `CaPublicStatus`).
- [x] Viết bộ test `tests/sign-esignature.test.ts` (SHA-256 seal, OTP 1 lần, tuần tự/song song, chặn ký sai lượt/sai OTP, Cloud CA masking, liên thông `CrmContract` trong SQLite).

## Phase 2: Backend Engine, SQLite WAL & API
- [x] Tạo `server/signEngine.mjs` (SHA-256 hash, HMAC seal, OTP TTL store, flow validator, execute/reject state machine).
- [x] Cập nhật `server/db.mjs` (`signDocuments`, `caConfig`, backfill `'sign'`, `markLinkedContractSignedInDb`, che `apiSecret`).
- [x] Cập nhật `server/index.mjs` (`/api/admin/ca-config`, `/api/sign/request-otp`, `/api/sign/execute`, `/api/sign/reject`, `/api/sync/sign`).

## Phase 3: Seed Data & State Context
- [x] Cập nhật `src/data/seedData.ts` & `src/context/AppContext.tsx` (tạo văn bản trình ký, xin OTP, ký số, từ chối, bình luận, đồng bộ ngược trạng thái `CrmContract` & `HrContract`).

## Phase 4: Giao diện Tiếng Việt Pastel
- [x] Tạo `src/components/sign/SignWorkspace.tsx` (`1Sign`: các tab lọc, Modal tạo trình ký gắn file/HĐ 1CRM/1HRM, Canvas vẽ chữ ký + tải ảnh chữ ký, xác nhận OTP 6 số, Chứng thư Ký số & Audit Trail in được).
- [x] Cập nhật `src/components/layout/AppShell.tsx`, `src/App.tsx` (đăng ký `'sign'` trên menu chính), và `src/components/admin/ItAdminPortal.tsx` (thẻ Cấu hình Cloud CA bên cạnh AI Config).

## Phase 5: Kiểm thử, Xác minh Độc lập & Đóng gói
- [x] Chạy `npx.cmd tsc --noEmit`, `node --check`, `npm.cmd test`, `npm.cmd run build`.
- [x] Restart server daemon (`node server/index.mjs`) phục vụ bản mới nhất.
- [x] Subagent độc lập kiểm thử E2E trên `http://localhost:6060/` & `/admin` và điền `specs/004-1sign-esignature/checklist.md`.
- [x] Cập nhật `docs/HDSD_NGUOI_DUNG.md`, `docs/HDSD_KY_THUAT_IT.md`, chạy `npx.cmd cap sync android`, đánh dấu Spec `Shipped`.
