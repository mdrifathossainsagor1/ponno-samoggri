import { ArrowLeft, CheckCircle2, Package, Search, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Order, OrderStatus } from '../types';
import { formatBDT, ORDER_STATUS_META, toBanglaNum } from '../utils/format';

interface TrackOrderViewProps {
  initialQuery?: string;
  onBack: () => void;
}

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'অর্ডার জমা' },
  { key: 'confirmed', label: 'নিশ্চিত হয়েছে' },
  { key: 'packed', label: 'প্যাকিং সম্পন্ন' },
  { key: 'shipped', label: 'ডেলিভারির পথে' },
  { key: 'delivered', label: 'হাতে পৌঁছেছে' },
];

export function TrackOrderView({ initialQuery = '', onBack }: TrackOrderViewProps) {
  const [query, setQuery] = useState(initialQuery || 'PS-2026-1042');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  async function runSearch(targetQuery: string) {
    if (!targetQuery.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/orders/track?q=${encodeURIComponent(targetQuery.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'অর্ডার খোঁজা যায়নি');
        setOrders([]);
      } else {
        setOrders(data.orders || []);
      }
      setSearched(true);
    } catch {
      setError('এই মুহূর্তে অর্ডার স্ট্যাটাস দেখা যাচ্ছে না।');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      runSearch(initialQuery);
    } else {
      runSearch('PS-2026-1042');
    }
  }, [initialQuery]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runSearch(query);
  }

  return (
    <section className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-14">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[40px] inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-stone-600 hover:text-slate-900 mb-4 sm:mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        বাজারে ফিরে যান
      </button>

      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-8">
        <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
          আপনার অর্ডার ট্র্যাক করুন
        </h1>
        <p className="text-xs sm:text-sm text-stone-600 mt-1.5">
          অর্ডার নম্বর (যেমন: PS-2026-1041, PS-2026-1042) অথবা মোবাইল নম্বর দিয়ে লাইভ অবস্থা দেখুন।
        </p>

        <form onSubmit={handleSubmit} className="mt-5 sm:mt-6 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="অর্ডার নম্বর (PS-2026-1042) বা মোবাইল নম্বর"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A] font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {loading ? 'খোঁজা হচ্ছে...' : 'অবস্থা দেখুন'}
          </button>
        </form>

        {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}

        {searched && !loading && orders.length === 0 && !error && (
          <div className="mt-8 py-10 text-center border-t border-stone-200">
            <Package className="w-10 h-10 text-stone-300 mx-auto mb-3 stroke-[1.5]" />
            <p className="text-sm font-semibold text-slate-900">কোনো অর্ডার পাওয়া যায়নি</p>
            <p className="text-xs text-stone-500 mt-1">
              সঠিক অর্ডার নম্বর অথবা অর্ডার করার সময় দেওয়া মোবাইল নম্বর দিয়ে চেষ্টা করুন।
            </p>
          </div>
        )}

        <div className="mt-6 sm:mt-8 space-y-6 sm:space-y-8">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const currentIdx = STEPS.findIndex((s) => s.key === order.status);
            return (
              <div key={order.id} className="border-t border-stone-200 pt-5 sm:pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pb-4 sm:pb-5">
                  <div>
                    <div className="text-xs text-stone-500">
                      অর্ডার নম্বর ·{' '}
                      {new Date(order.created_at).toLocaleDateString('bn-BD', { dateStyle: 'medium' })}
                    </div>
                    <div className="text-lg sm:text-xl font-bold font-mono text-slate-900 mt-0.5">{order.order_number}</div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className={`text-sm font-semibold ${meta.textClass}`}>{meta.label}</div>
                    <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                      মোট: {formatBDT(order.total)} ({order.payment_method === 'cod' ? 'ক্যাশ অন ডেলিভারি' : order.payment_method.toUpperCase()})
                    </div>
                  </div>
                </div>

                {order.status !== 'cancelled' && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-4 bg-[#FAF9F7] px-4 rounded-lg border border-stone-200">
                    {STEPS.map((step, idx) => {
                      const done = idx <= currentIdx;
                      return (
                        <div key={step.key} className="flex items-center gap-2">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${done ? 'text-emerald-600' : 'text-stone-300'}`}
                          />
                          <span className={`text-xs font-medium ${done ? 'text-slate-900' : 'text-stone-400'}`}>
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
                  <div>
                    <h4 className="text-xs font-semibold text-stone-500 mb-2 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      ডেলিভারির ঠিকানা
                    </h4>
                    <p className="font-semibold text-slate-900">{order.customer_name}</p>
                    <p className="text-stone-600 font-mono text-xs mt-0.5">{order.customer_phone}</p>
                    <p className="text-stone-600 mt-1">
                      {order.address}, {order.district}, {order.division}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-stone-500 mb-2">
                      পণ্যের তালিকা ({toBanglaNum(order.items.length)}টি)
                    </h4>
                    <ul className="space-y-1.5">
                      {order.items.map((item, idx) => (
                        <li key={idx} className="flex justify-between gap-2 text-stone-700">
                          <span className="truncate">
                            {item.name_bn || item.name} × {toBanglaNum(item.quantity)}
                          </span>
                          <span className="tabular-nums font-medium shrink-0">
                            {formatBDT(item.price * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
