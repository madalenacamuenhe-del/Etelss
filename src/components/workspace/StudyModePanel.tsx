import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Lesson, Matrix } from '../../types';

interface StudyModePanelProps {
  matrices: Matrix[];
  lessons: Lesson[];
  initialMatrixId?: string;
  initialTopicId?: string;
  onRefresh: () => Promise<void>;
}

export function StudyModePanel({
  matrices,
  lessons,
  initialMatrixId,
  initialTopicId,
  onRefresh,
}: StudyModePanelProps) {
  const [selectedMatrixId, setSelectedMatrixId] = useState<string>(
    initialMatrixId || matrices[0]?.id || ''
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(initialTopicId || '');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'completed' | 'attention'>(
    'all'
  );
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [error, setError] = useState('');
  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const activeMatrix =
    matrices.find((m) => m.id === selectedMatrixId) || matrices[0] || null;

  useEffect(() => {
    if (initialMatrixId) setSelectedMatrixId(initialMatrixId);
  }, [initialMatrixId]);

  useEffect(() => {
    if (initialTopicId) setSelectedTopicId(initialTopicId);
  }, [initialTopicId]);

  useEffect(() => {
    if (activeMatrix && (!selectedTopicId || !activeMatrix.topics.some((t) => t.id === selectedTopicId))) {
      setSelectedTopicId(activeMatrix.topics[0]?.id || '');
    }
  }, [activeMatrix, selectedTopicId]);

  const loadOrGenerateLesson = async (matrixId: string, topicId: string) => {
    setError('');
    setExpandedSteps({});
    setQuizAnswers({});

    const cached = lessons.find((l) => l.matrix_id === matrixId && l.topic_id === topicId);
    if (cached) {
      setActiveLesson(cached);
      return;
    }

    setLoadingLesson(true);
    setActiveLesson(null);
    try {
      const res = await apiFetch<{ lesson: Lesson }>('/api/lessons/generate', {
        method: 'POST',
        body: JSON.stringify({ matrixId, topicId }),
      });
      setActiveLesson(res.lesson);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar a aula.');
    } finally {
      setLoadingLesson(false);
    }
  };

  useEffect(() => {
    if (activeMatrix && selectedTopicId) {
      loadOrGenerateLesson(activeMatrix.id, selectedTopicId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatrix?.id, selectedTopicId]);

  const handleToggleFlag = async (
    field: 'completed' | 'isFavorite' | 'needsAttention',
    value: boolean
  ) => {
    if (!activeLesson) return;
    try {
      const res = await apiFetch<{ lesson: Lesson }>(`/api/lessons/${activeLesson.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: value }),
      });
      setActiveLesson(res.lesson);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar estado da aula.');
    }
  };

  if (matrices.length === 0) {
    return (
      <div className="p-10 rounded-2xl bg-[#121216] border border-white/10 text-center max-w-xl mx-auto mt-6">
        <BookOpen className="w-10 h-10 text-[#D4AF37] mx-auto mb-3" />
        <h2 className="font-display text-xl font-bold text-[#F5F5F7]">
          Carrega uma matriz para começar a estudar
        </h2>
        <p className="mt-2 text-sm text-[#A1A1AA]">
          Vai a “Disciplinas e Matrizes”, seleciona a tua disciplina e envia os temas da tua
          prova para a IA gerar aulas personalizadas.
        </p>
      </div>
    );
  }

  const topics = activeMatrix?.topics || [];
  const filteredTopics = topics.filter((t) => {
    if (filterMode === 'all') return true;
    const l = lessons.find((item) => item.matrix_id === activeMatrix?.id && item.topic_id === t.id);
    if (!l) return false;
    if (filterMode === 'favorites') return l.is_favorite;
    if (filterMode === 'completed') return l.completed;
    if (filterMode === 'attention') return l.needs_attention;
    return true;
  });

  const currentIdx = topics.findIndex((t) => t.id === selectedTopicId);
  const prevTopic = currentIdx > 0 ? topics[currentIdx - 1] : null;
  const nextTopic = currentIdx >= 0 && currentIdx < topics.length - 1 ? topics[currentIdx + 1] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
            Modo de Estudo
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-0.5">
            Estuda cada tema da tua matriz ao teu ritmo, marca aulas concluídas e revê exercícios.
          </p>
        </div>

        <select
          value={activeMatrix?.id || ''}
          onChange={(e) => {
            setSelectedMatrixId(e.target.value);
            setSelectedTopicId('');
          }}
          className="px-3.5 py-2.5 rounded-xl bg-[#121216] border border-white/15 text-sm text-[#F5F5F7] min-h-[42px] max-w-xs"
        >
          {matrices.map((m) => (
            <option key={m.id} value={m.id}>
              {m.subject_name} · {m.title}
            </option>
          ))}
        </select>
      </div>

      {/* Filter Bar */}
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-[#121216] border border-white/10">
        {(
          [
            { id: 'all', label: 'Todos os temas' },
            { id: 'favorites', label: 'Favoritos' },
            { id: 'completed', label: 'Concluídos' },
            { id: 'attention', label: 'Para rever' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filterMode === tab.id
                ? 'bg-[#D4AF37] text-[#0A0A0C]'
                : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Topic List */}
        <aside className="lg:col-span-4 rounded-2xl bg-[#121216] border border-white/10 p-4 space-y-2">
          <p className="text-xs font-semibold text-[#A1A1AA] px-2 pb-1">
            Temas da matriz ({filteredTopics.length})
          </p>
          {filteredTopics.length === 0 ? (
            <p className="text-xs text-[#71717A] px-2 py-4">
              Nenhum tema corresponde a este filtro.
            </p>
          ) : (
            filteredTopics.map((topic, idx) => {
              const l = lessons.find(
                (item) => item.matrix_id === activeMatrix?.id && item.topic_id === topic.id
              );
              const active = topic.id === selectedTopicId;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedTopicId(topic.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-[#F5F5F7]'
                      : 'bg-[#18181D] border-white/5 text-[#D4D4D8] hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-snug">
                      {idx + 1}. {topic.title}
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5 truncate">
                      {topic.subtopics.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    {l?.is_favorite && <Bookmark className="w-3.5 h-3.5 text-[#D4AF37] fill-[#D4AF37]" />}
                    {l?.needs_attention && <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />}
                    {l?.completed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Lesson Workspace */}
        <section className="lg:col-span-8 rounded-2xl bg-[#121216] border border-white/10 p-6 sm:p-8 space-y-8">
          {error && (
            <div className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5] flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              {activeMatrix && selectedTopicId && (
                <button
                  type="button"
                  onClick={() => loadOrGenerateLesson(activeMatrix.id, selectedTopicId)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold whitespace-nowrap"
                >
                  Tentar novamente
                </button>
              )}
            </div>
          )}

          {loadingLesson && (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-8 h-8 text-[#D4AF37] animate-spin" />
              <p className="font-display text-lg font-semibold text-[#F5F5F7]">
                O teu professor particular IA está a preparar a aula...
              </p>
              <p className="text-xs text-[#A1A1AA] max-w-sm">
                A organizar explicações simples, definições, exemplos práticos, resumo e
                exercícios resolvidos passo a passo.
              </p>
            </div>
          )}

          {!loadingLesson && activeLesson && (
            <>
              {/* Lesson Header & Controls */}
              <div className="pb-6 border-b border-white/10 space-y-4">
                <div>
                  <p className="text-xs text-[#D4AF37] font-medium">
                    {activeMatrix?.subject_name} · {activeMatrix?.title}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] mt-1">
                    {activeLesson.topic_title}
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleFlag('completed', !activeLesson.completed)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors min-h-[38px] ${
                      activeLesson.completed
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#18181D] border-white/15 text-[#F5F5F7] hover:border-[#D4AF37]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {activeLesson.completed ? 'Concluída' : 'Marcar como concluída'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleFlag('isFavorite', !activeLesson.is_favorite)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors min-h-[38px] ${
                      activeLesson.is_favorite
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37]'
                        : 'bg-[#18181D] border-white/15 text-[#F5F5F7] hover:border-[#D4AF37]'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {activeLesson.is_favorite ? 'Nos favoritos' : 'Guardar favorito'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleToggleFlag('needsAttention', !activeLesson.needs_attention)
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors min-h-[38px] ${
                      activeLesson.needs_attention
                        ? 'bg-[#DC2626]/15 border-[#DC2626] text-[#FCA5A5]'
                        : 'bg-[#18181D] border-white/15 text-[#F5F5F7] hover:border-[#DC2626]'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {activeLesson.needs_attention ? 'Marcado para rever' : 'Preciso rever'}
                  </button>
                </div>
              </div>

              {/* 1. Explanation */}
              <div className="space-y-3">
                <h3 className="font-display text-lg font-semibold text-[#D4AF37]">
                  01. Explicação organizada
                </h3>
                <div className="text-sm sm:text-base text-[#E4E4E7] leading-relaxed whitespace-pre-line">
                  {activeLesson.content.explanation}
                </div>
              </div>

              {/* 2. Key Definitions */}
              {activeLesson.content.keyDefinitions?.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-display text-lg font-semibold text-[#D4AF37]">
                    02. Definições e conceitos importantes
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {activeLesson.content.keyDefinitions.map((def, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-[#18181D] border border-white/10"
                      >
                        <p className="font-semibold text-sm text-[#F5F5F7]">{def.term}</p>
                        <p className="mt-1 text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                          {def.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Practical Examples */}
              {activeLesson.content.practicalExamples?.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-display text-lg font-semibold text-[#D4AF37]">
                    03. Exemplos práticos
                  </h3>
                  <div className="space-y-3">
                    {activeLesson.content.practicalExamples.map((ex, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-[#18181D] border border-white/10 space-y-2"
                      >
                        <p className="font-semibold text-sm text-[#F5F5F7]">{ex.title}</p>
                        <p className="text-xs sm:text-sm text-[#D4D4D8]">{ex.problem}</p>
                        <p className="text-xs sm:text-sm text-[#D4AF37] pt-1 border-t border-white/10">
                          {ex.solution}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Summary Points */}
              {activeLesson.content.summaryPoints?.length > 0 && (
                <div className="p-5 rounded-xl bg-[#18181D] border border-[#D4AF37]/30 space-y-2.5">
                  <h3 className="font-display text-base font-semibold text-[#D4AF37]">
                    04. Resumo rápido para revisão
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#E4E4E7] list-disc list-inside">
                    {activeLesson.content.summaryPoints.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 5. Solved Exercises */}
              {activeLesson.content.solvedExercises?.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-display text-lg font-semibold text-[#D4AF37]">
                    05. Exercícios resolvidos passo a passo
                  </h3>
                  <div className="space-y-3">
                    {activeLesson.content.solvedExercises.map((ex, idx) => {
                      const open = Boolean(expandedSteps[idx]);
                      return (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-[#18181D] border border-white/10 space-y-3"
                        >
                          <p className="text-sm font-medium text-[#F5F5F7]">
                            Exercício {idx + 1}: {ex.question}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSteps((prev) => ({ ...prev, [idx]: !open }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]"
                          >
                            {open ? (
                              <>
                                Ocultar resolução <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                Ver resolução passo a passo <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                          {open && (
                            <div className="pt-2 border-t border-white/10 space-y-2">
                              <ol className="space-y-1.5 text-xs sm:text-sm text-[#D4D4D8] list-decimal list-inside">
                                {ex.steps.map((s, sIdx) => (
                                  <li key={sIdx}>{s}</li>
                                ))}
                              </ol>
                              <p className="text-xs sm:text-sm font-semibold text-emerald-300 pt-1">
                                Resposta final: {ex.finalAnswer}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 6. Quick Check Quiz */}
              {activeLesson.content.quickCheckQuestions?.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#D4AF37]">
                    06. Testa os teus conhecimentos
                  </h3>
                  {activeLesson.content.quickCheckQuestions.map((q, qIdx) => {
                    const picked = quizAnswers[q.id];
                    const answered = typeof picked === 'number';
                    return (
                      <div
                        key={q.id || qIdx}
                        className="p-4 rounded-xl bg-[#18181D] border border-white/10 space-y-3"
                      >
                        <p className="text-sm font-medium text-[#F5F5F7]">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isCorrect = optIdx === q.correctIndex;
                            let style =
                              'bg-[#0A0A0C] border-white/10 text-[#D4D4D8] hover:border-white/30';
                            if (answered) {
                              if (isCorrect) {
                                style =
                                  'bg-emerald-950/50 border-emerald-500/60 text-emerald-200';
                              } else if (isPicked) {
                                style =
                                  'bg-[#DC2626]/20 border-[#DC2626] text-[#FCA5A5]';
                              }
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                }
                                className={`p-3 rounded-xl border text-left text-xs transition-colors ${style}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {answered && (
                          <p className="text-xs text-[#D4D4D8] pt-1">
                            <strong
                              className={
                                picked === q.correctIndex
                                  ? 'text-emerald-300'
                                  : 'text-[#FCA5A5]'
                              }
                            >
                              {picked === q.correctIndex ? 'Correto! ' : 'Atenção: '}
                            </strong>
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Lesson Navigation Footer */}
              <div className="pt-6 border-t border-white/10 flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={!prevTopic}
                  onClick={() => prevTopic && setSelectedTopicId(prevTopic.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] disabled:opacity-40 min-h-[42px]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Aula Anterior
                </button>
                <button
                  type="button"
                  disabled={!nextTopic}
                  onClick={() => nextTopic && setSelectedTopicId(nextTopic.id)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] text-xs font-semibold disabled:opacity-40 min-h-[42px]"
                >
                  Próxima Aula
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
