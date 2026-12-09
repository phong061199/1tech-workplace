# Thiết kế Kỹ thuật (`Design`): `002-core-business-completion`

- **Liên kết Spec**: [spec.md](./spec.md)
- **Trạng thái**: `Approved (Duyệt gộp tự động theo yêu cầu Người dùng ngày 2026-12-06)`

---

## 1. Kiến trúc & Dòng dữ liệu (Data Flow)

### Luồng A — Liên thông Chấm công, Đơn 1BPA, Khóa Kỳ lương & Phiếu lương (`REQ-001`..`REQ-004`)
```
AttendanceRecord + ApprovalWorkflow (leave, travel)
   │  (Đối chiếu ngày YYYY-MM-DD, mỗi ngày tối đa 1.0 công)
   ▼
computeEmployeePayroll() [src/utils/payroll.ts]
   │  (+ kiểm tra trạng thái kỳ PayrollPeriodLock: 'open' | 'locked')
   ▼
PayrollSection.tsx (Quản lý chốt/khóa kỳ OR Nhân viên xem/in Phiếu lương cá nhân)
   │  (Gọi Granular Sync API)
   ▼
POST /api/sync/attendance | /api/sync/payroll | /api/sync/payroll-locks
   │  (Kiểm tra token Bearer, quyền HR/Admin, kiểm tra kỳ lương chưa khóa)
   ▼
server/db.mjs (SQLite WAL transaction + audit_logs) ──▶ SSE `db-updated` tới các client khác
```

### Luồng B — Upload & Tải Tệp Đính kèm Thật (`REQ-005`, `REQ-006`)
```
PostComposer.tsx (ảnh/video/tệp) | ChatWorkspace.tsx (tệp đính kèm)
   │  (Kiểm tra nhanh dung lượng <= 15MB, gửi luồng binary qua uploadFileToServer())
   ▼
POST /api/upload (Headers: Authorization Bearer, X-File-Name, Content-Type; Body <= 15MB)
   │  (Kiểm tra whitelist đuôi mở rộng, chặn thực thi/SVG/HTML, ghi data/uploads/<uuid>.<ext>)
   ▼
Trả JSON { ok: true, url: "/api/uploads/<uuid>.<ext>", name, size, type }
   │
   ▼
Lưu URL ngắn gọn vào SocialPost / ChatMessage ──▶ GET /api/uploads/<filename>
```

### Luồng C — Đồng bộ Từng Phần (`Granular Sync` — `REQ-007`)
- Thay vì mỗi thao tác gọi `saveFullStateToDb` ghi đè cả 22 bảng SQLite, `AppContext` gọi helper bất đồng bộ `postSyncMutation(path, payload, headers)` gửi đúng đối tượng vừa thêm/sửa lên `/api/sync/*`.
- Phía `server/db.mjs` thực hiện `BEGIN IMMEDIATE ... COMMIT` trên bảng tương ứng (và ghi `last_sync_at`), đồng thời `server/index.mjs` phát sự kiện SSE `db-updated` kèm `clientId` để các tab/thiết bị khác tự gọi `refreshFromDb()`.
- Nếu chưa đăng nhập server hoặc chạy offline cục bộ, client vẫn giữ state cục bộ và fallback `PUT /api/state` cho các màn hình cấu hình IT Admin/CRM/BI chưa nằm trong nhóm 4 API mới.

---

## 2. Thiết kế Dữ liệu & Lưu trữ (Types & SQLite)

### A. Thay đổi Types (`src/types/index.ts`)
- Thêm interface `PayrollPeriodLock`:
  ```ts
  export interface PayrollPeriodLock {
    period: string; // YYYY-MM
    status: 'open' | 'locked';
    lockedBy?: string;
    lockedAt?: string;
    unlockedBy?: string;
    unlockedAt?: string;
    note?: string;
  }
  ```
- Cập nhật `PersistedState` (và `AppState` trong `AppContext.tsx`): thêm `payrollPeriodLocks?: PayrollPeriodLock[];`.
- Cập nhật `EmployeePayrollSummary` (`src/utils/payroll.ts`): thêm `approvedTravelDays: number;` và `periodLocked: boolean;` (giữ `approvedLeaveDays` làm tổng ngày đơn phép + công tác hoặc tách rõ hiển thị trên Phiếu lương).

