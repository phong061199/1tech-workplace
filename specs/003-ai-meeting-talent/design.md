# Design Document — Spec `003`: `1AI Meeting` & `1AI Talent`

- **Mã Spec**: `003-ai-meeting-talent`
- **Trạng thái**: `Approved (Auto-run authorized after Gate #1)`
- **Ngày**: `2026-12-07`

---

## 1. Kiến trúc Tổng thể & Bảo mật AI Key

```
[Browser / Capacitor App]
  ├─ UI: 1AI Meeting (ModuleId='meeting') + 1AI Talent (Tab trong 1HRM) + /admin AI Config
  ├─ Web Speech API (vi-VN) -> Ghi nhận lời nói trực tiếp theo Speaker trên client
  ├─ Upload tệp thật (Audio / CV PDF, DOCX, TXT) -> POST /api/upload -> data/uploads/<uuid>.<ext>
  └─ Gọi REST AI Endpoints (Bearer/Session Token) ---> [Node.js Server (server/index.mjs)]
                                                            ├─ server/aiGateway.mjs
                                                            │   ├─ Đọc aiConfig (SQLite system_kv['aiConfig'] hoặc ENV)
                                                            │   ├─ Không bao giờ gửi raw apiKey về client
                                                            │   ├─ Nếu thiếu key -> HTTP 400 { error: '...', code: 'AI_KEY_REQUIRED' }
                                                            │   └─ Gọi Gemini REST API / OpenAI REST API -> ép chuẩn JSON
                                                            └─ server/db.mjs (SQLite WAL: data/oneoffice.db)
                                                                ├─ system_kv['meetings']
                                                                ├─ system_kv['jobPostings']
                                                                ├─ system_kv['candidates']
                                                                ├─ system_kv['aiConfig'] (chỉ backend đọc/ghi)
                                                                └─ Granular Sync APIs + SSE db-updated
```

### Bảo mật AI Key (`Q-01`)
1. `system_kv['aiConfig']` **bị loại trừ hoàn toàn** khỏi `loadFullStateFromDb` / `GET /api/state` (hoặc chỉ trả `aiStatus: { configured, provider, model, maskedKey, updatedAt }` không chứa khóa bí mật) để bất kỳ người dùng thường nào gọi `/api/state` hay xem DevTools đều **không thấy được API key**.
2. Chỉ **IT Admin** (header `x-admin-token` từ `/api/admin/login` hoặc quyền IT Admin hợp lệ) mới gọi được `GET /api/admin/ai-config`, `PUT /api/admin/ai-config` (có ghi `audit_logs`), và `POST /api/admin/ai-config/test`.
3. `server/aiGateway.mjs` ưu tiên đọc key từ `aiConfig.apiKey` trong SQLite, fallback sang `process.env.GEMINI_API_KEY` / `process.env.OPENAI_API_KEY`. Không có key => ném `AiConfigError('AI_KEY_REQUIRED')` trả `400`.

---

## 2. Thiết kế Dữ liệu (`src/types/index.ts` & SQLite)

### A. Module Routing (`ModuleId`)
- Mở rộng `ModuleId`: `'social' | 'chat' | 'work' | 'meeting' | 'hrm' | 'crm' | 'bi' | 'nocode'`.
- Bổ sung `'meeting'` vào `DEFAULT_MODULE_CONFIGS`, `DEFAULT_DEPARTMENT_PERMISSIONS`, `MODULE_ICONS`, `MODULE_SHORT_LABELS` (`1AI Meeting`).
- **Tương thích DB cũ (Migration an toàn)**: Khi `server/db.mjs` (`loadFullStateFromDb`) hoặc `AppContext.tsx` (`loadInitialState`) nạp dữ liệu từ SQLite đã seed trước đây:
  - Nếu bảng `modules` chưa có id `'meeting'`, tự chèn cấu hình mặc định `{ id: 'meeting', name: '1AI Meeting', shortDesc: 'Trợ lý họp AI, gỡ băng tiếng Việt & giao việc 1Work', enabled: true }`.
  - Nếu các dòng `departmentPermissions` cũ chưa có `'meeting'` trong `allowedModules`, mặc định bổ sung `'meeting'` (trừ trường hợp Admin chủ động khóa riêng biệt được đánh dấu; đơn giản nhất là thêm `'meeting'` nếu chưa tồn tại trong lần nâng cấp đầu qua cờ hoặc kiểm tra danh sách legacy 7 module).

