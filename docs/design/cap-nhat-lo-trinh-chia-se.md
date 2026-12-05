# Thiết kế: nhập lại mã lộ trình thì cập nhật, không tạo bản trùng

Task 2 của đợt 1. Task 3 code theo tài liệu này, task 4 lo phần kiểm tra dữ liệu trong mã.

## 1. Hiện trạng

| Chỗ | Hiện tại | Hậu quả |
|---|---|---|
| `decodeRoadmapShareCode` (`stageRoadmapService.ts`) | Mỗi lần nhập tạo id mới `shared-<thời gian>-<ngẫu nhiên>` | Nhập lại ra lộ trình thứ hai |
| Id màn | `custom-<id lộ trình>-<level>-<sách>-s<N>` | Id lộ trình đổi thì mọi màn đã xong (`completedStages`), cờ "đã hiểu" và "đã qua boss" (`stageBriefingBuilder.ts`) không còn khớp |
| Id task | Task gốc `<id màn>-t<N>`; task tự thêm giữ id do tác giả tạo (`json-app-…`, `comp-…`) | Task tự thêm giữ được dấu tích, task gốc thì không |
| Bài Studio đính kèm (`handleImportSharedRoadmap`) | Bài có id đã tồn tại thì **bỏ qua** | Học viên học bản cũ |
| Mã chia sẻ | Không có id gốc, không có mốc thời gian | Không biết hai mã có cùng một lộ trình không, mã nào mới hơn |
| `sanitizeSingleCustomConfig` | Bỏ mọi trường không khai báo | Trường mới sẽ mất sau lần lưu hoặc đồng bộ đầu tiên |

## 2. Thay đổi mã chia sẻ (v2)

Thêm 2 trường vào payload, `v` đổi thành `2`:

| Khóa | Giá trị | Ghi chú |
|---|---|---|
| `i` | `config.id` của người chia sẻ | Id gốc, cố định suốt đời lộ trình |
| `at` | `Date.now()` lúc bấm **Chia sẻ lộ trình** | Mốc phiên bản |

- Tạo `at` trong `handleClickShareRoadmap` rồi lưu vào state, **không** gọi `Date.now()` trong `useMemo` hay khi render (tránh cảnh báo `react(purity)` của oxlint). `encodeRoadmapShareCode` nhận `at` qua tham số.
- Học viên chia sẻ lại lộ trình đã nhập thì `i` là id của bản trên máy họ, tức một dòng lộ trình mới. Không truyền tiếp id của gia sư.
- Bộ giải mã nhận cả `v: 1` và `v: 2`. Mã v1 không có `i`, nên vẫn tạo lộ trình mới như hiện nay.

Hàm giải mã mới trả về đủ thông tin, thay cho việc gọi riêng `decodeRoadmapShareCode` và `extractBundledStudioLessonsFromShareCode`:

```ts
interface DecodedRoadmapShare {
  config: CustomRoadmapConfig;   // đã qua sanitize
  lessons: CustomLesson[];       // bài Studio đính kèm (trường `sl`)
  sourceId: string | null;       // `i`, null với mã v1
  sharedAt: number | null;       // `at`, null với mã v1
}
```

Giữ hai hàm cũ dưới dạng bọc quanh hàm mới, nếu chỗ khác còn dùng.

## 3. Trường mới trên `CustomRoadmapConfig`

```ts
/** Id gốc của lộ trình bên người chia sẻ; chỉ có ở lộ trình nhập từ mã v2. */
sharedSourceId?: string;
/** `at` của mã đã nhập gần nhất. */
sharedAt?: number;
```

Bắt buộc thêm hai trường này vào `sanitizeSingleCustomConfig`: `sharedSourceId` là chuỗi, cắt 64 ký tự; `sharedAt` là số hữu hạn lớn hơn 0. Thiếu bước này thì trường bị xóa ở lần lưu sau.

## 4. Id lộ trình trên máy học viên

