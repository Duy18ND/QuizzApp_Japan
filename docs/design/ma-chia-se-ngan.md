# Thiết kế: mã chia sẻ ngắn (đợt 2)

Task 6 viết phần database. Task 7 code phía app theo tài liệu này. Nền tảng là mã v2 và hàm nhập lộ trình trong [cap-nhat-lo-trinh-chia-se.md](cap-nhat-lo-trinh-chia-se.md).

## 1. Mục tiêu

- Gia sư gửi mã dạng `K7QM-3XPA` thay cho link dài hàng nghìn ký tự.
- Gia sư sửa rồi chia sẻ lại thì **mã giữ nguyên**, học viên nhận bản mới mà không cần mã khác.
- Không tốn phí: dùng bảng Supabase sẵn có, không cần server riêng.

## 2. Database (đã viết)

File chạy tay: `supabase/migrations_manual/add_shared_roadmaps.sql`, cũng đã thêm vào `supabase/schema.sql` (mục 12).

Bảng `public.shared_roadmaps`:

| Cột | Ý nghĩa |
|---|---|
| `code` | Khóa chính, 8 ký tự trong `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (bỏ 0, O, 1, I) |
| `owner_id` | Người chia sẻ; xóa tài khoản thì mã bị xóa theo |
| `source_id` | Id lộ trình bên người chia sẻ (trường `i` của payload). Duy nhất theo `(owner_id, source_id)` |
| `payload` | Nội dung mã v2 dạng JSON, cùng cấu trúc với mã `NIHON-...` |
| `created_at`, `updated_at` | Thời điểm tạo và lần chia sẻ gần nhất |

RPC (chỉ tài khoản đã đăng nhập gọi được):

| Hàm | Trả về | Lỗi |
|---|---|---|
| `publish_shared_roadmap(p_payload jsonb)` | Mã (`text`). Lộ trình đã có mã thì trả lại mã cũ, chỉ ghi nội dung mới khi có thay đổi ngoài trường `at` | `invalid payload`, `payload too large` (> 1 MB), `too many shared roadmaps` (> 50 mã mỗi người) |
| `get_shared_roadmap(p_code text)` | `{ code, payload, updatedAt }` hoặc `null`. Nhận cả chữ thường, gạch ngang, khoảng trắng | |

Quyền (RLS):

- Không ai liệt kê được mã của người khác; muốn đọc phải biết đúng mã.
- Chủ mã xem và xóa mã của mình qua bảng (`select`, `delete`). Không ghi trực tiếp vào bảng, chỉ qua RPC.
- Admin xem và xóa mọi mã, để gỡ nội dung vi phạm.

Đã chạy thử trên Postgres tạm (PGlite): chạy file 2 lần không lỗi, mọi ca ở mục 7 phần database đều đạt.

### Lý do chọn

- **8 ký tự thay vì 6:** 6 ký tự cho khoảng 1 tỉ mã, dò bằng script vẫn có thể trúng. 8 ký tự là khoảng 1,1 nghìn tỉ, hiển thị `XXXX-XXXX` vẫn dễ đọc.
- **Lưu JSON, không lưu chuỗi `NIHON-...`:** server kiểm tra được `v`, `i`, `at` và kích thước; app vẫn dùng chung bộ lọc của task 4.
- **Giới hạn 1 MB và 50 mã mỗi người:** gói Supabase miễn phí có 500 MB. Quiz có file nghe có thể vượt 1 MB, khi đó app dùng mã dài như hiện nay.
- **Server không tin payload:** app vẫn chạy bộ lọc của task 4 trên dữ liệu đọc về.

## 3. App: chia sẻ (task 7)

1. Tách `encodeRoadmapShareCode` thành `buildRoadmapSharePayload(config, sharedAt, authorName, lessons)` trả về object, và hàm cũ chỉ mã hóa object đó thành `NIHON-...`.
2. Bấm **Chia sẻ lộ trình**: gọi `publish_shared_roadmap` với payload.
   - Thành công: hộp chia sẻ hiện **mã ngắn** dạng `XXXX-XXXX` và link `#/roadmap?code=XXXXXXXX`.
   - Lỗi (mất mạng, chưa chạy SQL, quá 1 MB, quá 50 mã): chỉ hiện mã và link dài như hiện nay, kèm một dòng lý do ngắn.
