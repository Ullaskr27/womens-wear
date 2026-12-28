import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, Share2, ExternalLink } from 'lucide-react';
import { Language, StoreSettings } from '../lib/types';
import { getWhatsAppBaseUrl } from '../lib/utils';
import { t } from '../lib/i18n';
import { Button } from './ui';

interface QrCodeCardsProps {
  settings: StoreSettings;
  lang: Language;
  toast: (msg: string) => void;
  compact?: boolean;
}

interface QrItemState {
  key: 'whatsapp' | 'location';
  title: string;
  subtitle: string;
  url: string;
  dataUrl: string;
  filename: string;
}

export const QrCodeCards: React.FC<QrCodeCardsProps> = ({ settings, lang, toast, compact = false }) => {
  const waUrl = getWhatsAppBaseUrl(settings.whatsappNumber || '919900358149');
  const mapsUrl = settings.mapsUrl || 'https://maps.app.goo.gl/NdFJgX8qUdAcqDBM9';
  const [waDataUrl, setWaDataUrl] = useState('');
  const [mapsDataUrl, setMapsDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const opts = {
      width: 512,
      margin: 4,
      errorCorrectionLevel: 'H' as const,
      color: { dark: '#242424', light: '#FFFFFF' },
    };
    QRCode.toDataURL(waUrl, opts)
      .then((u) => {
        if (active) setWaDataUrl(u);
      })
      .catch(() => {});
    QRCode.toDataURL(mapsUrl, opts)
      .then((u) => {
        if (active) setMapsDataUrl(u);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [waUrl, mapsUrl]);

  const items: QrItemState[] = [
    {
      key: 'whatsapp',
      title: t(lang, 'scanWhatsApp'),
      subtitle: waUrl,
      url: waUrl,
      dataUrl: waDataUrl,
      filename: `${settings.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-whatsapp-qr.png`,
    },
    {
      key: 'location',
      title: t(lang, 'scanLocation'),
      subtitle: mapsUrl,
      url: mapsUrl,
      dataUrl: mapsDataUrl,
      filename: `${settings.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-location-qr.png`,
    },
  ];

  const handleDownload = (item: QrItemState) => {
    if (!item.dataUrl) return;
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = item.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast(lang === 'kn' ? 'QR ಕೋಡ್ ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ' : 'QR code PNG downloaded.');
  };

  const handlePrint = (item: QrItemState) => {
    if (!item.dataUrl) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.title = item.title;
    const style = doc.createElement('style');
    style.textContent =
      'body{font-family:Georgia,serif;text-align:center;padding:36px;color:#242424;}h1{color:#722F37;margin-bottom:4px;}p.sub{margin-top:0;color:#555;}img{width:280px;height:280px;border:1px solid #ddd;padding:12px;background:#fff;}p.url{font-size:12px;color:#555;word-break:break-all;margin-top:16px;}';
    doc.head.appendChild(style);

    const heading = doc.createElement('h1');
    heading.textContent = settings.businessName;
    const sub = doc.createElement('p');
    sub.className = 'sub';
    sub.textContent = item.title;
    const img = doc.createElement('img');
    img.src = item.dataUrl;
    img.alt = item.title;
    const urlText = doc.createElement('p');
    urlText.className = 'url';
    urlText.textContent = item.url;

    doc.body.appendChild(heading);
    doc.body.appendChild(sub);
    doc.body.appendChild(img);
    doc.body.appendChild(urlText);

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    };

    img.onload = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      cleanup();
    };
    if (img.complete) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      cleanup();
    }
  };

  const handleShare = async (item: QrItemState) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${settings.businessName} — ${item.title}`,
          text: `${settings.businessName}: ${item.title}`,
          url: item.url,
        });
        return;
      } catch {
        // fallback below
      }
    }
    try {
      await navigator.clipboard.writeText(item.url);
      toast(t(lang, 'copied'));
    } catch {
      toast(item.url);
    }
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2'} gap-5`}>
      {items.map((item) => (
        <div
          key={item.key}
          className="bg-white border border-[#242424]/10 rounded-2xl p-5 sm:p-6 flex flex-col items-center text-center gap-4"
        >
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block bg-white p-3 rounded-xl border border-[#242424]/10 shadow-xs hover:border-[#722F37]/40 transition-colors"
            title={item.title}
          >
            {item.dataUrl ? (
              <img
                src={item.dataUrl}
                alt={item.title}
                className={`${compact ? 'w-36 h-36' : 'w-44 h-44 sm:w-48 sm:h-48'} object-contain`}
              />
            ) : (
              <div className={`${compact ? 'w-36 h-36' : 'w-44 h-44'} animate-pulse bg-[#F5EFE6] rounded`} />
            )}
          </a>
          <div className="space-y-1 max-w-xs">
            <h3 className="font-serif text-lg text-[#722F37]">{item.title}</h3>
            <p className="text-[11px] text-[#242424]/55 break-all">{item.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            <Button size="sm" variant="outline" onClick={() => handleDownload(item)}>
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => handlePrint(item)}>
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'kn' ? 'ಪ್ರಿಂಟ್' : 'Print'}</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleShare(item)}>
              <Share2 className="w-3.5 h-3.5" />
              <span>{t(lang, 'share')}</span>
            </Button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#722F37] hover:underline px-2 min-h-[36px]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{lang === 'kn' ? 'ತೆರೆಯಿರಿ' : 'Open'}</span>
            </a>
          </div>
        </div>
      ))}
    </div>
  );
};
