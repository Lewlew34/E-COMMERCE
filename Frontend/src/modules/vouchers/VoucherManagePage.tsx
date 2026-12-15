import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../api';

type Voucher = { id: number; code: string; discount_type: 'percent' | 'fixed'; discount_value: number; max_discount: number | null; min_subtotal: number; usage_limit: number; usage_count: number; starts_at: string; ends_at: string; is_active: number };
type Form = { code: string; discountType: 'percent' | 'fixed'; discountValue: string; maxDiscount: string; minSubtotal: string; usageLimit: string; startsAt: string; endsAt: string; isActive: boolean };
const emptyForm: Form = { code: '', discountType: 'percent', discountValue: '10', maxDiscount: '', minSubtotal: '0', usageLimit: '100', startsAt: '', endsAt: '', isActive: true };
const formatDate = (value: string) => value ? value.replace(' ', 'T').slice(0, 16) : '';
const toSqlDate = (value: string) => value.replace('T', ' ') + ':00';

export function VoucherManagePage() {
    const [vouchers, setVouchers] = useState<Voucher[]>([]);
    const [form, setForm] = useState<Form>(emptyForm);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const url = `${API_BASE_URL}/common/manage_coupons.php`;
    const load = async () => {
        const res = await fetch(url, { credentials: 'include' });
        const body = await res.json();
        if (!res.ok) throw new Error(body.message || 'Không tải được voucher.');
        setVouchers(body.data || []);
    };
    useEffect(() => { load().catch(error => setMessage(error.message)); }, []);
    const save = async (event: React.FormEvent) => {
        event.preventDefault(); setBusy(true); setMessage('');
        try {
            const res = await fetch(`${url}${editingId ? `?id=${editingId}` : ''}`, {
                method: editingId ? 'PATCH' : 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, code: form.code.trim().toUpperCase(), discountValue: Number(form.discountValue), maxDiscount: form.discountType === 'percent' && form.maxDiscount ? Number(form.maxDiscount) : null, minSubtotal: Number(form.minSubtotal), usageLimit: Number(form.usageLimit), startsAt: toSqlDate(form.startsAt), endsAt: toSqlDate(form.endsAt) })
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.message || 'Không lưu được voucher.');
            setForm(emptyForm); setEditingId(null); setMessage('Đã lưu voucher.'); await load();
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Có lỗi xảy ra.'); }
        finally { setBusy(false); }
    };
    const edit = (voucher: Voucher) => {
        setEditingId(voucher.id);
        setForm({ code: voucher.code, discountType: voucher.discount_type, discountValue: String(voucher.discount_value), maxDiscount: voucher.max_discount == null ? '' : String(voucher.max_discount), minSubtotal: String(voucher.min_subtotal), usageLimit: String(voucher.usage_limit), startsAt: formatDate(voucher.starts_at), endsAt: formatDate(voucher.ends_at), isActive: Boolean(Number(voucher.is_active)) });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const deactivate = async (voucher: Voucher) => {
        if (!window.confirm(`Ngừng áp dụng mã ${voucher.code}?`)) return;
        const res = await fetch(`${url}?id=${voucher.id}`, { method: 'DELETE', credentials: 'include' });
        const body = await res.json();
        if (!res.ok) setMessage(body.message || 'Không thể ngừng mã.');
        else { setMessage('Đã ngừng áp dụng mã.'); await load(); }
    };
    const field = (label: string, key: keyof Form, type = 'text', required = true) => <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">{label}<input type={type} required={required} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} value={String(form[key])} onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2" /></label>;
    return <div className="p-6 space-y-6 text-slate-900">
        <h1 className="text-2xl font-bold">Quản lý voucher</h1>
        <p className="text-sm text-slate-600">Mã của admin áp dụng toàn sàn; mã của seller chỉ giảm trên sản phẩm của shop. Mỗi đơn dùng một mã.</p>
        {message && <p role="status" className="rounded-lg bg-blue-50 p-3 text-blue-800">{message}</p>}
        <form onSubmit={save} className="rounded-xl border bg-white p-5 space-y-4">
            <h2 className="font-bold">{editingId ? 'Sửa voucher' : 'Tạo voucher'}</h2>
            <div className="grid gap-4 md:grid-cols-3">
                {field('Mã', 'code')}
                <label className="flex flex-col gap-1 text-sm font-medium">Kiểu giảm<select value={form.discountType} onChange={event => setForm(previous => ({ ...previous, discountType: event.target.value as Form['discountType'], maxDiscount: event.target.value === 'fixed' ? '' : previous.maxDiscount }))} className="rounded-lg border border-slate-300 px-3 py-2"><option value="percent">Phần trăm</option><option value="fixed">Số tiền</option></select></label>
                {field(form.discountType === 'percent' ? 'Giảm (%)' : 'Giảm (đ)', 'discountValue', 'number')}
                {form.discountType === 'percent' && field('Giảm tối đa (đ, có thể bỏ trống)', 'maxDiscount', 'number', false)}
                {field('Giá trị tối thiểu của sản phẩm đủ điều kiện (đ)', 'minSubtotal', 'number')}
                {field('Giới hạn lượt dùng', 'usageLimit', 'number')}
                {field('Bắt đầu', 'startsAt', 'datetime-local')}
                {field('Kết thúc', 'endsAt', 'datetime-local')}
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={event => setForm(previous => ({ ...previous, isActive: event.target.checked }))} />Đang áp dụng</label>
            <div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white">{busy ? 'Đang lưu...' : 'Lưu voucher'}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }} className="rounded-lg border px-4 py-2">Hủy sửa</button>}</div>
        </form>
        <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-100"><tr><th className="p-3">Mã</th><th className="p-3">Giảm</th><th className="p-3">Đơn tối thiểu</th><th className="p-3">Lượt</th><th className="p-3">Thời hạn</th><th className="p-3">Trạng thái</th><th className="p-3">Thao tác</th></tr></thead><tbody>{vouchers.map(voucher => <tr key={voucher.id} className="border-t"><td className="p-3 font-bold">{voucher.code}</td><td className="p-3">{voucher.discount_type === 'percent' ? `${voucher.discount_value}%` : `${Number(voucher.discount_value).toLocaleString('vi-VN')} đ`}{voucher.max_discount && ` (tối đa ${Number(voucher.max_discount).toLocaleString('vi-VN')} đ)`}</td><td className="p-3">{Number(voucher.min_subtotal).toLocaleString('vi-VN')} đ</td><td className="p-3">{voucher.usage_count}/{voucher.usage_limit}</td><td className="p-3">{voucher.starts_at} → {voucher.ends_at}</td><td className="p-3">{Number(voucher.is_active) ? 'Bật' : 'Tắt'}</td><td className="p-3"><button onClick={() => edit(voucher)} className="mr-3 text-blue-600">Sửa</button><button onClick={() => deactivate(voucher)} className="text-red-600">Ngừng</button></td></tr>)}</tbody></table></div>
    </div>;
}
