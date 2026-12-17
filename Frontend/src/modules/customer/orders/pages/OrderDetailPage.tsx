import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../../../../api/client';
import { formatCurrencyVN } from '../../../../utils/format';

interface DetailOrder {
  orderCode: string;
  createdAt: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  shippingMethod?: string;
  shipping_method?: string;
  transactionId?: string;
  sellerTrackingNumber?: string;
  shipments?: { shopName?: string; trackingNumber?: string; status: string }[];
  totalAmount: number;
  shippingFee: number;
  finalAmount: number;
  shippingAddressSnapshot: Record<string, string>;
  items: { id: number; productNameSnapshot: string; variantAttributesSnapshot: Record<string, unknown>; quantity: number; price: number; totalPrice: number; image?: string }[];
}

const labels: Record<string, string> = {
  pending: 'Chờ xử lý', confirmed: 'Đã xác nhận', shipping: 'Đang giao', delivered: 'Đã giao',
  completed: 'Hoàn tất', cancelled: 'Đã hủy', returned: 'Đã trả hàng', paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền', failed: 'Thất bại', unpaid: 'Chưa thanh toán',
  COD: 'Thanh toán khi nhận hàng', BANK_TRANSFER: 'Chuyển khoản / VNPay', CREDIT_CARD: 'Thẻ / PayPal',
  economy: 'Tiết kiệm', standard: 'Tiêu chuẩn', express: 'Nhanh', instant: 'Hỏa tốc (Giao 1 - 4 Giờ)',
  same_day: 'Giao trong ngày', next_day: 'Giao ngày hôm sau', scheduled: 'Theo lịch hẹn', international: 'Quốc tế',
};

export function OrderDetailPage({ seller = false }: { seller?: boolean }) {
  const { id } = useParams();
  const [order, setOrder] = useState<DetailOrder | null>(null);
  const [error, setError] = useState('');
  const back = seller ? '/seller/orders' : '/order-history';
  useEffect(() => {
    let active = true;
    setOrder(null);
    setError('');
    const endpoint = seller ? `seller/orders.php?id=${encodeURIComponent(id || '')}` : `customer/orders.php?action=detail&id=${encodeURIComponent(id || '')}`;
    apiClient<DetailOrder>(endpoint).then(data => { if (active) setOrder(data); }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Không thể tải đơn hàng.');
    });
    return () => { active = false; };
  }, [id, seller]);
  const address = order?.shippingAddressSnapshot || {};
  const rawShippingMethod =
    order?.shippingMethod ||
    order?.shipping_method ||
    address.shippingMethod ||
    address.shipping_method ||
    '';
  const shippingMethodLabel = rawShippingMethod
    ? (labels[rawShippingMethod] || rawShippingMethod)
    : 'Chưa ghi nhận';

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 text-slate-800">
      <Link to={back} className="text-blue-700 hover:underline">← Quay lại danh sách đơn hàng</Link>
      <h1 className="my-5 text-2xl font-bold">Chi tiết đơn hàng {order?.orderCode}</h1>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {!order && !error && <p role="status">Đang tải đơn hàng…</p>}
      {order && <>
        <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          <div><h2 className="font-bold">Thông tin đơn hàng</h2>
            <p className="mt-2">Ngày đặt {new Date(order.createdAt).toLocaleString('vi-VN')}</p>
            <p>{labels[order.orderStatus] || order.orderStatus}</p>
            <p>Phương thức vận chuyển: {shippingMethodLabel}</p>
            <p>Phí vận chuyển: {formatCurrencyVN(Number(order.shippingFee || 0))}</p>
            <p>{labels[order.paymentMethod] || order.paymentMethod} · {order.paymentStatus === 'pending' ? 'Chờ thanh toán' : labels[order.paymentStatus] || order.paymentStatus}</p>
            {order.transactionId && <p className="break-all">Mã giao dịch {order.transactionId}</p>}
            {order.sellerTrackingNumber && <p>Mã vận đơn {order.sellerTrackingNumber}</p>}
          </div>
          <div><h2 className="font-bold">Người nhận hàng</h2>
            <p className="mt-2">{address.recipientName || address.fullName || 'Chưa có tên người nhận'}</p>
            <p>{address.phone}</p>
            <p>{address.fullAddress || [address.addressLine, address.ward, address.district, address.city].filter(Boolean).join(', ')}</p>
          </div>
        </section>
        {order.shipments && order.shipments.length > 0 && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Giao hàng theo shop</h2>{order.shipments.map((shipment, index) => <p key={index} className="mt-2">{shipment.shopName || 'Gian hàng'} · {labels[shipment.status] || shipment.status} · {shipment.trackingNumber || 'Chưa có mã vận đơn'}</p>)}</section>}
        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-bold">{seller ? 'Sản phẩm thuộc gian hàng' : 'Sản phẩm đã đặt'}</h2>
          {order.items.map(item => <div key={item.id} className="flex flex-wrap items-center gap-4 border-t border-slate-100 py-4">
            {item.image && <img src={item.image} alt={item.productNameSnapshot} className="h-16 w-16 rounded-lg object-contain" />}
            <div className="min-w-0 flex-1"><p className="font-semibold">{item.productNameSnapshot}</p>
              <p className="text-sm text-slate-500">{Object.values(item.variantAttributesSnapshot || {}).map(String).join(' / ')}</p>
              <p className="text-sm">{formatCurrencyVN(item.price)} × {item.quantity}</p>
            </div><strong>{formatCurrencyVN(item.totalPrice)}</strong>
          </div>)}
          <div className="border-t pt-4 text-right">
            <p>Tiền hàng {formatCurrencyVN(order.totalAmount)}</p>
            <p>Phí giao hàng {formatCurrencyVN(Number(order.shippingFee || 0))}</p>
            <p className="mt-2 text-lg font-bold text-blue-700">{seller ? 'Tổng tiền hàng của shop' : 'Tổng thanh toán'} {formatCurrencyVN(order.finalAmount)}</p>
          </div>
        </section>
      </>}
    </main>
  );
}
