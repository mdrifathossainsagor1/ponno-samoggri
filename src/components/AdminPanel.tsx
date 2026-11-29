import {
  ArrowLeft,
  BarChart3,
  Check,
  Database,
  Download,
  Edit3,
  FolderTree,
  Image as ImageIcon,
  Lock,
  LogOut,
  Menu,
  Package,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingCart,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  AdminStats,
  Banner,
  Category,
  Coupon,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '../types';
import { compressImageFile, formatBDT, ORDER_STATUS_META, toBanglaNum } from '../utils/format';
import { ResilientImage } from './ResilientImage';

interface AdminPanelProps {
  onBackToStore: () => void;
  onDataChanged: () => void;
}

type AdminTab = 'overview' | 'products' | 'categories' | 'orders' | 'banners' | 'coupons' | 'settings';

const TOKEN_STORAGE_KEY = 'ponno_admin_token';

export function AdminPanel({ onBackToStore, onDataChanged }: AdminPanelProps) {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem(TOKEN_STORAGE_KEY) || '');
  const [email, setEmail] = useState('admin@ponnosamoggri.com');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [newAdminPassword, setNewAdminPassword] = useState('');

  // Product modal state (strict max 5 images)
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [productGallery, setProductGallery] = useState<string[]>([]);
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [productVariantsStr, setProductVariantsStr] = useState('');
  const [productSpecsStr, setProductSpecsStr] = useState('');
  const [productBenefitsStr, setProductBenefitsStr] = useState('');
  const [productFaqsStr, setProductFaqsStr] = useState('');

  // Category modal
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);

  // Order filter & invoice
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  // Banner modal (strict max 5 banners)
  const [editingBanner, setEditingBanner] = useState<Partial<Banner> | null>(null);

  // Coupon form
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: 10,
    min_order: 1000,
    max_uses: 500,
  });

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      if (res.status === 401) {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken('');
        throw new Error('সেশন শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।');
      }
      return res;
    },
    [token]
  );

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/overview');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ডাটা লোড করা যায়নি');
      setStats(data.stats);
      setProducts(data.products || []);
      setCategories(data.categories || []);
      setOrders(data.orders || []);
      setBanners(data.banners || []);
      setCoupons(data.coupons || []);
      setSettingsForm(data.settings || {});
    } catch (err: any) {
      showToast(err.message || 'অ্যাডমিন ডাটা লোড ব্যর্থ হয়েছে', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, authFetch, showToast]);

  useEffect(() => {
    if (token) loadOverview();
  }, [token, loadOverview]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে');
      } else {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        setToken(data.token);
      }
    } catch {
      setLoginError('সার্ভারের সাথে সংযোগ করা যাচ্ছে না।');
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken('');
  }

  // Product Handlers
  function openNewProduct() {
    setEditingProduct({
      name: '',
      name_bn: '',
      category_id: categories[0]?.id || 1,
      price: 0,
      compare_price: null,
      stock: 25,
      sku: `PS-GRC-${Math.floor(100 + Math.random() * 899)}`,
      unit: '১ কেজি প্যাক',
      short_desc: '',
      description: '',
      is_featured: 0,
      is_active: 1,
    });
    setProductGallery(['/src/assets/images/grocery_hero_bd_1794848710222.jpg']);
    setNewGalleryUrl('');
    setProductVariantsStr('১ কেজি প্যাক, ২ কেজি প্যাক');
    setProductSpecsStr('উৎস: বাংলাদেশ\nমান: ১০০% খাঁটি');
    setProductBenefitsStr(
      'সরাসরি উৎস থেকে সংগৃহীত খাঁটি পণ্য\nকোনো কৃত্রিম রঙ বা প্রিজারভেটিভ নেই'
    );
    setProductFaqsStr(
      'কতদিনে ডেলিভারি পাবো? | ঢাকায় ২৪-৪৮ ঘণ্টা এবং সারা দেশে ২-৪ দিনে ডেলিভারি পাবেন।'
    );
  }

  function openEditProduct(p: Product) {
    setEditingProduct({ ...p });
    const imgs = p.gallery && p.gallery.length > 0 ? p.gallery.slice(0, 5) : p.image_url ? [p.image_url] : [];
    setProductGallery(imgs);
    setNewGalleryUrl('');
    setProductVariantsStr((p.variants || []).join(', '));
    setProductSpecsStr((p.specs || []).map((s) => `${s.label}: ${s.value}`).join('\n'));
    setProductBenefitsStr((p.benefits || []).join('\n'));
    setProductFaqsStr((p.faqs || []).map((f) => `${f.q} | ${f.a}`).join('\n'));
  }

  function addGalleryImage(url: string) {
    const clean = url.trim();
    if (!clean) return;
    if (productGallery.length >= 5) {
      showToast('একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।', 'error');
      return;
    }
    setProductGallery((prev) => [...prev, clean]);
    setNewGalleryUrl('');
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    if (productGallery.length === 0) {
      showToast('কমপক্ষে ১টি পণ্যের ছবি যোগ করুন (সর্বোচ্চ ৫টি)।', 'error');
      return;
    }
    if (productGallery.length > 5) {
      showToast('একটি পণ্যে সর্বোচ্চ ৫টি ছবি যোগ করা যাবে।', 'error');
      return;
    }

    const variants = productVariantsStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const specs = productSpecsStr
      .split('\n')
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx === -1) return null;
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      })
      .filter(Boolean);
    const benefits = productBenefitsStr
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const faqs = productFaqsStr
      .split('\n')
      .map((line) => {
        const idx = line.indexOf('|');
        if (idx === -1) return null;
        return { q: line.slice(0, idx).trim(), a: line.slice(idx + 1).trim() };
      })
      .filter(Boolean);

    const payload = {
      ...editingProduct,
      name_bn: editingProduct.name_bn || editingProduct.name,
      image_url: productGallery[0],
      gallery: productGallery.slice(0, 5),
      variants,
      specs,
      benefits,
      faqs,
    };

    try {
      const isEdit = Boolean(editingProduct.id);
      const res = await authFetch(
        isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'পণ্য সেভ করা যায়নি');
      setEditingProduct(null);
      showToast(isEdit ? 'পণ্য আপডেট হয়েছে।' : 'নতুন পণ্য প্রকাশিত হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteProduct(id: number) {
    try {
      const res = await authFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('ডিলিট করা যায়নি');
      showToast('পণ্য মুছে ফেলা হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleQuickToggleProduct(p: Product, field: 'is_active' | 'is_featured') {
    try {
      const res = await authFetch(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: p[field] === 1 ? 0 : 1 }),
      });
      if (!res.ok) throw new Error('আপডেট ব্যর্থ হয়েছে');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  // Category Handlers
  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCategory) return;
    try {
      const isEdit = Boolean(editingCategory.id);
      const res = await authFetch(
        isEdit ? `/api/admin/categories/${editingCategory.id}` : '/api/admin/categories',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...editingCategory,
            name_bn: editingCategory.name_bn || editingCategory.name,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ক্যাটাগরি সেভ করা যায়নি');
      setEditingCategory(null);
      showToast(isEdit ? 'ক্যাটাগরি আপডেট হয়েছে।' : 'নতুন ক্যাটাগরি তৈরি হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteCategory(id: number) {
    try {
      const res = await authFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ক্যাটাগরি ডিলিট করা যায়নি');
      showToast('ক্যাটাগরি মুছে ফেলা হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  // Order Handlers
  async function handleOrderStatusChange(orderId: number, status: OrderStatus) {
    try {
      const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('স্ট্যাটাস আপডেট করা যায়নি');
      showToast('অর্ডার স্ট্যাটাস আপডেট হয়েছে।');
      await loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteOrder(orderId: number) {
    try {
      const res = await authFetch(`/api/admin/orders/${orderId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('অর্ডার ডিলিট করা যায়নি');
      showToast('অর্ডার মুছে ফেলা হয়েছে।');
      await loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  // Banner Handlers (Strict Max 5)
  function openNewBanner() {
    if (banners.length >= 5) {
      showToast('সর্বোচ্চ ৫টি ব্যানার যোগ করা যাবে। নতুন ব্যানার যোগ করতে আগের একটি ডিলিট করুন।', 'error');
      return;
    }
    setEditingBanner({
      title: '',
      title_bn: '',
      subtitle: '',
      subtitle_bn: '',
      cta_text: 'সকল পণ্য দেখুন',
      cta_category: 'all',
      image_url: '/src/assets/images/grocery_hero_bd_1794848710222.jpg',
      kicker_text: '৬৪ জেলায় ক্যাশ অন ডেলিভারি',
      is_active: 1,
      sort_order: banners.length + 1,
    });
  }

  async function handleSaveBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBanner) return;
    try {
      const isEdit = Boolean(editingBanner.id);
      if (!isEdit && banners.length >= 5) {
        throw new Error('সর্বোচ্চ ৫টি ব্যানার যোগ করা যাবে।');
      }
      const res = await authFetch(
        isEdit ? `/api/admin/banners/${editingBanner.id}` : '/api/admin/banners',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...editingBanner,
            title_bn: editingBanner.title_bn || editingBanner.title,
            subtitle_bn: editingBanner.subtitle_bn || editingBanner.subtitle,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ব্যানার সেভ করা যায়নি');
      setEditingBanner(null);
      showToast('হিরো ব্যানার সংরক্ষিত হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteBanner(id: number) {
    try {
      await authFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
      showToast('ব্যানার মুছে ফেলা হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  // Coupon Handlers
  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify(newCoupon),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'কুপন তৈরি করা যায়নি');
      setNewCoupon({ code: '', discount_type: 'percent', discount_value: 10, min_order: 1000, max_uses: 500 });
      showToast(`কুপন ${data.coupon.code} তৈরি হয়েছে।`);
      await loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleToggleCoupon(c: Coupon) {
    try {
      await authFetch(`/api/admin/coupons/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: c.is_active === 1 ? 0 : 1 }),
      });
      await loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDeleteCoupon(id: number) {
    try {
      await authFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
      showToast('কুপন মুছে ফেলা হয়েছে।');
      await loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  // Settings Handlers
  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload: Record<string, string> = { ...settingsForm };
      if (newAdminPassword.trim().length >= 6) {
        payload.new_admin_password = newAdminPassword.trim();
      }
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('সেটিংস সেভ করা যায়নি');
      setNewAdminPassword('');
      showToast('স্টোর সেটিংস আপডেট হয়েছে।');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }

  async function handleDownloadD1Export() {
    try {
      const res = await authFetch('/api/admin/export-sql');
      const sql = await res.text();
      const blob = new Blob([sql], { type: 'application/sql' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ponno-samoggri-d1-backup.sql';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(err.message || 'এক্সপোর্ট ব্যর্থ হয়েছে', 'error');
    }
  }

  async function handleImageUpload(file: File, onReady: (dataUrl: string) => void) {
    try {
      const compressed = await compressImageFile(file);
      onReady(compressed);
    } catch {
      showToast('ছবি প্রসেস করা যায়নি।', 'error');
    }
  }

  // Admin Login Gate
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[#FAF9F7]">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl p-8">
          <div className="flex items-center justify-between mb-6">
            <img
              src="/assets/aistudio/file_0000000068288211b9306f09d5eb737e_a52e2c3a.png"
              alt="পণ্য সামগ্রী"
              className="h-10 w-auto object-contain"
            />
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs font-medium text-stone-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              স্টোরফ্রন্ট
            </button>
          </div>

          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#EA580C]" />
            অ্যাডমিন কন্ট্রোল প্যানেল লগইন
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            পণ্য (সর্বোচ্চ ৫ ছবি), ব্যানার (সর্বোচ্চ ৫টি), ক্যাটাগরি, অর্ডার ও স্টোর সেটিংস নিয়ন্ত্রণ করুন।
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">অ্যাডমিন ইমেইল</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">পাসওয়ার্ড</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="পাসওয়ার্ড লিখুন"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
              />
            </div>

            {loginError && <p className="text-xs text-rose-600 font-medium">{loginError}</p>}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {loggingIn ? 'লগইন হচ্ছে...' : 'অ্যাডমিন প্যানেলে প্রবেশ করুন'}
            </button>
          </form>

        </div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'ড্যাশবোর্ড', icon: BarChart3 },
    { id: 'products', label: 'পণ্যসমূহ', icon: Package },
    { id: 'categories', label: 'ক্যাটাগরি', icon: FolderTree },
    { id: 'orders', label: 'অর্ডার ও ইনভয়েস', icon: ShoppingCart },
    { id: 'banners', label: `ব্যানার (${toBanglaNum(banners.length)}/৫)`, icon: ImageIcon },
    { id: 'coupons', label: 'কুপন কোড', icon: Tag },
    { id: 'settings', label: 'স্টোর ও ক্লাউডফ্লেয়ার', icon: Settings },
  ];

  const filteredProducts = products.filter((p) => {
    const matchesCat = prodCatFilter === 'all' || String(p.category_id) === prodCatFilter;
    const q = prodSearch.toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.name_bn.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    const q = orderSearch.toLowerCase();
    const matchesSearch =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.customer_phone.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const maxCatRevenue = Math.max(1, ...(stats?.revenueByCategory.map((c) => c.revenue) || [1]));

  return (
    <div className="min-h-screen bg-[#FAF9F7] flex flex-col lg:flex-row">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-stone-200 flex flex-col justify-between transition-transform lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/file_0000000068288211b9306f09d5eb737e_a52e2c3a.png"
                alt="পণ্য সামগ্রী"
                className="h-8 w-auto object-contain"
              />
              <span className="text-xs font-bold text-slate-900">অ্যাডমিন</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1.5 text-stone-500 cursor-pointer"
              aria-label="মেনু বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-[#0F172A] text-white' : 'text-stone-600 hover:bg-stone-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'orders' && stats && stats.pendingOrders > 0 && (
                    <span className={`ml-auto text-xs font-mono tabular-nums ${active ? 'text-orange-300' : 'text-[#EA580C]'}`}>
                      {toBanglaNum(stats.pendingOrders)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-stone-200 space-y-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            লাইভ ওয়েবসাইট দেখুন
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-stone-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-[64px] bg-white border-b border-stone-200 px-3 sm:px-8 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-stone-200 text-stone-700 cursor-pointer shrink-0"
              aria-label="মেনু খুলুন"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-stone-500 truncate">
              <span className="hidden sm:inline">পণ্য সামগ্রী / </span>
              <span className="font-semibold text-slate-900">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeTab === 'products' && (
              <button
                type="button"
                onClick={openNewProduct}
                className="px-3 sm:px-4 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">নতুন পণ্য যোগ করুন</span>
                <span className="sm:hidden">নতুন পণ্য</span>
              </button>
            )}
            {activeTab === 'categories' && (
              <button
                type="button"
                onClick={() => setEditingCategory({ name: '', name_bn: '', description: '', sort_order: 10, is_active: 1 })}
                className="px-3 sm:px-4 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন ক্যাটাগরি</span>
              </button>
            )}
            {activeTab === 'banners' && (
              <button
                type="button"
                disabled={banners.length >= 5}
                onClick={openNewBanner}
                className="px-3 sm:px-4 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{banners.length >= 5 ? 'সর্বোচ্চ ৫টি ব্যানার' : 'নতুন ব্যানার'}</span>
              </button>
            )}
          </div>
        </header>

        {toast && (
          <div
            className={`mx-4 sm:mx-8 mt-4 px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
              toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="p-4 sm:p-8 flex-1 space-y-6">
          {loading && !stats ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-24 bg-white border border-stone-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : null}

          {/* OVERVIEW */}
          {activeTab === 'overview' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500">মোট বিক্রি (আয়)</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {formatBDT(stats.totalRevenue)}
                  </div>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500">মোট অর্ডার</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {toBanglaNum(stats.totalOrders)}
                  </div>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500">পেন্ডিং অর্ডার</div>
                  <div className="text-2xl font-bold text-[#EA580C] tabular-nums mt-1.5">
                    {toBanglaNum(stats.pendingOrders)}
                  </div>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500">সক্রিয় পণ্য</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {toBanglaNum(stats.activeProducts)}
                  </div>
                </div>
                <div className="bg-white border border-stone-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-stone-500">স্টক কম (&le; ১০টি)</div>
                  <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
                    {toBanglaNum(stats.lowStockProducts)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6">
                  <h2 className="text-sm font-bold text-slate-900 mb-4">ক্যাটাগরি অনুযায়ী বিক্রি</h2>
                  <div className="space-y-3.5">
                    {stats.revenueByCategory.map((cat) => (
                      <div key={cat.name}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-stone-700">{cat.name}</span>
                          <span className="tabular-nums font-semibold text-slate-900">
                            {formatBDT(cat.revenue)} · {toBanglaNum(cat.count)}টি বিক্রি
                          </span>
                        </div>
                        <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0F172A] rounded-full"
                            style={{ width: `${Math.max(3, Math.round((cat.revenue / maxCatRevenue) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-stone-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">সাম্প্রতিক অর্ডারসমূহ</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
                    >
                      সব অর্ডার দেখুন
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF9F7] border-b border-stone-200 text-stone-500">
                        <tr>
                          <th className="py-3 px-4 font-semibold">অর্ডার নং</th>
                          <th className="py-3 px-4 font-semibold">গ্রাহক</th>
                          <th className="py-3 px-4 font-semibold">জেলা</th>
                          <th className="py-3 px-4 font-semibold text-right">মোট</th>
                          <th className="py-3 px-4 font-semibold">অবস্থা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {stats.recentOrders.map((o) => {
                          const meta = ORDER_STATUS_META[o.status];
                          return (
                            <tr key={o.id} className="hover:bg-[#FAF9F7]">
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900">{o.order_number}</td>
                              <td className="py-3 px-4 text-stone-700">{o.customer_name}</td>
                              <td className="py-3 px-4 text-stone-500">{o.district}</td>
                              <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatBDT(o.total)}</td>
                              <td className={`py-3 px-4 font-semibold ${meta.textClass}`}>{meta.label}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PRODUCTS */}
          {activeTab === 'products' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-stone-200 flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="পণ্যের নাম বা SKU দিয়ে খুঁজুন..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                  />
                </div>
                <select
                  value={prodCatFilter}
                  onChange={(e) => setProdCatFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="all">সকল ক্যাটাগরি ({toBanglaNum(products.length)})</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name_bn || c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F7] border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">পণ্য</th>
                      <th className="py-3 px-4 font-semibold">ক্যাটাগরি</th>
                      <th className="py-3 px-4 font-semibold text-right">দাম</th>
                      <th className="py-3 px-4 font-semibold text-right">স্টক</th>
                      <th className="py-3 px-4 font-semibold">ছবি</th>
                      <th className="py-3 px-4 font-semibold">ফিচার্ড</th>
                      <th className="py-3 px-4 font-semibold">অবস্থা</th>
                      <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-9 rounded bg-[#F4F2EE] overflow-hidden shrink-0 border border-stone-200">
                              <ResilientImage src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate max-w-[220px]">
                                {p.name_bn || p.name}
                              </div>
                              <div className="text-[11px] font-mono text-stone-400">{p.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-stone-600">{p.category_name}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900">
                          {formatBDT(p.price)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                            p.stock <= 10 ? 'text-amber-700' : 'text-stone-700'
                          }`}
                        >
                          {toBanglaNum(p.stock)}
                        </td>
                        <td className="py-3 px-4 text-stone-600 tabular-nums">
                          {toBanglaNum((p.gallery || []).length)}/৫
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleQuickToggleProduct(p, 'is_featured')}
                            className={`text-xs font-medium cursor-pointer ${
                              p.is_featured ? 'text-[#EA580C]' : 'text-stone-400 hover:text-stone-700'
                            }`}
                          >
                            {p.is_featured ? 'ফিচার্ড' : 'সাধারণ'}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleQuickToggleProduct(p, 'is_active')}
                            className={`text-xs font-semibold cursor-pointer ${
                              p.is_active ? 'text-emerald-700' : 'text-stone-400'
                            }`}
                          >
                            {p.is_active ? 'প্রকাশিত' : 'লুকানো'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="p-1.5 text-stone-500 hover:text-slate-900 cursor-pointer"
                            aria-label="এডিট"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer ml-1"
                            aria-label="ডিলিট"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F7] border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">ক্রম</th>
                      <th className="py-3 px-4 font-semibold">ক্যাটাগরির নাম</th>
                      <th className="py-3 px-4 font-semibold">বিবরণ</th>
                      <th className="py-3 px-4 font-semibold">অবস্থা</th>
                      <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {categories.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 px-4 font-mono tabular-nums text-stone-500">{toBanglaNum(c.sort_order)}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{c.name_bn || c.name}</td>
                        <td className="py-3 px-4 text-stone-500 max-w-xs truncate">{c.description}</td>
                        <td className="py-3 px-4">
                          <span className={c.is_active ? 'text-emerald-700 font-semibold' : 'text-stone-400'}>
                            {c.is_active ? 'সক্রিয়' : 'লুকানো'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setEditingCategory({ ...c })}
                            className="p-1.5 text-stone-500 hover:text-slate-900 cursor-pointer"
                            aria-label="এডিট"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer ml-1"
                            aria-label="ডিলিট"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {activeTab === 'orders' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-stone-200 flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="অর্ডার নং, নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#0F172A]"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="all">সব স্ট্যাটাস ({toBanglaNum(orders.length)})</option>
                  {(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {ORDER_STATUS_META[s].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F7] border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">অর্ডার #</th>
                      <th className="py-3 px-4 font-semibold">গ্রাহক ও মোবাইল</th>
                      <th className="py-3 px-4 font-semibold">ঠিকানা</th>
                      <th className="py-3 px-4 font-semibold">পেমেন্ট</th>
                      <th className="py-3 px-4 font-semibold text-right">মোট</th>
                      <th className="py-3 px-4 font-semibold">স্ট্যাটাস পরিবর্তন</th>
                      <th className="py-3 px-4 font-semibold text-right">ইনভয়েস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">{o.order_number}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{o.customer_name}</div>
                          <div className="font-mono text-[11px] text-stone-500">{o.customer_phone}</div>
                        </td>
                        <td className="py-3 px-4 text-stone-600">
                          {o.district}, {o.division}
                        </td>
                        <td className="py-3 px-4">
                          <span className="uppercase font-semibold text-stone-700">{o.payment_method}</span>
                          {o.payment_trx_id && (
                            <div className="font-mono text-[11px] text-stone-500">{o.payment_trx_id}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                          {formatBDT(o.total)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={o.status}
                            onChange={(e) => handleOrderStatusChange(o.id, e.target.value as OrderStatus)}
                            className={`px-2.5 py-1.5 text-xs font-semibold rounded border border-stone-300 bg-white ${
                              ORDER_STATUS_META[o.status].textClass
                            }`}
                          >
                            {(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {ORDER_STATUS_META[st].label}
                                </option>
                              )
                            )}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            className="p-1.5 text-stone-500 hover:text-slate-900 cursor-pointer"
                            title="ইনভয়েস দেখুন"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(o.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer ml-1"
                            title="অর্ডার মুছুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BANNERS (MAX 5) */}
          {activeTab === 'banners' && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-stone-700">
                  হোমপেজ ব্যানার স্লট: <strong className="text-slate-900">{toBanglaNum(banners.length)} / ৫টি</strong> (সর্বোচ্চ ৫টি ব্যানার যুক্ত করা যাবে)
                </span>
                {banners.length >= 5 && (
                  <span className="text-amber-700 font-semibold">সর্বোচ্চ সীমা পূর্ণ হয়েছে</span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {banners.map((b) => (
                  <div key={b.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col">
                    <div className="relative aspect-[16/9] bg-[#0F172A] overflow-hidden">
                      <ResilientImage src={b.image_url} alt={b.title_bn || b.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/60 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                        <div className="text-[11px] font-semibold text-orange-300">
                          {b.kicker_text} · {b.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold mt-0.5 line-clamp-1">{b.title_bn || b.title}</h3>
                        <p className="text-[11px] text-stone-200 mt-0.5 line-clamp-1">{b.subtitle_bn || b.subtitle}</p>
                      </div>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-2 bg-white">
                      <span className="text-[11px] text-stone-500 truncate">
                        বাটন: <strong className="text-slate-800">{b.cta_text || 'সকল পণ্য দেখুন'}</strong>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingBanner({ ...b })}
                          className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-100 cursor-pointer"
                        >
                          এডিট করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBanner(b.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          মুছুন
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* COUPONS */}
          {activeTab === 'coupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateCoupon}
                className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="text-sm font-bold text-slate-900">নতুন কুপন কোড তৈরি করুন</h2>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">কুপন কোড</label>
                  <input
                    type="text"
                    required
                    value={newCoupon.code}
                    onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                    placeholder="যেমন: EID20"
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ছাড়ের ধরন</label>
                    <select
                      value={newCoupon.discount_type}
                      onChange={(e) =>
                        setNewCoupon({ ...newCoupon, discount_type: e.target.value as 'percent' | 'fixed' })
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="percent">শতাংশ (%)</option>
                      <option value="fixed">নির্দিষ্ট টাকা (৳)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">পরিমাণ</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={newCoupon.discount_value}
                      onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ন্যূনতম অর্ডার (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={newCoupon.min_order}
                      onChange={(e) => setNewCoupon({ ...newCoupon, min_order: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">সর্বোচ্চ ব্যবহার</label>
                    <input
                      type="number"
                      min={1}
                      value={newCoupon.max_uses}
                      onChange={(e) => setNewCoupon({ ...newCoupon, max_uses: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  কুপন যুক্ত করুন
                </button>
              </form>

              <div className="lg:col-span-8 bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[540px]">
                  <thead className="bg-[#FAF9F7] border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">কোড</th>
                      <th className="py-3 px-4 font-semibold">ছাড়</th>
                      <th className="py-3 px-4 font-semibold">ন্যূনতম অর্ডার</th>
                      <th className="py-3 px-4 font-semibold">ব্যবহার</th>
                      <th className="py-3 px-4 font-semibold">অবস্থা</th>
                      <th className="py-3 px-4 font-semibold text-right">মুছুন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {coupons.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.code}</td>
                        <td className="py-3 px-4 tabular-nums">
                          {c.discount_type === 'percent' ? `${toBanglaNum(c.discount_value)}%` : formatBDT(c.discount_value)}
                        </td>
                        <td className="py-3 px-4 tabular-nums">{formatBDT(c.min_order)}</td>
                        <td className="py-3 px-4 tabular-nums">
                          {toBanglaNum(c.used_count)} / {toBanglaNum(c.max_uses)}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleCoupon(c)}
                            className={`font-semibold cursor-pointer ${
                              c.is_active ? 'text-emerald-700' : 'text-stone-400'
                            }`}
                          >
                            {c.is_active ? 'সক্রিয়' : 'বন্ধ'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(c.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SETTINGS & CLOUDFLARE D1 */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-8 bg-white border border-stone-200 rounded-xl p-6 space-y-6"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">স্টোর, ডেলিভারি ও পেমেন্ট সেটিংস</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    এখান থেকে পরিবর্তন করলে সাথে সাথে মূল ওয়েবসাইটে আপডেট হয়ে যাবে।
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">স্টোরের নাম</label>
                    <input
                      type="text"
                      value={settingsForm.store_name_bn || settingsForm.store_name || ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, store_name_bn: e.target.value, store_name: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">হেল্পলাইন নম্বর</label>
                    <input
                      type="text"
                      value={settingsForm.helpline_phone || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, helpline_phone: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">টপ অ্যানাউন্সমেন্ট বার লেখা</label>
                    <input
                      type="text"
                      value={settingsForm.announcement_text || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, announcement_text: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">অ্যানাউন্সমেন্ট বার</label>
                    <select
                      value={settingsForm.announcement_active || '1'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, announcement_active: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="1">দেখানো হবে</option>
                      <option value="0">বন্ধ থাকবে</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ক্যাশ অন ডেলিভারি (COD)</label>
                    <select
                      value={settingsForm.cod_enabled || '1'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, cod_enabled: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="1">চালু আছে</option>
                      <option value="0">বন্ধ</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ঢাকার ভেতরে চার্জ (৳)</label>
                    <input
                      type="number"
                      value={settingsForm.dhaka_delivery_fee || '60'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, dhaka_delivery_fee: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ঢাকার বাইরে চার্জ (৳)</label>
                    <input
                      type="number"
                      value={settingsForm.outside_delivery_fee || '120'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, outside_delivery_fee: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">ফ্রি ডেলিভারি ন্যূনতম (৳)</label>
                    <input
                      type="number"
                      value={settingsForm.free_delivery_min || '2500'}
                      onChange={(e) => setSettingsForm({ ...settingsForm, free_delivery_min: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">বিকাশ নম্বর</label>
                    <input
                      type="text"
                      value={settingsForm.bkash_number || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, bkash_number: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">নগদ নম্বর</label>
                    <input
                      type="text"
                      value={settingsForm.nagad_number || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, nagad_number: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">রকেট নম্বর</label>
                    <input
                      type="text"
                      value={settingsForm.rocket_number || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, rocket_number: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">অফিসের ঠিকানা</label>
                    <input
                      type="text"
                      value={settingsForm.office_address || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, office_address: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">নতুন অ্যাডমিন পাসওয়ার্ড (ঐচ্ছিক)</label>
                    <input
                      type="password"
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      placeholder="পরিবর্তন করতে চাইলে কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড লিখুন"
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    সেটিংস সেভ করুন
                  </button>
                </div>
              </form>

              <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-6 space-y-4 h-fit">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <Database className="w-4 h-4 text-[#EA580C]" />
                  Cloudflare একসাথে সেটআপ (Frontend + Backend + D1)
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  আপনার ওয়েবসাইট, API ব্যাকএন্ড (<code>/functions/api/[[route]].ts</code>) এবং D1 ডাটাবেজ (<code>wrangler.toml</code> ও <code>d1/schema.sql</code>) একসাথে Cloudflare Pages-এ ডিপ্লয় করার জন্য সম্পূর্ণ প্রস্তুত।
                </p>
                <div className="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200 font-mono text-[11px] text-stone-700 space-y-1">
                  <div>1. npx wrangler d1 create ponno-samoggri-db</div>
                  <div>2. npx wrangler d1 execute ponno-samoggri-db --remote --file=./d1/schema.sql</div>
                  <div>3. npx wrangler pages deploy dist</div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadD1Export}
                  className="w-full py-2.5 px-4 rounded-lg border border-stone-300 text-xs font-semibold text-slate-800 hover:bg-stone-100 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  লাইভ ডাটাবেজ SQL ডাউনলোড করুন
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Product Add/Edit Modal (Strict Max 5 Images + Funnel Benefits & FAQs) */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
          onClick={() => setEditingProduct(null)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white rounded-xl border border-stone-200 shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingProduct.id ? 'পণ্য এডিট করুন' : 'নতুন গ্রোসারি পণ্য যোগ করুন'}
              </h3>
              <button type="button" onClick={() => setEditingProduct(null)} className="text-stone-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">পণ্যের নাম (বাংলায়) *</label>
                <input
                  type="text"
                  required
                  value={editingProduct.name_bn || editingProduct.name || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, name_bn: e.target.value, name: e.target.value })
                  }
                  placeholder="যেমন: দিনাজপুরের প্রিমিয়াম চিনিগুঁড়া চাল"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">ক্যাটাগরি *</label>
                <select
                  value={editingProduct.category_id || categories[0]?.id || 1}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category_id: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_bn || c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">SKU কোড</label>
                <input
                  type="text"
                  value={editingProduct.sku || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">বিক্রয় মূল্য (৳) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editingProduct.price ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">আগের / নিয়মিত দাম (৳)</label>
                <input
                  type="number"
                  value={editingProduct.compare_price ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      compare_price: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">স্টক পরিমাণ *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingProduct.stock ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">প্যাক / ওজন</label>
                <input
                  type="text"
                  value={editingProduct.unit || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })}
                  placeholder="যেমন: ১ কেজি প্যাক"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>

              {/* 5-Image Limit Gallery Manager */}
              <div className="sm:col-span-2 p-4 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-900">
                    পণ্যের ছবি গ্যালারি ({toBanglaNum(productGallery.length)} / ৫টি সর্বোচ্চ)
                  </label>
                  {productGallery.length >= 5 && (
                    <span className="text-amber-700 font-semibold">সর্বোচ্চ ৫টি ছবির সীমা পূর্ণ</span>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {productGallery.map((url, idx) => (
                    <div key={idx} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-stone-300 bg-white">
                      <ResilientImage src={url} alt={`ছবি ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setProductGallery((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"
                        title="ছবি সরান"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {productGallery.length < 5 && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newGalleryUrl}
                      onChange={(e) => setNewGalleryUrl(e.target.value)}
                      placeholder="ছবির URL পেস্ট করুন..."
                      className="flex-1 min-w-[180px] px-3 py-2 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => addGalleryImage(newGalleryUrl)}
                      className="px-3 py-2 rounded-lg bg-[#0F172A] text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      URL যোগ করুন
                    </button>
                    <label className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-stone-100 whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      ছবি আপলোড
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleImageUpload(file, (url) => addGalleryImage(url));
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">সংক্ষিপ্ত হুক / শিরোনাম</label>
                <input
                  type="text"
                  value={editingProduct.short_desc || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, short_desc: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">বিস্তারিত বিবরণ (ল্যান্ডিং পেজ)</label>
                <textarea
                  rows={3}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">ভেরিয়েন্ট (কমা দিয়ে আলাদা করুন)</label>
                <input
                  type="text"
                  value={productVariantsStr}
                  onChange={(e) => setProductVariantsStr(e.target.value)}
                  placeholder="৫০০ গ্রাম, ১ কেজি"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">স্পেসিফিকেশন (লেবেল: মান প্রতি লাইনে)</label>
                <textarea
                  rows={2}
                  value={productSpecsStr}
                  onChange={(e) => setProductSpecsStr(e.target.value)}
                  placeholder="উৎস: দিনাজপুর"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">সুবিধাসমূহ (সেলস ফানেল বুলেট, প্রতি লাইনে ১টি)</label>
                <textarea
                  rows={3}
                  value={productBenefitsStr}
                  onChange={(e) => setProductBenefitsStr(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">প্রশ্নোত্তর (প্রশ্ন | উত্তর প্রতি লাইনে)</label>
                <textarea
                  rows={3}
                  value={productFaqsStr}
                  onChange={(e) => setProductFaqsStr(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.is_featured)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_featured: e.target.checked ? 1 : 0 })}
                  />
                  হোমপেজে ফিচার্ড করুন
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.is_active !== 0}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_active: e.target.checked ? 1 : 0 })}
                  />
                  স্টোরফ্রন্টে প্রকাশিত রাখুন
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-stone-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-semibold hover:bg-[#C2410C] cursor-pointer"
              >
                পণ্য সেভ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Modal */}
      {editingCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
          onClick={() => setEditingCategory(null)}
        >
          <form
            onSubmit={handleSaveCategory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-xl border border-stone-200 shadow-2xl p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingCategory.id ? 'ক্যাটাগরি এডিট করুন' : 'নতুন ক্যাটাগরি যোগ করুন'}
            </h3>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">ক্যাটাগরির নাম *</label>
              <input
                type="text"
                required
                value={editingCategory.name_bn || editingCategory.name || ''}
                onChange={(e) =>
                  setEditingCategory({ ...editingCategory, name_bn: e.target.value, name: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">বিবরণ</label>
              <input
                type="text"
                value={editingCategory.description || ''}
                onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">ক্রম</label>
                <input
                  type="number"
                  value={editingCategory.sort_order ?? 10}
                  onChange={(e) => setEditingCategory({ ...editingCategory, sort_order: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingCategory.is_active !== 0}
                    onChange={(e) => setEditingCategory({ ...editingCategory, is_active: e.target.checked ? 1 : 0 })}
                  />
                  সক্রিয়
                </label>
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 font-semibold cursor-pointer"
              >
                বাতিল
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F172A] text-white font-semibold cursor-pointer">
                সেভ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Banner Modal */}
      {editingBanner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
          onClick={() => setEditingBanner(null)}
        >
          <form
            onSubmit={handleSaveBanner}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-xl border border-stone-200 shadow-2xl p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingBanner.id ? 'হিরো ব্যানার এডিট করুন' : 'নতুন প্রমোশনাল ব্যানার (সর্বোচ্চ ৫টি)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">কিকার / ছোট শিরোনাম</label>
                <input
                  type="text"
                  value={editingBanner.kicker_text || ''}
                  onChange={(e) => setEditingBanner({ ...editingBanner, kicker_text: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">টার্গেট ক্যাটাগরি</label>
                <select
                  value={editingBanner.cta_category || 'all'}
                  onChange={(e) => setEditingBanner({ ...editingBanner, cta_category: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  <option value="all">সকল পণ্য</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name_bn || c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">মূল শিরোনাম *</label>
                <input
                  type="text"
                  required
                  value={editingBanner.title_bn || editingBanner.title || ''}
                  onChange={(e) => setEditingBanner({ ...editingBanner, title_bn: e.target.value, title: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">সাব-টাইটেল / বিবরণ</label>
                <textarea
                  rows={2}
                  value={editingBanner.subtitle_bn || editingBanner.subtitle || ''}
                  onChange={(e) =>
                    setEditingBanner({ ...editingBanner, subtitle_bn: e.target.value, subtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">বাটন লেখা</label>
                <input
                  type="text"
                  value={editingBanner.cta_text || ''}
                  onChange={(e) => setEditingBanner({ ...editingBanner, cta_text: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">ব্যানার ছবি URL বা আপলোড</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={editingBanner.image_url || ''}
                    onChange={(e) => setEditingBanner({ ...editingBanner, image_url: e.target.value })}
                    className="flex-1 px-3 py-2 border border-stone-300 rounded-lg font-mono"
                  />
                  <label className="px-2.5 py-2 border border-stone-300 rounded-lg bg-[#FAF9F7] cursor-pointer inline-flex items-center">
                    <Upload className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(file, (url) => setEditingBanner({ ...editingBanner, image_url: url }));
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editingBanner.is_active !== 0}
                onChange={(e) => setEditingBanner({ ...editingBanner, is_active: e.target.checked ? 1 : 0 })}
              />
              হোমপেজে সক্রিয় রাখুন
            </label>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBanner(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 font-semibold cursor-pointer"
              >
                বাতিল
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F172A] text-white font-semibold cursor-pointer">
                ব্যানার সেভ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Modal */}
      {invoiceOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
          onClick={() => setInvoiceOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-xl border border-stone-200 shadow-2xl p-4 sm:p-8 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-stone-200 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/file_0000000068288211b9306f09d5eb737e_a52e2c3a.png"
                  alt="পণ্য সামগ্রী"
                  className="h-9 w-auto object-contain"
                />
                <div>
                  <div className="text-xs text-stone-500">ক্যাশ মেমো ও ইনভয়েস</div>
                  <div className="text-base font-bold font-mono text-slate-900">{invoiceOrder.order_number}</div>
                </div>
              </div>
              <button type="button" onClick={() => setInvoiceOrder(null)} className="text-stone-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-stone-500 font-semibold mb-1">গ্রাহকের ঠিকানা</div>
                <div className="font-bold text-slate-900">{invoiceOrder.customer_name}</div>
                <div className="font-mono text-stone-600">{invoiceOrder.customer_phone}</div>
                <div className="text-stone-600 mt-0.5">
                  {invoiceOrder.address}, {invoiceOrder.district}, {invoiceOrder.division}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-stone-500 font-semibold mb-1">পেমেন্ট ও অবস্থা</div>
                <div className="font-bold uppercase text-slate-900">{invoiceOrder.payment_method}</div>
                {invoiceOrder.payment_trx_id && (
                  <div className="font-mono text-stone-600">TrxID: {invoiceOrder.payment_trx_id}</div>
                )}
                <div className={`font-semibold mt-1 ${ORDER_STATUS_META[invoiceOrder.status].textClass}`}>
                  {ORDER_STATUS_META[invoiceOrder.status].label}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-t border-b border-stone-200">
                <thead>
                  <tr className="text-stone-500 border-b border-stone-200">
                    <th className="py-2 text-left">পণ্য</th>
                    <th className="py-2 text-right">পরিমাণ</th>
                    <th className="py-2 text-right">দাম</th>
                    <th className="py-2 text-right">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {invoiceOrder.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-slate-900">{item.name_bn || item.name}</div>
                        <div className="text-stone-400">{item.variant}</div>
                      </td>
                      <td className="py-2 text-right tabular-nums whitespace-nowrap">{toBanglaNum(item.quantity)}</td>
                      <td className="py-2 text-right tabular-nums whitespace-nowrap">{formatBDT(item.price)}</td>
                      <td className="py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatBDT(item.price * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1 text-xs text-right">
              <div className="text-stone-600">
                পণ্যের মূল্য: <span className="tabular-nums font-medium">{formatBDT(invoiceOrder.subtotal)}</span>
              </div>
              <div className="text-stone-600">
                ডেলিভারি: <span className="tabular-nums font-medium">{formatBDT(invoiceOrder.delivery_fee)}</span>
              </div>
              {invoiceOrder.discount_amount > 0 && (
                <div className="text-emerald-700">
                  ছাড়: <span className="tabular-nums font-medium">-{formatBDT(invoiceOrder.discount_amount)}</span>
                </div>
              )}
              <div className="text-base font-bold text-slate-900 pt-1">
                সর্বমোট: <span className="tabular-nums">{formatBDT(invoiceOrder.total)}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                ইনভয়েস প্রিন্ট করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