### B. `1AI Meeting` Types
- `MeetingTranscriptLine`: `{ id, speakerId?: string, speakerName, timestamp, text }`
- `MeetingActionItem`: `{ id, title, assigneeId?, deadline, priority: 'low'|'medium'|'high'|'urgent', completed?: boolean, linkedTaskId?: string, selected?: boolean }`
- `MeetingRecord`: `{ id, code, title, date, startTime, durationMinutes, organizerId, projectId?, participantIds: string[], status: 'scheduled'|'in_progress'|'completed', transcriptLines: MeetingTranscriptLine[], attachments: AttachmentFile[], summary: string, decisions: string[], actionItems: MeetingActionItem[], aiProviderUsed?: string, aiAnalyzedAt?: string, createdAt }`

### C. `1AI Talent` Types
- `JobPosting`: `{ id, code, title, department, level, headcount, budgetCost, deadline, status: 'open'|'paused'|'closed', requiredSkills: string[], preferredSkills: string[], description, requirements, benefits, createdBy, createdAt, aiGenerated?: boolean }`
- `CandidateInterview`: `{ id, scheduledAt, mode: 'online'|'offline', locationOrLink, interviewerIds: string[], notes: string, aiSummary?: string, result?: 'pending'|'pass'|'fail' }`
- `CandidateEmailLog`: `{ id, templateType: 'interview'|'offer'|'reject', subject, body, createdAt, createdBy }`
- `CandidateProfile`: `{ id, jobId, name, email, phone, source: 'TopCV'|'LinkedIn'|'Referral'|'Website'|'Khác', stage: 'applied'|'interview'|'offer'|'onboarded'|'rejected', cvFile?: AttachmentFile, cvText: string, matchScore: number | null, matchedSkills: string[], missingSkills: string[], aiEvaluation?: string, interviews: CandidateInterview[], emailLogs: CandidateEmailLog[], rejectedReason?: string, hiredEmployeeId?: string, appliedAt, stageUpdatedAt }`

### D. `AiPublicStatus` (an toàn cho Client)
- `AiPublicStatus`: `{ configured: boolean, provider: 'gemini' | 'openai', model: string, maskedKey: string, hasEnvKey?: boolean, updatedAt?: string, updatedBy?: string }`

---

## 3. Thiết kế Backend API (`server/index.mjs`, `server/db.mjs`, `server/aiGateway.mjs`)

1. **`server/db.mjs`**:
   - Khởi tạo `system_kv` cho `meetings`, `jobPostings`, `candidates`, `aiConfig`.
   - Bổ sung helpers theo giao dịch WAL:
     - `syncMeetingsInDb(list)`
     - `syncJobPostingsInDb(list)`
     - `syncCandidatesInDb(list)`
     - `getAiConfigFromDb()` / `saveAiConfigInDb(config)`
     - `getPublicAiStatusFromDb()` (mask API key thành 6 ký tự đầu + `...` + 4 ký tự cuối, không bao giờ lộ full key).
     - Khi `saveFullStateToDb` chạy: strip password user, không bao giờ xóa mất `aiConfig` nếu payload từ client gửi lên không chứa `aiConfig`.
