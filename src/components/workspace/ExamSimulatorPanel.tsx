import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  Play,
  Send,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Exam, ExamGrading, Matrix } from '../../types';

interface ExamSimulatorPanelProps {
  matrices: Matrix[];
  exams: Exam[];
  initialMatrixId?: string;
  onRefresh: () => Promise<void>;
}

export function ExamSimulatorPanel({
  matrices,
  exams,
  initialMatrixId,
  onRefresh,
}: ExamSimulatorPanelProps) {
  const [selectedMatrixId, setSelectedMatrixId] = useState<string>(
    initialMatrixId || matrices[0]?.id || ''
  );
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number | null>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewExam, setReviewExam] = useState<Exam | null>(null);
  const [error, setError] = useState('');

  const submittedRef = useRef(false);

  useEffect(() => {
    if (initialMatrixId) setSelectedMatrixId(initialMatrixId);
  }, [initialMatrixId]);

  const activeMatrixId =
    matrices.some((m) => m.id === selectedMatrixId) ? selectedMatrixId : matrices[0]?.id || '';

  // Countdown Timer
  useEffect(() => {
    if (!activeExam || activeExam.status !== 'in_progress') return;
    if (secondsLeft <= 0) {
      if (!submittedRef.current) {
        submittedRef.current = true;
        handleSubmitExam();
      }
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExam?.id, activeExam?.status, secondsLeft]);

  const handleStartExam = async () => {
    if (!activeMatrixId) return;
    setError('');
    setGenerating(true);
    setReviewExam(null);
    try {
      const res = await apiFetch<{ exam: Exam }>('/api/exams/generate', {
        method: 'POST',
        body: JSON.stringify({ matrixId: activeMatrixId, questionCount }),
      });
      submittedRef.current = false;
      setAnswers({});
      setActiveExam(res.exam);
      setSecondsLeft((res.exam.duration_minutes || 25) * 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar o simulado.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitExam = async () => {
    if (!activeExam) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ examId: string; grading: ExamGrading; completedAt: string }>(
        `/api/exams/${activeExam.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers }),
        }
      );
      const completed: Exam = {
        ...activeExam,
        answers,
        grading: res.grading,
        score_20: res.grading.score20,
        score_percent: res.grading.scorePercent,
        status: 'completed',
        completed_at: res.completedAt,
      };
      setActiveExam(null);
      setReviewExam(completed);
      await onRefresh();
    } catch (err) {
      submittedRef.current = false;
      setError(err instanceof Error ? err.message : 'Erro ao corrigir o simulado.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (matrices.length === 0) {
    return (
      <div className="p-10 rounded-2xl bg-[#121216] border border-white/10 text-center max-w-xl mx-auto mt-6">
        <ClipboardCheck className="w-10 h-10 text-[#DC2626] mx-auto mb-3" />
        <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
          Sem matrizes para simular
        </h2>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          Carrega primeiro uma matriz em “Disciplinas e Matrizes” para gerar simulados semelhantes
          às tuas provas escolares.
        </p>
      </div>
    );
  }

  // Active Exam Taking View
  if (activeExam) {
    const answeredCount = activeExam.questions.filter((q) => {
      const val = answers[q.id];
      return val !== undefined && val !== null && String(val).trim() !== '';
    }).length;

    return (
      <div className="space-y-6">
        <div className="sticky top-14 lg:top-4 z-20 p-4 rounded-2xl bg-[#121216]/95 backdrop-blur border border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#D4AF37] font-medium">
              {activeExam.subject_name} · {activeExam.matrix_title}
            </p>
            <h2 className="font-display text-lg font-bold text-[#F5F5F7]">
              {activeExam.title}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[11px] text-[#A1A1AA]">Tempo restante</p>
              <p
                className={`font-mono text-xl font-bold tabular-nums flex items-center gap-1.5 ${
                  secondsLeft < 120 ? 'text-[#DC2626]' : 'text-[#D4AF37]'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                const examToDelete = activeExam.id;
                setActiveExam(null);
                setAnswers({});
                try {
                  await apiFetch(`/api/exams/${examToDelete}`, { method: 'DELETE' });
                } catch {
                  // ignore cleanup error
                }
              }}
              className="px-3.5 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#D4D4D8] min-h-[42px] whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                submittedRef.current = true;
                handleSubmitExam();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm min-h-[42px] whitespace-nowrap disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {submitting ? 'A corrigir...' : 'Entregar Prova'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]">
            {error}
          </div>
        )}

        <p className="text-xs text-[#A1A1AA] font-mono tabular-nums">
          Respondidas: {answeredCount} de {activeExam.questions.length} questões
        </p>

        <div className="space-y-5">
          {activeExam.questions.map((q, idx) => (
            <div
              key={q.id}
              className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                <span>
                  Questão {idx + 1} · {q.topicTitle} ·{' '}
                  {q.type === 'multiple_choice'
                    ? 'Escolha múltipla'
                    : q.type === 'true_false'
                      ? 'Verdadeiro ou Falso'
                      : 'Desenvolvimento'}
                </span>
                <span className="font-mono text-[#D4AF37] tabular-nums">
                  {q.points} val.
                </span>
              </div>

              <p className="text-base font-medium text-[#F5F5F7] leading-relaxed">
                {q.prompt}
              </p>

              {(q.type === 'multiple_choice' || q.type === 'true_false') && (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                        className={`p-3.5 rounded-xl border text-left text-sm transition-colors ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5F5F7]'
                            : 'bg-[#0A0A0C] border-white/10 text-[#D4D4D8] hover:border-white/25'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {q.type === 'development' && (
                <textarea
                  rows={4}
                  value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  placeholder="Escreve a tua resposta completa e fundamentada aqui..."
                  className="w-full px-4 py-3 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7]"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Review / Correction View
  if (reviewExam && reviewExam.grading) {
    const g = reviewExam.grading;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#D4AF37] font-medium">
              Correção do Simulado · {reviewExam.subject_name}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
              {reviewExam.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setReviewExam(null)}
            className="px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] min-h-[40px]"
          >
            ← Voltar ao Simulador
          </button>
        </div>

        <div className="p-6 rounded-2xl bg-[#121216] border border-[#D4AF37]/35 grid sm:grid-cols-3 gap-6 items-center">
          <div>
            <p className="text-xs text-[#A1A1AA]">Nota Final</p>
            <p className="mt-1 font-mono text-4xl font-bold text-[#D4AF37] tabular-nums">
              {g.score20} <span className="text-lg text-[#A1A1AA]">/ 20</span>
            </p>
            <p className="text-xs font-mono text-[#A1A1AA] tabular-nums mt-0.5">
              {g.scorePercent}% ({g.totalPoints}/{g.maxPoints} pts)
            </p>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <p className="text-sm text-[#F5F5F7]">{g.overallFeedback}</p>
            {g.weakTopics.length > 0 && (
              <p className="text-xs text-[#FCA5A5]">
                <strong>Temas para reforçar:</strong> {g.weakTopics.join(', ')}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {reviewExam.questions.map((q, idx) => {
            const res = g.questionResults.find((r) => r.questionId === q.id);
            const studentAns = reviewExam.answers?.[q.id];
            const formattedStudentAns =
              q.type === 'development'
                ? String(studentAns || '(Em branco)')
                : typeof studentAns === 'number' && q.options[studentAns]
                  ? q.options[studentAns]
                  : '(Sem resposta)';

            return (
              <div
                key={q.id}
                className="p-5 rounded-2xl bg-[#121216] border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {res?.isCorrect ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Correta
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#F87171]">
                        <XCircle className="w-4 h-4" /> Precisa de correção
                      </span>
                    )}
                    <span className="text-[#71717A]">· {q.topicTitle}</span>
                  </div>
                  <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
                    {res?.earnedPoints ?? 0} / {res?.maxPoints ?? q.points} val.
                  </span>
                </div>

                <p className="text-sm font-medium text-[#F5F5F7]">
                  {idx + 1}. {q.prompt}
                </p>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#0A0A0C] border border-white/10">
                    <p className="text-[#71717A] mb-1">Tua resposta:</p>
                    <p className="text-[#E4E4E7]">{formattedStudentAns}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0A0A0C] border border-emerald-500/25">
                    <p className="text-emerald-400 mb-1">Resposta esperada:</p>
                    <p className="text-[#E4E4E7]">{res?.correctAnswerSummary}</p>
                  </div>
                </div>

                {res?.feedback && (
                  <p className="text-xs sm:text-sm text-[#D4D4D8] pt-1">
                    <strong className="text-[#D4AF37]">Explicação do professor: </strong>
                    {res.feedback}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Setup & History View
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
          Simulador de Provas
        </h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Gera provas cronometradas com escolha múltipla, verdadeiro ou falso e desenvolvimento com
          correção imediata da IA.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
          Configurar novo simulado
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Matriz da prova
            </label>
            <select
              value={activeMatrixId}
              onChange={(e) => setSelectedMatrixId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            >
              {matrices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.subject_name} · {m.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Número de questões
            </label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            >
              <option value={5}>5 questões (~20 min)</option>
              <option value={8}>8 questões (~32 min)</option>
              <option value={10}>10 questões (~40 min)</option>
              <option value={12}>12 questões (~48 min)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleStartExam}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm min-h-[46px] transition-colors disabled:opacity-60"
        >
          {generating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          {generating ? 'A gerar prova personalizada...' : 'Iniciar Simulado Agora'}
        </button>
      </section>

      {/* Past Exams */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
          Histórico de simulados ({exams.filter((e) => e.status === 'completed').length})
        </h2>

        {exams.filter((e) => e.status === 'completed').length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#121216] border border-white/10 text-center text-sm text-[#A1A1AA]">
            Ainda não concluíste nenhum simulado.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {exams
              .filter((e) => e.status === 'completed')
              .map((ex) => (
                <div
                  key={ex.id}
                  className="p-5 rounded-2xl bg-[#121216] border border-white/10 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-[#D4AF37]">{ex.subject_name}</p>
                    <p className="font-semibold text-sm text-[#F5F5F7] truncate mt-0.5">
                      {ex.title}
                    </p>
                    <p className="text-xs font-mono text-[#A1A1AA] tabular-nums mt-1">
                      Nota: {ex.score_20}/20 ({ex.score_percent}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewExam(ex)}
                    className="px-3.5 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] whitespace-nowrap min-h-[38px]"
                  >
                    Ver Correção
                  </button>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
