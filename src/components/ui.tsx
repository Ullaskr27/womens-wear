import React, { useState } from 'react';
import { X, Download, WifiOff } from 'lucide-react';
import { cn } from '../lib/utils';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold' | 'whatsapp';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button: React.FC<ButtonProps> = ({
  className,
  variant = 'primary',
  size = 'md',
  ...props
}) => {
  const variants = {
    primary: 'bg-[#722F37] text-[#FFFDF7] hover:bg-[#562127] border border-transparent',
    secondary: 'bg-[#F8E8E8] text-[#722F37] hover:bg-[#efd8d8] border border-transparent',
    outline: 'bg-transparent text-[#242424] border border-[#242424]/18 hover:border-[#722F37] hover:text-[#722F37]',
    ghost: 'bg-transparent text-[#242424]/75 hover:bg-[#F8E8E8]/60 hover:text-[#722F37]',
    danger: 'bg-[#9E2A2B] text-white hover:bg-[#7f1f20]',
    gold: 'bg-[#C6A75E] text-[#242424] hover:bg-[#b5964d]',
    whatsapp: 'bg-[#1D6F42] text-white hover:bg-[#175b35]',
  };
  const sizes = {
    sm: 'px-3.5 py-2 text-xs min-h-[36px]',
    md: 'px-5 py-2.5 text-sm min-h-[42px]',
    lg: 'px-7 py-3 text-sm min-h-[48px]',
    icon: 'p-2.5 min-h-[40px] min-w-[40px]',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6A75E]',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className, ...props }) => (
  <input
    className={cn(
      'w-full rounded-lg border border-[#242424]/15 bg-white px-3.5 py-2.5 text-sm text-[#242424] placeholder:text-[#242424]/40 focus:border-[#722F37] focus:outline-none min-h-[44px] transition-colors',
      className,
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className, ...props }) => (
  <select
    className={cn(
      'w-full rounded-lg border border-[#242424]/15 bg-white px-3.5 py-2.5 text-sm text-[#242424] focus:border-[#722F37] focus:outline-none min-h-[44px] transition-colors',
      className,
    )}
    {...props}
  />
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className, ...props }) => (
  <textarea
    className={cn(
      'w-full rounded-lg border border-[#242424]/15 bg-white px-3.5 py-2.5 text-sm text-[#242424] placeholder:text-[#242424]/40 focus:border-[#722F37] focus:outline-none transition-colors',
      className,
    )}
    {...props}
  />
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-lg bg-[#EAE3D7]/60', className)} />
);

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export const Modal: React.FC<ModalProps> = ({ open, onClose, title, children, maxWidth = 'max-w-xl' }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#242424]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={cn(
          'w-full bg-[#FFFDF7] border border-[#242424]/10 rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden',
          maxWidth,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#242424]/8 shrink-0">
          <h3 className="font-serif text-xl text-[#242424]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#242424]/60 hover:bg-[#F8E8E8] hover:text-[#722F37] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ label?: string; className?: string }> = ({
  label = 'Install App',
  className,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button variant="outline" size="sm" onClick={install} className={className}>
        <Download className="w-4 h-4" />
        <span>{label}</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => setShowIOS(true)} className={className}>
          <Download className="w-4 h-4" />
          <span>{label}</span>
        </Button>
        <Modal open={showIOS} onClose={() => setShowIOS(false)} title="Install on iPhone / iPad" maxWidth="max-w-sm">
          <p className="text-sm text-[#242424]/80 leading-relaxed mb-4">
            1. Tap the <strong>Share</strong> icon in Safari.<br />
            2. Scroll down and select <strong>Add to Home Screen</strong>.
          </p>
          <Button className="w-full" onClick={() => setShowIOS(false)}>
            Got it
          </Button>
        </Modal>
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC<{ text: string }> = ({ text }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex items-center gap-2.5 rounded-lg bg-[#242424] text-[#FFFDF7] px-4 py-3 text-xs shadow-lg">
      <WifiOff className="w-4 h-4 text-[#C6A75E] shrink-0" />
      <span>{text}</span>
    </div>
  );
};
