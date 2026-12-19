import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Calendar,
  AlertCircle,
  CreditCard,
  Trash2,
  CheckSquare,
  Square,
  RotateCcw
} from 'lucide-react';
import { API_BASE_URL, customerOrderApi, notifyUnauthorizedResponse } from '../../../../api';
import type { Order, OrderStatus } from '../../../../types/ecommerce.types';
import { formatCurrencyVN } from '../../../../utils/format';
import { useToast } from '../../../../contexts/ToastContext';

const CANCELLED_CODES_STORAGE_KEY = 'cancelled_vnpay_order_codes';
const CUSTOMER_ORDERS_API_BASE = API_BASE_URL + '/customer';
const CANCEL_ORDER_API_URL = API_BASE_URL + '/cancel_order.php';

type PaymentState = 'paid' | 'pending' | 'failed' | 'refunded';

interface DisplayOrder extends Omit<Order, 'paymentStatus' | 'paymentMethod'> {
  paymentStatus?: PaymentState | string;
  paymentMethod?: string;
  transactionId?: string | null;
}

const normalizeOrderStatus = (rawOrder: any, fallbackStatus?: OrderStatus): OrderStatus => {
  const candidates = [
    rawOrder?.orderStatus,
    rawOrder?.order_status,
    rawOrder?.status,
    rawOrder?.deliveryStatus,
    rawOrder?.delivery_status,
    rawOrder?.fulfillmentStatus,
    rawOrder?.fulfillment_status,
    fallbackStatus
  ]
    .filter(Boolean)
    .map((v) => String(v).toLowerCase().trim());

  for (const val of candidates) {
    if (
      val.includes('cancel') ||
      val.includes('hủy') ||
      val.includes('fail') ||
      val.includes('reject') ||
      val.includes('từ chối')
    ) {
      return 'cancelled';
    }
    if (
      val.includes('deliver') ||
      val.includes('hoàn tất') ||
      val.includes('giao thành công') ||
      val.includes('completed')
    ) {
      return 'delivered';
    }
    if (
      val.includes('ship') ||
      val.includes('giao') ||
      val.includes('vận chuyển') ||
      val.includes('bưu tá') ||
      val.includes('out_for_delivery')
    ) {
      return 'shipping';
    }
    if (
      val.includes('confirm') ||
      val.includes('approv') ||
      val.includes('accept') ||
      val.includes('duyệt') ||
      val.includes('xác nhận')
    ) {
      if (!val.includes('chờ') && !val.includes('pending') && !val.includes('unconfirmed')) {
        return 'confirmed';
      }
    }
  }

  return fallbackStatus || 'pending';
};

const canCancelOrder = (order: DisplayOrder): boolean => {
  const status = String(order.orderStatus || '').toLowerCase().trim();
  const nonCancellable = [
    'cancelled',
    'canceled',
    'shipping',
    'delivered',
    'completed',
    'returned'
  ];
  return !nonCancellable.includes(status);
};

const getAuthHeaders = (): Record<string, string> => {
  const token =
    localStorage.getItem('token') ||
    localStorage.getItem('accessToken') ||
    localStorage.getItem('auth_token') ||
    '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

const getCurrentUserKey = (): string => {
  const rawUser =
    localStorage.getItem('currentUser') ||
    localStorage.getItem('user') ||
    localStorage.getItem('auth_user') ||
    localStorage.getItem('loggedUser');

  if (!rawUser) return 'default_user';

  try {
    const parsed = JSON.parse(rawUser);
    if (parsed && typeof parsed === 'object') {
      return String(parsed.id || parsed.email || parsed.username || parsed.fullName || rawUser);
    }
  } catch {
    // Nếu là chuỗi thuần thì dùng trực tiếp
  }
  return rawUser;
};

const getStorageKeysForCurrentUser = (): string[] => {
  const userKey = getCurrentUserKey();
  const rawUser =
    localStorage.getItem('currentUser') ||
    localStorage.getItem('user') ||
    localStorage.getItem('auth_user') ||
    localStorage.getItem('loggedUser') ||
    'default_user';

  return Array.from(new Set([`orders_${userKey}`, `orders_${rawUser}`]));
};

const getSavedCancelledCodes = (): Set<string> => {
  try {
    const raw = JSON.parse(localStorage.getItem(CANCELLED_CODES_STORAGE_KEY) || '[]');
    if (Array.isArray(raw)) {
      return new Set(raw.map(String));
    }
  } catch {
    // Bỏ qua nếu lỗi đọc
  }
  return new Set<string>();
};

const saveCancelledCode = (code: string) => {
  if (!code) return;
  const set = getSavedCancelledCodes();
  set.add(String(code));
  localStorage.setItem(CANCELLED_CODES_STORAGE_KEY, JSON.stringify(Array.from(set)));
};

const removeCancelledCode = (code: string) => {
  if (!code) return;
  const set = getSavedCancelledCodes();
  if (set.delete(String(code))) {
    localStorage.setItem(CANCELLED_CODES_STORAGE_KEY, JSON.stringify(Array.from(set)));
  }
};

const removeLocalOrderByTarget = (orderId: number, orderCode?: string) => {
  const keys = getStorageKeysForCurrentUser();
  keys.forEach((storageKey) => {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(list)) return;
      const filtered = list.filter((o: any, idx: number) => {
        const itemId = Number(o?.id) || idx + 10000;
        const itemCode = String(o?.orderCode || o?.order_code || o?.id || `LHK-${10000 + idx}`);
        const matchId = itemId === orderId;
        const matchCode = Boolean(orderCode) && itemCode === String(orderCode);
        return !(matchId || matchCode);
      });
      localStorage.setItem(storageKey, JSON.stringify(filtered));
    } catch {
      // Bỏ qua nếu lỗi ghi local
    }
  });
};

