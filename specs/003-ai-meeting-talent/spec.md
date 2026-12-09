# Spec `003`: Tích hợp AI Agent — `1AI Meeting` & `1AI Talent`

- **Mã Spec**: `003-ai-meeting-talent`
- **Trạng thái**: `Shipped (Hoàn tất 2026-12-07)`
- **Ngày tạo**: `2026-12-07`
- **Người yêu cầu (PO)**: `Ban Điều hành / Chủ sở hữu 1Tech Workplace`
- **Tham chiếu**:
  - `1OFFICE NEXT | RA MẮT AI AGENT - 1AI Meeting` (`https://www.youtube.com/watch?v=RoFfysFeLI0`)
  - `1OFFICE NEXT | RA MẮT AI AGENT - 1AI Talent` (`https://www.youtube.com/watch?v=15reGXKc4FA&t=8s`)

---

## 1. Bối cảnh & Mục tiêu Nghiệp vụ

### Hiện trạng Codebase (`2026-12-07`)
1. **Quản lý Công việc (`1Work` — `src/components/work/WorkWorkspace.tsx`)**: Hiện có 6 tab (`tasks`, `projects`, `bpa`, `docs`, `assets`, `calendar`), chưa có không gian quản lý cuộc họp, ghi âm/gỡ băng tiếng Việt (`Speech-to-Text`), tóm tắt cuộc họp hay tự động chuyển Action Items thành công việc `1Work` (`createTask`).
2. **Tuyển dụng (`1HRM` — `src/components/hrm/HrmWorkspace.tsx` dòng 1192–1215)**: Tab `recruitment` hiện chỉ là bảng mockup 4 cột tĩnh (`items` hardcode trong JSX), chưa có dữ liệu JD thật, chưa có upload/sàng lọc CV qua `/api/upload`, chưa chấm điểm `% Match`, chưa có lịch phỏng vấn, email cá nhân hóa hay báo cáo phễu / *Time to Hire* / *Cost per Hire*.
3. **Hạ tầng AI & Lưu trữ**: Chưa có file `.env` hay API key LLM ngoài trong `server/*.mjs`. Hệ thống đang dùng SQLite WAL (`data/oneoffice.db`), cơ chế Upload tệp thật `POST /api/upload` (`<= 15 MB`) và Granular Sync + SSE (`server/index.mjs`, `server/db.mjs`).

### Mục tiêu Tích hợp
1. **1AI Meeting (Trợ lý Họp thông minh)**:
   - Ghi lại biên bản họp qua **Speech-to-Text tiếng Việt** (microphone trình duyệt), dán văn bản hoặc đính kèm tệp âm thanh/tài liệu qua `/api/upload`.
   - **Phân tách người nói (Speaker Diarization)** gắn với nhân sự trong danh bạ hoặc khách mời ngoài.
   - **Tóm tắt AI & Trích xuất Action Items**: sinh tóm tắt điều hành, quyết định quan trọng và danh sách việc cần làm (người phụ trách, hạn chót, ưu tiên).
   - **Giao việc 1-click sang `1Work`**: tạo trực tiếp công việc thật vào `1Work` (`tasks`) kèm liên kết ngược về biên bản họp.
   - **Phân tích chất lượng cuộc họp**: theo dõi thời lượng, mức độ tham gia, số quyết định và tỷ lệ hoàn thành Action Items hậu cuộc họp.
2. **1AI Talent (Trợ lý Tuyển dụng thông minh trong `1HRM`)**:
   - **Tạo JD bằng AI**: sinh Mô tả Công việc chuẩn hóa từ tên vị trí, phòng ban, cấp bậc, kỹ năng và ngân sách.
   - **Sàng lọc & Chấm điểm CV**: tải tệp CV thật lên `/api/upload` hoặc dán nội dung CV -> AI phân tích đối chiếu JD, trả về **`% Match` (0–100%)**, **Điểm mạnh**, **Kỹ năng còn thiếu** và **Xếp hạng ứng viên**.
   - **Lịch phỏng vấn, Email cá nhân hóa & Tóm tắt phỏng vấn**: quản lý lịch hẹn phỏng vấn, sinh nhanh Email mời phỏng vấn / Thư mời nhận việc (Offer) / Thư từ chối cá nhân hóa, ghi và tóm tắt biên bản phỏng vấn.
   - **Bảng Kanban Pipeline & Tiếp nhận (Onboard)**: theo dõi ứng viên qua các vòng tuyển dụng lưu bền vững trong SQLite và hỗ trợ tiếp nhận vào danh bạ `1HRM`.
   - **Báo cáo Phân tích Tuyển dụng & Cảnh báo Rủi ro**: đo phễu chuyển đổi, *Time to Hire*, *Cost per Hire*, hiệu quả từng nguồn tuyển dụng và cảnh báo tin quá hạn / điểm nghẽn phỏng vấn.