3. Trong hộp chia sẻ có nút **Ngừng chia sẻ**: xóa dòng của mã đó. Học viên đã nhập vẫn giữ bản của họ nhưng không nhận cập nhật nữa.
4. Mở lại hộp chia sẻ mà lộ trình không đổi thì phiên bản giữ nguyên, học viên không thấy nút cập nhật.
5. Xóa lộ trình thì mã của nó cũng bị xóa (cần có mạng).

## 4. App: nhập mã (task 7)

1. Ô nhập nhận: mã ngắn (có hoặc không gạch ngang), mã `NIHON-...`, link có `?code=` hoặc `?import=`.
2. Mã ngắn: gọi `get_shared_roadmap`, lấy `payload` rồi đưa qua cùng hàm giải mã với mã dài. Tách phần sau `JSON.parse` của `decodeRoadmapShareCode` thành `decodeRoadmapSharePayload(obj)` để hai đường dùng chung bộ lọc.
3. Sau đó dùng `applySharedRoadmapImport` như cũ, nên các quy tắc tạo mới, cập nhật, trùng, cũ hơn không đổi.
4. Không tìm thấy mã: báo `Không tìm thấy mã`. Lỗi mạng: báo `Không tải được mã, thử lại sau`.
5. Mở link `?code=` khi chưa đăng nhập: giữ mã qua bước đăng nhập giống `?import=` hiện nay.

## 5. App: tự nhận bản cập nhật (task 7)

- Thêm trường `sharedCode?: string` (8 ký tự hợp lệ) vào `CustomRoadmapConfig`. Khai báo trong `sanitizeSingleCustomConfig`, và giữ qua `withSharedContent` (lấy từ bản mới nếu có, không thì giữ bản cũ).
- Khi mở `/roadmap`, nếu lộ trình đang mở có `sharedCode`: gọi `get_shared_roadmap` tối đa một lần mỗi 6 giờ cho mỗi mã (lưu mốc thời gian trong `localStorage`).
- `payload.at` lớn hơn `sharedAt`: hiện nút **Cập nhật** cạnh tên lộ trình. Bấm thì chạy `applySharedRoadmapImport`. Không tự cập nhật khi học viên chưa bấm.
- Mã không còn (gia sư ngừng chia sẻ): không báo gì, không gọi lại trong 6 giờ.

## 6. Thứ tự triển khai

1. Chạy `add_shared_roadmaps.sql` trong Supabase SQL Editor **trước khi** deploy code task 7.
2. Deploy code task 7. Bản app cũ không biết mã ngắn nhưng mã dài vẫn dùng được, nên không có gì bị hỏng.

## 7. Ca kiểm thử

Database (đã chạy, đạt):

1. Chia sẻ lần đầu ra mã 8 ký tự hợp lệ; chia sẻ lại cùng lộ trình giữ mã, đổi nội dung.
2. Lộ trình khác ra mã khác; người khác dùng cùng `source_id` có mã riêng.
3. Từ chối payload rỗng, mảng, v1, thiếu `i` hoặc `at`, `i` sai ký tự, lớn hơn 1 MB.
4. Người khác đọc được bằng mã (chữ thường, có gạch ngang); mã không tồn tại trả `null`.
5. Người khác không liệt kê, sửa, xóa hay ghi trực tiếp vào bảng; khách chưa đăng nhập không gọi được RPC.
6. Chủ mã xóa được mã của mình; admin xem được mọi mã; xóa tài khoản thì mã bị xóa theo.
7. Quá 50 mã thì báo lỗi, nhưng vẫn cập nhật được mã đã có.

App (task 7 tự kiểm):

8. Chia sẻ ra mã ngắn; tài khoản khác nhập mã ngắn và nhập link `?code=` đều được.
9. Gia sư chia sẻ lại sau khi sửa: mã không đổi; học viên mở `/roadmap` thấy nút **Cập nhật**, bấm thì giữ tiến độ.
10. Chưa chạy SQL hoặc mất mạng: vẫn chia sẻ bằng mã dài, không vỡ trang.
11. Ngừng chia sẻ: mã không nhập được nữa, học viên vẫn giữ lộ trình.
12. `npm run lint` và `npm run build` trong `client/` không báo lỗi.
