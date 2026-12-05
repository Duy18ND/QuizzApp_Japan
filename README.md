# Nihongo – Web học tiếng Nhật JLPT N5–N3

Ứng dụng web học tiếng Nhật và luyện thi JLPT N5–N3 (mở rộng khung dữ liệu N2–N1), hỗ trợ lộ trình cá nhân, đồng bộ đa thiết bị và thông báo nhắc học nền qua Supabase.

Nihongo is a personal full-stack web and PWA application built for Vietnamese learners preparing for JLPT N5–N3, developed with AI-assisted workflows. It combines structured daily study roadmaps, Kanji stroke practice, a rule-based grammar exercise engine, JLPT mock tests, and an Admin CMS backed by Supabase PostgreSQL with Row-Level Security. The project is deployed statically to GitHub Pages with two-way multi-device synchronization and background Web Push reminders.

**Liên kết:** [Live Demo](https://duy18nd.github.io/QuizApp_Japan/) | [SRS](docs/SRS_Nihongo_App.md) | [Task](docs/Nihongo_Project_Management.xlsx)

## Tính năng chính

- **Lộ trình học theo nhịp ngày (`/roadmap`):** Chia giai đoạn học (Briefing, Lật thẻ, Nghe/Đọc, Chốt Màn 100%), tự co giãn số lượng từ, Kanji, ngữ pháp và số câu quiz theo mục tiêu 10–30 phút/ngày.
- **Luyện tập 5 kỹ năng & Mini-games:** Từ vựng (4 bộ giáo trình, Quiz, Flashcard), Ngữ pháp (động cơ sinh bài tập tự động & ôn câu sai), Kanji (`hanzi-writer` 3 chế độ viết nét), 6 Mini-games tính XP và Custom Studio.
- **Luyện đề JLPT (`/jlpt/:moduleId`):** 9 phân hệ gồm Chữ Hán, Từ vựng, Ngữ pháp, Hái sao, Đọc hiểu 3 độ dài (bật/tắt Furigana), Nghe hiểu đa giọng và Thi thử bấm giờ.
- **Dành cho gia sư (miễn phí):** Chia sẻ lộ trình kèm bài tự soạn bằng mã ngắn hoặc link; học viên bấm cập nhật để nhận bản mới mà vẫn giữ tiến độ; học viên đồng ý gửi thì gia sư xem được màn đã học, điểm quiz và câu sai.
- **Công cụ học tập:** Tra từ Nhật–Việt trực tiếp khi bôi đen/chạm văn bản (`Intl.Segmenter`) và xuất tài liệu in PDF A4 cho Từ vựng, Ngữ pháp, Kanji.
- **Xác thực & Đồng bộ đa thiết bị:** Bắt buộc đăng nhập (Email băm PBKDF2-SHA256 hoặc Google OAuth) để học và làm bài; tự gộp tiến độ giữa các thiết bị, nhắc học qua Web Push (VAPID) và lịch `.ics`.
- **Admin CMS & Đánh giá cộng đồng (`/admin`):** Phân quyền 3 cấp (`USER`, `ADMIN`, `SUPER_ADMIN`) trên PostgreSQL RLS, quản trị 5 bảng học liệu, `audit_logs`, thống kê số người đăng nhập và lượt vào web.

## Công nghệ sử dụng

| Công nghệ | Dùng để làm gì |
| :--- | :--- |
| React 19, TypeScript 6, Vite 8 | Xây dựng giao diện SPA, lazy-load 35 trang và tách chunk dữ liệu |
| Tailwind CSS v4 | Hệ thống semantic tokens Light/Dark theme (`DESIGN.md`) |
| Redux Toolkit, React Router v7 | Quản lý 6 state slices và điều hướng `HashRouter` cho static host |
| Supabase (PostgreSQL, Auth, RLS, Edge Functions) | Lưu trữ 16 bảng dữ liệu bảo mật RLS, xác thực OAuth/Email, gửi Web Push |
| `hanzi-writer`, Web Speech API, `Intl.Segmenter` | Luyện viết nét Kanji, phát âm hội thoại TTS và tách từ tra cứu tại client |
| PWA Service Worker, `web-push`, GitHub Actions | Nhận thông báo nền khi đóng app và tự động deploy lên GitHub Pages |

## Kiến trúc hệ thống

```mermaid
flowchart LR
    Client["React 19 SPA + PWA\n(HashRouter · Redux · sw.js)"] -->|"Email PBKDF2 / Google OAuth"| Auth["Supabase Auth"]
    Client -->|"PostgREST + JWT (RLS)"| DB["PostgreSQL (16 bảng)"]
    Client -->|"RPC: record_site_visit / stats"| DB
    Client -->|"Self-test Push + Heartbeat"| Edge["Deno Edge Function\nsend-study-reminders"]
    Cron["External Cron\n(x-cron-secret)"] -->|"POST định kỳ"| Edge
    Edge -->|"VAPID Web Push"| Client
```

## Điểm kỹ thuật đáng chú ý

- **Vấn đề 1 — Xử lý Google OAuth trên `HashRouter` và In-App WebView:** GitHub Pages dùng `HashRouter` (`#/`) nên callback `#access_token=...` dễ gây lỗi 404, đồng thời Google chặn đăng nhập trong WebView (Zalo, Messenger, TikTok). **Cách giải quyết:** Tách fragment token trước khi router mount, lưu route đích vào `sessionStorage` để điều hướng lại sau đăng nhập và phát hiện WebView để hướng dẫn mở trình duyệt ngoài. **File:** `client/src/services/supabaseClient.ts`, `client/src/components/auth/ProtectedRoute.tsx`, `client/src/App.tsx`.
- **Vấn đề 2 — Đồng bộ đa thiết bị và cô lập phiên học:** Dễ xảy ra ghi đè tiến độ giữa PC và điện thoại, rò rỉ dữ liệu `localStorage` khi đổi tài khoản, hoặc xung đột giọng đọc TTS giữa các hệ điều hành. **Cách giải quyết:** Xóa cache cục bộ khi đăng xuất/đổi user; gộp tiến độ bằng cách hợp tập từ gắn sao, lấy `max(wrong_count)` và tách riêng cấu hình giọng đọc theo từng máy. **File:** `client/src/services/sessionScope.ts`, `client/src/services/deviceSyncService.ts`, `client/src/services/deviceSyncMerge.ts`.
- **Vấn đề 3 — Gửi Web Push khi đóng PWA trên iOS và tối ưu gói Font:** iOS ngắt HTTP request ngay khi người dùng vuốt tắt app trong lúc thử thông báo, còn `@fontsource/noto-sans-jp` mặc định nhân đôi dung lượng build với định dạng `.woff` cũ. **Cách giải quyết:** Edge Function dùng `EdgeRuntime.waitUntil()` để gửi push nền và dừng nhắc dựa trên `last_app_open_at`; Vite plugin loại bỏ `.woff` chỉ giữ `.woff2`. **File:** `supabase/functions/send-study-reminders/index.ts`, `client/vite.config.ts`.

## Quy trình làm việc

Dự án thực hiện theo quy trình cá nhân có tài liệu và công cụ kiểm chứng trong repo:
`Đặc tả SRS (docs/SRS_Nihongo_App.md)` -> `Chia task WBS & Test Cases (docs/Nihongo_Project_Management.xlsx)` -> `Sinh dữ liệu & hỗ trợ code với AI (docs/prompts/generate_quiz_data.txt)` -> `Kiểm tra tĩnh (oxlint, tsc -b) & Tự kiểm thử CRUD (AdminMigrationTester)` -> `Deploy tự động (GitHub Actions -> GitHub Pages)`.
*Lưu ý: Chưa có quy trình code review độc lập bởi người thứ hai và chưa có test runner tự động trong CI.*

## Quản lý task

Nguồn: `docs/Nihongo_Project_Management.xlsx` (sheet `02_WBS_Ke_Hoach` — 36 hạng mục, trạng thái 100% Hoàn thành):

| Nhóm việc | Số task | Hoàn thành | Đang làm |
| :--- | :---: | :---: | :---: |
| GĐ 1–2: Kiến trúc, CSDL & Auth | 8 | 8 | 0 |
| GĐ 3–4: Học liệu cốt lõi & Lộ trình | 10 | 10 | 0 |
| GĐ 5–6: Luyện đề JLPT, Mini-games & Tiện ích | 9 | 9 | 0 |
| GĐ 7–8: Đồng bộ PWA Push, Admin CMS, QA & Deploy | 9 | 9 | 0 |

**Task tiêu biểu:**
- `1.2` Thiết kế kiến trúc Redux Toolkit (6 slices) & HashRouter SPA — `Hoàn thành`
- `2.1` Thiết kế Schema PostgreSQL, Index & Trigger bảo mật RLS — `Hoàn thành`
- `3.5` Xây dựng thư viện 185 mẫu Ngữ pháp & Grammar Engine động — `Hoàn thành`
- `4.2` Xây dựng Phiên học Mokumoku 6 chế độ & Boss Stage — `Hoàn thành`
- `5.4` Xây dựng chế độ Thi thử Toàn bộ (Full Test có bấm giờ) — `Hoàn thành`
- `6.1` Phát triển 6 Mini-games Arcade + Hệ thống XP & Đai võ đạo — `Hoàn thành`
- `7.3` Cấu hình PWA Manifest, Service Worker & Edge Function Push — `Hoàn thành`
- `8.1` Xây dựng Admin CMS 5 bảng học liệu + Batch Import/Export — `Hoàn thành`

**Lỗi tồn đọng & việc còn lại:** Còn 2 cảnh báo `oxlint` (`react(purity)` với `Date.now()` trong `client/src/components/jlpt/JlptReadingView.tsx`); cần chạy thủ công các file trong `supabase/migrations_manual/` trên Supabase SQL Editor; dữ liệu cấp độ N2–N1 mới có khung Unit và 47 chữ Kanji.

## Chạy local

**Yêu cầu:** Node.js 22+, npm và trình duyệt hiện đại. **Không cần GPU** — ứng dụng chạy thuần trên CPU/trình duyệt (bộ sinh câu hỏi ngữ pháp dùng rule-based, không chạy mô hình AI cục bộ).

1. Tạo `client/.env` từ `client/.env.example` (chỉ dùng khóa public phía client, không đưa `SUPABASE_SERVICE_ROLE_KEY` hay `VAPID_PRIVATE_KEY` vào frontend):
   - `VITE_SUPABASE_URL`: URL dự án Supabase.
   - `VITE_SUPABASE_ANON_KEY`: Public/Anon key của Supabase.
   - `VITE_VAPID_PUBLIC_KEY`: Khóa công khai VAPID cho Web Push (tùy chọn).
   *(Lưu ý: nếu chưa cấu hình Supabase hoặc chưa chạy `supabase/schema.sql`, chạy local chỉ xem được Trang chủ vì các trang học/làm bài yêu cầu đăng nhập.)*

2. Cài đặt và khởi chạy dev server (mở `http://localhost:5173/QuizApp_Japan/`):

```bash
cd client
npm install
npm run dev
```

**Database:** dự án Supabase mới chạy `supabase/schema.sql`. Dự án đã có sẵn thì chạy thêm trong SQL Editor, đúng thứ tự: `supabase/migrations_manual/add_shared_roadmaps.sql` rồi `add_roadmap_members.sql`. Chưa chạy hai file này thì app vẫn chia sẻ bằng mã dài và ẩn phần gửi tiến độ cho gia sư.

## Kiểm thử và deploy

- **Kiểm tra mã nguồn:** `npm run lint` (Oxlint) và `npm run build` (`tsc -b && vite build`) trong thư mục `client/`. Kiểm thử CRUD 5 bảng học liệu trực tiếp bằng công cụ `AdminMigrationTester` trong `/admin`.
- **Deploy:** Workflow `.github/workflows/deploy.yml` tự động build `client/` bằng Node.js 22 và đẩy `client/dist/` lên GitHub Pages khi push vào nhánh `main`. Cần thiết lập GitHub Actions Secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`); nếu sử dụng tính năng nhắc học định kỳ qua Edge Function `send-study-reminders`, cần cấu hình thêm dịch vụ Cron ngoài gọi endpoint kèm header `x-cron-secret`.

## Hạn chế hiện tại và hướng phát triển

- **Hạn chế:** Chưa có bộ kiểm thử tự động (Vitest / Playwright E2E) chạy trong CI; tính năng học và làm bài yêu cầu đăng nhập khi có cấu hình Supabase; nội dung N2–N1 chưa đầy đủ; Audio nghe hiểu dùng Web Speech API nên phụ thuộc giọng đọc có sẵn trên thiết bị.
- **Hướng phát triển:** Bổ sung unit test cho `grammarEngine` và E2E test cho luồng đăng nhập/làm bài; hoàn thiện học liệu N2–N1; xử lý 2 cảnh báo `oxlint` ở `JlptReadingView.tsx` và thu âm/chuẩn hóa audio tĩnh cho các bài Nghe hiểu.
