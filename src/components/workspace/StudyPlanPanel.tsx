import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Matrix, StudyPlan } from '../../types';

interface StudyPlanPanelProps {
  matrices: Matrix[];
  plans: StudyPlan[];
  initialMatrixId?: string;
  onRefresh: () => Promise<void>;
}

export function StudyPlanPanel({
  matrices,
  plans,
  initialMatrixId,
  onRefresh,
}: StudyPlanPanelProps) {
  const [selectedMatrixId, setSelectedMatrixId] = useState<string>(
    initialMatrixId || matrices[0]?.id || ''
  );
  const defaultDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const [examDate, setExamDate] = useState<string>(defaultDate);
  const [dailyMinutes, setDailyMinutes] = useState<number>(60);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialMatrixId) setSelectedMatrixId(initialMatrixId);
  }, [initialMatrixId]);

  const activeMatrixId =
    matrices.some((m) => m.id === selectedMatrixId) ? selectedMatrixId : matrices[0]?.id || '';

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatrixId || !examDate) return;
    setError('');
    setGenerating(true);
    try {
      await apiFetch('/api/study-plans/generate', {
        method: 'POST',
        body: JSON.stringify({
          matrixId: activeMatrixId,
          examDate,
          dailyMinutes,
        }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar plano de preparação.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleDay = async (planId: string, dayIndex: number) => {
    try {
      await apiFetch(`/api/study-plans/${planId}/toggle-day`, {
        method: 'PATCH',
        body: JSON.stringify({ dayIndex }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar dia.');
    }
  };

  if (matrices.length === 0) {
    return (
      <div className="p-10 rounded-2xl bg-[#121216] border border-white/10 text-center max-w-xl mx-auto mt-6">
        <Calendar className="w-10 h-10 text-[#D4AF37] mx-auto mb-3" />
        <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
          Adiciona uma matriz primeiro
        </h2>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          Para criar um calendário de preparação personalizado, envia primeiro a matriz da tua
          prova.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
          Plano de Preparação
        </h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Indica a data da tua prova e o tempo disponível por dia. A IA distribui os temas dando
          prioridade ao que precisa de mais revisão.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]">
          {error}
        </div>
      )}

      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10">
        <form onSubmit={handleGeneratePlan} className="grid sm:grid-cols-3 gap-4 items-end">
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
              Data da prova
            </label>
            <input
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Tempo diário de estudo
            </label>
            <select
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
            >
              <option value={30}>30 minutos / dia</option>
              <option value={45}>45 minutos / dia</option>
              <option value={60}>1 hora / dia</option>
              <option value={90}>1h30 / dia</option>
              <option value={120}>2 horas / dia</option>
            </select>
          </div>

          <div className="sm:col-span-3 flex justify-end pt-2">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm min-h-[46px] transition-colors disabled:opacity-60"
            >
              {generating && <Loader2 className="w-4 h-4 animate-spin" />}
              {generating ? 'A criar calendário IA...' : 'Gerar Calendário de Estudos'}
            </button>
          </div>
        </form>
      </section>

      {/* Plans List */}
      <div className="space-y-6">
        {plans.map((plan) => {
          const completedDays = plan.schedule.filter((d) => d.completed).length;
          return (
            <section
              key={plan.id}
              className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <p className="text-xs text-[#D4AF37] font-medium">
                    {plan.subject_name} · Prova em {plan.exam_date}
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#F5F5F7]">
                    {plan.matrix_title || 'Calendário de Preparação'}
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                  {completedDays}/{plan.schedule.length} dias concluídos · {plan.daily_minutes} min/dia
                </span>
              </div>

              <div className="space-y-3">
                {plan.schedule.map((day, idx) => (
                  <div
                    key={`${day.date}-${idx}`}
                    className={`p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                      day.completed
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-[#18181D] border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleDay(plan.id, idx)}
                      aria-label={`Marcar dia ${day.dayLabel} como concluído`}
                      className="mt-0.5 text-[#D4AF37] shrink-0"
                    >
                      {day.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Circle className="w-5 h-5 text-[#71717A] hover:text-[#D4AF37]" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#F5F5F7]">
                          {day.dayLabel}
                        </p>
                        <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                          {day.date}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {day.focusTopics.map((ft, ftIdx) => (
                          <div
                            key={ftIdx}
                            className="text-xs text-[#D4D4D8] flex flex-wrap items-center justify-between gap-2 bg-[#0A0A0C]/60 px-3 py-2 rounded-lg"
                          >
                            <span>
                              <strong className="text-[#F5F5F7]">{ft.topicTitle}:</strong>{' '}
                              {ft.activity}
                            </span>
                            <span className="font-mono text-[#D4AF37] tabular-nums shrink-0">
                              {ft.durationMinutes} min
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
