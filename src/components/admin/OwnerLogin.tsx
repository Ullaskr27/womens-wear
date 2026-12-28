import React, { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { ArrowLeft, Lock, Mail } from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import { Button, Input } from '../ui';

interface OwnerLoginProps {
  businessName: string;
  onBack: () => void;
  toast: (msg: string) => void;
}

export const OwnerLogin: React.FC<OwnerLoginProps> = ({ businessName, onBack, toast }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'login' | 'reset'>('login');

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : 'Authentication failed.';
    if (msg.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In below or enable Email/Password under Authentication → Sign-in method.';
    }
    if (msg.includes('popup-blocked')) {
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and tap again.';
    }
    if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
      return 'Sign-in was cancelled before finishing. Tap "Continue with Google" to try again.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
      return 'Incorrect email or password. Please check and try again, or use Google Sign-In.';
    }
    if (msg.includes('too-many-requests')) {
      return 'Too many attempts. Please wait a few minutes and try again.';
    }
    if (msg.includes('network-request-failed')) {
      return 'Network connection lost. Please check mobile data or Wi-Fi and try again.';
    }
    return msg;
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        toast('Password reset email sent if the account exists.');
        setMode('login');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-[#242424]/10 rounded-2xl p-7 sm:p-9">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-[#242424]/60 hover:text-[#722F37] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {businessName}</span>
        </button>

        <div className="mb-7">
          <div className="w-11 h-11 rounded-xl bg-[#F8E8E8] text-[#722F37] flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-serif text-3xl text-[#242424] mb-1.5">Owner Dashboard</h1>
          <p className="text-sm text-[#242424]/65 leading-relaxed">
            Private access for authorized store owners only. Public registration is disabled.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-lg bg-[#9E2A2B]/8 border border-[#9E2A2B]/20 text-xs text-[#7f1f20] leading-relaxed">
            {error}
          </div>
        )}

        <Button onClick={handleGoogleSignIn} disabled={busy} className="w-full mb-5" size="lg">
          <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
        </Button>

        <div className="relative my-5 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#242424]/10" />
          </div>
          <span className="relative bg-white px-3 text-[11px] uppercase tracking-wider text-[#242424]/45">
            Or email sign-in
          </span>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-[#242424]/70 mb-1">Email address</label>
            <Input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@example.com"
            />
          </div>

          {mode === 'login' && (
            <div>
              <label className="block text-xs text-[#242424]/70 mb-1">Password</label>
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          )}

          <Button type="submit" variant="outline" className="w-full" disabled={busy}>
            <Mail className="w-4 h-4" />
            <span>{mode === 'reset' ? 'Send Reset Link' : 'Sign in with Email'}</span>
          </Button>
        </form>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'reset' : 'login')}
            className="text-xs text-[#722F37] hover:underline cursor-pointer"
          >
            {mode === 'login' ? 'Forgot password?' : 'Return to sign in'}
          </button>
        </div>
      </div>
    </div>
  );
};