2. **`server/aiGateway.mjs`** (hỗ trợ Inject `fetchImpl` để unit test sạch 100%):
   - Hỗ trợ **Google Gemini** (`https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`) và **OpenAI** (`https://api.openai.com/v1/chat/completions`, `audio/transcriptions` cho tệp âm thanh nếu upload audio).
   - Chuẩn hóa đầu ra JSON bằng `responseMimeType: 'application/json'` (Gemini) / `response_format: { type: 'json_object' }` (OpenAI) + hàm `extractJsonObject(rawText)` an toàn.
   - 5 hàm nghiệp vụ AI cốt lõi:
     1. `analyzeMeetingWithAi({ config, meeting, employees, uploadedAudioBuffer, audioMimeType, fetchImpl })` -> trả `{ transcriptAdditions?, summary, decisions, actionItems }`.
     2. `generateJobDescriptionWithAi({ config, input, fetchImpl })` -> trả `{ description, requirements, benefits, requiredSkills, preferredSkills }`.
     3. `screenCandidateCvWithAi({ config, job, candidate, cvFileBuffer, cvMimeType, fetchImpl })` -> trích xuất văn bản CV (PDF/DOCX text fallback + gửi PDF inline cho Gemini nếu cần hoặc parse text từ buffer TXT/DOCX XML/PDF streams), chấm `matchScore` `0..100`, `matchedSkills`, `missingSkills`, `evaluation`.
     4. `draftRecruitmentEmailWithAi({ config, templateType, job, candidate, interview, companyName, fetchImpl })` -> trả `{ subject, body }`.
     5. `summarizeInterviewWithAi({ config, job, candidate, rawNotes, fetchImpl })` -> trả `{ summary, recommendation }`.
3. **`server/index.mjs` Endpoints mới**:
   - `GET /api/admin/ai-config` (yêu cầu Admin token): trả `AiPublicStatus`.
   - `PUT /api/admin/ai-config` (yêu cầu Admin token): lưu `provider`, `model`, `apiKey` (nếu gửi chuỗi rỗng/không đổi thì giữ nguyên key cũ khi chỉ đổi model, hỗ trợ nút xóa key), ghi `audit_logs`, phát SSE.
   - `POST /api/admin/ai-config/test` (yêu cầu Admin token): test ping model thật với key được gửi hoặc key đã lưu, trả `{ ok, message, latencyMs }`.
   - `POST /api/ai/meeting/analyze` (yêu cầu Auth token): nhận `meeting`, chạy `analyzeMeetingWithAi`, trả kết quả JSON hoặc `400 AI_KEY_REQUIRED`.
   - `POST /api/ai/talent/generate-jd` (yêu cầu Auth token + kiểm tra quyền HR/Quản lý).
   - `POST /api/ai/talent/screen-cv` (yêu cầu Auth token + quyền HR/Quản lý; tự đọc file `cvFile.url` từ `data/uploads/` trên server nếu ứng viên có đính kèm tệp CV thật!).
   - `POST /api/ai/talent/draft-email` (yêu cầu Auth token + quyền HR/Quản lý).
   - `POST /api/ai/talent/summarize-interview` (yêu cầu Auth token + quyền HR/Quản lý).
   - **Granular Sync**: `POST /api/sync/meetings`, `POST /api/sync/recruitment` (nhận `{ jobPostings, candidates }`).

---

## 4. Thiết kế Frontend & Kiểm tra Ảnh hưởng chéo