const markLocalOrderCancelledByCode = (targetCode: string, responseCode: string): string | null => {
  const keys = getStorageKeysForCurrentUser();
  let matchedCode: string | null = null;

  keys.forEach((storageKey) => {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(list) || list.length === 0) return;

      const targetIndex = list.findIndex((o: any, idx: number) => {
        const code = String(o.orderCode || o.id || `LHK-${10000 + idx}`);
        return code === String(targetCode);
      });

      if (targetIndex === -1) return;

      const updated = list.map((o: any, idx: number) => {
        if (idx !== targetIndex) return o;
        matchedCode = String(o.orderCode || o.id || targetCode);
        return {
          ...o,
          status: 'Đã hủy',
          orderStatus: 'cancelled',
          paymentStatus: 'failed',
          vnpResponseCode: responseCode
        };
      });

      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      // Bỏ qua nếu lỗi parse localStorage
    }
  });

  return matchedCode;
};

const sortNewestFirst = (list: DisplayOrder[]): DisplayOrder[] => {
  const seen = new Set<string>();
  const deduped = list.filter((item, index) => {
    const uniqueKey = `${Number(item.id || 0)}__${String(item.orderCode || index)}`;
    if (seen.has(uniqueKey)) return false;
    seen.add(uniqueKey);
    return true;
  });

  return deduped.sort((a, b) => {
    const idDiff = Number(b.id || 0) - Number(a.id || 0);
    if (idDiff !== 0) return idDiff;
    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    return timeB - timeA;
  });
};

const mapLocalOrderToOrder = (o: any, idx: number, cancelledCodes: Set<string>): DisplayOrder => {
  const orderCode = String(o.orderCode || o.id || `LHK-${10000 + idx}`);
  const vnpCode = String(o.vnpResponseCode || o.vnp_ResponseCode || '');
  let mappedStatus: OrderStatus = normalizeOrderStatus(o, 'pending');

  if (cancelledCodes.has(orderCode) || (vnpCode && vnpCode !== '00')) {
    mappedStatus = 'cancelled';
  }

  const rawPayment = String(o.paymentStatus || o.payment_status || '').toLowerCase();
  const paymentStatus: PaymentState =
    rawPayment === 'refunded' || rawPayment === 'đã hoàn tiền'
      ? 'refunded'
      : rawPayment === 'paid' || rawPayment === 'đã thanh toán'
      ? 'paid'
      : rawPayment === 'failed' || mappedStatus === 'cancelled'
      ? 'failed'
      : 'pending';

  return {
    id: Number(o.id) || idx + 10000,
    orderCode,
    orderStatus: mappedStatus,
    paymentStatus,
    paymentMethod: o.paymentMethod || o.method || 'COD',
    transactionId: o.transactionId || o.vnp_TransactionNo || null,
    createdAt: o.createdAt || o.date || new Date().toISOString(),
    finalAmount: Number(o.finalAmount ?? o.totalAmount ?? o.amount ?? 0),
    items: (o.items || []).map((item: any, i: number) => ({
      id: item.id || i + 1,
      productNameSnapshot: item.productNameSnapshot || item.name || item.product?.name || 'Sản phẩm công nghệ',
      quantity: Number(item.quantity || 1),
      totalPrice: Number(item.totalPrice ?? (item.price || item.variant?.price || 0) * (item.quantity || 1)),
      image: item.image || item.variant?.image || '',
      variantAttributesSnapshot: item.variantAttributesSnapshot || item.variant?.attributes || {}
    })),
    shippingAddressSnapshot: {
      recipientName:
        o.shippingAddressSnapshot?.recipientName ||
        o.shippingInfo?.fullName ||
        'Khách hàng',
      recipientPhone:
        o.shippingAddressSnapshot?.recipientPhone ||
        o.shippingInfo?.phone ||
        '',
      addressLine:
        o.shippingAddressSnapshot?.addressLine ||
        o.shippingInfo?.fullAddress ||
        o.shippingInfo?.address ||
        'TP. Hồ Chí Minh',
      ward: o.shippingAddressSnapshot?.ward || o.shippingInfo?.ward || '',
      district: o.shippingAddressSnapshot?.district || o.shippingInfo?.district || '',
      city:
        o.shippingAddressSnapshot?.city ||
        o.shippingInfo?.city ||
        'TP. Hồ Chí Minh'
    } as any
  } as DisplayOrder;
};

