import { customerAddressApi } from '../../../../api/customer/customerAddressApi';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LocationPickerModal, type LocationResult } from '../../../../components/map/LocationPickerModal';
import { useCart } from '../../../../contexts/CartContext';
import { useAuth } from '../../../../contexts/AuthContext';
import { API_BASE_URL, notifyUnauthorizedResponse } from '../../../../api';
import { platformSettingsApi, type PlatformSettings } from '../../../../api/platformSettingsApi';

interface CheckoutItem {
    variantId?: number;
    name: string;
    price: number;
    quantity: number;
}

interface ShippingInfo {
    fullName: string;
    phone: string;
    city: string;
    district: string;
    ward: string;
    address: string;
}

interface CreatedOrderContext {
    id: number | string;
    orderCode: string;
    finalAmount: number;
    orderData: any;
}
interface CouponOption { code: string; shopName?: string; discount: number; reason: string | null; usable: boolean; discountType: string; discountValue: number; minSubtotal: number; }
interface CouponQuote { subtotal: number; shippingFee: number; coupons: CouponOption[]; selected?: CouponOption | null; }

interface VietQrSession {
    orderId: number | string;
    orderCode: string;
    amount: number;
    bankId: string;
    accountNo: string;
    accountName: string;
    transferNote: string;
    qrImageUrl: string;
    orderData: any;
}

export type ShippingMethodKey =
    | 'instant'
    | 'same_day'
    | 'express'
    | 'standard'
    | 'economy'
    | 'next_day'
    | 'scheduled'
    | 'international';

export type ShippingGroupKey = 'fast_delivery' | 'standard_delivery' | 'flexible_delivery';

export interface ShippingOption {
    key: ShippingMethodKey;
    group: ShippingGroupKey;
    label: string;
    englishLabel: string;
    eta: string;
    description: string;
    baseFee: number;
    perKmRate: number;
    peakHourSurcharge: number;
    hourMultiplier: number;
    badge?: string;
    minOrderAmount?: number;
    requireSameCityAsShop?: boolean;
    supportedCities?: string[];
}

interface WarehouseSnapshot {
    address: string;
    city: string;
    lat: number;
    lng: number;
}

const DEFAULT_SHOP_WAREHOUSE: WarehouseSnapshot = {
    address: 'Kho vận & Showroom LHK Tech - Tân Bình, TP. Hồ Chí Minh',
    city: 'TP. Hồ Chí Minh',
    lat: 10.8015,
    lng: 106.6558
};

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
    'TP. Hồ Chí Minh': { lat: 10.7769, lng: 106.7009 },
    'Hà Nội': { lat: 21.0285, lng: 105.8542 },
    'Đà Nẵng': { lat: 16.0544, lng: 108.2022 },
    'Cần Thơ': { lat: 10.0452, lng: 105.7469 },
    'Hải Phòng': { lat: 20.8449, lng: 106.6881 },
    'Bình Dương': { lat: 10.9804, lng: 106.6519 },
    'Đồng Nai': { lat: 10.9574, lng: 106.8426 }
};

const SHIPPING_GROUP_META: Record<ShippingGroupKey, { title: string; subtitle: string }> = {
    fast_delivery: {
        title: 'Hỏa tốc & Trong ngày',
        subtitle: 'Ưu tiên xử lý sớm, phí thay đổi theo km & khung giờ'
    },
    standard_delivery: {
        title: 'Nhanh & Tiêu chuẩn',
        subtitle: 'Lịch trình ổn định, cân đối theo quãng đường và giờ đặt'
    },
    flexible_delivery: {
        title: 'Chậm (Tiết kiệm) & Linh hoạt',
        subtitle: 'Phí nền thấp nhất, tối ưu chi phí vận chuyển'
    }
};

export const SHIPPING_OPTIONS: ShippingOption[] = [
    {
        key: 'instant',
        group: 'fast_delivery',
        label: 'Hỏa tốc (Giao 1 - 4 Giờ)',
        englishLabel: 'Instant Delivery',
        eta: '1 - 4 giờ',
        description: 'Giao siêu tốc nội thành khi địa chỉ nhận cùng khu vực với kho Shop',
        baseFee: 35000,
        perKmRate: 6500,
        peakHourSurcharge: 15000,
        hourMultiplier: 1.15,
        badge: 'Siêu tốc',
        requireSameCityAsShop: true
    },
    {
        key: 'same_day',
        group: 'fast_delivery',
        label: 'Giao hàng trong ngày',
        englishLabel: 'Same-day Delivery',
        eta: 'Trong ngày',
        description: 'Giao trong ngày khi đặt sớm tại khu vực hỗ trợ',
        baseFee: 28000,
        perKmRate: 4500,
        peakHourSurcharge: 10000,
        hourMultiplier: 1.1,
        supportedCities: ['TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng']
    },
    {
        key: 'express',
        group: 'standard_delivery',
        label: 'Nhanh (1 - 2 Ngày)',
        englishLabel: 'Express Shipping',
        eta: '1 - 2 ngày',
        description: 'Ưu tiên điều phối và bàn giao nhanh hơn tiêu chuẩn',
        baseFee: 25000,
        perKmRate: 3500,
        peakHourSurcharge: 8000,
        hourMultiplier: 1.08,
        badge: 'Ưu tiên'
    },
    {
        key: 'standard',
        group: 'standard_delivery',
        label: 'Giao hàng tiêu chuẩn',
        englishLabel: 'Standard Shipping',
        eta: '2 - 5 ngày',
        description: 'Cân bằng giữa chi phí và thời gian giao hàng',
        baseFee: 18000,
        perKmRate: 2200,
        peakHourSurcharge: 5000,
        hourMultiplier: 1.04,
        badge: 'Phổ biến'
    },
    {
        key: 'economy',
        group: 'flexible_delivery',
        label: 'Chậm (Tiết kiệm 3 - 7 Ngày)',
        englishLabel: 'Economy / Slow Shipping',
        eta: '3 - 7 ngày',
        description: 'Chi phí thấp nhất, ít biến động theo giờ, phù hợp đơn không gấp',
        baseFee: 12000,
        perKmRate: 1200,
        peakHourSurcharge: 0,
        hourMultiplier: 1.0,
        badge: 'Tiết kiệm'
    },
    {
        key: 'next_day',
        group: 'flexible_delivery',
        label: 'Giao hàng ngày hôm sau',
        englishLabel: 'Next-day Delivery',
        eta: 'Ngày hôm sau',
        description: 'Phù hợp đơn hàng cần nhận vào ngày kế tiếp',
        baseFee: 22000,
        perKmRate: 2500,
        peakHourSurcharge: 5000,
        hourMultiplier: 1.05
    },
    {
        key: 'scheduled',
        group: 'flexible_delivery',
        label: 'Giao hàng theo lịch hẹn',
        englishLabel: 'Scheduled Delivery',
        eta: 'Khách hàng lựa chọn',
        description: 'Chủ động sắp xếp thời điểm nhận hàng thuận tiện',
        baseFee: 20000,
        perKmRate: 2000,
        peakHourSurcharge: 4000,
        hourMultiplier: 1.03
    },
    {
        key: 'international',
        group: 'flexible_delivery',
        label: 'Giao hàng quốc tế',
        englishLabel: 'International Shipping',
        eta: 'Tùy quốc gia',
        description: 'Vận chuyển xuyên biên giới cho đơn từ 500.000đ trở lên',
        baseFee: 140000,
        perKmRate: 500,
        peakHourSurcharge: 0,
        hourMultiplier: 1.0,
        minOrderAmount: 500000
    }
];

declare global {
    interface Window {
        paypal?: any;
    }
}

const API_BASE = API_BASE_URL;
const PAYPAL_CLIENT_ID =
    (import.meta as any)?.env?.VITE_PAYPAL_CLIENT_ID?.trim() || '';

