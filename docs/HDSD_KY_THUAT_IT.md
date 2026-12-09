# TÀI LIỆU KỸ THUẬT & HƯỚNG DẪN VẬN HÀNH HỆ THỐNG 1OFFICE WORKPLACE
## DÀNH CHO QUẢN TRỊ VIÊN HỆ THỐNG & KỸ SƯ IT (IT SYSTEM ADMIN MANUAL)

> **Phiên bản tài liệu:** 2.4.0  
> **Ngày cập nhật:** 13/11/2026  
> **Trạng thái:** Triển khai chính thức (Production Ready)  
> **Môi trường hoạt động:** Web Responsive, Mobile Native (Android / iOS qua Capacitor), Progressive Web App (PWA)

---

## MỤC LỤC
1. [Tổng quan Kiến trúc Hệ thống (System Architecture)](#1-tổng-quan-kiến-trúc-hệ-thống)
2. [Cổng Dịch vụ, Môi trường & Topology Mạng](#2-cổng-dịch-vụ-môi-trường--topology-mạng)
3. [Cơ sở Dữ liệu SQLite & Cơ chế Đồng bộ Dữ liệu Bền vững](#3-cơ-sở-dữ-liệu-sqlite--cơ-chế-đồng-bộ-dữ-liệu-bền-vững)
4. [Hệ thống Quản trị IT Portal (/admin) & Ma trận Phân quyền](#4-hệ-thống-quản-trị-it-portal-admin--ma-trận-phân-quyền)
5. [Cơ chế Realtime 1Chat, Cuộc gọi VoIP/Video WebRTC & Media Relay](#5-cơ-chế-realtime-1chat-cuộc-gọi-voipvideo-webrtc--media-relay)
6. [Quy trình Build, Đóng gói APK Android & Triển khai Web](#6-quy-trình-build-đóng-gói-apk-android--triển-khai-web)
7. [Quy trình Sao lưu, Phục hồi Dữ liệu & Ứng cứu Sự cố (Disaster Recovery)](#7-quy-trình-sao-lưu-phục-hồi-dữ-liệu--ứng-cứu-sự-cố)
8. [Cẩm nang Xử lý Sự cố Kỹ thuật Thường gặp (IT Troubleshooting Runbook)](#8-cẩm-nang-xử-lý-sự-cố-kỹ-thuật-thường-gặp)

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG

1Office Workplace là nền tảng quản trị tổng thể doanh nghiệp (All-in-One Enterprise Platform) bao gồm các phân hệ: **Mạng xã hội nội bộ (1Social)**, **Nhắn tin & Hội thoại (1Chat)**, **Quản lý công việc & Quy trình (1Work / 1BPA)**, **Quản trị nguồn nhân lực (1HRM)**, **Khách hàng & Bán hàng (1CRM)**, **Báo cáo phân tích thông minh (BI)** và **Quản trị hệ thống (IT Admin Console)**.

### Sơ đồ Kiến trúc Tổng thể:
```mermaid
flowchart TD
    subgraph ClientLayer["Lớp Thiết bị Người dùng (Multi-Platform Clients)"]
        Browser["Trình duyệt Máy tính & Mobile (Chrome, Safari, Edge)"]
        AndroidApp["Ứng dụng Android Native (Capacitor WebView / APK)"]
        IOSApp["Ứng dụng iOS Native (Capacitor Xcode Project)"]
        PWA["PWA Client (Service Worker Caching & Push)"]
    end

    subgraph NetworkLayer["Lớp Mạng & Điều hướng (Network & Routing)"]
        CFTunnel["Cloudflare Tunnel (https://www.2office.dpdns.org)"]
    end

    subgraph ServerLayer["Lớp Dịch vụ Máy chủ (Node.js & Vite Service)"]
        ViteProd["Vite Preview Web Host (Port 5174 / 5173)<br/>SPA Static Bundle + Gzip"]
        NodeBackend["Node.js Backend & Realtime Engine (Port 3001)<br/>server/index.mjs"]
        SSEService["SSE Signaling Service<br/>/api/calls/stream"]
        WSRelay["WebSocket Media Relay Engine<br/>NAT Traversal / 4G Fallback"]
    end

    subgraph DataLayer["Lớp Lưu trữ Dữ liệu (Authoritative Persistence)"]
        SQLiteDB[("SQLite WAL Database<br/>data/oneoffice.db<br/>(22 Bảng Chuẩn hóa)")]
    end

    Browser --> CFTunnel
    AndroidApp --> CFTunnel
    IOSApp --> CFTunnel
    PWA --> CFTunnel

    CFTunnel --> ViteProd
    ViteProd -.->|Proxy /api| NodeBackend
    Browser -.->|Direct API calls /api| NodeBackend
    AndroidApp -.->|Direct API calls /api| NodeBackend

    NodeBackend --> SSEService
    NodeBackend --> WSRelay
    NodeBackend --> SQLiteDB
```

### Công nghệ Lõi:
* **Frontend Web:** React 19.0, TypeScript 5.7, Tailwind CSS v4, Lucide React Icons, Vite 6.
* **Mobile Native Wrapper:** Capacitor 8.6 (@capacitor/android, @capacitor/ios, @capacitor/core).
* **Backend Runtime:** Node.js v20+ / v24 (Native ESM, zero nặng phụ thuộc ngoài).
* **Database Engine:** SQLite embedded thông qua module chuẩn `node:sqlite` (`DatabaseSync`), tối ưu chế độ Write-Ahead Logging (`PRAGMA journal_mode = WAL;`) và `PRAGMA synchronous = NORMAL;`.
* **Realtime Communication:** Server-Sent Events (SSE) cho Signaling / Data push, WebSocket Media Relay tự phát triển cho luồng thoại/video vượt tường lửa NAT/4G, WebRTC P2P ICE/STUN.

---

## 2. CỔNG DỊCH VỤ, MÔI TRƯỜNG & TOPOLOGY MẠNG

### 2.1. Danh mục Cổng dịch vụ (Port Mapping)

| Cổng (Port) | Tiến trình (Process) | Lệnh khởi chạy | Mục đích sử dụng |
|:---:|:---|:---|:---|
| **3001** | `server/index.mjs` | `npm run server` | **Backend Core & Database Engine**: Authoritative REST API, SSE stream, WebSocket relay, APK static download. |
| **5174** | `vite preview` | `npm run preview -- --port 5174` | **Production Web Host**: Host thư mục `dist/` phục vụ Cloudflare Tunnel kết nối ra Internet. |
| **5173** | `vite preview` | `npm run preview -- --port 5173` | **Secondary / Dev Host**: Phục vụ kiểm thử nội bộ hoặc phát triển tính năng mới. |

### 2.2. Cấu hình Cloudflare Tunnel
* **Tên miền công khai:** `https://www.2office.dpdns.org`
* **Mục tiêu chuyển tiếp (Ingress):** `http://localhost:5174`
* **Proxy API:** Trong `vite.config.ts`, các request bắt đầu bằng `/api` và tệp `.apk` được tự động reverse proxy ngầm sang `http://localhost:3001`. Vì vậy người dùng Internet truy cập một domain duy nhất `https://www.2office.dpdns.org` cho toàn bộ giao diện và API.

### 2.3. Danh mục API Endpoints cốt lõi

| Phương thức | Endpoint | Mô tả chức năng |
|:---:|:---|:---|
| `GET` | `/api/health` | Kiểm tra tình trạng sức khỏe server và thông số kết nối DB. |
| `GET` | `/api/db/stats` | Trả về thông số SQLite: dung lượng file (KB), tổng số dòng, chi tiết số dòng từng bảng. |
| `GET` | `/api/db/table/:name` | Cho phép IT Admin xem trực tiếp dữ liệu (JSON) của bất kỳ bảng nào trong 22 bảng. |
| `GET` | `/api/state` | Lấy toàn bộ trạng thái hệ thống từ SQLite để đồng bộ cho Client. |
| `POST/PUT` | `/api/state` | Ghi đè trạng thái cập nhật vào SQLite và phát tín hiệu `db-updated` qua SSE cho các client khác. |
| `POST` | `/api/auth/login` | Xác thực đăng nhập nhân viên độc lập phía máy chủ. |
| `GET` | `/api/calls/stream?userId=:id` | Kết nối Server-Sent Events (SSE) để nhận thông báo cuộc gọi, chat và tín hiệu cập nhật DB realtime. |
| `POST` | `/api/calls/signal` | Gửi tín hiệu gọi (offer, answer, ice-candidate, cancel, reject, chat-message). |
| `GET` | `/1Office-Workplace.apk` | Tải trực tiếp file cài đặt APK cho thiết bị Android. |

---

## 3. CƠ SỞ DỮ LIỆU SQLITE & CƠ CHẾ ĐỒNG BỘ DỮ LIỆU BỀN VỮNG

### 3.1. Cấu trúc Tệp & Thư mục Dữ liệu
* **Tệp cơ sở dữ liệu chính:** `data/oneoffice.db`
* **Tệp bộ nhớ đệm WAL:** `data/oneoffice.db-wal` (chứa các transaction ghi tốc độ cao)
* **Tệp bộ nhớ chia sẻ:** `data/oneoffice.db-shm` (index chia sẻ bộ nhớ cho WAL)

### 3.2. Danh mục 22 Bảng chuẩn hóa trong SQLite
Hệ thống sử dụng mô hình lưu trữ Hybrid: vừa có các cột quan hệ (Primary Key, Code, Foreign Key, Status) được đánh Index để truy vấn nhanh, vừa lưu trường `data_json` chứa đầy đủ thuộc tính thực thể.

1. `employees`: Danh sách nhân sự, chức vụ, mật khẩu mã hóa/bảo mật, trạng thái khóa tài khoản.
2. `department_permissions`: Ma trận phân quyền theo từng phòng ban.
3. `posts`: Bài viết Mạng nội bộ, thông báo chính thức, đính kèm, hashtag.
4. `groups`: Các nhóm thảo luận, câu lạc bộ, chế độ riêng tư/công khai.
5. `chat_channels`: Kênh chat 1-1, kênh phòng ban, nhóm dự án.
6. `chat_messages`: Nội dung tin nhắn, file, reaction, trạng thái ghim.
7. `call_history`: Nhật ký cuộc gọi thoại / video, thời lượng, trạng thái.
8. `work_projects`: Danh sách dự án, phòng ban phụ trách, tiến độ tổng.
9. `work_tasks`: Danh sách công việc, Kanban stage, hạn hoàn thành, người thực hiện.
10. `approval_workflows`: Đơn từ quy trình 1BPA (nghỉ phép, công tác, tạm ứng...).
11. `attendance_records`: Dữ liệu chấm công hàng ngày, giờ check-in/out, GPS/Wifi.
12. `hr_contracts`: Danh sách hợp đồng lao động nhân sự.
13. `company_assets`: Quản lý tài sản công ty, thiết bị bàn giao cho nhân sự.
14. `company_documents`: Kho văn bản, quy định, biểu mẫu nội bộ.
15. `crm_deals`: Cơ hội bán hàng, phễu chuyển đổi kinh doanh.
16. `crm_customers`: Danh bạ khách hàng doanh nghiệp và cá nhân.
17. `crm_contracts`: Hợp đồng thương mại kinh doanh và công nợ.
18. `warehouse_items`: Danh mục tồn kho sản phẩm, vật tư.
19. `finance_transactions`: Sổ quỹ thu chi và dòng tiền doanh nghiệp.
20. `smart_alert_rules`: Cấu hình quy tắc cảnh báo tự động thông minh.
21. `notifications`: Thông báo cá nhân hóa gửi tới từng nhân sự.
22. `audit_logs`: Nhật ký kiểm toán an ninh ghi lại toàn bộ thao tác nhạy cảm của Admin và Người dùng.

### 3.3. Cơ chế Chống Mất Dữ liệu khi Xóa Cookie / Trình duyệt
* **Nguyên nhân gốc rễ đã xử lý:** Trước đây khi người dùng chọn "Xóa dữ liệu duyệt web / Clear cookies and site data", `localStorage` và `sessionStorage` bị xóa sạch. Nếu ứng dụng coi rỗng là "chưa khởi tạo" sẽ tải dữ liệu mẫu (seed data) và ghi đè làm mất dữ liệu cũ trên server.
* **Giải pháp Bền vững hiện tại (Authoritative DB):**
  1. Khi tải trang, `AppContext.tsx` **luôn luôn thực hiện gọi `GET /api/state`** để kéo dữ liệu chuẩn từ SQLite server về bộ nhớ Client.
  2. Bất kỳ thao tác thêm/sửa/xóa nào ở client đều thực hiện HTTP PUT lên `/api/state` để lưu tức thì vào SQLite.
  3. Server phát event SSE `db-updated`, các tab trình duyệt khác hoặc thiết bị mobile khác đang mở sẽ tự động refresh đồng bộ tức thì mà không cần reload trang.

---

## 4. HỆ THỐNG QUẢN TRỊ IT PORTAL (/ADMIN) & MA TRẬN PHÂN QUYỀN

### 4.1. Thông tin Đăng nhập IT Admin Console
* **Đường dẫn truy cập:** `https://www.2office.dpdns.org/admin` (hoặc `http://localhost:5174/admin`)
* **Tài khoản mặc định:** `ADMIN`
* **Mật khẩu mặc định:** `Admin123`
* **Cơ chế xác thực:** Session Token độc lập `sessionStorage.setItem('oneoffice_it_admin_authed', '1')`. Mọi lượt đăng nhập thành công hay thất bại đều bị ghi vết vào bảng `audit_logs` mức độ `CRITICAL` hoặc `INFO`.

### 4.2. Chi tiết 7 Phân khu Chức năng trong IT Admin Portal

```
┌────────────────────────────────────────────────────────────────────────┐
│                   BẢNG ĐIỀU KHIỂN IT ADMIN CONSOLE                     │
├──────────────┬──────────────┬──────────────┬─────────────┬─────────────┤
│ 1. Tổng quan │ 2. Nhân sự   │ 3. Phòng ban │ 4. Kiểm duyệt│ 5. Bảo mật │
│ (Overview)   │ (Users)      │ (Departments)│ (Moderation)│ (Security)  │
├──────────────┴──────────────┴──────────────┴─────────────┴─────────────┤
│ 6. Cơ sở dữ liệu (SQLite Inspector)        │ 7. Nhật ký (Audit Logs)   │
└────────────────────────────────────────────────────────────────────────┘
```

#### 1. Tổng quan Hệ thống (Overview):
* Giám sát tài nguyên: Số người dùng hoạt động, tổng dung lượng file SQLite, số lượng bảng.
* Công tắc Bật/Tắt phân hệ toàn công ty: Cho phép IT đóng băng tạm thời các phân hệ như CRM, HRM, No-code khi cần nâng cấp.

#### 2. Quản lý Nhân sự (Users Management):
* **Cấp tài khoản mới:** Nhập Mã nhân viên (Code), Họ tên, Chức vụ, Phòng ban, Chi nhánh, Email, Mật khẩu khởi tạo.
* **Đổi mật khẩu trực tiếp:** IT Admin có quyền xem mật khẩu hiện tại (nhấp icon con mắt) hoặc gõ mật khẩu mới để đổi ngay tức thì mà không cần xác nhận qua email.
* **Khóa tài khoản (Lock/Unlock):** Vô hiệu hóa tài khoản nhân sự nghỉ việc hoặc vi phạm kỷ luật. Tài khoản bị khóa sẽ lập tức bị đá văng khỏi phiên làm việc và không thể đăng nhập lại.
* **Xóa tài khoản vĩnh viễn (Revoke):** Xóa triệt để khỏi SQLite.

#### 3. Ma trận Phân quyền Phòng ban (Departments & Access Matrix):
* Cấu hình phân quyền chi tiết cho từng phòng ban:
  - `can_view_all`: Quyền xem toàn bộ dữ liệu công ty (thường cấp cho Ban Giám đốc).
  - `can_post_official`: Quyền đăng thông báo chính thức màu xanh nổi bật lên Mạng nội bộ (thường cấp cho HR và BGĐ).
  - `can_approve_workflow`: Quyền phê duyệt đơn từ, tài chính và quy trình làm việc.
  - `can_view_all_payroll`: Quyền xem bảng lương toàn bộ nhân sự (dành riêng cho Kế toán trưởng và HR Manager).
  - Danh sách phân hệ được phép truy cập (Social, Chat, Work, HRM, CRM, BI, NoCode).

#### 4. Kiểm duyệt Nội dung (Moderation):
* **Kiểm duyệt Mạng nội bộ:** Tìm kiếm bài viết, ghim bài lên đầu bảng tin, hoặc xóa bài viết vi phạm chuẩn mực doanh nghiệp.
* **Kiểm duyệt 1Chat:** Tìm kiếm tin nhắn theo từ khóa, ghim thông điệp quan trọng của tổ chức vào kênh chung, xóa tin nhắn sai quy định.

#### 5. Chính sách Bảo mật Hệ thống (Security Policy):
* **Bắt buộc xác thực 2 lớp (2FA / OTP):** Yêu cầu mã bảo mật khi phát hiện đăng nhập từ thiết bị hoặc trình duyệt lạ.
* **Giới hạn IP văn phòng (IP Whitelist):** Khóa quyền truy cập từ mạng ngoài, chỉ cho phép dải IP VPN hoặc mạng nội bộ công ty.
* **Chế độ Bảo trì Hệ thống (Maintenance Mode):**
  > [!WARNING]
  > Khi bật Chế độ Bảo trì: Hệ thống sẽ từ chối tất cả nhân viên thông thường đăng nhập và hiển thị banner cảnh báo: *"Chế độ bảo trì IT đang bật: Chỉ tài khoản Quản trị IT mới có quyền đăng nhập"*. Chỉ tài khoản `ADMIN` mới có thể vào hệ thống để sửa lỗi và tắt chế độ này.
* **Độ dài mật khẩu tối thiểu:** Cấu hình 6 ký tự hoặc 8 ký tự (khuyến nghị).
* **Thời gian hết phiên tự động:** 15 phút, 30 phút, 60 phút hoặc 24 giờ.

#### 6. Thanh tra & Quản trị Cơ sở Dữ liệu (Database Inspector):
* Xem trực tiếp thống kê dung lượng file `oneoffice.db`, tổng số dòng (Rows count).
* Chọn xem dữ liệu thực tế dạng bảng của từng bảng trong 22 bảng SQLite.
* **Đồng bộ ngay (Sync Now):** Ép client và server đồng bộ trạng thái ngay lập tức.
* **Xuất bản sao lưu JSON (Full Backup Snapshot):** Tải về tệp JSON chứa toàn bộ dữ liệu của 22 bảng để lưu trữ an toàn.
* **Khôi phục từ bản sao lưu (Restore Backup):** Chọn file JSON sao lưu để đè lại toàn bộ hệ thống khi xảy ra sự cố dữ liệu.

#### 7. Nhật ký Kiểm toán An ninh (Security Audit Logs):
* Ghi lại chi tiết: Thời gian chính xác, Tác nhân (Actor), Thao tác (Action), Đối tượng (Target/Details), Mức độ cảnh báo (Info / Warning / Critical).
* Bộ lọc trực quan giúp IT rà soát dấu vết xâm nhập hoặc thay đổi trái phép.

---

## 5. CƠ CHẾ REALTIME 1CHAT, CUỘC GỌI VOIP/VIDEO WEBRTC & MEDIA RELAY

Hệ thống cung cấp giải pháp liên lạc thời gian thực không phụ thuộc vào dịch vụ đám mây bên thứ ba:

### 5.1. Luồng Tín hiệu (Signaling Protocol)
1. Khi nhân viên đăng nhập, trình duyệt tạo kết nối SSE lâu dài tới: `GET /api/calls/stream?userId={employeeId}`.
2. Server lưu trữ client vào cấu trúc bộ nhớ `sseClientsByUser: Map<string, Set<Response>>`.
3. Khi người dùng A thực hiện gọi B hoặc gửi tin nhắn, Client A gửi POST `/api/calls/signal`. Server xác định người nhận và đẩy dữ liệu tức thì qua kết nối SSE tương ứng.

### 5.2. Giải pháp Thoại & Video P2P và Vượt Tường lửa NAT/4G
* **WebRTC P2P:** Kết nối trực tiếp giữa hai trình duyệt/ứng dụng khi cùng mạng nội bộ hoặc STUN giải quyết được địa chỉ IP công khai.
* **WebSocket Media Relay Fallback:** 
  - Tại Việt Nam, nhiều nhà mạng di động 4G/5G (Viettel, Vinaphone, Mobifone) sử dụng CGNAT chặn các gói tin UDP P2P.
  - Server tích hợp module WebSocket Media Relay tại `server/index.mjs` (cổng 3001). Khi ICE P2P không thành công, client tự động chuyển sang gửi/nhận luồng media nhị phân qua WebSocket, server làm nhiệm vụ chuyển tiếp (Relay Room), đảm bảo 100% cuộc gọi kết nối thành công.

---

## 6. QUY TRÌNH BUILD, ĐÓNG GÓI APK ANDROID & TRIỂN KHAI WEB

### 6.1. Build Ứng dụng Web Production
```bash
# 1. Kiểm tra lỗi TypeScript và compile Vite
npm run build

# Kết quả: Tạo thư mục dist/ chứa toàn bộ bundle tối ưu hóa (js, css, assets)
```

### 6.2. Đồng bộ sang Nền tảng Di động Capacitor
```bash
# 2. Đồng bộ mã nguồn đã build sang thư mục native Android & iOS
npx cap sync
```

### 6.3. Đóng gói Ứng dụng Android (Build APK)
```bash
# 3. Sử dụng Gradle Wrapper để biên dịch file APK Release / Debug
cd android
./gradlew assembleDebug
# Hoặc trên Windows PowerShell:
.\gradlew.bat assembleDebug
```
* **Vị trí file APK sau khi build:**
  - `android/app/build/outputs/apk/debug/app-debug.apk`
  - Tự động sao chép sang: `1Office-Workplace-Release.apk`, `public/1Office-Workplace.apk` và `dist/1Office-Workplace.apk`.
* **Link tải trực tiếp cho người dùng:** `https://www.2office.dpdns.org/1Office-Workplace.apk`

### 6.4. Các Lưu ý Cấu hình Mobile Quan trọng
* **Tránh lỗi bàn phím ảo che mất nút Đăng nhập trên Android:**
  Trong `index.html`, thẻ viewport phải có:
  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content" />
  ```
  Thuộc tính `interactive-widget=resizes-content` đảm bảo WebView tự động co chiều cao khi bàn phím ảo (Gboard, Laban Key) xuất hiện, giúp người dùng cuộn đến ô Mật khẩu và nút Đăng nhập.
* **Cấu hình Quyền Native Android (`android/app/src/main/AndroidManifest.xml`):**
  - Camera (`android.permission.CAMERA`)
  - Microphone (`android.permission.RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`)
  - Internet (`android.permission.INTERNET`, `ACCESS_NETWORK_STATE`)

---

## 7. QUY TRÌNH SAO LƯU, PHỤC HỒI DỮ LIỆU & ỨNG CỨU SỰ CỐ

### 7.1. Kế hoạch Sao lưu Định kỳ (Backup Policy)
1. **Sao lưu Tệp SQLite Tự động (Hàng ngày lúc 00:00):**
   Tạo script sao lưu file `data/oneoffice.db` bằng lệnh SQLite checkpoint:
   ```bash
   # Tạo bản sao lưu an toàn khi WAL đang chạy
   sqlite3 data/oneoffice.db ".backup 'data/backups/oneoffice_backup_$(date +%Y%m%d).db'"
   ```
2. **Sao lưu Dữ liệu Logic (JSON Snapshot):**
   Truy cập `/admin` -> Tab **Cơ sở dữ liệu** -> Nhấp nút **"Xuất sao lưu JSON"**. Lưu file `.json` vào kho lưu trữ bảo mật của IT.

### 7.2. Quy trình Phục hồi Khẩn cấp (Disaster Recovery)
* **Trường hợp 1: Phục hồi bằng tệp JSON Snapshot:**
  Vào `/admin` -> Tab **Cơ sở dữ liệu** -> Nhấp **"Chọn tệp khôi phục"** -> Chọn file JSON đã xuất trước đó. Toàn bộ 22 bảng sẽ được khôi phục nguyên vẹn và kích hoạt đồng bộ toàn bộ người dùng.
* **Trường hợp 2: Phục hồi bằng tệp vật lý `.db`:**
  1. Dừng tiến trình Node.js server (`Stop process port 3001`).
  2. Xóa các tệp phụ nếu có: `data/oneoffice.db-wal`, `data/oneoffice.db-shm`.
  3. Ghi đè file backup vào `data/oneoffice.db`.
  4. Khởi động lại server: `npm run server`.

---

## 8. CẨM NANG XỬ LÝ SỰ CỐ KỸ THUẬT THƯỜNG GẶP (IT TROUBLESHOOTING)

### 8.1. Người dùng báo mất dữ liệu sau khi xóa Cookie trình duyệt
* **Hiện tượng:** Sau khi bấm xóa lịch sử duyệt web hoặc xóa cookie, nhân viên thấy giao diện quay về dữ liệu mặc định.
* **Khắc phục:** Hệ thống hiện tại đã khắc phục triệt để. Khi xóa cookie, client chỉ bị đưa về trạng thái đăng xuất. Ngay khi đăng nhập lại, hàm `initDb()` trong `AppContext.tsx` sẽ tự động kéo 107 records thực từ `GET /api/state`. Dữ liệu gốc trên SQLite server không bao giờ bị ảnh hưởng.

### 8.2. Hệ thống bị kẹt ở "Chế độ Bảo trì" (Maintenance Mode)
* **Hiện tượng:** Mọi nhân viên bị khóa ngoài, màn hình hiện cảnh báo màu vàng.
* **Cách giải phóng:**
  1. IT truy cập thẳng vào: `https://www.2office.dpdns.org/admin`.
  2. Đăng nhập bằng tài khoản `ADMIN` / `Admin123`.
  3. Vào Tab **Bảo mật (Security)** -> Gạt tắt công tắc **Chế độ Bảo trì Hệ thống (Maintenance Mode)**.
  4. Bấm **Lưu chính sách**. Mọi nhân viên sẽ lập tức đăng nhập lại bình thường.

### 8.3. Không tải được file APK từ điện thoại
* **Kiểm tra:**
  1. Xác nhận file `dist/1Office-Workplace.apk` hoặc `public/1Office-Workplace.apk` có dung lượng khoảng 12.5 MB.
  2. Kiểm tra header phản hồi: Header `Content-Type` phải là `application/vnd.android.package-archive`.
  3. Đảm bảo port 3001 đang chạy để xử lý request tải file nhị phân.

### 8.4. Lỗi Port 3001 hoặc Port 5174 bị chiếm dụng
* **Lệnh kiểm tra và giải phóng cổng trên Windows (PowerShell):**
  ```powershell
  # Tìm PID chiếm cổng 3001
  Get-NetTCPConnection -LocalPort 3001 -ErrorAction SilentlyContinue | Select-Object OwningProcess

  # Dừng tiến trình kẹt
  Stop-Process -Id <PID> -Force
  ```


---

## 9. VẬN HÀNH & BẢO MẬT AI AGENT (`1AI Meeting` & `1AI Talent`)

### 9.1. Cấu hình API Key Gemini / OpenAI tập trung
* Truy cập `/admin` -> tab **Bảo mật** -> khối **Cấu hình AI Agent Server-side**.
* Chọn nhà cung cấp (**Google Gemini** hoặc **OpenAI**), chọn Model (`gemini-2.5-flash`, `gpt-4o-mini`, ...), dán API Key, bấm **Kiểm tra kết nối AI** rồi bấm **Lưu cấu hình AI**.
* **Nguyên tắc bảo mật (`server/aiGateway.mjs` & `server/db.mjs`):**
  * API Key được lưu trong `system_kv['aiConfig']` của SQLite (hoặc biến môi trường `GEMINI_API_KEY` / `OPENAI_API_KEY`).
  * `/api/state`, `/api/admin/ai-config` và `/api/db/table/system_kv` **chỉ trả về khóa đã che (`maskedKey`)**, không bao giờ gửi khóa gốc về trình duyệt nhân viên.
  * Nếu chưa cấu hình API key, mọi API `/api/ai/*` trả về HTTP `400` kèm mã `AI_KEY_REQUIRED`.

### 9.2. Các Endpoint Đồng bộ & AI mới (Spec `003`)
* Quản trị AI (Admin Bearer Token): `GET /api/admin/ai-config`, `PUT /api/admin/ai-config`, `POST /api/admin/ai-config/test`.
* Phân hệ `1AI Meeting`: `POST /api/ai/meeting/analyze`, `POST /api/sync/meetings`.
* Phân hệ `1AI Talent` (yêu cầu quyền HR / Quản lý): `POST /api/ai/talent/generate-jd`, `POST /api/ai/talent/screen-cv`, `POST /api/ai/talent/draft-email`, `POST /api/ai/talent/summarize-interview`, `POST /api/sync/recruitment`.

---

## 10. VẬN HÀNH & BẢO MẬT KÝ SỐ `1Sign`

### 10.1. Kiến trúc Ký số & Niêm phong (`server/signEngine.mjs`)
* Hỗ trợ ký vẽ tay Canvas / tải ảnh chữ ký / tùy chọn Cloud CA (`VNPT SmartCA`, `Viettel MySign`, `BKAV CA`, `FPT CA` cấu hình tại `/admin` -> **Bảo mật** -> **Cấu hình Ký số Cloud CA**).
* Mỗi thao tác ký yêu cầu OTP 6 số dùng 1 lần (`POST /api/sign/request-otp`, hiệu lực 5 phút), kiểm tra đúng `signerId` & đúng lượt nếu là luồng `sequential`.
* Khi ký xong, backend tính `documentHash` (SHA-256) và `sealSignature` (HMAC-SHA256 dùng `SERVER_SECRET`), khóa không cho chỉnh sửa văn bản đã `completed` và đồng bộ tự động trạng thái hợp đồng `crm_contracts` / `hr_contracts` tương ứng.

### 10.2. API Endpoints `1Sign` (Spec `004`)
* Quản trị Cloud CA (Admin Bearer Token): `GET /api/admin/ca-config`, `PUT /api/admin/ca-config` (secret luôn được che trước khi gửi ra client).
* Nghiệp vụ Ký số (Session Token nhân viên): `POST /api/sync/sign`, `POST /api/sign/request-otp`, `POST /api/sign/execute`, `POST /api/sign/reject`.
