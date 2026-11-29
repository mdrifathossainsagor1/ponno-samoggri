import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Heart,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DeliveryZone, Order, PaymentMethod, Product, StoreSettings } from '../types';
import { BD_DISTRICTS_BY_DIVISION, BD_DIVISIONS, formatBDT, toBanglaNum } from '../utils/format';
import { ResilientImage } from './ResilientImage';

interface ProductLandingPageProps {
  product: Product;
  relatedProducts: Product[];
  settings: Partial<StoreSettings>;
  isWishlisted: boolean;
  onToggleWishlist: (product: Product) => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
  onOrderSuccess: (order: Order) => void;
  onTrackOrder: (orderNumber: string) => void;
  onSelectProduct: (product: Product) => void;
  onBack: () => void;
}

const DEFAULT_BENEFITS = [
  'সরাসরি উৎস থেকে সংগৃহীত ১০০% খাঁটি ও ভেজালমুক্ত পণ্যের নিশ্চয়তা',
  'কোনো কৃত্রিম রঙ, প্রিজারভেটিভ বা ক্ষতিকর কেমিক্যাল নেই',
  'আধুনিক ফুড-গ্রেড ও এয়ারটাইট প্যাকেজিংয়ে নিরাপদ ডেলিভারি',
  'পণ্য হাতে পেয়ে যাচাই করে মূল্য পরিশোধের সুবিধা (ক্যাশ অন ডেলিভারি)',
];

const DEFAULT_FAQS = [
  {
    q: 'অর্ডার করার কত দিনের মধ্যে ডেলিভারি পাবো?',
    a: 'ঢাকা শহরের ভেতরে ২৪–৪৮ ঘণ্টার মধ্যে এবং ঢাকার বাইরে সারা বাংলাদেশের ৬৪ জেলায় ২–৪ কর্মদিবসের মধ্যে হোম ডেলিভারি পৌঁছে যায়।',
  },
  {
    q: 'অগ্রিম কোনো টাকা দিতে হবে কি?',
    a: 'না! আপনি সম্পূর্ণ ক্যাশ অন ডেলিভারিতে অর্ডার করতে পারবেন। ডেলিভারি ম্যানের সামনে পণ্য বুঝে নিয়ে তারপর টাকা পরিশোধ করুন।',
  },
  {
    q: 'পণ্য পছন্দ না হলে বা ক্ষতিগ্রস্ত হলে রিটার্ন করা যাবে?',
    a: 'অবশ্যই! ৭ দিনের সহজ রিটার্ন ও রিপ্লেসমেন্ট গ্যারান্টি রয়েছে। যেকোনো সমস্যায় হেল্পলাইনে কল করলেই সমাধান পাবেন।',
  },
];

const VERIFIED_REVIEWS = [
  {
    name: 'সাব্বির হোসেন',
    location: 'ধানমন্ডি, ঢাকা',
    rating: 5,
    comment: 'প্যাকেজিং আর মান দুটোই দারুণ ছিল। আগেও বাজার থেকে কিনেছি, কিন্তু এই মানের খাঁটি জিনিস অনলাইনে পেয়ে খুব ভালো লাগলো।',
  },
  {
    name: 'ফারহানা আক্তার',
    location: 'নাসিরাবাদ, চট্টগ্রাম',
    rating: 5,
    comment: 'অর্ডার করার ২ দিনের মধ্যেই হাতে পেয়েছি। পরিবারের সবাই খুব পছন্দ করেছে, আবার অর্ডার করবো ইনশাআল্লাহ।',
  },
  {
    name: 'আব্দুল্লাহ আল মামুন',
    location: 'জিন্দাবাজার, সিলেট',
    rating: 5,
    comment: 'ক্যাশ অন ডেলিভারিতে হাতে পেয়ে যাচাই করে টাকা দিয়েছি। ঠিক যা ছবিতে দেখেছি, হুবহু তেমনই পেয়েছি।',
  },
];

