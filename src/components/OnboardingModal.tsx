import React, { useState } from 'react';
import { Check, MailCheck, Plus, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { User } from '../types';

const SUGGESTED_SUBJECTS = [
  'Matemática',
  'Língua Portuguesa',
  'Física',
  'Química',
  'Biologia',
  'História',
  'Geografia',
  'Inglês',
];

interface OnboardingModalProps {
  user: User;
  verificationCodePreview?: string;
  onVerified: (updatedUser: User) => void;
  onComplete: (updatedUser: User) => void;
}

export function OnboardingModal({
  user,
  verificationCodePreview,
  onVerified,
  onComplete,
}: OnboardingModalProps) {
  const [selected, setSelected] = useState<string[]>(['Matemática', 'Língua Portuguesa']);
  const [customSubject, setCustomSubject] = useState('');
  const [verifyCode, setVerifyCode] = useState(verificationCodePreview || '');
  const [verifySuccess, setVerifySuccess] = useState(user.emailVerified);
  const [verifyError, setVerifyError] = useState('');
  const [finishError, setFinishError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleSubject = (name: string) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const addCustom = () => {
    const clean = customSubject.trim();
    if (clean.length < 2) return;
    if (!selected.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSelected((prev) => [...prev, clean]);
    }
    setCustomSubject('');
  };

  const handleVerifyEmail = async () => {
    setVerifyError('');
    if (!verifyCode.trim()) {
      setVerifyError('Insere o código de 6 dígitos.');
      return;
    }
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: user.email, code: verifyCode.trim() }),
      });
      setVerifySuccess(true);
      onVerified(res.user);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Código inválido.');
    }
  };

  const handleFinish = async () => {
    setFinishError('');
    setLoading(true);
    try {
      if (selected.length > 0) {
        await apiFetch('/api/subjects', {
          method: 'POST',
          body: JSON.stringify({ names: selected }),
        });
      }
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ onboardingCompleted: true }),
      });
      onComplete(res.user);
    } catch (err) {
      setFinishError(
        err instanceof Error ? err.message : 'Erro ao guardar disciplinas. Tenta novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-[#121216] border border-[#D4AF37]/30 p-6 sm:p-8 my-6 space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
            Configuração Inicial
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] mt-1">
            Conta criada com sucesso! Bem-vindo ao ESTUDA+.
          </h2>
          <p className="mt-2 text-sm text-[#A1A1AA]">
            Olá, <strong className="text-[#F5F5F7]">{user.fullName}</strong> ({user.gradeLevel}).
            Escolhe as tuas disciplinas para começarmos a preparar os teus estudos.
          </p>
        </div>

        {/* Email verification box */}
        {!verifySuccess ? (
          <div className="p-4 rounded-xl bg-[#18181D] border border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#D4AF37]">
              <MailCheck className="w-4 h-4" />
              <span>Verificação de Email ({user.email})</span>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              Confirma o teu email com o código de 6 dígitos gerado para a tua conta:
              {verificationCodePreview && (
                <span className="ml-2 font-mono font-bold text-[#F5F5F7]">
                  {verificationCodePreview}
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="Código de 6 dígitos"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-[#0A0A0C] border border-white/15 text-sm font-mono text-[#F5F5F7] min-h-[40px]"
              />
              <button
                type="button"
                onClick={handleVerifyEmail}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0A0A0C] font-semibold text-xs min-h-[40px] whitespace-nowrap"
              >
                Verificar email
              </button>
            </div>
            {verifyError && <p className="text-xs text-[#F87171]">{verifyError}</p>}
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-300">
            <Check className="w-4 h-4 shrink-0" />
            <span>Email verificado com sucesso.</span>
          </div>
        )}

        {/* Subject selection */}
        <div>
          <h3 className="text-sm font-semibold text-[#F5F5F7] mb-3">
            Seleciona as disciplinas que frequentas:
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {SUGGESTED_SUBJECTS.map((subj) => {
              const active = selected.includes(subj);
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => toggleSubject(subj)}
                  className={`px-3 py-2.5 rounded-xl text-left text-xs font-medium border transition-colors min-h-[44px] flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5F5F7]'
                      : 'bg-[#0A0A0C] border-white/10 text-[#A1A1AA] hover:border-white/25'
                  }`}
                >
                  <span className="truncate">{subj}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Custom subjects already added beyond presets */}
          {selected.filter((s) => !SUGGESTED_SUBJECTS.includes(s)).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {selected
                .filter((s) => !SUGGESTED_SUBJECTS.includes(s))
                .map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => toggleSubject(subj)}
                    className="px-3 py-1.5 rounded-lg bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#F5F5F7] flex items-center gap-1.5"
                  >
                    <span>{subj}</span>
                    <span className="text-[#FCA5A5]">×</span>
                  </button>
                ))}
            </div>
          )}

          {/* Manual add */}
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={customSubject}
              onChange={(e) => setCustomSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder="Adicionar outra disciplina manualmente (ex: Filosofia, Desenho)..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[42px]"
            />
            <button
              type="button"
              onClick={addCustom}
              className="px-4 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </div>
        </div>

        {finishError && (
          <div className="p-3 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
            {finishError}
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-white/10">
          <span className="text-xs text-[#A1A1AA]">
            {selected.length} {selected.length === 1 ? 'disciplina selecionada' : 'disciplinas selecionadas'}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={handleFinish}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm min-h-[46px] transition-colors disabled:opacity-60"
          >
            {loading ? 'A guardar...' : 'Começar a estudar'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