### Phạm vi (In-scope / Out-of-scope)
- **Trong phạm vi**: Module độc lập `1AI Meeting` trên thanh điều hướng chính (kèm liên thông tạo việc sang `1Work`), nâng cấp toàn bộ tab Tuyển dụng thành `1AI Talent` (trong `1HRM`), lưu bền vững SQLite + Granular Sync + SSE, tùy chọn cấu hình AI Provider/Key an toàn trong `/admin` (theo phương án Hybrid), kiểm thử & tài liệu hóa.
- **Ngoài phạm vi**: Tích hợp tổng đài SIP/VoIP gọi điện thoại PSTN ra ngoài, gửi email SMTP thật ra Internet (Email cá nhân hóa hỗ trợ xem trước, sao chép 1-click và mở `mailto:` / lưu lịch sử liên hệ trong hệ thống), thanh toán phí tin đăng tự động tới TopCV/LinkedIn.

---

## 2. Quyết định Chính thức của PO (`2026-12-07`)

| Mã câu hỏi | Chủ đề | Quyết định chính thức của PO |
| :--- | :--- | :--- |
| `Q-01` | **Động cơ xử lý AI (AI Engine)** | ✅ **Đã chốt**: **Bắt buộc cấu hình Gemini hoặc OpenAI API Key** để kích hoạt các tác vụ phân tích/sinh nội dung AI (`1AI Meeting` & `1AI Talent`). Khóa API lưu bảo mật hoàn toàn phía server (`system_kv['aiConfig']` hoặc biến môi trường), không bao giờ gửi key thô về trình duyệt. IT Admin cấu hình và kiểm tra kết nối trực tiếp trong `/admin`. Khi chưa có API key, mọi endpoint AI trả mã lỗi `AI_KEY_REQUIRED` kèm hướng dẫn cấu hình; các thao tác quản lý thủ công (tạo cuộc họp, ghi chú/SpeechRecognition, tạo task thủ công, tạo JD, tải CV, quản lý Kanban, Onboard) vẫn hoạt động bình thường. |
| `Q-02` | **Vị trí hiển thị `1AI Meeting`** | ✅ **Đã chốt**: Tách thành **một module độc lập mới trên thanh menu chính** (`1AI Meeting` / `meeting`), được quản lý bật/tắt & phân quyền phòng ban giống các phân hệ khác, đồng thời liên thông tạo công việc trực tiếp sang `1Work`. |
| `Q-03` | **Cơ chế đẩy Action Items sang `1Work`** | ✅ **Đã chốt**: AI gợi ý danh sách Action Items để người dùng xem, chỉnh sửa (tên việc, người phụ trách, hạn chót, ưu tiên, dự án) rồi tích chọn bấm **Giao việc sang `1Work`**. |
| `Q-04` | **Phân quyền & Tự động Onboard trong `1AI Talent`** | ✅ **Đã chốt**: HR (`isHR`) và Quản lý có quyền tuyển dụng; khi chuyển ứng viên sang **`Nhận việc (Onboard)`**, mở modal xác nhận để **tạo hồ sơ nhân sự sang Danh bạ `1HRM`** (kiểm tra trùng email/mã NV). |

> **Chế độ Thực thi (`2026-12-07`)**: Sau khi chốt Cổng #1, PO xác nhận chạy trọn gói từ Thiết kế → Checklist → Test Case → Cài đặt → Kiểm tra chéo & Đóng gói trước khi báo cáo tổng kết.

---

## 3. Danh sách Yêu cầu Nguyên tử (`REQ-` dự kiến — sẽ khóa sau Cổng #1)