### B. Lưu trữ SQLite (`server/db.mjs`)
- **Tương thích ngược**: Sử dụng bảng `system_kv` có sẵn cho khóa `'payrollPeriodLocks'` (mặc định `[]`) nên **không làm hỏng file `data/oneoffice.db` đang chạy**.
- **Thư mục tệp upload**: `const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');` (tự động `mkdirSync` nếu chưa có; thêm `data/uploads/` vào `.gitignore`).
- **Hàm giao dịch tăng trưởng mới** trong `server/db.mjs`:
  - `upsertAttendanceRecordInDb(record)` & `appendAuditLogInDb(log)`
  - `upsertWorkflowInDb(workflow)`
  - `upsertTaskInDb(task)`
  - `upsertPostInDb(post)`
  - `upsertPayrollAdjustmentInDb(adjustment)`
  - `setPayrollPeriodLockInDb(lockObj)` & `getPayrollPeriodLocksFromDb()`
  - `isPeriodLockedInDb(period)` (hàm dùng chung phía server để chặn sửa chấm công/lương khi `status === 'locked'`).

### C. Thiết kế Thuật toán Chống Trùng Công Phép/Công tác (`src/utils/payroll.ts`)
- Viết hàm helper `extractApprovedWorkflowDays(empId, period, workflows)`:
  - Lọc các đơn `wf.requesterId === empId && wf.status === 'approved' && (wf.type === 'leave' || wf.type === 'travel')`.
  - Hỗ trợ phân tích `wf.dateRange` dạng `DD/MM/YYYY - DD/MM/YYYY`, `DD/MM/YYYY`, hoặc `YYYY-MM-DD` để lấy danh sách **từng ngày cụ thể (`YYYY-MM-DD`)** thuộc đúng kỳ `period`.
  - Đối chiếu tập ngày chấm công thực tế `attendedDayCreditByDate: Map<string, number>`:
    - Nếu ngày `d` chưa có bản ghi chấm công, hoặc chỉ có bản ghi `effectiveDayCredit === 0`: cộng phần bù sao cho tổng công ngày `d` đúng bằng `1.0`.
    - Nếu ngày `d` đã có công hợp lệ (`0 < c < 1`, ví dụ `0.5`): chỉ cộng bù `1.0 - c = 0.5` để tổng ngày đó tối đa `1.0` (chống cộng đúp `1 + 1 = 2` hoặc `0.5 + 1 = 1.5`).
    - Nếu ngày `d` đã đạt `>= 1.0`: không cộng thêm từ đơn phép/công tác.
  - Nếu đơn không có ngày cụ thể mà chỉ có tháng/năm khớp `period`, fallback cộng an toàn `Math.max(0, days - leaveRecordsInAttendance)`.

### D. Thiết kế API Endpoints (`server/index.mjs`)