Lần đầu nhập mã v2: id = `shared-<sourceId>`. Id cố định thì id màn cũng cố định, nên tiến độ gắn với màn tự khớp lại.

Ngoại lệ: nếu `shared-<sourceId>` có trong `deletedPlanIds` (học viên đã xóa lộ trình này), dùng `shared-<sourceId>-<Date.now() base36>` và tiến độ bắt đầu lại từ đầu. Không dùng lại id đã xóa, vì `mergeStageRoadmapStates` gộp `deletedPlanIds` của các thiết bị: máy khác còn giữ id trong danh sách xóa sẽ xóa lộ trình vừa nhập.

## 5. Quy tắc khi nhập

Tìm lộ trình hiện có: `customRoadmaps.find(c => c.sharedSourceId === sourceId)`. Với mã v1 hoặc khi không tìm thấy thì coi như mới.

| Trường hợp | Điều kiện | Kết quả | Thông báo |
|---|---|---|---|
| Mới | Không tìm thấy | Thêm lộ trình, chuyển sang nó | `Đã nhập lộ trình "<tên>"` |
| Cập nhật | `sharedAt` của mã lớn hơn bản đang có | Cập nhật tại chỗ (mục 6), chuyển sang nó | `Đã cập nhật lộ trình "<tên>"` |
| Trùng | Bằng nhau | Không đổi gì, chỉ chuyển sang lộ trình đó | `Lộ trình đã là bản mới nhất` |
| Cũ hơn | Nhỏ hơn | Không đổi gì | `Mã này cũ hơn bản bạn đang có` (tone warning) |

Trong modal nhập mã, khi xem trước thấy trường hợp "Cập nhật" thì nút chính đổi chữ thành **Cập nhật**. Các trường hợp khác giữ nút như hiện tại. Không thêm đoạn mô tả.

## 6. Cập nhật tại chỗ: lấy gì, giữ gì

| Lấy từ mã (nội dung của gia sư) | Giữ của học viên (cài đặt cá nhân) |
|---|---|
| `name`, `level`, `textbookId`, `totalStages`, `dailyMinutesTarget`, `skills`, `stageOverrides`, `chunkTitles`, `authorName`, `includeKanaStarter`, `sharedAt` | `id`, `sharedSourceId`, `startDate`, `studyWeekdays`, `reminderTime`, `repeatIntervalMinutes`, `notificationsEnabled` |

Tiến độ:

- Không đụng tới `completedStages`, `completedTaskIds`, `taskMarks`, cờ briefing hay boss. Id lộ trình giữ nguyên nên những gì còn trùng id sẽ tự khớp.
- Màn đã xong vẫn tính là xong, kể cả khi gia sư thêm task vào màn đó.
- Màn bị bỏ (khi `totalStages` giảm): bản ghi cũ để nguyên, chỉ không hiển thị.
- Gia sư đổi `level` hoặc `textbookId` thì id màn đổi, tiến độ màn coi như mới. Chấp nhận được vì đó là nội dung khác.
- Nếu lộ trình đang mở (`activeCustomRoadmapId`) là lộ trình được cập nhật, gán `customConfig` bằng bản mới.

## 7. Bài Studio đính kèm

Với mỗi bài trong `lessons` của mã:

| Trên máy học viên | Xử lý |
|---|---|
| Chưa có id này | Thêm |
| Có, `updatedAt` của bài trong mã mới hơn | Thay bằng bài trong mã |
| Có, bản trên máy mới bằng hoặc mới hơn | Giữ bản trên máy |

- Cùng quy tắc "mới hơn thì thắng" như `mergeItems` trong `customStudioService.ts`. Học viên sửa bài thì giữ bản sửa cho tới khi gia sư sửa lại sau đó.
- Bài gia sư gỡ khỏi lộ trình: **không xóa** khỏi Studio của học viên.
- Lưu một lần qua `saveCustomStudioState`. Bài học viên đã xóa trước đó được thêm lại bình thường, vì `withDeletions` tự nâng `updatedAt`.
- Toast khi cập nhật có số bài thay đổi, ví dụ `Đã cập nhật lộ trình "<tên>" (2 bài mới, 1 bài sửa)`. Bỏ phần trong ngoặc khi không có bài nào thay đổi.

