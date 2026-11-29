import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ProductLandingPage } from './components/ProductLandingPage';
import { ResilientImage } from './components/ResilientImage';
import { TrackOrderView } from './components/TrackOrderView';
import { WishlistView } from './components/WishlistView';
import { Banner, CartItem, Category, Order, Product, StoreSettings } from './types';
import { formatBDT, toBanglaNum } from './utils/format';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((mod) => ({ default: mod.AdminPanel }))
);

type AppView = 'storefront' | 'product' | 'wishlist' | 'track' | 'admin';
type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

const CART_STORAGE_KEY = 'ponno_samoggri_cart_v1';
const WISHLIST_STORAGE_KEY = 'wishlist';

export default function App() {
  const [view, setView] = useState<AppView>(() =>
    window.location.hash.startsWith('#/admin') ? 'admin' : 'storefront'
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [settings, setSettings] = useState<Partial<StoreSettings>>({});
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);

  // Storefront filters
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBarOpen, setSearchBarOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active Product Landing Page & Drawers
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackInitialQuery, setTrackInitialQuery] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Persistent Cart & Persistent Wishlist ('wishlist' key in localStorage)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Product[]) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount_amount: number } | null>(null);

  const catalogRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const bannerTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  // Listen strictly to /#/admin hash route (no admin links anywhere in UI)
  useEffect(() => {
    function syncHashRoute() {
      const hash = window.location.hash;
      if (hash.startsWith('#/admin')) {
        setView('admin');
      } else if (hash === '#/wishlist') {
        setView('wishlist');
      } else if (hash === '#/track') {
        setView('track');
      } else if (hash.startsWith('#/product/')) {
        const slug = hash.replace('#/product/', '');
        const found = products.find((p) => p.slug === slug);
        if (found) {
          setActiveProduct(found);
          setView('product');
        }
      } else if (view === 'admin') {
        setView('storefront');
      }
    }
    window.addEventListener('hashchange', syncHashRoute);
    return () => window.removeEventListener('hashchange', syncHashRoute);
  }, [products, view]);

  const fetchStorefront = useCallback(async () => {
    try {
      setLoadError('');
      const res = await fetch('/api/storefront');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'স্টোরফ্রন্ট লোড করা যায়নি');
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setBanners((data.banners || []).slice(0, 5));
      setSettings(data.settings || {});

      // Handle initial #/product/<slug> deep link
      const hash = window.location.hash;
      if (hash.startsWith('#/product/')) {
        const slug = hash.replace('#/product/', '');
        const found = (data.products || []).find((p: Product) => p.slug === slug);
        if (found) {
          setActiveProduct(found);
          setView('product');
        }
      }
    } catch (err: any) {
      setLoadError(err.message || 'পণ্য তালিকা লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
  }, [fetchStorefront]);

  // Auto-rotate up to 5 banners smoothly every 7s
  useEffect(() => {
    if (banners.length <= 1 || view !== 'storefront') return;
    const timer = setInterval(() => {
      setActiveBannerIdx((idx) => (idx + 1) % banners.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [banners.length, view]);

  // Lock page scroll and allow Escape to close the mobile menu
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  function handleBannerTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    bannerTouchStartX.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleBannerTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (bannerTouchStartX.current === null || banners.length <= 1) return;
    const deltaX = (event.changedTouches[0]?.clientX ?? bannerTouchStartX.current) - bannerTouchStartX.current;
    bannerTouchStartX.current = null;
    if (Math.abs(deltaX) < 45) return;
    setActiveBannerIdx((idx) =>
      deltaX < 0 ? (idx + 1) % banners.length : (idx - 1 + banners.length) % banners.length
    );
  }

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.category_slug === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.name_bn.toLowerCase().includes(q) ||
          (p.category_name || '').toLowerCase().includes(q) ||
          p.short_desc.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'newest') list.sort((a, b) => b.id - a.id);
    else list.sort((a, b) => b.is_featured - a.is_featured || a.id - b.id);
    return list;
  }, [products, selectedCategory, searchQuery, sortBy]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const wishlistIds = useMemo(() => new Set(wishlist.map((p) => p.id)), [wishlist]);

  function showBriefToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  }

  function toggleWishlist(product: Product) {
    setWishlist((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        showBriefToast(`"${product.name_bn || product.name}" উইশলিস্ট থেকে সরানো হয়েছে`);
        return prev.filter((p) => p.id !== product.id);
      }
      showBriefToast(`"${product.name_bn || product.name}" উইশলিস্টে সেভ করা হয়েছে`);
      return [product, ...prev];
    });
  }

  function openProductLandingPage(product: Product) {
    setActiveProduct(product);
    setView('product');
    window.location.hash = `#/product/${product.slug}`;
  }

  function navigateTo(nextView: AppView) {
    setView(nextView);
    setMobileMenuOpen(false);
    if (nextView === 'storefront') window.location.hash = '';
    else if (nextView === 'wishlist') window.location.hash = '#/wishlist';
    else if (nextView === 'track') window.location.hash = '#/track';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function addToCart(product: Product, variant: string, quantity = 1, openDrawer = false) {
    const chosenVariant = variant || product.variants?.[0] || product.unit || 'স্ট্যান্ডার্ড';
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant === chosenVariant);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(Math.max(1, product.stock), next[idx].quantity + quantity),
        };
        return next;
      }
      return [...prev, { product, variant: chosenVariant, quantity }];
    });

    if (openDrawer) {
      setCartOpen(true);
    } else {
      showBriefToast(`${product.name_bn || product.name} ব্যাগে যোগ হয়েছে`);
    }
  }

  function updateCartQty(productId: number, variant: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId && item.variant === variant) {
            const nextQty = item.quantity + delta;
            if (nextQty <= 0) return null;
            return { ...item, quantity: Math.min(Math.max(1, item.product.stock), nextQty) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  }

  function removeCartItem(productId: number, variant: string) {
    setCart((prev) => prev.filter((item) => !(item.product.id === productId && item.variant === variant)));
  }

  function handleOrderSuccess(_order: Order) {
    setCart([]);
    setAppliedCoupon(null);
    fetchStorefront();
  }

  function scrollToCatalog(categorySlug = 'all') {
    setView('storefront');
    window.location.hash = '';
    setSelectedCategory(categorySlug);
    setTimeout(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  // Admin Console (Accessible ONLY via /#/admin)
  if (view === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center text-sm text-stone-600">
            অ্যাডমিন প্যানেল লোড হচ্ছে...
          </div>
        }
      >
        <AdminPanel
          onBackToStore={() => navigateTo('storefront')}
          onDataChanged={fetchStorefront}
        />
      </Suspense>
    );
  }

  const activeBanner = banners[activeBannerIdx % Math.max(1, banners.length)];
  const showAnnouncement = !announcementDismissed && settings.announcement_active === '1' && settings.announcement_text;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#0F172A]">
      {/* Slim Dismissible Top Announcement Bar */}
      {showAnnouncement && (
        <div className="hidden sm:flex items-center justify-center relative bg-[#0F172A] text-stone-100 h-8 px-10 text-xs">
          <span className="truncate font-medium">{settings.announcement_text}</span>
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="নোটিশ বন্ধ করুন"
            className="absolute right-3 p-1 text-stone-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Navigation Bar — Strict 3-Zone Contract (NO Admin links anywhere) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-stone-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto h-14 sm:h-16 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          {/* Zone 1: Brand Logo */}
          <button
            type="button"
            onClick={() => navigateTo('storefront')}
            className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#EA580C] rounded"
          >
            <img
              src="/assets/aistudio/file_0000000068288211b9306f09d5eb737e_a52e2c3a.png"
              alt={settings.store_name_bn || 'পণ্য সামগ্রী'}
              className="h-8 sm:h-10 md:h-11 w-auto object-contain"
            />
          </button>

          {/* Zone 2: 4 Single-Line Bangla Nav Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium text-stone-600">
            <button
              type="button"
              onClick={() => scrollToCatalog('all')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'storefront' && selectedCategory === 'all' ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              সকল পণ্য
            </button>
            <button
              type="button"
              onClick={() => scrollToCatalog(categories[0]?.slug || 'all')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ক্যাটাগরি
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wishlist')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                view === 'wishlist' ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              <span>উইশলিস্ট</span>
              {wishlist.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#EA580C]">
                  ({toBanglaNum(wishlist.length)})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('track')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'track' ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              অর্ডার ট্র্যাক
            </button>
          </nav>

          {/* Zone 3: Search + Primary Bag Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (view !== 'storefront') setView('storefront');
                setSearchBarOpen((prev) => !prev);
                setTimeout(() => searchInputRef.current?.focus(), 80);
              }}
              aria-label="পণ্য খুঁজুন"
              aria-expanded={searchBarOpen}
              aria-controls="quick-search"
              className="w-11 h-11 flex items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="h-11 px-3 sm:px-4 rounded-lg bg-[#0F172A] text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>ব্যাগ</span>
              <span className="font-mono tabular-nums text-orange-300">· {toBanglaNum(cartCount)}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
              className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-stone-200 text-stone-700 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu (No Admin Link) */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-x-0 bottom-0 top-[calc(3.5rem+env(safe-area-inset-top))] sm:top-[calc(4rem+env(safe-area-inset-top))] z-20 bg-[#0F172A]/45"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="মোবাইল মেনু"
            className="bg-white border-b border-stone-200 shadow-xl max-h-full overflow-y-auto overscroll-contain px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-1"
            onClick={(event) => event.stopPropagation()}
          >
            {showAnnouncement && (
              <div className="px-3 py-2.5 mb-2 rounded-lg bg-[#FAF9F7] border border-stone-200 text-xs leading-relaxed text-stone-700">
                {settings.announcement_text}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigateTo('storefront');
                setSearchBarOpen(true);
                setTimeout(() => searchInputRef.current?.focus(), 120);
              }}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-900 hover:bg-stone-100"
            >
              <span className="flex items-center gap-2.5">
                <Search className="w-4 h-4 text-stone-400" />
                পণ্য খুঁজুন
              </span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                scrollToCatalog('all');
              }}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-900 hover:bg-stone-100"
            >
              <span className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-stone-400" />
                সকল গ্রোসারি পণ্য
              </span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                scrollToCatalog(categories[0]?.slug || 'all');
              }}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-900 hover:bg-stone-100"
            >
              <span className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4 text-stone-400" />
                ক্যাটাগরি অনুযায়ী দেখুন
              </span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wishlist')}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-900 hover:bg-stone-100"
            >
              <span className="flex items-center gap-2.5">
                <Heart className="w-4 h-4 text-stone-400" />
                উইশলিস্ট
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="text-xs font-mono tabular-nums text-[#EA580C]">
                  {toBanglaNum(wishlist.length)}
                </span>
                <ChevronRight className="w-4 h-4 text-stone-300" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('track')}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-900 hover:bg-stone-100"
            >
              <span className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-stone-400" />
                অর্ডার ট্র্যাক করুন
              </span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
            </button>
            <div className="pt-3 mt-2 border-t border-stone-200 px-3 pb-1">
              <a
                href={`tel:${(settings.helpline_phone || '01700000000').replace(/[^\d+]/g, '')}`}
                className="flex min-h-[44px] items-center gap-2.5 text-xs font-medium text-stone-600 hover:text-slate-900"
              >
                <Wallet className="w-4 h-4 text-[#EA580C]" />
                হেল্পলাইন: {settings.helpline_phone || '০১৭০০-০০০০০০'}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Expandable Quick Search Bar */}
      {searchBarOpen && view === 'storefront' && (
        <div id="quick-search" className="bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 flex items-center gap-3">
            <Search className="w-4 h-4 text-stone-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value && catalogRef.current) {
                  catalogRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              placeholder="চিনিগুঁড়া চাল, সরিষার তেল, ঘি, মধু, ডাল, মসলা বা খেজুর খুঁজুন..."
              className="flex-1 min-w-0 min-h-[40px] text-sm bg-transparent focus:outline-none text-slate-900"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-stone-500 hover:text-slate-900 cursor-pointer"
              >
                মুছুন
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 bg-[#0F172A] text-white px-4 py-3 rounded-lg shadow-xl border border-slate-700 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="line-clamp-2 sm:truncate">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="text-orange-400 font-semibold hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            ব্যাগ দেখুন
          </button>
        </div>
      )}

      {/* Main Content Router */}
      <main className="flex-1">
        {view === 'product' && activeProduct ? (
          <ProductLandingPage
            product={activeProduct}
            relatedProducts={products.filter((p) => p.id !== activeProduct.id)}
            settings={settings}
            isWishlisted={wishlistIds.has(activeProduct.id)}
            onToggleWishlist={toggleWishlist}
            onAddToCart={(prod, variant, qty) => addToCart(prod, variant, qty, true)}
            onOrderSuccess={handleOrderSuccess}
            onTrackOrder={(orderNumber) => {
              setTrackInitialQuery(orderNumber);
              navigateTo('track');
            }}
            onSelectProduct={openProductLandingPage}
            onBack={() => navigateTo('storefront')}
          />
        ) : view === 'wishlist' ? (
          <WishlistView
            items={wishlist}
            onBack={() => navigateTo('storefront')}
            onOpenProduct={openProductLandingPage}
            onRemoveWishlist={toggleWishlist}
            onAddToCart={(p) => addToCart(p, p.variants?.[0] || p.unit, 1, true)}
          />
        ) : view === 'track' ? (
          <TrackOrderView
            initialQuery={trackInitialQuery}
            onBack={() => navigateTo('storefront')}
          />
        ) : (
          <>
            {/* SECTION 1: Unified Image + Text Hero Banner Carousel (Max 5 Banners) + 4-Column Trust Strip */}
            <section className="bg-white border-b border-stone-200">
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 lg:py-10">
                <div
                  className="relative rounded-xl sm:rounded-2xl overflow-hidden bg-[#0F172A] border border-stone-200 touch-pan-y"
                  onTouchStart={handleBannerTouchStart}
                  onTouchEnd={handleBannerTouchEnd}
                  aria-roledescription="ক্যারোসেল"
                >
                  {/* Banner Background Photo */}
                  <div className="absolute inset-0">
                    <ResilientImage
                      src={activeBanner?.image_url || '/src/assets/images/grocery_hero_bd_1794848710222.jpg'}
                      alt={activeBanner?.title_bn || 'পণ্য সামগ্রী গ্রোসারি'}
                      priority
                      className="w-full h-full object-cover object-center"
                    />
                    {/* Measured contrast scrim so Bangla text stays sharp over any banner image */}
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/95 via-[#0F172A]/80 to-[#0F172A]/45 md:bg-gradient-to-r md:from-[#0F172A]/95 md:via-[#0F172A]/75 md:to-[#0F172A]/20"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Text Content Overlaid Directly With Banner Image */}
                  <div className="relative z-10 min-h-[360px] sm:min-h-[430px] lg:min-h-[490px] p-5 sm:p-10 lg:p-14 flex flex-col justify-between gap-6">
                    <div className="max-w-2xl pt-2 sm:pt-4">
                      <span className="inline-block text-xs sm:text-sm font-semibold tracking-wide text-orange-300">
                        {activeBanner?.kicker_text || '৬৪ জেলায় ক্যাশ অন ডেলিভারি'}
                      </span>

                      <h1
                        className="mt-2.5 text-[clamp(1.6rem,3.6vw,3.15rem)] font-extrabold tracking-tight text-white leading-[1.2]"
                        style={{ textWrap: 'balance' }}
                      >
                        {activeBanner?.title_bn ||
                          activeBanner?.title ||
                          'খাঁটি গ্রোসারি ও নিত্যপ্রয়োজনীয় সব পণ্য এখন এক ঠিকানায়'}
                      </h1>

                      <p className="mt-3 sm:mt-4 text-sm sm:text-base lg:text-[17px] leading-relaxed text-stone-200 max-w-xl">
                        {activeBanner?.subtitle_bn ||
                          activeBanner?.subtitle ||
                          'দিনাজপুরের চিনিগুঁড়া চাল, কাঠের ঘানির সরিষার তেল, সিরাজগঞ্জের গাওয়া ঘি ও সুন্দরবনের মধু — সারা দেশের ৬৪ জেলায় দ্রুত হোম ডেলিভারি।'}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pt-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => scrollToCatalog(activeBanner?.cta_category || 'all')}
                          className="min-h-[44px] px-5 sm:px-6 py-3 rounded-lg bg-[#EA580C] text-white text-xs sm:text-sm font-semibold hover:bg-[#C2410C] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-sm"
                        >
                          <span>{activeBanner?.cta_text || 'সকল গ্রোসারি দেখুন'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateTo('track')}
                          className="min-h-[44px] px-4 sm:px-5 py-3 rounded-lg border border-white/35 bg-white/10 backdrop-blur-xs text-white text-xs sm:text-sm font-semibold hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          অর্ডার ট্র্যাক করুন
                        </button>
                      </div>

                      {banners.length > 1 && (
                        <div className="flex items-center gap-2.5 self-start sm:self-auto">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveBannerIdx((idx) => (idx - 1 + banners.length) % banners.length)
                            }
                            aria-label="আগের ব্যানার"
                            className="w-9 h-9 rounded-lg border border-white/30 bg-black/30 backdrop-blur-xs flex items-center justify-center text-white hover:bg-black/50 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <div className="flex items-center gap-1.5 px-1">
                            {banners.map((b, idx) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => setActiveBannerIdx(idx)}
                                aria-label={`ব্যানার ${idx + 1}`}
                                className={`h-2 rounded-full transition-all cursor-pointer ${
                                  idx === activeBannerIdx % banners.length
                                    ? 'w-6 bg-[#EA580C]'
                                    : 'w-2 bg-white/50 hover:bg-white/80'
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveBannerIdx((idx) => (idx + 1) % banners.length)}
                            aria-label="পরের ব্যানার"
                            className="w-9 h-9 rounded-lg border border-white/30 bg-black/30 backdrop-blur-xs flex items-center justify-center text-white hover:bg-black/50 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4-Column Trust & Promise Strip */}
                <div className="mt-7 sm:mt-10 pt-6 sm:pt-8 border-t border-stone-200 grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                  <div className="flex items-start gap-3">
                    <Truck className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">৬৪ জেলায় হোম ডেলিভারি</div>
                      <div className="text-[11px] sm:text-xs text-stone-500 mt-0.5">
                        ঢাকায় {formatBDT(settings.dhaka_delivery_fee || 60)} · সারা দেশে{' '}
                        {formatBDT(settings.outside_delivery_fee || 120)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Wallet className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">ক্যাশ অন ডেলিভারি</div>
                      <div className="text-[11px] sm:text-xs text-stone-500 mt-0.5">
                        হাতে পেয়ে যাচাই করে টাকা পরিশোধের সুবিধা
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">৭ দিনের সহজ রিটার্ন</div>
                      <div className="text-[11px] sm:text-xs text-stone-500 mt-0.5">
                        ভেজাল বা ক্ষতিগ্রস্ত পণ্যে তাৎক্ষণিক পরিবর্তন
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Package className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">সব ধরনের গ্রোসারি আইটেম</div>
                      <div className="text-[11px] sm:text-xs text-stone-500 mt-0.5">
                        চাল, ডাল, তেল, ঘি, মধু, মসলা ও নিত্যপণ্য
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: All-Types Grocery Catalog */}
            <section ref={catalogRef} className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-14 scroll-mt-16 sm:scroll-mt-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 sm:mb-6">
                <div>
                  <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
                    সব ধরনের গ্রোসারি ও নিত্যপণ্য
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 mt-1">
                    যেকোনো পণ্যে ক্লিক করে বিস্তারিত ল্যান্ডিং পেজ দেখুন অথবা সরাসরি ব্যাগে যোগ করুন।
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="পণ্য খুঁজুন..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="সাজান"
                    className="min-h-[42px] px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                  >
                    <option value="featured">জনপ্রিয় পণ্য</option>
                    <option value="price-asc">কম থেকে বেশি দাম</option>
                    <option value="price-desc">বেশি থেকে কম দাম</option>
                    <option value="newest">নতুন পণ্য</option>
                  </select>
                </div>
              </div>

              {/* Interactive Category Filter Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-6 sm:mb-8 border-b border-stone-200 -mx-3 px-3 sm:mx-0 sm:px-0">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white text-stone-700 border border-stone-200 hover:border-stone-400'
                  }`}
                >
                  সবগুলো ({toBanglaNum(products.length)})
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.slug)}
                      className={`min-h-[38px] px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-white text-stone-700 border border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {cat.name_bn || cat.name}
                    </button>
                  );
                })}
              </div>

              {loadError && (
                <div className="p-5 sm:p-6 bg-white border border-rose-200 rounded-xl text-sm text-rose-700">
                  {loadError}
                </div>
              )}

              {loading ? (
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                      <div className="aspect-[4/3] bg-stone-200 animate-pulse" />
                      <div className="p-3.5 sm:p-5 space-y-3">
                        <div className="h-3 w-20 bg-stone-200 rounded animate-pulse" />
                        <div className="h-5 w-3/4 bg-stone-200 rounded animate-pulse" />
                        <div className="h-4 w-1/3 bg-stone-200 rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-8 sm:p-12 text-center">
                  <Package className="w-10 h-10 text-stone-300 mx-auto mb-3 stroke-[1.5]" />
                  <h3 className="text-base font-bold text-slate-900">কোনো পণ্য পাওয়া যায়নি</h3>
                  <p className="text-xs text-stone-500 mt-1">
                    অন্য ক্যাটাগরি বেছে নিন অথবা সার্চ ফিল্টার মুছে আবার দেখুন।
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold cursor-pointer"
                  >
                    সব পণ্য দেখুন
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 lg:gap-8">
                  {filteredProducts.map((product) => {
                    const hasDiscount =
                      product.compare_price !== null && product.compare_price > product.price;
                    const wishlisted = wishlistIds.has(product.id);

                    return (
                      <article
                        key={product.id}
                        className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => openProductLandingPage(product)}
                              className="block w-full aspect-[4/3] bg-[#F4F2EE] overflow-hidden cursor-pointer text-left"
                            >
                              <ResilientImage
                                src={product.image_url}
                                alt={product.name_bn || product.name}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleWishlist(product);
                              }}
                              aria-label={wishlisted ? 'উইশলিস্ট থেকে সরান' : 'উইশলিস্টে যোগ করুন'}
                              className="absolute top-2 right-2 sm:top-3 sm:right-3 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 border border-stone-200 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  wishlisted ? 'fill-rose-600 text-rose-600' : 'text-stone-600'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="p-3 sm:p-5 pb-2 sm:pb-3">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-stone-500">
                              <span className="font-medium text-stone-600 truncate max-w-[120px] sm:max-w-none">
                                {product.category_name}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  product.stock > 0 ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'
                                }
                              >
                                {product.stock > 0 ? 'স্টকে আছে' : 'স্টক শেষ'}
                              </span>
                            </div>

                            <h3 className="mt-1 sm:mt-1.5 text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                              <button
                                type="button"
                                onClick={() => openProductLandingPage(product)}
                                className="text-left hover:text-[#EA580C] transition-colors cursor-pointer line-clamp-2"
                              >
                                {product.name_bn || product.name}
                              </button>
                            </h3>

                            <p className="hidden sm:line-clamp-1 mt-1 text-xs text-stone-500">
                              {product.short_desc}
                            </p>
                          </div>
                        </div>

                        <div className="px-3 sm:px-5 pb-3.5 sm:pb-5 pt-1.5 sm:pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
                            <span className="text-sm sm:text-[15px] font-bold text-slate-900 tabular-nums">
                              {formatBDT(product.price)}
                            </span>
                            {hasDiscount && (
                              <span className="text-[11px] sm:text-xs text-stone-400 line-through tabular-nums">
                                {formatBDT(product.compare_price)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() => addToCart(product, product.variants?.[0] || product.unit, 1)}
                            className="w-full sm:w-auto min-h-[42px] px-3 sm:px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-slate-900 hover:bg-[#0F172A] hover:text-white hover:border-[#0F172A] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            ব্যাগে নিন
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* SECTION 3: Bangladeshi Sourcing Story */}
            <section className="bg-white border-t border-stone-200">
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-10 sm:py-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
                  <div className="lg:col-span-6 space-y-3 sm:space-y-4">
                    <span className="text-xs font-semibold text-[#C2410C]">
                      বাংলাদেশের নিজস্ব খাঁটি গ্রোসারি বাজার
                    </span>
                    <h2
                      className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900"
                      style={{ textWrap: 'balance' }}
                    >
                      সরাসরি কৃষক ও উৎস থেকে বাছাইকৃত খাঁটি খাদ্যপণ্য আপনার ঘরের দরজায়
                    </h2>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-stone-600">
                      পণ্য সামগ্রী সরাসরি দিনাজপুরের চালকল, পাবনা-সিরাজগঞ্জের ঘানি ও গোয়াল, সাতক্ষীরার সুন্দরবনের মৌয়াল এবং শ্রীমঙ্গলের চা বাগান থেকে খাঁটি পণ্য সংগ্রহ করে সারা দেশে পৌঁছে দেয়।
                    </p>
                  </div>

                  <div className="lg:col-span-6 grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200">
                      <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">৬৪</div>
                      <div className="text-xs text-stone-600 mt-1">টি জেলায় হোম ডেলিভারি</div>
                    </div>
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200">
                      <div className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">২৪–৪৮ ঘণ্টা</div>
                      <div className="text-xs text-stone-600 mt-1">ঢাকা মেট্রো দ্রুত ডেলিভারি</div>
                    </div>
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200">
                      <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">১০০%</div>
                      <div className="text-xs text-stone-600 mt-1">ভেজালমুক্ত খাঁটি পণ্যের নিশ্চয়তা</div>
                    </div>
                    <div className="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200">
                      <div className="text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                        {formatBDT(settings.free_delivery_min || 2500)}+
                      </div>
                      <div className="text-xs text-stone-600 mt-1">অর্ডারে ফ্রি ডেলিভারি সুবিধা</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean Bangla Footer (ZERO Admin references or links) */}
      <footer className="bg-[#0F172A] text-stone-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-8">
          <div className="sm:col-span-2 md:col-span-5 space-y-3">
            <img
              src="/assets/aistudio/file_0000000068288211b9306f09d5eb737e_a52e2c3a.png"
              alt={settings.store_name_bn || 'পণ্য সামগ্রী'}
              className="h-10 sm:h-11 w-auto object-contain"
            />
            <p className="text-xs text-stone-400 leading-relaxed max-w-sm">
              {settings.tagline || 'বাংলাদেশের বিশ্বস্ত অনলাইন গ্রোসারি বাজার'} —{' '}
              {settings.office_address || 'লেভেল ৫, কারওয়ান বাজার, ঢাকা ১২১৫'}
            </p>
            <p className="text-xs font-mono text-stone-400 break-words">
              হেল্পলাইন: {settings.helpline_phone || '০১৭০০-০০০০০০'} ·{' '}
              {settings.support_email || 'support@ponnosamoggri.com'}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs">
            <div className="font-semibold text-white mb-2">প্রয়োজনীয় লিংক</div>
            <button
              type="button"
              onClick={() => scrollToCatalog('all')}
              className="flex min-h-[36px] w-full items-center py-1 text-stone-400 hover:text-white cursor-pointer"
            >
              সকল গ্রোসারি পণ্য
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wishlist')}
              className="flex min-h-[36px] w-full items-center py-1 text-stone-400 hover:text-white cursor-pointer"
            >
              পছন্দের তালিকা (উইশলিস্ট)
            </button>
            <button
              type="button"
              onClick={() => navigateTo('track')}
              className="flex min-h-[36px] w-full items-center py-1 text-stone-400 hover:text-white cursor-pointer"
            >
              অর্ডার ট্র্যাক করুন
            </button>
          </div>

          <div className="md:col-span-4 space-y-2 text-xs">
            <div className="font-semibold text-white mb-2">পেমেন্ট ও ডেলিভারি সুবিধা</div>
            <p className="text-stone-400 leading-relaxed">
              সারা বাংলাদেশের ৬৪ জেলায় ক্যাশ অন ডেলিভারি, বিকাশ, নগদ ও রকেট পেমেন্ট সুবিধা।
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500 text-center sm:text-left">
          <span>
            &copy; {toBanglaNum(new Date().getFullYear())} {settings.store_name_bn || 'পণ্য সামগ্রী'}। সর্বস্বত্ব সংরক্ষিত।
          </span>
          <span>বাংলাদেশের মানুষের জন্য খাঁটি পণ্যের বিশ্বস্ত ঠিকানা</span>
        </div>
      </footer>

      {/* Shopping Bag Drawer & Checkout Modal */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        settings={settings}
        appliedCoupon={appliedCoupon}
        onApplyCoupon={setAppliedCoupon}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeCartItem}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        settings={settings}
        appliedCoupon={appliedCoupon}
        onClose={() => setCheckoutOpen(false)}
        onOrderSuccess={handleOrderSuccess}
        onTrackOrder={(orderNumber) => {
          setTrackInitialQuery(orderNumber);
          navigateTo('track');
        }}
      />
    </div>
  );
}