export const CustomerOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<DisplayOrder[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [cancelTarget, setCancelTarget] = useState<DisplayOrder | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState<boolean>(false);
  const { showToast } = useToast();

  const applyOrdersList = useCallback((list: DisplayOrder[]) => {
    const sorted = sortNewestFirst(list);
    setOrders(sorted);
    const validIds = new Set(sorted.map((item) => Number(item.id)));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(Number(id))));
    return sorted;
  }, []);

  const fetchOrders = useCallback(async (extraCancelledCode?: string | null): Promise<DisplayOrder[]> => {
    setLoading(true);
    const cancelledCodes = getSavedCancelledCodes();
    if (extraCancelledCode) {
      cancelledCodes.add(String(extraCancelledCode));
    }

    try {
      const apiData = await customerOrderApi.getMyOrders();
      if (Array.isArray(apiData) && apiData.length > 0) {
        const normalizedApiOrders: DisplayOrder[] = apiData.map((apiOrder: any) => {
          const code = String(apiOrder.orderCode);
          const apiPayment = String(apiOrder.paymentStatus || apiOrder.payment_status || '').toLowerCase();
          const apiStatus = normalizeOrderStatus(apiOrder, 'pending');

          if (apiPayment === 'refunded' || apiPayment === 'đã hoàn tiền') {
            return {
              ...apiOrder,
              orderStatus: apiStatus === 'cancelled' ? 'cancelled' : apiStatus,
              paymentStatus: 'refunded'
            };
          }

          if (apiPayment === 'paid' || apiPayment === 'đã thanh toán') {
            removeCancelledCode(code);
            return {
              ...apiOrder,
              orderStatus: apiStatus,
              paymentStatus: 'paid'
            };
          }

          if (apiStatus === 'cancelled' || apiPayment === 'failed') {
            return {
              ...apiOrder,
              orderStatus: 'cancelled' as OrderStatus,
              paymentStatus: apiPayment || 'failed'
            };
          }

          if (extraCancelledCode && String(extraCancelledCode) === code) {
            return {
              ...apiOrder,
              orderStatus: 'cancelled' as OrderStatus,
              paymentStatus: 'failed'
            };
          }

          return {
            ...apiOrder,
            orderStatus: apiStatus,
            paymentStatus: apiOrder.paymentStatus || apiOrder.payment_status || 'pending'
          };
        });

        const sortedApi = applyOrdersList(normalizedApiOrders);
        setLoading(false);
        return sortedApi;
      }
    } catch {
      // Nếu API lỗi hoặc chạy offline thì dùng đơn lưu ở local của user hiện tại
    }

    let localOrders: DisplayOrder[] = [];
    try {
      const userKey = getCurrentUserKey();
      const rawUser =
        localStorage.getItem('currentUser') ||
        localStorage.getItem('user') ||
        localStorage.getItem('auth_user') ||
        localStorage.getItem('loggedUser') ||
        'default_user';

      const primaryList = JSON.parse(localStorage.getItem(`orders_${userKey}`) || '[]');
      const fallbackList =
        userKey !== rawUser
          ? JSON.parse(localStorage.getItem(`orders_${rawUser}`) || '[]')
          : [];

      const mergedRaw = [
        ...(Array.isArray(primaryList) ? primaryList : []),
        ...(Array.isArray(fallbackList) ? fallbackList : [])
      ];
      localOrders = mergedRaw
        .filter((item) => !/cod|thanh toán khi nhận hàng/i.test(String(item?.paymentMethod || item?.method || '')))
        .map((item, idx) => mapLocalOrderToOrder(item, idx, cancelledCodes));
    } catch (err) {
      console.error('Lỗi đọc đơn hàng local:', err);
    }

    const sortedLocal = applyOrdersList(localOrders);
    setLoading(false);
    return sortedLocal;
  }, [applyOrdersList]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const vnpCode = params.get('vnp_ResponseCode');
    const vnpTxnRef = params.get('vnp_TxnRef');

    localStorage.removeItem('vnpay_failed_flag');
    localStorage.removeItem('vnpay_failed_at');
    localStorage.removeItem('pending_vnpay_order_code');

    const runSync = async () => {
      let confirmedCancelledCode: string | null = null;

      if (vnpCode && vnpCode !== '00' && vnpTxnRef) {
        confirmedCancelledCode = markLocalOrderCancelledByCode(vnpTxnRef, vnpCode) || String(vnpTxnRef);
        saveCancelledCode(confirmedCancelledCode);
      } else if (vnpCode === '00' && vnpTxnRef) {
        removeCancelledCode(vnpTxnRef);
      }

      const currentList = await fetchOrders(confirmedCancelledCode);
      if (!active) return;

      if (confirmedCancelledCode && Array.isArray(currentList) && currentList.length > 0) {
        setOrders((prev) =>
          prev.map((o) =>
            String(o.orderCode) === String(confirmedCancelledCode) &&
            String(o.paymentStatus).toLowerCase() !== 'paid'
              ? { ...o, orderStatus: 'cancelled' as OrderStatus, paymentStatus: 'failed' }
              : o
          )
        );
      }
    };

    runSync();
    return () => {
      active = false;
    };
  }, [fetchOrders]);

  const handleCancelOrder = async (order: DisplayOrder) => {
    const orderNumId = Number(order.id);
    if (cancellingId === orderNumId) return;

    const isPaid = String(order.paymentStatus || '').toLowerCase() === 'paid';
    setCancelTarget(null);
    setCancellingId(orderNumId);
    try {
      const res = await fetch(CANCEL_ORDER_API_URL, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          orderId: order.id,
          orderCode: order.orderCode,
          reason: 'Khách hàng hủy đơn hàng'
        })
      });
      notifyUnauthorizedResponse(res);

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Không thể hủy đơn hàng.');
      }

      const nextPayStatus = String(
        data?.paymentStatus || (isPaid ? 'refunded' : order.paymentStatus || 'pending')
      );
      setOrders((prev) =>
        prev.map((o) =>
          Number(o.id) === orderNumId || String(o.orderCode) === String(order.orderCode)
            ? {
                ...o,
                orderStatus: 'cancelled' as OrderStatus,
                paymentStatus: nextPayStatus
              }
            : o
        )
      );

      showToast(data?.message || 'Đã hủy đơn hàng.', 'info');
      await fetchOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi hủy đơn hàng.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const deleteSingleOrderRequest = async (order: DisplayOrder) => {
    const orderId = Number(order.id);
    const res = await fetch(
      `${CUSTOMER_ORDERS_API_BASE}/orders.php?action=delete&id=${encodeURIComponent(String(orderId))}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          id: orderId,
          orderId,
          orderCode: order.orderCode
        })
      }
    );
    notifyUnauthorizedResponse(res);

    const payload = await res.json().catch(() => null);

    if (!res.ok) {
      if (res.status === 404) {
        removeLocalOrderByTarget(orderId, order.orderCode);
        removeCancelledCode(String(order.orderCode));
        return;
      }
      throw new Error(
        payload?.message || payload?.error || `Không thể xóa đơn trên hệ thống (HTTP ${res.status})`
      );
    }

    if (
      payload &&
      (payload.success === false ||
        (typeof payload.status === 'string' &&
          !['success', 'ok'].includes(payload.status.toLowerCase())))
    ) {
      throw new Error(payload.message || 'Backend từ chối xóa đơn hàng.');
    }

    removeLocalOrderByTarget(orderId, order.orderCode);
    removeCancelledCode(String(order.orderCode));
  };

  const handleDeleteOrder = async (order: DisplayOrder) => {
    const orderId = Number(order.id);
    const confirmed = window.confirm(
      `Xóa vĩnh viễn đơn hàng ${order.orderCode}? Thao tác này sẽ xóa khỏi danh sách đơn hàng của bạn.`
    );
    if (!confirmed) return;

    setDeletingId(orderId);
    try {
      await deleteSingleOrderRequest(order);
      setOrders((prev) =>
        prev.filter((item) => Number(item.id) !== orderId && item.orderCode !== order.orderCode)
      );
      setSelectedIds((prev) => prev.filter((id) => id !== orderId));
      showToast(`Đã xóa đơn hàng ${order.orderCode}.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi xóa đơn hàng.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleSelect = (orderId: number) => {
    setSelectedIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const filteredOrders = orders.filter((o) => {
    if (selectedFilter === 'ALL') return true;
    return o.orderStatus === selectedFilter;
  });

  const allFilteredSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((o) => selectedIds.includes(Number(o.id)));

  const handleToggleSelectAllFiltered = () => {
    const filteredIds = filteredOrders.map((o) => Number(o.id));
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleBulkDelete = async () => {
    const targets = orders.filter((o) => selectedIds.includes(Number(o.id)));
    if (targets.length === 0 || bulkDeleting) return;

    const confirmed = window.confirm(
      `Xóa vĩnh viễn ${targets.length} đơn hàng đã chọn?`
    );
    if (!confirmed) return;

    setBulkDeleting(true);
    const deletedIds: number[] = [];
    const failedCodes: string[] = [];

    for (const order of targets) {
      try {
        await deleteSingleOrderRequest(order);
        deletedIds.push(Number(order.id));
      } catch {
        failedCodes.push(String(order.orderCode));
      }
    }

    if (deletedIds.length > 0) {
      setOrders((prev) => prev.filter((item) => !deletedIds.includes(Number(item.id))));
      setSelectedIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
    }

    setBulkDeleting(false);

    if (failedCodes.length === 0) {
      showToast(`Đã xóa ${deletedIds.length} đơn hàng.`, 'info');
    } else {
      showToast(
        `Đã xóa ${deletedIds.length} đơn, lỗi ở mã: ${failedCodes.join(', ')}.`,
        'error'
      );
    }
  };

  const getPaymentBadge = (paymentStatus?: string) => {
    const normalized = String(paymentStatus || 'pending').toLowerCase();
    if (normalized === 'refunded' || normalized === 'đã hoàn tiền') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
          <RotateCcw className="w-3 h-3" /> Đã hoàn tiền
        </span>
      );
    }
    if (normalized === 'paid' || normalized === 'đã thanh toán') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          <CreditCard className="w-3 h-3" /> Đã thanh toán
        </span>
      );
    }
    if (normalized === 'failed' || normalized === 'thanh toán lỗi') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
          <XCircle className="w-3 h-3" /> Thanh toán lỗi
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
        <Clock className="w-3 h-3" /> Chờ thanh toán
      </span>
    );
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
            <Clock className="w-3 h-3" /> Chờ xác nhận
          </span>
        );
      case 'confirmed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
            <CheckCircle2 className="w-3 h-3" /> Đã xác nhận
          </span>
        );
      case 'shipping':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
            <Truck className="w-3 h-3" /> Đang giao hỏa tốc
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3 h-3" /> Giao thành công
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800">
            <XCircle className="w-3 h-3" /> Đã hủy
          </span>
        );
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {cancelTarget && (
        <div className="fixed inset-0 z-[100] bg-slate-950/40 flex items-center justify-center p-4" onKeyDown={event => { if (event.key === 'Escape') setCancelTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="cancel-title" className="text-lg font-bold">Hủy đơn {cancelTarget.orderCode}?</h2>
            <p className="my-4 text-sm text-slate-600">{String(cancelTarget.paymentStatus).toLowerCase() === 'paid' ? 'Hệ thống sẽ kiểm tra khả năng hủy và hoàn tiền theo phương thức thanh toán.' : 'Đơn hàng sẽ được hủy và sản phẩm được hoàn lại kho.'}</p>
            <div className="flex justify-end gap-3">
              <button autoFocus className="rounded-lg border px-4 py-2" onClick={() => setCancelTarget(null)}>Giữ đơn</button>
              <button className="rounded-lg bg-red-600 px-4 py-2 text-white" onClick={() => void handleCancelOrder(cancelTarget)}>Xác nhận hủy</button>
            </div>
          </section>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Package className="w-6 h-6 text-blue-600" /> Đơn Hàng Của Tôi
            </h1>
            <p className="text-xs text-slate-500">
              Theo dõi tiến trình vận chuyển và lịch sử mua sắm thiết bị
            </p>
          </div>
        </div>

        {filteredOrders.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSelectAllFiltered}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              {allFilteredSelected ? (
                <CheckSquare className="w-4 h-4 text-blue-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>{allFilteredSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</span>
            </button>

            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {bulkDeleting ? 'Đang xóa...' : `Xóa đã chọn (${selectedIds.length})`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 pb-2 text-xs font-bold text-slate-600">
        {[
          { key: 'ALL', label: 'Tất cả' },
          { key: 'pending', label: 'Chờ xử lý' },
          { key: 'shipping', label: 'Đang vận chuyển' },
          { key: 'delivered', label: 'Hoàn tất' },
          { key: 'cancelled', label: 'Đã hủy' }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setSelectedFilter(tab.key)}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              selectedFilter === tab.key
                ? 'bg-blue-600 text-white shadow-xs'
                : 'hover:bg-slate-100 text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          Đang tải danh sách đơn hàng...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">Không tìm thấy đơn hàng nào</h3>
          <p className="text-xs text-slate-400">Bạn chưa có đơn hàng nào trong danh mục này.</p>
          <Link
            to="/catalog"
            className="inline-block mt-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
          >
            Mua sắm ngay
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order, rowIdx) => {
            const orderNumId = Number(order.id);
            const isChecked = selectedIds.includes(orderNumId);
            const showCancel = canCancelOrder(order);
            const isCancelling = cancellingId === orderNumId;

            return (
              <div
                key={`${order.id}-${order.orderCode}-${rowIdx}`}
                className={`bg-white rounded-3xl border p-6 space-y-4 shadow-xs transition-colors ${
                  isChecked ? 'border-red-300 bg-red-50/10' : 'border-slate-200/90'
                }`}
              >
                {/* Order Meta Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleSelect(orderNumId)}
                      aria-label={`Chọn đơn ${order.orderCode}`}
                      className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                    <span className="font-mono font-bold text-blue-600">{order.orderCode}</span>
                    <span className="text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {getPaymentBadge(order.paymentStatus)}
                    {getStatusBadge(order.orderStatus)}
                  </div>
                </div>

                {/* Items in order */}
                <div className="space-y-3">
                  {order.items.map((item, idx) => (
                    <div key={item.id || idx} className="flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-3">
                        {item.image && (
                          <img
                            src={item.image}
                            alt={item.productNameSnapshot}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div>
                          <div className="font-bold text-slate-900 line-clamp-1">
                            {item.productNameSnapshot}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {Object.values(item.variantAttributesSnapshot || {}).join(' • ')} x{' '}
                            {item.quantity}
                          </div>
                        </div>
                      </div>
                      <div className="font-bold text-slate-800">
                        {formatCurrencyVN(item.totalPrice)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delivery Address & Price Summary */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
                  <div className="text-slate-500 text-[11px] max-w-md">
                    Giao đến:{' '}
                    <strong className="text-slate-700">
                      {order.shippingAddressSnapshot?.recipientName}
                    </strong>{' '}
                    - {order.shippingAddressSnapshot?.addressLine},{' '}
                    {order.shippingAddressSnapshot?.city}
                  </div>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="mr-1">
                      <span className="text-slate-400 text-[11px]">Tổng đơn: </span>
                      <span className="text-sm font-black text-blue-600">
                        {formatCurrencyVN(order.finalAmount)}
                      </span>
                    </div>

                    <Link to={`/customer/orders/${order.id}`} className="px-3 py-1.5 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold">Xem chi tiết</Link>
                    {showCancel && (
                      <button
                        type="button"
                        disabled={isCancelling || deletingId === orderNumId || bulkDeleting}
                        onClick={() => setCancelTarget(order)}
                        className="px-3 py-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 disabled:opacity-50 text-[11px] font-bold cursor-pointer"
                      >
                        {isCancelling ? 'Đang hủy...' : 'Hủy đơn'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={deletingId === orderNumId || bulkDeleting || isCancelling}
                      onClick={() => handleDeleteOrder(order)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 text-[11px] font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{deletingId === orderNumId ? 'Đang xóa...' : 'Xóa'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
