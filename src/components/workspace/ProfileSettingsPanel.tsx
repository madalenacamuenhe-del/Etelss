import React, { useState } from 'react';
import { Camera, CheckCircle2, KeyRound, Save } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { User } from '../../types';
import { StudentAvatar } from '../BrandMark';

const GRADE_OPTIONS = [
  '7.ª Classe',
  '8.ª Classe',
  '9.ª Classe',
  '10.ª Classe',
  '11.ª Classe',
  '12.ª Classe',
  'Pré-Universitário',
  'Ensino Superior',
  'Outro',
];

interface ProfileSettingsPanelProps {
  user: User;
  onUserUpdated: (user: User) => void;
}

export function ProfileSettingsPanel({
  user,
  onUserUpdated,
}: ProfileSettingsPanelProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [gradeLevel, setGradeLevel] = useState(user.gradeLevel);
  const [school, setSchool] = useState(user.school);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Seleciona um ficheiro de imagem válido.');
      return;
    }

    // Resize photo cleanly in browser canvas so it stays lightweight
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 256;
      const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setSaving(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, gradeLevel, school, avatarUrl }),
      });
      onUserUpdated(res.user);
      setStatusMsg('Perfil atualizado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar perfil.');
    } finally {
      setSaving(false);
    }
  };

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  const [verificationCode, setVerificationCode] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState('');

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr('');
    setPwdMsg('');
    if (newPassword.length < 6) {
      setPwdErr('A nova palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwdErr('As palavras-passe não coincidem.');
      return;
    }
    setChangingPwd(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setPwdMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPwdErr(err instanceof Error ? err.message : 'Erro ao alterar palavra-passe.');
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
          Perfil do Estudante
        </h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Atualiza os teus dados escolares e mantém a tua conta protegida.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/35 text-sm text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-5"
      >
        <div className="flex items-center gap-4">
          <StudentAvatar name={fullName || user.fullName} avatarUrl={avatarUrl} size="lg" />
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] cursor-pointer min-h-[38px]">
              <Camera className="w-4 h-4 text-[#D4AF37]" />
              Alterar foto de perfil
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
            <p className="text-xs text-[#71717A]">
              @{user.username} · {user.email} ·{' '}
              <span className={user.emailVerified ? 'text-emerald-400' : 'text-[#FDE68A]'}>
                {user.emailVerified ? 'Email verificado' : 'Email por verificar'}
              </span>
            </p>
          </div>
        </div>

        {!user.emailVerified && (
          <div className="p-4 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#FDE68A]">
                Confirma o teu endereço de email para proteger a recuperação da tua conta.
              </p>
              <button
                type="button"
                disabled={resendingCode}
                onClick={async () => {
                  setResendingCode(true);
                  setVerifyFeedback('');
                  try {
                    const res = await apiFetch<{ message: string; verificationCodePreview?: string }>(
                      '/api/auth/resend-verification',
                      { method: 'POST' }
                    );
                    if (res.verificationCodePreview) {
                      setVerificationCode(res.verificationCodePreview);
                    }
                    setVerifyFeedback(res.message);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Erro ao reenviar código.');
                  } finally {
                    setResendingCode(false);
                  }
                }}
                className="text-xs font-semibold text-[#D4AF37] hover:underline"
              >
                {resendingCode ? 'A gerar código...' : 'Gerar código de verificação'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.toUpperCase())}
                placeholder="Código de verificação"
                className="px-3 py-2 rounded-lg bg-[#0A0A0C] border border-white/15 text-xs text-[#F5F5F7] font-mono min-h-[38px]"
              />
              <button
                type="button"
                disabled={verifyingEmail || !verificationCode.trim()}
                onClick={async () => {
                  setVerifyingEmail(true);
                  setError('');
                  try {
                    const res = await apiFetch<{ user: User; message: string }>(
                      '/api/auth/verify-email',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          email: user.email,
                          code: verificationCode.trim(),
                        }),
                      }
                    );
                    onUserUpdated(res.user);
                    setVerifyFeedback(res.message);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Código inválido.');
                  } finally {
                    setVerifyingEmail(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0A0A0C] text-xs font-semibold min-h-[38px] disabled:opacity-50"
              >
                {verifyingEmail ? 'A verificar...' : 'Confirmar email'}
              </button>
            </div>
            {verifyFeedback && <p className="text-xs text-[#D4D4D8]">{verifyFeedback}</p>}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Nome completo
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Classe que frequenta
            </label>
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            >
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
            Escola (opcional)
          </label>
          <input
            type="text"
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            placeholder="Nome da escola"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
          <span className="text-xs text-[#A1A1AA] inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
            Método de acesso:{' '}
            <strong className="text-[#F5F5F7]">
              {user.authProvider === 'google'
                ? 'Google'
                : user.authProvider === 'facebook'
                  ? 'Facebook'
                  : 'Email e palavra-passe'}
            </strong>
          </span>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm min-h-[42px] disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'A guardar...' : 'Guardar alterações'}
          </button>
        </div>
      </form>

      {/* Change Password Section */}
      <form
        onSubmit={handleChangePassword}
        className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-4"
      >
        <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
          Alterar palavra-passe
        </h2>
        {pwdErr && (
          <div className="p-3 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
            {pwdErr}
          </div>
        )}
        {pwdMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/35 text-xs text-emerald-300">
            {pwdMsg}
          </div>
        )}

        {user.authProvider === 'email' && (
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Palavra-passe atual
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            />
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Nova palavra-passe
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Confirmar nova palavra-passe
            </label>
            <input
              type="password"
              required
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repete a nova palavra-passe"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={changingPwd}
            className="px-5 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] min-h-[42px] disabled:opacity-60"
          >
            {changingPwd ? 'A atualizar...' : 'Atualizar palavra-passe'}
          </button>
        </div>
      </form>
    </div>
  );
}
