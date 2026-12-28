import React, { useState } from 'react';
import { Heart, MessageCircle, Share2 } from 'lucide-react';
import { Language, PublicProduct, StoreSettings } from '../lib/types';
import { buildWhatsAppUrl, calculateDiscountPercent, formatINR } from '../lib/utils';
import { t } from '../lib/i18n';
import { TextileCardVisual } from './TextileCardVisual';

interface ProductCardProps {
  product: PublicProduct;
  settings: StoreSettings;
  lang: Language;
  isWishlisted: boolean;
  onOpen: (product: PublicProduct) => void;
  onToggleWishlist: (product: PublicProduct) => void;
  onWhatsAppClick: (product: PublicProduct) => void;
  onShare: (product: PublicProduct) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  settings,
  lang,
  isWishlisted,
  onOpen,
  onToggleWishlist,
  onWhatsAppClick,
  onShare,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const title = lang === 'kn' && product.nameKn ? product.nameKn : product.name;
  const discount = calculateDiscountPercent(product.sellingPrice, product.originalPrice);
  const threshold = product.lowStockThreshold ?? settings.lowStockThreshold ?? 2;
  const isLow = product.availableQty > 0 && product.availableQty <= threshold;
  const hasPhoto = product.images && product.images.length > 0 && !imgFailed;
  const productUrl = `${window.location.origin}/?product=${encodeURIComponent(product.id)}`;
  const waUrl = buildWhatsAppUrl({
    whatsappNumber: settings.whatsappNumber,
    businessName: lang === 'kn' && settings.businessNameKn ? settings.businessNameKn : settings.businessName,
    productName: title,
    sku: product.sku,
    price: product.sellingPrice,
    color: product.colors?.[0],
    size: product.sizes?.[0],
    quantity: 1,
    productUrl,
    language: lang,
  });

  return (
    <article className="group flex flex-col bg-white border border-[#242424]/8 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-20px_rgba(114,47,55,0.28)]">
      {/* Media frame 3:4 uniform aspect */}
      <div className="relative aspect-[3/4] w-full bg-[#F5EFE6] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="block w-full h-full text-left cursor-pointer"
          aria-label={title}
        >
          {hasPhoto ? (
            <img
              src={product.images[0]}
              alt={title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <TextileCardVisual
              name={title}
              fabric={product.fabric}
              sku={product.sku}
              palette={product.swatchPalette}
              pattern={product.weavePattern}
              className="transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            />
          )}
        </button>

        {/* Quiet top-left single text indicator (no pill clutter) */}
        {(product.isBackInStock || product.isNewArrival || isLow) && (
          <div className="absolute top-3 left-3 pointer-events-none">
            <span
              className={`inline-block backdrop-blur-xs text-[11px] font-medium px-2.5 py-1 rounded tracking-wide ${
                product.isBackInStock && !isLow
                  ? 'bg-[#1D6F42]/92 text-white'
                  : 'bg-[#FFFDF7]/92 text-[#722F37]'
              }`}
            >
              {isLow
                ? `${product.availableQty} ${t(lang, 'onlyLeft')}`
                : product.isBackInStock
                  ? t(lang, 'backInStock')
                  : t(lang, 'newBadge')}
            </span>
          </div>
        )}

        {/* Top-right compact icon actions */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => onToggleWishlist(product)}
            aria-label={t(lang, 'wishlist')}
            className="w-9 h-9 rounded-full bg-[#FFFDF7]/92 backdrop-blur-xs flex items-center justify-center text-[#242424]/75 hover:text-[#722F37] transition-colors cursor-pointer"
          >
            <Heart
              className="w-4 h-4"
              fill={isWishlisted ? '#722F37' : 'none'}
              stroke={isWishlisted ? '#722F37' : 'currentColor'}
            />
          </button>
          <button
            type="button"
            onClick={() => onShare(product)}
            aria-label={t(lang, 'share')}
            className="w-9 h-9 rounded-full bg-[#FFFDF7]/92 backdrop-blur-xs flex items-center justify-center text-[#242424]/75 hover:text-[#722F37] transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content block tuned for crisp 2-per-row mobile & 4-per-row desktop */}
      <div className="flex flex-col flex-1 p-3 sm:p-4 lg:p-5">
        <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-[#242424]/55 mb-1 truncate">
          <span className="truncate">{product.categoryName || product.categoryGroup}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums shrink-0">{product.sku}</span>
          {product.isDemo && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="text-[#8E6F2D] hidden sm:inline">Sample</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpen(product)}
          className="text-left font-serif text-sm sm:text-[17px] leading-snug text-[#242424] hover:text-[#722F37] transition-colors mb-1.5 line-clamp-2 cursor-pointer"
        >
          {title}
        </button>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-2 tabular-nums">
          <span className="text-sm sm:text-[16px] font-semibold text-[#242424]">
            {formatINR(product.sellingPrice)}
          </span>
          {product.originalPrice && product.originalPrice > product.sellingPrice && (
            <span className="text-[11px] sm:text-xs text-[#242424]/45 line-through">
              {formatINR(product.originalPrice)}
            </span>
          )}
          {discount > 0 && (
            <span className="text-[11px] sm:text-xs font-medium text-[#722F37]">
              {discount}% off
            </span>
          )}
        </div>

        <div className="text-[10px] sm:text-xs text-[#242424]/60 mb-3 flex flex-wrap items-center gap-x-1 gap-y-0.5">
          {product.colors?.length > 0 && <span className="truncate max-w-[90px] sm:max-w-none">{product.colors[0]}</span>}
          {product.sizes?.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{product.sizes.length === 1 ? product.sizes[0] : `${product.sizes[0]}–${product.sizes[product.sizes.length - 1]}`}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className={isLow ? 'text-[#9A5B13] font-medium' : 'text-[#1D6F42]'}>
            {isLow ? t(lang, 'lowStock') : t(lang, 'inStock')}
          </span>
        </div>

        <div className="mt-auto">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onWhatsAppClick(product)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B8A47] hover:bg-[#157039] text-white text-[11px] sm:text-xs font-medium py-2.5 px-2.5 sm:px-4 min-h-[44px] transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{t(lang, 'enquireWhatsApp')}</span>
          </a>
        </div>
      </div>
    </article>
  );
};