const LOCATION_DATA: Record<string, string[]> = {
    'TP. Hồ Chí Minh': [
        'Quận 1', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 6', 'Quận 7',
        'Quận 8', 'Quận 10', 'Quận 11', 'Quận 12', 'Bình Thạnh',
        'Gò Vấp', 'Phú Nhuận', 'Tân Bình', 'Tân Phú', 'Bình Tân',
        'TP. Thủ Đức', 'Bình Chánh', 'Hóc Môn', 'Củ Chi', 'Nhà Bè', 'Cần Giờ'
    ],
    'Hà Nội': [
        'Ba Đình', 'Hoàn Kiếm', 'Đống Đa', 'Hai Bà Trưng', 'Cầu Giấy',
        'Thanh Xuân', 'Hoàng Mai', 'Long Biên', 'Hà Đông', 'Tây Hồ',
        'Nam Từ Liêm', 'Bắc Từ Liêm', 'Đông Anh', 'Gia Lâm', 'Thanh Trì'
    ],
    'Đà Nẵng': [
        'Hải Châu', 'Thanh Khê', 'Liên Chiểu', 'Cẩm Lệ', 'Ngũ Hành Sơn',
        'Sơn Trà', 'Hòa Vang'
    ],
    'Cần Thơ': [
        'Ninh Kiều', 'Bình Thủy', 'Cái Răng', 'Ô Môn', 'Thốt Nốt',
        'Phong Điền', 'Thới Lai'
    ],
    'Hải Phòng': [
        'Hồng Bàng', 'Ngô Quyền', 'Lê Chân', 'Hải An', 'Kiến An',
        'Đồ Sơn', 'Dương Kinh', 'Thủy Nguyên'
    ],
    'Bình Dương': [
        'Thủ Dầu Một', 'Dĩ An', 'Thuận An', 'Tân Uyên', 'Bến Cát', 'Bàu Bàng'
    ],
    'Đồng Nai': [
        'Biên Hòa', 'Long Khánh', 'Long Thành', 'Nhơn Trạch', 'Trảng Bom', 'Vĩnh Cửu'
    ]
};

const CITY_LIST = Object.keys(LOCATION_DATA);

const HCMC_AREA_TO_DISTRICT: Record<string, string> = {
    'thới an': 'Quận 12',
    'tân thới hiệp': 'Quận 12',
    'an phú đông': 'Quận 12',
    'thạnh lộc': 'Quận 12',
    'hiệp thành': 'Quận 12',
    'trung mỹ tây': 'Quận 12',
    'đông hưng thuận': 'Quận 12',
    'tân chánh hiệp': 'Quận 12',
    'tân hưng thuận': 'Quận 12',
    'thạnh xuân': 'Quận 12',
    'sài gòn': 'Quận 1',
    'bến nghé': 'Quận 1',
    'bến thành': 'Quận 1',
    'cầu ông lãnh': 'Quận 1',
    'cô giang': 'Quận 1',
    'đa kao': 'Quận 1',
    'nguyễn cư trinh': 'Quận 1',
    'nguyễn thái bình': 'Quận 1',
    'phạm ngũ lão': 'Quận 1',
    'tân định': 'Quận 1',
    'lý tự trọng': 'Quận 1',
    'phú định': 'Quận 8',
    'hoàng ngân': 'Quận 8',
    'tạ quang bửu': 'Quận 8',
    'bình đông': 'Quận 8',
    'chánh hưng': 'Quận 8',
    'phú lợi': 'Quận 8',
    'hưng long': 'Bình Chánh',
    'bình hưng': 'Bình Chánh',
    'vĩnh lộc': 'Bình Chánh',
    'tân kiên': 'Bình Chánh',
    'an lạc': 'Bình Tân',
    'bình trị đông': 'Bình Tân',
    'bình hưng hòa': 'Bình Tân',
    'tân tạo': 'Bình Tân',
    'tây thạnh': 'Tân Phú',
    'sơn kỳ': 'Tân Phú',
    'phú thọ hòa': 'Tân Phú',
    'hòa thạnh': 'Tân Phú',
    'tân quý': 'Tân Phú',
    'tân sơn nhì': 'Tân Phú',
    'phường 15': 'Tân Bình',
    'trường chinh': 'Tân Bình',
    'cộng hòa': 'Tân Bình',
    'phạm văn bạch': 'Tân Bình'
};