export function ProductLandingPage({
  product,
  relatedProducts,
  settings,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onOrderSuccess,
  onTrackOrder,
  onSelectProduct,
  onBack,
}: ProductLandingPageProps) {
  const gallery = product.gallery && product.gallery.length > 0 ? product.gallery.slice(0, 5) : [product.image_url];
  const [activeImage, setActiveImage] = useState(gallery[0]);
  const [selectedVariant, setSelectedVariant] = useState(product.variants?.[0] || product.unit || 'স্ট্যান্ডার্ড');
  const [quantity, setQuantity] = useState(1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Embedded Sales Funnel Checkout Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [division, setDivision] = useState<string>('ঢাকা');
  const [district, setDistrict] = useState<string>('ঢাকা');
  const [address, setAddress] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('dhaka');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const funnelFormRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const imgs = product.gallery && product.gallery.length > 0 ? product.gallery.slice(0, 5) : [product.image_url];
    setActiveImage(imgs[0]);
    setSelectedVariant(product.variants?.[0] || product.unit || 'স্ট্যান্ডার্ড');
    setQuantity(1);
    setConfirmedOrder(null);
    setOrderError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product]);

  const benefits = product.benefits && product.benefits.length > 0 ? product.benefits : DEFAULT_BENEFITS;
  const faqs = product.faqs && product.faqs.length > 0 ? product.faqs : DEFAULT_FAQS;

  const hasDiscount = product.compare_price !== null && product.compare_price > product.price;
  const savings = hasDiscount ? (product.compare_price || 0) - product.price : 0;
  const discountPct = hasDiscount
    ? Math.round((((product.compare_price || 0) - product.price) / (product.compare_price || 1)) * 100)
    : 0;

  const subtotal = product.price * quantity;
  const dhakaFee = Number(settings.dhaka_delivery_fee || 60);
  const outsideFee = Number(settings.outside_delivery_fee || 120);
  const freeMin = Number(settings.free_delivery_min || 2500);
  const deliveryFee = subtotal >= freeMin ? 0 : deliveryZone === 'dhaka' ? dhakaFee : outsideFee;
  const totalPayable = subtotal + deliveryFee;

  function handleDivisionChange(nextDiv: string) {
    setDivision(nextDiv);
    const list = BD_DISTRICTS_BY_DIVISION[nextDiv] || [nextDiv];
    setDistrict(list[0]);
    setDeliveryZone(list[0] === 'ঢাকা' ? 'dhaka' : 'outside');
  }

  function handleDistrictChange(nextDist: string) {
    setDistrict(nextDist);
    setDeliveryZone(nextDist === 'ঢাকা' ? 'dhaka' : 'outside');
  }

  function scrollToFunnelOrder() {
    funnelFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleFunnelOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    setOrderError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          division,
          district,
          address,
          delivery_zone: deliveryZone,
          payment_method: paymentMethod,
          payment_trx_id: paymentTrxId,
          notes,
          items: [
            {
              product_id: product.id,
              variant: selectedVariant,
              quantity,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.error || 'অর্ডার জমা দেওয়া যায়নি।');
      } else {
        setConfirmedOrder(data.order);
        onOrderSuccess(data.order);
      }
    } catch {
      setOrderError('নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  const paymentLabels: Record<PaymentMethod, string> = {
    cod: 'ক্যাশ অন ডেলিভারি',
    bkash: 'বিকাশ',
    nagad: 'নগদ',
    rocket: 'রকেট',
  };

  return (
    <article className="pb-12 sm:pb-16">
      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[36px] inline-flex items-center gap-1.5 font-semibold text-stone-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            সব গ্রোসারি পণ্যে ফিরে যান
          </button>
          <div className="hidden sm:flex items-center gap-2 text-stone-500 min-w-0">
            <span className="shrink-0">{product.category_name || 'গ্রোসারি'}</span>
            <span aria-hidden="true">/</span>
            <span className="text-slate-900 font-medium truncate max-w-[260px]">
              {product.name_bn || product.name}
            </span>
          </div>
        </div>
      </div>

      {/* FUNNEL STAGE 1: Above-the-Fold Hero Showcase + Purchase Module */}
      <section className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12">
          {/* Left: Up to 5-Image Interactive Gallery */}
          <div className="lg:col-span-6 space-y-3">
            <div className="relative aspect-[4/3] w-full rounded-xl bg-[#F4F2EE] border border-stone-200 overflow-hidden">
              <ResilientImage
                src={activeImage}
                alt={product.name_bn || product.name}
                priority
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => onToggleWishlist(product)}
                aria-label={isWishlisted ? 'উইশলিস্ট থেকে সরান' : 'উইশলিস্টে যোগ করুন'}
                className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full bg-white/95 border border-stone-200 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isWishlisted ? 'fill-rose-600 text-rose-600' : 'text-stone-700'
                  }`}
                />
              </button>
            </div>

            {gallery.length > 1 && (
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImage(imgUrl)}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 bg-[#F4F2EE] cursor-pointer transition-all ${
                      activeImage === imgUrl
                        ? 'border-[#EA580C]'
                        : 'border-stone-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ResilientImage
                      src={imgUrl}
                      alt={`${product.name_bn || product.name} ছবি ${toBanglaNum(idx + 1)}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Conversion Copy + Purchase Controls */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span className="font-semibold text-[#C2410C]">{product.category_name || 'খাঁটি গ্রোসারি'}</span>
                <span aria-hidden="true">·</span>
                <span className={product.stock > 0 ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                  {product.stock > 0
                    ? `স্টকে আছে (মাত্র ${toBanglaNum(product.stock)}টি বাকি)`
                    : 'স্টক শেষ'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> ৪.৯/৫ (যাচাইকৃত ক্রেতা)
                </span>
              </div>

              <h1
                className="mt-2.5 text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {product.name_bn || product.name}
              </h1>

              <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-stone-600 leading-relaxed">
                {product.short_desc}
              </p>

              {/* Price & Savings Hook */}
              <div className="mt-4 sm:mt-5 p-3.5 sm:p-4 rounded-xl bg-[#FAF9F7] border border-stone-200 flex flex-wrap items-baseline justify-between gap-2 sm:gap-3">
                <div className="flex items-baseline gap-2.5 sm:gap-3">
                  <span className="text-2xl sm:text-4xl font-extrabold text-slate-900 tabular-nums">
                    {formatBDT(product.price)}
                  </span>
                  {hasDiscount && (
                    <span className="text-base sm:text-lg text-stone-400 line-through tabular-nums">
                      {formatBDT(product.compare_price)}
                    </span>
                  )}
                </div>
                {hasDiscount && (
                  <span className="text-xs font-bold text-[#C2410C]">
                    আজকের অফারে সাশ্রয় {formatBDT(savings)} ({toBanglaNum(discountPct)}% ছাড়)
                  </span>
                )}
              </div>

              {/* Variants */}
              {product.variants && product.variants.length > 0 && (
                <div className="mt-5 sm:mt-6">
                  <label className="block text-xs font-bold text-stone-700 mb-2">
                    প্যাক সাইজ / পরিমাণ নির্বাচন করুন
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const active = selectedVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`min-h-[40px] px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#0F172A] text-white border-[#0F172A]'
                              : 'bg-white text-stone-700 border-stone-300 hover:border-slate-900'
                          }`}
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div className="mt-5 flex items-center gap-4">
                <span className="text-xs font-bold text-stone-700">পরিমাণ:</span>
                <div className="inline-flex items-center border border-stone-300 rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="পরিমাণ কমান"
                    className="w-10 h-10 flex items-center justify-center text-stone-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center text-sm font-bold tabular-nums text-slate-900">
                    {toBanglaNum(quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    aria-label="পরিমাণ বাড়ান"
                    className="w-10 h-10 flex items-center justify-center text-stone-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Primary Funnel CTAs */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={scrollToFunnelOrder}
                  className="w-full min-h-[46px] py-3.5 px-4 rounded-lg bg-[#EA580C] text-white font-bold text-xs sm:text-sm hover:bg-[#C2410C] disabled:opacity-40 transition-colors cursor-pointer text-center"
                >
                  এখনই অর্ডার করুন — ক্যাশ অন ডেলিভারি
                </button>
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => onAddToCart(product, selectedVariant, quantity)}
                  className="w-full min-h-[46px] py-3.5 px-4 rounded-lg border border-[#0F172A] text-[#0F172A] font-bold text-xs sm:text-sm hover:bg-stone-100 disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  ব্যাগে যোগ করুন
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-stone-200 text-[11px] sm:text-xs text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  ১০০% খাঁটি পণ্য
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#EA580C] shrink-0" />
                  হাতে পেয়ে পেমেন্ট
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-slate-700 shrink-0" />
                  ৬৪ জেলায় ডেলিভারি
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4 text-slate-700 shrink-0" />
                  ৭ দিনের রিটার্ন সুবিধা
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FUNNEL STAGE 2: Why Choose Us & Detailed Description */}
      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-5 sm:p-8 space-y-4 sm:space-y-5">
            <h2 className="text-lg sm:text-2xl font-bold text-slate-900">
              কেন পণ্য সামগ্রীর {product.name_bn || product.name} আপনার পরিবারের জন্য সেরা?
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-stone-600">
              {product.description || product.short_desc}
            </p>
            <ul className="space-y-3 pt-2">
              {benefits.map((b, idx) => (
                <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-slate-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: Quality Comparison Table + Specifications */}
          <div className="lg:col-span-5 space-y-5 sm:space-y-6">
            <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-slate-900 mb-3 sm:mb-4">পণ্যের গুণগত মান ও বিবরণ</h3>
              <dl className="divide-y divide-stone-200 text-xs sm:text-sm">
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-stone-500 shrink-0">পণ্য কোড (SKU)</dt>
                  <dd className="font-mono text-xs text-slate-900 text-right break-all">{product.sku}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-stone-500 shrink-0">প্যাক / ওজন</dt>
                  <dd className="font-semibold text-slate-900 text-right">{product.unit}</dd>
                </div>
                {(product.specs || []).map((spec, idx) => (
                  <div key={idx} className="py-2.5 flex justify-between gap-3">
                    <dt className="text-stone-500">{spec.label}</dt>
                    <dd className="font-semibold text-slate-900 text-right">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="bg-[#0F172A] text-white rounded-xl p-5 sm:p-6 space-y-3">
              <h3 className="text-base font-bold">সাধারণ খোলা বাজার বনাম পণ্য সামগ্রী</h3>
              <div className="text-xs space-y-2 text-stone-300">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-3 py-1.5 border-b border-slate-800">
                  <span className="text-stone-400 shrink-0">খোলা বাজার:</span>
                  <span className="sm:text-right">ধুলোবালি, ওজনে কম ও ভেজাল ঝুঁকি</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-3 py-1.5">
                  <span className="text-orange-400 font-semibold shrink-0">পণ্য সামগ্রী:</span>
                  <span className="text-white font-medium sm:text-right">ল্যাব-যাচাইকৃত, সিলড ও রিটার্ন গ্যারান্টি</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FUNNEL STAGE 3: Social Proof / Customer Reviews */}
      <section className="bg-white border-y border-stone-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-7">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">সন্তুষ্ট ক্রেতাদের অভিজ্ঞতা</h2>
            <p className="text-sm text-stone-600 mt-1">
              সারা বাংলাদেশ থেকে হাজারো পরিবার প্রতিদিনের বাজারের জন্য পণ্য সামগ্রীতে আস্থা রাখছেন।
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {VERIFIED_REVIEWS.map((rev, idx) => (
              <div key={idx} className="p-6 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-3">
                <div className="flex items-center gap-1 text-amber-500">
                  {Array.from({ length: rev.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-500" />
                  ))}
                </div>
                <p className="text-sm text-stone-700 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>
                <div className="pt-2 border-t border-stone-200 text-xs">
                  <div className="font-bold text-slate-900">{rev.name}</div>
                  <div className="text-stone-500">{rev.location} · যাচাইকৃত ক্রেতা</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FUNNEL STAGE 4: FAQ Accordion */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 text-center mb-6">
          সাধারণ প্রশ্নোত্তর
        </h2>
        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 text-sm font-bold text-slate-900 cursor-pointer"
                >
                  <span>{item.q}</span>
                  {isOpen ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-stone-600 leading-relaxed border-t border-stone-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* FUNNEL STAGE 5: Embedded Direct 1-Step Order Form */}
      <section ref={funnelFormRef} className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="bg-white border-2 border-[#EA580C]/40 rounded-xl sm:rounded-2xl shadow-lg overflow-hidden">
          <div className="bg-[#0F172A] text-white px-4 sm:px-8 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div>
              <h2 className="text-base sm:text-xl font-bold">অর্ডার করতে নিচের ফর্মটি পূরণ করুন</h2>
              <p className="text-xs text-stone-300 mt-0.5">
                কোনো অগ্রিম পেমেন্ট ছাড়াই মাত্র ১ মিনিটে অর্ডার কনফার্ম করুন।
              </p>
            </div>
            <span className="text-xs font-semibold text-orange-300 tabular-nums">
              সর্বমোট মূল্য: {formatBDT(totalPayable)}
            </span>
          </div>

          {confirmedOrder ? (
            <div className="p-6 sm:p-8 text-center max-w-xl mx-auto space-y-4">
              <Check className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                অভিনন্দন! আপনার অর্ডার কনফার্ম হয়েছে
              </h3>
              <p className="text-sm text-stone-600">
                অর্ডার নম্বর: <strong className="font-mono text-slate-900">{confirmedOrder.order_number}</strong> · মোট:{' '}
                <strong className="tabular-nums">{formatBDT(confirmedOrder.total)}</strong>
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onTrackOrder(confirmedOrder.order_number)}
                  className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-semibold cursor-pointer"
                >
                  অর্ডার ট্র্যাক করুন
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmedOrder(null)}
                  className="px-5 py-2.5 rounded-lg border border-stone-300 text-sm font-semibold cursor-pointer"
                >
                  আরেকটি অর্ডার করুন
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleFunnelOrderSubmit} className="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
              <div className="lg:col-span-7 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#EA580C]" />
                  আপনার ডেলিভারি তথ্য
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">আপনার নাম *</label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="আপনার পুরো নাম"
                      className="w-full px-3.5 py-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">মোবাইল নম্বর *</label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3.5 py-2.5 border border-stone-300 rounded-lg font-mono focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">বিভাগ *</label>
                    <select
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-stone-300 rounded-lg bg-white"
                    >
                      {BD_DIVISIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">জেলা *</label>
                    <select
                      value={district}
                      onChange={(e) => handleDistrictChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-stone-300 rounded-lg bg-white"
                    >
                      {(BD_DISTRICTS_BY_DIVISION[division] || [division]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">সম্পূর্ণ ঠিকানা *</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="বাসা/হোল্ডিং নং, রোড, এলাকা/থানা"
                      className="w-full px-3.5 py-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ডেলিভারি জোন</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDeliveryZone('dhaka')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                          deliveryZone === 'dhaka' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-stone-300'
                        }`}
                      >
                        ঢাকার ভেতরে ({subtotal >= freeMin ? 'ফ্রি' : formatBDT(dhakaFee)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryZone('outside')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                          deliveryZone === 'outside' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-stone-300'
                        }`}
                      >
                        ঢাকার বাইরে ({subtotal >= freeMin ? 'ফ্রি' : formatBDT(outsideFee)})
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#EA580C]" />
                      পেমেন্ট মাধ্যম
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['cod', 'bkash', 'nagad', 'rocket'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                            paymentMethod === m ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-stone-300'
                          }`}
                        >
                          {paymentLabels[m]}
                        </button>
                      ))}
                    </div>
                    {paymentMethod !== 'cod' && (
                      <div className="mt-2.5 p-3 rounded-lg bg-[#FAF9F7] border border-stone-200 space-y-2 text-xs">
                        <p>
                          <strong>{formatBDT(totalPayable)}</strong> টাকা {paymentLabels[paymentMethod]} নম্বরে পাঠান:{' '}
                          <span className="font-mono font-bold">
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
                          placeholder="ট্রানজেকশন আইডি (TrxID)"
                          className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="ডেলিভারি সংক্রান্ত কোনো নোট থাকলে লিখুন (ঐচ্ছিক)"
                      className="w-full px-3.5 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Right: Order Summary Box */}
              <div className="lg:col-span-5 bg-[#FAF9F7] border border-stone-200 rounded-xl p-5 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">আপনার অর্ডার সামারি</h3>
                  <div className="flex items-center gap-3 pb-4 border-b border-stone-200">
                    <div className="w-16 h-14 rounded-lg bg-white border border-stone-200 overflow-hidden shrink-0">
                      <ResilientImage
                        src={product.image_url}
                        alt={product.name_bn || product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 line-clamp-2">
                        {product.name_bn || product.name}
                      </div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        {selectedVariant} × {toBanglaNum(quantity)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between text-stone-600">
                      <span>পণ্যের দাম</span>
                      <span className="tabular-nums font-semibold">{formatBDT(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>ডেলিভারি চার্জ</span>
                      <span className="tabular-nums font-semibold">
                        {deliveryFee === 0 ? 'ফ্রি' : formatBDT(deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-stone-200">
                      <span>সর্বমোট</span>
                      <span className="tabular-nums text-[#C2410C]">{formatBDT(totalPayable)}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {orderError && <p className="text-xs text-rose-600 font-medium">{orderError}</p>}
                  <button
                    type="submit"
                    disabled={submitting || product.stock <= 0}
                    className="w-full py-3.5 px-4 rounded-lg bg-[#EA580C] text-white font-bold text-sm hover:bg-[#C2410C] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'অর্ডার কনফার্ম হচ্ছে...'
                      : `অর্ডার কনফার্ম করুন · ${formatBDT(totalPayable)}`}
                  </button>
                  <p className="text-[11px] text-stone-500 text-center">
                    অর্ডার করার পর আমাদের প্রতিনিধি ফোন করে নিশ্চিত করবেন।
                  </p>
                </div>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Related Grocery Products */}
      {relatedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-8 sm:pt-10">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-4 sm:mb-6">আপনার আরও পছন্দ হতে পারে</h2>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            {relatedProducts.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="group text-left bg-white border border-stone-200 rounded-xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F4F2EE] overflow-hidden">
                  <ResilientImage
                    src={item.image_url}
                    alt={item.name_bn || item.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <div className="text-xs text-stone-500">{item.category_name}</div>
                  <div className="text-sm font-bold text-slate-900 mt-1 line-clamp-1">
                    {item.name_bn || item.name}
                  </div>
                  <div className="text-sm font-bold text-[#EA580C] tabular-nums mt-1.5">
                    {formatBDT(item.price)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
