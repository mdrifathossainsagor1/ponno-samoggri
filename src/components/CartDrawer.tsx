import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { CartItem, StoreSettings } from '../types';
import { formatBDT, toBanglaNum } from '../utils/format';
import { ResilientImage } from './ResilientImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  settings: Partial<StoreSettings>;
  appliedCoupon: { code: string; discount_amount: number } | null;
  onApplyCoupon: (coupon: { code: string; discount_amount: number } | null) => void;
  onClose: () => void;
  onUpdateQty: (productId: number, variant: string, delta: number) => void;
  onRemoveItem: (productId: number, variant: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  settings,
  appliedCoupon,
  onApplyCoupon,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const freeThreshold = settings.free_delivery_min ? Number(settings.free_delivery_min) : null;
  const remainingForFree =
    freeThreshold === null ? null : Math.max(0, freeThreshold - subtotal);
  const discount = appliedCoupon ? Math.min(subtotal, appliedCoupon.discount_amount) : 0;
  const estimatedTotal = Math.max(0, subtotal - discount);

  async function handleValidateCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponError('');
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || 'সঠিক কুপন কোড নয়।');
        onApplyCoupon(null);
      } else {
        onApplyCoupon({ code: data.code, discount_amount: data.discount_amount });
        setCouponInput('');
      }
    } catch {
      setCouponError('কুপন যাচাই করা যায়নি।');
    } finally {
      setCheckingCoupon(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/50 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-stone-200 shadow-2xl pt-[env(safe-area-inset-top)]"
        onClick={(e) => e.stopPropagation()}
        aria-label="আপনার শপিং ব্যাগ"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag className="w-5 h-5 text-slate-900 shrink-0" />
            <h2 className="text-base font-bold text-slate-900 truncate">আপনার শপিং ব্যাগ</h2>
            <span className="text-xs text-stone-500 tabular-nums shrink-0">
              ({toBanglaNum(items.reduce((s, i) => s + i.quantity, 0))}টি)
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ব্যাগ বন্ধ করুন"
            className="w-11 h-11 flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {items.length > 0 && remainingForFree !== null && (
          <div className="px-4 sm:px-6 py-3 bg-[#FAF9F7] border-b border-stone-200 text-xs text-stone-700">
            {remainingForFree === 0 ? (
              <span className="font-medium text-emerald-700">
                অভিনন্দন! আপনি সারা দেশে ফ্রি ডেলিভারি পাচ্ছেন।
              </span>
            ) : (
              <span>
                ফ্রি ডেলিভারির জন্য আরও <strong className="tabular-nums">{formatBDT(remainingForFree)}</strong> এর পণ্য যোগ করুন
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 divide-y divide-stone-200">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-stone-300 mb-3 stroke-[1.5]" />
              <p className="text-sm font-semibold text-slate-900">আপনার শপিং ব্যাগটি খালি</p>
              <p className="text-xs text-stone-500 mt-1 max-w-[240px]">
                পণ্য যোগ করলে সেগুলো এখানে দেখা যাবে।
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div key={`${item.product.id}-${item.variant}`} className="py-4 flex gap-4">
                <div className="w-20 h-20 rounded-lg bg-[#F4F2EE] overflow-hidden shrink-0 border border-stone-200">
                  <ResilientImage
                    src={item.product.image_url}
                    alt={item.product.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                      {item.product.name_bn || item.product.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id, item.variant)}
                      aria-label="পণ্যটি সরান"
                      className="text-stone-400 hover:text-rose-600 p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {item.variant} · {formatBDT(item.product.price)}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-stone-300 rounded-md">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.variant, -1)}
                        aria-label="পরিমাণ কমান"
                        className="w-9 h-9 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-semibold tabular-nums">
                        {toBanglaNum(item.quantity)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.variant, 1)}
                        aria-label="পরিমাণ বাড়ান"
                        className="w-9 h-9 flex items-center justify-center text-stone-600 hover:text-stone-900 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatBDT(item.product.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6 border-t border-stone-200 bg-[#FAF9F7] space-y-4">
            <form onSubmit={handleValidateCoupon} className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="প্রোমো কোড"
                  className="w-full min-h-[40px] pl-8 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                disabled={checkingCoupon}
                className="min-h-[40px] px-3 sm:px-3.5 py-2 text-xs font-semibold bg-white border border-stone-300 text-slate-800 rounded-lg hover:bg-stone-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                {checkingCoupon ? 'যাচাই...' : 'প্রয়োগ করুন'}
              </button>
            </form>
            {couponError && <p className="text-xs text-rose-600">{couponError}</p>}
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                <span>কুপন {appliedCoupon.code} যুক্ত হয়েছে</span>
                <button
                  type="button"
                  onClick={() => onApplyCoupon(null)}
                  className="text-stone-500 hover:text-stone-900 underline cursor-pointer"
                >
                  বাতিল
                </button>
              </div>
            )}

            <div className="space-y-1.5 text-sm pt-1">
              <div className="flex justify-between text-stone-600">
                <span>পণ্যের মোট মূল্য</span>
                <span className="tabular-nums font-medium">{formatBDT(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>কুপন ছাড়</span>
                  <span className="tabular-nums font-medium">-{formatBDT(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 font-bold text-base pt-2 border-t border-stone-200">
                <span>মোট (ডেলিভারি চার্জ ছাড়া)</span>
                <span className="tabular-nums">{formatBDT(estimatedTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-[#EA580C] text-white font-semibold text-sm hover:bg-[#C2410C] transition-colors cursor-pointer"
            >
              অর্ডার সম্পন্ন করুন
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