function inferDistrictFromLocation(
    mappedCity: string,
    loc: LocationResult,
    fullAddr: string,
    availableDistricts: string[]
): string {
    const rawDistrict = String(loc.district || '').trim();
    const rawWard = String(loc.ward || '').trim();
    const combinedLower = `${rawDistrict} ${rawWard} ${fullAddr}`.toLowerCase();

    const directMatch = availableDistricts.find(d => {
        const dLower = d.toLowerCase();
        const dNoPrefix = dLower.replace(/^(quận|huyện|tp\.?|thành phố)\s+/i, '').trim();
        return (
            (rawDistrict && (rawDistrict.toLowerCase().includes(dLower) || dLower.includes(rawDistrict.toLowerCase()))) ||
            combinedLower.includes(dLower) ||
            (dNoPrefix.length >= 2 && new RegExp(`\\b${dNoPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(combinedLower))
        );
    });
    if (directMatch) return directMatch;

    if (mappedCity === 'TP. Hồ Chí Minh') {
        for (const [keyword, districtName] of Object.entries(HCMC_AREA_TO_DISTRICT)) {
            if (combinedLower.includes(keyword)) {
                return districtName;
            }
        }
    }

    return rawDistrict;
}

function normalizeCityName(rawText: string): string {
    const lower = (rawText || '').toLowerCase();
    for (const city of CITY_LIST) {
        if (lower.includes(city.toLowerCase())) return city;
    }
    if (lower.includes('hồ chí minh') || lower.includes('ho chi minh') || lower.includes('sài gòn') || lower.includes('sai gon') || lower.includes('hcm')) {
        return 'TP. Hồ Chí Minh';
    }
    if (lower.includes('hà nội') || lower.includes('ha noi')) {
        return 'Hà Nội';
    }
    if (lower.includes('đà nẵng') || lower.includes('da nang')) {
        return 'Đà Nẵng';
    }
    if (lower.includes('cần thơ') || lower.includes('can tho')) {
        return 'Cần Thơ';
    }
    if (lower.includes('hải phòng') || lower.includes('hai phong')) {
        return 'Hải Phòng';
    }
    if (lower.includes('bình dương') || lower.includes('binh duong')) {
        return 'Bình Dương';
    }
    if (lower.includes('đồng nai') || lower.includes('dong nai')) {
        return 'Đồng Nai';
    }
    return '';
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.max(0.2, Number((R * c * 1.3).toFixed(1)));
}

function estimateDistanceKm(
    warehouse: WarehouseSnapshot,
    shippingInfo: ShippingInfo,
    mapLoc: LocationResult | null
): number {
    const rawLat = (mapLoc as any)?.lat ?? (mapLoc as any)?.latitude;
    const rawLng = (mapLoc as any)?.lng ?? (mapLoc as any)?.longitude;
    if (mapLoc && Number.isFinite(Number(rawLat)) && Number.isFinite(Number(rawLng))) {
        return haversineDistanceKm(warehouse.lat, warehouse.lng, Number(rawLat), Number(rawLng));
    }
    const targetCity = normalizeCityName(shippingInfo.city) || shippingInfo.city || warehouse.city;
    const cityCoord = CITY_COORDS[targetCity] || CITY_COORDS[DEFAULT_SHOP_WAREHOUSE.city];
    if (targetCity === warehouse.city) {
        const districtList = LOCATION_DATA[targetCity] || [];
        const dIdx = Math.max(0, districtList.indexOf(shippingInfo.district));
        const sameCityLat = warehouse.lat + (dIdx % 5) * 0.014 - 0.025;
        const sameCityLng = warehouse.lng + (dIdx % 4) * 0.016 - 0.02;
        return haversineDistanceKm(warehouse.lat, warehouse.lng, sameCityLat, sameCityLng);
    }
    return haversineDistanceKm(warehouse.lat, warehouse.lng, cityCoord.lat, cityCoord.lng);
}

function getTimeSlotInfo(hour: number): { label: string; isPeak: boolean } {
    if (hour >= 7 && hour < 9) return { label: `Giờ cao điểm sáng (${hour}h)`, isPeak: true };
    if (hour >= 16 && hour <= 20) return { label: `Giờ cao điểm chiều/tối (${hour}h)`, isPeak: true };
    if (hour >= 21 || hour < 6) return { label: `Khung giờ đêm/sáng sớm (${hour}h)`, isPeak: true };
    return { label: `Giờ hành chính bình thường (${hour}h)`, isPeak: false };
}

function calculateDynamicShippingFee(
    option: ShippingOption,
    distanceKm: number,
    hour: number
): number {
    const slot = getTimeSlotInfo(hour);
    const distanceCost = distanceKm * option.perKmRate;
    const peakCost = slot.isPeak ? option.peakHourSurcharge : 0;
    const rawFee = (option.baseFee + distanceCost + peakCost) * (slot.isPeak ? option.hourMultiplier : 1);
    return Math.round(rawFee / 1000) * 1000;
}

const cardStyle: React.CSSProperties = {
    background: '#ffffff',
    padding: '24px',
    borderRadius: '16px',
    border: '1px solid #e5e7eb',
    boxShadow: '0 4px 20px rgba(15, 23, 42, 0.04)'
};

const cardTitleStyle: React.CSSProperties = {
    margin: '0 0 18px 0',
    fontSize: '17px',
    fontWeight: 700,
    color: '#0f172a',
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
};

const labelStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '13px',
    fontWeight: 600,
    color: '#334155'
};

const inputStyle: React.CSSProperties = {
    width: '100%',
    height: '44px',
    padding: '0 14px',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '14px',
    fontWeight: 400,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    boxSizing: 'border-box',
    outline: 'none',
    transition: 'border-color 0.15s ease, background-color 0.15s ease'
};

const selectStyle: React.CSSProperties = {
    width: '100%',
    height: '44px',
    padding: '0 12px',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    fontSize: '14px',
    fontWeight: 500,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    boxSizing: 'border-box',
    outline: 'none',
    cursor: 'pointer'
};

const getPaymentCardStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '14px 16px',
    border: active ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
    backgroundColor: active ? '#eff6ff' : '#ffffff',
    borderRadius: '12px',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
});

function loadPayPalSdkScript(clientId: string): Promise<any> {
    return new Promise((resolve, reject) => {
        if (window.paypal?.Buttons) {
            resolve(window.paypal);
            return;
        }

        const params = new URLSearchParams({
            'client-id': clientId,
            currency: 'USD',
            intent: 'capture',
            components: 'buttons'
        });
        const targetSrc = `https://www.paypal.com/sdk/js?${params.toString()}`;

        const existing = document.querySelector('script[data-paypal-sdk="true"]') as HTMLScriptElement | null;
        if (existing && existing.src === targetSrc && window.paypal?.Buttons) {
            resolve(window.paypal);
            return;
        }

        if (existing) {
            existing.remove();
        }

        const script = document.createElement('script');
        script.setAttribute('data-paypal-sdk', 'true');
        script.src = targetSrc;
        script.async = true;

        script.onload = () => {
            if (window.paypal?.Buttons) {
                resolve(window.paypal);
            } else {
                reject(new Error('PayPal SDK loaded without window.paypal.Buttons'));
            }
        };

        script.onerror = () => {
            reject(new Error(`Failed to load PayPal SDK from ${targetSrc}`));
        };

        document.body.appendChild(script);
    });
}

export function CheckoutPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const paypalContainerRef = useRef<HTMLDivElement | null>(null);
    const { selectedItems, refreshCart } = useCart();
    const { user } = useAuth();
    const directCheckoutItems = (location.state as { checkoutItems?: CheckoutItem[] } | null)?.checkoutItems;
    const checkoutItems: CheckoutItem[] = directCheckoutItems?.length ? directCheckoutItems : selectedItems.map(item => ({
        variantId: item.variantId,
        name: item.product.name,
        price: item.variant.price,
        quantity: item.quantity
    }));
    const [couponCode, setCouponCode] = useState('');
    const [couponInput, setCouponInput] = useState('');
    const [couponQuote, setCouponQuote] = useState<CouponQuote | null>(null);
    const [couponError, setCouponError] = useState('');
    const [showCoupons, setShowCoupons] = useState(false);
    const [shopWarehouses, setShopWarehouses] = useState<WarehouseSnapshot[]>([]);
    const [warehouseLoading, setWarehouseLoading] = useState(true);
    const [warehouseError, setWarehouseError] = useState('');
    const warehouseItemsKey = JSON.stringify(checkoutItems.map(item => item.variantId));
    const shopWarehouse = shopWarehouses[0] || DEFAULT_SHOP_WAREHOUSE;
    const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

    useEffect(() => {
        let active = true;
        setWarehouseLoading(true);
        setWarehouseError('');
        fetch(`${API_BASE}/customer/checkout_warehouses.php`, {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: checkoutItems.map(item => ({ variantId: item.variantId })) })
        }).then(async response => {
            const body = await response.json();
            if (!response.ok || body.status !== 'success') throw new Error(body.message || 'Không tải được vị trí kho.');
            const unique = new Map<string, WarehouseSnapshot>();
            for (const row of body.data || []) {
                const city = normalizeCityName(String(row.city || '')) || DEFAULT_SHOP_WAREHOUSE.city;
                const fallback = CITY_COORDS[city] || DEFAULT_SHOP_WAREHOUSE;
                unique.set(String(row.seller_id ?? 'platform'), {
                    address: String(row.address || DEFAULT_SHOP_WAREHOUSE.address), city,
                    lat: row.lat == null ? fallback.lat : Number(row.lat),
                    lng: row.lng == null ? fallback.lng : Number(row.lng)
                });
            }
            if (active) setShopWarehouses([...unique.values()]);
        }).catch(error => { if (active) setWarehouseError(error instanceof Error ? error.message : 'Không tải được vị trí kho.'); })
          .finally(() => { if (active) setWarehouseLoading(false); });
        const timer = window.setInterval(() => setCurrentHour(new Date().getHours()), 60000);
        return () => {
            active = false;
            window.clearInterval(timer);
        };
    }, [warehouseItemsKey]);

    const [shippingMethod, setShippingMethod] = useState<ShippingMethodKey>('standard');
    const [isShippingExpanded, setIsShippingExpanded] = useState(true);
    const [paymentMethod, setPaymentMethod] = useState<'cod' | 'vietqr' | 'vnpay' | 'paypal'>('cod');
    const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);
    const [platformSettingsError, setPlatformSettingsError] = useState('');
    useEffect(() => {
        platformSettingsApi.get().then(setPlatformSettings)
            .catch(error => setPlatformSettingsError(error instanceof Error ? error.message : 'Không tải được phương thức thanh toán.'));
    }, []);
    const paymentAllowed = (method: typeof paymentMethod) => method === 'cod'
        ? Boolean(platformSettings?.allowCod)
        : method === 'paypal' ? Boolean(platformSettings?.allowCredit) : Boolean(platformSettings?.allowBank);
    useEffect(() => {
        if (!platformSettings || paymentAllowed(paymentMethod)) return;
        const next = (['cod', 'vietqr', 'vnpay', 'paypal'] as const).find(paymentAllowed);
        if (next) setPaymentMethod(next);
    }, [platformSettings, paymentMethod]);
    const [loading, setLoading] = useState(false);
    const [verifyingPaypal, setVerifyingPaypal] = useState(false);
    const [confirmingVietqr, setConfirmingVietqr] = useState(false);
    const [paypalSdkFallback, setPaypalSdkFallback] = useState(false);
    const [buyerEmail, setBuyerEmail] = useState('sb-vlewv54170525@personal.example.com');
    const [pendingPaypalOrder, setPendingPaypalOrder] = useState<CreatedOrderContext | null>(null);
    const [vietqrSession, setVietqrSession] = useState<VietQrSession | null>(null);
    const [focusedField, setFocusedField] = useState<string | null>(null);
    const [showMapModal, setShowMapModal] = useState(false);
    const [selectedMapLocation, setSelectedMapLocation] = useState<LocationResult | null>(null);

    const addressEdited = useRef(false);
    const [usingDefaultAddress, setUsingDefaultAddress] = useState(false);
    const [saveAsDefault, setSaveAsDefault] = useState(false);
    const [addressLoadError, setAddressLoadError] = useState('');
    const markAddressEdited = () => { addressEdited.current = true; setUsingDefaultAddress(false); };
    const [shippingInfo, setShippingInfo] = useState<ShippingInfo>({
        fullName: '',
        phone: '',
        city: '',
        district: '',
        ward: '',
        address: ''
    });

    useEffect(() => {
        addressEdited.current = false;
        setUsingDefaultAddress(false);
        setSaveAsDefault(false);
        setAddressLoadError('');
        setSelectedMapLocation(null);
        setShippingInfo({
            fullName: user?.name || user?.full_name || '',
            phone: user?.phone || '',
            city: '',
            district: '',
            ward: '',
            address: ''
        });
    }, [user?.id]);

    const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        markAddressEdited();
        const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 11);
        setShippingInfo(prev => ({ ...prev, phone: onlyDigits }));
    };

    const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        markAddressEdited();
        const rawSelected = e.target.value;
        const selectedCity = normalizeCityName(rawSelected) || rawSelected;
        const districts = LOCATION_DATA[selectedCity] || [];
        setSelectedMapLocation(null);
        setShippingInfo(prev => ({
            ...prev,
            city: selectedCity,
            district: districts[0] || '',
            ward: ''
        }));
    };

    const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        markAddressEdited();
        setSelectedMapLocation(null);
        setShippingInfo(prev => ({
            ...prev,
            district: e.target.value,
            ward: ''
        }));
    };

    const handleMapLocationSelect = (loc: LocationResult) => {
        setSelectedMapLocation(loc);
        markAddressEdited();

        const fullAddr = String(loc.fullAddress || '');
        const rawCity = loc.city || normalizeCityName(fullAddr) || '';
        const mappedCity = normalizeCityName(rawCity) || rawCity.trim();
        const availableDistricts = mappedCity ? (LOCATION_DATA[mappedCity] || []) : [];
        const matchedDistrict = inferDistrictFromLocation(mappedCity, loc, fullAddr, availableDistricts);

        setShippingInfo(prev => ({
            ...prev,
            city: mappedCity || prev.city,
            district: matchedDistrict || prev.district,
            ward: loc.ward || prev.ward,
            address: fullAddr.startsWith('Toạ độ:')
                ? prev.address
                : (loc.address || fullAddr || prev.address)
        }));
        setShowMapModal(false);
    };

    const totalAmount = checkoutItems.reduce(
        (sum, item) => sum + Number(item.price) * Number(item.quantity),
        0
    );
    const couponItemsKey = JSON.stringify(checkoutItems.map(item => [item.variantId, item.quantity]));
    useEffect(() => {
        if (!checkoutItems.length || checkoutItems.some(item => !item.variantId)) return;
        let active = true;
        fetch(`${API_BASE}/customer/coupons.php`, {
            method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: checkoutItems.map(item => ({ variantId: item.variantId, quantity: item.quantity })), couponCode })
        }).then(async res => {
            const body = await res.json();
            if (!res.ok) throw new Error(body.message || 'Không thể kiểm tra mã giảm giá.');
            if (active) { setCouponQuote(body.data); setCouponError(''); }
        }).catch(error => { if (active) { setCouponQuote(null); setCouponError(error.message); } });
        return () => { active = false; };
    }, [couponItemsKey, couponCode]);
    const selectedCoupon = couponQuote?.selected;
    const displayedSubtotal = couponQuote?.subtotal ?? totalAmount;
    const displayedDiscount = selectedCoupon?.usable ? selectedCoupon.discount : 0;

    const distanceKm = useMemo(
        () => Math.max(...(shopWarehouses.length ? shopWarehouses : [shopWarehouse]).map(warehouse => estimateDistanceKm(warehouse, shippingInfo, selectedMapLocation))),
        [shopWarehouses, shippingInfo, selectedMapLocation]
    );

    const timeSlot = useMemo(() => getTimeSlotInfo(currentHour), [currentHour]);
    const normalizedBuyerCity = normalizeCityName(shippingInfo.city) || shippingInfo.city.trim();
    const normalizedShopCity = normalizeCityName(shopWarehouse.city) || shopWarehouse.city.trim();
    const isSameCityAsShop = Boolean(normalizedBuyerCity) && shopWarehouses.length > 0 && shopWarehouses.every(warehouse => normalizeCityName(warehouse.city) === normalizedBuyerCity);

    const getShippingUnavailableReason = (option: ShippingOption): string | undefined => {
        if (option.requireSameCityAsShop && !isSameCityAsShop) {
            return `Cần cùng thành phố với kho Shop (${normalizedShopCity})`;
        }
        if (option.minOrderAmount && totalAmount < option.minOrderAmount) {
            return `Áp dụng cho đơn từ ${option.minOrderAmount.toLocaleString('vi-VN')}đ`;
        }
        if (option.supportedCities && option.supportedCities.length > 0 && normalizedBuyerCity) {
            if (!option.supportedCities.includes(normalizedBuyerCity)) {
                return `Chưa hỗ trợ tại ${normalizedBuyerCity}`;
            }
        }
        return undefined;
    };

    useEffect(() => {
        const currentOption = SHIPPING_OPTIONS.find(o => o.key === shippingMethod);
        if (!currentOption || getShippingUnavailableReason(currentOption)) {
            const fallbackOption =
                SHIPPING_OPTIONS.find(o => o.key === 'standard' && !getShippingUnavailableReason(o)) ||
                SHIPPING_OPTIONS.find(o => !getShippingUnavailableReason(o)) ||
                SHIPPING_OPTIONS[3];
            if (fallbackOption && fallbackOption.key !== shippingMethod) {
                setShippingMethod(fallbackOption.key);
            }
        }
    }, [normalizedBuyerCity, normalizedShopCity, totalAmount, shippingMethod]);

    const selectedShipping =
        SHIPPING_OPTIONS.find((item) => item.key === shippingMethod && !getShippingUnavailableReason(item)) ?? SHIPPING_OPTIONS[3];
    const shippingFee = (shopWarehouses.length ? shopWarehouses : [shopWarehouse]).reduce(
        (sum, warehouse) => sum + calculateDynamicShippingFee(selectedShipping, estimateDistanceKm(warehouse, shippingInfo, selectedMapLocation), currentHour), 0);
    const grandTotalAmount = Math.max(0, totalAmount + shippingFee - displayedDiscount);

    const saveLocalOrderSnapshot = (orderRecord: any) => {
        try {
            const currentUserStr = localStorage.getItem('currentUser') ||
                                   localStorage.getItem('user') ||
                                   localStorage.getItem('auth_user') || 'default_user';

            const userKey = `orders_${currentUserStr}`;
            const existingOrders = JSON.parse(localStorage.getItem(userKey) || '[]');
            existingOrders.unshift(orderRecord);
            localStorage.setItem(userKey, JSON.stringify(existingOrders));

            const globalOrdersKey = 'customer_orders';
            const globalOrders = JSON.parse(localStorage.getItem(globalOrdersKey) || '[]');
            globalOrders.unshift(orderRecord);
            localStorage.setItem(globalOrdersKey, JSON.stringify(globalOrders));

            const sellerOrdersKey = 'seller_orders';
            const sellerOrders = JSON.parse(localStorage.getItem(sellerOrdersKey) || '[]');
            sellerOrders.unshift(orderRecord);
            localStorage.setItem(sellerOrdersKey, JSON.stringify(sellerOrders));

            if (orderRecord?.orderCode) {
                localStorage.setItem(
                    `vnpay_order_${String(orderRecord.orderCode).trim()}`,
                    JSON.stringify(orderRecord)
                );
            }
        } catch (err) {
            console.error('Lỗi lưu đồng bộ đơn hàng:', err);
        }
    };

    const handleConfirmVietqrPayment = async () => {
        if (!vietqrSession || confirmingVietqr) return;
        setConfirmingVietqr(true);
        try {
            const res = await fetch(`${API_BASE}/seller/vietqr_payment.php?action=confirm`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderCode: vietqrSession.orderCode,
                    transactionId: `VIETQR-${vietqrSession.orderCode}`
                })
            });
            notifyUnauthorizedResponse(res);
            const json = await res.json();
            if (!res.ok || json?.status !== 'success') {
                throw new Error(json?.message || 'Không thể xác nhận giao dịch VietQR.');
            }

            const paidTxnId = json?.data?.transactionId || `VIETQR-${vietqrSession.orderCode}`;
            const paidSnapshot = {
                ...vietqrSession.orderData,
                paymentStatus: 'paid',
                status: 'Đã thanh toán',
                transactionId: paidTxnId
            };
            saveLocalOrderSnapshot(paidSnapshot);
            await refreshCart();
            setVietqrSession(null);
            navigate(
                `/order-success?payment=vietqr&status=success&orderCode=${encodeURIComponent(vietqrSession.orderCode)}&txnId=${encodeURIComponent(paidTxnId)}`
            );
        } catch (err: any) {
            alert(err?.message || 'Xác nhận giao dịch VietQR thất bại.');
        } finally {
            setConfirmingVietqr(false);
        }
    };

    const verifyPaypalOnBackend = async (
        paypalOrderId: string,
        orderCtx: CreatedOrderContext,
        captureIdFromSdk?: string
    ) => {
        setVerifyingPaypal(true);
        try {
            const res = await fetch(`${API_BASE}/verify_paypal.php`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderID: paypalOrderId,
                    captureId: captureIdFromSdk || undefined,
                    internalOrderId: orderCtx.id,
                    orderCode: orderCtx.orderCode,
                    buyerEmail: buyerEmail.trim()
                })
            });
            notifyUnauthorizedResponse(res);

            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.message || data?.error || 'Xác thực giao dịch PayPal ở backend thất bại.');
            }

            const finalTxnId = data.captureId || captureIdFromSdk || paypalOrderId;
            const paidSnapshot = {
                ...orderCtx.orderData,
                paymentStatus: 'paid',
                transactionId: finalTxnId
            };
            saveLocalOrderSnapshot(paidSnapshot);
            localStorage.setItem('pendingPayPalOrder', JSON.stringify(paidSnapshot));

            await refreshCart();
            setPendingPaypalOrder(null);
            navigate(
                `/order-success?payment=paypal&status=success&orderCode=${encodeURIComponent(orderCtx.orderCode)}&txnId=${encodeURIComponent(finalTxnId)}`
            );
        } catch (err: any) {
            console.error('Lỗi xác thực PayPal:', err);
            alert(err?.message || 'Không thể xác thực giao dịch PayPal với máy chủ.');
        } finally {
            setVerifyingPaypal(false);
        }
    };

    const handleSandboxApproveAndCapture = async () => {
        if (!pendingPaypalOrder || verifyingPaypal) return;
        if (!buyerEmail.trim()) {
            alert('Vui lòng nhập tài khoản Buyer Sandbox!');
            return;
        }
        const simulatedPaypalOrderId = `PAYPAL-SB-${Date.now()}`;
        await verifyPaypalOnBackend(simulatedPaypalOrderId, pendingPaypalOrder);
    };

    useEffect(() => {
        if (!pendingPaypalOrder || verifyingPaypal) return;

        let cancelled = false;
        setPaypalSdkFallback(false);

        if (!PAYPAL_CLIENT_ID) {
            setPaypalSdkFallback(true);
            return;
        }

        loadPayPalSdkScript(PAYPAL_CLIENT_ID)
            .then((paypalSdk) => {
                if (cancelled || !paypalContainerRef.current || !paypalSdk?.Buttons) return;
                paypalContainerRef.current.innerHTML = '';

                const usdAmount = Math.max(1, Number((pendingPaypalOrder.finalAmount / 25000).toFixed(2))).toFixed(2);
                const buttonsInstance = paypalSdk.Buttons({
                    createOrder: (_data: any, actions: any) => {
                        return actions.order.create({
                            purchase_units: [{
                                reference_id: pendingPaypalOrder.orderCode,
                                custom_id: String(pendingPaypalOrder.id),
                                amount: {
                                    currency_code: 'USD',
                                    value: usdAmount
                                }
                            }]
                        });
                    },
                    onApprove: async (data: any, actions: any) => {
                        const captureDetails = await actions.order.capture();
                        const sdkCaptureId =
                            captureDetails?.purchase_units?.[0]?.payments?.captures?.[0]?.id || undefined;
                        await verifyPaypalOnBackend(String(data.orderID), pendingPaypalOrder, sdkCaptureId);
                    },
                    onError: (err: any) => {
                        console.error('PayPal SDK runtime error:', err);
                        if (!cancelled && !paypalContainerRef.current?.childElementCount) {
                            setPaypalSdkFallback(true);
                        }
                    }
                });

                return buttonsInstance.render(paypalContainerRef.current);
            })
            .catch((err) => {
                console.error('PayPal SDK load/render failed:', err);
                if (!cancelled) {
                    setPaypalSdkFallback(true);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [pendingPaypalOrder?.orderCode, verifyingPaypal]);

    const validateFormBeforeSubmit = (): boolean => {
        if (checkoutItems.length === 0) {
            alert('Giỏ hàng thanh toán đang trống!');
            navigate('/cart');
            return false;
        }

        if (totalAmount <= 0) {
            alert('Tổng tiền đơn hàng không hợp lệ!');
            return false;
        }

        if (!shippingInfo.fullName.trim() || !shippingInfo.phone.trim() || !shippingInfo.address.trim() || !shippingInfo.city.trim() || !shippingInfo.district.trim()) {
            alert('Vui lòng nhập đầy đủ thông tin nhận hàng!');
            return false;
        }

        if (!/^0\d{9,10}$/.test(shippingInfo.phone)) {
            alert('Số điện thoại phải gồm 10-11 chữ số và bắt đầu bằng số 0!');
            return false;
        }

        const missingVariant = checkoutItems.some(i => !i.variantId || i.variantId < 1);
        if (missingVariant) {
            alert('Thiếu thông tin biến thể sản phẩm (variantId) để lưu đơn xuống CSDL. Hãy chọn sản phẩm trực tiếp từ danh mục/giỏ hàng.');
            return false;
        }

        return true;
    };

    const handleOrderSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!platformSettings || platformSettings.maintenanceMode || !paymentAllowed(paymentMethod)) return;
        if (warehouseLoading || warehouseError || shopWarehouses.length === 0) return;

        if (loading || verifyingPaypal || confirmingVietqr) return;
        if (!validateFormBeforeSubmit()) return;

        setLoading(true);
        setVietqrSession(null);
        setPendingPaypalOrder(null);

        try {
            if (saveAsDefault && user?.role === 'customer') {
                await customerAddressApi.saveDefaultAddress({
                    recipientName: shippingInfo.fullName.trim(),
                    phone: shippingInfo.phone.trim(),
                    city: normalizedBuyerCity || shippingInfo.city.trim(),
                    district: shippingInfo.district.trim(),
                    ward: shippingInfo.ward.trim(),
                    addressLine: shippingInfo.address.trim()
                });
            }
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };

            const backendPaymentMethod =
                paymentMethod === 'vnpay' || paymentMethod === 'vietqr'
                    ? 'BANK_TRANSFER'
                    : paymentMethod === 'paypal'
                        ? 'PAYPAL'
                        : 'COD';

            const createRes = await fetch(`${API_BASE}/customer/orders.php?action=create`, {
                method: 'POST',
                credentials: 'include',
                headers,
                body: JSON.stringify({
                    items: checkoutItems.map(item => ({
                        variantId: item.variantId,
                        quantity: item.quantity
                    })),
                    shippingAddress: {
                        recipientName: shippingInfo.fullName.trim(),
                        phone: shippingInfo.phone.trim(),
                        addressLine: shippingInfo.address.trim(),
                        ward: shippingInfo.ward.trim(),
                        district: shippingInfo.district.trim(),
                        city: normalizedBuyerCity || shippingInfo.city.trim(),
                        ...(selectedMapLocation ? { lat: selectedMapLocation.lat, lng: selectedMapLocation.lng } : {})
                    },
                    paymentMethod: backendPaymentMethod,
                    couponCode,
                    shippingMethod: selectedShipping.key,
                    shippingFee,
                    distanceKm,
                    orderHour: currentHour,
                    shopWarehouseCity: normalizedShopCity
                })
            });
            notifyUnauthorizedResponse(createRes);

            const createJson = await createRes.json();
            if (!createRes.ok || createJson?.status !== 'success' || !createJson?.data?.orderCode) {
                throw new Error(createJson?.message || `Không thể tạo đơn hàng (HTTP ${createRes.status})`);
            }

            const dbOrder = createJson.data;
            const orderCode: string = String(dbOrder.orderCode);
            const finalAmount: number = Number(dbOrder.finalAmount || grandTotalAmount);
            const savedShippingFee: number = Number(dbOrder.shippingFee ?? shippingFee);
            const savedShippingMethod: string = String(dbOrder.shippingMethod || selectedShipping.key);

            const methodLabel =
                paymentMethod === 'cod'
                    ? 'Thanh toán khi nhận hàng (COD)'
                    : paymentMethod === 'vietqr'
                        ? 'Chuyển khoản trực tiếp (VietQR)'
                        : paymentMethod === 'vnpay'
                            ? 'VNPay QR Sandbox'
                            : 'PayPal Sandbox';

            const fullAddress = [
                shippingInfo.address.trim(),
                shippingInfo.ward.trim(),
                shippingInfo.district.trim(),
                normalizedBuyerCity || shippingInfo.city.trim()
            ].filter(Boolean).join(', ');

            const orderData = {
                id: dbOrder.id ?? orderCode,
                orderCode,
                items: checkoutItems,
                shippingInfo: {
                    ...shippingInfo,
                    city: normalizedBuyerCity || shippingInfo.city.trim(),
                    fullAddress
                },
                shopWarehouseCity: normalizedShopCity,
                shopWarehouseAddress: shopWarehouse.address,
                distanceKm,
                orderHour: currentHour,
                shippingMethod: savedShippingMethod,
                shippingLabel: `${selectedShipping.label} (${selectedShipping.eta})`,
                shippingFee: savedShippingFee,
                amount: finalAmount,
                totalAmount: finalAmount,
                paymentMethod: methodLabel,
                method: methodLabel,
                status: 'Chờ xác nhận',
                createdAt: new Date().toISOString(),
                date: new Date().toISOString()
            };

            if (paymentMethod !== 'cod') saveLocalOrderSnapshot(orderData);

            if (paymentMethod === 'vietqr') {
                const qrRes = await fetch(`${API_BASE}/seller/vietqr_payment.php?action=create`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ orderCode })
                });
                notifyUnauthorizedResponse(qrRes);
                const qrJson = await qrRes.json();
                if (!qrRes.ok || !qrJson?.data?.qrImageUrl) {
                    throw new Error(qrJson?.message || 'Không thể khởi tạo mã VietQR.');
                }

                setVietqrSession({
                    orderId: dbOrder.id ?? orderCode,
                    orderCode,
                    amount: Number(qrJson.data.amount || finalAmount),
                    bankId: String(qrJson.data.bankId || ''),
                    accountNo: String(qrJson.data.accountNo || ''),
                    accountName: String(qrJson.data.accountName || ''),
                    transferNote: String(qrJson.data.transferNote || orderCode),
                    qrImageUrl: String(qrJson.data.qrImageUrl),
                    orderData
                });
                setLoading(false);
                return;
            }

            if (paymentMethod === 'vnpay') {
                localStorage.setItem('pendingVNPayOrder', JSON.stringify(orderData));
                const vnpRes = await fetch(`${API_BASE}/vnpay_create_payment.php`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        orderCode,
                        amount: finalAmount
                    })
                });
                notifyUnauthorizedResponse(vnpRes);

                if (!vnpRes.ok) {
                    throw new Error(`VNPay trả về HTTP ${vnpRes.status}`);
                }

                const vnpResult = await vnpRes.json();
                if (vnpResult.code === '00' && typeof vnpResult.data === 'string') {
                    window.location.href = vnpResult.data;
                    return;
                }

                throw new Error(vnpResult.message || 'Không thể tạo giao dịch VNPay!');
            }

            if (paymentMethod === 'paypal') {
                localStorage.setItem('pendingPayPalOrder', JSON.stringify(orderData));
                setPendingPaypalOrder({
                    id: dbOrder.id ?? orderCode,
                    orderCode,
                    finalAmount,
                    orderData
                });
                setLoading(false);
                return;
            }

            await refreshCart();
            navigate(`/order-success?payment=cod&orderCode=${encodeURIComponent(orderCode)}`, { state: { order: orderData } });
        } catch (error: any) {
            console.error('Lỗi đặt hàng:', error);
            alert(error?.message || 'Có lỗi xảy ra khi tạo đơn hàng!');
            setLoading(false);
        }
    };

    const cityOptions = [...new Set([...CITY_LIST, normalizedBuyerCity, shippingInfo.city].filter(Boolean))];
    const districtOptions = [...new Set([...(LOCATION_DATA[normalizedBuyerCity] || LOCATION_DATA[shippingInfo.city] || []), shippingInfo.district].filter(Boolean))];
    const isSubmitDisabled = loading || warehouseLoading || Boolean(warehouseError) || shopWarehouses.length === 0 || !platformSettings || Boolean(platformSettingsError) || platformSettings.maintenanceMode || !paymentAllowed(paymentMethod) || verifyingPaypal || confirmingVietqr || checkoutItems.length === 0 || (couponCode !== '' && (!couponQuote || !selectedCoupon?.usable));

    const getDynamicInputStyle = (fieldKey: string): React.CSSProperties => ({
        ...inputStyle,
        borderColor: focusedField === fieldKey ? '#2563eb' : '#cbd5e1',
        backgroundColor: focusedField === fieldKey ? '#ffffff' : '#f8fafc',
        boxShadow: focusedField === fieldKey ? '0 0 0 3px rgba(37, 99, 235, 0.12)' : 'none'
    });

    const getDynamicSelectStyle = (fieldKey: string): React.CSSProperties => ({
        ...selectStyle,
        borderColor: focusedField === fieldKey ? '#2563eb' : '#cbd5e1',
        backgroundColor: focusedField === fieldKey ? '#ffffff' : '#f8fafc',
        boxShadow: focusedField === fieldKey ? '0 0 0 3px rgba(37, 99, 235, 0.12)' : 'none'
    });

    const MapModalComponent = LocationPickerModal as React.ComponentType<any>;

    return (
        <div style={{
            minHeight: '75vh',
            background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
            padding: '32px 16px 56px',
            fontFamily: 'Inter, system-ui, -apple-system, Arial, sans-serif'
        }}>
            <div style={{ maxWidth: '1120px', margin: '0 auto' }}>
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    marginBottom: '24px'
                }}>
                    <div>
                        <button
                            type="button"
                            onClick={() => navigate(-1)}
                            style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                color: '#475569',
                                fontSize: '13px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                marginBottom: '6px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                            }}
                        >
                            ← Quay lại
                        </button>
                        <h2 style={{
                            margin: 0,
                            fontSize: '24px',
                            fontWeight: 800,
                            color: '#0f172a',
                            letterSpacing: '-0.02em'
                        }}>
                            Thanh Toán Đơn Hàng
                        </h2>
                    </div>

                    <div style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#2563eb',
                        backgroundColor: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        padding: '6px 12px',
                        borderRadius: '999px'
                    }}>
                        Bước 2/2 • Xác nhận & Thanh toán
                    </div>
                </div>

                <form onSubmit={handleOrderSubmit} style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1.6', minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div style={cardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                                <h4 style={{ ...cardTitleStyle, marginBottom: 0 }}>
                                    <span>📍</span>
                                    <span>Địa Chỉ Nhận Hàng</span>
                                </h4>
                                <button
                                    type="button"
                                    onClick={() => setShowMapModal(true)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '7px 14px',
                                        borderRadius: '10px',
                                        backgroundColor: '#eff6ff',
                                        border: '1px solid #bfdbfe',
                                        color: '#1d4ed8',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    <span>🗺️ Chọn trên bản đồ</span>
                                </button>
                            </div>

                            {usingDefaultAddress && <p role="status" style={{ color: '#1d4ed8', marginBottom: 12 }}>Đang dùng địa chỉ mặc định</p>}
                            {addressLoadError && <p role="alert" style={{ color: '#b45309', marginBottom: 12 }}>Không tải được địa chỉ mặc định. Bạn có thể nhập địa chỉ nhận hàng. {addressLoadError}</p>}
                            {selectedMapLocation && (
                                <div style={{
                                    marginBottom: '16px',
                                    padding: '10px 14px',
                                    backgroundColor: '#f0fdf4',
                                    border: '1px solid #bbf7d0',
                                    borderRadius: '10px',
                                    fontSize: '12px',
                                    color: '#166534',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px'
                                }}>
                                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        <span style={{ fontWeight: 700 }}>✓ Đã định vị bản đồ: </span>
                                        <span>{selectedMapLocation.fullAddress}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowMapModal(true)}
                                        style={{
                                            border: 'none',
                                            background: 'none',
                                            color: '#2563eb',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            textDecoration: 'underline',
                                            fontSize: '11px',
                                            whiteSpace: 'nowrap'
                                        }}
                                    >
                                        Đổi vị trí
                                    </button>
                                </div>
                            )}

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                                    <label style={labelStyle}>
                                        <span>Họ và tên <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input
                                            type="text"
                                            value={shippingInfo.fullName}
                                            onFocus={() => setFocusedField('fullName')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, fullName: e.target.value }); }}
                                            placeholder="Nhập họ tên người nhận"
                                            required
                                            style={getDynamicInputStyle('fullName')}
                                        />
                                    </label>

                                    <label style={labelStyle}>
                                        <span>Số điện thoại <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input
                                            type="text"
                                            value={shippingInfo.phone}
                                            onFocus={() => setFocusedField('phone')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={handlePhoneChange}
                                            placeholder="09xxxxxxxx"
                                            required
                                            style={getDynamicInputStyle('phone')}
                                        />
                                    </label>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                                    <label style={labelStyle}>
                                        <span>Tỉnh / Thành phố <span style={{ color: '#ef4444' }}>*</span></span>
                                        <select
                                            value={normalizedBuyerCity || shippingInfo.city}
                                            onFocus={() => setFocusedField('city')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={handleCityChange}
                                            required
                                            style={getDynamicSelectStyle('city')}
                                        >
                                            <option value="">-- Chọn Tỉnh / TP --</option>
                                            {cityOptions.map(city => (
                                                <option key={city} value={city}>{city}</option>
                                            ))}
                                        </select>
                                    </label>

                                    <label style={labelStyle}>
                                        <span>Quận / Huyện <span style={{ color: '#ef4444' }}>*</span></span>
                                        <select
                                            value={shippingInfo.district}
                                            onFocus={() => setFocusedField('district')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={handleDistrictChange}
                                            required
                                            style={getDynamicSelectStyle('district')}
                                        >
                                            <option value="">-- Chọn Quận / Huyện --</option>
                                            {districtOptions.map(district => (
                                                <option key={district} value={district}>{district}</option>
                                            ))}
                                        </select>
                                    </label>

                                    <label style={labelStyle}>
                                        <span>Phường / Xã</span>
                                        <input
                                            type="text"
                                            value={shippingInfo.ward}
                                            onFocus={() => setFocusedField('ward')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, ward: e.target.value }); }}
                                            placeholder="VD: Phường Bến Nghé"
                                            style={getDynamicInputStyle('ward')}
                                        />
                                    </label>
                                </div>

                                <label style={labelStyle}>
                                    <span>Địa chỉ cụ thể <span style={{ color: '#ef4444' }}>*</span></span>
                                    <input
                                        type="text"
                                        value={shippingInfo.address}
                                        onFocus={() => setFocusedField('address')}
                                        onBlur={() => setFocusedField(null)}
                                        onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, address: e.target.value }); }}
                                        placeholder="Số nhà, tên đường..."
                                        required
                                        style={getDynamicInputStyle('address')}
                                    />
                                </label>

                                {user?.role === 'customer' && (
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={saveAsDefault}
                                            onChange={e => setSaveAsDefault(e.target.checked)}
                                        />
                                        <span>Lưu địa chỉ này làm mặc định</span>
                                    </label>
                                )}
                            </div>
                        </div>

                        <div style={cardStyle}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                                <h4 style={{ ...cardTitleStyle, marginBottom: 0 }}>
                                    <span>🚚</span>
                                    <span>Phương Thức Giao Hàng Tận Nơi</span>
                                </h4>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f766e', backgroundColor: '#f0fdfa', border: '1px solid #99f6e4', padding: '4px 10px', borderRadius: '999px' }}>
                                        Đang chọn: {selectedShipping.label} • {shippingFee.toLocaleString('vi-VN')}đ
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setIsShippingExpanded(prev => !prev)}
                                        title={isShippingExpanded ? 'Rút lại danh sách giao hàng' : 'Mở danh sách giao hàng'}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '4px 10px',
                                            borderRadius: '999px',
                                            border: '1px solid #cbd5e1',
                                            backgroundColor: '#f8fafc',
                                            color: '#334155',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <span>{isShippingExpanded ? '▲ Rút lại' : '▼ Mở ra'}</span>
                                    </button>
                                </div>
                            </div>

                            {!isShippingExpanded ? (
                                <div style={{ padding: '12px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                    <div>
                                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>{selectedShipping.label}</div>
                                        <div style={{ fontSize: '12px', color: '#64748b' }}>Dự kiến: {selectedShipping.eta} • {distanceKm} km • Khung giờ {currentHour}h</div>
                                    </div>
                                    <strong style={{ fontSize: '14px', color: '#1d4ed8' }}>{shippingFee.toLocaleString('vi-VN')}đ</strong>
                                </div>
                            ) : (
                                <>
                                    <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div>🏪 <strong>Kho Shop ({normalizedShopCity}){shopWarehouses.length > 1 ? ` và ${shopWarehouses.length - 1} kho khác` : ''}:</strong> {shopWarehouse.address}</div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', color: '#475569' }}>
                                            <span>📏 Khoảng cách ước tính: <strong>{distanceKm} km</strong></span>
                                            <span>🕒 Khung giờ đặt: <strong>{timeSlot.label}</strong></span>
                                        </div>
                                        <div style={{ color: isSameCityAsShop ? '#0f766e' : '#b45309', fontWeight: 600 }}>
                                            {isSameCityAsShop
                                                ? `✓ Địa chỉ nhận hàng cùng thành phố (${normalizedShopCity}) với kho Shop — Đủ điều kiện giao hỏa tốc`
                                                : `Khác thành phố với kho Shop (${normalizedShopCity}) — Hỏa tốc bị khóa`}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                                        {(['fast_delivery', 'standard_delivery', 'flexible_delivery'] as ShippingGroupKey[]).map(groupKey => {
                                            const meta = SHIPPING_GROUP_META[groupKey];
                                            const groupOptions = SHIPPING_OPTIONS.filter(opt => opt.group === groupKey);
                                            return (
                                                <div key={groupKey} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                                    <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
                                                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>{meta.title}</div>
                                                        <div style={{ fontSize: '12px', color: '#64748b' }}>{meta.subtitle}</div>
                                                    </div>

                                                    {groupOptions.map(option => {
                                                        const unavailableReason = getShippingUnavailableReason(option);
                                                        const isDisabled = Boolean(unavailableReason);
                                                        const active = !isDisabled && selectedShipping.key === option.key;
                                                        const dynamicOptionFee = calculateDynamicShippingFee(option, distanceKm, currentHour);
                                                        return (
                                                            <label
                                                                key={option.key}
                                                                onClick={() => {
                                                                    if (isDisabled) return;
                                                                    setShippingMethod(option.key);
                                                                }}
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'space-between',
                                                                    gap: '12px',
                                                                    padding: '14px 16px',
                                                                    border: active ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                                                                    backgroundColor: isDisabled ? '#f8fafc' : active ? '#eff6ff' : '#ffffff',
                                                                    opacity: isDisabled ? 0.65 : 1,
                                                                    borderRadius: '12px',
                                                                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                            >
                                                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                                                    <input
                                                                        type="radio"
                                                                        name="shippingMethod"
                                                                        disabled={isDisabled}
                                                                        checked={active}
                                                                        onChange={() => {
                                                                            if (isDisabled) return;
                                                                            setShippingMethod(option.key);
                                                                        }}
                                                                        style={{ marginTop: '3px' }}
                                                                    />
                                                                    <div>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                            <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                                                                                {option.label}
                                                                            </span>
                                                                            <span style={{ fontSize: '11px', color: '#64748b' }}>
                                                                                ({option.englishLabel})
                                                                            </span>
                                                                            {option.badge && !isDisabled && (
                                                                                <span style={{
                                                                                    fontSize: '11px',
                                                                                    fontWeight: 700,
                                                                                    color: '#1d4ed8',
                                                                                    backgroundColor: '#dbeafe',
                                                                                    padding: '2px 8px',
                                                                                    borderRadius: '999px'
                                                                                }}>
                                                                                    {option.badge}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div style={{ fontSize: '12px', color: isDisabled ? '#b45309' : '#0f766e', fontWeight: 600, marginTop: '2px' }}>
                                                                            {unavailableReason || `Dự kiến giao: ${option.eta} • Gồm ${distanceKm} km + khung giờ ${currentHour}h`}
                                                                        </div>
                                                                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                                                                            {option.description}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                    <span style={{ fontSize: '14px', fontWeight: 700, color: isDisabled ? '#64748b' : '#1d4ed8' }}>
                                                                        {dynamicOptionFee.toLocaleString('vi-VN')}đ
                                                                    </span>
                                                                </div>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </div>

                        <div style={cardStyle}>
                            <h4 style={cardTitleStyle}>
                                <span>💳</span>
                                <span>Phương Thức Thanh Toán</span>
                            </h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {platformSettings?.allowCod && <label onClick={() => setPaymentMethod('cod')} style={getPaymentCardStyle(paymentMethod === 'cod')}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <input type="radio" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                                        <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>Thanh toán khi nhận hàng (COD)</span>
                                    </div>
                                </label>}
                                {platformSettings?.allowBank && <label onClick={() => setPaymentMethod('vietqr')} style={getPaymentCardStyle(paymentMethod === 'vietqr')}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <input type="radio" checked={paymentMethod === 'vietqr'} onChange={() => setPaymentMethod('vietqr')} />
                                        <div>
                                            <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>Chuyển khoản trực tiếp (VietQR)</span>
                                            <div style={{ fontSize: '12px', color: '#64748b' }}>Quét mã QR ngân hàng tự điền số tiền & mã đơn</div>
                                        </div>
                                    </div>
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f766e', backgroundColor: '#ccfbf1', padding: '2px 8px', borderRadius: '999px' }}>
                                        FR-65
                                    </span>
                                </label>}
                                {platformSettings?.allowBank && <label onClick={() => setPaymentMethod('vnpay')} style={getPaymentCardStyle(paymentMethod === 'vnpay')}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <input type="radio" checked={paymentMethod === 'vnpay'} onChange={() => setPaymentMethod('vnpay')} />
                                        <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>VNPay QR Sandbox</span>
                                    </div>
                                </label>}
                                {platformSettings?.allowCredit && <label onClick={() => setPaymentMethod('paypal')} style={getPaymentCardStyle(paymentMethod === 'paypal')}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <input type="radio" checked={paymentMethod === 'paypal'} onChange={() => setPaymentMethod('paypal')} />
                                        <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>PayPal Sandbox</span>
                                    </div>
                                </label>}
                            </div>
                        </div>
                    </div>

                    <div style={{ flex: '1', minWidth: '280px', ...cardStyle }}>
                        <h4 style={cardTitleStyle}>
                            <span>🧾</span>
                            <span>Tóm Tắt Đơn Hàng</span>
                        </h4>

                        <div style={{ marginBottom: '16px' }}>
                            <strong>Mã giảm giá</strong>
                            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                <input aria-label="Mã giảm giá" value={couponInput} onFocus={() => setShowCoupons(true)} onChange={e => setCouponInput(e.target.value.toUpperCase())} placeholder="Nhập mã hoặc chọn bên dưới" style={{ flex: 1, minWidth: 0, padding: 9, border: '1px solid #cbd5e1', borderRadius: 8 }} />
                                <button type="button" onClick={() => { setCouponCode(couponInput.trim()); setShowCoupons(false); }} style={{ padding: '8px 12px', background: '#2563eb', color: 'white', borderRadius: 8 }}>Áp dụng</button>
                            </div>
                            {couponCode && <button type="button" onClick={() => { setCouponCode(''); setCouponInput(''); }} style={{ color: '#2563eb', marginTop: 6 }}>Bỏ mã {couponCode}</button>}
                            {couponError && <p style={{ color: '#dc2626' }}>{couponError}</p>}
                            {selectedCoupon?.reason && <p style={{ color: '#dc2626' }}>{selectedCoupon.reason}</p>}
                            {showCoupons && <div style={{ maxHeight: 190, overflowY: 'auto', marginTop: 8 }}>
                                {couponQuote?.coupons.length === 0 && <p>Hiện chưa có mã giảm giá.</p>}
                                {couponQuote?.coupons.map(coupon => <button key={coupon.code} type="button" onClick={() => { if (coupon.usable) { setCouponCode(coupon.code); setCouponInput(coupon.code); setShowCoupons(false); } }} disabled={!coupon.usable} style={{ display: 'block', width: '100%', padding: 8, textAlign: 'left', border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 5, opacity: coupon.usable ? 1 : 0.65 }}>
                                    <strong>{coupon.code}</strong> · {coupon.shopName || 'Toàn sàn'} · {coupon.discountType === 'percent' ? `${coupon.discountValue}%` : `${Number(coupon.discountValue).toLocaleString('vi-VN')} đ`}
                                    <small style={{ display: 'block' }}>{coupon.usable ? `Giảm ${Number(coupon.discount).toLocaleString('vi-VN')} đ` : coupon.reason}</small>
                                </button>)}
                            </div>}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
                            {checkoutItems.map((item, idx) => (
                                <div key={`${item.variantId ?? idx}-${item.name}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', color: '#334155' }}>
                                    <span>{item.name} × {item.quantity}</span>
                                    <strong>{(Number(item.price) * Number(item.quantity)).toLocaleString('vi-VN')}đ</strong>
                                </div>
                            ))}
                        </div>

                        <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '14px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>Tạm tính</span>
                                <span>{displayedSubtotal.toLocaleString('vi-VN')}đ</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>Phí vận chuyển ({selectedShipping.label} • {distanceKm}km)</span>
                                <span>{shippingFee.toLocaleString('vi-VN')}đ</span>
                            </div>
                            {displayedDiscount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                                <span>Giảm giá</span>
                                <span>-{displayedDiscount.toLocaleString('vi-VN')}đ</span>
                            </div>}
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '17px', fontWeight: 800, color: '#0f172a', paddingTop: '6px' }}>
                                <span>Tổng thanh toán</span>
                                <span style={{ color: '#2563eb' }}>{grandTotalAmount.toLocaleString('vi-VN')}đ</span>
                            </div>
                        </div>

                        {(warehouseError || platformSettingsError || platformSettings?.maintenanceMode) && <p role="alert" style={{ color: '#dc2626' }}>{warehouseError || platformSettingsError || 'Hệ thống đang bảo trì.'}</p>}
                        <button
                            type="submit"
                            disabled={isSubmitDisabled}
                            style={{
                                marginTop: '20px',
                                width: '100%',
                                height: '46px',
                                borderRadius: '12px',
                                border: 'none',
                                backgroundColor: isSubmitDisabled ? '#94a3b8' : '#2563eb',
                                color: '#ffffff',
                                fontSize: '15px',
                                fontWeight: 700,
                                cursor: isSubmitDisabled ? 'not-allowed' : 'pointer'
                            }}
                        >
                            {loading ? 'Đang xử lý...' : 'Đặt Hàng Ngay'}
                        </button>

                        {vietqrSession && (
                            <div style={{ marginTop: '16px', padding: '16px', borderRadius: '12px', border: '1px solid #99f6e4', backgroundColor: '#f0fdfa' }}>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f766e', marginBottom: '8px' }}>
                                    Quét VietQR — Đơn #{vietqrSession.orderCode}
                                </div>
                                <img
                                    src={vietqrSession.qrImageUrl}
                                    alt={`VietQR ${vietqrSession.orderCode}`}
                                    style={{ width: '210px', height: '210px', objectFit: 'contain', display: 'block', margin: '0 auto 12px', borderRadius: '8px', backgroundColor: '#fff', padding: '6px' }}
                                />
                                <div style={{ fontSize: '12px', color: '#1e293b', display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '12px' }}>
                                    <div>Ngân hàng: <strong>{vietqrSession.bankId}</strong></div>
                                    <div>Số tài khoản: <strong>{vietqrSession.accountNo}</strong></div>
                                    <div>Chủ tài khoản: <strong>{vietqrSession.accountName}</strong></div>
                                    <div>Số tiền: <strong style={{ color: '#0f766e' }}>{vietqrSession.amount.toLocaleString('vi-VN')}đ</strong></div>
                                    <div>Nội dung CK: <strong>{vietqrSession.transferNote}</strong></div>
                                </div>
                                <button
                                    type="button"
                                    disabled={confirmingVietqr}
                                    onClick={handleConfirmVietqrPayment}
                                    style={{
                                        width: '100%',
                                        height: '42px',
                                        borderRadius: '10px',
                                        border: 'none',
                                        backgroundColor: '#0f766e',
                                        color: '#ffffff',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        cursor: confirmingVietqr ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {confirmingVietqr ? 'Đang xác nhận giao dịch...' : 'Tôi đã chuyển khoản (Xác nhận giao dịch)'}
                                </button>
                            </div>
                        )}

                        {pendingPaypalOrder && (
                            <div style={{ marginTop: '16px', padding: '14px', borderRadius: '12px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff' }}>
                                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>
                                    Xác thực PayPal cho đơn #{pendingPaypalOrder.orderCode}
                                </div>
                                <div ref={paypalContainerRef} />
                                {(paypalSdkFallback || !PAYPAL_CLIENT_ID) && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                        <input
                                            type="email"
                                            value={buyerEmail}
                                            onChange={e => setBuyerEmail(e.target.value)}
                                            style={inputStyle}
                                        />
                                        <button
                                            type="button"
                                            disabled={verifyingPaypal}
                                            onClick={handleSandboxApproveAndCapture}
                                            style={{
                                                height: '40px',
                                                borderRadius: '10px',
                                                border: 'none',
                                                backgroundColor: '#0284c7',
                                                color: '#fff',
                                                fontWeight: 700,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {verifyingPaypal ? 'Đang xác thực...' : 'Xác nhận thanh toán Sandbox'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </form>

                {showMapModal && (
                    <MapModalComponent
                        isOpen={showMapModal}
                        onClose={() => setShowMapModal(false)}
                        onSelect={handleMapLocationSelect}
                        onConfirm={handleMapLocationSelect}
                        onSelectLocation={handleMapLocationSelect}
                        onChange={handleMapLocationSelect}
                    />
                )}
            </div>
        </div>
    );
}
