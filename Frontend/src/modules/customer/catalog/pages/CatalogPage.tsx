import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useParams, Link } from 'react-router-dom';
import { SlidersHorizontal, Star, ShoppingCart, Heart, Eye, Store, X, Zap, Clock } from 'lucide-react';
import type { Brand, Category, Product } from '../../../../types/ecommerce.types';
import { formatCurrencyVN } from '../../../../utils/format';
import { useCart } from '../../../../contexts/CartContext';
import { useWishlist } from '../../../../contexts/WishlistContext';
import { useAuth } from '../../../../contexts/AuthContext';
import { useAuthModal } from '../../../../contexts/AuthModalContext';
import { usePageMeta } from '../../../../hooks/usePageMeta';
import { catalogApi } from '../../../../api/common/catalogApi';

const DEFAULT_MAX_PRICE = 500000000;

type FlashSaleFields = {
  isFlashSale?: boolean | number;
  is_flash_sale?: boolean | number;
  flashSalePrice?: number | string | null;
  flash_sale_price?: number | string | null;
  flashSaleEndTime?: string | null;
  flash_sale_end_time?: string | null;
  flashSaleStockLimit?: number | string | null;
  flash_sale_stock_limit?: number | string | null;
  flashSaleSoldCount?: number | string | null;
  flash_sale_sold_count?: number | string | null;
};

type ProductWithShop = Product &
  FlashSaleFields & {
    shopId?: number | string;
    shopSlug?: string;
    shop?: {
      id?: number | string;
      name?: string;
      slug?: string;
    };
  };

const parseEndTimeMs = (raw?: string | null): number | null => {
  if (!raw) return null;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const ts = Date.parse(normalized);
  return Number.isFinite(ts) ? ts : null;
};

