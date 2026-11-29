import { OrderStatus } from '../types';

export function formatBDT(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return `৳${num.toLocaleString('bn-BD')}`;
}

export function toBanglaNum(n: number | string): string {
  return Number(n || 0).toLocaleString('bn-BD');
}

export const BD_DIVISIONS = [
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'সিলেট',
  'রংপুর',
  'বরিশাল',
  'ময়মনসিংহ',
] as const;

export const BD_DISTRICTS_BY_DIVISION: Record<string, string[]> = {
  ঢাকা: ['ঢাকা', 'গাজীপুর', 'নারায়ণগঞ্জ', 'টাঙ্গাইল', 'নরসিংদী', 'সাভার', 'মানিকগঞ্জ', 'মুন্সিগঞ্জ', 'ফরিদপুর'],
  চট্টগ্রাম: ['চট্টগ্রাম', 'কক্সবাজার', 'কুমিল্লা', 'ফেনী', 'নোয়াখালী', 'ব্রাহ্মণবাড়িয়া', 'চাঁদপুর', 'রাঙ্গামাটি'],
  রাজশাহী: ['রাজশাহী', 'বগুড়া', 'পাবনা', 'সিরাজগঞ্জ', 'নাটোর', 'নওগাঁ', 'চাঁপাইনবাবগঞ্জ'],
  খুলনা: ['খুলনা', 'যশোর', 'কুষ্টিয়া', 'সাতক্ষীরা', 'বাগেরহাট', 'ঝিনাইদহ', 'চুয়াডাঙ্গা'],
  সিলেট: ['সিলেট', 'মৌলভীবাজার', 'হবিগঞ্জ', 'সুনামগঞ্জ'],
  রংপুর: ['রংপুর', 'দিনাজপুর', 'গাইবান্ধা', 'কুড়িগ্রাম', 'নীলফামারী', 'ঠাকুরগাঁও'],
  বরিশাল: ['বরিশাল', 'পটুয়াখালী', 'ভোলা', 'পিরোজপুর', 'ঝালকাঠি'],
  ময়মনসিংহ: ['ময়মনসিংহ', 'জামালপুর', 'শেরপুর', 'নেত্রকোনা'],
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; textClass: string }
> = {
  pending: {
    label: 'অপেক্ষমাণ (রিভিউ চলছে)',
    textClass: 'text-amber-700',
  },
  confirmed: {
    label: 'অর্ডার নিশ্চিত হয়েছে',
    textClass: 'text-sky-700',
  },
  packed: {
    label: 'প্যাকিং সম্পন্ন',
    textClass: 'text-indigo-700',
  },
  shipped: {
    label: 'ডেলিভারির পথে',
    textClass: 'text-orange-700',
  },
  delivered: {
    label: 'ডেলিভারি সম্পন্ন',
    textClass: 'text-emerald-700',
  },
  cancelled: {
    label: 'বাতিল হয়েছে',
    textClass: 'text-rose-700',
  },
};

export function compressImageFile(file: File, maxWidth = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি ফাইল পড়া যায়নি'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ছবি ফাইল নির্বাচন করুন'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
