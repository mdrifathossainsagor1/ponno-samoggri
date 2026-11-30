import { ArrowLeft, CheckCircle2, Package, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OrderStatus, OrderTracking } from '../types';
import { ORDER_STATUS_META } from '../utils/format';

interface TrackOrderViewProps {
  initialOrderNumber?: string;
  initialTrackingToken?: string;
  onBack: () => void;
}

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'অর্ডার জমা' },
  { key: 'confirmed', label: 'নিশ্চিত হয়েছে' },
  { key: 'packed', label: 'প্যাকিং সম্পন্ন' },
  { key: 'shipped', label: 'ডেলিভারির পথে' },
  { key: 'delivered', label: 'হাতে পৌঁছেছে' },
];

export function TrackOrderView({ initialOrderNumber = '', initialTrackingToken = '', onBack }: TrackOrderViewProps) {
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [trackingToken, setTrackingToken] = useState(initialTrackingToken);
  const [orders, setOrders] = useState<OrderTracking[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  async function runSearch(targetOrderNumber: string, targetTrackingToken: string) {
    if (!targetOrderNumber.trim() || !targetTrackingToken.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_number: targetOrderNumber.trim(),
          tracking_token: targetTrackingToken.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'অর্ডার খোঁজা যায়নি');
        setOrders([]);
      } else {
        setOrders(data.orders || []);
      }
      setSearched(true);
    } catch {
      setOrders([]);
      setSearched(true);
      setError('এই মুহূর্তে অর্ডার স্ট্যাটাস দেখা যাচ্ছে না।');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialOrderNumber && initialTrackingToken) {
      setOrderNumber(initialOrderNumber);
      setTrackingToken(initialTrackingToken);
      runSearch(initialOrderNumber, initialTrackingToken);
    }
  }, [initialOrderNumber, initialTrackingToken]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runSearch(orderNumber, trackingToken);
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
          অর্ডার নম্বর ও অর্ডার নিশ্চিতকরণের সময় পাওয়া গোপন ট্র্যাকিং কোড দিন।
        </p>

        <form onSubmit={handleSubmit} className="mt-5 sm:mt-6 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="অর্ডার নম্বর"
              autoComplete="off"
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A] font-mono"
            />
          </div>
          <input
            type="password"
            value={trackingToken}
            onChange={(e) => setTrackingToken(e.target.value)}
            placeholder="গোপন ট্র্যাকিং কোড"
            autoComplete="off"
            className="w-full sm:w-64 min-h-[44px] px-4 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A] font-mono"
          />
          <button
            type="submit"
            disabled={loading || !orderNumber.trim() || !trackingToken.trim()}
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
              অর্ডার নম্বর ও ট্র্যাকিং কোড ঠিক আছে কি না যাচাই করুন।
            </p>
          </div>
        )}

        <div className="mt-6 sm:mt-8 space-y-6 sm:space-y-8">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const currentIdx = STEPS.findIndex((s) => s.key === order.status);
            return (
              <div key={order.order_number} className="border-t border-stone-200 pt-5 sm:pt-6">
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
                    <div className="text-xs text-stone-500 mt-0.5">
                      সর্বশেষ আপডেট: {new Date(order.updated_at).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' })}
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

              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
