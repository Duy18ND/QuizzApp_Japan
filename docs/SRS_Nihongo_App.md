# ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## Hệ thống Học tiếng Nhật Toàn diện — Nihongo 問 (`Quizz_App_NiHon`)

| Thông tin tài liệu | Chi tiết |
| :--- | :--- |
| **Tên dự án** | **Nihongo 問** (`Quizz_App_NiHon` / QuizzApp Japan) |
| **Phiên bản tài liệu** | `v1.0` |
| **Ngày lập** | `01/12/2026` |
| **Chuẩn áp dụng** | ISO/IEC/IEEE 29148 & IEEE 830 |
| **Bản triển khai trực tuyến** | https://duy18nd.github.io/QuizApp_Japan/ |
| **Kiến trúc cốt lõi** | React 19 + TypeScript 6 + Vite 8 + Tailwind CSS v4 + Redux Toolkit + Supabase (PostgreSQL, Auth, RLS, Edge Functions) + PWA Web Push |
| **Tài liệu đi kèm** | [Nihongo_Project_Management.xlsx](./Nihongo_Project_Management.xlsx) · [DESIGN.md](../DESIGN.md) · [schema.sql](../supabase/schema.sql) |

---

## MỤC LỤC

1. [Giới thiệu chung (Introduction)](#1-giới-thiệu-chung-introduction)
2. [Mô tả tổng quan hệ thống (Overall Description)](#2-mô-tả-tổng-quan-hệ-thống-overall-description)
3. [Kiến trúc hệ thống & Công nghệ (System Architecture)](#3-kiến-trúc-hệ-thống--công-nghệ-system-architecture)
4. [Phân hệ Tác nhân & Phân quyền (Actors & RBAC)](#4-phân-hệ-tác-nhân--phân-quyền-actors--rbac)
5. [Đặc tả Yêu cầu Chức năng (Functional Requirements)](#5-đặc-tả-yêu-cầu-chức-năng-functional-requirements)
6. [Đặc tả Dữ liệu & Cơ sở dữ liệu (Data & Database Specification)](#6-đặc-tả-dữ-liệu--cơ-sở-dữ-liệu-data--database-specification)
7. [Yêu cầu Giao diện & Hệ thống Thiết kế (External Interface & UI/UX)](#7-yêu-cầu-giao-diện--hệ-thống-thiết-kế-external-interface--uiux)
8. [Đặc tả Yêu cầu Phi chức năng (Non-Functional Requirements)](#8-đặc-tả-yêu-cầu-phi-chức-năng-non-functional-requirements)
9. [Triển khai, Vận hành & Kiểm thử (Deployment & Verification)](#9-triển-khai-vận-hành--kiểm-thử-deployment--verification)

---

## 1. Giới thiệu chung (Introduction)

### 1.1 Mục đích tài liệu
Tài liệu Đặc tả Yêu cầu Phần mềm (SRS) này mô tả đầy đủ phạm vi, kiến trúc, luồng nghiệp vụ, yêu cầu chức năng (FR), yêu cầu phi chức năng (NFR), thiết kế cơ sở dữ liệu PostgreSQL/RLS và tiêu chuẩn giao diện của hệ thống **Nihongo 問** — ứng dụng web học tiếng Nhật luyện thi JLPT (trọng tâm **N5 – N3**, mở rộng khung dữ liệu tới **N2 – N1**). Tài liệu làm cơ sở thống nhất cho việc phát triển, kiểm thử (QA), vận hành, bảo trì và báo cáo dự án.

### 1.2 Phạm vi sản phẩm (Product Scope)
**Nihongo 問** là nền tảng học tiếng Nhật toàn diện theo mô hình **Offline-first PWA + Cloud Sync**, cho phép người học Việt Nam:
- Học có định hướng qua **Lộ trình học thông minh (`/roadmap`)** chia theo chặng (Stage) và phiên học tập trung (Mokumoku Session), hỗ trợ giáo trình chuẩn, lộ trình cá nhân hóa, nhập/xuất mã chia sẻ hoặc JSON AI.
- Luyện tập **6 kỹ năng cốt lõi**: Từ vựng (theo nhiều bộ giáo trình kinh điển), Ngữ pháp (kèm Grammar Engine sinh câu hỏi động), Kanji (tập viết nét bằng `hanzi-writer`), Flashcard, Đọc hiểu, Nghe hiểu.
- **Luyện đề JLPT chuyên sâu (9 modules)**: Chữ Hán, Từ vựng, Ngữ pháp, Hái sao (`★`), Đọc Đoản văn, Đọc Trung văn, Đọc Trường văn, Nghe hiểu (Mondai 1–4) và Thi thử Toàn bộ (Full Test có bấm giờ).
- Tăng hứng thú qua **6 Mini-games Arcade** (tích điểm XP, đai/cấp bậc, thử thách hằng ngày) và **Custom Studio** (tự tạo bài học từ vựng/ngữ pháp/Kanji/quiz cá nhân).
- Hỗ trợ **tra từ Nhật–Việt trực tiếp** trên mọi đoạn văn bản Nhật (bôi đen / di chuột / chạm), **xuất tài liệu PDF** (Từ vựng, Ngữ pháp, Kanji), **đồng bộ đa thiết bị** qua Supabase, **nhắc học nền qua Web Push (VAPID) + file lịch `.ics`**.
- Cung cấp hệ thống **Admin CMS 7 phân hệ** có phân quyền 3 cấp (`USER`, `ADMIN`, `SUPER_ADMIN`), đồng bộ dữ liệu hai chiều và Nhật ký kiểm toán (`audit_logs`).

### 1.3 Thuật ngữ & Từ viết tắt (Definitions & Acronyms)

| Thuật ngữ | Giải nghĩa |
| :--- | :--- |
| **JLPT** | Japanese-Language Proficiency Test — Kỳ thi năng lực tiếng Nhật (cấp độ N5 đến N1). |
| **PWA** | Progressive Web App — Ứng dụng web cài đặt được trên iOS/Android/Desktop, chạy Service Worker và nhận Web Push. |
| **RLS** | Row-Level Security — Cơ chế bảo mật mức dòng dữ liệu trên PostgreSQL/Supabase. |
| **RBAC** | Role-Based Access Control — Phân quyền theo vai trò (`USER`, `ADMIN`, `SUPER_ADMIN`). |
| **VAPID** | Voluntary Application Server Identification — Giao thức xác thực máy chủ gửi thông báo đẩy Web Push. |
| **SRS** | Software Requirements Specification — Đặc tả yêu cầu phần mềm. |
| **CMS** | Content Management System — Hệ thống quản trị nội dung học liệu. |
| **TTS** | Text-to-Speech — Tổng hợp giọng đọc tiếng Nhật (`Web Speech API` / `dialogueAudioEngine`). |
| **Furigana** | Chữ Hiragana chú âm hiển thị trên đầu chữ Kanji (`<ruby>`). |
| **Mondai ★** | Dạng bài sắp xếp 4 mảnh ghép câu và chọn vị trí có dấu sao trong đề thi JLPT. |

---

## 2. Mô tả tổng quan hệ thống (Overall Description)

### 2.1 Quy mô mã nguồn & Học liệu hiện tại (Verified Metrics)
Dựa trên kiểm tra trực tiếp mã nguồn `client/src` và gói dữ liệu `supabase/seed.json`:

| Chỉ số | Giá trị thực tế | Ghi chú |
| :--- | ---: | :--- |
| **Tổng số tệp mã nguồn (`client/src`)** | **257 tệp** | ~124.021 dòng code & dữ liệu (`73` components, `35` pages, `25` services, `75` data files, `19` utils, `8` Redux store files) |
| **Tổng số học phần (`units`)** | **97 học phần** | N5: 43 · N4: 28 · N3: 24 · N2: 1 · N1: 1 |
| **Tổng số từ vựng (`vocabularies`)** | **2.034 từ** | N5: 884 · N4: 560 · N3: 590 (phủ 4 bộ giáo trình: Minna no Nihongo, Shin Kanzen Master, Mimi kara Oboeru, Sou Matome) |
| **Tổng số chữ Hán (`kanjis`)** | **513 chữ** | N5: 112 · N4: 177 · N3: 177 · N2: 23 · N1: 24 |
| **Tổng số mẫu ngữ pháp (`grammar_rules`)** | **185 mẫu** | N5: 90 · N4: 48 · N3: 47 |
| **Tổng số câu hỏi JLPT (`jlpt_questions`)** | **470 câu** | N5: 161 · N4: 141 · N3: 168 (phủ 8 dạng bài + ghép thành Full Test) |
| **Số bảng PostgreSQL (Supabase)** | **16 bảng** | 1 bảng hồ sơ, 5 bảng học liệu, 3 bảng tiến độ/kiểm toán, 2 bảng nhắc học/Push, 2 bảng đánh giá cộng đồng, 1 bảng thống kê lượt vào web, 2 bảng chia sẻ lộ trình |
| **Số Edge Function** | **1 hàm Deno** | `send-study-reminders` (hỗ trợ self-test delay & cron sweep Web Push) |

### 2.2 Bối cảnh hệ thống & Phụ thuộc ngoài
- **Frontend SPA**: Triển khai tĩnh trên **GitHub Pages** (`HashRouter` để tương thích tuyệt đối với static hosting).
- **Backend-as-a-Service (BaaS)**: **Supabase** cung cấp PostgreSQL Database, GoTrue Authentication (Email/Password + Google OAuth), Row-Level Security, PostgreSQL RPC Functions và Deno Edge Functions.
- **Thư viện bên thứ ba**: `hanzi-writer` (dữ liệu & hoạt ảnh thứ tự nét Kanji), `lucide-react` (hệ thống icon), `@fontsource/noto-sans-jp` (font đa ngôn ngữ Nhật–Việt–Latin), `web-push` (gửi VAPID Web Push từ Edge Function).
- **Trình duyệt & API gốc**: Web Speech API (`speechSynthesis`), `Intl.Segmenter('ja')`, `localStorage`, Service Worker API, Push API, Notification API, `window.print()` (xuất PDF chuẩn A4).

### 2.3 Giả định & Ràng buộc (Assumptions & Constraints)
1. **Chế độ Offline / Không có Supabase**: Nếu biến môi trường `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` chưa được cấu hình, ứng dụng tự động chuyển sang chế độ `guest` / Local CMS mà không làm gián đoạn trải nghiệm học cơ bản.
2. **Bảo mật khóa phía Client**: Frontend chỉ sử dụng public key (`VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`). Tuyệt đối không lộ `SUPABASE_SERVICE_ROLE_KEY` hoặc `VAPID_PRIVATE_KEY` ở client.
3. **Trình duyệt nhúng (In-App WebView)**: Google OAuth chặn đăng nhập trong WebView của Zalo, Messenger, TikTok — hệ thống phát hiện và cảnh báo người dùng mở bằng Chrome/Safari.
4. **Web Push trên iOS**: Chỉ hoạt động từ iOS 16.4+ khi người dùng cài đặt PWA vào Màn hình chính ("Add to Home Screen").

---

## 3. Kiến trúc hệ thống & Công nghệ (System Architecture)

### 3.1 Sơ đồ Kiến trúc Tổng thể

```mermaid
flowchart TB
    subgraph Client["Client SPA + PWA (GitHub Pages)"]
        UI["React 19 + TypeScript 6 + Tailwind v4\n(35 Pages, 73 Components, DESIGN.md Tokens)"]
        State["State Layer\nRedux Toolkit (6 slices) + AuthContext + Hooks"]
        Engines["Domain Engines\nGrammarEngine · QuizGenerator · StageBriefingBuilder\nJapaneseLookup · DialogueAudioEngine · HanziWriter"]
        Storage["Local Storage & Sync Layer\nsessionScope · deviceSyncService · progressSyncService\ncurriculumStore (Static + Cloud Override)"]
        SW["Service Worker (sw.js)\nPWA Installability + Background Push + Click Routing"]
    end

    subgraph Cloud["Supabase Cloud Infrastructure"]
        Auth["Supabase Auth (GoTrue)\nEmail PBKDF2-SHA256 + Google OAuth"]
        DB["PostgreSQL 15+ (14 Tables + Strict RLS)\nTriggers: RBAC Guard, Profile Auto-Provision, Review Verify"]
        RPC["Security Definer RPCs\nrecord_site_visit · get_public_community_stats · get_admin_account_summary"]
        Edge["Deno Edge Function\nsend-study-reminders (VAPID Web Push)"]
    end

    Cron["External Cron Scheduler\n(x-cron-secret)"] -->|POST every N min| Edge
    UI --> State
    UI --> Engines
    State --> Storage
    Storage <-->|HTTPS / PostgREST + JWT| DB
    State <-->|OAuth / Auth API| Auth
    UI -->|RPC Calls| RPC
    UI -->|Self-test Push + Heartbeat| Edge
    Edge -->|VAPID Push Protocol| SW
    SW -->|System Notification| UI
```

### 3.2 Ngăn xếp công nghệ (Technology Stack)

| Tầng | Công nghệ | Phiên bản | Vai trò |
| :--- | :--- | :--- | :--- |
| **UI Framework** | React + React DOM | `19.2.8` | Xây dựng giao diện SPA, hỗ trợ lazy-loading từng trang |
| **Ngôn ngữ** | TypeScript | `~6.0.2` | Kiểm tra kiểu tĩnh toàn dự án (`tsc -b`) |
| **Build & Dev Tool** | Vite + `@vitejs/plugin-react` | `8.3.0` | Bundler tốc độ cao, tách chunk dữ liệu (`data-vocab`, `data-grammar`, `data-jlpt`) |
| **Styling** | Tailwind CSS v4 + `@tailwindcss/vite` | `4.3.3` | Semantic design tokens (`--color-*`), Dark/Light theme không dùng `dark:` |
| **Routing** | React Router DOM (`HashRouter`) | `7.18.3` | Điều hướng 28+ tuyến trang tương thích GitHub Pages |
| **State Management** | Redux Toolkit + React Redux | `2.12.0` / `9.3.0` | 6 slices: `auth`, `grammar`, `practice`, `grammarProgress`, `mistake`, `kanji` |
| **Backend / DB** | `@supabase/supabase-js` | `2.119.0` | Auth, PostgreSQL CRUD, RLS, RPC, Edge Functions |
| **Kanji Writing** | `hanzi-writer` | `3.7.3` | Mô phỏng thứ tự nét, tập tô (`trace`) và kiểm tra viết (`test`) |
| **Icons & Fonts** | `lucide-react` + `@fontsource/noto-sans-jp` | `1.45.0` / `5.3.0` | Biểu tượng đồng bộ & font hỗ trợ đầy đủ Kanji/Kana/Tiếng Việt |
| **Linting & CI/CD** | Oxlint + GitHub Actions | `1.81.0` | Kiểm tra chất lượng mã & tự động deploy lên GitHub Pages |

---

## 4. Phân hệ Tác nhân & Phân quyền (Actors & RBAC)

Hệ thống phân định rõ **4 nhóm tác nhân** (1 nhóm khách + 3 cấp RBAC trong PostgreSQL `public.profiles.role`):

| Vai trò | Mô tả | Quyền hạn cốt lõi |
| :--- | :--- | :--- |
| **Guest (Khách vãng lai)** | Người dùng chưa đăng nhập | Chỉ xem Trang chủ (`/`), thống kê cộng đồng (số người đăng nhập, số lượt vào web), đánh giá, đổi giao diện Sáng/Tối và trang Chính sách/Điều khoản. **Bắt buộc đăng nhập (`ProtectedRoute` → `/login`)** mới được truy cập mọi tính năng học tập & làm bài (Từ vựng, Kanji, Ngữ pháp, Flashcard, JLPT, Mini-games, Lộ trình, Custom Studio, PDF, Hồ sơ); sau khi đăng nhập tự quay lại đúng trang đã chọn. |
| **USER (Học viên)** | Tài khoản đã đăng ký qua Email hoặc Google | Toàn bộ tính năng học tập + Chọn trình độ JLPT (`N5`–`N1`) & giáo trình + Lộ trình học cá nhân hóa + Đồng bộ tiến độ & cài đặt đa thiết bị + Lịch nhắc học Web Push & `.ics` + Custom Studio + Lưu lịch sử thi & câu sai + Gửi **1 đánh giá cộng đồng bất biến** và bình chọn hữu ích. Chỉ được đọc/ghi dữ liệu của chính mình (`auth.uid() = user_id`). |
| **ADMIN (Quản trị học liệu)** | Quản trị viên nội dung được `SUPER_ADMIN` bổ nhiệm | Toàn bộ quyền `USER` + Truy cập `/admin` (ProtectedRoute) + Toàn quyền CRUD trên 5 bảng học liệu (`units`, `vocabularies`, `kanjis`, `grammar_rules`, `jlpt_questions`) + Import/Export JSON/CSV + Chạy Migration đồng bộ hai chiều & Auto-Test CRUD + Xem danh sách `profiles` và `audit_logs` + Kiểm duyệt `app_reviews` (ghim nổi bật / ẩn / xóa spam). **Không** được thay đổi vai trò (`role`) của người dùng khác. |
| **SUPER_ADMIN (Quản trị tối cao)** | Chủ sở hữu hệ thống | Toàn bộ quyền `ADMIN` + Bổ nhiệm/hạ cấp vai trò (`USER` ↔ `ADMIN` ↔ `SUPER_ADMIN`) trong tab *Phân quyền Users & Nhật ký*. Trigger PostgreSQL `protect_profiles_rbac` **cấm tự hạ cấp hoặc xóa tài khoản `SUPER_ADMIN` cuối cùng** của hệ thống. |

```mermaid
flowchart LR
    G["Guest\n(Chưa đăng nhập)"]
    U["USER\n(Học viên)"]
    A["ADMIN\n(Quản trị học liệu)"]
    S["SUPER_ADMIN\n(Quản trị tối cao)"]

    G -->|Đăng ký / Đăng nhập| U
    U -->|Được SUPER_ADMIN bổ nhiệm| A
    A -->|Được SUPER_ADMIN nâng cấp| S

    G -.-> M1["Chỉ xem Trang chủ, Đánh giá,\nThống kê & Chính sách (Bị chặn làm bài)"]
    U -.-> M2["Lộ trình cá nhân, Cloud Sync,\nWeb Push, Studio, Reviews"]
    A -.-> M3["Admin CMS (5 bảng học liệu),\nMigration, Audit Logs, Moderation"]
    S -.-> M4["Quản trị Role RBAC\n(Bảo vệ Last SUPER_ADMIN)"]
```

---

## 5. Đặc tả Yêu cầu Chức năng (Functional Requirements)

Toàn bộ yêu cầu chức năng được chia thành **13 nhóm phân hệ** với **52 yêu cầu chi tiết (`FR-01` – `FR-52`)** (chi tiết tiêu chí nghiệm thu được lập bảng đầy đủ trong sheet `03_Yeu_Cau_Chuc_Nang` của file Excel đi kèm).

### 5.1 Phân hệ Xác thực, Tài khoản & Hồ sơ (`AUTH`)
- **FR-01 — Đăng ký tài khoản Email**: Đăng ký với email, tên hiển thị (tối đa 80 ký tự) và mật khẩu. Mật khẩu được băm phía client bằng **PBKDF2-SHA256** (`10.000` vòng lặp + domain pepper `nihonmaster_auth_v1`) trước khi gửi lên Supabase Auth; tự động tạo bản ghi `profiles` qua trigger `on_auth_user_created` với vai trò mặc định `USER`.
- **FR-02 — Đăng nhập Email & Chống Brute-force**: Xác thực mật khẩu băm PBKDF2-SHA256; hỗ trợ nâng cấp trong suốt (transparent upgrade) cho tài khoản legacy chưa băm. Khóa tạm thời **30 giây** sau **5 lần nhập sai** liên tiếp.
- **FR-03 — Đăng nhập Google OAuth**: Hỗ trợ đăng nhập nhanh bằng Google (`prompt: 'select_account'`), kiểm tra preflight trạng thái bật/tắt Google provider trên Supabase, tự động phát hiện và cảnh báo khi người dùng mở từ In-App Browser (Zalo, Messenger, TikTok). Tự động chuyển hướng tới `/admin` nếu tài khoản có quyền `ADMIN`/`SUPER_ADMIN`.
- **FR-04 — Chọn trình độ JLPT & Giáo trình mục tiêu**: Học viên đã đăng nhập chọn cấp độ (`N5`–`N1`) và bộ giáo trình ưu tiên (VD: Minna no Nihongo, Shin Kanzen Master, Mimi kara Oboeru, Sou Matome); lưu đồng bộ lên `profiles.study_level` và `user_metadata`.
- **FR-05 — Đăng xuất & Cô lập phiên học (`sessionScope`)**: Xóa toàn bộ cache cục bộ và trạng thái trong bộ nhớ (`Redux`, `cloudProgressWriter`, `lastPractice`, `miniGameProfile`, `jlptProgress`) khi đăng xuất hoặc chuyển tài khoản để chống rò rỉ dữ liệu giữa các người dùng trên cùng thiết bị.
- **FR-06 — Lịch sử học tập & Trang Hồ sơ (`/profile`, `/history`)**: Hiển thị lịch sử các bài làm (`quiz_attempts`), điểm số, thời gian hoàn thành, danh sách lỗi sai theo từng lần làm bài và cho phép làm lại trực tiếp các câu đã sai.

### 5.2 Phân hệ Trang chủ & Thống kê Học tập (`HOME`)
- **FR-07 — Bảng điều khiển Tiến độ (`HomePage`)**: Hiển thị trạng thái học hôm nay (thời gian online, streak liên tiếp, mục tiêu Stage hôm nay), tiến độ Kanji đã thuộc, Ngữ pháp đã luyện, Câu sai cần ôn, số học viên theo từng cấp độ JLPT (`get_public_community_stats`) và lối tắt quay lại bài học gần nhất.
- **FR-08 — Điều hướng học liệu & Luyện đề**: Tổ chức giao diện theo `DESIGN.md` gồm 2 cụm chính: **Bắt đầu học** (Từ vựng, Ngữ pháp, Kanji, Luyện Quiz, Flashcard, Xuất PDF, Mini-games, Custom Studio) và **Luyện đề JLPT (9 modules)** + Lịch nhắc học nhanh + Đánh giá cộng đồng.

### 5.3 Phân hệ Lộ trình học Thông minh (`ROADMAP`)
- **FR-09 — Bản đồ chặng học chuẩn (`/roadmap`, `/roadmap/stages`)**: Sinh tự động bản đồ các Stage từ giáo trình chuẩn theo cấp độ & giáo trình người dùng chọn; tự co giãn số lượng từ, Kanji, ngữ pháp, câu quiz và thời lượng từng task khớp với nhịp học (`10–30p/ngày`), tính toán ngày hoàn thành dự kiến (`calculateRoadmapForecast`).
- **FR-10 — Phiên học tập trung Mokumoku (`/roadmap/stage/:stageId/:mode`)**: Hỗ trợ 6 chế độ trong một chặng (`briefing`, `vocab`, `kanji`, `reading`, `listening`, `mastery`) với khối lượng bài học và số câu gợi ý Chốt Màn co giãn theo nhịp phút/ngày, luôn đọc `roadmapState` mới nhất (không dùng cache cũ).
- **FR-11 — Mở khóa chặng & Bỏ qua có kiểm soát**: Hoàn thành chặng hiện tại để mở khóa chặng tiếp theo; hỗ trợ cơ chế đánh dấu hiểu bài, vượt cổng (skip gate) và đồng bộ tiến độ hoàn thành lên `user_metadata` & `deviceSyncService`.
- **FR-12 — Tạo lộ trình cá nhân (Wizard, Template & Community Gallery)**: Cung cấp `CreateRoadmapWizardModal` cho phép tạo lộ trình tùy chỉnh, nhân bản từ giáo trình chuẩn (`cloneFixedRoadmapToCustom`), chọn mẫu nhanh (`ROADMAP_QUICK_TEMPLATES`) hoặc từ thư viện cộng đồng (`COMMUNITY_ROADMAP_GALLERY`).
- **FR-13 — Nhập/Xuất Lộ trình qua JSON AI & Mã chia sẻ**: Cho phép tạo/nhập lộ trình từ JSON do AI sinh (`AiRoadmapJsonModal`, `roadmapJsonService`), mã hóa/giải mã mã chia sẻ (`encodeRoadmapShareCode` / `decodeRoadmapShareCode`) kèm đóng gói bài học Custom Studio.

### 5.4 Phân hệ Từ vựng, Quiz & Flashcard (`VOCAB` & `FLASHCARD`)
- **FR-14 — Duyệt Từ vựng 4 tầng (`/vocabulary`)** *(Yêu cầu đăng nhập `ProtectedRoute`)*: Phân cấp trực quan: Cấp độ JLPT (`N5`–`N1`) → Bộ giáo trình (Minna I/II/Trung cấp, Shin Kanzen, Mimi kara Oboeru, Sou Matome) → Danh sách bài (`Unit`) → Chi tiết danh sách từ (Kanji, Hiragana, Hán Việt, nghĩa Việt, từ loại, câu ví dụ, phát âm TTS).
- **FR-15 — Đánh dấu sao & Kho từ chưa thuộc (`/vocabulary/unmastered`)**: Cho phép gắn sao từ quan trọng, tự động tổng hợp từ trả lời sai và lọc ôn tập riêng.
- **FR-16 — Luyện Quiz Từ vựng tùy chỉnh (`/vocabulary/quiz`)** *(Yêu cầu đăng nhập)*: Cho phép chọn cấp độ, giáo trình, nhiều bài cùng lúc, số lượng câu (hoặc nhận `?count=` từ Lộ trình), chiều hỏi, xáo trộn phương án và chấm điểm tức thì kèm giải thích.
- **FR-17 — Học Flashcard tương tác (`/flashcard`)** *(Yêu cầu đăng nhập)*: Lật thẻ 2 mặt có hoạt ảnh mượt, hỗ trợ phát âm tiếng Nhật tự động/thủ công, đánh dấu "Đã nhớ" / "Cần ôn", phím tắt bàn phím và bộ lọc từ theo bài.

### 5.5 Phân hệ Chữ Hán — Kanji (`KANJI`)
- **FR-18 — Thư viện Kanji (`/kanji`, `/kanji/:kanjiId`)** *(Yêu cầu đăng nhập)*: Tra cứu và lọc 513+ chữ Kanji theo cấp độ JLPT (N5–N1), âm Hán Việt, âm Onyomi, Kunyomi, số nét, nghĩa tiếng Việt, từ ghép ví dụ và bookmark lưu chữ yêu thích.
- **FR-19 — Luyện viết Kanji tương tác (`/kanji/:kanjiId/practice`)**: Tích hợp `hanzi-writer` hỗ trợ 3 chế độ: **Xem nét mẫu (`show`)** với hoạt ảnh thứ tự nét, **Tập tô (`trace`)** có nét mờ dẫn hướng, và **Kiểm tra viết (`test`)** chấm lỗi từng nét, tự động tương thích màu theo Light/Dark theme.

### 5.6 Phân hệ Ngữ pháp & Động cơ Sinh bài tập (`GRAMMAR`)
- **FR-20 — Giáo trình & Bài học Ngữ pháp (`/grammar`)** *(Yêu cầu đăng nhập)*: Duyệt ngữ pháp theo sách và chương (`Minna N5`, `N4`, `Shin Kanzen N3`), xem cấu trúc, ý nghĩa, giải thích sắc thái, lưu ý và câu ví dụ song ngữ (`/grammar/:bookId/:chapterId/lesson/:grammarId`).
- **FR-21 — Luyện tập Ngữ pháp thông minh (`GrammarEngine`)**: Sinh câu hỏi tự động với nhiều dạng bài: Trắc nghiệm (`MultipleChoiceQuestion`), Sắp xếp từ (`WordOrderQuestion`), Điền vào chỗ trống (`TextEntryQuestion`), Bài sao (`StarQuestionComp`), sử dụng bộ chia động từ (`conjugator.ts`), bộ tách từ (`tokenizer.ts`), từ điển ngữ nghĩa/collocation (`grammarConfig.ts`) và bộ chấm đáp án linh hoạt (`answerValidator.ts`).
- **FR-22 — Ôn tập lỗi sai Ngữ pháp (`/grammar/mistakes`)**: Tự động ghi nhận mọi câu làm sai vào `mistakeSlice` (Redux + Cloud), phân nhóm theo bài và cho phép luyện lại cho đến khi làm đúng để xóa khỏi hàng đợi lỗi.

### 5.7 Phân hệ Luyện đề JLPT 9 Modules (`JLPT`)
- **FR-23 — Luyện Chữ Hán, Từ vựng, Ngữ pháp (`/jlpt/kanji`, `/jlpt/vocab`, `/jlpt/grammar`)** *(Yêu cầu đăng nhập)*: Lọc theo cấp độ (`ALL`, `N5`, `N4`, `N3`), chủ đề tình huống (`SITUATION_TAGS`), số câu (5/10/15/Tất cả); chấm đáp án tức thì, hiển thị giải thích chi tiết và tự động đẩy câu sai vào kho ôn tập.
- **FR-24 — Luyện Hái sao — Mondai ★ (`/jlpt/star`)**: Giao diện 4 ô trống tương tác (`___ ___ _★_ ___`) cho phép chạm/click ghép 4 mảnh theo thứ tự để đọc toàn câu trước khi xác nhận đáp án tại vị trí dấu sao (`★`).
- **FR-25 — Đọc hiểu 3 cấp độ độ dài (`/jlpt/reading-short`, `/jlpt/reading-medium`, `/jlpt/reading-long`)**: Bố cục chia 2 cột trên desktop (7 cột văn bản Nhật + nút bật/tắt Furigana + cuộn độc lập; 5 cột câu hỏi dính và giải thích chi tiết).
- **FR-26 — Luyện Nghe hiểu Mondai 1–4 (`/jlpt/listening`)**: Tích hợp `AudioSpeechPlayer` + `dialogueAudioEngine` mô phỏng hội thoại đa giọng đọc (nam/nữ theo nhân vật), điều chỉnh tốc độ phát, lặp lại, và mở khóa Transcript + bản dịch tiếng Việt sau khi trả lời.
- **FR-27 — Thi thử Toàn bộ — Full Test (`/jlpt/full-test`)**: Tổng hợp đề JLPT hoàn chỉnh theo từng phần thi (Từ vựng–Kanji, Ngữ pháp–Đọc hiểu, Nghe hiểu), đồng hồ đếm ngược, bảng điều hướng số câu, tự động nộp bài và chấm điểm theo thang chuẩn JLPT, lưu lịch sử vào `quiz_attempts`.

### 5.8 Phân hệ Mini-Games Gamification (`MINIGAME`)
- **FR-28 — 6 Mini-games luyện phản xạ (`/games`)** *(Yêu cầu đăng nhập)*:
  1. **Ninja chém từ (`shooter`)**: Gõ Hiragana/Romaji hoặc chạm chọn để tiêu diệt quái vật trên cầu.
  2. **Chém hoa quả (`slash`)**: Vuốt chém đúng nghĩa của từ vựng đang bay.
  3. **Nối cặp (`match`)**: Ghép cặp Kanji / từ vựng / ngữ pháp với nghĩa tương ứng.
  4. **Lật thẻ trí nhớ (`memory`)**: Tìm các cặp thẻ trùng nghĩa.
  5. **Đúng hay Sai tốc độ (`truefalse`)**: Phản xạ nhanh ○ / × dưới áp lực thời gian.
  6. **Luyện nghe Dojo (`listening`)**: Nghe phát âm và chọn từ đúng.
- **FR-29 — Hệ thống XP, Đai cấp bậc & Thử thách hằng ngày**: Tính XP sau mỗi lượt (`miniGameProfileService`), nâng đai võ đạo, chọn bộ từ Thử thách hằng ngày (+Bonus XP), lưu kỷ lục điểm cao (`HIGH_SCORE_KEY`) đồng bộ đa thiết bị và hỗ trợ chơi bằng bộ từ vựng tự tạo từ Custom Studio.

### 5.9 Phân hệ Custom Studio — Tự tạo Học liệu (`STUDIO`)
- **FR-30 — Mini-CMS cá nhân (`/studio`)** *(Yêu cầu đăng nhập)*: Cho phép học viên tự tạo, chỉnh sửa, xóa 4 loại bài học cá nhân: Từ vựng (`vocab`), Ngữ pháp (`grammar`), Kanji (`kanji`), Trắc nghiệm (`quiz`).
- **FR-31 — Nhập hàng loạt & Học tức thì**: Hỗ trợ dán văn bản hàng loạt (`parseBulkVocabText`) để tạo nhanh danh sách từ, phát bài học ngay trong `CustomLessonPlayerModal` (hỗ trợ deep-link `?lesson=<id>`), đồng bộ cloud qua `user_progress` và tích hợp chơi trong Mini-games / gắn vào Lộ trình cá nhân.

### 5.10 Phân hệ Xuất Tài liệu PDF & Công cụ Hỗ trợ (`PDF` & `TOOLS`)
- **FR-32 — Xuất tài liệu học PDF (`/pdf`)** *(Yêu cầu đăng nhập)*: 3 không gian làm việc (`Từ vựng`, `Ngữ pháp`, `Kanji`) cho phép chọn cấp độ/bài học, kéo-thả sắp xếp ẩn/hiện cột (`DraggableColumnList`), tùy biến bố cục giấy tập viết ô ly Kanji và xuất PDF chất lượng cao qua `@media print` / `window.print()`.
- **FR-33 — Tra từ Nhật–Việt toàn cục (`JapaneseLookupPopover`)**: Khi người dùng bôi đen, di chuột hoặc chạm vào bất kỳ văn bản tiếng Nhật nào trong ứng dụng, hệ thống dùng `Intl.Segmenter('ja')` tách từ, tra từ điển nội bộ + dịch nghĩa tiếng Việt, hiển thị Furigana, âm Hán Việt và nút phát âm TTS ngay tại vị trí con trỏ.
- **FR-34 — Giao diện Sáng/Tối & Bối cảnh Văn hóa Nhật**: Chuyển đổi Light/Dark mode mượt mà qua `<ThemeToggle />`, nền SVG tĩnh `<JapaneseLandscapeBg />` (sóng Seigaiha, núi Phú Sĩ, cổng Torii, chùa 5 tầng), hiệu ứng chạm nhẹ và nút liên hệ nổi (`SakuraContactFloating`).

### 5.11 Phân hệ Đồng bộ Đa thiết bị, Nhắc học PWA & Web Push (`SYNC_PWA`)
- **FR-35 — Đồng bộ tiến độ hai chiều (`progressSyncService` & `deviceSyncService`)**: Tự động gộp (merge) tiến độ Từ vựng, Kanji, Ngữ pháp, Lỗi sai, Lịch sử thi, Điểm cao Mini-game, Cài đặt UI, Bài học Custom Studio giữa thiết bị và Supabase khi đăng nhập, khi quay lại ứng dụng (`visibilitychange`/`focus`/`online`) hoặc sau khi có thay đổi (debounce 1,5 giây và flush ngay khi ẩn app).
- **FR-36 — Cài đặt lịch nhắc học & Chuỗi Streak (`/settings`, `StudyScheduleCard`)**: Hỗ trợ cấu hình khung giờ nhắc định kỳ theo thứ trong tuần hoặc lịch hẹn một lần (`once`), chế độ nhắc lặp lại sau `1/5/10/15` phút cho tới khi mở app, mục tiêu ngày thi JLPT, theo dõi chuỗi ngày học liên tiếp (Streak) và xuất file lịch `.ics` để thêm vào Google Calendar / Apple Calendar.
- **FR-37 — Nhắc học nền Web Push (VAPID + Edge Function)**: Đăng ký Push Subscription vào bảng `user_push_subscriptions`, gửi heartbeat `last_app_open_at` khi đang học. Edge Function `send-study-reminders` hỗ trợ 2 chế độ:
  - **Self-test (`mode: 'self-test'`)**: Cho phép người dùng tự kiểm tra nhận thông báo ngay hoặc trễ tới 25 giây (`EdgeRuntime.waitUntil`) sau khi vuốt tắt app.
  - **Cron sweep**: Quét định kỳ tất cả thiết bị đang bật nhắc, gửi Push theo múi giờ người dùng, tự động dọn subscription đã hết hạn (`HTTP 404/410`).
- **FR-38 — Sao lưu & Khôi phục JSON**: Cho phép người dùng xuất/nhập bản sao lưu tiến độ cá nhân định dạng `.json` và nhập dữ liệu tùy chỉnh (`CustomDataImport`).

### 5.12 Phân hệ Cộng đồng Đánh giá (`COMMUNITY`)
- **FR-39 — Đánh giá ứng dụng công khai, số người đăng nhập & lượt vào web (`CommunityReviewsSection`)**: Hiển thị trực tiếp tổng số người đăng nhập (`totalUsers`), tổng số lượt vào web (`totalVisits`, tăng tối đa 1 lần/phiên qua RPC `record_site_visit`), tổng lượt luyện bài, điểm đánh giá trung bình và danh sách đánh giá công khai.
- **FR-40 — Gửi đánh giá bất biến & Bình chọn hữu ích**: Mỗi tài khoản đã đăng nhập được gửi **duy nhất 1 đánh giá** (1–5 sao, nội dung 1–500 ký tự, thẻ tính năng yêu thích); trigger `sync_app_review_verified_stats` tự động gắn số lượt luyện tập thực tế (`verified_attempts`) từ `quiz_attempts`. Người dùng không thể tự sửa/xóa sau khi gửi nhằm bảo toàn tính minh bạch; có thể nhấn "Hữu ích" (`app_review_votes`) để tăng `helpful_count`.

### 5.13 Phân hệ Quản trị Admin CMS (`ADMIN_CMS`)
- **FR-41 — Bảng điều khiển KPI 6 bảng (`/admin`)**: Hiển thị đồng thời số lượng bản ghi trực tiếp từ Supabase Cloud so với Local CMS cho 5 bảng học liệu + bảng `profiles`, cảnh báo trạng thái kết nối Cloud/Hybrid.
- **FR-42 — Quản lý Học phần (`AdminUnitsManager`)**: CRUD học phần theo cấp độ/giáo trình, thứ tự hiển thị, trạng thái xuất bản (`is_published`) và nhảy nhanh sang danh sách từ vựng của học phần đó.
- **FR-43 — Quản lý Từ vựng (`AdminVocabManager`)**: CRUD từ vựng có tìm kiếm, lọc theo cấp độ/unit, phân trang (`AdminPagination`), hỗ trợ nhập/xuất hàng loạt (`AdminImportExportModal`, `batchImportUtils`).
- **FR-44 — Quản lý Chữ Hán (`AdminKanjiManager`)**: CRUD chữ Kanji (âm Hán Việt, nghĩa, Onyomi/Kunyomi, số nét, ví dụ).
- **FR-45 — Quản lý Ngữ pháp (`AdminGrammarManager`)**: CRUD mẫu ngữ pháp theo sách/chương/cấp độ và danh sách câu ví dụ JSONB.
- **FR-46 — Quản lý Ngân hàng Đề JLPT (`AdminJlptManager`)**: CRUD câu hỏi cho toàn bộ 9 modules JLPT (prompt, đoạn văn, phương án JSONB, đáp án đúng, giải thích, văn bản audio).
- **FR-47 — Đồng bộ Migration hai chiều & Auto-Test CRUD (`AdminMigrationTester`)**: So sánh số lượng dữ liệu tĩnh với Supabase Cloud, đẩy seed dữ liệu lên Cloud, đồng bộ ngược về client và chạy bộ kiểm thử CRUD tự động xác minh RLS/DB hoạt động chính xác.
- **FR-48 — Quản trị Phân quyền & Nhật ký Kiểm toán (`AdminUsersAuditManager`, `SuperAdminRoleManager`)**:
  - `ADMIN` & `SUPER_ADMIN`: Xem thống kê tài khoản (`get_admin_account_summary`: tổng số, Google, Email, đã băm PBKDF2) và nhật ký mọi thao tác thêm/sửa/xóa (`audit_logs`).
  - Riêng `SUPER_ADMIN`: Nâng/hạ quyền `USER` / `ADMIN` / `SUPER_ADMIN` với lớp bảo vệ trigger PostgreSQL chống mất `SUPER_ADMIN` cuối cùng.
- **FR-49 — Kiểm duyệt Đánh giá Cộng đồng**: `ADMIN` / `SUPER_ADMIN` có quyền ghim nổi bật (`is_featured`), ẩn (`is_hidden`) hoặc xóa đánh giá spam trong `app_reviews`.

### 5.14 Các yêu cầu nền tảng & Pháp lý (`CORE`)
- **FR-50 — Xử lý lỗi & Trang dự phòng**: `ErrorBoundary` toàn cục bắt lỗi render React; route wildcard `*` hiển thị trang 404 thân thiện; redirect giữ nguyên query string cho các URL cũ (`/vocabulary/writing` → `/games`, `/vocabulary/review` → `/vocabulary/unmastered`).
- **FR-51 — Trang Chính sách Bảo mật & Điều khoản (`/privacy`, `/terms`)**: Cung cấp thông tin minh bạch về lưu trữ dữ liệu học tập, quyền riêng tư và điều khoản sử dụng (`LegalPage`).
- **FR-52 — Nạp dữ liệu lai (Hybrid Curriculum Store)**: `curriculumStore.ts` ưu tiên hiển thị tức thì học liệu đóng gói sẵn (zero-latency), đồng thời âm thầm cập nhật bản ghi mới nhất từ Supabase Cloud khi có mạng.

---

## 6. Đặc tả Dữ liệu & Cơ sở dữ liệu (Data & Database Specification)

### 6.1 Sơ đồ Thực thể Liên kết (ERD — Supabase PostgreSQL)

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 auto-provision"
    AUTH_USERS ||--o{ USER_PROGRESS : "1:N owner"
    AUTH_USERS ||--o{ QUIZ_ATTEMPTS : "1:N owner"
    AUTH_USERS ||--o| USER_REMINDERS : "1:1 owner"
    AUTH_USERS ||--o{ USER_PUSH_SUBSCRIPTIONS : "1:N multi-device"
    AUTH_USERS ||--o| APP_REVIEWS : "1:1 immutable"
    AUTH_USERS ||--o{ APP_REVIEW_VOTES : "1:N voter"
    AUTH_USERS ||--o{ AUDIT_LOGS : "1:N actor"
    APP_REVIEWS ||--o{ APP_REVIEW_VOTES : "1:N votes"
    UNITS ||--o{ VOCABULARIES : "1:N cascade"

    PROFILES {
        uuid id PK
        text email UK
        text display_name
        text role "SUPER_ADMIN|ADMIN|USER"
        text study_level "N5..N1"
        text auth_provider
        boolean has_client_hash
    }
    UNITS {
        text id PK
        text level
        int unit_number
        text textbook_id
        text title
        boolean is_published
    }
    VOCABULARIES {
        bigint id PK
        text unit_id FK
        text kanji
        text hiragana
        text meaning
        text word_type
        text level
    }
    KANJIS {
        text id PK
        text character UK
        text han_viet
        jsonb meanings
        jsonb onyomi
        jsonb kunyomi
        int stroke_count
        text jlpt_level
    }
    GRAMMAR_RULES {
        text id PK
        text book_id
        text chapter_id
        text level
        text title
        text structure
        jsonb examples
    }
    JLPT_QUESTIONS {
        text id PK
        text module_id
        text level
        text question_type
        text prompt
        jsonb options
        int correct_index
    }
    USER_PROGRESS {
        uuid id PK
        uuid user_id FK
        text item_type "vocab|kanji|grammar|mistake"
        text item_id
        text status
        int score
        boolean starred
        int wrong_count
        jsonb metadata_json
    }
    QUIZ_ATTEMPTS {
        uuid id PK
        uuid user_id FK
        text quiz_type
        text level
        int score
        int total_questions
        int duration_seconds
        jsonb mistakes_json
    }
    USER_REMINDERS {
        uuid user_id PK
        boolean enabled
        jsonb time_slots
        text streak_mode
        jsonb completed_dates
        text target_exam_level
        text timezone
    }
    USER_PUSH_SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        text endpoint
        text p256dh
        text auth
        boolean notifications_enabled
        text reminder_time
        jsonb slot_last_sent
        timestamptz last_app_open_at
    }
    APP_REVIEWS {
        uuid id PK
        uuid user_id UK
        text author_name
        smallint rating
        text comment
        int verified_attempts
        int helpful_count
        boolean is_featured
        boolean is_hidden
    }
    APP_REVIEW_VOTES {
        uuid review_id PK
        uuid user_id PK
    }
    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text action
        text entity_type
        text entity_id
        jsonb details_json
    }
    SITE_METRICS {
        text metric_key PK
        bigint metric_value
        timestamptz updated_at
    }
```

### 6.2 Danh mục Bảng & Chính sách Bảo mật RLS

| STT | Bảng PostgreSQL | Nhóm | Chính sách RLS (Row-Level Security) |
| :-: | :--- | :--- | :--- |
| 1 | `public.profiles` | Tài khoản & RBAC | `SELECT`: chính chủ hoặc Admin/SuperAdmin; `UPDATE`: chính chủ (không đổi `role`) hoặc SuperAdmin; `INSERT`: chặn trực tiếp từ client (chỉ qua trigger `handle_new_user`). |
| 2 | `public.units` | Học liệu CMS | `SELECT`: công khai (`anon`, `authenticated`); `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. |
| 3 | `public.vocabularies` | Học liệu CMS | `SELECT`: công khai; `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. FK `unit_id` ON DELETE CASCADE. |
| 4 | `public.kanjis` | Học liệu CMS | `SELECT`: công khai; `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. `character` UNIQUE. |
| 5 | `public.grammar_rules` | Học liệu CMS | `SELECT`: công khai; `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. |
| 6 | `public.jlpt_questions` | Học liệu CMS | `SELECT`: công khai; `INSERT/UPDATE/DELETE`: chỉ `ADMIN` / `SUPER_ADMIN`. |
| 7 | `public.user_progress` | Tiến độ học viên | `ALL`: chỉ chính chủ (`auth.uid() = user_id`). Ràng buộc `UNIQUE(user_id, item_type, item_id)`. Lưu thêm các khóa đặc biệt (`__device_sync__`, custom studio, online time, mistake resolutions). |
| 8 | `public.quiz_attempts` | Lịch sử thi | `SELECT/INSERT/DELETE`: chỉ chính chủ (`auth.uid() = user_id`). |
| 9 | `public.audit_logs` | Kiểm toán CMS | `SELECT`: chỉ `ADMIN` / `SUPER_ADMIN`; `INSERT`: chỉ `ADMIN` / `SUPER_ADMIN` với `auth.uid() = actor_id`. Không cho sửa/xóa. |
| 10 | `public.user_reminders` | Lịch nhắc & Streak | `ALL`: chỉ chính chủ (`auth.uid() = user_id`). |
| 11 | `public.user_push_subscriptions` | Đa thiết bị Push | `ALL`: chỉ chính chủ (`auth.uid() = user_id`). Ràng buộc `UNIQUE(user_id, endpoint)`. |
| 12 | `public.app_reviews` | Đánh giá cộng đồng | `SELECT`: công khai các bản ghi `is_hidden = false` (+ chính chủ & Admin); `INSERT`: user đăng nhập 1 lần duy nhất (`UNIQUE(user_id)`); `UPDATE/DELETE`: chỉ Admin/SuperAdmin. |
| 13 | `public.app_review_votes` | Bình chọn hữu ích | `SELECT`: công khai; `INSERT/DELETE`: chỉ chính chủ (`auth.uid() = user_id`). |
| 14 | `public.site_metrics` | Thống kê công khai | `SELECT`: công khai (`anon`, `authenticated`); chặn ghi trực tiếp từ client (chỉ tăng qua RPC `record_site_visit()`). |

### 6.3 Hàm PostgreSQL, Trigger & Edge Function

| Tên đối tượng | Loại | Chức năng chính |
| :--- | :--- | :--- |
| `get_my_role()`, `is_admin_or_super()`, `is_super_admin()` | SQL `SECURITY DEFINER` | Kiểm tra vai trò an toàn trong RLS mà không gây đệ quy bảng `profiles`. |
| `handle_new_user()` (`on_auth_user_created`) | Trigger trên `auth.users` | Tự động tạo/cập nhật `profiles` kèm `auth_provider` và `has_client_hash`. |
| `protect_profiles_rbac()` (`trg_protect_profiles_rbac`) | Trigger trên `profiles` | Chống leo thang đặc quyền (`USER`/`ADMIN` không thể sửa `role`), cấm xóa/hạ cấp `SUPER_ADMIN` cuối cùng. |
| `get_admin_account_summary()` | RPC `SECURITY DEFINER` | Trả về số liệu tổng hợp tài khoản từ `auth.users` (Total, Google, Email, Hashed) chỉ cho Admin/SuperAdmin. |
| `sync_app_review_verified_stats()` | Trigger trên `app_reviews` | Tự động đếm `verified_attempts` từ `quiz_attempts`, chặn non-admin sửa cờ kiểm duyệt. |
| `sync_app_review_helpful_count()` | Trigger trên `app_review_votes` | Tự động đồng bộ bộ đếm `helpful_count` khi có lượt bình chọn/hủy bình chọn. |
| `record_site_visit()` | RPC `SECURITY DEFINER` | Tăng nguyên tử bộ đếm `web_visits` trong `public.site_metrics` (gọi tối đa 1 lần/phiên trình duyệt). |
| `get_public_community_stats()` | RPC `SECURITY DEFINER` | Trả về thống kê ẩn danh công khai (0 PII): `totalUsers`, `totalVisits`, `totalAttempts`, `totalReviews`, `avgRating`, `levelCounts`. |
| `send-study-reminders` | Supabase Edge Function (Deno) | Gửi thông báo Web Push VAPID cho chế độ `self-test` (có delay `waitUntil`) và chế độ `cron` (bảo vệ bằng `x-cron-secret`). |

---

## 7. Yêu cầu Giao diện & Hệ thống Thiết kế (External Interface & UI/UX)

Tuân thủ nghiêm ngặt hợp đồng thiết kế trong [DESIGN.md](../DESIGN.md):
- **Phong cách thẩm mỹ**: **Modern Japanese Minimalist — Ocean Blue & White** (*Operate + Read + Subtle Japanese Cultural Ambient*). Nội dung học tập (Kanji, Hiragana, nghĩa Việt, câu hỏi) luôn là trung tâm có độ tương phản cao; họa tiết Nhật Bản (Seigaiha, Phú Sĩ, Torii, Chùa 5 tầng) chỉ làm nền tĩnh độ mờ thấp (`opacity 0.07–0.15`).
- **Hệ thống Token ngữ nghĩa bắt buộc**: 100% thành phần sử dụng token ngữ nghĩa (`bg-bg`, `bg-surface`, `text-fg`, `border-line`, `bg-primary`, `bg-success-soft`, `bg-danger-soft`...); vô hiệu hóa hoàn toàn bảng màu thô của Tailwind (`--color-*: initial`) và **không dùng tiền tố `dark:`** (tự động đảo token theo lớp `.dark` trên `<html>`).
- **Kiểu chữ thống nhất**: Duy nhất họ font **Noto Sans JP** hỗ trợ mượt đồng thời Kanji, Hiragana, Katakana, Tiếng Việt có dấu và Latin; gắn thuộc tính `lang="ja"` cho mọi chuỗi tiếng Nhật; dùng `tabular-nums` cho điểm số và đồng hồ.
- **Trợ năng (Accessibility)**: Không bao giờ truyền đạt trạng thái Đúng/Sai chỉ bằng màu sắc — luôn đi kèm biểu tượng (`✓` / `✕`) và nhãn chữ. Nút phương án trắc nghiệm cao tối thiểu `56px`.
- **Chuyển động (Motion)**: Dưới `200ms`, chỉ animate thuộc tính composite (`transform`, `opacity`), tôn trọng `prefers-reduced-motion`, không làm chậm thao tác bàn phím tốc độ cao.

### Luồng đồng bộ đa thiết bị & Nhắc học Web Push (Sequence Diagram)

```mermaid
sequenceDiagram
    actor User as Học viên (Mobile PWA)
    participant App as Client SPA (React)
    participant SW as Service Worker (sw.js)
    participant SB as Supabase DB (PostgreSQL + RLS)
    participant Edge as Edge Function (send-study-reminders)

    User->>App: Đăng nhập Email (PBKDF2) / Google OAuth
    App->>SB: Fetch profile + user_progress + device_sync
    SB-->>App: Trả dữ liệu theo RLS (auth.uid() = user_id)
    App->>App: Merge tiến độ Local ↔ Cloud (deviceSyncMerge)
    User->>App: Bật thông báo nhắc học (20:00, lặp 10 phút)
    App->>SW: pushManager.subscribe(VITE_VAPID_PUBLIC_KEY)
    SW-->>App: PushSubscription (endpoint, p256dh, auth)
    App->>SB: Upsert user_push_subscriptions + user_reminders
    Note over User,SW: Người dùng vuốt đóng PWA hoàn toàn
    Edge->>SB: Cron quét user_push_subscriptions đang bật
    SB-->>Edge: Danh sách thiết bị đến giờ & chưa xong bài hôm nay
    Edge->>SW: Gửi Web Push mã hóa VAPID
    SW-->>User: Hiển thị thông báo "⏰ Đến giờ học tiếng Nhật"
    User->>SW: Chạm vào thông báo
    SW->>App: Mở lại PWA tại /#/roadmap
```

---

## 8. Đặc tả Yêu cầu Phi chức năng (Non-Functional Requirements)

| Mã | Nhóm | Yêu cầu cụ thể | Mục tiêu / Cơ chế kiểm chứng |
| :--- | :--- | :--- | :--- |
| **NFR-01** | Hiệu năng tải trang | Lazy-load toàn bộ 35 trang + code splitting cho 3 gói dữ liệu lớn (`data-vocab`, `data-grammar`, `data-jlpt`). | Thời gian hiển thị đầu (FCP) < 1.5s trên mạng 4G; không tải mã Admin CMS khi là học viên thường. |
| **NFR-02** | Phản hồi thao tác | Tra từ, lật Flashcard, chuyển câu Quiz hoạt động tức thì nhờ dữ liệu nội bộ (`curriculumStore`). | Độ trễ phản hồi cục bộ < 50ms; hoạt ảnh giao diện ≤ 200ms (60fps). |
| **NFR-03** | Bảo mật xác thực | Băm mật khẩu phía client bằng PBKDF2-SHA256 (10.000 vòng) để không truyền mật khẩu thô; khóa 30s sau 5 lần sai. | Xác minh `password_hash_scheme = pbkdf2-sha256-v1` và cơ chế lockout trong `AuthContext.tsx`. |
| **NFR-04** | Bảo mật dữ liệu (RLS) | 100% 16 bảng PostgreSQL bật RLS; khóa đặc quyền bằng trigger `protect_profiles_rbac`; RPC công khai không lộ PII. | User thường không đọc/sửa được bản ghi user khác; không thể tự nâng `role = 'ADMIN'`; Guest bị chặn toàn bộ tuyến học/làm bài qua `ProtectedRoute`. |
| **NFR-05** | Bảo mật khóa bí mật | Client bundle tuyệt đối không chứa `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` hay `CRON_SECRET`. | Kiểm tra tĩnh trong `client/.env.example` và `deploy.yml`. |
| **NFR-06** | Khả năng chạy Offline & PWA | Cài đặt được thành ứng dụng độc lập (`display: standalone`), hoạt động đầy đủ chế độ Guest khi mất mạng hoặc chưa cấu hình Supabase. | Đạt tiêu chuẩn Web App Manifest + Service Worker đăng ký thành công. |
| **NFR-07** | Độ tin cậy đồng bộ | Thuật toán gộp xung đột xác định (`mergeUserProgressRecords`, `deviceSyncMerge`): lấy `max(wrong_count)`, hợp tập `starredWords`, giữ timestamp mới nhất, tách riêng cài đặt TTS voice theo từng thiết bị. | Không mất tiến độ khi học luân phiên trên Điện thoại và Máy tính. |
| **NFR-08** | Độ tin cậy Web Push | Xử lý tự động xóa subscription hết hạn (404/410), dùng `EdgeRuntime.waitUntil` tránh ngắt kết nối khi iOS đóng app, dừng nhắc khi có heartbeat `last_app_open_at`. | Tỷ lệ gửi Push thành công > 98% với thiết bị đăng ký hợp lệ; không spam khi đang học. |
| **NFR-09** | Khả năng dùng & Đa thiết bị | Responsive mượt trên Mobile (375px), Tablet (768px) và Desktop (1280px+); có phím tắt bàn phím (`Kbd`) cho Quiz/Flashcard. | Không vỡ bố cục hoặc tràn ngang trên cả 3 kích thước màn hình. |
| **NFR-10** | Khả năng tiếp cận (A11y) | Đầy đủ `role="tablist"`, `aria-selected`, `aria-label`, `radiogroup`, tương phản WCAG AA ở cả Light & Dark mode, không chỉ dựa vào màu sắc. | Kiểm tra theo quy tắc `DESIGN.md` mục 1 & 4. |
| **NFR-11** | Bảo trì & Chất lượng mã | TypeScript strict mode (`tsc -b`), linter nhanh `oxlint`, kiến trúc phân lớp rõ (`pages` / `components` / `services` / `store` / `utils` / `data`). | `npm run build` và `npm run lint` trong `client/` đạt 0 lỗi. |
| **NFR-12** | Tương thích trình duyệt | Hỗ trợ Chrome, Edge, Safari (iOS 16.4+), Firefox phiên bản hiện hành; có fallback an toàn khi trình duyệt không hỗ trợ `Intl.Segmenter` hoặc `speechSynthesis`. | Không crash runtime trên mọi trình duyệt phổ biến. |

---

## 9. Triển khai, Vận hành & Kiểm thử (Deployment & Verification)

### 9.1 Quy trình CI/CD (`.github/workflows/deploy.yml`)
1. Kích hoạt tự động khi push lên nhánh `main` (hoặc kích hoạt thủ công `workflow_dispatch`).
2. Cài đặt Node.js 22, chạy `npm ci` và `npm run build` (`tsc -b && vite build`) trong `client/` với 3 GitHub Secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`.
3. Tải artifact `./client/dist` và triển khai lên môi trường `github-pages` kèm cơ chế thử lại sau 20 giây nếu gặp lỗi 5xx tạm thời.
4. `concurrency: cancel-in-progress: false` để tránh làm hỏng bản deploy đang chạy.

### 9.2 Chiến lược Kiểm thử (QA Strategy)
Chi tiết **36 kịch bản kiểm thử (`TC-01` – `TC-36`)** liên kết trực tiếp với mã `FR`/`NFR` (Requirement Traceability Matrix) được quản lý tại sheet **`08_Test_Cases_QA`** trong file [Nihongo_Project_Management.xlsx](./Nihongo_Project_Management.xlsx), bao gồm:
- **Kiểm thử Chức năng (E2E & UI)**: Toàn bộ luồng học tập (Từ vựng, Kanji, Ngữ pháp, Flashcard, 9 modules JLPT, Roadmap Mokumoku, 6 Mini-games, Custom Studio, PDF, Tra từ).
- **Kiểm thử Bảo mật & Phân quyền (RBAC & RLS)**: Chống leo thang đặc quyền, bảo vệ `SUPER_ADMIN` cuối cùng, cô lập dữ liệu Guest/User, khóa brute-force, đánh giá cộng đồng bất biến.
- **Kiểm thử Đồng bộ & PWA**: Merge tiến độ đa thiết bị, chế độ offline, Web Push self-test & cron sweep.
- **Tự kiểm thử CRUD trong Admin CMS**: Tích hợp sẵn công cụ `AdminMigrationTester` kiểm chứng trực tiếp CRUD trên cả 5 bảng học liệu Supabase.
