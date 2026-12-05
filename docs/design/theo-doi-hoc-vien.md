# Thiết kế: gia sư theo dõi học viên (đợt 3)

Nền tảng là mã chia sẻ ngắn trong [ma-chia-se-ngan.md](ma-chia-se-ngan.md).

## 1. Mục tiêu

- Gia sư biết học viên đã học đến đâu, điểm bài tự soạn và câu nào sai nhiều.
- Học viên tự quyết định có gửi hay không, và rút lại được bất cứ lúc nào.
- Miễn phí: chỉ thêm một bảng Supabase.

## 2. Dữ liệu được gửi

Chỉ dữ liệu của đúng lộ trình đó:

| Dữ liệu | Nguồn trên máy học viên |
|---|---|
| Tên hiển thị | Server lấy từ `profiles`, app không gửi |
| Màn đã học: ngày, số sao, số phút | `completedStages` có id thuộc lộ trình |
| Điểm kiểm tra màn | Bản ghi màn đã qua |
| Bài tự soạn: điểm lần cuối, điểm cao nhất, số lượt, câu sai lần cuối | `lessonResultService`, lọc theo bài gắn trong lộ trình |

Không gửi: email, lịch sử quiz, tiến độ giáo trình chuẩn, lộ trình khác, bài tự soạn khác.

Điểm bài tự soạn được ghi khi làm xong quiz trong trình học bài (`CustomLessonPlayerModal`). Chơi bài đó ở Mini-game thì không ghi.

## 3. Database

File chạy tay: `supabase/migrations_manual/add_roadmap_members.sql` (chạy sau `add_shared_roadmaps.sql`), cũng đã thêm vào `supabase/schema.sql` (mục 13).

Bảng `public.shared_roadmap_members`, khóa chính `(code, user_id)`: `display_name`, `report` (JSON), `joined_at`, `updated_at`.

| Ai | Xem | Ghi | Xóa |
|---|---|---|---|
| Học viên | Dòng của mình | Qua RPC | Dòng của mình |
| Chủ mã (gia sư) | Mọi dòng của mã mình | Không | Mọi dòng của mã mình |
| Admin, người khác, khách | Không | Không | Không |

RPC `save_roadmap_report(p_code, p_report, p_join)`:

- `p_join = true`: học viên vừa bấm đồng ý, tạo dòng mới.
- `p_join = false`: chỉ cập nhật dòng đang có, trả `false` nếu không có. Nhờ vậy người đã rời hoặc bị xóa không tự vào lại.
- Giới hạn: báo cáo 64 KB, 200 học viên mỗi mã, 50 lộ trình mỗi học viên.
- Lỗi: `unknown code`, `own roadmap`, `too many members`, `too many memberships`, `report too large`.

Mã bị xóa hoặc tài khoản bị xóa thì dòng báo cáo bị xóa theo.

## 4. App

Học viên (trang `/roadmap`, lộ trình nhập bằng mã ngắn):

- Nút **Gửi tiến độ cho gia sư** mở hộp liệt kê dữ liệu sẽ gửi, bấm **Đồng ý** mới gửi.
- Đang gửi thì hiện **Đang gửi tiến độ** và nút **Ngừng gửi** (xóa dòng trên server).
- `startRoadmapReportSync` gửi lại khi có thay đổi (gộp 4 giây). Báo cáo trên server được gộp với báo cáo trên máy, lần làm mới hơn thắng.
- Báo cáo quá lớn thì bớt câu sai trước, sau đó bỏ bài cũ nhất.

Gia sư: menu lộ trình, mục **Học viên**: mã, số học viên, 5 câu sai nhiều nhất, chi tiết từng người, nút **Xóa học viên** (bấm hai lần).

Dữ liệu bị rút khi:

- Học viên bấm **Ngừng gửi**, xóa lộ trình, hoặc đặt lại toàn bộ tiến độ.
- Lộ trình đã nhập chuyển sang mã khác (xóa báo cáo dưới mã cũ).
- Gia sư bấm **Ngừng chia sẻ**, xóa lộ trình, hoặc xóa học viên.

Các thao tác này cần có mạng. Lệnh xóa gửi lúc mất mạng không được thử lại.

Chưa chạy SQL: học viên không thấy nút gửi, gia sư thấy `Không tải được, thử lại sau`.

## 5. Rà soát bảo mật

| Rủi ro | Xử lý |
|---|---|
| Đọc tiến độ người khác | RLS: chỉ chính học viên và chủ mã |
| Ghi giả dưới tên người khác | Không có policy insert/update; RPC chỉ ghi theo `auth.uid()`; tên lấy từ `profiles` |
| Báo cáo chứa dữ liệu độc hại | `sanitizeReport` dựng lại từng trường khi đọc; React tự escape chữ |
| Làm đầy dung lượng | Giới hạn kích thước, số học viên và số lộ trình |
| Gửi khi chưa đồng ý | Chỉ nút đồng ý gọi `p_join = true` |
| Người lạ phát hành mã cùng `source_id` | Nhập mã đó không tự gửi gì: phải đồng ý lại theo mã mới |

Giới hạn cần biết:

- Điểm do trình duyệt của học viên gửi lên nên học viên sửa được. Dùng để theo dõi việc học, không dùng để chấm thi.
- Ai có mã đều tham gia được. Gia sư xóa người lạ trong mục **Học viên**, hoặc ngừng chia sẻ rồi chia sẻ lại để lấy mã mới (học viên phải nhập mã mới).

## 6. Kiểm thử đã chạy

- SQL trên Postgres tạm (PGlite): quyền xem, ghi, xóa của từng vai; giới hạn báo cáo; xóa dây chuyền; chạy file hai lần.
- Logic: lọc đúng dữ liệu của lộ trình, lọc dữ liệu độc hại, gộp hai thiết bị, cắt báo cáo lớn.
- Trình duyệt với backend giả: đồng ý, hủy, làm quiz, gia sư xem, ngừng gửi, xóa học viên, chưa chạy SQL, xóa lộ trình.

Chưa chạy trên dự án Supabase thật.