## 8. Đặt code ở đâu

Viết một hàm thuần trong `stageRoadmapService.ts`, không đọc `localStorage` và không gọi `Date.now()` bên trong (nhận `now` qua tham số):

```ts
type SharedImportOutcome = 'created' | 'updated' | 'same' | 'older';

function applySharedRoadmapImport(input: {
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  decoded: DecodedRoadmapShare;
  now: number;
}): {
  outcome: SharedImportOutcome;
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  plan: CustomRoadmapConfig;
  lessonsAdded: number;
  lessonsUpdated: number;
};
```

Thêm một hàm xem trước, dùng trong modal để chọn chữ trên nút:

```ts
function previewSharedRoadmapImport(
  state: UserStageRoadmapState,
  decoded: DecodedRoadmapShare,
): SharedImportOutcome;
```

`handleImportSharedRoadmap` trong `StageRoadmapPage.tsx` chỉ còn: giải mã, gọi hàm trên, lưu state và studio (chỉ khi `outcome` là `created` hoặc `updated`), đóng modal, hiện toast.

### Bổ sung khi code (task 3)

- Id gốc dài làm `shared-<sourceId>` quá 50 ký tự thì thay phần sau bằng mã băm, vì id bị cắt ở 64 ký tự sẽ làm mất hậu tố ở mục 4.
- `mergeStageRoadmapStates`: hai thiết bị có cùng lộ trình thì nội dung theo bản có `sharedAt` lớn hơn, cài đặt cá nhân theo bản mới. Thiếu quy tắc này, máy chưa cập nhật sẽ ghi đè lại nội dung cũ.
- Trường hợp `same` vẫn lưu state để chuyển sang lộ trình đó; studio không đổi.

## 9. Ngoài phạm vi

- Kiểm tra sâu nội dung mã (`stageOverrides`, đường dẫn trong `to`, bài đính kèm): task 4.
- Mã ngắn lưu trên server: task 6, 7.
- Id task tự thêm không gắn với id lộ trình (`json-app-1-1` có thể trùng giữa hai lộ trình khác nhau, tích ở lộ trình này hiện ở lộ trình kia). Lỗi có từ trước, ghi lại để xử lý sau.
- Lộ trình đã nhập bằng mã v1 không có `sharedSourceId`, nên nhập mã v2 của cùng lộ trình vẫn tạo bản mới một lần.

## 10. Ca kiểm thử cho task 5

1. Nhập mã v2 lần đầu: tạo `shared-<id>`, mở đúng lộ trình.
2. Hoàn thành màn 1 và 2, gia sư sửa rồi gửi mã mới, nhập lại: vẫn một lộ trình, màn 1 và 2 vẫn xong, nội dung mới hiển thị.
3. Nhập lại đúng mã cũ: báo "đã là bản mới nhất", không đổi gì.
4. Nhập mã cũ hơn bản đang có: báo cảnh báo, không đổi gì.
5. Học viên đổi giờ nhắc và ngày bắt đầu, rồi nhập bản cập nhật: hai cài đặt này giữ nguyên.
6. Gia sư sửa một bài Studio: học viên nhận bản sửa; bài học viên tự sửa sau đó không bị ghi đè bởi mã cũ.
7. Xóa lộ trình rồi nhập lại: tạo lộ trình mới với id có hậu tố, máy khác đồng bộ không xóa mất nó.
8. Mã v1 cũ vẫn nhập được như trước.
9. Lưu xong, tải lại trang và đồng bộ sang thiết bị khác: `sharedSourceId` và `sharedAt` vẫn còn.
10. `npm run lint` và `npm run build` trong `client/` không báo lỗi.
