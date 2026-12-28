import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Heart, Share2, MessageCircle, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { Language, PublicProduct, StoreSettings } from '../lib/types';
import { buildWhatsAppUrl, calculateDiscountPercent, formatINR } from '../lib/utils';
import { t } from '../lib/i18n';
import { TextileCardVisual } from './TextileCardVisual';

interface Props {
  product: PublicProduct | null;
  related: PublicProduct[];
  settings: StoreSettings;
  lang: Language;
  isWishlisted: boolean;
  onClose: () => void;
  onSelectProduct: (p: PublicProduct) => void;
  onToggleWishlist: (p: PublicProduct) => void;
  onWhatsAppClick: (p: PublicProduct) => void;
  onShare: (p: PublicProduct) => void;
}

export const ProductDetailModal: React.FC<Props> = ({
  product,
  related,
  settings,
  lang,
  isWishlisted,
  onClose,
  onSelectProduct,
  onToggleWishlist,
  onWhatsAppClick,
  onShare,
}) => {
  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    if (product) {
      setActiveImage(0);
      setSelectedColor(product.colors?.[0] || '');
      setSelectedSize(product.sizes?.[0] || '');
      setQuantity(1);
      setZoomed(false);
      setFullscreen(false);
      setFailedImages({});
    }
  }, [product?.id]);

  if (!product) return null;

  const title = lang === 'kn' && product.nameKn ? product.nameKn : product.name;
  const description =
    lang === 'kn' && product.descriptionKn ? product.descriptionKn : product.description;
  const discount = calculateDiscountPercent(product.sellingPrice, product.originalPrice);
  const images = product.images || [];
  const hasPhotos = images.length > 0 && !failedImages[activeImage];
  const productUrl = `${window.location.origin}/?product=${encodeURIComponent(product.id)}`;
  const waUrl = buildWhatsAppUrl({
    whatsappNumber: settings.whatsappNumber,
    businessName: lang === 'kn' && settings.businessNameKn ? settings.businessNameKn : settings.businessName,
    productName: title,
    sku: product.sku,
    price: product.sellingPrice,
    color: selectedColor,
    size: selectedSize,
    quantity,
    productUrl,
    language: lang,
  });
  const threshold = product.lowStockThreshold ?? settings.lowStockThreshold ?? 2;
  const isLow = product.availableQty > 0 && product.availableQty <= threshold;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#242424]/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#FFFDF7] rounded-t-2xl sm:rounded-2xl max-h-[94vh] overflow-y-auto border border-[#242424]/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 py-3.5 bg-[#FFFDF7]/95 backdrop-blur-sm border-b border-[#242424]/8">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#242424]/70 hover:text-[#722F37] flex items-center gap-1.5 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t(lang, 'backToShop')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#242424]/60 hover:bg-[#F8E8E8] hover:text-[#722F37] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 lg:gap-8 p-5 sm:p-8 items-start">
          {/* Swipeable / Zoomable Image Gallery */}
          <div className="space-y-3">
            <div
              className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#F5EFE6]"
              onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
              onTouchEnd={(e) => {
                if (touchStartX === null || images.length <= 1) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                const delta = endX - touchStartX;
                if (Math.abs(delta) > 45) {
                  setZoomed(false);
                  setActiveImage((i) =>
                    delta < 0
                      ? (i + 1) % images.length
                      : (i - 1 + images.length) % images.length,
                  );
                }
                setTouchStartX(null);
              }}
            >
              {hasPhotos ? (
                <img
                  src={images[activeImage]}
                  alt={title}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, [activeImage]: true }))}
                  onClick={() => setZoomed((z) => !z)}
                  className={`w-full h-full object-cover transition-transform duration-300 cursor-zoom-in ${
                    zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
                  }`}
                />
              ) : (
                <TextileCardVisual
                  name={title}
                  fabric={product.fabric}
                  sku={product.sku}
                  palette={product.swatchPalette}
                  pattern={product.weavePattern}
                />
              )}

              {hasPhotos && (
                <div className="absolute bottom-3 left-3 bg-[#242424]/75 text-white text-[11px] font-medium px-2.5 py-1 rounded tabular-nums">
                  {activeImage + 1}/{images.length}
                </div>
              )}

              {hasPhotos && (
                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFullscreen(true)}
                    aria-label="Full screen view"
                    className="w-10 h-10 rounded-full bg-[#FFFDF7]/92 text-[#242424] flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    aria-label="Toggle zoom"
                    className="w-10 h-10 rounded-full bg-[#FFFDF7]/92 text-[#242424] flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                  </button>
                </div>
              )}

              {hasPhotos && images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setZoomed(false);
                      setActiveImage((i) => (i - 1 + images.length) % images.length);
                    }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#FFFDF7]/92 flex items-center justify-center cursor-pointer"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoomed(false);
                      setActiveImage((i) => (i + 1) % images.length);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#FFFDF7]/92 flex items-center justify-center cursor-pointer"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {hasPhotos && images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => {
                      setActiveImage(idx);
                      setZoomed(false);
                    }}
                    className={`w-16 h-20 rounded-lg overflow-hidden shrink-0 border-2 transition-colors cursor-pointer ${
                      activeImage === idx ? 'border-[#722F37]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase / Enquiry Module */}
          <div className="mt-6 lg:mt-0 space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#242424]/55 mb-2">
                <span>{product.categoryName || product.categoryGroup}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{product.sku}</span>
                <span aria-hidden="true">·</span>
                <span className={isLow ? 'text-[#9A5B13] font-medium' : 'text-[#1D6F42]'}>
                  {product.availableQty} {t(lang, 'onlyLeft')}
                </span>
              </div>
              <h2 className="font-serif text-3xl text-[#242424] leading-tight mb-3">{title}</h2>
              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-semibold text-[#722F37]">
                  {formatINR(product.sellingPrice)}
                </span>
                {product.originalPrice && product.originalPrice > product.sellingPrice && (
                  <span className="text-base text-[#242424]/45 line-through">
                    {formatINR(product.originalPrice)}
                  </span>
                )}
                {discount > 0 && (
                  <span className="text-sm font-medium text-[#1D6F42]">{discount}% off</span>
                )}
              </div>
            </div>

            {description && (
              <p className="text-sm text-[#242424]/75 leading-relaxed max-w-[60ch]">{description}</p>
            )}

            <dl className="grid grid-cols-2 gap-4 py-4 border-y border-[#242424]/8 text-sm">
              <div>
                <dt className="text-xs text-[#242424]/50 mb-0.5">{t(lang, 'fabric')}</dt>
                <dd className="font-medium text-[#242424]">{product.fabric || 'Handpicked blend'}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#242424]/50 mb-0.5">{t(lang, 'availableQty')}</dt>
                <dd className="font-medium text-[#242424] tabular-nums">{product.availableQty}</dd>
              </div>
            </dl>

            {product.colors?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-[#242424]/70 mb-2">{t(lang, 'colour')}</p>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      className={`px-3.5 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                        selectedColor === c
                          ? 'border-[#722F37] bg-[#F8E8E8] text-[#722F37] font-medium'
                          : 'border-[#242424]/15 bg-white text-[#242424]/80 hover:border-[#722F37]/50'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.sizes?.length > 0 && (
              <div>
                <p className="text-xs font-medium text-[#242424]/70 mb-2">{t(lang, 'size')}</p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSize(s)}
                      className={`min-w-[52px] px-3.5 py-2 rounded-lg text-xs border transition-colors cursor-pointer ${
                        selectedSize === s
                          ? 'border-[#722F37] bg-[#722F37] text-[#FFFDF7] font-medium'
                          : 'border-[#242424]/15 bg-white text-[#242424]/80 hover:border-[#722F37]/50'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#242424]/70">Qty</span>
              <div className="inline-flex items-center border border-[#242424]/15 rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-2 text-sm hover:bg-[#F8E8E8] cursor-pointer"
                >
                  −
                </button>
                <span className="px-4 text-sm font-medium tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.availableQty, q + 1))}
                  className="px-3.5 py-2 text-sm hover:bg-[#F8E8E8] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onWhatsAppClick(product)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B8A47] hover:bg-[#157039] text-white text-sm font-medium py-3.5 px-6 min-h-[48px] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t(lang, 'enquireWhatsApp')}</span>
              </a>
              <button
                type="button"
                onClick={() => onToggleWishlist(product)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#242424]/18 bg-white hover:border-[#722F37] text-[#242424] text-sm px-4 min-h-[48px] cursor-pointer"
              >
                <Heart
                  className="w-4 h-4"
                  fill={isWishlisted ? '#722F37' : 'none'}
                  stroke={isWishlisted ? '#722F37' : 'currentColor'}
                />
                <span className="sm:hidden">{t(lang, 'wishlist')}</span>
              </button>
              <button
                type="button"
                onClick={() => onShare(product)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#242424]/18 bg-white hover:border-[#722F37] text-[#242424] text-sm px-4 min-h-[48px] cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span className="sm:hidden">{t(lang, 'share')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <div className="px-5 sm:px-8 pb-8 pt-4 border-t border-[#242424]/8">
            <h3 className="font-serif text-xl text-[#242424] mb-4">{t(lang, 'relatedProducts')}</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {related.slice(0, 4).map((item) => {
                const relTitle = lang === 'kn' && item.nameKn ? item.nameKn : item.name;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item)}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-[#F5EFE6] mb-2">
                      {item.images?.[0] ? (
                        <img
                          src={item.images[0]}
                          alt={relTitle}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <TextileCardVisual
                          name={relTitle}
                          fabric={item.fabric}
                          sku={item.sku}
                          palette={item.swatchPalette}
                          pattern={item.weavePattern}
                        />
                      )}
                    </div>
                    <p className="font-serif text-sm text-[#242424] line-clamp-1">{relTitle}</p>
                    <p className="text-xs font-medium text-[#722F37] tabular-nums">
                      {formatINR(item.sellingPrice)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Full-Screen Image Lightbox */}
      {fullscreen && hasPhotos && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setFullscreen(false)}
          onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            if (touchStartX === null || images.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX;
            const delta = endX - touchStartX;
            if (Math.abs(delta) > 45) {
              setZoomed(false);
              setActiveImage((i) =>
                delta < 0 ? (i + 1) % images.length : (i - 1 + images.length) % images.length,
              );
            }
            setTouchStartX(null);
          }}
        >
          <div className="w-full flex items-center justify-between text-white text-sm px-2 pb-3 max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <span className="tabular-nums">{activeImage + 1}/{images.length} · {title}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center text-white cursor-pointer"
                aria-label="Zoom image"
              >
                {zoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center text-white cursor-pointer"
                aria-label="Close fullscreen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="relative flex-1 w-full max-w-5xl flex items-center justify-center overflow-auto" onClick={(e) => e.stopPropagation()}>
            <img
              src={images[activeImage]}
              alt={title}
              decoding="async"
              referrerPolicy="no-referrer"
              onClick={() => setZoomed((z) => !z)}
              className={`max-h-[82vh] max-w-full object-contain transition-transform duration-200 cursor-zoom-in ${
                zoomed ? 'scale-175 cursor-zoom-out' : 'scale-100'
              }`}
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setActiveImage((i) => (i - 1 + images.length) % images.length);
                  }}
                  aria-label="Previous"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setActiveImage((i) => (i + 1) % images.length);
                  }}
                  aria-label="Next"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
