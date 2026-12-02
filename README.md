# FujiFrame AI

**Không gian nhiếp ảnh cá nhân, nhật ký Film Recipe và công cụ phân tích ảnh chạy cục bộ.**

FujiFrame AI đặt ảnh ở trung tâm: Gallery trình bày ảnh theo phong cách biên tập, Studio hỗ trợ tìm hiểu đặc tính kỹ thuật, còn Color Lab cho phép thử chỉnh màu mà không ghi đè ảnh gốc. Các phép phân tích hiện tại dựa trên xử lý ảnh và quy tắc có thể giải thích; dự án chưa tích hợp mô hình học máy.

## Mục lục

- [Tính năng và tiến độ](#tính-năng-và-tiến-độ)
- [Công nghệ](#công-nghệ)
- [Bắt đầu trên Windows](#bắt-đầu-trên-windows)
- [Gallery và nhật ký ảnh](#gallery-và-nhật-ký-ảnh)
- [Color Lab](#color-lab)
- [Studio và API](#studio-và-api)
- [Kiểm thử](#kiểm-thử)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Quyền riêng tư và giới hạn](#quyền-riêng-tư-và-giới-hạn)

## Tính năng và tiến độ

| Khu vực | Tình trạng hiện tại |
| --- | --- |
| Gallery | Nhập nhiều ảnh JPEG, PNG, WebP; lưu ảnh gốc và thumbnail trong IndexedDB; bố cục masonry, trạng thái tải/lỗi và đọc EXIF khả dụng. CSS responsive đã có, kiểm thử trực quan hồi quy còn cần thực hiện. |
| Photography Journal | Lightbox có điều hướng, trang chi tiết cục bộ, nhật ký nhập tay, bộ sưu tập và Film Recipe. Trải nghiệm portfolio vẫn đang được hoàn thiện. |
| Studio | Histogram, phân tích phân bố sáng, tương phản, màu, chỉ số độ nét tham khảo và gợi ý chỉnh sửa có giải thích. Chưa tự áp dụng chỉnh sửa hoặc dùng mô hình học máy. |
| Color Lab | Xem trước các điều chỉnh tông màu, màu sắc, HSL, Tone Curve và Film Grain; preset mô phỏng, Before/After, Reset và xuất PNG. Chưa hỗ trợ chỉnh RAW nâng cao hoặc xuất độ phân giải gốc. |

> **Tính năng đang phát triển:** phần lưu nháp và sao lưu Gallery mô tả bên dưới phụ thuộc vào các thay đổi frontend hiện chưa được commit cùng README này. Khi lấy riêng phiên bản đã commit, các tính năng đó có thể chưa có.

## Công nghệ

- **Frontend:** React, Vite, Tailwind CSS và JavaScript; đọc EXIF bằng `exifr`.
- **Backend:** Python 3.12, FastAPI và Pillow.
- **Lưu trữ Gallery:** IndexedDB trong trình duyệt; không cần dịch vụ lưu trữ bên ngoài.

## Bắt đầu trên Windows

Chuẩn bị Python 3.12, Node.js và npm. Cấu hình đã được thử với Python 3.12.10 64-bit và Node.js 26.13.1. Mở hai cửa sổ PowerShell tại thư mục gốc của dự án.

### 1. Khởi chạy backend

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Nếu máy dùng executable theo phiên bản thay vì Windows launcher, có thể dùng `python3.12.exe -m venv .venv` cho lệnh đầu tiên. Những lần chạy sau chỉ cần lệnh Uvicorn. Kiểm tra dịch vụ tại [API health](http://127.0.0.1:8000/api/health).

### 2. Khởi chạy frontend

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Mở [FujiFrame AI](http://127.0.0.1:5173). Những lần sau, chạy `npm.cmd run dev` trong thư mục `frontend`. Nhấn `Ctrl+C` ở từng terminal để dừng dịch vụ.

## Gallery và nhật ký ảnh

Trong Gallery, chọn **Thêm ảnh** hoặc kéo thả nhiều file JPEG, PNG hay WebP, tối đa **32 MiB và 64 triệu pixel mỗi ảnh**. Ảnh gốc và thumbnail được lưu cùng một giao dịch IndexedDB, tồn tại sau khi tải lại trang hoặc khởi động lại trình duyệt. **Xóa tất cả** yêu cầu xác nhận.

Mở một ảnh để xem lightbox; chọn **Chi tiết** để mở trang riêng với ảnh đầy đủ, nhật ký, EXIF và Film Recipe đã lưu. URL dạng hash hỗ trợ tải lại và nút Back/Forward mà không cần định tuyến trên server. Nếu ảnh không còn tồn tại, trang hiển thị lỗi và cho phép thử lại. Chỉnh sửa thông tin trong lightbox. Liên kết chỉ tham chiếu bản ghi trong trình duyệt hiện tại, không công khai hoặc chuyển ảnh sang thiết bị khác.

### EXIF và nhật ký

Khi có dữ liệu, Gallery đọc hãng và mẫu máy ảnh, ống kính, tiêu cự, khẩu độ, tốc độ màn trập, ISO và ngày chụp. Trường không có dữ liệu được bỏ qua; GPS và Fujifilm Film Recipe không được trích xuất hoặc suy đoán.

Trong lightbox, chọn **Chỉnh sửa nhật ký** để nhập tiêu đề, bộ sưu tập, địa điểm và mô tả; chọn **Lưu nhật ký** để lưu hoặc **Hủy** để bỏ bản nháp. Mỗi ảnh thuộc tối đa một bộ sưu tập có tên; bộ lọc chỉ liệt kê các bộ sưu tập đang có ảnh. Tiêu đề trống dùng tên file gốc. Thông tin nhập tay được lưu riêng với EXIF và không ghi lại ảnh gốc.

### Film Recipe

Chọn **Thêm recipe** bên dưới nhật ký, nhập các thông số đã biết và được máy hỗ trợ, sau đó chọn **Lưu recipe**. Mọi trường đều tùy chọn: Film Simulation, Dynamic Range, White Balance, WB Shift, Highlight/Shadow Tone, Color, Sharpness, Noise Reduction, Grain Effect, Color Chrome Effect, Color Chrome FX Blue và Clarity. Có thể ghi tên recipe và ghi chú hậu kỳ. Xóa hết các trường rồi lưu để xóa recipe mà không xóa ảnh.

Recipe được lưu với nguồn `manual`, tách khỏi EXIF và nhật ký. Giá trị bằng không và giá trị có dấu được giữ nguyên. Dự án chưa có cơ sở dữ liệu kiểm tra khả năng theo từng dòng máy, không giải mã Fujifilm MakerNotes và không suy đoán recipe từ màu ảnh. Lưu recipe không áp dụng chỉnh màu; ánh sáng và hậu kỳ cũng có thể ảnh hưởng đến ảnh cuối cùng.

### Khôi phục bản nháp cục bộ

Thông tin nhật ký và recipe đang nhập được sao lưu riêng vào IndexedDB sau mỗi thay đổi. Hãy đợi thông báo **Đã lưu bản nháp trên trình duyệt** trước khi đóng trang. Mở lại ảnh sẽ khôi phục từng biểu mẫu, kể cả nội dung chưa hoàn tất, khoảng trắng và trường đã xóa. Bản nháp không cập nhật dữ liệu chính thức: dùng **Lưu nhật ký** hoặc **Lưu recipe** để lưu; **Hủy** chỉ xóa bản nháp của biểu mẫu tương ứng.

Bản nháp nằm trong trường `drafts` của bản ghi ảnh, không cần nâng phiên bản cơ sở dữ liệu. Các thao tác ghi được xếp thứ tự; lưu chính thức và xóa bản nháp diễn ra trong cùng một giao dịch. Nếu thất bại, dữ liệu cũ và bản nháp vẫn còn để thử lại. Xóa ảnh cũng xóa bản nháp của ảnh đó. Ảnh gốc và EXIF không bị thay đổi.

Khi sao lưu gặp lỗi, biểu mẫu hiển thị **Thử lại bản nháp** và vẫn cho phép nhập hoặc thử lưu. Nếu tải bản nháp thất bại, việc chỉnh sửa tạm khóa đến khi thử lại thành công để tránh ghi đè dữ liệu chưa đọc; vẫn có thể đóng lightbox. Trong khi bản nháp đang tải, sao lưu, lưu hoặc hủy, lightbox ngăn đóng hoặc chuyển ảnh. Khi còn thay đổi chưa lưu, ứng dụng hỏi trước khi đóng hoặc chuyển ảnh, kể cả bằng bàn phím hay vuốt; xác nhận rời đi vẫn giữ bản nháp đã sao lưu. Khi tải lại hoặc rời trang, trình duyệt được yêu cầu hiện cảnh báo tiêu chuẩn nhưng có thể không hiển thị, nhất là trên mobile.

Bản nháp chỉ tồn tại trong cùng browser profile và origin. Đóng trang trước khi ghi xong có thể mất nội dung mới nhất; xóa hoặc bị trình duyệt thu hồi dữ liệu trang cũng làm mất bản nháp. Các tab dùng chung một bản nháp cho mỗi ảnh và biểu mẫu: lần sao lưu thành công cuối cùng có hiệu lực; lưu hoặc hủy sẽ xóa bản nháp chung. Các chỉnh sửa đồng thời không được gộp, vì vậy nên chỉ sửa một biểu mẫu trên một tab tại một thời điểm. Các tab Gallery khác được thông báo khi lưu dữ liệu chính thức.

### Sao lưu và khôi phục Gallery

Mở **Sao lưu thư viện**, chọn **Toàn bộ Gallery**, **Theo bộ sưu tập** hoặc **Chọn từng ảnh**, rồi chọn **Xuất bản sao lưu**. Lựa chọn này độc lập với bộ lọc Gallery. Số ảnh và dung lượng ảnh gốc được hiển thị trước khi xuất; kích thước cuối còn bao gồm manifest. Không thể xuất danh sách rỗng hoặc vượt giới hạn; với thư viện lớn, chọn và xuất từng đợt thủ công.

Mỗi lần xuất tạo một file `.fujiframe` chứa byte ảnh gốc, tên file, thời điểm nhập, nhật ký, bộ sưu tập, recipe nhập tay và bản nháp của các ảnh được chọn. File không chứa chỉnh sửa Color Lab hay kết quả Studio. Lựa chọn bị đặt lại khi tải lại trang. Kiểm tra file đã tải xuống hoàn tất trước khi sử dụng làm bản sao lưu.

Để khôi phục, mở Gallery trên trình duyệt đích, chọn **Chọn bản sao lưu**, kiểm tra số ảnh và kích thước, rồi chọn **Nhập … ảnh**. Ứng dụng kiểm tra cấu trúc, SHA-256 của từng ảnh, giải mã ảnh, tạo thumbnail mới và đọc EXIF khả dụng. ID, thumbnail URL và bản tóm tắt EXIF trong file không được tin dùng. Ảnh nhập nhận ID mới, không thay thế ảnh hiện có; nhập lại cùng file tạo bản sao trùng và liên kết ảnh cũ không trỏ đến bản ghi mới.

Toàn bộ ảnh được kiểm tra trước khi thêm trong một giao dịch IndexedDB; dữ liệu lỗi hoặc lỗi lưu trữ sẽ từ chối cả đợt. Sau khi nhập thành công, các tab Gallery khác được thông báo. Khi xuất, danh sách ID được chốt tại thời điểm nhấn nút; metadata và ảnh gốc đã chọn được đọc trong cùng một snapshot. Ảnh không chọn không được đọc; nếu ảnh đã chọn biến mất trước snapshot, xuất sẽ thất bại. Các chỉnh sửa ở tab khác sau snapshot không được đưa vào. Hãy đợi xác nhận sao lưu bản nháp trước khi xuất.

Định dạng phiên bản 1 hỗ trợ **1–500 ảnh**, tối đa **256 MiB mỗi file**, **32 MiB / 64 MP mỗi ảnh** và **4 MiB cho manifest**. Mọi xử lý diễn ra trong trình duyệt, không upload và không cần dependency mới, nhưng sử dụng bộ nhớ để kiểm tra và giải mã. Chưa có chia file tự động, loại trùng khi nhập, gộp dữ liệu, mã hóa hoặc mật khẩu.

File bắt đầu bằng mười byte ASCII `FUJIFRAME\n`, tiếp theo là độ dài manifest số nguyên không dấu 4 byte little-endian, JSON UTF-8 và các byte ảnh gốc nối tiếp. Manifest chứa `format: "fujiframe-gallery"`, `version: 1`, `createdAt` và danh sách `photos` có thứ tự. Mỗi mục gồm các trường nhập tay/bản nháp được cho phép, `size` và SHA-256 dạng hex chữ thường; vị trí ảnh được xác định theo thứ tự và kích thước. Phiên bản không hỗ trợ, giới hạn không hợp lệ, dữ liệu bị cắt hoặc byte dư đều bị từ chối. Lưu ảnh nhị phân tránh tăng kích thước do base64.

## Color Lab

Chọn hoặc kéo thả một ảnh JPEG, PNG hay WebP, tối đa **32 MiB / 64 MP**. Xử lý diễn ra trong trình duyệt, không gọi backend. Preview giữ tỷ lệ gốc, giới hạn cạnh dài **1.600 px** và dùng canvas sRGB 8-bit. Trình duyệt quyết định hướng ảnh, chuyển đổi màu và khung hình hiển thị của ảnh động; đây không phải trình sửa RAW hoặc wide-gamut.

- **Exposure** từ -3 đến +3 EV: giải mã sRGB sang ánh sáng tuyến tính, nhân với `2^EV`, giới hạn về [0,1] rồi mã hóa lại sRGB.
- **Contrast** từ -100 đến +100: áp dụng độ dốc `2^(contrast/100)` quanh trung điểm mã hóa 0,5 rồi giới hạn giá trị.
- **Highlights/Shadows** dùng độ lệch theo trọng số độ sáng; **Temperature/Tint** dịch các kênh màu đơn giản. **Saturation/Vibrance** và tám dải HSL hoạt động trong không gian HSL.
- Ba điểm **Tone Curve** điều chỉnh đầu ra tại 25%, 50% và 75%, nội suy tuyến tính giữa các điểm. **Film Grain** thêm nhiễu đơn sắc xác định. Alpha được giữ nguyên.

Các điều khiển là cách xử lý của dự án, không tái tạo chính xác Photoshop hay Fujifilm và không phục hồi vùng sáng đã bị cắt. Preset lấy cảm hứng từ Classic Chrome và Velvia chỉ là mô phỏng nghệ thuật. Chọn preset bắt đầu từ thiết lập trung tính; thay đổi slider chuyển sang chỉnh sửa tùy chỉnh.

Mỗi thay đổi bắt đầu từ cùng pixel preview chưa sửa. **Xem trước** tạm hiển thị ảnh chưa chỉnh; đổi slider trở lại ảnh đã chỉnh. **Reset** đưa các điều khiển về không. Chuyển tab giữ phiên hiện tại; thay hoặc gỡ ảnh hay tải lại trang sẽ xóa chỉnh sửa. Kết quả không cập nhật phân tích Studio hoặc dữ liệu Gallery và không ghi lại ảnh gốc hay metadata.

**Export PNG** tải ảnh preview đã chỉnh, kể cả khi đang xem ảnh trước chỉnh sửa. File xuất giới hạn ở độ phân giải preview, không chứa EXIF gốc và không thay thế ảnh nguồn.

## Studio và API

Trong AI Studio, chọn **Chọn ảnh** hoặc kéo thả một JPEG/PNG. Dùng **Đổi ảnh**, **Gỡ ảnh** hoặc **Thử đọc lại** để quản lý lựa chọn độc lập với Gallery. Chuyển giữa các khu vực giữ lựa chọn Studio trong phiên hiện tại.

1. React tạo preview cục bộ. Thay ảnh xóa kết quả cũ và hủy yêu cầu upload đang chờ từ giao diện.
2. Frontend gửi một trường multipart `file` tới `POST /api/images/upload`; Vite chuyển tiếp `/api` tới FastAPI trên loopback.
3. Backend nhận tối đa **32 MiB** và **64.000.000 pixel**. Pillow nhận diện định dạng từ nội dung, kiểm tra cấu trúc và giải mã trước khi trả metadata và phân tích. Chiều rộng/cao là lưới pixel lưu trữ trước khi xoay hiển thị theo EXIF.
4. File chỉ được xử lý trong phạm vi request; multipart parser có thể ghi tạm file lớn. Tải lại trang xóa lựa chọn Studio; ảnh Gallery vẫn nằm trong IndexedDB.

Ví dụ phần metadata từ một lần kiểm tra JPEG trước đây; response hiện còn có `analysis`:

```json
{"format": "JPEG", "width": 75, "height": 125, "size_bytes": 821}
```

| HTTP | Ý nghĩa |
| --- | --- |
| 200 | Đọc ảnh thành công. |
| 400 | Form multipart không hợp lệ hoặc có thêm file/trường văn bản. |
| 413 | Request, dung lượng file hoặc số pixel vượt giới hạn. |
| 415 | Không nhận diện được nội dung là định dạng ảnh được hỗ trợ. |
| 422 | Thiếu file, file rỗng hoặc file được nhận diện nhưng hỏng. |

### Histogram và phân bố sáng

`analysis` gồm `red`, `green`, `blue`, `brightness` (mỗi mảng 256 số đếm), `pixel_count`, `mean_brightness` từ 0–255 và `transparency_composited`. Tổng mỗi kênh bằng số pixel. Toàn bộ ảnh được tính theo các tile tối đa 1024 × 1024 để giới hạn bộ nhớ chuyển đổi bổ sung; bản thân việc giải mã vẫn cần bộ nhớ cho ảnh gốc.

Độ sáng dùng luma BT.601 làm tròn của Pillow, `Y′ = 0.299R + 0.587G + 0.114B`. Giá trị trung bình bằng tổng tích từng mức và số pixel ở mức đó, chia tổng số pixel. Đây là luma đã mã hóa, không phải độ chói tuyến tính hay điểm chất lượng nghệ thuật. Xem [tài liệu chuyển đổi của Pillow](https://pillow.readthedocs.io/en/stable/reference/Image.html#PIL.Image.Image.convert).

Alpha và transparency key được ghép trên nền trắng để đo nên có thể khác preview nền tối. PNG grayscale 16-bit được giảm xuống 8-bit theo tỷ lệ cố định, không tự kéo giãn; các định dạng khác dùng kênh 8-bit do Pillow giải mã. ICC nhúng không được chuyển đổi, vì vậy ảnh wide-gamut hoặc CMYK có thể khác preview quản lý màu. PNG động chỉ phân tích khung đầu. Mỗi biểu đồ dùng đỉnh riêng cho trục dọc và ghi rõ giá trị đỉnh.

`analysis.exposure` chứa `minimum`, `maximum` bao gồm cả hai đầu, `pixel_count` và `fraction` chưa làm tròn từ 0 đến 1. Giao diện hiển thị phần trăm và số đếm chính xác. Các khoảng là quy ước của dự án:

| Vùng | Mức luma |
| --- | --- |
| Shadows | 0–63 |
| Midtones | 64–191 |
| Highlights | 192–255 |
| Gần đen | 0–5 |
| Gần trắng | 250–255 |

Ba vùng lớn chia toàn bộ pixel; gần đen/trắng là tập con, không cộng thêm vào tổng. Phần trăm làm tròn có thể không bằng đúng 100%. Các tỷ lệ kế thừa giới hạn của histogram và không chứng minh cháy cảm biến, mất chi tiết, lỗi phơi sáng hay chất lượng nghệ thuật.

### Tương phản, màu và độ nét

`analysis.contrast` gồm độ lệch chuẩn tổng thể `standard_deviation` của luma 8-bit, `percentile_05`, `percentile_95` và hiệu `percentile_span`. Phân vị dùng nearest-rank: bin đầu tiên có tổng tích lũy đạt `ceil(p * pixel_count)`. Ảnh đồng mức có độ phân tán bằng không; ảnh có số pixel đen và trắng bằng nhau có độ lệch chuẩn 127,5. Khoảng phân vị giảm ảnh hưởng của các pixel cực trị thưa, nhưng không đảm bảo đúng 90% khi giá trị lặp lại. Đây là độ phân tán luma toàn ảnh, không phải tương phản cục bộ, dynamic range của cảnh hay đánh giá nghệ thuật.

`analysis.color` gồm trung bình `mean_red`, `mean_green`, `mean_blue` từ 0–255, `mean_saturation` từ 0–1 và `saturation` gồm 256 số đếm. Độ bão hòa được tính cho từng pixel bằng HSV 8-bit của Pillow rồi lấy trung bình, với trọng số bằng nhau. Trong HSV, S là `(max(R,G,B) - min(R,G,B)) / max(R,G,B)`, bằng không với màu đen và được lượng tử hóa 8-bit. Ảnh xám có độ bão hòa bằng không. Màu bão hòa đối lập có thể cho trung bình RGB trung tính; trung bình kênh không phải chẩn đoán cân bằng trắng.

`analysis.sharpness` gồm `rms_neighbor_difference` từ 0–255 hoặc null và `pair_count`: căn bậc hai của trung bình bình phương chênh lệch luma giữa pixel kề ngang/dọc, không đổi kích thước. Các cặp vượt ranh giới tile 1024 pixel được bỏ qua để giới hạn bộ nhớ. Ảnh grayscale 16-bit hoặc không có cặp kề trả null. Các chế độ khác dùng luma 8-bit đã ghép nền trắng. Đây là chỉ số chi tiết toàn ảnh, không phải kết luận lấy nét hay điểm chất lượng; nhiễu, tương phản, kết cấu, độ phân giải và hậu kỳ đều ảnh hưởng. Chỉ nên so sánh các cảnh và điều kiện xử lý tương đương.

Các phép đo tái sử dụng vòng lặp tile hoặc histogram, không giải mã ảnh lần hai và kế thừa giới hạn alpha, ICC, khung đầu và 16-bit tương ứng. Không có chỉnh tương phản, màu hay độ nét tự động.

### Gợi ý chỉnh sửa có giải thích

Response có `recommendations`, mỗi mục gồm `id`, `title`, `reason` và `consideration`. Quy tắc được tách trong `backend/app/services/recommendations.py`, đề xuất hướng chỉnh thay vì giá trị slider cụ thể:

- Vùng gần đen từ 10% trở lên: cân nhắc tăng Shadows nếu vùng tối không phải chủ ý.
- Vùng gần trắng từ 10% trở lên: cân nhắc giảm Highlights nếu vùng sáng không phải chủ ý.
- Khoảng luma P5–P95 lớn hơn 0 và nhỏ hơn 60, đồng thời độ lệch chuẩn dưới 20: cân nhắc tăng nhẹ Contrast.
- Độ bão hòa HSV trung bình lớn hơn 0 và nhỏ hơn 15%: cân nhắc tăng nhẹ Saturation. Ảnh đơn sắc hoàn toàn không nhận gợi ý này.

Đây là heuristic của dự án, không phải tiêu chuẩn nhiếp ảnh hay chẩn đoán lỗi. Lý do hiển thị phép đo và ngưỡng; hệ thống không hứa phục hồi chi tiết bị cắt, không suy đoán cân bằng trắng hoặc tăng nét từ trung bình kênh hay chênh lệch pixel kề. Có thể ẩn và khôi phục gợi ý trong kết quả hiện tại; đổi ảnh hoặc tải lại xóa lựa chọn đó. Không có gợi ý không có nghĩa ảnh hoàn hảo. Không điều chỉnh nào tự áp dụng hoặc ghi lên ảnh gốc; Color Lab hoạt động độc lập.

## Kiểm thử

Sau khi cài đặt, chạy từ thư mục gốc trong PowerShell. Test backend tự tạo ảnh trong bộ nhớ.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
Push-Location frontend
npm.cmd run build
npm.cmd test
Pop-Location
```

Test bao gồm các ngưỡng phân bố sáng, số pixel có trọng số, tổng các vùng, đầu vào không hợp lệ và serialization API. Test frontend kiểm tra, trong số các phần khác, xử lý màu, nhật ký, recipe và định dạng sao lưu.

Khi Vite đang chạy và các thay đổi frontend đang phát triển có mặt, mở [test lưu bản nháp Gallery](http://127.0.0.1:5173/tests/gallery-drafts.html) để chạy sáu kiểm tra IndexedDB: bảo toàn ảnh gốc/EXIF, bản nháp độc lập, lưu nguyên tử và rollback, đầu vào sai, ghi sau khi xóa ảnh. Mở [test sao lưu Gallery](http://127.0.0.1:5173/tests/gallery-backup.html) để chạy tám kiểm tra với PNG được tạo tự động, gồm xuất/nhập lặp, chỉ đọc blob đã chọn và rollback khi gặp lỗi. Các trang tự dọn fixture có ID riêng, chạy tách biệt với `npm test` và không nằm trong production build.

Để kiểm tra giao diện, dùng origin phát triển riêng, ví dụ Vite cổng 5174. Thử ba phạm vi xuất độc lập với bộ lọc Gallery; xác nhận bỏ chọn tất cả vô hiệu hóa xuất, nhập bản sao thử, mở lại bản nháp và kiểm tra file hỏng không làm thay đổi thư viện. Với biểu mẫu, chỉnh cả hai, đợi xác nhận sao lưu, tải lại và mở ảnh; kiểm tra khôi phục độc lập, hủy một bản nháp và lưu bản còn lại. Kiểm tra đóng/mở và chuyển ảnh trên desktop lẫn mobile. Các trường hợp lỗi lưu trữ hoặc ghi chậm cần fault injection trong trình duyệt; test service thành công không thay thế các kiểm tra tương tác này.

## Cấu trúc dự án

```text
backend/
  app/api/               API và xử lý request
  app/image_processing/  Đọc và đo ảnh bằng Pillow
  app/services/          Quy tắc gợi ý chỉnh sửa
  tests/                 Kiểm thử backend
frontend/
  src/components/        Giao diện React
  src/services/          Xử lý ảnh, lưu trữ và kết nối API
  src/hooks/             Hook cho giao diện
  tests/                 Trang kiểm thử IndexedDB trong trình duyệt
```

## Quyền riêng tư và giới hạn

- Gallery thuộc browser profile và origin hiện tại: `localhost` và `127.0.0.1` là hai thư viện riêng. Xóa dữ liệu trang hoặc chính sách thu hồi dung lượng có thể xóa ảnh và bản nháp. Luôn giữ ảnh nguồn riêng.
- Bản sao lưu chứa ảnh gốc với toàn bộ metadata nhúng, có thể bao gồm GPS, cùng địa điểm và bản nháp nhập tay. Giữ file riêng tư. SHA-256 giúp phát hiện hỏng dữ liệu ảnh ngoài ý muốn, không xác thực nguồn gốc hay ngăn chỉnh sửa nội dung.
- Ảnh Gallery và Color Lab được xử lý cục bộ trong trình duyệt; Studio gửi ảnh đến backend FastAPI cục bộ. Không có thao tác nào tự công khai ảnh.
- Phân tích là phép đo và quy tắc xác định, không đánh giá giá trị nghệ thuật. Ảnh high-key, low-key hay ít bão hòa có thể là lựa chọn có chủ ý.
