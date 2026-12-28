import React, { useState, useRef } from 'react';
import { Camera, ImagePlus, Trash2, Eye, Star, ArrowLeft, ArrowRight, RefreshCw, AlertCircle } from 'lucide-react';
import { Category, Language, PublicProduct } from '../../lib/types';
import { formatINR, uploadProductImage } from '../../lib/utils';
import { generateNextSku, saveProductRecord } from '../../lib/storeService';
import { t } from '../../lib/i18n';
import { Button, Input, Select, Textarea } from '../ui';
import { TextileCardVisual } from '../TextileCardVisual';

interface ProductFormProps {
  categories: Category[];
  existingProducts: PublicProduct[];
  initialProduct?: PublicProduct | null;
  initialPurchasePrice?: number;
  lang: Language;
  defaultLowStock: number;
  getSubscriberCount?: (group: Category['group']) => number;
  onSaved: () => void;
  onCancel?: () => void;
  toast: (msg: string) => void;
}

interface PhotoSlot {
  id: string;
  url: string;
  status: 'ready' | 'uploading' | 'error';
  progress: number;
  error?: string;
  file?: File;
}

const MAX_PHOTOS = 4;

const PHOTO_GUIDE = [
  '1: Full view',
  '2: Back / alt view',
  '3: Fabric close-up',
  '4: Border & details',
];

const SWATCH_PALETTES = [
  'maroon', 'blush', 'emerald', 'indigo', 'royal', 'turmeric',
  'rosewine', 'lavender', 'plum', 'sage', 'dustyblue', 'terracotta',
];