### Các file Frontend dự kiến tạo / sửa
1. `src/types/index.ts`: thêm `'meeting'` vào `ModuleId` và các interface của `1AI Meeting`, `1AI Talent`, `AiPublicStatus`.
2. `src/data/seedData.ts`: thêm `'meeting'` vào `DEFAULT_MODULE_CONFIGS` & `DEFAULT_DEPARTMENT_PERMISSIONS`; seed mẫu 2 cuộc họp thực tế, 3 tin tuyển dụng JD, 6 ứng viên xuyên suốt các vòng (để người dùng mở vào thấy cấu trúc pipeline thực tế ngay lập tức).
3. `src/context/AppContext.tsx`: quản lý state `meetings`, `jobPostings`, `candidates`, `aiStatus`; đồng bộ qua `/api/sync/meetings`, `/api/sync/recruitment`, refresh `aiStatus` từ `/api/state` & SSE; hàm `syncMeetingActionItemsToWork` tái sử dụng `createTask` + đánh dấu `linkedTaskId`; helper `canManageRecruitment` (`currentUser.isHR || currentDeptPermission.canApproveWorkflow || currentDeptPermission.canViewAllDepartments`); hàm `onboardCandidateToHrm` tái sử dụng `addEmployee`.
4. `src/components/meeting/MeetingWorkspace.tsx` (**Mới**):
   - Giao diện Pastel 3 khối: Danh sách cuộc họp + Bộ lọc; Chi tiết cuộc họp (Ghi âm trực tiếp Web Speech `vi-VN` + chọn Người nói, Nhập/Dán transcript, Upload audio/file, Tóm tắt & Quyết định AI, Bảng Action Items chỉnh sửa & nút **Giao việc sang `1Work`**, hiển thị tiến độ thật của từng `WorkTask` đã liên kết); Panel **Phân tích Chất lượng Họp**.
   - Banner rõ ràng nếu `aiStatus.configured === false` hướng dẫn IT Admin cấu hình Gemini/OpenAI Key tại `/admin` (không crash, vẫn cho tạo/sửa/giao việc thủ công).
5. `src/components/hrm/TalentSection.tsx` (**Mới** — gắn vào tab `recruitment` của `HrmWorkspace.tsx`):
   - 3 sub-tabs sạch sẽ: **Pipeline Kanban**, **Tin tuyển dụng (JD & AI)**, **Phân tích & Cảnh báo Rủi ro**.
   - Trong mỗi ứng viên: Sàng lọc & chấm `% Match` CV bằng AI (từ file upload `/api/upload` hoặc CV text), xếp hạng tự động, Lịch phỏng vấn + AI tóm tắt phỏng vấn, **Soạn Email AI** (Mời phỏng vấn / Offer / Từ chối) kèm nút sao chép & mở ứng dụng email, Modal xác nhận **Onboard sang Danh bạ `1HRM`**.
6. `src/components/admin/ItAdminPortal.tsx`: trong tab `security` thêm thẻ **Cấu hình AI Agent (Gemini / OpenAI)** để IT Admin nhập/thay/xóa API Key, chọn Model, bấm **Kiểm tra kết nối AI**, xem trạng thái masked key.
7. `src/components/layout/AppShell.tsx` & `src/App.tsx`: đăng ký `'meeting'` (`1AI Meeting`, icon `Mic` / `Bot`) trong navigation bar và lazy load `MeetingWorkspace`.

### Ảnh hưởng chéo cần bảo vệ
- **Không làm hỏng module cũ**:
  - `PayrollSection.tsx`, `Attendance`, `SocialWorkspace.tsx`, `ChatWorkspace.tsx`, `WorkWorkspace.tsx` (`tasks` gắn `meetingId` là trường optional nên không phá dữ liệu `WorkTask` cũ).
  - `loadFullStateFromDb`: tương thích ngược 100% với DB cũ chưa có `meetings` / `jobPostings` / `candidates` / `'meeting'` module.
  - Security: `/api/state` tuyệt đối không trả raw password lẫn raw Gemini/OpenAI key.

---

## 5. Phương án Rollback
- Nếu cần hoàn tác: tắt module `1AI Meeting` trong `No-code` hoặc hoàn tác theo git commit của Spec `003`; các khóa `system_kv['meetings' | 'jobPostings' | 'candidates' | 'aiConfig']` hoàn toàn tách rời bảng cốt lõi nên không ảnh hưởng `employees`, `attendance`, `payrollAdjustments`, `tasks`, `posts`, `messages`.
