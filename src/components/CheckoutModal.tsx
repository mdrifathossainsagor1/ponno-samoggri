import { CheckCircle2, CreditCard, MapPin, PackageCheck, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { CartItem, DeliveryZone, Order, PaymentMethod, StoreSettings } from '../types';
import { BD_DISTRICTS_BY_DIVISION, BD_DIVISIONS, formatBDT, toBanglaNum } from '../utils/format';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  settings: Partial<StoreSettings>;
  appliedCoupon: { code: string; discount_amount: number } | null;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
  onTrackOrder: (orderNumber: string, trackingToken: string) => void;
}

export function CheckoutModal({
  open,
  items,
  settings,
  appliedCoupon,
  onClose,
  onOrderSuccess,
  onTrackOrder,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [division, setDivision] = useState<string>('খুলনা');
  const [district, setDistrict] = useState<string>('খুলনা');
  const [address, setAddress] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('khulna');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const khulnaFee = Number(settings.dhaka_delivery_fee || 0);
  const outsideFee = Number(settings.outside_delivery_fee || 0);
  const freeMin = Number(settings.free_delivery_min || Number.POSITIVE_INFINITY);
  const deliveryFee = subtotal >= freeMin ? 0 : deliveryZone === 'khulna' ? khulnaFee : outsideFee;
  const discount = appliedCoupon ? Math.min(subtotal, appliedCoupon.discount_amount) : 0;
  const total = Math.max(0, subtotal + deliveryFee - discount);
  const codEnabled = settings.cod_enabled !== '0';

  function handleDivisionChange(nextDiv: string) {
    setDivision(nextDiv);
    const list = BD_DISTRICTS_BY_DIVISION[nextDiv] || [nextDiv];
    setDistrict(list[0]);
    setDeliveryZone(list[0] === 'খুলনা' ? 'khulna' : 'outside');
  }

  function handleDistrictChange(nextDist: string) {
    setDistrict(nextDist);
    setDeliveryZone(nextDist === 'খুলনা' ? 'khulna' : 'outside');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail,
          division,
          district,
          address,
          delivery_zone: deliveryZone,
          payment_method: paymentMethod,
          payment_trx_id: paymentTrxId,
          coupon_code: appliedCoupon?.code || '',
          notes,
          items: items.map((i) => ({
            product_id: i.product.id,
            variant: i.variant,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'অর্ডার সম্পন্ন করা যায়নি।');
      } else {
        setConfirmedOrder(data.order);
        onOrderSuccess(data.order);
      }
    } catch {
      setError('নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseAll() {
    setConfirmedOrder(null);
    setError('');
    onClose();
  }

  const paymentLabels: Record<PaymentMethod, string> = {
    cod: 'ক্যাশ অন ডেলিভারি',
    bkash: 'বিকাশ',
    nagad: 'নগদ',
    rocket: 'রকেট',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="চেকআউট"
    >
      <div className="relative w-full max-w-4xl min-h-[100dvh] sm:min-h-0 max-h-[100dvh] sm:max-h-[92vh] overflow-y-auto bg-white sm:rounded-xl border border-stone-200 shadow-2xl">
        <div className="sticky top-0 z-20 bg-white border-b border-stone-200 px-4 sm:px-6 pb-3.5 sm:pb-4 pt-[calc(0.875rem+env(safe-area-inset-top))] sm:pt-4 flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {confirmedOrder ? 'অর্ডার নিশ্চিত হয়েছে' : 'ডেলিভারি ও পেমেন্ট তথ্য'}
          </h2>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="বন্ধ করুন"
            className="w-11 h-11 flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="p-4 sm:p-10 max-w-2xl mx-auto">
            <div className="flex items-start gap-4 pb-6 border-b border-stone-200">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-medium text-emerald-700">অর্ডার সফলভাবে গৃহীত হয়েছে — প্যাকিং শুরু হচ্ছে</p>
                <h3 className="text-2xl font-bold text-slate-900 mt-1 font-mono">
                  #{confirmedOrder.order_number}
                </h3>
                <p className="text-sm text-stone-600 mt-1">
                  ধন্যবাদ {confirmedOrder.customer_name}! আপনার অর্ডারটি {confirmedOrder.district} জেলায় পাঠানোর জন্য প্রস্তুত করা হচ্ছে।
                </p>
              </div>
            </div>

            <div className="py-6 space-y-3 border-b border-stone-200 text-sm">
              {confirmedOrder.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between gap-4">
                  <span className="text-stone-700">
                    {item.name_bn || item.name} ({item.variant}) × {toBanglaNum(item.quantity)}
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatBDT(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="py-5 space-y-2 text-sm border-b border-stone-200">
              <div className="flex justify-between text-stone-600">
                <span>পণ্যের মোট মূল্য</span>
                <span className="tabular-nums">{formatBDT(confirmedOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>ডেলিভারি চার্জ ({confirmedOrder.delivery_zone !== 'outside' ? 'খুলনার ভেতরে' : 'খুলনার বাইরে'})</span>
                <span className="tabular-nums">
                  {confirmedOrder.delivery_fee === 0 ? 'ফ্রি' : formatBDT(confirmedOrder.delivery_fee)}
                </span>
              </div>
              {confirmedOrder.discount_amount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>কুপন ছাড় ({confirmedOrder.coupon_code})</span>
                  <span className="tabular-nums">-{formatBDT(confirmedOrder.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2">
                <span>সর্বমোট ({paymentLabels[confirmedOrder.payment_method]})</span>
                <span className="tabular-nums">{formatBDT(confirmedOrder.total)}</span>
              </div>
            </div>

            {confirmedOrder.tracking_token && (
              <div className="mt-5 rounded-lg border border-amber-300 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">আপনার গোপন ট্র্যাকিং কোড</p>
                <p className="mt-1 break-all font-mono text-sm text-amber-950">{confirmedOrder.tracking_token}</p>
                <p className="mt-2 text-xs text-amber-800">কোডটি সংরক্ষণ করুন এবং অন্য কারও সঙ্গে শেয়ার করবেন না।</p>
              </div>
            )}

            <div className="pt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  const num = confirmedOrder.order_number;
                  const token = confirmedOrder.tracking_token;
                  handleCloseAll();
                  if (token) onTrackOrder(num, token);
                }}
                disabled={!confirmedOrder.tracking_token}
                className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer inline-flex items-center gap-2"
              >
                <PackageCheck className="w-4 h-4" />
                অর্ডার ট্র্যাক করুন
              </button>
              <button
                type="button"
                onClick={handleCloseAll}
                className="px-5 py-2.5 rounded-lg border border-stone-300 text-stone-700 text-sm font-semibold hover:bg-stone-100 cursor-pointer"
              >
                আরও বাজার করুন
              </button>
            </div>
          </div>
        ) : (
          <form id="checkout-form" onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-4 sm:p-8 space-y-5 sm:space-y-6 border-b lg:border-b-0 lg:border-r border-stone-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
                  <MapPin className="w-4 h-4 text-[#EA580C]" />
                  আপনার নাম ও ডেলিভারি ঠিকানা
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">আপনার সম্পূর্ণ নাম *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="আপনার নাম লিখুন"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">মোবাইল নম্বর *</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">বিভাগ *</label>
                    <select
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#0F172A]"
                    >
                      {BD_DIVISIONS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">জেলা / এলাকা *</label>
                    <select
                      value={district}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#0F172A]"
                    >
                      {(BD_DISTRICTS_BY_DIVISION[division] || [division]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">বিস্তারিত ঠিকানা *</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="বাসা/ফ্ল্যাট নং, রোড, থানা/উপজেলা"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">ইমেইল (ঐচ্ছিক)</label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                  <Truck className="w-4 h-4 text-[#EA580C]" />
                  ডেলিভারি এলাকা
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('khulna')}
                    className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      deliveryZone === 'khulna'
                        ? 'border-[#0F172A] bg-[#FAF9F7]'
                        : 'border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">খুলনার ভেতরে</div>
                    <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {subtotal >= freeMin ? 'ফ্রি' : formatBDT(khulnaFee)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('outside')}
                    className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      deliveryZone === 'outside'
                        ? 'border-[#0F172A] bg-[#FAF9F7]'
                        : 'border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">খুলনার বাইরে</div>
                    <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      {subtotal >= freeMin ? 'ফ্রি' : formatBDT(outsideFee)}
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                  <CreditCard className="w-4 h-4 text-[#EA580C]" />
                  পেমেন্ট পদ্ধতি
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {codEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-stone-700 border-stone-300'
                      }`}
                    >
                      ক্যাশ অন ডেলিভারি
                    </button>
                  )}
                  {(['bkash', 'nagad', 'rocket'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        paymentMethod === m
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-stone-700 border-stone-300'
                      }`}
                    >
                      {paymentLabels[m]}
                    </button>
                  ))}
                </div>

                {paymentMethod !== 'cod' && (
                  <div className="mt-3 p-4 rounded-lg bg-[#FAF9F7] border border-stone-200 space-y-2.5">
                    <p className="text-xs text-stone-700">
                      <strong className="tabular-nums">{formatBDT(total)}</strong> টাকা{' '}
                      <strong>{paymentLabels[paymentMethod]}</strong>-এ পাঠান:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {paymentMethod === 'bkash'
                          ? settings.bkash_number
                          : paymentMethod === 'nagad'
                          ? settings.nagad_number
                          : settings.rocket_number}
                      </span>
                    </p>
                    <input
                      type="text"
                      required
                      value={paymentTrxId}
                      onChange={(e) => setPaymentTrxId(e.target.value)}
                      placeholder="ট্রানজেকশন আইডি (TrxID) লিখুন"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg font-mono focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">বিশেষ নির্দেশনা (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ডেলিভারির সময় বা অন্য কোনো নির্দেশনা"
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            <div className="lg:col-span-5 p-4 sm:p-8 bg-[#FAF9F7] flex flex-col justify-between gap-6">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-4">অর্ডার বিবরণী</h3>
                <div className="divide-y divide-stone-200 max-h-64 overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={`${item.product.id}-${item.variant}`} className="py-3 flex justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">
                          {item.product.name_bn || item.product.name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {item.variant} × {toBanglaNum(item.quantity)}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-slate-900 shrink-0">
                        {formatBDT(item.product.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-5 pt-4 border-t border-stone-200 space-y-2 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>পণ্যের মূল্য</span>
                    <span className="tabular-nums font-medium">{formatBDT(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>ডেলিভারি চার্জ</span>
                    <span className="tabular-nums font-medium">
                      {deliveryFee === 0 ? 'ফ্রি' : formatBDT(deliveryFee)}
                    </span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>কুপন ({appliedCoupon?.code})</span>
                      <span className="tabular-nums font-medium">-{formatBDT(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-bold text-slate-900 pt-3 border-t border-stone-200">
                    <span>সর্বমোট পরিশোধযোগ্য</span>
                    <span className="tabular-nums">{formatBDT(total)}</span>
                  </div>
                </div>
              </div>

              <div className="hidden lg:block space-y-3">
                {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-5 rounded-lg bg-[#EA580C] text-white font-semibold text-sm hover:bg-[#C2410C] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'অর্ডার জমা হচ্ছে...' : `অর্ডার কনফার্ম করুন · ${formatBDT(total)}`}
                </button>
                <p className="text-[11px] text-stone-500 text-center">
                  পণ্য হাতে পেয়ে মান যাচাই করে মূল্য পরিশোধের সুবিধা রয়েছে।
                </p>
              </div>
            </div>
          </form>
        )}

        {!confirmedOrder && (
          <div className="lg:hidden sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t border-stone-200 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {error && <p className="mb-2 text-xs text-rose-600 font-medium">{error}</p>}
            <div className="flex items-center gap-3">
              <div className="shrink-0">
                <div className="text-[11px] text-stone-500">সর্বমোট</div>
                <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatBDT(total)}</div>
              </div>
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting}
                className="flex-1 min-h-[46px] py-3 px-4 rounded-lg bg-[#EA580C] text-white font-semibold text-sm hover:bg-[#C2410C] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'অর্ডার জমা হচ্ছে...' : 'অর্ডার কনফার্ম করুন'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