const formatCountdown = (diffMs: number): string => {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0
    ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

const getFlashSaleMeta = (product: ProductWithShop, nowMs: number) => {
  const primaryVariant = product.variants[0];
  const rawFlag = product.isFlashSale ?? product.is_flash_sale;
  const endRaw = product.flashSaleEndTime ?? product.flash_sale_end_time;
  const endMs = parseEndTimeMs(endRaw);
  const isNotExpired = endMs === null ? true : endMs > nowMs;

  const rawSalePrice = Number(product.flashSalePrice ?? product.flash_sale_price);
  const basePrice = Number(primaryVariant?.price || 0);
  const activeSalePrice =
    Number.isFinite(rawSalePrice) && rawSalePrice > 0 ? rawSalePrice : basePrice;

  const isFlashSale = Boolean(rawFlag) && isNotExpired && activeSalePrice > 0;
  const comparePrice = Number(primaryVariant?.compareAtPrice || 0);
  const originalPrice =
    comparePrice > activeSalePrice
      ? comparePrice
      : basePrice > activeSalePrice
        ? basePrice
        : 0;

  const discountPercent =
    originalPrice > 0
      ? Math.max(1, Math.round(((originalPrice - activeSalePrice) / originalPrice) * 100))
      : 0;

  const stockLimit = Number(product.flashSaleStockLimit ?? product.flash_sale_stock_limit ?? 0);
  const soldCount = Number(product.flashSaleSoldCount ?? product.flash_sale_sold_count ?? 0);

  return {
    isFlashSale,
    salePrice: activeSalePrice,
    originalPrice,
    discountPercent,
    endMs,
    stockLimit: Number.isFinite(stockLimit) && stockLimit > 0 ? stockLimit : 0,
    soldCount: Number.isFinite(soldCount) && soldCount >= 0 ? soldCount : 0,
  };
};

const normalizeFilterValue = (value: string | undefined) =>
  value?.trim().toLocaleLowerCase() || '';

const normalizeSearchText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase()
    .trim();

export const CatalogPage: React.FC = () => {
  const { shopKey } = useParams<{ shopKey?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const minPrice = Math.max(0, Number(searchParams.get('minPrice') || 0) || 0);
  const maxPrice = Math.max(minPrice, Number(searchParams.get('maxPrice') || DEFAULT_MAX_PRICE) || DEFAULT_MAX_PRICE);

  const setPrice = (key: 'minPrice' | 'maxPrice', value: number) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, String(value));
    setSearchParams(next, { replace: true });
  };

  const queryParam = searchParams.get('q') || '';
  const categoryParam = searchParams.get('cat') || 'ALL';
  const sellerIdParam = searchParams.get('sellerId') || '';
  const shopNameParam = searchParams.get('shop') || '';
  const activeShopKey = (shopKey || sellerIdParam || '').trim();
  const hasShopFilter = Boolean(activeShopKey || shopNameParam.trim());

  const [selectedBrandId, setSelectedBrandId] = useState<number | 'ALL'>('ALL');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(categoryParam);
  const [onlyFlashSale, setOnlyFlashSale] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [allProducts, setAllProducts] = useState<ProductWithShop[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const resolvedShopName = useMemo(() => {
    if (shopNameParam.trim()) return shopNameParam.trim();
    if (!activeShopKey) return '';
    const sample = allProducts.find(p => {
      const candidates = [
        p.sellerId,
        p.shopId,
        p.shop?.id,
        p.shopSlug,
        p.shop?.slug,
        p.shopName,
        p.shop?.name,
      ]
        .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
        .map(v => String(v).toLowerCase());
      return candidates.includes(activeShopKey.toLowerCase());
    });
    return sample?.shop?.name || sample?.shopName || `Gian hàng #${activeShopKey}`;
  }, [shopNameParam, activeShopKey, allProducts]);

  usePageMeta({
    title: hasShopFilter
      ? `${resolvedShopName || `Gian hàng #${activeShopKey}`} | LHK Tech`
      : queryParam
        ? `Tìm kiếm "${queryParam}"`
        : 'Danh Mục Sản Phẩm Công Nghệ Chính Hãng',
    description: 'Khám phá hàng ngàn sản phẩm công nghệ cao cấp: Laptop Gaming, MacBook, Smartphone, Linh kiện PC và Phụ kiện chính hãng tại LHK Tech.',
    image: '/logo-lhk-tech.png',
    type: 'website',
  });

  const { user } = useAuth();
  const { openAuthModal } = useAuthModal();
  const { addToCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  const handleToggleWishlist = (productId: number, productName?: string) => {
    if (!user) {
      openAuthModal('Danh sách yêu thích', 'Vui lòng đăng nhập hoặc đăng ký tài khoản để lưu sản phẩm vào danh sách yêu thích của bạn.');
      return;
    }
    toggleWishlist(productId, productName);
  };

  const handleAddToCart = (variantId: number, quantity: number = 1) => {
    if (!user) {
      openAuthModal('Giỏ hàng', 'Vui lòng đăng nhập hoặc đăng ký tài khoản để thêm sản phẩm công nghệ này vào giỏ hàng.');
      return;
    }
    addToCart(variantId, quantity);
  };

  const selectedCategory = categories.find(
    category => normalizeFilterValue(category.slug) === normalizeFilterValue(selectedCategorySlug)
  );

  useEffect(() => {
    let active = true;
    Promise.all([catalogApi.getBrands(), catalogApi.getCategories()])
      .then(([brandList, categoryList]) => {
        if (!active) return;
        setBrands(brandList);
        setCategories(categoryList);
      })
      .catch(error => {
        console.error('Không thể tải dữ liệu danh mục từ PHP API:', error);
        if (active) {
          setLoadError(error instanceof Error
            ? error.message
            : 'Không thể tải sản phẩm từ máy chủ. Hãy kiểm tra Apache, MySQL và PHP API.');
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (selectedCategorySlug !== 'ALL' && !selectedCategory) {
      if (categories.length > 0) {
        setAllProducts([]);
        setLoading(false);
      }
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');

    catalogApi
      .getAllProductsInPriceRange(
        minPrice,
        maxPrice,
        selectedCategory?.id,
        selectedBrandId === 'ALL' ? undefined : selectedBrandId
      )
      .then(products => {
        if (active) setAllProducts(products as ProductWithShop[]);
      })
      .catch(error => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Không thể tải sản phẩm.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [minPrice, maxPrice, selectedCategorySlug, selectedCategory?.id, selectedBrandId, categories.length]);

  useEffect(() => {
    setSelectedCategorySlug(categoryParam);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [categoryParam, activeShopKey]);

  const handleSelectCategory = (slug: string) => {
    setSelectedCategorySlug(slug);
    const next = new URLSearchParams(searchParams);
    if (slug === 'ALL') {
      next.delete('cat');
    } else {
      next.set('cat', slug);
    }
    setSearchParams(next, { replace: true });
  };

  const handleResetFilters = () => {
    setSelectedBrandId('ALL');
    setSelectedCategorySlug('ALL');
    setOnlyFlashSale(false);
    setSortBy('default');
    setSearchParams({}, { replace: true });
  };

  const flashSaleProducts = useMemo(
    () => allProducts.filter(p => getFlashSaleMeta(p, nowMs).isFlashSale),
    [allProducts, nowMs]
  );

  const earliestFlashEndMs = useMemo(() => {
    const ends = flashSaleProducts
      .map(p => getFlashSaleMeta(p, nowMs).endMs)
      .filter((ts): ts is number => ts !== null && ts > nowMs);
    return ends.length > 0 ? Math.min(...ends) : null;
  }, [flashSaleProducts, nowMs]);

  const filtered = useMemo(() => {
    const searchTerms = normalizeSearchText(queryParam).split(/\s+/).filter(Boolean);
    const normalizedShopKey = normalizeFilterValue(activeShopKey);
    const normalizedShopName = normalizeSearchText(shopNameParam);

    const shopMatched = allProducts.filter(p => {
      if (!hasShopFilter) return true;

      const keys = [
        p.sellerId,
        p.shopId,
        p.shop?.id,
        p.shopSlug,
        p.shop?.slug,
      ]
        .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
        .map(v => normalizeFilterValue(String(v)));

      if (normalizedShopKey && keys.includes(normalizedShopKey)) {
        return true;
      }

      const productShopName = normalizeSearchText(p.shop?.name || p.shopName || '');
      if (normalizedShopName && productShopName === normalizedShopName) {
        return true;
      }

      return false;
    });

    const baseList = hasShopFilter ? shopMatched : allProducts;

    const list = baseList.filter(p => {
      if (onlyFlashSale && !getFlashSaleMeta(p, nowMs).isFlashSale) {
        return false;
      }

      if (searchTerms.length === 0) return true;

      const searchableText = normalizeSearchText([
        p.name,
        p.slug,
        p.shopName || '',
        p.shop?.name || '',
        p.brand?.name || '',
        p.category?.name || '',
        p.category?.slug || '',
        p.description,
        ...Object.values(p.specifications || {}).map(String),
        ...p.variants.map(variant => variant.sku)
      ].join(' '));

      return searchTerms.every(term => searchableText.includes(term));
    });

    const getEffectivePrice = (p: ProductWithShop) => {
      const meta = getFlashSaleMeta(p, nowMs);
      return meta.isFlashSale ? meta.salePrice : (p.variants[0]?.price || 0);
    };

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }
    return list;
  }, [allProducts, hasShopFilter, activeShopKey, shopNameParam, onlyFlashSale, nowMs, queryParam, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Shop Banner when viewing a specific shop */}
      {hasShopFilter && (
        <div className="bg-white rounded-3xl border border-blue-200/90 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-700 font-black flex items-center justify-center shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                Gian hàng chính hãng
              </div>
              <h2 className="text-lg font-black text-slate-900">
                {resolvedShopName || `Gian hàng #${activeShopKey}`}
              </h2>
              <p className="text-xs text-slate-500">
                Đang xem sản phẩm thuộc gian hàng này
              </p>
            </div>
          </div>

          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Xem tất cả sản phẩm</span>
          </Link>
        </div>
      )}

      {/* Flash Sale Highlight Section */}
      {!loading && flashSaleProducts.length > 0 && (
        <section className="rounded-3xl border border-rose-200 bg-gradient-to-r from-rose-600 via-red-600 to-orange-500 p-5 sm:p-6 text-white shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-black uppercase tracking-wider">
                <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                Flash Sale
              </span>
              <h2 className="text-lg sm:text-xl font-black">
                Giá Sốc Đang Diễn Ra ({flashSaleProducts.length})
              </h2>
              {earliestFlashEndMs && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/35 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-300" />
                  Kết thúc sau: {formatCountdown(earliestFlashEndMs - nowMs)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOnlyFlashSale(prev => !prev)}
              className="px-3.5 py-1.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-xs font-extrabold transition-colors cursor-pointer self-start sm:self-auto"
            >
              {onlyFlashSale ? 'Hiện tất cả sản phẩm' : 'Chỉ xem Flash Sale'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {flashSaleProducts.slice(0, 3).map(product => {
              const primaryVariant = product.variants[0];
              const meta = getFlashSaleMeta(product, nowMs);

              return (
                <Link
                  key={`fs-${product.id}`}
                  to={`/product/${product.slug || product.id}`}
                  className="bg-white text-slate-900 rounded-2xl p-3.5 flex items-center gap-3.5 hover:shadow-xl transition-all"
                >
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-100">
                    <img
                      src={primaryVariant?.image || ''}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                    {meta.discountPercent > 0 && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                        -{meta.discountPercent}%
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold line-clamp-2 text-slate-900">
                      {product.name}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-sm font-black text-rose-600">
                        {formatCurrencyVN(meta.salePrice)}
                      </span>
                      {meta.originalPrice > 0 && (
                        <span className="text-[11px] text-slate-400 line-through">
                          {formatCurrencyVN(meta.originalPrice)}
                        </span>
                      )}
                    </div>
                    {meta.stockLimit > 0 && (
                      <div className="mt-1.5 text-[10px] font-semibold text-rose-600">
                        Đã bán {meta.soldCount}/{meta.stockLimit}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Top Banner / Heading */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">
            {queryParam
              ? `Kết quả tìm kiếm cho: "${queryParam}"`
              : hasShopFilter
                ? `Sản phẩm của ${resolvedShopName || `Gian hàng #${activeShopKey}`}`
                : onlyFlashSale
                  ? 'Sản Phẩm Flash Sale'
                  : 'Sàn Thiết Bị & Linh Kiện Công Nghệ'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Hiển thị <span className="text-blue-600 font-bold">{filtered.length}</span> sản phẩm công nghệ chính hãng sẵn hàng
          </p>
        </div>

        {/* Sort Dropdown */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-semibold">Sắp xếp theo:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'price-asc' | 'price-desc')}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="default">Phổ biến nhất</option>
            <option value="price-asc">Giá tăng dần</option>
            <option value="price-desc">Giá giảm dần</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Filter Sidebar (3 cols) */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-6">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 border-b border-slate-100 pb-3">
              <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              <span>Bộ Lọc Sản Phẩm</span>
            </div>

            {/* Flash Sale Filter */}
            <div>
              <button
                type="button"
                onClick={() => setOnlyFlashSale(prev => !prev)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  onlyFlashSale
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-50/70 text-rose-700 border-rose-200 hover:bg-rose-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  Đang Flash Sale
                </span>
                <span>{flashSaleProducts.length}</span>
              </button>
            </div>

            {/* Price Range */}
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">Khoảng giá</h4>
              <label className="block text-xs text-slate-600">
                Từ {formatCurrencyVN(minPrice)}
                <input
                  aria-label="Giá tối thiểu"
                  type="range"
                  min="0"
                  max={maxPrice}
                  step="100000"
                  value={minPrice}
                  onChange={e => setPrice('minPrice', Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
              <label className="block text-xs text-slate-600 mt-3">
                Đến {formatCurrencyVN(maxPrice)}
                <input
                  aria-label="Giá tối đa"
                  type="range"
                  min={minPrice}
                  max={DEFAULT_MAX_PRICE}
                  step="100000"
                  value={maxPrice}
                  onChange={e => setPrice('maxPrice', Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            </div>

            {/* Categories */}
            <div>
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                Danh Mục Công Nghệ
              </h4>
              <div className="space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleSelectCategory('ALL')}
                  className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer ${
                    selectedCategorySlug === 'ALL'
                      ? 'bg-blue-600 text-white font-bold'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  Tất cả danh mục
                </button>
                {categories.map(cat => (
                  <button
                    type="button"
                    key={cat.id}
                    onClick={() => handleSelectCategory(cat.slug)}
                    className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer ${
                      selectedCategorySlug === cat.slug
                        ? 'bg-blue-600 text-white font-bold'
                        : 'hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Brands */}
            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                Thương Hiệu
              </h4>
              <div className="space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedBrandId('ALL')}
                  className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer ${
                    selectedBrandId === 'ALL'
                      ? 'bg-blue-600 text-white font-bold'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  Tất cả thương hiệu
                </button>
                {brands.map(brand => (
                  <button
                    type="button"
                    key={brand.id}
                    onClick={() => setSelectedBrandId(brand.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer ${
                      selectedBrandId === brand.id
                        ? 'bg-blue-600 text-white font-bold'
                        : 'hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    {brand.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Product Grid (9 cols) */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-400">
              Đang tải sản phẩm từ cơ sở dữ liệu...
            </div>
          ) : loadError ? (
            <div className="bg-white rounded-3xl border border-red-200 p-12 text-center text-sm text-red-600">
              {loadError}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <h3 className="text-base font-bold text-slate-800">
                {hasShopFilter
                  ? `Gian hàng ${resolvedShopName || `#${activeShopKey}`} chưa có sản phẩm phù hợp`
                  : 'Không tìm thấy sản phẩm phù hợp'}
              </h3>
              <p className="text-xs text-slate-400">
                {hasShopFilter
                  ? 'Thử bỏ bớt bộ lọc hoặc quay lại xem tất cả sản phẩm.'
                  : 'Vui lòng thử bỏ bớt bộ lọc hoặc tìm kiếm từ khóa khác.'}
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map(product => {
                const primaryVariant = product.variants[0];
                const isFav = isInWishlist(product.id);
                const meta = getFlashSaleMeta(product, nowMs);
                const displayPrice = meta.isFlashSale ? meta.salePrice : (primaryVariant?.price || 0);
                const strikePrice = meta.isFlashSale
                  ? (meta.originalPrice > displayPrice ? meta.originalPrice : 0)
                  : (primaryVariant?.compareAtPrice || 0);

                return (
                  <div
                    key={product.id}
                    className={`bg-white rounded-3xl border p-4 flex flex-col justify-between hover:shadow-xl transition-all group ${
                      meta.isFlashSale ? 'border-rose-200/90' : 'border-slate-200/90'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-square rounded-2xl overflow-hidden bg-slate-50 mb-3 border border-slate-100 flex items-center justify-center">
                        <img
                          src={primaryVariant?.image || ''}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {meta.isFlashSale && (
                          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black shadow">
                            <Zap className="w-3 h-3 fill-current" />
                            {meta.discountPercent > 0 ? `-${meta.discountPercent}%` : 'FLASH SALE'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(product.id, product.name)}
                          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center shadow transition-colors ${
                            isFav ? 'bg-red-500 text-white' : 'bg-white/90 text-slate-500 hover:text-red-500 hover:bg-white'
                          }`}
                          title={isFav ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <div className="text-[10px] text-blue-600 font-bold uppercase tracking-wider">
                        {product.brand?.name}
                      </div>

                      <Link
                        to={`/product/${product.slug || product.id}`}
                        className="text-xs font-bold text-slate-900 line-clamp-2 hover:text-blue-600 transition-colors mt-1 block"
                      >
                        {product.name}
                      </Link>

                      <div className="flex items-center gap-1.5 mt-2 text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                        <span className="text-xs font-bold text-slate-800">{product.rating || 5.0}</span>
                        <span className="text-[10px] text-slate-400">({product.soldCount ?? 0} đã bán)</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <div className={`text-xs font-black ${meta.isFlashSale ? 'text-rose-600' : 'text-blue-600'}`}>
                          {formatCurrencyVN(displayPrice)}
                        </div>
                        {strikePrice > 0 && (
                          <div className="text-[10px] text-slate-400 line-through">
                            {formatCurrencyVN(strikePrice)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/product/${product.slug || product.id}`}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          title="Xem chi tiết"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => primaryVariant && handleAddToCart(primaryVariant.id, 1)}
                          className={`p-2 rounded-xl text-white transition-colors cursor-pointer shadow-xs ${
                            meta.isFlashSale
                              ? 'bg-rose-600 hover:bg-rose-500'
                              : 'bg-blue-600 hover:bg-blue-500'
                          }`}
                          title="Thêm vào giỏ"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
