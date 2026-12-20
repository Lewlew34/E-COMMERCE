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

interface CouponOption {
    code: string;
    shopName?: string;
    discount: number;
    reason: string | null;
    usable: boolean;
    discountType: string;
    discountValue: number;
    minSubtotal: number;
}

interface CouponQuote {
    subtotal: number;
    shippingFee: number;
    coupons: CouponOption[];
    selected?: CouponOption | null;
}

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
export type RegionKey = 'south' | 'central' | 'north';

export interface ShippingOption {
    key: ShippingMethodKey;
    group: ShippingGroupKey;
    label: string;
    englishLabel: string;
    eta: string;
    description: string;
    badge?: string;
    minOrderAmount?: number;
    requireSameCityAsShop?: boolean;
    requireSameRegionAsShop?: boolean;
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

const REGION_BY_CITY: Record<string, RegionKey> = {
    'TP. Hồ Chí Minh': 'south',
    'Bình Dương': 'south',
    'Đồng Nai': 'south',
    'Cần Thơ': 'south',
    'Bà Rịa - Vũng Tàu': 'south',
    'Long An': 'south',
    'Tây Ninh': 'south',
    'Bình Phước': 'south',
    'Tiền Giang': 'south',
    'Bến Tre': 'south',
    'Trà Vinh': 'south',
    'Vĩnh Long': 'south',
    'Đồng Tháp': 'south',
    'An Giang': 'south',
    'Kiên Giang': 'south',
    'Hậu Giang': 'south',
    'Sóc Trăng': 'south',
    'Bạc Liêu': 'south',
    'Cà Mau': 'south',
    'Đà Nẵng': 'central',
    'Thừa Thiên Huế': 'central',
    'Quảng Nam': 'central',
    'Quảng Ngãi': 'central',
    'Bình Định': 'central',
    'Phú Yên': 'central',
    'Khánh Hòa': 'central',
    'Ninh Thuận': 'central',
    'Bình Thuận': 'central',
    'Kon Tum': 'central',
    'Gia Lai': 'central',
    'Đắk Lắk': 'central',
    'Đắk Nông': 'central',
    'Lâm Đồng': 'central',
    'Thanh Hóa': 'central',
    'Nghệ An': 'central',
    'Hà Tĩnh': 'central',
    'Quảng Bình': 'central',
    'Quảng Trị': 'central',
    'Hà Nội': 'north',
    'Hải Phòng': 'north',
    'Quảng Ninh': 'north',
    'Bắc Ninh': 'north',
    'Hải Dương': 'north',
    'Hưng Yên': 'north',
    'Thái Bình': 'north',
    'Hà Nam': 'north',
    'Nam Định': 'north',
    'Ninh Bình': 'north',
    'Vĩnh Phúc': 'north',
    'Phú Thọ': 'north',
    'Bắc Giang': 'north',
    'Thái Nguyên': 'north',
    'Lạng Sơn': 'north',
    'Cao Bằng': 'north',
    'Bắc Kạn': 'north',
    'Tuyên Quang': 'north',
    'Hà Giang': 'north',
    'Lào Cai': 'north',
    'Yên Bái': 'north',
    'Lai Châu': 'north',
    'Điện Biên': 'north',
    'Sơn La': 'north',
    'Hòa Bình': 'north'
};

const SHIPPING_GROUP_META: Record<ShippingGroupKey, { title: string; subtitle: string }> = {
    fast_delivery: {
        title: 'Hỏa tốc & Trong ngày',
        subtitle: 'Chỉ áp dụng cùng thành phố với kho, có trần phí rõ ràng'
    },
    standard_delivery: {
        title: 'Nhanh & Tiêu chuẩn',
        subtitle: 'Hỗ trợ toàn quốc theo tuyến nội thành / cùng vùng / liên vùng'
    },
    flexible_delivery: {
        title: 'Chậm (Tiết kiệm) & Linh hoạt',
        subtitle: 'Tối ưu chi phí cho đơn không gấp hoặc theo lịch hẹn'
    }
};

export const SHIPPING_OPTIONS: ShippingOption[] = [
    {
        key: 'instant',
        group: 'fast_delivery',
        label: 'Hỏa tốc (Giao 1 - 4 Giờ)',
        englishLabel: 'Instant Delivery',
        eta: '1 - 4 giờ',
        description: 'Giao siêu tốc nội thành khi địa chỉ nhận cùng thành phố với kho',
        badge: 'Siêu tốc',
        requireSameCityAsShop: true
    },
    {
        key: 'same_day',
        group: 'fast_delivery',
        label: 'Giao hàng trong ngày',
        englishLabel: 'Same-day Delivery',
        eta: 'Trong ngày',
        description: 'Áp dụng cho đơn cùng thành phố với kho để đảm bảo giao kịp trong ngày',
        requireSameCityAsShop: true
    },
    {
        key: 'express',
        group: 'standard_delivery',
        label: 'Nhanh (1 - 3 Ngày)',
        englishLabel: 'Express Shipping',
        eta: '1 - 3 ngày',
        description: 'Ưu tiên điều phối và bàn giao nhanh hơn tiêu chuẩn',
        badge: 'Ưu tiên'
    },
    {
        key: 'standard',
        group: 'standard_delivery',
        label: 'Giao hàng tiêu chuẩn',
        englishLabel: 'Standard Shipping',
        eta: '2 - 5 ngày',
        description: 'Cân bằng giữa chi phí và thời gian giao hàng',
        badge: 'Phổ biến'
    },
    {
        key: 'economy',
        group: 'flexible_delivery',
        label: 'Chậm (Tiết kiệm 3 - 7 Ngày)',
        englishLabel: 'Economy / Slow Shipping',
        eta: '3 - 7 ngày',
        description: 'Chi phí thấp nhất, ít biến động theo khung giờ',
        badge: 'Tiết kiệm'
    },
    {
        key: 'next_day',
        group: 'flexible_delivery',
        label: 'Giao hàng ngày hôm sau',
        englishLabel: 'Next-day Delivery',
        eta: 'Ngày hôm sau',
        description: 'Áp dụng cho tuyến nội thành hoặc cùng khu vực với kho',
        requireSameRegionAsShop: true
    },
    {
        key: 'scheduled',
        group: 'flexible_delivery',
        label: 'Giao hàng theo lịch hẹn',
        englishLabel: 'Scheduled Delivery',
        eta: 'Khách hàng lựa chọn',
        description: 'Chủ động sắp xếp thời điểm nhận hàng thuận tiện'
    },
    {
        key: 'international',
        group: 'flexible_delivery',
        label: 'Giao hàng quốc tế',
        englishLabel: 'International Shipping',
        eta: 'Tùy quốc gia',
        description: 'Vận chuyển xuyên biên giới cho đơn từ 500.000đ trở lên',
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
        'Quận 1', 'Quận 3', 'Quận 4', 'Quận 5', 'Quận 6', 'Quận 7', 'Quận 8',
        'Quận 10', 'Quận 11', 'Quận 12', 'Bình Thạnh', 'Gò Vấp', 'Phú Nhuận',
        'Tân Bình', 'Tân Phú', 'Bình Tân', 'TP. Thủ Đức', 'Bình Chánh',
        'Hóc Môn', 'Củ Chi', 'Nhà Bè', 'Cần Giờ'
    ],
    'Hà Nội': [
        'Ba Đình', 'Hoàn Kiếm', 'Đống Đa', 'Hai Bà Trưng', 'Cầu Giấy', 'Thanh Xuân',
        'Hoàng Mai', 'Long Biên', 'Hà Đông', 'Tây Hồ', 'Nam Từ Liêm', 'Bắc Từ Liêm',
        'Sơn Tây', 'Ba Vì', 'Chương Mỹ', 'Đan Phượng', 'Đông Anh', 'Gia Lâm',
        'Hoài Đức', 'Mê Linh', 'Mỹ Đức', 'Phú Xuyên', 'Phúc Thọ', 'Quốc Oai',
        'Sóc Sơn', 'Thạch Thất', 'Thanh Oai', 'Thanh Trì', 'Thường Tín', 'Ứng Hòa'
    ],
    'Đà Nẵng': [
        'Hải Châu', 'Thanh Khê', 'Liên Chiểu', 'Cẩm Lệ', 'Ngũ Hành Sơn', 'Sơn Trà',
        'Hòa Vang', 'Hoàng Sa'
    ],
    'Cần Thơ': [
        'Ninh Kiều', 'Bình Thủy', 'Cái Răng', 'Ô Môn', 'Thốt Nốt', 'Phong Điền',
        'Cờ Đỏ', 'Thới Lai', 'Vĩnh Thạnh'
    ],
    'Hải Phòng': [
        'Hồng Bàng', 'Ngô Quyền', 'Lê Chân', 'Hải An', 'Kiến An', 'Đồ Sơn',
        'Dương Kinh', 'An Dương', 'An Lão', 'Bạch Long Vĩ', 'Cát Hải', 'Kiến Thụy',
        'Thủy Nguyên', 'Tiên Lãng', 'Vĩnh Bảo'
    ],
    'Bình Dương': [
        'Thủ Dầu Một', 'Dĩ An', 'Thuận An', 'Tân Uyên', 'Bến Cát', 'Bàu Bàng',
        'Bắc Tân Uyên', 'Dầu Tiếng', 'Phú Giáo'
    ],
    'Đồng Nai': [
        'Biên Hòa', 'Long Khánh', 'Cẩm Mỹ', 'Định Quán', 'Long Thành', 'Nhơn Trạch',
        'Tân Phú', 'Thống Nhất', 'Trảng Bom', 'Vĩnh Cửu', 'Xuân Lộc'
    ],
    'Bà Rịa - Vũng Tàu': [
        'Vũng Tàu', 'Bà Rịa', 'Phú Mỹ', 'Châu Đức', 'Côn Đảo', 'Đất Đỏ',
        'Long Điền', 'Xuyên Mộc'
    ],
    'Long An': [
        'TP. Tân An', 'TX. Kiến Tường', 'Bến Lức', 'Cần Đước', 'Cần Giuộc',
        'Châu Thành', 'Đức Hòa', 'Đức Huệ', 'Mộc Hóa', 'Tân Hưng', 'Tân Thạnh',
        'Tân Trụ', 'Thạnh Hóa', 'Thủ Thừa', 'Vĩnh Hưng'
    ],
    'Tây Ninh': [
        'TP. Tây Ninh', 'TX. Hòa Thành', 'TX. Trảng Bàng', 'Bến Cầu', 'Châu Thành',
        'Dương Minh Châu', 'Gò Dầu', 'Tân Biên', 'Tân Châu'
    ],
    'Bình Phước': [
        'TP. Đồng Xoài', 'TX. Bình Long', 'TX. Phước Long', 'TX. Chơn Thành',
        'Bù Đăng', 'Bù Đốp', 'Bù Gia Mập', 'Đồng Phú', 'Hớn Quản', 'Lộc Ninh',
        'Phú Riềng'
    ],
    'Tiền Giang': [
        'TP. Mỹ Tho', 'TX. Cai Lậy', 'TX. Gò Công', 'Cái Bè', 'Cai Lậy',
        'Châu Thành', 'Chợ Gạo', 'Gò Công Đông', 'Gò Công Tây', 'Tân Phú Đông',
        'Tân Phước'
    ],
    'Bến Tre': [
        'TP. Bến Tre', 'Ba Tri', 'Bình Đại', 'Châu Thành', 'Chợ Lách', 'Giồng Trôm',
        'Mỏ Cày Bắc', 'Mỏ Cày Nam', 'Thạnh Phú'
    ],
    'Trà Vinh': [
        'TP. Trà Vinh', 'TX. Duyên Hải', 'Càng Long', 'Cầu Kè', 'Cầu Ngang',
        'Châu Thành', 'Duyên Hải', 'Tiểu Cần', 'Trà Cú'
    ],
    'Vĩnh Long': [
        'TP. Vĩnh Long', 'TX. Bình Minh', 'Bình Tân', 'Long Hồ', 'Mang Thít',
        'Tam Bình', 'Trà Ôn', 'Vũng Liêm'
    ],
    'Đồng Tháp': [
        'TP. Cao Lãnh', 'TP. Sa Đéc', 'TP. Hồng Ngự', 'Cao Lãnh', 'Châu Thành',
        'Hồng Ngự', 'Lai Vung', 'Lấp Vò', 'Tam Nông', 'Tân Hồng', 'Thanh Bình',
        'Tháp Mười'
    ],
    'An Giang': [
        'TP. Long Xuyên', 'TP. Châu Đốc', 'TX. Tân Châu', 'TX. Tịnh Biên',
        'An Phú', 'Châu Phú', 'Châu Thành', 'Chợ Mới', 'Phú Tân', 'Thoại Sơn',
        'Tri Tôn'
    ],
    'Kiên Giang': [
        'TP. Rạch Giá', 'TP. Hà Tiên', 'TP. Phú Quốc', 'An Biên', 'An Minh',
        'Châu Thành', 'Giang Thành', 'Giồng Riềng', 'Gò Quao', 'Hòn Đất',
        'Kiên Hải', 'Kiên Lương', 'Tân Hiệp', 'U Minh Thượng', 'Vĩnh Thuận'
    ],
    'Hậu Giang': [
        'TP. Vị Thanh', 'TP. Ngã Bảy', 'TX. Long Mỹ', 'Châu Thành',
        'Châu Thành A', 'Long Mỹ', 'Phụng Hiệp', 'Vị Thủy'
    ],
    'Sóc Trăng': [
        'TP. Sóc Trăng', 'TX. Ngã Năm', 'TX. Vĩnh Châu', 'Châu Thành', 'Cù Lao Dung',
        'Kế Sách', 'Long Phú', 'Mỹ Tú', 'Mỹ Xuyên', 'Thạnh Trị', 'Trần Đề'
    ],
    'Bạc Liêu': [
        'TP. Bạc Liêu', 'TX. Giá Rai', 'Đông Hải', 'Hòa Bình', 'Hồng Dân',
        'Phước Long', 'Vĩnh Lợi'
    ],
    'Cà Mau': [
        'TP. Cà Mau', 'Cái Nước', 'Đầm Dơi', 'Năm Căn', 'Ngọc Hiển', 'Phú Tân',
        'Thới Bình', 'Trần Văn Thời', 'U Minh'
    ],
    'Thừa Thiên Huế': [
        'TP. Huế', 'TX. Hương Thủy', 'TX. Hương Trà', 'TX. Phong Điền', 'A Lưới',
        'Nam Đông', 'Phú Lộc', 'Phú Vang', 'Quảng Điền'
    ],
    'Quảng Nam': [
        'TP. Tam Kỳ', 'TP. Hội An', 'TX. Điện Bàn', 'Bắc Trà My', 'Đại Lộc',
        'Đông Giang', 'Duy Xuyên', 'Hiệp Đức', 'Nam Giang', 'Nam Trà My',
        'Nông Sơn', 'Phú Ninh', 'Phước Sơn', 'Quế Sơn', 'Tây Giang', 'Thăng Bình',
        'Tiên Phước'
    ],
    'Quảng Ngãi': [
        'TP. Quảng Ngãi', 'TX. Đức Phổ', 'Ba Tơ', 'Bình Sơn', 'Lý Sơn',
        'Minh Long', 'Mộ Đức', 'Nghĩa Hành', 'Sơn Hà', 'Sơn Tây', 'Sơn Tịnh',
        'Tư Nghĩa', 'Trà Bồng'
    ],
    'Bình Định': [
        'TP. Quy Nhơn', 'TX. An Nhơn', 'TX. Hoài Nhơn', 'An Lão', 'Hoài Ân',
        'Phù Cát', 'Phù Mỹ', 'Tây Sơn', 'Tuy Phước', 'Vân Canh', 'Vĩnh Thạnh'
    ],
    'Phú Yên': [
        'TP. Tuy Hòa', 'TX. Đông Hòa', 'TX. Sông Cầu', 'Đồng Xuân', 'Phú Hòa',
        'Sơn Hòa', 'Sông Hinh', 'Tây Hòa', 'Tuy An'
    ],
    'Khánh Hòa': [
        'TP. Nha Trang', 'TP. Cam Ranh', 'TX. Ninh Hòa', 'Cam Lâm', 'Diên Khánh',
        'Khánh Sơn', 'Khánh Vĩnh', 'Trường Sa', 'Vạn Ninh'
    ],
    'Ninh Thuận': [
        'TP. Phan Rang - Tháp Chàm', 'Bác Ái', 'Ninh Hải', 'Ninh Phước',
        'Ninh Sơn', 'Thuận Bắc', 'Thuận Nam'
    ],
    'Bình Thuận': [
        'TP. Phan Thiết', 'TX. La Gi', 'Bắc Bình', 'Đức Linh', 'Hàm Tân',
        'Hàm Thuận Bắc', 'Hàm Thuận Nam', 'Phú Quý', 'Tánh Linh', 'Tuy Phong'
    ],
    'Kon Tum': [
        'TP. Kon Tum', 'Đắk Glei', 'Đắk Hà', 'Đắk Tô', "Ia H'Drai", 'Kon Plông',
        'Kon Rẫy', 'Ngọc Hồi', 'Sa Thầy', 'Tu Mơ Rông'
    ],
    'Gia Lai': [
        'TP. Pleiku', 'TX. An Khê', 'TX. Ayun Pa', 'Chư Păh', 'Chư Prông',
        'Chư Pưh', 'Chư Sê', 'Đắk Đoa', 'Đắk Pơ', 'Đức Cơ', 'Ia Grai', 'Ia Pa',
        "K'Bang", 'Kông Chro', 'Krông Pa', 'Mang Yang', 'Phú Thiện'
    ],
    'Đắk Lắk': [
        'TP. Buôn Ma Thuột', 'TX. Buôn Hồ', 'Buôn Đôn', 'Cư Kuin', "Cư M'gar",
        "Ea H'leo", 'Ea Kar', 'Ea Súp', 'Krông Ana', 'Krông Bông', 'Krông Buk',
        'Krông Năng', 'Krông Pắc', 'Lắk', "M'Đrắk"
    ],
    'Đắk Nông': [
        'TP. Gia Nghĩa', 'Cư Jút', 'Đắk Glong', 'Đắk Mil', "Đắk R'lấp",
        'Đắk Song', 'Krông Nô', 'Tuy Đức'
    ],
    'Lâm Đồng': [
        'TP. Đà Lạt', 'TP. Bảo Lộc', 'Bảo Lâm', 'Cát Tiên', 'Đạ Huoai',
        'Đạ Tẻh', 'Đam Rông', 'Di Linh', 'Đơn Dương', 'Đức Trọng', 'Lạc Dương',
        'Lâm Hà'
    ],
    'Thanh Hóa': [
        'TP. Thanh Hóa', 'TP. Sầm Sơn', 'TX. Bỉm Sơn', 'TX. Nghi Sơn', 'Bá Thước',
        'Cẩm Thủy', 'Đông Sơn', 'Hà Trung', 'Hậu Lộc', 'Hoằng Hóa', 'Lang Chánh',
        'Mường Lát', 'Nga Sơn', 'Ngọc Lặc', 'Như Thanh', 'Như Xuân', 'Nông Cống',
        'Quan Hóa', 'Quan Sơn', 'Quảng Xương', 'Thạch Thành', 'Thiệu Hóa',
        'Thọ Xuân', 'Thường Xuân', 'Triệu Sơn', 'Vĩnh Lộc', 'Yên Định'
    ],
    'Nghệ An': [
        'TP. Vinh', 'TX. Cửa Lò', 'TX. Hoàng Mai', 'TX. Thái Hòa', 'Anh Sơn',
        'Con Cuông', 'Diễn Châu', 'Đô Lương', 'Hưng Nguyên', 'Kỳ Sơn', 'Nam Đàn',
        'Nghi Lộc', 'Nghĩa Đàn', 'Quế Phong', 'Quỳ Châu', 'Quỳ Hợp', 'Quỳnh Lưu',
        'Tân Kỳ', 'Thanh Chương', 'Tương Dương', 'Yên Thành'
    ],
    'Hà Tĩnh': [
        'TP. Hà Tĩnh', 'TX. Hồng Lĩnh', 'TX. Kỳ Anh', 'Cẩm Xuyên', 'Can Lộc',
        'Đức Thọ', 'Hương Khê', 'Hương Sơn', 'Kỳ Anh', 'Lộc Hà', 'Nghi Xuân',
        'Thạch Hà', 'Vũ Quang'
    ],
    'Quảng Bình': [
        'TP. Đồng Hới', 'TX. Ba Đồn', 'Bố Trạch', 'Lệ Thủy', 'Minh Hóa',
        'Quảng Ninh', 'Quảng Trạch', 'Tuyên Hóa'
    ],
    'Quảng Trị': [
        'TP. Đông Hà', 'TX. Quảng Trị', 'Cam Lộ', 'Cồn Cỏ', 'Đakrông',
        'Gio Linh', 'Hướng Hóa', 'Triệu Phong', 'Vĩnh Linh'
    ],
    'Quảng Ninh': [
        'TP. Hạ Long', 'TP. Cẩm Phả', 'TP. Móng Cái', 'TP. Uông Bí',
        'TX. Đông Triều', 'TX. Quảng Yên', 'Ba Chẽ', 'Bình Liêu', 'Cô Tô',
        'Đầm Hà', 'Hải Hà', 'Tiên Yên', 'Vân Đồn'
    ],
    'Bắc Ninh': [
        'TP. Bắc Ninh', 'TP. Từ Sơn', 'Gia Bình', 'Lương Tài', 'Quế Võ',
        'Thuận Thành', 'Tiên Du', 'Yên Phong'
    ],
    'Hải Dương': [
        'TP. Hải Dương', 'TP. Chí Linh', 'TX. Kinh Môn', 'Bình Giang',
        'Cẩm Giàng', 'Gia Lộc', 'Kim Thành', 'Nam Sách', 'Ninh Giang',
        'Thanh Hà', 'Thanh Miện', 'Tứ Kỳ'
    ],
    'Hưng Yên': [
        'TP. Hưng Yên', 'TX. Mỹ Hào', 'Ân Thi', 'Khoái Châu', 'Kim Động',
        'Phù Cừ', 'Tiên Lữ', 'Văn Giang', 'Văn Lâm', 'Yên Mỹ'
    ],
    'Thái Bình': [
        'TP. Thái Bình', 'Đông Hưng', 'Hưng Hà', 'Kiến Xương', 'Quỳnh Phụ',
        'Thái Thụy', 'Tiền Hải', 'Vũ Thư'
    ],
    'Hà Nam': [
        'TP. Phủ Lý', 'TX. Duy Tiên', 'TX. Kim Bảng', 'Bình Lục', 'Lý Nhân',
        'Thanh Liêm'
    ],
    'Nam Định': [
        'TP. Nam Định', 'Giao Thủy', 'Hải Hậu', 'Mỹ Lộc', 'Nam Trực',
        'Nghĩa Hưng', 'Trực Ninh', 'Vụ Bản', 'Xuân Trường'
    ],
    'Ninh Bình': [
        'TP. Ninh Bình', 'TP. Tam Điệp', 'Gia Viễn', 'Hoa Lư', 'Kim Sơn',
        'Nho Quan', 'Yên Khánh', 'Yên Mô'
    ],
    'Vĩnh Phúc': [
        'TP. Vĩnh Yên', 'TP. Phúc Yên', 'Bình Xuyên', 'Lập Thạch', 'Sông Lô',
        'Tam Dương', 'Tam Đảo', 'Vĩnh Tường', 'Yên Lạc'
    ],
    'Phú Thọ': [
        'TP. Việt Trì', 'TX. Phú Thọ', 'Cẩm Khê', 'Đoan Hùng', 'Hạ Hòa',
        'Lâm Thao', 'Phù Ninh', 'Tam Nông', 'Thanh Ba', 'Thanh Sơn',
        'Thanh Thủy', 'Yên Lập'
    ],
    'Bắc Giang': [
        'TP. Bắc Giang', 'TX. Chũ', 'TX. Việt Yên', 'Hiệp Hòa', 'Lạng Giang',
        'Lục Nam', 'Lục Ngạn', 'Sơn Động', 'Tân Yên', 'Yên Dũng', 'Yên Thế'
    ],
    'Thái Nguyên': [
        'TP. Thái Nguyên', 'TP. Phổ Yên', 'TP. Sông Công', 'Đại Từ', 'Định Hóa',
        'Đồng Hỷ', 'Phú Bình', 'Phú Lương', 'Võ Nhai'
    ],
    'Lạng Sơn': [
        'TP. Lạng Sơn', 'Bắc Sơn', 'Bình Gia', 'Cao Lộc', 'Chi Lăng',
        'Đình Lập', 'Hữu Lũng', 'Lộc Bình', 'Tràng Định', 'Văn Lãng', 'Văn Quan'
    ],
    'Cao Bằng': [
        'TP. Cao Bằng', 'Bảo Lâm', 'Bảo Lạc', 'Hạ Lang', 'Hà Quảng', 'Hòa An',
        'Nguyên Bình', 'Quảng Hòa', 'Thạch An', 'Trùng Khánh'
    ],
    'Bắc Kạn': [
        'TP. Bắc Kạn', 'Ba Bể', 'Bạch Thông', 'Chợ Đồn', 'Chợ Mới', 'Na Rì',
        'Ngân Sơn', 'Pác Nặm'
    ],
    'Tuyên Quang': [
        'TP. Tuyên Quang', 'Chiêm Hóa', 'Hàm Yên', 'Lâm Bình', 'Na Hang',
        'Sơn Dương', 'Yên Sơn'
    ],
    'Hà Giang': [
        'TP. Hà Giang', 'Bắc Mê', 'Bắc Quang', 'Đồng Văn', 'Hoàng Su Phì',
        'Mèo Vạc', 'Quản Bạ', 'Quang Bình', 'Vị Xuyên', 'Xín Mần', 'Yên Minh'
    ],
    'Lào Cai': [
        'TP. Lào Cai', 'TX. Sa Pa', 'Bảo Thắng', 'Bảo Yên', 'Bát Xát', 'Mường Khương',
        'Si Ma Cai', 'Văn Bàn'
    ],
    'Yên Bái': [
        'TP. Yên Bái', 'TX. Nghĩa Lộ', 'Lục Yên', 'Mù Cang Chải', 'Trạm Tấu',
        'Trấn Yên', 'Văn Chấn', 'Văn Yên', 'Yên Bình'
    ],
    'Lai Châu': [
        'TP. Lai Châu', 'Mường Tè', 'Nậm Nhùn', 'Phong Thổ', 'Sìn Hồ',
        'Tam Đường', 'Than Uyên', 'Tân Uyên'
    ],
    'Điện Biên': [
        'TP. Điện Biên Phủ', 'TX. Mường Lay', 'Điện Biên', 'Điện Biên Đông',
        'Mường Chà', 'Mường Nhé', 'Nậm Pồ', 'Tủa Chùa', 'Tuần Giáo'
    ],
    'Sơn La': [
        'TP. Sơn La', 'TX. Mộc Châu', 'Bắc Yên', 'Mai Sơn', 'Mường La',
        'Phù Yên', 'Quỳnh Nhai', 'Sông Mã', 'Sốp Cộp', 'Thuận Châu', 'Vân Hồ',
        'Yên Châu'
    ],
    'Hòa Bình': [
        'TP. Hòa Bình', 'Cao Phong', 'Đà Bắc', 'Kim Bôi', 'Lạc Sơn', 'Lạc Thủy',
        'Lương Sơn', 'Mai Châu', 'Tân Lạc', 'Yên Thủy'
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
        const dNoPrefix = dLower.replace(/^(quận|huyện|tp\.?|tx\.?|thành phố)\s+/i, '').trim();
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
    if (lower.includes('hà nội') || lower.includes('ha noi')) return 'Hà Nội';
    if (lower.includes('đà nẵng') || lower.includes('da nang')) return 'Đà Nẵng';
    if (lower.includes('cần thơ') || lower.includes('can tho')) return 'Cần Thơ';
    if (lower.includes('hải phòng') || lower.includes('hai phong')) return 'Hải Phòng';
    if (lower.includes('bình dương') || lower.includes('binh duong')) return 'Bình Dương';
    if (lower.includes('đồng nai') || lower.includes('dong nai')) return 'Đồng Nai';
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
    return Math.max(0.5, Number((R * c * 1.25).toFixed(1)));
}

function estimateDistanceKm(
    warehouse: WarehouseSnapshot,
    shippingInfo: ShippingInfo,
    mapLoc: LocationResult | null
): number {
    const rawLat = (mapLoc as any)?.lat ?? (mapLoc as any)?.latitude;
    const rawLng = (mapLoc as any)?.lng ?? (mapLoc as any)?.longitude;
    const targetCity = normalizeCityName(shippingInfo.city) || shippingInfo.city || warehouse.city;
    const whCity = normalizeCityName(warehouse.city) || warehouse.city;

    if (mapLoc && Number.isFinite(Number(rawLat)) && Number.isFinite(Number(rawLng)) && targetCity === whCity) {
        return Math.min(35, haversineDistanceKm(warehouse.lat, warehouse.lng, Number(rawLat), Number(rawLng)));
    }

    const cityCoord = CITY_COORDS[targetCity] || CITY_COORDS[DEFAULT_SHOP_WAREHOUSE.city];
    if (targetCity === whCity) {
        const districtList = LOCATION_DATA[targetCity] || [];
        const dIdx = Math.max(0, districtList.indexOf(shippingInfo.district));
        const sameCityLat = warehouse.lat + (dIdx % 5) * 0.012 - 0.02;
        const sameCityLng = warehouse.lng + (dIdx % 4) * 0.014 - 0.018;
        return Math.min(30, haversineDistanceKm(warehouse.lat, warehouse.lng, sameCityLat, sameCityLng));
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
    hour: number,
    sameCity: boolean,
    sameRegion: boolean
): number {
    const slot = getTimeSlotInfo(hour);

    if (option.key === 'instant') {
        const kmPart = Math.min(Math.max(distanceKm, 1), 20) * 2000;
        const peak = slot.isPeak ? 8000 : 0;
        return Math.round(Math.min(95000, 28000 + kmPart + peak) / 1000) * 1000;
    }

    if (option.key === 'same_day') {
        const kmPart = Math.min(Math.max(distanceKm, 1), 25) * 1000;
        const peak = slot.isPeak ? 5000 : 0;
        return Math.round(Math.min(75000, 26000 + kmPart + peak) / 1000) * 1000;
    }

    if (option.key === 'international') {
        return 180000;
    }

    const routeBase = sameCity ? 18000 : sameRegion ? 30000 : 42000;
    const methodDelta =
        option.key === 'economy' ? -6000 :
        option.key === 'standard' ? 0 :
        option.key === 'next_day' ? 4000 :
        option.key === 'scheduled' ? 6000 :
        option.key === 'express' ? 10000 : 0;
    const peak = slot.isPeak && option.key !== 'economy' ? 3000 : 0;

    return Math.round(Math.min(140000, Math.max(12000, routeBase + methodDelta + peak)) / 1000) * 1000;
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
        if (existing) existing.remove();

        const script = document.createElement('script');
        script.setAttribute('data-paypal-sdk', 'true');
        script.src = targetSrc;
        script.async = true;
        script.onload = () => (window.paypal?.Buttons ? resolve(window.paypal) : reject(new Error('PayPal SDK thiếu Buttons')));
        script.onerror = () => reject(new Error(`Không tải được PayPal SDK từ ${targetSrc}`));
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
    const checkoutItems: CheckoutItem[] = directCheckoutItems?.length
        ? directCheckoutItems
        : selectedItems.map(item => ({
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
    const effectiveWarehouses = shopWarehouses.length ? shopWarehouses : [DEFAULT_SHOP_WAREHOUSE];
    const shopWarehouse = effectiveWarehouses[0];
    const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

    useEffect(() => {
        let active = true;
        setWarehouseLoading(true);
        setWarehouseError('');
        fetch(`${API_BASE}/customer/checkout_warehouses.php`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: checkoutItems.map(item => ({ variantId: item.variantId })) })
        })
            .then(async response => {
                const body = await response.json();
                if (!response.ok || body.status !== 'success') {
                    throw new Error(body.message || 'Không tải được vị trí kho.');
                }
                const unique = new Map<string, WarehouseSnapshot>();
                for (const row of body.data || []) {
                    const city = normalizeCityName(String(row.city || '')) || DEFAULT_SHOP_WAREHOUSE.city;
                    const fallback = CITY_COORDS[city] || DEFAULT_SHOP_WAREHOUSE;
                    unique.set(String(row.seller_id ?? 'platform'), {
                        address: String(row.address || DEFAULT_SHOP_WAREHOUSE.address),
                        city,
                        lat: row.lat == null ? fallback.lat : Number(row.lat),
                        lng: row.lng == null ? fallback.lng : Number(row.lng)
                    });
                }
                if (active) setShopWarehouses([...unique.values()]);
            })
            .catch(error => {
                if (active) {
                    setShopWarehouses([DEFAULT_SHOP_WAREHOUSE]);
                    setWarehouseError(error instanceof Error ? error.message : 'Đang dùng kho mặc định.');
                }
            })
            .finally(() => {
                if (active) setWarehouseLoading(false);
            });

        const timer = window.setInterval(() => setCurrentHour(new Date().getHours()), 60000);
        return () => {
            active = false;
            window.clearInterval(timer);
        };
    }, [warehouseItemsKey]);

    const [shippingMethod, setShippingMethod] = useState<ShippingMethodKey>('standard');
    const [isShippingExpanded, setIsShippingExpanded] = useState(false);
    const hasInitializedShipping = useRef(false);
    const draftHadShippingMethod = useRef(false);

    const [paymentMethod, setPaymentMethod] = useState<'cod' | 'vietqr' | 'vnpay' | 'paypal'>('cod');
    const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);
    const [platformSettingsError, setPlatformSettingsError] = useState('');

    useEffect(() => {
        platformSettingsApi.get()
            .then(setPlatformSettings)
            .catch(error => setPlatformSettingsError(error instanceof Error ? error.message : 'Không tải được phương thức thanh toán.'));
    }, []);

    const paymentAllowed = (method: typeof paymentMethod) =>
        method === 'cod'
            ? Boolean(platformSettings?.allowCod)
            : method === 'paypal'
                ? Boolean(platformSettings?.allowCredit)
                : Boolean(platformSettings?.allowBank);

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
    const draftHydrated = useRef(false);
    const preferDefaultAddress = useRef(true);
    const [usingDefaultAddress, setUsingDefaultAddress] = useState(false);
    const [saveAsDefault, setSaveAsDefault] = useState(false);
    const [addressLoadError, setAddressLoadError] = useState('');
    const markAddressEdited = () => {
        addressEdited.current = true;
        setUsingDefaultAddress(false);
    };

    const [shippingInfo, setShippingInfo] = useState<ShippingInfo>({
        fullName: '',
        phone: '',
        city: '',
        district: '',
        ward: '',
        address: ''
    });

    const draftKey = `checkout_draft_${user?.id ?? 'guest'}`;
    const prefKey = `checkout_prefer_default_${user?.id ?? 'guest'}`;

    const persistDraft = (
        nextInfo: ShippingInfo,
        nextSaveDefault: boolean,
        nextShippingMethod: ShippingMethodKey
    ) => {
        try {
            localStorage.setItem(draftKey, JSON.stringify({
                shippingInfo: nextInfo,
                saveAsDefault: nextSaveDefault,
                shippingMethod: nextShippingMethod
            }));
        } catch {
            // Bỏ qua lỗi storage
        }
    };

    const clearDraft = () => {
        try {
            localStorage.removeItem(draftKey);
            sessionStorage.removeItem(draftKey);
        } catch {
            // Bỏ qua lỗi storage
        }
    };

    const setDefaultPref = (enabled: boolean) => {
        preferDefaultAddress.current = enabled;
        try {
            localStorage.setItem(prefKey, enabled ? '1' : '0');
        } catch {
            // Bỏ qua lỗi storage
        }
    };

    useEffect(() => {
        addressEdited.current = false;
        draftHydrated.current = false;
        hasInitializedShipping.current = false;
        draftHadShippingMethod.current = false;
        setUsingDefaultAddress(false);
        setAddressLoadError('');
        setSelectedMapLocation(null);

        let savedPref = true;
        try {
            const rawPref = localStorage.getItem(prefKey);
            if (rawPref === '0') savedPref = false;
        } catch {
            // Bỏ qua lỗi đọc pref
        }
        preferDefaultAddress.current = savedPref;

        const baseInfo: ShippingInfo = {
            fullName: user?.name || user?.full_name || '',
            phone: user?.phone || '',
            city: '',
            district: '',
            ward: '',
            address: ''
        };

        try {
            const raw = localStorage.getItem(draftKey) || sessionStorage.getItem(draftKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.shippingInfo) {
                    const merged: ShippingInfo = {
                        fullName: String(parsed.shippingInfo.fullName ?? baseInfo.fullName),
                        phone: String(parsed.shippingInfo.phone ?? baseInfo.phone),
                        city: String(parsed.shippingInfo.city ?? ''),
                        district: String(parsed.shippingInfo.district ?? ''),
                        ward: String(parsed.shippingInfo.ward ?? ''),
                        address: String(parsed.shippingInfo.address ?? '')
                    };
                    setShippingInfo(merged);
                    if (merged.city || merged.district || merged.address) {
                        addressEdited.current = true;
                    }
                    const nextSave = typeof parsed.saveAsDefault === 'boolean' ? parsed.saveAsDefault : savedPref;
                    setSaveAsDefault(nextSave);
                    if (parsed.shippingMethod) {
                        setShippingMethod(parsed.shippingMethod);
                        draftHadShippingMethod.current = true;
                        hasInitializedShipping.current = true;
                    }
                    draftHydrated.current = true;
                    return;
                }
            }
        } catch {
            // Bỏ qua lỗi đọc draft
        }

        setSaveAsDefault(savedPref);
        setShippingInfo(baseInfo);
        draftHydrated.current = true;
    }, [user?.id, draftKey, prefKey]);

    useEffect(() => {
        if (!user?.id || user?.role !== 'customer') return;
        if (!preferDefaultAddress.current) return;
        let active = true;

        const api: any = customerAddressApi;
        const loader =
            api?.getDefaultAddress ||
            api?.getDefault ||
            api?.fetchDefaultAddress ||
            api?.getAddresses ||
            api?.list;

        if (typeof loader !== 'function') return;

        Promise.resolve(loader.call(api))
            .then((res: any) => {
                if (!active || !preferDefaultAddress.current || addressEdited.current || !res) return;

                const payload = res?.data ?? res;
                const addr = Array.isArray(payload)
                    ? (payload.find((item: any) => item?.isDefault || item?.is_default) || payload[0])
                    : payload;

                if (!addr) return;

                const loadedCity = normalizeCityName(String(addr.city || '')) || String(addr.city || '');
                const loadedDistrict = String(addr.district || '');
                const loadedWard = String(addr.ward || '');
                const loadedAddress = String(addr.addressLine || addr.address_line || addr.address || '');

                if (!loadedCity && !loadedDistrict && !loadedAddress) return;

                setShippingInfo(prev => ({
                    fullName: String(addr.recipientName || addr.recipient_name || addr.fullName || prev.fullName || ''),
                    phone: String(addr.phone || prev.phone || '').replace(/\D/g, '').slice(0, 11),
                    city: loadedCity || prev.city,
                    district: loadedDistrict || prev.district,
                    ward: loadedWard || prev.ward,
                    address: loadedAddress || prev.address
                }));
                setUsingDefaultAddress(true);
                setSaveAsDefault(true);
            })
            .catch((err: any) => {
                if (!active) return;
                setAddressLoadError(err?.message || 'Không tải được địa chỉ mặc định.');
            });

        return () => { active = false; };
    }, [user?.id, user?.role]);

    useEffect(() => {
        if (!draftHydrated.current) return;
        if (!saveAsDefault) {
            clearDraft();
            return;
        }
        persistDraft(shippingInfo, saveAsDefault, shippingMethod);
    }, [draftKey, shippingInfo, saveAsDefault, shippingMethod]);

    const handleToggleSaveDefault = async (checked: boolean) => {
        setSaveAsDefault(checked);
        setDefaultPref(checked);

        if (!checked) {
            setUsingDefaultAddress(false);
            clearDraft();

            const api: any = customerAddressApi;
            const clearFn =
                api?.clearDefaultAddress ||
                api?.unsetDefaultAddress ||
                api?.removeDefaultAddress;

            if (typeof clearFn === 'function' && user?.role === 'customer') {
                try {
                    await clearFn.call(api);
                } catch (err: any) {
                    setAddressLoadError(err?.message || 'Không thể hủy địa chỉ mặc định trên máy chủ.');
                }
            }
            return;
        }

        persistDraft(shippingInfo, true, shippingMethod);

        if (user?.role === 'customer' && shippingInfo.city.trim() && shippingInfo.address.trim()) {
            try {
                await customerAddressApi.saveDefaultAddress({
                    recipientName: shippingInfo.fullName.trim(),
                    phone: shippingInfo.phone.trim(),
                    city: normalizeCityName(shippingInfo.city) || shippingInfo.city.trim(),
                    district: shippingInfo.district.trim(),
                    ward: shippingInfo.ward.trim(),
                    addressLine: shippingInfo.address.trim()
                });
                setUsingDefaultAddress(true);
            } catch (err: any) {
                setAddressLoadError(err?.message || 'Không lưu được địa chỉ mặc định lên máy chủ.');
            }
        }
    };

    const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        markAddressEdited();
        const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 11);
        setShippingInfo(prev => ({ ...prev, phone: onlyDigits }));
    };

    const handleCityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        markAddressEdited();
        const rawValue = e.target.value;
        const normalized = normalizeCityName(rawValue) || rawValue.trim();
        const nextDistricts = LOCATION_DATA[normalized] || LOCATION_DATA[rawValue.trim()] || [];

        setSelectedMapLocation(null);
        setShippingInfo(prev => ({
            ...prev,
            city: rawValue,
            district: nextDistricts.includes(prev.district) ? prev.district : '',
            ward: ''
        }));
    };

    const handleDistrictChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        markAddressEdited();
        setSelectedMapLocation(null);
        setShippingInfo(prev => ({
            ...prev,
            district: e.target.value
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
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                items: checkoutItems.map(item => ({ variantId: item.variantId, quantity: item.quantity })),
                couponCode
            })
        })
            .then(async res => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.message || 'Không thể kiểm tra mã giảm giá.');
                if (active) {
                    setCouponQuote(body.data);
                    setCouponError('');
                }
            })
            .catch(error => {
                if (active) {
                    setCouponQuote(null);
                    setCouponError(error.message);
                }
            });
        return () => { active = false; };
    }, [couponItemsKey, couponCode]);

    const selectedCoupon = couponQuote?.selected;
    const displayedSubtotal = couponQuote?.subtotal ?? totalAmount;
    const displayedDiscount = selectedCoupon?.usable ? selectedCoupon.discount : 0;

    const normalizedBuyerCity = normalizeCityName(shippingInfo.city) || shippingInfo.city.trim();
    const normalizedShopCity = normalizeCityName(shopWarehouse.city) || shopWarehouse.city.trim();
    const isDomesticVietnam = Boolean(LOCATION_DATA[normalizedBuyerCity]);

    const isSameCityAsShop =
        Boolean(normalizedBuyerCity) &&
        effectiveWarehouses.every(wh => (normalizeCityName(wh.city) || wh.city) === normalizedBuyerCity);

    const isSameRegionAsShop =
        Boolean(normalizedBuyerCity) &&
        effectiveWarehouses.some(wh => {
            const whCity = normalizeCityName(wh.city) || wh.city;
            return whCity === normalizedBuyerCity || (REGION_BY_CITY[whCity] && REGION_BY_CITY[whCity] === REGION_BY_CITY[normalizedBuyerCity]);
        });

    const distanceKm = useMemo(
        () => Math.max(...effectiveWarehouses.map(wh => estimateDistanceKm(wh, shippingInfo, selectedMapLocation))),
        [effectiveWarehouses, shippingInfo, selectedMapLocation]
    );

    const timeSlot = useMemo(() => getTimeSlotInfo(currentHour), [currentHour]);

    const getShippingUnavailableReason = (option: ShippingOption): string | undefined => {
        if (option.key === 'international' && isDomesticVietnam) {
            return 'Chỉ áp dụng cho đơn quốc tế';
        }
        if (option.requireSameCityAsShop && !isSameCityAsShop) {
            return `Chỉ hỗ trợ cùng thành phố với kho (${normalizedShopCity})`;
        }
        if (option.requireSameRegionAsShop && !isSameCityAsShop && !isSameRegionAsShop) {
            return 'Chỉ hỗ trợ nội thành hoặc cùng khu vực với kho';
        }
        if (option.minOrderAmount && totalAmount < option.minOrderAmount) {
            return `Áp dụng cho đơn từ ${option.minOrderAmount.toLocaleString('vi-VN')}đ`;
        }
        return undefined;
    };

    useEffect(() => {
        if (hasInitializedShipping.current || draftHadShippingMethod.current) return;
        if (!normalizedBuyerCity && warehouseLoading) return;

        const isAvailable = (key: ShippingMethodKey) => {
            const opt = SHIPPING_OPTIONS.find(o => o.key === key);
            return opt ? !getShippingUnavailableReason(opt) : false;
        };

        const voucherWantsInstant =
            Boolean(selectedCoupon?.usable && /FREESHIP_HOA_TOC|INSTANT/i.test(selectedCoupon.code)) &&
            isAvailable('instant');

        const nextKey: ShippingMethodKey = voucherWantsInstant
            ? 'instant'
            : isAvailable('standard')
                ? 'standard'
                : (SHIPPING_OPTIONS.find(o => !getShippingUnavailableReason(o))?.key ?? 'economy');

        setShippingMethod(nextKey);
        hasInitializedShipping.current = true;
    }, [normalizedBuyerCity, warehouseLoading, selectedCoupon?.code, selectedCoupon?.usable, isSameCityAsShop, isSameRegionAsShop, totalAmount, isDomesticVietnam]);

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
    }, [normalizedBuyerCity, normalizedShopCity, totalAmount, shippingMethod, isSameCityAsShop, isSameRegionAsShop, isDomesticVietnam]);

    const selectedShipping =
        SHIPPING_OPTIONS.find(item => item.key === shippingMethod && !getShippingUnavailableReason(item)) ?? SHIPPING_OPTIONS[3];

    const shippingFee = effectiveWarehouses.reduce(
        (sum, wh) => sum + calculateDynamicShippingFee(selectedShipping, estimateDistanceKm(wh, shippingInfo, selectedMapLocation), currentHour, isSameCityAsShop, isSameRegionAsShop),
        0
    );

    const isInstantFreeByVoucher =
        selectedShipping.key === 'instant' &&
        isSameCityAsShop &&
        Boolean(
            selectedCoupon?.usable &&
            (selectedCoupon.discountType === 'free_shipping' || /FREESHIP|SHIP/i.test(selectedCoupon.code))
        );

    const effectiveShippingFee = isInstantFreeByVoucher ? 0 : shippingFee;
    const grandTotalAmount = Math.max(0, totalAmount + effectiveShippingFee - displayedDiscount);

    const saveLocalOrderSnapshot = (orderRecord: any) => {
        try {
            const currentUserStr =
                localStorage.getItem('currentUser') ||
                localStorage.getItem('user') ||
                localStorage.getItem('auth_user') ||
                'default_user';

            const userKey = `orders_${currentUserStr}`;
            const existingOrders = JSON.parse(localStorage.getItem(userKey) || '[]');
            existingOrders.unshift(orderRecord);
            localStorage.setItem(userKey, JSON.stringify(existingOrders));

            const globalOrders = JSON.parse(localStorage.getItem('customer_orders') || '[]');
            globalOrders.unshift(orderRecord);
            localStorage.setItem('customer_orders', JSON.stringify(globalOrders));

            const sellerOrders = JSON.parse(localStorage.getItem('seller_orders') || '[]');
            sellerOrders.unshift(orderRecord);
            localStorage.setItem('seller_orders', JSON.stringify(sellerOrders));

            if (orderRecord?.orderCode) {
                localStorage.setItem(`vnpay_order_${String(orderRecord.orderCode).trim()}`, JSON.stringify(orderRecord));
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
            clearDraft();
            await refreshCart();
            setVietqrSession(null);
            navigate(`/order-success?payment=vietqr&status=success&orderCode=${encodeURIComponent(vietqrSession.orderCode)}&txnId=${encodeURIComponent(paidTxnId)}`);
        } catch (err: any) {
            alert(err?.message || 'Xác nhận giao dịch VietQR thất bại.');
        } finally {
            setConfirmingVietqr(false);
        }
    };

    const verifyPaypalOnBackend = async (paypalOrderId: string, orderCtx: CreatedOrderContext, captureIdFromSdk?: string) => {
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
            const paidSnapshot = { ...orderCtx.orderData, paymentStatus: 'paid', transactionId: finalTxnId };
            saveLocalOrderSnapshot(paidSnapshot);
            localStorage.setItem('pendingPayPalOrder', JSON.stringify(paidSnapshot));
            clearDraft();
            await refreshCart();
            setPendingPaypalOrder(null);
            navigate(`/order-success?payment=paypal&status=success&orderCode=${encodeURIComponent(orderCtx.orderCode)}&txnId=${encodeURIComponent(finalTxnId)}`);
        } catch (err: any) {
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
        await verifyPaypalOnBackend(`PAYPAL-SB-${Date.now()}`, pendingPaypalOrder);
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
            .then(paypalSdk => {
                if (cancelled || !paypalContainerRef.current || !paypalSdk?.Buttons) return;
                paypalContainerRef.current.innerHTML = '';
                const usdAmount = Math.max(1, Number((pendingPaypalOrder.finalAmount / 25000).toFixed(2))).toFixed(2);
                const buttonsInstance = paypalSdk.Buttons({
                    createOrder: (_data: any, actions: any) =>
                        actions.order.create({
                            purchase_units: [{
                                reference_id: pendingPaypalOrder.orderCode,
                                custom_id: String(pendingPaypalOrder.id),
                                amount: { currency_code: 'USD', value: usdAmount }
                            }]
                        }),
                    onApprove: async (data: any, actions: any) => {
                        const captureDetails = await actions.order.capture();
                        const sdkCaptureId = captureDetails?.purchase_units?.[0]?.payments?.captures?.[0]?.id || undefined;
                        await verifyPaypalOnBackend(String(data.orderID), pendingPaypalOrder, sdkCaptureId);
                    },
                    onError: () => {
                        if (!cancelled && !paypalContainerRef.current?.childElementCount) setPaypalSdkFallback(true);
                    }
                });
                return buttonsInstance.render(paypalContainerRef.current);
            })
            .catch(() => {
                if (!cancelled) setPaypalSdkFallback(true);
            });
        return () => { cancelled = true; };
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
        if (checkoutItems.some(i => !i.variantId || i.variantId < 1)) {
            alert('Thiếu thông tin biến thể sản phẩm (variantId) để lưu đơn xuống CSDL.');
            return false;
        }
        return true;
    };

    const handleOrderSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!platformSettings || platformSettings.maintenanceMode || !paymentAllowed(paymentMethod)) return;
        if (warehouseLoading || loading || verifyingPaypal || confirmingVietqr) return;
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

            const backendPaymentMethod =
                paymentMethod === 'vnpay' || paymentMethod === 'vietqr'
                    ? 'BANK_TRANSFER'
                    : paymentMethod === 'paypal'
                        ? 'PAYPAL'
                        : 'COD';

            const createRes = await fetch(`${API_BASE}/customer/orders.php?action=create`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: checkoutItems.map(item => ({ variantId: item.variantId, quantity: item.quantity })),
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
                    shippingFee: effectiveShippingFee,
                    distanceKm,
                    orderHour: currentHour,
                    shopWarehouseCity: normalizedShopCity,
                    sameCityAsShop: isSameCityAsShop,
                    sameRegionAsShop: isSameRegionAsShop
                })
            });
            notifyUnauthorizedResponse(createRes);

            const createJson = await createRes.json();
            if (!createRes.ok || createJson?.status !== 'success' || !createJson?.data?.orderCode) {
                throw new Error(createJson?.message || `Không thể tạo đơn hàng (HTTP ${createRes.status})`);
            }

            const dbOrder = createJson.data;
            const orderCode: string = String(dbOrder.orderCode);
            const finalAmount: number = Number(dbOrder.finalAmount ?? grandTotalAmount);
            const savedShippingFee: number = Number(dbOrder.shippingFee ?? effectiveShippingFee);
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
                    body: JSON.stringify({ orderCode, amount: finalAmount })
                });
                notifyUnauthorizedResponse(vnpRes);
                if (!vnpRes.ok) throw new Error(`VNPay trả về HTTP ${vnpRes.status}`);
                const vnpResult = await vnpRes.json();
                if (vnpResult.code === '00' && typeof vnpResult.data === 'string') {
                    clearDraft();
                    window.location.href = vnpResult.data;
                    return;
                }
                throw new Error(vnpResult.message || 'Không thể tạo giao dịch VNPay!');
            }

            if (paymentMethod === 'paypal') {
                localStorage.setItem('pendingPayPalOrder', JSON.stringify(orderData));
                setPendingPaypalOrder({ id: dbOrder.id ?? orderCode, orderCode, finalAmount, orderData });
                setLoading(false);
                return;
            }

            clearDraft();
            await refreshCart();
            navigate(`/order-success?payment=cod&orderCode=${encodeURIComponent(orderCode)}`, { state: { order: orderData } });
        } catch (error: any) {
            alert(error?.message || 'Có lỗi xảy ra khi tạo đơn hàng!');
            setLoading(false);
        }
    };

    const cityOptions = [...new Set([...CITY_LIST, normalizedBuyerCity, shippingInfo.city].filter(Boolean))];
    const selectedCityKey =
        (LOCATION_DATA[normalizedBuyerCity] ? normalizedBuyerCity : '') ||
        (LOCATION_DATA[shippingInfo.city.trim()] ? shippingInfo.city.trim() : '');

    const districtOptions = selectedCityKey
        ? [...new Set([...LOCATION_DATA[selectedCityKey], shippingInfo.district].filter(Boolean))]
        : (shippingInfo.district ? [shippingInfo.district] : []);

    const isSubmitDisabled =
        loading ||
        warehouseLoading ||
        !platformSettings ||
        Boolean(platformSettingsError) ||
        platformSettings.maintenanceMode ||
        !paymentAllowed(paymentMethod) ||
        verifyingPaypal ||
        confirmingVietqr ||
        checkoutItems.length === 0 ||
        (couponCode !== '' && (!couponQuote || !selectedCoupon?.usable));

    const getDynamicInputStyle = (fieldKey: string): React.CSSProperties => ({
        ...inputStyle,
        borderColor: focusedField === fieldKey ? '#2563eb' : '#cbd5e1',
        backgroundColor: focusedField === fieldKey ? '#ffffff' : '#f8fafc',
        boxShadow: focusedField === fieldKey ? '0 0 0 3px rgba(37, 99, 235, 0.12)' : 'none'
    });

    const MapModalComponent = LocationPickerModal as React.ComponentType<any>;

    return (
        <div style={{ minHeight: '75vh', background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)', padding: '32px 16px 56px', fontFamily: 'Inter, system-ui, -apple-system, Arial, sans-serif' }}>
            <div style={{ maxWidth: '1120px', margin: '0 auto' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '24px' }}>
                    <div>
                        <button type="button" onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', padding: 0, color: '#475569', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginBottom: '6px' }}>
                            ← Quay lại
                        </button>
                        <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#0f172a' }}>Thanh Toán Đơn Hàng</h2>
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '6px 12px', borderRadius: '999px' }}>
                        Bước 2/2 • Xác nhận & Thanh toán
                    </div>
                </div>

                <form onSubmit={handleOrderSubmit} style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1.6', minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div style={cardStyle}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                                <h4 style={{ ...cardTitleStyle, marginBottom: 0 }}><span>📍</span><span>Địa Chỉ Nhận Hàng</span></h4>
                                <button type="button" onClick={() => setShowMapModal(true)} style={{ padding: '7px 14px', borderRadius: '10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                                    🗺️ Chọn trên bản đồ
                                </button>
                            </div>

                            {usingDefaultAddress && <p role="status" style={{ color: '#1d4ed8', marginBottom: 12 }}>Đang dùng địa chỉ mặc định</p>}
                            {addressLoadError && <p role="alert" style={{ color: '#b45309', marginBottom: 12 }}>{addressLoadError}</p>}

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                                    <label style={labelStyle}>
                                        <span>Họ và tên <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input type="text" value={shippingInfo.fullName} onFocus={() => setFocusedField('fullName')} onBlur={() => setFocusedField(null)} onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, fullName: e.target.value }); }} required style={getDynamicInputStyle('fullName')} />
                                    </label>
                                    <label style={labelStyle}>
                                        <span>Số điện thoại <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input type="text" value={shippingInfo.phone} onFocus={() => setFocusedField('phone')} onBlur={() => setFocusedField(null)} onChange={handlePhoneChange} required style={getDynamicInputStyle('phone')} />
                                    </label>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                                    <label style={labelStyle}>
                                        <span>Tỉnh / Thành phố <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input
                                            type="text"
                                            list="city-options-list"
                                            value={shippingInfo.city}
                                            onFocus={() => setFocusedField('city')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={handleCityChange}
                                            placeholder="Nhập hoặc chọn Tỉnh / TP..."
                                            required
                                            style={getDynamicInputStyle('city')}
                                        />
                                        <datalist id="city-options-list">
                                            {cityOptions.map(city => <option key={city} value={city} />)}
                                        </datalist>
                                    </label>
                                    <label style={labelStyle}>
                                        <span>Quận / Huyện <span style={{ color: '#ef4444' }}>*</span></span>
                                        <input
                                            type="text"
                                            list="district-options-list"
                                            value={shippingInfo.district}
                                            onFocus={() => setFocusedField('district')}
                                            onBlur={() => setFocusedField(null)}
                                            onChange={handleDistrictChange}
                                            placeholder={selectedCityKey ? `Chọn Quận / Huyện (${selectedCityKey})...` : 'Nhập hoặc chọn Quận / Huyện...'}
                                            required
                                            style={getDynamicInputStyle('district')}
                                        />
                                        <datalist id="district-options-list">
                                            {districtOptions.map(district => <option key={district} value={district} />)}
                                        </datalist>
                                    </label>
                                    <label style={labelStyle}>
                                        <span>Phường / Xã</span>
                                        <input type="text" value={shippingInfo.ward} onFocus={() => setFocusedField('ward')} onBlur={() => setFocusedField(null)} onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, ward: e.target.value }); }} placeholder="Nhập Phường / Xã..." style={getDynamicInputStyle('ward')} />
                                    </label>
                                </div>

                                <label style={labelStyle}>
                                    <span>Địa chỉ cụ thể <span style={{ color: '#ef4444' }}>*</span></span>
                                    <input type="text" value={shippingInfo.address} onFocus={() => setFocusedField('address')} onBlur={() => setFocusedField(null)} onChange={e => { markAddressEdited(); setShippingInfo({ ...shippingInfo, address: e.target.value }); }} placeholder="Số nhà, tên đường..." required style={getDynamicInputStyle('address')} />
                                </label>

                                {user?.role === 'customer' && (
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
                                        <input type="checkbox" checked={saveAsDefault} onChange={e => { void handleToggleSaveDefault(e.target.checked); }} />
                                        <span>Lưu địa chỉ này làm mặc định</span>
                                    </label>
                                )}
                            </div>
                        </div>

                        <div style={cardStyle}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                                <h4 style={{ ...cardTitleStyle, marginBottom: 0 }}><span>🚚</span><span>Phương Thức Giao Hàng Tận Nơi</span></h4>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f766e', backgroundColor: '#f0fdfa', border: '1px solid #99f6e4', padding: '4px 10px', borderRadius: '999px' }}>
                                        {selectedShipping.label} • {effectiveShippingFee.toLocaleString('vi-VN')}đ
                                    </span>
                                    <button type="button" onClick={() => setIsShippingExpanded(prev => !prev)} style={{ padding: '4px 12px', borderRadius: '999px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#334155', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                                        {isShippingExpanded ? '▲ Thu gọn' : '▼ Đổi phương thức'}
                                    </button>
                                </div>
                            </div>

                            {!isShippingExpanded ? (
                                <div style={{ padding: '14px 16px', borderRadius: '12px', border: '1px solid #dbeafe', backgroundColor: '#eff6ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>{selectedShipping.label}</span>
                                            {selectedShipping.badge && (
                                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8', backgroundColor: '#dbeafe', padding: '2px 8px', borderRadius: '999px' }}>
                                                    {selectedShipping.badge}
                                                </span>
                                            )}
                                        </div>
                                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                                            Dự kiến: {selectedShipping.eta} • {distanceKm} km • Kho {normalizedShopCity}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        {isInstantFreeByVoucher && (
                                            <div style={{ fontSize: '11px', color: '#64748b', textDecoration: 'line-through' }}>{shippingFee.toLocaleString('vi-VN')}đ</div>
                                        )}
                                        <strong style={{ fontSize: '15px', color: '#1d4ed8' }}>{effectiveShippingFee.toLocaleString('vi-VN')}đ</strong>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div>🏪 <strong>Kho Shop ({normalizedShopCity}){effectiveWarehouses.length > 1 ? ` và ${effectiveWarehouses.length - 1} kho khác` : ''}:</strong> {shopWarehouse.address}</div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', color: '#475569' }}>
                                            <span>📏 Khoảng cách ước tính: <strong>{distanceKm} km</strong></span>
                                            <span>🕒 Khung giờ đặt: <strong>{timeSlot.label}</strong></span>
                                        </div>
                                        <div style={{ color: isSameCityAsShop ? '#0f766e' : '#b45309', fontWeight: 600 }}>
                                            {isSameCityAsShop
                                                ? `✓ Cùng thành phố (${normalizedShopCity}) với kho — Mở đủ Hỏa tốc & Trong ngày`
                                                : `Khác thành phố với kho (${normalizedShopCity}) — Hỏa tốc & Trong ngày đã khóa`}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                                        {(['fast_delivery', 'standard_delivery', 'flexible_delivery'] as ShippingGroupKey[]).map(groupKey => {
                                            const meta = SHIPPING_GROUP_META[groupKey];
                                            const groupOptions = SHIPPING_OPTIONS.filter(opt => {
                                                if (opt.group !== groupKey) return false;
                                                if (opt.key === 'international' && isDomesticVietnam) return false;
                                                return true;
                                            });
                                            if (!groupOptions.length) return null;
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
                                                        const dynamicOptionFee = calculateDynamicShippingFee(option, distanceKm, currentHour, isSameCityAsShop, isSameRegionAsShop);
                                                        return (
                                                            <label
                                                                key={option.key}
                                                                onClick={() => { if (!isDisabled) setShippingMethod(option.key); }}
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
                                                                    cursor: isDisabled ? 'not-allowed' : 'pointer'
                                                                }}
                                                            >
                                                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                                                    <input
                                                                        type="radio"
                                                                        name="shippingMethod"
                                                                        disabled={isDisabled}
                                                                        checked={active}
                                                                        onChange={() => { if (!isDisabled) setShippingMethod(option.key); }}
                                                                        style={{ marginTop: '3px' }}
                                                                    />
                                                                    <div>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                            <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>{option.label}</span>
                                                                            <span style={{ fontSize: '11px', color: '#64748b' }}>({option.englishLabel})</span>
                                                                            {option.badge && !isDisabled && (
                                                                                <span style={{ fontSize: '11px', fontWeight: 700, color: '#1d4ed8', backgroundColor: '#dbeafe', padding: '2px 8px', borderRadius: '999px' }}>
                                                                                    {option.badge}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div style={{ fontSize: '12px', color: isDisabled ? '#b45309' : '#0f766e', fontWeight: 600, marginTop: '2px' }}>
                                                                            {unavailableReason || `Dự kiến giao: ${option.eta} • ${distanceKm} km • ${currentHour}h`}
                                                                        </div>
                                                                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{option.description}</div>
                                                                    </div>
                                                                </div>
                                                                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                    <span style={{ fontSize: '14px', fontWeight: 700, color: isDisabled ? '#64748b' : '#1d4ed8' }}>
                                                                        {isDisabled ? '—' : `${dynamicOptionFee.toLocaleString('vi-VN')}đ`}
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
                            <h4 style={cardTitleStyle}><span>💳</span><span>Phương Thức Thanh Toán</span></h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {platformSettings?.allowCod && (
                                    <label onClick={() => setPaymentMethod('cod')} style={getPaymentCardStyle(paymentMethod === 'cod')}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <input type="radio" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                                            <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>Thanh toán khi nhận hàng (COD)</span>
                                        </div>
                                    </label>
                                )}
                                {platformSettings?.allowBank && (
                                    <label onClick={() => setPaymentMethod('vietqr')} style={getPaymentCardStyle(paymentMethod === 'vietqr')}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <input type="radio" checked={paymentMethod === 'vietqr'} onChange={() => setPaymentMethod('vietqr')} />
                                            <div>
                                                <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>Chuyển khoản trực tiếp (VietQR)</span>
                                                <div style={{ fontSize: '12px', color: '#64748b' }}>Quét mã QR ngân hàng tự điền số tiền & mã đơn</div>
                                            </div>
                                        </div>
                                    </label>
                                )}
                                {platformSettings?.allowBank && (
                                    <label onClick={() => setPaymentMethod('vnpay')} style={getPaymentCardStyle(paymentMethod === 'vnpay')}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <input type="radio" checked={paymentMethod === 'vnpay'} onChange={() => setPaymentMethod('vnpay')} />
                                            <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>VNPay QR Sandbox</span>
                                        </div>
                                    </label>
                                )}
                                {platformSettings?.allowCredit && (
                                    <label onClick={() => setPaymentMethod('paypal')} style={getPaymentCardStyle(paymentMethod === 'paypal')}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <input type="radio" checked={paymentMethod === 'paypal'} onChange={() => setPaymentMethod('paypal')} />
                                            <span style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>PayPal Sandbox</span>
                                        </div>
                                    </label>
                                )}
                            </div>
                        </div>
                    </div>

                    <div style={{ flex: '1', minWidth: '280px', ...cardStyle }}>
                        <h4 style={cardTitleStyle}><span>🧾</span><span>Tóm Tắt Đơn Hàng</span></h4>

                        <div style={{ marginBottom: '16px' }}>
                            <strong>Mã giảm giá</strong>
                            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                <input aria-label="Mã giảm giá" value={couponInput} onFocus={() => setShowCoupons(true)} onChange={e => setCouponInput(e.target.value.toUpperCase())} placeholder="Nhập mã hoặc chọn bên dưới" style={{ flex: 1, minWidth: 0, padding: 9, border: '1px solid #cbd5e1', borderRadius: 8 }} />
                                <button type="button" onClick={() => { setCouponCode(couponInput.trim()); setShowCoupons(false); }} style={{ padding: '8px 12px', background: '#2563eb', color: 'white', borderRadius: 8 }}>Áp dụng</button>
                            </div>
                            {couponCode && <button type="button" onClick={() => { setCouponCode(''); setCouponInput(''); }} style={{ color: '#2563eb', marginTop: 6 }}>Bỏ mã {couponCode}</button>}
                            {couponError && <p style={{ color: '#dc2626' }}>{couponError}</p>}
                            {selectedCoupon?.reason && <p style={{ color: '#dc2626' }}>{selectedCoupon.reason}</p>}
                            {showCoupons && (
                                <div style={{ maxHeight: 190, overflowY: 'auto', marginTop: 8 }}>
                                    {couponQuote?.coupons.length === 0 && <p>Hiện chưa có mã giảm giá.</p>}
                                    {couponQuote?.coupons.map(coupon => (
                                        <button key={coupon.code} type="button" onClick={() => { if (coupon.usable) { setCouponCode(coupon.code); setCouponInput(coupon.code); setShowCoupons(false); } }} disabled={!coupon.usable} style={{ display: 'block', width: '100%', padding: 8, textAlign: 'left', border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 5, opacity: coupon.usable ? 1 : 0.65 }}>
                                            <strong>{coupon.code}</strong> · {coupon.shopName || 'Toàn sàn'} · {coupon.discountType === 'percent' ? `${coupon.discountValue}%` : `${Number(coupon.discountValue).toLocaleString('vi-VN')} đ`}
                                            <small style={{ display: 'block' }}>{coupon.usable ? `Giảm ${Number(coupon.discount).toLocaleString('vi-VN')} đ` : coupon.reason}</small>
                                        </button>
                                    ))}
                                </div>
                            )}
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
                                <span>
                                    {isInstantFreeByVoucher && (
                                        <span style={{ textDecoration: 'line-through', color: '#94a3b8', marginRight: 6 }}>
                                            {shippingFee.toLocaleString('vi-VN')}đ
                                        </span>
                                    )}
                                    {effectiveShippingFee.toLocaleString('vi-VN')}đ
                                </span>
                            </div>
                            {displayedDiscount > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                                    <span>Giảm giá</span>
                                    <span>-{displayedDiscount.toLocaleString('vi-VN')}đ</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '17px', fontWeight: 800, color: '#0f172a', paddingTop: '6px' }}>
                                <span>Tổng thanh toán</span>
                                <span style={{ color: '#2563eb' }}>{grandTotalAmount.toLocaleString('vi-VN')}đ</span>
                            </div>
                        </div>

                        {(warehouseError || platformSettingsError || platformSettings?.maintenanceMode) && (
                            <p role="alert" style={{ color: '#b45309', fontSize: '12px', marginTop: '10px' }}>
                                {platformSettingsError || (platformSettings?.maintenanceMode ? 'Hệ thống đang bảo trì.' : `Lưu ý kho: ${warehouseError}`)}
                            </p>
                        )}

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
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f766e', marginBottom: '8px' }}>Quét VietQR — Đơn #{vietqrSession.orderCode}</div>
                                <img src={vietqrSession.qrImageUrl} alt={`VietQR ${vietqrSession.orderCode}`} style={{ width: '210px', height: '210px', objectFit: 'contain', display: 'block', margin: '0 auto 12px', borderRadius: '8px', backgroundColor: '#fff', padding: '6px' }} />
                                <div style={{ fontSize: '12px', color: '#1e293b', display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '12px' }}>
                                    <div>Ngân hàng: <strong>{vietqrSession.bankId}</strong></div>
                                    <div>Số tài khoản: <strong>{vietqrSession.accountNo}</strong></div>
                                    <div>Chủ tài khoản: <strong>{vietqrSession.accountName}</strong></div>
                                    <div>Số tiền: <strong style={{ color: '#0f766e' }}>{vietqrSession.amount.toLocaleString('vi-VN')}đ</strong></div>
                                    <div>Nội dung CK: <strong>{vietqrSession.transferNote}</strong></div>
                                </div>
                                <button type="button" disabled={confirmingVietqr} onClick={handleConfirmVietqrPayment} style={{ width: '100%', height: '42px', borderRadius: '10px', border: 'none', backgroundColor: '#0f766e', color: '#ffffff', fontWeight: 700, fontSize: '13px', cursor: confirmingVietqr ? 'not-allowed' : 'pointer' }}>
                                    {confirmingVietqr ? 'Đang xác nhận giao dịch...' : 'Tôi đã chuyển khoản (Xác nhận giao dịch)'}
                                </button>
                            </div>
                        )}

                        {pendingPaypalOrder && (
                            <div style={{ marginTop: '16px', padding: '14px', borderRadius: '12px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff' }}>
                                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>Xác thực PayPal cho đơn #{pendingPaypalOrder.orderCode}</div>
                                <div ref={paypalContainerRef} />
                                {(paypalSdkFallback || !PAYPAL_CLIENT_ID) && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                        <input type="email" value={buyerEmail} onChange={e => setBuyerEmail(e.target.value)} style={inputStyle} />
                                        <button type="button" disabled={verifyingPaypal} onClick={handleSandboxApproveAndCapture} style={{ height: '40px', borderRadius: '10px', border: 'none', backgroundColor: '#0284c7', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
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