export const ProductForm: React.FC<ProductFormProps> = ({
  categories,
  existingProducts,
  initialProduct,
  initialPurchasePrice = 0,
  lang,
  defaultLowStock,
  getSubscriberCount,
  onSaved,
  onCancel,
  toast,
}) => {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceIndexRef = useRef<number | null>(null);

  const [name, setName] = useState(initialProduct?.name || '');
  const [nameKn, setNameKn] = useState(initialProduct?.nameKn || '');
  const [sku, setSku] = useState(initialProduct?.sku || generateNextSku(existingProducts));
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId || categories[0]?.id || 'silk-sarees',
  );
  const [purchasePrice, setPurchasePrice] = useState(String(initialPurchasePrice || ''));
  const [sellingPrice, setSellingPrice] = useState(String(initialProduct?.sellingPrice || ''));
  const [originalPrice, setOriginalPrice] = useState(String(initialProduct?.originalPrice || ''));
  const [availableQty, setAvailableQty] = useState(String(initialProduct?.availableQty ?? 1));
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialProduct?.lowStockThreshold ?? defaultLowStock),
  );
  const [colorsText, setColorsText] = useState((initialProduct?.colors || ['Maroon']).join(', '));
  const [sizesText, setSizesText] = useState((initialProduct?.sizes || ['Free Size']).join(', '));
  const [fabric, setFabric] = useState(initialProduct?.fabric || '');
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [descriptionKn, setDescriptionKn] = useState(initialProduct?.descriptionKn || '');
  const [swatchPalette, setSwatchPalette] = useState(initialProduct?.swatchPalette || 'maroon');
  const [photos, setPhotos] = useState<PhotoSlot[]>(() =>
    (initialProduct?.images || []).slice(0, MAX_PHOTOS).map((url, i) => ({
      id: `init_${i}_${Date.now()}`,
      url,
      status: 'ready',
      progress: 100,
    })),
  );
  const [isNewArrival, setIsNewArrival] = useState(initialProduct?.isNewArrival ?? true);
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [notifyCustomers, setNotifyCustomers] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedCat = categories.find((c) => c.id === categoryId) || categories[0];
  const isUploading = photos.some((p) => p.status === 'uploading');
  const readyUrls = photos.filter((p) => p.status === 'ready' && p.url).map((p) => p.url);
  const cloudConfigured = Boolean(
    import.meta.env.VITE_CLOUDINARY_CLOUD_NAME && import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET,
  );

  const processUploadForSlot = async (slotId: string, file: File) => {
    try {
      const result = await uploadProductImage(file, (pct) => {
        setPhotos((prev) => prev.map((p) => (p.id === slotId ? { ...p, progress: pct } : p)));
      });
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === slotId
            ? { ...p, url: result.url, status: 'ready', progress: 100, error: undefined }
            : p,
        ),
      );
      toast(lang === 'kn' ? 'ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ' : 'Photo uploaded successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setPhotos((prev) =>
        prev.map((p) => (p.id === slotId ? { ...p, status: 'error', progress: 0, error: msg } : p)),
      );
      toast(msg);
    }
  };

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      toast(lang === 'kn' ? 'ಗರಿಷ್ಠ 4 ಫೋಟೋಗಳನ್ನು ಮಾತ್ರ ಸೇರಿಸಬಹುದು.' : 'Maximum 4 photos allowed per product.');
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    const newSlots: PhotoSlot[] = files.map((file, i) => ({
      id: `slot_${Date.now()}_${i}`,
      url: '',
      status: 'uploading',
      progress: 10,
      file,
    }));
    setPhotos((prev) => [...prev, ...newSlots]);
    newSlots.forEach((slot) => {
      if (slot.file) processUploadForSlot(slot.id, slot.file);
    });
  };

  const handleReplaceFile = (fileList: FileList | null) => {
    const idx = replaceIndexRef.current;
    if (!fileList || fileList.length === 0 || idx === null) return;
    const target = photos[idx];
    if (!target) return;
    const file = fileList[0];
    setPhotos((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, status: 'uploading', progress: 10, file, error: undefined } : p)),
    );
    processUploadForSlot(target.id, file);
    replaceIndexRef.current = null;
  };

  const movePhoto = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= photos.length) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const makeCover = (index: number) => {
    if (index === 0) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.unshift(item);
      return copy;
    });
    toast(lang === 'kn' ? 'ಮುಖ್ಯ ಫೋಟೋ ಬದಲಾಯಿಸಲಾಗಿದೆ' : 'Cover photo updated.');
  };

  const handleSave = async (status: 'published' | 'draft') => {
    if (isUploading) {
      toast('Please wait for photos to finish uploading.');
      return;
    }
    if (!name.trim() || !sellingPrice) {
      toast('Please enter a product name and selling price.');
      return;
    }
    if (status === 'published' && readyUrls.length === 0 && !initialProduct?.swatchPalette) {
      toast('Please add at least 1 product photo before publishing.');
      return;
    }
    setSaving(true);
    try {
      const group = selectedCat?.group || 'sarees';
      await saveProductRecord(
        {
          id: initialProduct?.id || sku,
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          nameKn: nameKn.trim(),
          categoryId: selectedCat?.id || 'silk-sarees',
          categoryName: selectedCat?.name || 'Silk Sarees',
          categoryGroup: group,
          description: description.trim(),
          descriptionKn: descriptionKn.trim(),
          fabric: fabric.trim(),
          purchasePrice: Number(purchasePrice || 0),
          sellingPrice: Number(sellingPrice),
          originalPrice: originalPrice ? Number(originalPrice) : undefined,
          availableQty: Math.max(0, Math.round(Number(availableQty || 0))),
          lowStockThreshold: Math.max(0, Math.round(Number(lowStockThreshold || defaultLowStock))),
          colors: colorsText.split(',').map((s) => s.trim()).filter(Boolean),
          sizes: sizesText.split(',').map((s) => s.trim()).filter(Boolean),
          images: readyUrls.slice(0, MAX_PHOTOS),
          swatchPalette,
          weavePattern: initialProduct?.weavePattern || 'zari',
          isNewArrival,
          isFeatured,
          status,
          notifyCustomers: status === 'published' && notifyCustomers,
          recipientEstimate: getSubscriberCount ? getSubscriberCount(group) : 0,
        },
        Boolean(initialProduct),
      );
      toast(initialProduct ? 'Product updated.' : status === 'draft' ? 'Saved as draft.' : 'Product published live!');
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const margin = Number(sellingPrice || 0) - Number(purchasePrice || 0);

  return (
    <div className="bg-white border border-[#242424]/10 rounded-2xl p-4 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#242424]/8">
        <div>
          <h2 className="font-serif text-2xl text-[#242424]">
            {initialProduct ? `Edit ${initialProduct.sku}` : t(lang, 'addProduct')}
          </h2>
          <p className="text-xs text-[#242424]/55 mt-0.5">
            Step 1: Photos (1–4) · Step 2: Details · Step 3: Save &amp; Publish
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setPreviewOpen((v) => !v)}>
          <Eye className="w-4 h-4" />
          <span>{previewOpen ? 'Hide Preview' : 'Preview'}</span>
        </Button>
      </div>

      {previewOpen && (
        <div className="max-w-xs border border-[#242424]/10 rounded-xl overflow-hidden bg-[#FFFDF7]">
          <div className="aspect-[3/4] bg-[#F5EFE6]">
            {readyUrls[0] ? (
              <img src={readyUrls[0]} alt={name} className="w-full h-full object-cover" />
            ) : (
              <TextileCardVisual name={name || 'New Piece'} fabric={fabric} sku={sku} palette={swatchPalette} />
            )}
          </div>
          <div className="p-4">
            <p className="text-xs text-[#242424]/55">{selectedCat?.name} · {sku}</p>
            <p className="font-serif text-lg text-[#242424]">{name || 'Product Name'}</p>
            <p className="font-semibold text-[#722F37] tabular-nums">{formatINR(Number(sellingPrice || 0))}</p>
          </div>
        </div>
      )}

      {/* STEP 1: Touch-Friendly 1–4 Photo Uploader */}
      <div className="space-y-4 p-4 sm:p-5 rounded-xl bg-[#FAF6EE] border border-[#C6A75E]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-[#722F37]">
              Step 1: Product Photos ({photos.length}/{MAX_PHOTOS})
            </h3>
            <p className="text-[11px] text-[#242424]/60">
              {cloudConfigured
                ? 'Uploads compressed photos to Cloudinary storage.'
                : 'Auto-compressed local preview mode (configure VITE_CLOUDINARY_* in .env for cloud storage).'}
            </p>
          </div>
          <span className="text-xs font-medium text-[#722F37] tabular-nums bg-white px-2.5 py-1 rounded border border-[#722F37]/20">
            {photos.length}/{MAX_PHOTOS}
          </span>
        </div>

        {/* Two Large Android Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={photos.length >= MAX_PHOTOS || isUploading}
            onClick={() => cameraRef.current?.click()}
            className="flex items-center justify-center gap-3 min-h-[56px] px-5 py-3.5 rounded-xl bg-[#722F37] hover:bg-[#4A1925] disabled:opacity-50 text-[#FFFDF7] font-medium text-sm cursor-pointer transition-colors"
          >
            <Camera className="w-5 h-5" />
            <span>{t(lang, 'takePhoto')}</span>
          </button>
          <button
            type="button"
            disabled={photos.length >= MAX_PHOTOS || isUploading}
            onClick={() => galleryRef.current?.click()}
            className="flex items-center justify-center gap-3 min-h-[56px] px-5 py-3.5 rounded-xl bg-white hover:bg-[#F8E8E8] border border-[#722F37]/35 disabled:opacity-50 text-[#722F37] font-medium text-sm cursor-pointer transition-colors"
          >
            <ImagePlus className="w-5 h-5" />
            <span>{t(lang, 'choosePhotos')}</span>
          </button>
          <input
            ref={cameraRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={replaceRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="hidden"
            onChange={(e) => {
              handleReplaceFile(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Recommended Arrangement Guide */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[#242424]/60">
          {PHOTO_GUIDE.map((label, i) => (
            <div
              key={label}
              className={`px-2.5 py-1.5 rounded border text-center ${
                photos[i]?.status === 'ready'
                  ? 'bg-[#1D6F42]/8 border-[#1D6F42]/25 text-[#1D6F42] font-medium'
                  : 'bg-white/70 border-[#242424]/10'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Photo Previews with Cover / Replace / Reorder / Remove */}
        {photos.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {photos.map((slot, idx) => (
              <div
                key={slot.id}
                className={`bg-white rounded-xl overflow-hidden border ${
                  idx === 0 ? 'border-[#722F37] ring-1 ring-[#722F37]/30' : 'border-[#242424]/12'
                }`}
              >
                <div className="relative aspect-[3/4] bg-[#F5EFE6]">
                  {slot.status === 'ready' && slot.url ? (
                    <img src={slot.url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  ) : slot.status === 'error' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center gap-2 text-[#9E2A2B]">
                      <AlertCircle className="w-6 h-6" />
                      <span className="text-[11px] leading-tight">{slot.error || 'Failed'}</span>
                      {slot.file && (
                        <button
                          type="button"
                          onClick={() => processUploadForSlot(slot.id, slot.file!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#722F37] text-white text-[11px] cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 gap-2">
                      <div className="w-full h-2 bg-[#E5DDD0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#722F37] transition-all duration-200"
                          style={{ width: `${slot.progress}%` }}
                        />
                      </div>
                      <span className="text-xs text-[#722F37] tabular-nums">{slot.progress}%</span>
                    </div>
                  )}

                  {idx === 0 && slot.status === 'ready' && (
                    <span className="absolute top-2 left-2 bg-[#722F37] text-white text-[10px] font-medium px-2 py-0.5 rounded">
                      Cover
                    </span>
                  )}

                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== slot.id))}
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-[#242424]/75 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePhoto(idx, -1)}
                      aria-label="Move left"
                      className="flex-1 min-h-[34px] rounded border border-[#242424]/12 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === photos.length - 1}
                      onClick={() => movePhoto(idx, 1)}
                      aria-label="Move right"
                      className="flex-1 min-h-[34px] rounded border border-[#242424]/12 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => makeCover(idx)}
                        className="flex-1 min-h-[32px] text-[10px] font-medium rounded bg-[#F8E8E8] text-[#722F37] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Star className="w-3 h-3" />
                        Cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        replaceIndexRef.current = idx;
                        replaceRef.current?.click();
                      }}
                      className="flex-1 min-h-[32px] text-[10px] font-medium rounded border border-[#242424]/15 text-[#242424]/80 cursor-pointer"
                    >
                      Replace
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* STEP 2: Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <label className="block text-xs text-[#242424]/70 mb-1">Product Name (English) *</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Maroon Silk Saree" />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Product ID / SKU</label>
          <Input value={sku} disabled={Boolean(initialProduct)} onChange={(e) => setSku(e.target.value.toUpperCase())} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Product Name (Kannada)</label>
          <Input value={nameKn} onChange={(e) => setNameKn(e.target.value)} placeholder="ಕನ್ನಡ ಹೆಸರು (ಐಚ್ಛಿಕ)" />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Category</label>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{lang === 'kn' && c.nameKn ? c.nameKn : c.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Fabric Type</label>
          <Input value={fabric} onChange={(e) => setFabric(e.target.value)} placeholder="Pure Silk, Cotton..." />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-[#FAF6EE] border border-[#C6A75E]/25">
        <div>
          <label className="block text-xs text-[#722F37] font-medium mb-1">Purchase Price (Owner Only) ₹</label>
          <Input type="number" min={0} value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/75 mb-1">Selling Price ₹ *</label>
          <Input type="number" min={0} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/75 mb-1">Original Price (MRP) ₹</label>
          <Input type="number" min={0} value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} />
        </div>
        <div className="flex flex-col justify-center">
          <span className="text-xs text-[#242424]/55">Estimated Unit Profit</span>
          <span className={`text-lg font-semibold tabular-nums ${margin >= 0 ? 'text-[#1D6F42]' : 'text-[#9E2A2B]'}`}>
            {formatINR(margin)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Available Quantity *</label>
          <Input type="number" min={0} value={availableQty} onChange={(e) => setAvailableQty(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Low-Stock Alert Threshold</label>
          <Input type="number" min={0} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Colours (comma-separated)</label>
          <Input value={colorsText} onChange={(e) => setColorsText(e.target.value)} placeholder="Maroon, Gold" />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Sizes (comma-separated)</label>
          <Input value={sizesText} onChange={(e) => setSizesText(e.target.value)} placeholder="S, M, L, XL" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Description (English)</label>
          <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Description (Kannada)</label>
          <Textarea rows={3} value={descriptionKn} onChange={(e) => setDescriptionKn(e.target.value)} />
        </div>
      </div>

      {readyUrls.length === 0 && (
        <div>
          <label className="block text-xs text-[#242424]/70 mb-1">Fallback Swatch Colour (if saving draft without photo)</label>
          <Select value={swatchPalette} onChange={(e) => setSwatchPalette(e.target.value)} className="max-w-xs">
            {SWATCH_PALETTES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
        </div>
      )}

      <div className="flex flex-wrap gap-5 text-sm">
        <label className="inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} className="w-4 h-4 accent-[#722F37]" />
          <span>Mark as New Arrival</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="w-4 h-4 accent-[#722F37]" />
          <span>Featured Collection</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={notifyCustomers} onChange={(e) => setNotifyCustomers(e.target.checked)} className="w-4 h-4 accent-[#722F37]" />
          <span>Notify subscribed customers</span>
        </label>
      </div>

      {/* STEP 3: Save & Publish */}
      <div className="flex flex-wrap gap-3 pt-4 border-t border-[#242424]/8">
        <Button onClick={() => handleSave('published')} disabled={saving || isUploading} size="lg" className="min-h-[48px]">
          {isUploading ? 'Uploading Photos...' : saving ? 'Saving...' : initialProduct ? 'Update Product' : 'Save & Publish'}
        </Button>
        <Button variant="outline" onClick={() => handleSave('draft')} disabled={saving || isUploading} size="lg" className="min-h-[48px]">
          {t(lang, 'saveDraft')}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving} size="lg" className="min-h-[48px]">
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
};
