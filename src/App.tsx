import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiFetch } from './lib/api';
import type { User } from './types';
import { AuthViews } from './components/AuthViews';
import { BrandMark } from './components/BrandMark';
import { DashboardShell } from './components/DashboardShell';
import { OnboardingModal } from './components/OnboardingModal';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [verificationPreview, setVerificationPreview] = useState<string | undefined>(
    undefined
  );

  // Detect password reset token in URL if arriving from a recovery link
  const params = new URLSearchParams(window.location.search);
  const resetTokenFromUrl = params.get('resetToken') || '';

  useEffect(() => {
    let mounted = true;
    const checkSession = async () => {
      try {
        const res = await apiFetch<{ user: User }>('/api/auth/me');
        if (mounted && res.user) {
          setUser(res.user);
          if (!res.user.onboardingCompleted) {
            setShowOnboarding(true);
          }
        }
      } catch {
        // Not signed in yet
      } finally {
        if (mounted) setCheckingSession(false);
      }
    };
    checkSession();
    return () => {
      mounted = false;
    };
  }, []);

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] flex flex-col items-center justify-center gap-4">
        <BrandMark size="lg" />
        <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
          <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
          <span>A preparar a tua área de estudos...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthViews
        initialResetToken={resetTokenFromUrl}
        onAuthenticated={(loggedInUser, extras) => {
          setUser(loggedInUser);
          if (extras?.verificationCodePreview) {
            setVerificationPreview(extras.verificationCodePreview);
          }
          if (extras?.justRegistered || !loggedInUser.onboardingCompleted) {
            setShowOnboarding(true);
          }
          if (resetTokenFromUrl) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  return (
    <>
      <DashboardShell
        user={user}
        onUserUpdated={(updated) => setUser(updated)}
        onLoggedOut={() => {
          setUser(null);
          setShowOnboarding(false);
          setVerificationPreview(undefined);
        }}
      />
      {showOnboarding && (
        <OnboardingModal
          user={user}
          verificationCodePreview={verificationPreview}
          onVerified={(updated) => setUser(updated)}
          onComplete={(updated) => {
            setUser(updated);
            setShowOnboarding(false);
          }}
        />
      )}
    </>
  );
}
