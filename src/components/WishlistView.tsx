import { ArrowLeft, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Product } from '../types';
import { formatBDT, toBanglaNum } from '../utils/format';
import { ResilientImage } from './ResilientImage';

interface WishlistViewProps {
  items: Product[];
  onBack: () => void;
  onOpenProduct: (product: Product) => void;
  onRemoveWishlist: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function WishlistView({
  items,
  onBack,
  onOpenProduct,
  onRemoveWishlist,
  onAddToCart,
}: WishlistViewProps) {
  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-14">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[40px] inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-stone-600 hover:text-slate-900 mb-4 sm:mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        সব গ্রোসারি পণ্যে ফিরে যান
      </button>

      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4 pb-5 sm:pb-6 border-b border-stone-200 mb-6 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
            আপনার পছন্দের তালিকা (উইশলিস্ট)
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 mt-1">
            পছন্দের পণ্যগুলো এখানে সংরক্ষিত আছে — যেকোনো সময় ব্যাগে যোগ করে অর্ডার করতে পারবেন।
          </p>
        </div>
        <span className="text-xs sm:text-sm font-semibold text-stone-600 tabular-nums">
          মোট সংরক্ষিত: {toBanglaNum(items.length)}টি পণ্য
        </span>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-8 sm:p-12 text-center max-w-xl mx-auto">
          <Heart className="w-10 h-10 text-stone-300 mx-auto mb-3 stroke-[1.5]" />
          <h2 className="text-base font-bold text-slate-900">আপনার উইশলিস্ট এখনও খালি</h2>
          <p className="text-xs text-stone-500 mt-1.5">
            যেকোনো পণ্যের ওপর থাকা হার্ট (♥) আইকনে ক্লিক করলে সেটি এখানে সেভ হয়ে থাকবে।
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C] cursor-pointer"
          >
            পণ্য ব্রাউজ করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
          {items.map((product) => {
            const hasDiscount = product.compare_price !== null && product.compare_price > product.price;
            return (
              <article
                key={product.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => onOpenProduct(product)}
                      className="block w-full aspect-[4/3] bg-[#F4F2EE] overflow-hidden cursor-pointer text-left"
                    >
                      <ResilientImage
                        src={product.image_url}
                        alt={product.name_bn || product.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveWishlist(product)}
                      aria-label="উইশলিস্ট থেকে সরান"
                      className="absolute top-2 right-2 sm:top-3 sm:right-3 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 border border-stone-200 flex items-center justify-center text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-3 sm:p-5 pb-2 sm:pb-3">
                    <div className="text-[11px] sm:text-xs text-stone-500">
                      <span>{product.category_name || 'গ্রোসারি'}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className={product.stock > 0 ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                        {product.stock > 0 ? 'স্টকে আছে' : 'স্টক শেষ'}
                      </span>
                    </div>

                    <h3 className="mt-1 sm:mt-1.5 text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product)}
                        className="text-left hover:text-[#EA580C] transition-colors cursor-pointer line-clamp-2"
                      >
                        {product.name_bn || product.name}
                      </button>
                    </h3>

                    <div className="mt-2 flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                      <span className="text-sm sm:text-[15px] font-bold text-slate-900 tabular-nums">
                        {formatBDT(product.price)}
                      </span>
                      {hasDiscount && (
                        <span className="text-[11px] sm:text-xs text-stone-400 line-through tabular-nums">
                          {formatBDT(product.compare_price)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-3 sm:px-5 pb-3.5 sm:pb-5 pt-1.5 sm:pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => onAddToCart(product)}
                    className="flex-1 min-h-[38px] py-2 px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    ব্যাগে যোগ করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product)}
                    className="min-h-[38px] py-2 px-3 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                  >
                    বিস্তারিত
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
