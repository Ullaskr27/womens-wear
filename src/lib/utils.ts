import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jsPDF } from 'jspdf';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function getISTDateKey(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function formatISTDateTime(value: Date | { toDate?: () => Date } | string | number | null | undefined): string {
  if (!value) return '—';
  let date: Date;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function') {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function calculateDiscountPercent(sellingPrice: number, originalPrice?: number): number {
  if (!originalPrice || originalPrice <= sellingPrice || sellingPrice <= 0) return 0;
  return Math.round(((originalPrice - sellingPrice) / originalPrice) * 100);
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
}

export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 64);
}

export function getWhatsAppDigits(whatsappNumber: string): string {
  const digits = (whatsappNumber || '919900358149').replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits || '919900358149';
}

export function getWhatsAppBaseUrl(whatsappNumber: string): string {
  return `https://wa.me/${getWhatsAppDigits(whatsappNumber)}`;
}

export function getTelHref(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `tel:+91${digits}` : `tel:+${digits}`;
}

export function buildWhatsAppUrl(params: {
  whatsappNumber: string;
  businessName: string;
  productName: string;
  sku: string;
  price: number;
  color?: string;
  size?: string;
  quantity?: number;
  productUrl: string;
  language?: 'en' | 'kn';
}): string {
  const formattedNumber = getWhatsAppDigits(params.whatsappNumber);
  const lines =
    params.language === 'kn'
      ? [
          `ನಮಸ್ಕಾರ ${params.businessName},`,
          '',
          'ಈ ಉತ್ಪನ್ನದ ಬಗ್ಗೆ ನನಗೆ ಆಸಕ್ತಿ ಇದೆ.',
          '',
          `ಉತ್ಪನ್ನದ ಹೆಸರು: ${params.productName}`,
          `ಉತ್ಪನ್ನ ID: ${params.sku}`,
          `ಬೆಲೆ: ${formatINR(params.price)}`,
          params.color ? `ಬಣ್ಣ: ${params.color}` : '',
          params.size ? `ಗಾತ್ರ: ${params.size}` : '',
          `ಪ್ರಮಾಣ: ${params.quantity || 1}`,
          `ಉತ್ಪನ್ನ ಲಿಂಕ್: ${params.productUrl}`,
          '',
          'ಈ ಉತ್ಪನ್ನ ಲಭ್ಯವಿದೆಯೇ?',
        ]
      : [
          `Hello ${params.businessName},`,
          '',
          'I am interested in this product.',
          '',
          `Product Name: ${params.productName}`,
          `Product ID: ${params.sku}`,
          `Price: ${formatINR(params.price)}`,
          params.color ? `Colour: ${params.color}` : '',
          params.size ? `Size: ${params.size}` : '',
          `Quantity: ${params.quantity || 1}`,
          `Product Link: ${params.productUrl}`,
          '',
          'Is this product available?',
        ];
  const text = lines.filter((line, idx) => line !== '' || idx === 1 || idx === 3 || idx === lines.length - 2).join('\n');
  return `https://wa.me/${formattedNumber}?text=${encodeURIComponent(text)}`;
}

/**
 * Compresses an uploaded mobile camera or gallery image to a crisp, lightweight JPEG Data URL
 * while supporting JPEG/PNG/WebP and giving clear guidance for HEIC.
 */
export async function compressImageToDataUrl(file: File, maxDimension = 900, quality = 0.72): Promise<string> {
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(
          new Error(
            isHeic
              ? 'HEIC photo format is not supported by this browser. Please convert to JPEG/PNG or take the photo directly with the camera.'
              : 'Unsupported image format. Please use JPEG, PNG, or WebP.',
          ),
        );
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads compressed image to Cloudinary if unsigned preset env vars are configured,
 * otherwise falls back gracefully to a lightweight compressed Data URL for immediate demo use.
 */
export async function uploadProductImage(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ url: string; mode: 'cloudinary' | 'compressed-local' }> {
  onProgress?.(20);
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (cloudName && uploadPreset) {
    const dataUrl = await compressImageToDataUrl(file, 1024, 0.8);
    onProgress?.(55);
    const resBlob = await fetch(dataUrl).then((r) => r.blob());
    const form = new FormData();
    form.append('file', resBlob, file.name.replace(/\.[^.]+$/, '.jpg'));
    form.append('upload_preset', uploadPreset);
    onProgress?.(75);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      throw new Error('Cloud image upload failed. Tap retry.');
    }
    const json = await res.json();
    onProgress?.(100);
    return { url: json.secure_url as string, mode: 'cloudinary' };
  }

  // Local Firestore fallback: keep each photo <= ~170 KB base64 so 4 photos fit inside Firestore's 1 MiB doc limit
  let dataUrl = await compressImageToDataUrl(file, 720, 0.66);
  onProgress?.(55);
  if (dataUrl.length > 170000) {
    dataUrl = await compressImageToDataUrl(file, 600, 0.56);
    onProgress?.(80);
  }
  if (dataUrl.length > 180000) {
    dataUrl = await compressImageToDataUrl(file, 480, 0.48);
  }
  onProgress?.(100);
  return { url: dataUrl, mode: 'compressed-local' };
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadPDFReport(
  filename: string,
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][],
  summaryLines: string[],
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const margin = 40;
  let y = 52;

  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(114, 47, 55);
  doc.text(title, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text(subtitle, margin, y);
  y += 22;

  if (summaryLines.length > 0) {
    doc.setDrawColor(198, 167, 94);
    doc.line(margin, y - 8, 555, y - 8);
    doc.setFontSize(10);
    doc.setTextColor(36, 36, 36);
    summaryLines.forEach((line) => {
      doc.text(line, margin, y + 6);
      y += 15;
    });
    y += 10;
  }

  const colWidth = (555 - margin) / columns.length;
  doc.setFillColor(248, 232, 232);
  doc.rect(margin, y, 555 - margin, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(114, 47, 55);
  columns.forEach((col, i) => {
    doc.text(col.slice(0, 20), margin + 6 + i * colWidth, y + 14);
  });
  y += 24;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(36, 36, 36);

  rows.forEach((row) => {
    if (y > 780) {
      doc.addPage();
      y = 48;
    }
    row.forEach((cell, i) => {
      doc.text(String(cell ?? '').slice(0, 22), margin + 6 + i * colWidth, y + 12);
    });
    doc.setDrawColor(235, 230, 220);
    doc.line(margin, y + 18, 555, y + 18);
    y += 20;
  });

  doc.save(filename);
}
