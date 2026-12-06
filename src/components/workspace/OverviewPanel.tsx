import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  MailWarning,
  Plus,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { DashboardData, User } from '../../types';
import { StudentAvatar } from '../BrandMark';

export type WorkspaceTab =
  | 'overview'
  | 'matrices'
  | 'study'
  | 'simulator'
  | 'plan'
  | 'tutor'
  | 'public_chat'
  | 'tutorial'
  | 'profile';

interface OverviewPanelProps {
  user: User;
  dashboard: DashboardData | null;
  loading: boolean;
  onNavigate: (tab: WorkspaceTab, context?: { matrixId?: string; topicId?: string }) => void;
  onUserUpdated: (user: User) => void;
}

export function OverviewPanel({
  user,
  dashboard,
  loading,
  onNavigate,
  onUserUpdated,
}: OverviewPanelProps) {
  const [verifyCode, setVerifyCode] = useState('');
  const [previewCode, setPreviewCode] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyErr, setVerifyErr] = useState('');

  const handleResend = async () => {
    setVerifyErr('');
    setVerifyMsg('');
    try {
      const res = await apiFetch<{ message: string; verificationCodePreview?: string }>(
        '/api/auth/resend-verification',
        { method: 'POST' }
      );
      setVerifyMsg(res.message);
      if (res.verificationCodePreview) {
        setPreviewCode(res.verificationCodePreview);
      }
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : 'Erro ao reenviar código.');
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyErr('');
    try {
      const res = await apiFetch<{ user: User; message: string }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: user.email, code: verifyCode.trim() }),
      });
      onUserUpdated(res.user);
      setVerifyMsg(res.message);
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : 'Código inválido.');
    }
  };

  const summary = dashboard?.summary || {
    subjectsCount: 0,
    matricesCount: 0,
    totalTopicsCount: 0,
    completedLessonsCount: 0,
    favoritesCount: 0,
    progressPercent: 0,
    averageScore20: null,
    examsCompletedCount: 0,
  };

  return (
    <div className="space-y-8">
      {/* Student Profile Header */}
      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <StudentAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="lg" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
              Olá, {user.fullName.split(' ')[0]}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#A1A1AA]">
              <span>{user.gradeLevel}</span>
              {user.school && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{user.school}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>@{user.username}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('matrices')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm transition-colors whitespace-nowrap min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            Nova Matriz
          </button>
          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-[#F5F5F7] font-semibold text-sm transition-colors whitespace-nowrap min-h-[42px]"
          >
            <ClipboardCheck className="w-4 h-4 text-[#DC2626]" />
            Fazer Simulado
          </button>
          <button
            type="button"
            onClick={() => onNavigate('public_chat')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-[#F5F5F7] font-semibold text-sm transition-colors whitespace-nowrap min-h-[42px]"
          >
            <Users className="w-4 h-4 text-[#D4AF37]" />
            Comentar ao Público
          </button>
        </div>
      </section>

      {/* Email Verification Prompt if unverified */}
      {!user.emailVerified && (
        <section className="p-5 rounded-2xl bg-[#18181D] border border-[#D4AF37]/35 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#D4AF37]">
              <MailWarning className="w-4 h-4 shrink-0" />
              <span>Confirma o teu endereço de email ({user.email})</span>
            </div>
            <button
              type="button"
              onClick={handleResend}
              className="text-xs font-semibold text-[#D4AF37] underline text-left sm:text-right"
            >
              Gerar código de verificação
            </button>
          </div>
          {previewCode && (
            <p className="text-xs text-[#D4D4D8]">
              Código gerado: <span className="font-mono font-bold text-[#D4AF37]">{previewCode}</span>
            </p>
          )}
          <form onSubmit={handleVerify} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="Insere o código de 6 dígitos"
              className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm font-mono text-[#F5F5F7] min-h-[40px]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A0A0C] font-semibold text-xs min-h-[40px]"
            >
              Confirmar Email
            </button>
          </form>
          {verifyMsg && <p className="text-xs text-emerald-400">{verifyMsg}</p>}
          {verifyErr && <p className="text-xs text-[#F87171]">{verifyErr}</p>}
        </section>
      )}

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#121216] border border-white/10">
          <p className="text-xs text-[#A1A1AA]">Disciplinas adicionadas</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F5F5F7] tabular-nums">
            {loading ? '—' : summary.subjectsCount}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-[#121216] border border-white/10">
          <p className="text-xs text-[#A1A1AA]">Matrizes enviadas</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#D4AF37] tabular-nums">
            {loading ? '—' : summary.matricesCount}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-[#121216] border border-white/10">
          <p className="text-xs text-[#A1A1AA]">Aulas concluídas</p>
          <p className="mt-2 font-mono text-3xl font-bold text-[#F5F5F7] tabular-nums">
            {loading ? '—' : `${summary.completedLessonsCount}/${summary.totalTopicsCount || 0}`}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-[#121216] border border-white/10">
          <p className="text-xs text-[#A1A1AA]">Progresso global</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-[#DC2626] tabular-nums">
              {loading ? '—' : `${summary.progressPercent}%`}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#DC2626] to-[#D4AF37] transition-all duration-300"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Two-Column Breakdown: Weak Topics & Recent Exams */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Topics needing attention */}
        <section className="lg:col-span-6 p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Temas que precisam de mais atenção
            </h2>
            <AlertTriangle className="w-4 h-4 text-[#D4AF37]" />
          </div>

          {!dashboard || dashboard.attentionTopics.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-white/10 rounded-xl px-4">
              <CheckCircle2 className="w-8 h-8 text-[#D4AF37]/70 mx-auto mb-2" />
              <p className="text-sm text-[#D4D4D8]">Sem alertas de revisão no momento.</p>
              <p className="text-xs text-[#71717A] mt-1">
                Quando errares algum tema num simulado ou marcares uma aula para rever, ela
                aparecerá aqui com prioridade.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {dashboard.attentionTopics.map((item, idx) => (
                <li
                  key={`${item.topicTitle}-${idx}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#F5F5F7] truncate">
                      {item.topicTitle}
                    </p>
                    <p className="text-xs text-[#A1A1AA]">{item.subjectName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        item.matrixId ? 'study' : 'matrices',
                        item.matrixId
                          ? { matrixId: item.matrixId, topicId: item.topicId }
                          : undefined
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs font-medium text-[#D4AF37] whitespace-nowrap shrink-0"
                  >
                    Rever agora
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Exam Results */}
        <section className="lg:col-span-6 p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Resultados dos simulados
            </h2>
            {summary.averageScore20 !== null && (
              <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
                Média: {summary.averageScore20} / 20 val.
              </span>
            )}
          </div>

          {!dashboard || dashboard.recentExams.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-white/10 rounded-xl px-4">
              <FileSpreadsheet className="w-8 h-8 text-[#DC2626]/80 mx-auto mb-2" />
              <p className="text-sm text-[#D4D4D8]">Ainda não realizaste nenhum simulado.</p>
              <button
                type="button"
                onClick={() => onNavigate('simulator')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:underline"
              >
                Iniciar primeiro simulado <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-left text-xs text-[#71717A]">
                    <th className="pb-2 font-medium">Prova</th>
                    <th className="pb-2 font-medium">Disciplina</th>
                    <th className="pb-2 font-medium text-right">Nota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {dashboard.recentExams.map((ex) => (
                    <tr key={ex.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-medium text-[#F5F5F7] truncate max-w-[180px]">
                        {ex.title}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#A1A1AA]">{ex.subjectName}</td>
                      <td className="py-3 text-right font-mono font-semibold tabular-nums text-[#D4AF37]">
                        {ex.score20}/20 ({ex.scorePercent}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Subjects strip */}
      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            As tuas disciplinas
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('matrices')}
            className="text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap"
          >
            Gerir disciplinas e matrizes →
          </button>
        </div>

        {!dashboard || dashboard.subjects.length === 0 ? (
          <div className="py-6 flex flex-col sm:flex-row items-center justify-between gap-4 border border-dashed border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-3">
              <BookOpen className="w-6 h-6 text-[#D4AF37] shrink-0" />
              <p className="text-sm text-[#A1A1AA]">
                Adiciona as tuas disciplinas para começares a carregar matrizes de prova.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('matrices')}
              className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0A0A0C] text-xs font-semibold whitespace-nowrap"
            >
              Adicionar disciplinas
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {dashboard.subjects.map((subj) => (
              <button
                key={subj.id}
                type="button"
                onClick={() => onNavigate('matrices')}
                className="p-4 rounded-xl bg-[#18181D] hover:bg-[#1F1F26] border border-white/10 text-left transition-colors"
              >
                <p className="font-semibold text-sm text-[#F5F5F7] truncate">{subj.name}</p>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  {subj.exam_date ? `Prova: ${subj.exam_date}` : 'Sem data definida'}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
