# LHK Tech - Sàn Thương Mại Điện Tử Thiết Bị & Sản Phẩm Công Nghệ

Hệ thống sàn thương mại điện tử chuyên biệt cho các thiết bị và sản phẩm công nghệ cao cấp (Laptop Gaming, Ultrabook, Flagship Smartphone, Màn hình đồ họa, Linh kiện PC & Gaming Gear), xây dựng theo kiến trúc phân tách rõ ràng giữa Frontend Single-Page Application (SPA) và Backend RESTful API.

---

## 🚀 Công Nghệ Sử Dụng

- **Frontend:**
  - **Framework & Ngôn ngữ:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
  - **Công cụ build:** [Vite](https://vite.dev/)
  - **Styling:** [Tailwind CSS v4](https://tailwindcss.com/)
  - **Bản đồ & Định vị:** [Leaflet](https://leafletjs.com/) + OpenStreetMap (OSM) & Nominatim Geocoding API (Miễn phí 100%, không cần API Key)
  - **Bộ icon:** [Lucide React](https://lucide.dev/)
  - **Điều hướng:** [React Router v7](https://reactrouter.com/)
  - **HTTP Client:** [Axios](https://axios-http.com/) & Native Fetch API
  - **State Management:** React Context API (`AuthContext`, `CartContext`, `WishlistContext`, `ToastContext`, `AuthModalContext`)
- **Backend & API:**
  - **Ngôn ngữ & Nền tảng:** PHP 8.x (chạy qua XAMPP Apache / PHP CLI)
  - **Kiến trúc:** RESTful API chuẩn hóa JSON (`json_success`, `json_error`), phân quyền theo 5 nhóm người dùng
  - **Cơ sở dữ liệu:** MySQL / MariaDB (kết nối PDO Singleton bảo mật chống SQL Injection)
  - **Trí tuệ nhân tạo:** Tích hợp **Google Gemini API** cho trợ lý ảo tư vấn công nghệ thông minh
  - **Thanh toán:** COD, VietQR thử nghiệm, VNPay Sandbox và PayPal SDK
  - **Dịch vụ Email:** SMTP qua TLS/SSL cho mã OTP khôi phục mật khẩu; email trạng thái đơn hàng tiếp tục dùng PHP `mail()`.
- **SEO & Social Sharing Prerender:**
  - Đường dẫn thân thiện chuẩn SEO (`/product/:slug`)
  - Server-Side Meta Injector (`Backend/api/common/seo_render.php`) kết hợp Apache `.htaccess` tự động nhận diện bot crawler (Facebook, Zalo, Googlebot) để render thẻ Open Graph / Twitter Card động.

---

## 📂 Cấu Trúc Thư Mục Dự Án

```text
E-COMMERCE/
├── .env                              # Cấu hình môi trường riêng (DB, SMTP, Gemini API, URLs)
├── .env.example                      # Mẫu cấu hình môi trường chuẩn
├── .gitignore
├── README.md                         # Tài liệu hướng dẫn cài đặt & vận hành dự án
│
├── Backend/                          # PHÂN HỆ BACKEND API (PHP + MySQL)
│   ├── config/                       # Cấu hình kết nối & tích hợp bên ngoài
│   │   ├── env.php                   # Nạp biến môi trường từ .env gốc
│   │   ├── database.php              # Kết nối PDO Singleton tập trung
│   │   ├── cors.php                  # Xử lý CORS và Session Cookie
│   │   ├── mail.php                  # Cấu hình thông tin gửi email
│   │   ├── vnpay_create.php          # Cấu hình tạo URL thanh toán VNPAY
│   │   └── vnpay_return.php          # Xử lý kết quả trả về từ VNPAY
│   ├── core/                         # Các hàm tiện ích cốt lõi
│   │   ├── response.php              # Helper JSON Response chuẩn
│   │   ├── auth_guard.php            # Middleware kiểm tra phiên & quyền hạn
│   │   ├── OrderMailService.php      # Dịch vụ gửi email đơn hàng tự động
│   │   └── SmtpMailer.php             # Gửi email OTP qua SMTP TLS/SSL
│   ├── migrations/                   # File SQL di chuyển CSDL & cập nhật cấu trúc
│   ├── storage/                      # Thư mục lưu trữ ảnh tải lên (tin nhắn chat...)
│   ├── scripts/                      # Công cụ dòng lệnh CLI (create_admin.php)
│   └── api/                          # HỆ THỐNG ENDPOINT API CHIA THEO PHÂN HỆ
│       ├── common/                   # [Public] Danh mục, sản phẩm, Flash Sale, AI Chatbot
│       ├── auth/                     # [Auth] Đăng nhập, đăng ký, đặt lại mật khẩu qua OTP
│       ├── customer/                 # [Customer] Sổ địa chỉ, đặt hàng, lịch sử đơn
│       ├── chat/                     # [Chat] Hội thoại, tin nhắn thời gian thực
│       ├── seller/                   # [Seller] Dashboard, sản phẩm, biến thể, đơn shop, doanh thu
│       ├── admin/                    # [Admin] Báo cáo chỉ số GMV, duyệt shop, duyệt sản phẩm
│       ├── vnpay_create_payment.php  # Cổng thanh toán VNPAY
│       ├── vnpay_callback.php        # Webhook IPN xử lý thanh toán VNPAY
│       └── verify_paypal.php         # Xác thực thanh toán PayPal quốc tế
│
└── Frontend/                         # PHÂN HỆ GIAO DIỆN (React 19 + TypeScript + Vite)
    ├── vite.config.ts                # Cấu hình Vite & Middleware
    ├── package.json                  # Khai báo thư viện phụ thuộc
    ├── public/                       # Tài nguyên tĩnh & file .htaccess
    └── src/
        ├── api/                      # Tầng gọi API Backend (axios client, chatApi, catalogApi...)
        ├── components/
        │   ├── common/               # AIChatWidget, TawkToChat, AuthRequiredModal
        │   └── map/                  # BỘ COMPONENT BẢN ĐỒ DÙNG CHUNG
        │       ├── LocationPickerModal.tsx  # Modal bản đồ chọn địa chỉ (Ghim + GPS + Geocoding)
        │       └── ShopLocationMap.tsx      # Hiển thị vị trí Showroom & dẫn đường Google Maps
        ├── contexts/                 # State toàn cục (Auth, Cart, Wishlist, Toast)
        ├── layouts/                  # Layout theo từng phân hệ (Customer, Seller, Admin, Auth)
        ├── modules/                  # Các trang chức năng theo phân hệ
        │   ├── auth/                 # Đăng nhập, đăng ký khách hàng, đăng ký người bán
        │   ├── customer/             # Home, Catalog, ProductDetail, Cart, Checkout, Showroom, Orders
        │   ├── chat/                 # ChatInboxPage (Hộp thư Live Chat giữa Khách & Shop)
        │   ├── seller/               # Dashboard, Products, Orders, Messages, Analytics
        │   └── admin/                # Dashboard, Users, Sellers, Products, Categories, Settings
        ├── routes/                   # Hệ thống định tuyến (AppRoutes & ProtectedRoute)
        ├── types/                    # Định nghĩa kiểu dữ liệu TypeScript
        └── utils/                    # Các hàm helper (định dạng tiền tệ VNĐ, xử lý chuỗi)
```

---

## 🌟 Các Phân Hệ & Tính Năng Hoàn Thiện

### 1. Phân Hệ Khách Hàng (Customer Storefront)
- **Trang chủ & Flash Sale (`/`):** Đồng hồ đếm ngược Flash Sale theo thời gian thực, danh sách deal sốc và banner công nghệ.
- **Danh Mục & Lọc Nâng Cao (`/catalog`):** Tìm kiếm thông minh (bỏ dấu tiếng Việt), lọc đa tiêu chí theo Hãng & Danh mục, sắp xếp giá bán.
- **Chi Tiết Sản Phẩm & SEO Friendly URL (`/product/:slug`):**
  - Đường dẫn thân thiện chuẩn SEO (Ví dụ: `/product/asus-rog-strix-scar-16`).
  - Tự động sinh thẻ Meta Open Graph hỗ trợ xem trước sinh động khi chia sẻ liên kết lên **Facebook / Zalo**.
  - Bộ chọn biến thể cấu hình linh hoạt (RAM, SSD, Màu sắc), cập nhật giá & tồn kho tương ứng.
  - Nút **"Nhắn tin với Shop"** kết nối trò chuyện trực tiếp với chủ gian hàng.
- **Bản Đồ Chọn Vị Trí Nhận Hàng Thông Minh (`/checkout`):**
  - Tích hợp nút **"🗺️ Chọn trên bản đồ"** ngay tại form địa chỉ giao hàng.
  - Cho phép khách hàng kéo thả ghim vị trí hoặc bấm **"Vị trí của tôi"** (GPS).
  - Tự động phân giải tọa độ thành địa chỉ chi tiết tiếng Việt (*Số nhà, Tên đường, Phường/Xã, Quận/Huyện, Tỉnh/Thành*) và điền ngược lại vào form.
  - Vẫn hỗ trợ nhập tay truyền thống song song 100%.
- **Thanh Toán Đa Phương Thức:**
  1. **COD**: Thanh toán tiền mặt khi nhận hàng.
  2. **VietQR (thử nghiệm)**: Hiển thị mã QR theo số tiền và mã đơn. Nút xác nhận hiện chưa đối soát giao dịch ngân hàng; xem lưu ý ở phần Thanh toán bên dưới.
  3. **VNPAY Sandbox**: Thanh toán qua thẻ ATM / Internet Banking / VNPAY-QR.
  4. **PayPal**: Thanh toán qua cổng quốc tế bằng thẻ Visa / MasterCard / PayPal.
- **Trang Showroom Trực Tiếp Miền Nam (`/showroom`):**
  - Hiển thị vị trí showroom chính của sàn tại Miền Nam trên bản đồ tương tác.
  - Tích hợp nút **"Chỉ đường trên Google Maps"** mở ứng dụng dẫn đường trực tiếp.
- **Hệ Thống Live Chat Khách Hàng ↔ Shop (`/customer/messages`):**
  - Trò chuyện trực tiếp với từng gian hàng, đính kèm hình ảnh thiết bị.
  - Chia sẻ trực tiếp thẻ sản phẩm hoặc đơn hàng cần khiếu nại/hỗ trợ ngay trong khung chat.
- **Trợ Lý Ảo LHKTech AI (Google Gemini):**
  - Chatbox nổi tư vấn cấu hình máy, gợi ý laptop gaming, đồ họa và giải đáp chính sách bảo hành.

### 2. Kênh Người Bán (Seller Center)
- **Đăng ký mở gian hàng (`/seller/register`):** Đăng ký thông tin shop (tên shop, số điện thoại, ngành hàng kinh doanh).
- **Quản lý sản phẩm & Kho hàng (`/seller/products`):** Thêm mới và chỉnh sửa thiết bị, tạo biến thể SKU, giá bán, tồn kho và hình ảnh.
- **Quản lý vị trí Kho / Showroom của Shop (`/seller/dashboard`):** Mỗi Shop có thể tự chọn và ghim vị trí kho xuất hàng của riêng mình trên bản đồ để khách hàng định vị điểm xuất phát đơn hàng.
- **Xử lý đơn hàng gian hàng (`/seller/orders`):** Tiếp nhận đơn hàng, duyệt giao đơn, cập nhật mã vận đơn riêng theo từng shop.
- **Hộp thư tư vấn bán hàng (`/seller/messages`):** Quản lý toàn bộ danh sách hội thoại khách hàng, nhận thông báo tin nhắn chưa đọc.
- **Lịch sử trạng thái đơn:** Backend ghi trạng thái cũ/mới, người đổi, lý do, mã vận đơn và thời gian trong cùng transaction khi người bán cập nhật đơn.
- **Báo cáo doanh thu & Phân tích (`/seller/analytics`):** Thống kê doanh thu ròng, cảnh báo sản phẩm sắp hết hàng ($\le 5$).

### 3. Kênh Quản Trị Viên (Admin Center)
- **Bảng điều khiển toàn sàn (`/admin/dashboard`):** Theo dõi tổng doanh số GMV, doanh thu đã giao, số lượng đơn hàng và biểu đồ so sánh giữa các gian hàng.
- **Quản lý & Điều chỉnh vị trí Showroom chính:** Admin có thể trực tiếp kéo ghim bản đồ hoặc cập nhật địa chỉ showroom của sàn ngay trên Dashboard; hệ thống sẽ tự động đồng bộ ngay lập tức sang trang `/showroom` của khách hàng.
- **Duyệt hồ sơ gian hàng (`/admin/sellers`):** Phê duyệt (`active`), từ chối (`rejected`), tạm khóa shop (`banned`) hoặc mở khóa.
- **Kiểm duyệt sản phẩm (`/admin/products`):** Kiểm tra thông số kỹ thuật, hình ảnh thiết bị trước khi cho phép mở bán công khai.
- **Quản lý người dùng (`/admin/users`):** Xem danh sách tài khoản, phân quyền vai trò và quản lý trạng thái hoạt động.

---

## 🗄️ Cấu Trúc Cơ Sở Dữ Liệu (`techecommercedb`)

Chạy `0000_base_schema.sql` rồi các migration phù hợp với trạng thái database. Hai bảng `conversations` và `messages` là cấu trúc chat cũ; các API hiện tại dùng `chat_conversations` và `chat_messages`. Ngoài các bảng dưới đây, migrations mới còn tạo bảng mã giảm giá, OTP và lịch sử trạng thái người bán.

| STT | Bảng Cơ Sở Dữ Liệu | Vai Trò & Nghiệp Vụ |
| :---: | :--- | :--- |
| 1 | `users` | Tài khoản khách hàng, người bán (`seller`) và quản trị viên (`admin`) |
| 2 | `user_addresses` | Sổ địa chỉ nhận hàng của khách |
| 3 | `categories` | Danh mục thiết bị công nghệ đa cấp (`parent_id`) |
| 4 | `brands` | Thương hiệu công nghệ chính hãng (Apple, ASUS, Dell, MSI, Nvidia...) |
| 5 | `products` | Sản phẩm chính, tên, slug SEO, mô tả, thông số kỹ thuật JSON, `seller_id` |
| 6 | `product_variants` | Biến thể cấu hình SKU (giá bán, giá so sánh, tồn kho, RAM/SSD/Màu sắc) |
| 7 | `carts` | Giỏ hàng của người dùng |
| 8 | `cart_items` | Danh sách sản phẩm và số lượng trong giỏ hàng |
| 9 | `orders` | Đơn hàng, mã đơn, phí và phương thức vận chuyển, giảm giá, địa chỉ giao hàng, trạng thái xử lý |
| 10 | `order_items` | Snapshot tên sản phẩm, cấu hình biến thể và giá bán gắn với từng shop |
| 11 | `payments` | Lịch sử giao dịch thanh toán (COD, VietQR, VNPAY, PayPal) |
| 12 | `flash_sales` | Chiến dịch giờ vàng giảm giá (Khung giờ bắt đầu & kết thúc) |
| 13 | `flash_sale_items` | Sản phẩm tham gia Flash Sale (Giá ưu đãi, giới hạn số lượng) |
| 14 | `wishlists` | Danh sách sản phẩm được khách hàng lưu yêu thích |
| 15 | `inventory_logs` | Lịch sử biến động kho (Tự động trừ tồn kho khi phát sinh đơn hàng) |
| 16 | `seller_order_status` | Trạng thái xử lý và mã vận đơn riêng theo từng gian hàng trong đơn |
| 17 | `chat_conversations` | Hội thoại Live Chat riêng biệt giữa khách hàng và từng shop |
| 18 | `chat_messages` | Nội dung tin nhắn chat, ảnh đính kèm, thẻ chia sẻ sản phẩm / đơn hàng |
| 19 | `conversations` | Bảng hội thoại chat cũ, chưa được API hiện tại sử dụng |
| 20 | `messages` | Bảng tin nhắn chat cũ, chưa được API hiện tại sử dụng |
| 21 | `transactions` | Chi tiết giao dịch từ cổng thanh toán, gồm mã giao dịch và tiền tệ |
| 22 | `coupons` | Mã giảm giá và điều kiện áp dụng |
| 23 | `coupon_usages` | Lần sử dụng mã giảm giá theo đơn và khách hàng |
| 24 | `password_reset_otps` | OTP đặt lại mật khẩu |
| 25 | `seller_order_status_history` | Lịch sử chuyển trạng thái đơn theo từng người bán |

---

## 🛠️ Hướng Dẫn Cài Đặt & Khởi Chạy Dự Án

### 1. Yêu cầu môi trường & Phần mềm cần cài
Trước khi cài đặt, hãy đảm bảo máy tính của bạn đã cài đặt các phần mềm sau:
- **Node.js**: Phiên bản **v20.x** hoặc **v22.x** trở lên ([Tải tại đây](https://nodejs.org/)).
- **XAMPP**: Bao gồm Apache 2.4, MySQL / MariaDB và PHP **8.1** trở lên ([Tải tại đây](https://www.apachefriends.org/)).
- **Git**: Dùng để quản lý mã nguồn.

### 2. Cấu hình Extension PHP (Bắt buộc)
Mở file cấu hình **`php.ini`** trong thư mục XAMPP (`C:\xampp\php\php.ini`) và đảm bảo các dòng sau **không có dấu chấm phẩy (`;`) ở đầu**:
```ini
extension=pdo_mysql
extension=curl
extension=openssl
extension=mbstring
extension=fileinfo
```
> Sau khi chỉnh sửa, lưu file và **Restart Apache** trong XAMPP Control Panel.

### 3. Thiết lập Cơ sở dữ liệu MySQL
1. Mở **XAMPP Control Panel**, bấm **Start** cả **Apache** và **MySQL**.
2. Mở trình duyệt truy cập phpMyAdmin: `http://localhost/phpmyadmin`.
3. Tạo một Database mới có tên: **`techecommercedb`**. Các bảng trong schema dùng collation `utf8mb4_general_ci`.
4. Với database mới, chạy lần lượt các file sau trong phpMyAdmin:
   1. `Backend/migrations/0000_base_schema.sql`
   2. `Backend/migrations/20261118_shop_chat.sql`
   3. `Backend/migrations/20261118_chat_enhancements.sql`
   4. `Backend/migrations/20261118_chat_replies_and_delete.sql`
   5. `Backend/migrations/20261126_transactions.sql`
   6. `Backend/migrations/20261201_password_reset_otps.sql`
   7. `Backend/migrations/20261214_product_created_at_local.sql` (chỉ chạy một lần trên database local cũ còn thiếu `products.created_at`; không chạy trên Alwaysdata đã có cột hoặc database tạo từ baseline mới)
   8. `Backend/migrations/20261215_product_featured.sql` (chỉ chạy một lần trên database cũ còn thiếu `products.is_featured`; database tạo từ baseline mới đã có cột)
   9. `Backend/migrations/20261215_coupons.sql` (chạy một lần trước khi dùng voucher; tạo `coupons`, `coupon_usages` và cột giảm giá trong `orders`)
   10. `Backend/migrations/20261217_order_shipping_and_status_history.sql` (chạy một lần trước khi dùng phương thức vận chuyển và lịch sử trạng thái; thêm `orders.shipping_method` và tạo `seller_order_status_history`)

   File baseline chỉ tạo cấu trúc, không chèn dữ liệu mẫu; database mới sẽ chưa có sản phẩm hay tài khoản demo. Với database đã được tạo từ `techecommercedb.sql`, **không chạy lại baseline**. Kiểm tra bảng/cột đã có trước khi chạy từng migration; đặc biệt câu `ALTER TABLE` thêm cột sẽ báo lỗi nếu chạy lần hai. Hãy sao lưu database trước khi áp dụng migration. Workflow triển khai mã nguồn **không tự chạy migration**.

### 4. Cấu hình file môi trường `.env`
Tạo một file có tên **`.env`** tại thư mục gốc `E-COMMERCE/` (sao chép nội dung từ `.env.example`):
```env
# Kết nối Cơ sở dữ liệu
DB_HOST=localhost
DB_PORT=3306
DB_NAME=techecommercedb
DB_USER=root
DB_PASS=

# Cấu hình địa chỉ URL
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
VITE_API_URL=http://localhost/TechMart/Backend/api

# Khóa Google Gemini (cho trợ lý ảo AI Chatbot)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash

# Cấu hình SMTP (bắt buộc để gửi OTP đặt lại mật khẩu)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your_store_gmail@gmail.com
MAIL_PASSWORD=your_google_app_password
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=your_store_gmail@gmail.com
MAIL_FROM_NAME=LHK Tech
```

`VITE_API_URL` và các biến `VITE_*` dùng cho frontend phải có mặt khi Vite build. Nếu chạy frontend từ thư mục `Frontend/`, có thể sao chép `Frontend/.env.example` thành `Frontend/.env.local` và chỉnh URL API cho đúng đường dẫn Apache của máy. Không commit các file `.env` chứa khóa hoặc mật khẩu.

Các tích hợp tùy chọn:

| Biến | Dùng cho |
|---|---|
| `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL` | VNPay Sandbox ở backend |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `VITE_PAYPAL_CLIENT_ID` | PayPal Sandbox; `VITE_PAYPAL_CLIENT_ID` là giá trị công khai khi build frontend |
| `VIETQR_BANK_ID`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME` | Tài khoản nhận hiển thị trong QR; kiểm tra kỹ trước khi thử thanh toán |
| `VITE_ZALO_URL`, `VITE_MESSENGER_URL`, `VITE_SUPPORT_HOTLINE` | Kênh hỗ trợ hiển thị trong frontend |

### Trạng thái thanh toán VietQR hiện tại

VietQR đang phục vụ **thử nghiệm luồng giao diện**. Backend tạo ảnh QR theo thông tin tài khoản, số tiền và mã đơn, nhưng **chưa kết nối API/webhook báo tiền vào**. Nút “Tôi đã chuyển khoản” hiện đặt trạng thái `paid` theo thao tác của khách, không chứng minh ngân hàng đã nhận tiền. Không dùng trạng thái này để giao hàng hoặc đối soát đơn thật. Nếu đưa website cho khách mua hàng thật, hãy tắt lựa chọn VietQR cho đến khi có bước xác minh giao dịch đáng tin cậy. URL/tài khoản mẫu trong mã phải được thay bằng cấu hình thật trước khi thử chuyển tiền.

#### Tạo App Password cho Gmail gửi OTP

`MAIL_USERNAME` và `MAIL_FROM_ADDRESS` là cùng một Gmail do cửa hàng quản lý, dùng để **gửi email đi**. Khách không cần kết nối Gmail của họ; khi khách yêu cầu đặt lại mật khẩu, hệ thống gửi OTP đến email đã đăng ký trong sàn.

1. Đăng nhập vào Gmail của cửa hàng và bật **Xác minh 2 bước** trong phần Bảo mật Tài khoản Google.
2. Mở [trang Mật khẩu ứng dụng Google](https://myaccount.google.com/apppasswords), đặt tên như `LHK Tech SMTP`, rồi tạo mật khẩu ứng dụng.
3. Điền Gmail cửa hàng vào `MAIL_USERNAME` và `MAIL_FROM_ADDRESS`. Điền App Password vào `MAIL_PASSWORD`; nếu Google hiển thị mật khẩu thành các nhóm có dấu cách, bỏ dấu cách và nhập liền các ký tự.
4. Lưu các giá trị thật trong `.env` cục bộ. Không đưa App Password vào README, Git hoặc chat. Dùng App Password, không dùng mật khẩu đăng nhập Gmail thông thường.

Nếu trang Mật khẩu ứng dụng không khả dụng, tài khoản Google có thể không hỗ trợ tính năng này, ví dụ một số tài khoản cơ quan/trường học hoặc tài khoản bật Advanced Protection.

#### Thử luồng đặt lại mật khẩu

Trước khi thử, chạy migration `Backend/migrations/20261201_password_reset_otps.sql` trên database nếu bảng `password_reset_otps` chưa tồn tại. Sau đó mở `/forgot-password`, nhập email đã đăng ký, kiểm tra hộp thư đến và Spam, rồi nhập OTP cùng mật khẩu mới. OTP có hiệu lực 10 phút và chỉ dùng được một lần.

### 5. Kết nối Backend với Apache XAMPP
Để Apache của XAMPP nhận diện được thư mục mã nguồn Backend, mở **Command Prompt (cmd) với quyền Administrator** và chạy lệnh tạo liên kết:
```cmd
mklink /J "C:\xampp\htdocs\TechMart" "C:\duong-dan-den\E-COMMERCE"
```
Thay đường dẫn thứ hai bằng đường dẫn tuyệt đối đến bản clone của bạn. Nếu đã đặt dự án trực tiếp trong `htdocs`, không cần tạo liên kết. Đường dẫn `TechMart` phải khớp với `VITE_API_URL`.
> Kiểm tra kết nối Backend bằng cách mở trình duyệt truy cập:  
> `http://localhost/TechMart/Backend/api/common/products.php`. Nếu trả về chuỗi JSON thì Backend đã hoạt động chính xác.

### 6. Cài đặt thư viện & Khởi chạy Giao diện Frontend
Mở cửa sổ Terminal tại thư mục `Frontend` và thực hiện các lệnh:

```powershell
# Di chuyển vào thư mục Frontend
cd Frontend

# Cài đặt toàn bộ thư viện phụ thuộc (bao gồm React, Tailwind CSS, Leaflet...)
npm install

# Khởi chạy máy chủ phát triển Frontend
npm run dev
```

Sau khi chạy lệnh, mở trình duyệt truy cập: **`http://localhost:3000`**.

Để kiểm tra mã trước khi đẩy lên GitHub, chạy `npm run lint` và `npm run build` trong `Frontend/`; với các file PHP vừa sửa, chạy `php -l <đường-dẫn-file.php>`.

---

## 👥 Hướng Dẫn Tạo & Quản Trị Tài Khoản

Hệ thống được thiết kế khởi đầu luôn ở trạng thái **Khách vãng lai** để đảm bảo tính bảo mật. Bạn có thể chủ động tạo các tài khoản theo nhu cầu:

### 1. Khởi tạo tài khoản Quản trị viên (Admin) đầu tiên
Để tạo tài khoản Admin chính thức và an toàn trực tiếp vào cơ sở dữ liệu, mở Terminal tại thư mục gốc và chạy lệnh CLI:
```powershell
php Backend/scripts/create_admin.php admin@lhktech.vn "Quản Trị Viên LHK"
```
- Hệ thống sẽ yêu cầu bạn nhập mật khẩu quản trị (tối thiểu 12 ký tự).
- Mật khẩu sẽ được mã hóa chuẩn `bcrypt` an toàn và kích hoạt ngay trạng thái `active`.
- Sau khi tạo xong, đăng nhập tại trang `/login` để truy cập vào kênh quản trị `/admin/dashboard`.

### 2. Đăng ký tài khoản Khách hàng (Customer)
- Truy cập trực tiếp đường dẫn `/register`.
- Điền đầy đủ Họ tên, Email, Mật khẩu và bấm Đăng ký. Tài khoản sẽ được kích hoạt ngay lập tức để mua sắm.

### 3. Đăng ký tài khoản Người bán (Seller)
- Truy cập đường dẫn `/seller/register`.
- Nhập thông tin gian hàng (Tên shop, hotline, địa chỉ kho).
- Sau khi gửi đơn đăng ký, đăng nhập tài khoản **Admin** vào mục **Duyệt Gian Hàng (`/admin/sellers`)** để bấm **Phê Duyệt** kích hoạt gian hàng đi vào hoạt động.

---

## CI/CD và triển khai lên Alwaysdata

Workflow được cấu hình trong [`.github/workflows/alwaysdata.yml`](.github/workflows/alwaysdata.yml). Các thay đổi được triển khai tự động từ nhánh `main` khi biến `ALWAYSDATA_DEPLOY_ENABLED` có giá trị chuỗi `true` và các bước kiểm tra trước deploy thành công.

### Điều kiện chạy workflow

| Thao tác trên GitHub | Chạy CI | Deploy lên Alwaysdata |
|---|---|---|
| Push hoặc merge code vào `main` | Có | Có khi bật biến deploy |
| Mở hoặc cập nhật pull request có nhánh đích `main` | Có | Bỏ qua bước deploy |
| Push lên nhánh khác và chưa có pull request vào `main` | Bỏ qua | Bỏ qua |
| Chạy thủ công bằng **Actions → CI/CD Alwaysdata → Run workflow** | Có | Chỉ thực hiện khi chọn `main` và bật biến deploy |

Khi push lên nhánh đang có pull request vào `main`, GitHub chạy lại CI cho pull request đó. Thành viên có thể làm việc trên nhánh riêng, mở pull request vào `main`, kiểm tra kết quả CI rồi merge để cập nhật website.

### Các bước kiểm tra và phát hành

1. Checkout mã nguồn và thiết lập Node.js 22.
2. Kiểm tra biến build frontend, cài dependencies bằng `npm ci` theo `Frontend/package-lock.json`.
3. Chạy `npm run lint` và `npm run build` trong thư mục `Frontend`.
4. Thiết lập PHP 8.3 và kiểm tra cú pháp các file PHP trong `Backend` bằng `php -l`.
5. Khi đủ điều kiện deploy, xác thực cấu hình Alwaysdata và kết nối SSH bằng private key cùng host key đã cấu hình.
6. Đồng bộ `Frontend/dist` vào thư mục website, đồng bộ `Backend` vào thư mục backend trên server.
7. Kiểm tra HTTP của trang chủ và API `common/products.php` sau deploy.

Kết quả CI cho biết mã nguồn vượt qua lint, build và kiểm tra cú pháp. Việc nghiệm thu thanh toán, địa chỉ, đơn hàng, chat và các chức năng khác vẫn cần kiểm thử nghiệp vụ riêng. Bước kiểm tra sau deploy hiện xét khả năng truy cập HTTP của hai URL trên.

### Cấu hình GitHub Actions

Trong repository GitHub, mở **Settings → Secrets and variables → Actions** để cấu hình các giá trị sau.

| Repository variable | Mục đích |
|---|---|
| `VITE_API_URL` | URL gốc API của môi trường deploy, kết thúc bằng `/Backend/api` |
| `VITE_PAYPAL_CLIENT_ID` | Client ID công khai dùng cho PayPal phía frontend |
| `ALWAYSDATA_DEPLOY_ENABLED` | Đặt `true` để bật các bước deploy trên `main` |
| `ALWAYSDATA_HOST` | Host SSH của Alwaysdata |
| `ALWAYSDATA_USER` | Tên tài khoản SSH |
| `ALWAYSDATA_ROOT_DIR` | Đường dẫn thư mục gốc website trên server |
| `ALWAYSDATA_KNOWN_HOSTS` | Bản ghi host key SSH đã được xác minh của server |

Thêm repository secret `ALWAYSDATA_SSH_PRIVATE_KEY` chứa private key cho tài khoản triển khai. Cấu hình hiện dùng SSH qua cổng 22 và bật `StrictHostKeyChecking`.

Các biến `VITE_*` được đưa vào frontend lúc build và có thể được đọc từ trình duyệt. Giữ thông tin kết nối database, PayPal secret, SMTP và các khóa backend trong cấu hình môi trường trên server. Workflow yêu cầu cả `VITE_API_URL` và `VITE_PAYPAL_CLIENT_ID` để chạy build, kể cả khi tắt deploy.

### Dữ liệu và cấu hình trên server

Quá trình đồng bộ giữ lại `.env` tại thư mục gốc website, `.env` trong `Backend`, thư mục `.well-known` và dữ liệu trong `Backend/storage`. File kiểm soát truy cập `Backend/storage/chat/.htaccess` được đồng bộ riêng. Các file mã nguồn khác trong phạm vi đồng bộ có thể bị xóa trên server khi đã bị xóa khỏi bản phát hành.

`Frontend/public/.htaccess` được Vite chép vào `Frontend/dist` và đưa lên thư mục gốc website khi deploy. File này phục vụ SPA routing, metadata sản phẩm cho crawler và cấu hình cache. Quy tắc cache của `index.html` yêu cầu trình duyệt kiểm tra lại tài nguyên với server để nhận bản frontend mới.

### Cập nhật database

Workflow hiện triển khai frontend và backend. Migration và script SQL được thực thi riêng trong phpMyAdmin hoặc bằng công cụ quản trị database.

1. Sao lưu và chọn đúng database cần cập nhật.
2. Mở tab **SQL**, dán toàn bộ nội dung script hoặc dùng chức năng **Import**.
3. Chạy theo thứ tự phụ thuộc của script và kiểm tra kết quả trước khi tiếp tục.
4. Kiểm tra lại dữ liệu qua API và giao diện sau khi hoàn tất.

Thay đổi bằng SQL có hiệu lực trên database đã chọn ngay khi transaction được commit. Commit/push một file SQL giúp lưu và chia sẻ script trong Git. Muốn áp dụng dữ liệu trong file đó, cần thực thi script trên database tương ứng.

### Theo dõi sau khi cập nhật

- Mở tab **Actions**, chọn lần chạy tương ứng với commit để xem kết quả CI và deploy.
- Kiểm tra trang chủ, URL sản phẩm trực tiếp và API trên Alwaysdata sau khi workflow thành công.
- Nếu dữ liệu hiển thị khác dự kiến, đối chiếu số bản ghi, trạng thái sản phẩm, trạng thái seller và cấu hình database của backend.
- Nếu giao diện còn hiển thị bản cũ, thử **Ctrl + F5** hoặc cửa sổ ẩn danh và đối chiếu phiên bản đã deploy.
