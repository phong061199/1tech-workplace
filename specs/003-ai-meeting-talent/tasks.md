# Tasks Breakdown — Spec `003`: `1AI Meeting` & `1AI Talent`

## Phase 1: Test-First & Contracts
- [x] Cập nhật `src/types/index.ts` (bổ sung `'meeting'` vào `ModuleId`, types cho `MeetingRecord`, `JobPosting`, `CandidateProfile`, `AiPublicStatus`).
- [x] Viết bộ kiểm thử `tests/ai-meeting-talent.test.ts` (AI Gateway key guard, Gemini/OpenAI mock JSON parsing, key masking, CV analytics, Meeting DB migration).

## Phase 2: Backend AI Gateway, SQLite & Granular APIs
- [x] Tạo `server/aiGateway.mjs` (Gemini + OpenAI REST client, JSON parser, CV text/DOCX/PDF extractor, test connection, prompt templates cho Meeting & Talent).
- [x] Cập nhật `server/db.mjs` (`meetings`, `jobPostings`, `candidates`, `aiConfig`, backfill module `'meeting'`, key masking trong `/api/state` và `/api/db/table/system_kv`).
- [x] Cập nhật `server/index.mjs` (`/api/admin/ai-config*`, `/api/ai/meeting/*`, `/api/ai/talent/*`, `/api/sync/meetings`, `/api/sync/recruitment`).

## Phase 3: Seed Data & State Context
- [x] Tạo `src/utils/talentAnalytics.ts` & `src/utils/meetingUtils.ts`.
- [x] Cập nhật `src/data/seedData.ts` & `src/context/AppContext.tsx` (quản lý Meeting, đẩy Action Items sang `1Work` không trùng, JD/Candidate CRUD, Onboard sang `1HRM`, gọi API AI).

## Phase 4: Giao diện Tiếng Việt Pastel
- [x] Tạo `src/components/meeting/MeetingWorkspace.tsx` (`1AI Meeting` độc lập: ghi âm Speech-to-Text `vi-VN`, diarization, upload audio/doc, phân tích AI, sửa & giao Action Items sang `1Work`, thống kê chất lượng cuộc họp).
- [x] Tạo `src/components/hrm/TalentSection.tsx` & gắn vào `src/components/hrm/HrmWorkspace.tsx` (`1AI Talent`: AI JD, Sàng lọc & Ranking CV thật, Lịch & Tóm tắt phỏng vấn, Soạn Email AI, Kanban 5 vòng + Onboard `1HRM`, Analytics & Cảnh báo Rủi ro).
- [x] Cập nhật `src/components/layout/AppShell.tsx`, `src/App.tsx` (đăng ký `'meeting'` trên menu chính), và `src/components/admin/ItAdminPortal.tsx` (cấu hình & test Gemini/OpenAI Key bảo mật).

## Phase 5: Kiểm thử, Xác minh Độc lập & Đóng gói
- [x] Chạy `npx.cmd tsc --noEmit`, `node --check`, `npm.cmd test`, `npm.cmd run build`.
- [x] Restart server daemon phục vụ bản mới nhất tại cổng `3001`, `6060`, `80`.
- [x] Subagent độc lập kiểm thử thực tế trên trình duyệt (`http://localhost:6060` & `/admin`) và cập nhật `specs/003-ai-meeting-talent/checklist.md`.
- [x] Cập nhật `docs/HDSD_KY_THUAT_IT.md`, `docs/HDSD_NGUOI_DUNG.md`, chạy `npx.cmd cap sync android`, đánh dấu Spec `Shipped`.
