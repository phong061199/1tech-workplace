# Design Document — Spec `004`: Phân hệ Ký số `1Sign`

- **Mã Spec**: `004-1sign-esignature`
- **Trạng thái**: `Approved (Auto-run authorized after Gate #1)`
- **Ngày**: `2026-12-07`

---

## 1. Kiến trúc & Quy trình Ký số `1Sign`

```
[Nhân viên trình ký] -> Tạo hồ sơ 1Sign (Upload PDF/DOCX hoặc chọn HĐ 1CRM/1HRM)
        │                -> Chọn danh sách Signers nội bộ (Tuần tự / Song song)
        ▼
[Người ký đến lượt]  -> Xem văn bản + thảo luận + Vẽ chữ ký Canvas / Chọn ảnh chữ ký
        │                -> POST /api/sign/request-otp -> nhận mã OTP 6 số (hiệu lực 5 phút, gắn userId+docId)
        ▼
[Xác nhận ký số]     -> POST /api/sign/execute { docId, stepId, otpCode, signatureDataUrl, signMethod }
        │                -> Server kiểm tra: phiên user === step.signerId, đúng lượt (nếu sequential), OTP khớp & còn hạn
        │                -> Server tính SHA-256(content + fileUrl + signerSignatures) + HMAC sealSignature
        │                -> Nếu đủ tất cả step: status = 'completed', khóa chỉnh sửa, đồng bộ CrmContract/HrContract
        ▼
[Kho Lưu trữ & Chứng thực] -> SQLite WAL (system_kv['signDocuments']) + SSE db-updated + Audit Certificate
```

---

## 2. Thiết kế Dữ liệu (`src/types/index.ts` & SQLite)

### Module Routing
- Mở rộng `ModuleId`: `'social' | 'chat' | 'work' | 'meeting' | 'sign' | 'hrm' | 'crm' | 'bi' | 'nocode'`.
- Bổ sung `'sign'` (`1Sign`, icon `FileSignature`) vào `DEFAULT_MODULE_CONFIGS`, `DEFAULT_DEPARTMENT_PERMISSIONS`, `AppShell.tsx`, `App.tsx`, và auto-backfill trên DB cũ trong `server/db.mjs` + `AppContext.tsx` (giống cơ chế đã test ổn định của `'meeting'`).

### `1Sign` Types
- `SignFlowMode = 'sequential' | 'parallel'`
- `SignStepRole = 'initial' | 'approve' | 'sign' | 'seal'` (`Ký nháy`, `Phê duyệt`, `Ký chính`, `Đóng dấu`)
- `SignStepStatus = 'waiting' | 'pending' | 'signed' | 'rejected'`
- `SignSignerStep`:
  `{ id, order, signerId, role: SignStepRole, status: SignStepStatus, signedAt?, signMethod?: 'canvas' | 'image' | 'cloud_ca', signatureDataUrl?, otpVerified?: boolean, caProviderUsed?, rejectReason?, ipAddress? }`
- `SignComment`: `{ id, authorId, content, createdAt }`
- `SignAuditEvent`: `{ id, timestamp, actorId, actorName, action, detail, hashSnapshot? }`
- `SignDocument`:
  `{ id, code, title, category: 'Hợp đồng Lao động' | 'Hợp đồng Kinh doanh' | 'Văn bản Nội bộ' | 'Quyết định / Tờ trình', linkedType?: 'crm_contract' | 'hr_contract' | 'company_doc', linkedId?: string, contentSummary, attachment?: AttachmentFile, creatorId, flowMode: SignFlowMode, status: 'draft' | 'in_progress' | 'completed' | 'rejected', deadline, signers: SignSignerStep[], comments: SignComment[], auditTrail: SignAuditEvent[], documentHash?: string, sealSignature?: string, createdAt, completedAt? }`
- `CaPublicStatus`:
  `{ configured: boolean, provider: 'internal_sha256' | 'vnpt_smartca' | 'viettel_mysign' | 'bkav_ca' | 'fpt_ca', accountLabel: string, maskedSecret: string, updatedAt?: string, updatedBy?: string }`

---

## 3. Thiết kế Backend (`server/signEngine.mjs`, `server/db.mjs`, `server/index.mjs`)

1. **`server/signEngine.mjs`** (logic thuần chuẩn SHA-256 + HMAC Seal + OTP Store + Flow state machine — unit test 100%):
   - `computeDocumentHash(doc)`: tính SHA-256 ổn định trên `{ id, code, title, contentSummary, attachmentUrl, signers: [{ signerId, role, signedAt, signMethod }] }`.
   - `signDocumentSeal(hash, secret)`: tính HMAC-SHA256 chứng thực toàn vẹn phía server.
   - `issueSignOtp({ userId, docId })` & `verifySignOtp({ userId, docId, code })`: lưu bộ nhớ server TTL 5 phút, xóa ngay sau khi dùng thành công (1 lần duy nhất).
   - `canActorSignStep(doc, stepId, userId)`: kiểm tra đúng `signerId`, tài liệu chưa `completed`/`rejected`, với `sequential` chỉ step có `order` nhỏ nhất chưa ký (`pending`) mới được ký.
   - `applySignStepExecution(...)`: ghi nhận chữ ký, kích hoạt step kế tiếp (nếu `sequential`), tính lại `documentHash` & `sealSignature`, tự đánh dấu `completed` khi tất cả step `signed`, ghi `auditTrail`.
2. **`server/db.mjs`**:
   - Backfill `'sign'` module & `departmentPermissions` cho DB cũ (y hệt cơ chế `'meeting'`).
   - Persist `system_kv['signDocuments']` và `system_kv['caConfig']` (che `apiSecret` khỏi `/api/state` và `/api/db/table/system_kv`).
   - Helper `syncSignDocumentsInDb(list)`, `getCaConfigFromDb()`, `getPublicCaStatusFromDb()`, `saveCaConfigInDb(...)`, và hàm cập nhật chéo `markLinkedContractSignedInDb(linkedType, linkedId)` cập nhật thẳng bảng `crm_contracts` hoặc `hr_contracts` trong cùng transaction!
3. **`server/index.mjs`**:
   - `GET/PUT /api/admin/ca-config` (Admin auth)
   - `POST /api/sign/request-otp` (Auth token — kiểm tra người dùng nằm trong `signers` của `doc`, trả mã OTP 6 số cho phiên xác thực trên UI demo/LAN nội bộ + thông báo bảo mật)
   - `POST /api/sign/execute` (Auth token — verify OTP + quyền lượt + tính SHA-256 seal + cập nhật SQLite + liên thông `crm_contracts`/`hr_contracts` + phát SSE!)
   - `POST /api/sign/reject` (Auth token — verify đúng signer + lý do từ chối + phát SSE!)
   - `POST /api/sync/sign` (Auth token — lưu danh sách tạo mới/bình luận/hủy, chặn ghi đè trái phép hồ sơ đã `completed`!).

---

## 4. Ảnh hưởng chéo & Rollback
- **Không phá dữ liệu cũ**: `CrmContract` giữ nguyên interface hiện tại (`'Đã ký số & Hiệu lực' | 'Sắp hết hạn' | 'Chờ ký duyệt'`); `HrContract` chuyển `'Đang hiệu lực'` khi hoàn tất ký; nếu `signDocuments` trống trên DB cũ sẽ dùng seed mặc định.
- **Rollback**: Tắt phân hệ `'sign'` trong No-code hoặc revert commit Spec `004`; dữ liệu tách biệt hoàn toàn trong `system_kv['signDocuments']` & `system_kv['caConfig']`.