| Method & Path | Quyền & Bảo vệ | Chức năng & Kiểm tra Hợp lệ | Liên kết REQ |
| :--- | :--- | :--- | :--- |
| `POST /api/upload` | Bearer Token (`employee` hoặc `admin`) + Rate-limit | Đọc body binary tối đa `15 * 1024 * 1024` bytes; kiểm tra đuôi mở rộng & MIME an toàn (`ALLOWED_UPLOAD_EXTENSIONS`), chặn `.exe/.bat/.cmd/.sh/.msi/.svg/.html/.js`; lưu vào `data/uploads/<uuid>.<ext>` trả về `{ ok, id, name, size, type, url }`. | `REQ-005` |
| `GET /api/uploads/<file>` | Kiểm tra IP Whitelist hệ thống | Kiểm tra tên file khớp `^[a-zA-Z0-9._-]+$` không chứa `..`/`/`/`\`, xác định MIME từ whitelist, trả file với `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=86400`. | `REQ-005` |
| `POST /api/sync/attendance` | Bearer Token (`employee`/`admin`) | Kiểm tra kỳ `record.date.slice(0,7)` chưa bị khóa (`isPeriodLockedInDb`); nếu khóa trả `423 Locked` tiếng Việt. Nếu HR duyệt (`hrVerified`/`dayCreditOverride`), kiểm tra quyền `canViewAllPayroll` hoặc `admin` hoặc `canApproveWorkflow`. Lưu SQLite & phát SSE `db-updated`. | `REQ-003`, `REQ-007` |
| `POST /api/sync/payroll` | Bearer Token (`canViewAllPayroll` hoặc `admin`) | Kiểm tra kỳ `adjustment.period` chưa bị khóa (trừ thao tác xem); lưu `payrollAdjustments` vào `system_kv` & phát SSE `db-updated`. | `REQ-003`, `REQ-007` |
| `POST /api/sync/payroll-locks` | Bearer Token (`canViewAllPayroll` hoặc `admin`) | Chuyển trạng thái kỳ `open` ↔ `locked`, lưu `lockedBy`/`unlockedBy`/`timestamp`/`note`, tự ghi `audit_logs` & phát SSE `db-updated`. | `REQ-002`, `REQ-003` |
| `POST /api/sync/workflows` | Bearer Token (`employee`/`admin`) | Tạo mới hoặc cập nhật bước duyệt đơn `ApprovalWorkflow` (nếu duyệt/từ chối phải là người có `canApproveWorkflow` hoặc IT Admin/quản lý) và phát SSE `db-updated`. | `REQ-007` |
| `POST /api/sync/tasks` | Bearer Token (`employee`/`admin`) | Tạo mới hoặc cập nhật tiến độ/trạng thái `WorkTask` theo giao dịch SQLite & phát SSE `db-updated`. | `REQ-007` |
| `POST /api/sync/posts` | Bearer Token (`employee`/`admin`) | Đăng bài viết mới, thêm bình luận hoặc react `SocialPost` theo giao dịch SQLite & phát SSE `db-updated`. | `REQ-007` |

*(Ghi chú: Không bật lại `readJsonBody` 15MB cho route JSON thường; route `/api/upload` dùng reader binary riêng có giới hạn đúng `15 MB`. Trên Vite dev/preview (`vite.config.ts`), mọi route `/api/...` đã proxy thẳng sang `:3001`, nên `/api/upload` và `/api/uploads/...` hoạt động đồng nhất trên `3001`, `6060`, `80` và mobile `apiUrl()`).*

---

## 3. Danh sách File Thay đổi Dự kiến

| File | Vai trò | Loại | Liên kết REQ |
| :--- | :--- | :--- | :--- |
| `.gitignore` | Bỏ qua `data/uploads/` khỏi git | Sửa | `REQ-005` |
| `src/types/index.ts` | Thêm `PayrollPeriodLock` & mở rộng `PersistedState` | Sửa | `REQ-002` |
| `src/utils/apiClient.ts` | Thêm helper `uploadFileToServer()` & `syncToServer()` có kèm `Authorization: Bearer` | Sửa | `REQ-005`, `REQ-007` |
| `src/utils/payroll.ts` | Đối chiếu từng ngày tránh trùng công phép/công tác (`leave`/`travel`) & nhận trạng thái khóa kỳ | Sửa | `REQ-001`, `REQ-002` |
| `src/utils/exportExcel.ts` | Bổ sung thông tin ngày công tác/khóa kỳ vào báo cáo xuất Excel & phiếu lương | Sửa | `REQ-004` |
| `server/db.mjs` | Lưu `payrollPeriodLocks` + 6 hàm upsert SQLite WAL tăng trưởng + `isPeriodLockedInDb` | Sửa | `REQ-002`, `REQ-007` |
| `server/index.mjs` | Thêm `/api/upload`, `/api/uploads/<file>`, 6 API `/api/sync/*` và kiểm tra khóa kỳ/RBAC | Sửa | `REQ-003`, `REQ-005`, `REQ-007`, `REQ-008` |
| `src/context/AppContext.tsx` | Tích hợp `payrollPeriodLocks`, chặn UI khi kỳ đã khóa, dùng granular sync kèm fallback & audit log | Sửa | `REQ-002`, `REQ-003`, `REQ-007` |
| `src/components/hrm/HrmWorkspace.tsx` | Khóa nút chấm công/chỉnh sửa kỳ đã khóa kèm cảnh báo, mở khóa quyền nhân viên xem tab Phiếu lương cá nhân | Sửa | `REQ-003`, `REQ-004` |
| `src/components/hrm/PayrollSection.tsx` | Nút Khóa/Mở khóa kỳ lương (HR/Admin), giao diện Phiếu lương cá nhân + In phiếu lương (`window.print`), hiển thị badge đã khóa | Sửa | `REQ-002`, `REQ-003`, `REQ-004` |
| `src/components/hrm/AttendanceCheckModal.tsx` | Khóa thao tác duyệt/sửa giờ chấm công khi kỳ lương tháng đó đã bị khóa | Sửa | `REQ-003` |
| `src/components/social/PostComposer.tsx` | Upload ảnh/video/tệp qua `POST /api/upload` thay `readAsDataURL` | Sửa | `REQ-006` |
| `src/components/social/PostCard.tsx` | Hỗ trợ tải xuống/xem tệp đính kèm thật từ URL `/api/uploads/...` | Sửa | `REQ-006` |
| `src/components/chat/ChatWorkspace.tsx` | Upload tệp thật trong 1Chat qua `POST /api/upload` & nút mở/tải tệp | Sửa | `REQ-006` |
| `tests/payroll.test.ts` | Bổ sung test case chống trùng công phép/công tác & khóa kỳ lương | Sửa | `REQ-001`..`REQ-003` |
| `tests/server-sync.test.ts` | Test tích hợp API `/api/upload`, chặn tệp độc hại, khóa kỳ lương `423 Locked` & `/api/sync/*` | Tạo mới | `REQ-003`, `REQ-005`, `REQ-007` |

---

## 4. Phân tích Tác động Chéo & Chống Hồi Quy (Anti-Regression)

- **`AppContext.tsx`**: Dùng cơ chế dual-write thông minh: các action `checkInAttendance`, `checkOutAttendance`, `verifyAttendanceRecord`, `createTask`, `updateTaskStatus`, `createPost`, `addPostComment`, `createWorkflow`, `approveWorkflowStep`, `upsertPayrollAdjustment`, `togglePayrollPeriodLock` gọi API `/api/sync/*` ngay (có `skipNextSyncRef` chống vòng lặp đẩy lại `PUT /api/state`), nên không làm thay đổi chữ ký hàm hay phá vỡ component tiêu dùng.
- **`SocialWorkspace` & `PostCard`**: Giữ nguyên `AttachmentFile` & `images[]` cấu trúc; `url` giờ là `/api/uploads/<file>` ngắn gọn thay vì Base64 dài, đồng thời các bài cũ dùng Base64 hoặc URL mẫu vẫn render bình thường.
- **`ChatWorkspace`**: `handleFileAttach` upload thật rồi mới gọi `sendMessage(channelId, content, attachmentWithUrl)`. `appendChatMessageInDb` trong `server/db.mjs` tự động lưu kèm `attachment.url` và truyền qua SSE `chat-message`.
- **`WorkWorkspace` & `BiWorkspace` & `CrmWorkspace`**: Không đổi cấu trúc `WorkTask` hay `ApprovalWorkflow`; `BiWorkspace` tiếp tục đọc `tasks`, `attendance`, `workflows` bình thường.
- **`ItAdminPortal` & `AppShell`**: Không bị ảnh hưởng giao diện; `ItAdminPortal` vẫn giữ `PUT /api/state` cho cấu hình IP Whitelist / Bảo trì / Reset dữ liệu mẫu, đồng thời xem được danh sách khóa kỳ trong Audit Log.
- **Capacitor Mobile (`apiUrl()`)**: Mọi URL tải tệp tương đối `/api/uploads/...` cần bọc qua helper `resolveMediaUrl(url)` (gọi `apiUrl(url)` khi chạy trên Android/iOS native để trỏ về domain `https://www.2office.dpdns.org/api/uploads/...`, còn web giữ nguyên đường dẫn tương đối).
- **Phương án Rollback**:
  - Các bảng/khóa mới nằm cô lập ở `system_kv['payrollPeriodLocks']` và thư mục `data/uploads/`, không sửa cấu trúc cột của 22 bảng SQLite cũ.
  - Nếu cần rollback chỉ cần khôi phục mã nguồn qua git mà không mất bất kỳ bản ghi nhân sự/chấm công/lương hiện hữu nào trong `data/oneoffice.db`.

---

## 5. Phê duyệt Cổng #2 (Tech Lead)
- [x] Thiết kế DB/API bảo đảm an toàn dữ liệu và tương thích ngược
- [x] Không phát sinh logic trùng lặp hoặc phá vỡ module khác
- **Ngày duyệt**: `2026-12-06` | **Người duyệt**: `Tech Lead (Auto-authorized)`
