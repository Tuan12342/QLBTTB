# Duyệt yêu cầu sửa chữa tại VICEM

Mở [Yêu cầu](http://localhost:3000/app/requests) trên máy chạy Atlas. Mỗi tên đăng nhập trong bảng dưới đây cần thêm đuôi `@vicem.test`.

| Xưởng | Kỹ thuật viên lập phiếu | Quản đốc | Phó quản đốc |
|---|---|---|---|
| Sửa chữa | xsc | qd.xsc | pqd.xsc |
| Nguyên liệu | xnl | qd.xnl | pqd.xnl |
| Xi Măng | xxm | qd.xxm | pqd.xxm |
| Bột Liệu | xbl | qd.xbl | pqd.xbl |
| Clinker | xclk | qd.xclk | pqd.xclk |
| Khai Thác Mỏ | xkt | qd.xkt | pqd.xkt |

1. Kỹ thuật viên chọn **+ Yêu cầu**, nhập tiêu đề, mô tả và gửi. Xưởng lập phiếu được xác định từ tài khoản. Có thể sửa hoặc xóa trước khi cấp xưởng duyệt.
2. Quản đốc hoặc phó quản đốc cùng xưởng mở phiếu, kiểm tra nội dung và chọn **Duyệt và chuyển Phòng Kỹ thuật**. Chỉ một người cần duyệt. Sau bước này nội dung bị khóa.
3. Tài khoản `pkt@vicem.test` mở phiếu trong mục **Yêu cầu** và chọn **Duyệt cấp Phòng Kỹ thuật**. Người lập nhận thông báo. Nếu đang mở danh sách, chọn **Làm mới**.
4. Kiểm tra tên người duyệt và thời điểm ở hai dòng trong chi tiết yêu cầu. [Phiếu R000001](http://localhost:3000/app/requests/100061) là ví dụ đã hoàn tất hai bước.

## Phạm vi

Quy trình áp dụng cho yêu cầu mới của sáu tài khoản lập phiếu. Phiếu cũ và yêu cầu từ các nguồn khác giữ cách xử lý của Atlas. Phê duyệt xong không tự phát hành phiếu công việc, không tự thay đổi trạng thái thiết bị hay số tồn.

Các tài khoản nghiệp vụ dùng vai trò cơ sở **Người yêu cầu**. Bảng `workshop_reviewer` xác định nhiệm vụ riêng cùng với tư cách thành viên nhóm trong `t_team_user_associations`. Đổi vai trò chung trên giao diện không tự chuyển nhiệm vụ duyệt. Khi thay người phụ trách cần cập nhật cả nhóm và phân công tương ứng. Không dùng chung tài khoản khi cần truy vết đến từng cá nhân.

Phiên bản này hỗ trợ duyệt thuận hai cấp. Nếu nội dung chưa đúng, liên hệ người lập trước khi ký. Chưa có thao tác trả lại sau khi đã ký.