| Mã REQ | Phân hệ | Yêu cầu chi tiết (Kiểm chứng được Đạt / Không đạt) | Ưu tiên |
| :--- | :--- | :--- | :--- |
| `REQ-001` | `1AI Meeting` (Module độc lập, Ghi & Diarization) | Bổ sung phân hệ **`1AI Meeting`** làm module độc lập trên thanh điều hướng chính (`ModuleId = 'meeting'`, quản lý bật/tắt & bảo trì như các module khác trong `/admin`). Người dùng tạo cuộc họp (tiêu đề, thời gian, dự án liên kết, người tham gia từ danh bạ `employees`), ghi âm giọng nói tiếng Việt trực tiếp (`SpeechRecognition` `vi-VN` khi trình duyệt hỗ trợ, fallback thân thiện khi không hỗ trợ mic), dán/nhập transcript nhiều lượt phát biểu theo từng người nói (`speakerId` / `speakerName` + mốc thời gian) và đính kèm tệp audio/tài liệu qua `POST /api/upload`. | P0 |
| `REQ-002` | `1AI Meeting` (Tóm tắt & Action Items) | Hệ thống phân tích transcript để sinh **Tóm tắt điều hành**, **Các quyết định chính** và danh sách **Action Items** (tên công việc, người phụ trách suy luận theo danh bạ/lượt nói, hạn chót mặc định theo ngữ cảnh hoặc ngày địa phương, mức độ ưu tiên). Cho phép chỉnh sửa lại nội dung trước khi lưu. | P0 |
| `REQ-003` | `1AI Meeting` -> `1Work` | Người dùng đồng bộ các Action Items đã chọn thành công việc thật trong `1Work` (`WorkTask` gắn `meetingId` / thẻ liên kết); tránh tạo trùng lặp cùng một Action Item đã đẩy trước đó và hiển thị trạng thái hoàn thành thực tế của task ngay trong màn hình chi tiết cuộc họp. | P0 |
| `REQ-004` | `1AI Meeting` (Chất lượng họp) | Dashboard `1AI Meeting` thống kê **Phân tích chất lượng cuộc họp**: tổng số cuộc họp, tổng/trung bình thời lượng, số quyết định, tổng Action Items & tỷ lệ `% hoàn thành` liên thông trực tiếp từ trạng thái `WorkTask` trong `1Work`. | P1 |
| `REQ-005` | `1AI Talent` (JD & AI JD Generator) | HR/người có quyền tạo, chỉnh sửa, đóng/mở **Tin tuyển dụng (JD)** (tiêu đề, phòng ban, cấp bậc, số lượng cần tuyển, ngân sách chi phí, hạn tuyển, kỹ năng bắt buộc, kỹ năng ưu tiên); nút **Tạo JD bằng AI** tự sinh mô tả công việc, yêu cầu và quyền lợi chuẩn tiếng Việt theo đầu vào ngắn gọn. | P0 |
| `REQ-006` | `1AI Talent` (Sàng lọc & Chấm điểm CV) | Người dùng thêm ứng viên kèm tệp CV thật tải qua `POST /api/upload` (PDF/DOCX/TXT) hoặc nội dung CV text; AI phân tích & chấm **`% Match` (0–100%)** dựa trên đối chiếu kỹ năng bắt buộc, kỹ năng ưu tiên, kinh nghiệm với JD; hiển thị rõ kỹ năng đạt, kỹ năng thiếu và tự động xếp hạng ứng viên từ cao xuống thấp theo từng JD. | P0 |
| `REQ-007` | `1AI Talent` (Phỏng vấn & Email AI) | Quản lý toàn bộ vòng phỏng vấn cho ứng viên: đặt lịch phỏng vấn (ngày giờ, hình thức Online/Trực tiếp, người phỏng vấn), ghi chú/gỡ băng phỏng vấn và bấm AI tóm tắt đánh giá ứng viên; nút **Soạn Email AI** sinh email **Mời phỏng vấn**, **Thư mời nhận việc (Offer)** hoặc **Thư cảm ơn/Từ chối** cá nhân hóa theo tên ứng viên, vị trí, lịch hẹn và điểm mạnh. | P0 |
| `REQ-008` | `1AI Talent` (Kanban & Onboard) | Bảng Pipeline Tuyển dụng thay thế hoàn toàn dữ liệu tĩnh trước đây bằng dữ liệu SQLite qua 5 trạng thái (`applied`, `interview`, `offer`, `onboarded`, `rejected`), hỗ trợ chuyển trạng thái, lọc theo JD/nguồn, ghi nhận lý do loại và hỗ trợ quy trình Onboard sang `1HRM` theo chốt `Q-04`. | P0 |
| `REQ-009` | `1AI Talent` (Analytics & Rủi ro) | Bảng **Phân tích Tuyển dụng & Cảnh báo Rủi ro** tính toán từ dữ liệu thật: biểu đồ phễu từng vòng, **Time to Hire** (ngày trung bình từ ứng tuyển đến nhận việc), **Cost per Hire** (tổng chi phí chiến dịch / số người tuyển được), tỷ trọng và tỷ lệ đạt theo **Nguồn tuyển dụng**, cùng danh sách **Cảnh báo rủi ro** (JD quá hạn hoặc sắp hết hạn chưa đủ người, ứng viên kẹt quá 7 ngày ở một vòng). | P1 |
| `REQ-010` | Lưu trữ SQLite, Đồng bộ & Bảo mật | Toàn bộ dữ liệu `meetings`, `jobPostings`, `candidates`, cấu hình AI server-side được lưu bền vững tại `data/oneoffice.db` (`server/db.mjs`), đồng bộ tăng trưởng qua API riêng + SSE `db-updated`, ghi `audit_logs` cho thao tác quản trị, không lộ mật khẩu hay AI API key về client, dùng ngày giờ địa phương (`getLocalDateStr()`), giao diện tiếng Việt Pastel responsive. | P0 |

---

## 4. Phê duyệt Cổng #1 (PO)
- [x] PO trả lời các câu hỏi `Q-01` đến `Q-04` tại mục 2
- [x] PO phê duyệt danh sách yêu cầu `REQ-001` đến `REQ-010` và ủy quyền chạy trọn gói đến Bước 9
- **Ngày duyệt**: `2026-12-07` | **Người duyệt**: `PO (User)`
