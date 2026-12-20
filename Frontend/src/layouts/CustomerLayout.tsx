import React, { useEffect, useState } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart,
  Search,
  User as UserIcon,
  ShieldCheck,
  Truck,
  Headphones,
  RefreshCw,
  Cpu,
  Laptop,
  Smartphone,
  Layers,
  LogOut,
  ChevronDown,
  Heart,
  Package,
  Store,
  MessageCircle,
  History,
  X
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useCart } from '../contexts/CartContext';
import { useWishlist } from '../contexts/WishlistContext';
import { useAuthModal } from '../contexts/AuthModalContext';
import { AIChatWidget } from '../components/common/AIChatWidget';
import { TawkToChat } from '../components/common/TawkToChat';
import { SupportChannelsWidget } from '../components/common/SupportChannelsWidget';
import { MailchimpSubscribeForm } from '../components/common/MailchimpSubscribeForm';
import { ChatNotificationLink } from '../modules/chat/components/ChatNotificationLink';
import { platformSettingsApi } from '../api/platformSettingsApi';

export const CustomerLayout: React.FC = () => {
  const { user, logout, isAdmin, isSeller } = useAuth();
  const { showToast } = useToast();
  const { totalCount } = useCart();
  const { totalWishlistCount } = useWishlist();
  const { openAuthModal } = useAuthModal();
  const [searchQuery, setSearchQuery] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [supportHotline, setSupportHotline] = useState('1900 8888');
  const [supportEmail, setSupportEmail] = useState('hotro@lhktech.vn');
  const [platformName, setPlatformName] = useState('LHK Tech Platform');

  useEffect(() => {
    platformSettingsApi.get().then(settings => {
      setSupportHotline(settings.supportHotline);
      setSupportEmail(settings.supportEmail);
      setPlatformName(settings.platformName);
    }).catch(() => {});
  }, []);

  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const selectedCategory = searchParams.get('cat');

  useEffect(() => {
    const urlQuery = new URLSearchParams(location.search).get('q') ?? '';
    setSearchQuery(urlQuery);
  }, [location.search]);

  const navClass = (active: boolean) =>
    'flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ' +
    (active ? 'bg-blue-100 text-blue-700 font-bold shadow-sm' : 'hover:bg-blue-50 hover:text-blue-700');

  const navigateCatalogWithQuery = (rawQuery: string) => {
    const nextParams = new URLSearchParams(location.search);
    const trimmed = rawQuery.trim();

    if (trimmed) {
      nextParams.set('q', trimmed);
    } else {
      nextParams.delete('q');
    }

    const queryString = nextParams.toString();
    const targetUrl = queryString ? `/catalog?${queryString}` : '/catalog';

    if (location.pathname + location.search !== targetUrl) {
      navigate(targetUrl);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigateCatalogWithQuery(searchQuery);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = e.target.value;
    setSearchQuery(nextValue);

    if (nextValue.trim() === '' && location.pathname === '/catalog') {
      navigateCatalogWithQuery('');
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    if (location.pathname === '/catalog') {
      navigateCatalogWithQuery('');
    }
  };

  const handleWishlistClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      openAuthModal(
        'Danh sách yêu thích',
        'Vui lòng đăng nhập hoặc đăng ký tài khoản để xem và quản lý danh sách sản phẩm công nghệ yêu thích của bạn.'
      );
    }
  };

  const handleCartClick = (e: React.MouseEvent) => {
    if (!user) {
      e.preventDefault();
      openAuthModal(
        'Giỏ hàng',
        'Vui lòng đăng nhập hoặc đăng ký tài khoản để truy cập giỏ hàng và tiến hành thanh toán đơn hàng.'
      );
    }
  };

  const handleLogout = async () => {
    setShowUserMenu(false);
    try {
      await logout();
    } catch {
      showToast('Đã thoát khỏi giao diện nhưng chưa thể kết thúc phiên trên máy chủ.', 'error');
    }
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* 1. Top Announcement Bar */}
      <div className="bg-slate-900 text-slate-300 text-xs py-2 px-4 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% Chính hãng phân phối
            </span>
            <span className="hidden md:inline">|</span>
            <span className="hidden md:flex items-center gap-1">
              <Truck className="w-3.5 h-3.5" /> Giao hỏa tốc 2H nội thành
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                to="/admin/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
              >
                <span>👑 Quay về Bảng Quản Trị Admin</span>
              </Link>
            )}
            {isSeller && (
              <Link
                to="/seller/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-sm"
              >
                <span>🏪 Quay về Kênh Người Bán</span>
              </Link>
            )}
            <span className="text-slate-400 hidden sm:inline">
              Hotline hỗ trợ: <strong className="text-white">{supportHotline}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Main Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link to="/" className="flex items-center group py-0.5" title="LHK Tech - Trang chủ">
            <img
              src="/logo-lhk-tech.png"
              alt="LHK Tech"
              className="h-10 w-auto object-contain transition-transform group-hover:scale-105"
            />
          </Link>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="flex-1 max-w-xl hidden md:block">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Tìm laptop gaming, iPhone 16, card đồ họa RTX, bàn phím cơ..."
                className="w-full pl-10 pr-28 py-2.5 rounded-full border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition-all shadow-inner"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Xóa từ khóa tìm kiếm"
                    title="Xóa từ khóa"
                    className="w-7 h-7 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full text-xs font-semibold shadow transition-colors cursor-pointer"
                >
                  Tìm kiếm
                </button>
              </div>
            </div>
          </form>

          {/* Right Action Icons */}
          <div className="flex items-center gap-3">
            <Link
              to="/wishlist"
              onClick={handleWishlistClick}
              className="relative p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-1.5"
              title="Danh sách yêu thích"
            >
              <div className="relative">
                <Heart className="w-5 h-5 text-slate-700" />
                {user && totalWishlistCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow">
                    {totalWishlistCount}
                  </span>
                )}
              </div>
              <span className="hidden xl:inline text-xs font-medium text-slate-600">Yêu thích</span>
            </Link>

            {user && !isSeller && !isAdmin && (
              <ChatNotificationLink isSeller={false} />
            )}

            <Link
              to="/cart"
              onClick={handleCartClick}
              className="relative p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2"
              title="Giỏ hàng"
            >
              <div className="relative">
                <ShoppingCart className="w-6 h-6 text-slate-700" />
                {user && totalCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-blue-600 text-white text-[11px] font-bold rounded-full flex items-center justify-center shadow">
                    {totalCount}
                  </span>
                )}
              </div>
              <span className="hidden lg:inline text-xs font-medium text-slate-600">Giỏ hàng</span>
            </Link>

            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

            {user ? (
              <div className="relative flex items-center gap-1">
                <Link
                  to="/account"
                  onClick={() => setShowUserMenu(false)}
                  className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 transition-colors text-left"
                  aria-label="Xem thông tin tài khoản"
                >
                  <div className="w-9 h-9 rounded-full bg-slate-200 overflow-hidden ring-2 ring-blue-500/20">
                    <img src={user.avatar || '/avatar-default.svg'} alt={user.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-800 line-clamp-1">{user.name}</div>
                    <div className="text-[10px] text-slate-500 uppercase font-medium">{user.role}</div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  aria-label="Mở menu tài khoản"
                  aria-expanded={showUserMenu}
                  className="p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {showUserMenu && (
                  <div className="absolute top-full right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 text-xs">
                    <Link
                      to="/account"
                      onClick={() => setShowUserMenu(false)}
                      className="block px-4 py-2 border-b border-slate-100 hover:bg-slate-50"
                    >
                      <div className="font-bold text-slate-900">{user.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
                      <div className="mt-1 text-[11px] font-semibold text-blue-600">Xem thông tin tài khoản</div>
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin/dashboard"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-4 py-2 hover:bg-amber-50 text-amber-700 font-bold border-b border-slate-100"
                      >
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        <span>👑 Bảng Quản Trị Admin</span>
                      </Link>
                    )}
                    {isSeller && (
                      <Link
                        to="/seller/dashboard"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-4 py-2 hover:bg-emerald-50 text-emerald-700 font-bold border-b border-slate-100"
                      >
                        <Store className="w-4 h-4 text-emerald-600" />
                        <span>🏪 Kênh Người Bán (Seller)</span>
                      </Link>
                    )}

                    <Link
                      to="/order-history"
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2 px-4 py-2.5 hover:bg-blue-50 text-blue-600 font-semibold"
                    >
                      <History className="w-4 h-4 text-blue-600" />
                      <span>Lịch sử đơn hàng của tôi</span>
                    </Link>

                    <Link
                      to="/cart"
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2 px-4 py-2 hover:bg-slate-50 text-slate-700"
                    >
                      <Package className="w-4 h-4 text-slate-500" />
                      <span>Đơn hàng của tôi</span>
                    </Link>
                    {!isSeller && !isAdmin && (
                      <Link
                        to="/customer/messages"
                        onClick={() => setShowUserMenu(false)}
                        className="flex items-center gap-2 px-4 py-2 hover:bg-slate-50 text-slate-700"
                      >
                        <MessageCircle className="w-4 h-4 text-blue-600" />
                        <span>Liên hệ shop</span>
                      </Link>
                    )}

                    <div className="border-t border-slate-100 my-1" />
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full text-left flex items-center gap-2 px-4 py-2 hover:bg-red-50 text-red-600 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden sm:flex flex-col items-end text-right leading-tight">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <span className="w-2 h-2 rounded-full bg-amber-500 ring-2 ring-amber-200" />
                    Chưa đăng nhập
                  </span>
                  <span className="text-[10px] text-slate-400">Khách vãng lai</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    to="/login"
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>Đăng nhập</span>
                  </Link>
                  <Link
                    to="/register"
                    className="hidden md:inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
                  >
                    <span>Đăng ký</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Secondary Category Nav */}
        <div className="border-t border-slate-100 bg-slate-50/70 ">
          <div className="max-w-7xl mx-auto px-4 flex items-center gap-6 text-xs font-semibold text-slate-600 py-2.5 overflow-x-auto">
            <Link to="/catalog" aria-current={(location.pathname === '/catalog' && !selectedCategory) ? 'page' : undefined} className={navClass(location.pathname === '/catalog' && !selectedCategory)}>
              <Layers className="w-4 h-4" /> Tất cả danh mục
            </Link>
            <Link to="/catalog?cat=laptop" aria-current={(location.pathname === '/catalog' && selectedCategory === 'laptop') ? 'page' : undefined} className={navClass(location.pathname === '/catalog' && selectedCategory === 'laptop')}>
              <Laptop className="w-4 h-4" /> Laptop & MacBook
            </Link>
            <Link to="/catalog?cat=phone" aria-current={(location.pathname === '/catalog' && selectedCategory === 'phone') ? 'page' : undefined} className={navClass(location.pathname === '/catalog' && selectedCategory === 'phone')}>
              <Smartphone className="w-4 h-4" /> Điện thoại & Tablet
            </Link>
            <Link to="/catalog?cat=pc-component" aria-current={(location.pathname === '/catalog' && selectedCategory === 'pc-component') ? 'page' : undefined} className={navClass(location.pathname === '/catalog' && selectedCategory === 'pc-component')}>
              <Cpu className="w-4 h-4" /> Linh kiện PC & VGA
            </Link>
            {user && (
              <Link to="/order-history" aria-current={(location.pathname === '/order-history' || location.pathname.startsWith('/customer/orders')) ? 'page' : undefined} className={navClass(location.pathname === '/order-history' || location.pathname.startsWith('/customer/orders'))}>
                <History className="w-4 h-4 text-blue-600" /> Lịch sử đơn hàng
              </Link>
            )}
            {isSeller && (
              <Link
                to="/seller/dashboard"
                className="ml-auto text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 px-3 py-1 rounded-lg border border-emerald-200 transition-colors shadow-xs"
              >
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                <span>Kênh Người Bán (Seller) →</span>
              </Link>
            )}
            {isAdmin && (
              <Link
                to="/admin/dashboard"
                className="ml-auto text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 px-3 py-1 rounded-lg border border-amber-200 transition-colors shadow-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                <span>Kênh Quản Trị Admin →</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* 3. Main Body Content */}
      <main className="flex-1" key={location.pathname + location.search}>
        <Outlet />
      </main>

      {/* 4. Tech Store Footer */}
      <footer className="bg-slate-900 text-slate-400 text-sm mt-16 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <div className="mb-4">
              <div className="inline-block bg-white px-3 py-1.5 rounded-xl shadow-sm">
                <img
                  src="/logo-lhk-tech.png"
                  alt="LHK Tech"
                  className="h-8 w-auto object-contain"
                />
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Sàn thương mại điện tử chuyên biệt các thiết bị công nghệ hàng đầu: Laptop gaming, PC đồ họa, Smartphone chính hãng và phụ kiện cao cấp.
            </p>
            <div className="text-xs text-slate-500">
              Hotline hỗ trợ: <strong className="text-blue-400">{supportHotline}</strong> (8h00 - 21h30)
            </div>
            <a className="text-xs text-blue-400" href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </div>

          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3">Về LHK Tech</h4>
            <ul className="space-y-2 text-xs">
              <li><a href="#" className="hover:text-white transition-colors">Giới thiệu nền tảng</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Tuyển dụng nhân tài</a></li>
              <li><Link to="/showroom" className="hover:text-white transition-colors">Hệ thống showroom liên kết</Link></li>
              <li><a href="#" className="hover:text-white transition-colors">Chính sách bảo mật</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3">Chính sách & Hỗ trợ</h4>
            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-blue-400" /> Cam kết chính hãng 100%</li>
              <li className="flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 text-emerald-400" /> Đổi trả trong 30 ngày</li>
              <li className="flex items-center gap-1.5"><Truck className="w-3.5 h-3.5 text-amber-400" /> Miễn phí vận chuyển toàn quốc</li>
              <li className="flex items-center gap-1.5"><Headphones className="w-3.5 h-3.5 text-indigo-400" /> Hỗ trợ kỹ thuật chuyên sâu</li>
            </ul>
          </div>

          <div>
            <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-3">Dành cho đối tác</h4>
            <p className="text-xs text-slate-400 mb-3">
              Mở gian hàng kinh doanh thiết bị công nghệ trên LHK Tech để tiếp cận hàng triệu khách hàng tiềm năng.
            </p>
            <Link
              to="/seller/register"
              className="inline-block px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-colors shadow mb-4"
            >
              Đăng ký mở gian hàng ngay
            </Link>

            <div className="pt-4 border-t border-slate-800">
              <MailchimpSubscribeForm />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
          © 2026 {platformName}. Xây dựng bằng React + TypeScript + Tailwind CSS.
        </div>
      </footer>

      <AIChatWidget />
      <TawkToChat />
      <SupportChannelsWidget />
    </div>
  );
};
