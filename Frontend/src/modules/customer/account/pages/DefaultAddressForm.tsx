import { useEffect, useState } from 'react';
import { customerAddressApi } from '../../../../api/customer/customerAddressApi';
import type { UserAddress } from '../../../../types/ecommerce.types';

type AddressInput = Omit<UserAddress, 'id' | 'userId'>;
const fields = [
  ['recipientName', 'Họ tên người nhận'], ['phone', 'Số điện thoại'], ['city', 'Tỉnh / Thành phố'],
  ['district', 'Quận / Huyện'], ['ward', 'Phường / Xã'], ['addressLine', 'Địa chỉ cụ thể'],
] as const;

export function DefaultAddressForm({ name, phone }: { name: string; phone: string }) {
  const [address, setAddress] = useState<AddressInput>({ recipientName: name, phone, addressLine: '', city: '', district: '', ward: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<AddressInput | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    customerAddressApi.getAddresses().then(addresses => {
      if (!active) return;
      const current = addresses.find(item => item.isDefault);
      if (current) { setAddress(current); setSaved(current); }
      setEditing(!current);
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Không thể tải địa chỉ.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const normalized = Object.fromEntries(Object.entries(address).filter(([, value]) => typeof value === 'string').map(([key, value]) => [key, String(value).trim()])) as unknown as AddressInput;
      await customerAddressApi.saveDefaultAddress(normalized);
      setAddress(normalized); setSaved(normalized); setEditing(false); setMessage('Đã lưu địa chỉ mặc định.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể lưu địa chỉ.'); }
    finally { setSaving(false); }
  };
  return <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
    <h2 className="text-lg font-bold">Địa chỉ nhận hàng mặc định</h2>
    <p className="mt-1 text-sm text-slate-500">Địa chỉ này được tự điền khi đặt hàng. Bạn có thể đổi địa chỉ nhận cho từng đơn.</p>
    {loading && <p role="status" className="mt-4">Đang tải địa chỉ…</p>}
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {message && <p role="status" className="mt-3 text-emerald-700">{message}</p>}
    {!loading && !editing && !saved && <button type="button" onClick={() => setReload(value => value + 1)} className="mt-3 text-blue-700">Thử tải lại</button>}
    {!loading && !editing && saved && <div className="mt-4">
      <p className="font-semibold">{saved.recipientName} · {saved.phone}</p>
      <p>{[saved.addressLine, saved.ward, saved.district, saved.city].filter(Boolean).join(', ')}</p>
      <button type="button" onClick={() => { setEditing(true); setMessage(''); }} className="mt-4 rounded-lg border border-blue-200 px-4 py-2 text-blue-700 hover:bg-blue-50">Chỉnh sửa</button>
    </div>}
    {!loading && editing && <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
      {fields.map(([key, label]) => <label key={key} className={key === 'addressLine' ? 'sm:col-span-2' : ''}>
        <span className="text-sm font-medium">{label}{key !== 'ward' && ' *'}</span>
        <input value={address[key] || ''} required={key !== 'ward'} disabled={saving} maxLength={['city', 'district', 'ward'].includes(key) ? 100 : 255}
          type={key === 'phone' ? 'tel' : 'text'} pattern={key === 'phone' ? '0[0-9]{9,10}' : undefined}
          onChange={event => setAddress(previous => ({ ...previous, [key]: event.target.value }))}
          className="mt-1 w-full rounded-xl border border-slate-300 p-3 focus:outline-blue-600" />
      </label>)}
      <div className="flex gap-3 sm:col-span-2">
        <button disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu địa chỉ'}</button>
        {saved && <button type="button" disabled={saving} onClick={() => { setAddress(saved); setEditing(false); setError(''); }} className="rounded-lg border px-4 py-2">Hủy chỉnh sửa</button>}
      </div>
    </form>}
  </section>;
}
